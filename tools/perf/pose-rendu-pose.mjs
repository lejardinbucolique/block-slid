// Le rendu d'une pose de block-pose (BS91) : ce que coûtent à l'affichage une pose simple, une pose qui efface une ligne, une pose
// qui en efface plusieurs, et la pose de la dernière pièce de la main (la future main arrive, la main se renouvelle).
// Chrome headless, CPU ralenti, écran de téléphone émulé, vrai geste au doigt. Pour chaque scénario et chaque style : la plus longue
// image et le nombre d'images au-dessus de 33 et 100 ms dans la seconde qui suit le relâchement, le détail de la trace (style, mise en
// page, peinture, rastérisation, composition), le nombre de couches et leur mémoire au plus fort (LayerTree), et ce que la pose crée
// (éléments ajoutés, animations et leurs propriétés, éléments avec will-change ou filter calculés).
// Usage : RATE=6 node pose-rendu-pose.mjs <dépôt> [styles] [scénarios] [largeur] [hauteur]
//   scénarios : simple,ligne1,lignes2,lignes4,fin (tous par défaut), colonne (BS95 : une colonne qui se complète)  NATUREL=1 (BS104 : du bois naturel dans la grille et la main)  NIVEAU=1  ESSAIS=2  GPU=1 (sans --disable-gpu)  DETAIL=1 (chaque essai)
//   PISTE=<nom[,nom]> (BS92) : injecte tools/perf/pistes/<nom>.css et <nom>.js après le chargement (un prototype, jamais le jeu par défaut ;
//   voir pistes/LISEZMOI.md)  CAPTURE=<dossier> : une capture au repos, une pendant l'allumage, une pendant l'effacement (PNG par style et scénario)
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = Number(process.env.PORT_CHROME ?? 9401)
const PORT_SERVEUR = Number(process.env.PORT_SERVEUR ?? 8801) // deux mesures en même temps : d'autres ports (BS98)
const TOUS = 'uni,laine,beton,bois,bonbon,papier,metal,verre,marbre,neon,gemme'
const [, , dossier, LISTE = TOUS, SCEN = 'simple,ligne1,lignes2,lignes4,fin', LARG = '412', HAUT = '800'] = process.argv
const W = Number(LARG), H = Number(HAUT)
const STYLES = LISTE.split(',')
const SCENARIOS = SCEN.split(',')
const racine = existsSync(join(dossier, 'index.html')) ? dossier : join(process.cwd(), 'maj', dossier)
const { depuisTexte, exporterPartie, PALETTE } = await import(pathToFileURL(join(racine, 'src/pose/index.js')).href)

const profil = mkdtempSync(join(tmpdir(), 'bs-pr-'))
const options = ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank']
if (!process.env.GPU) options.splice(1, 0, '--disable-gpu')
const chrome = spawn(CHROME, options, { stdio: 'ignore' })
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
// Ce que dure la mesure après le relâchement (BS98) : un effacement joue de 1,5 à 2 s à la vitesse « Normal », FENETRE=<ms> pour une autre fenêtre.
const FENETRE_MS = Number(process.env.FENETRE) || 2800
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const serveur = createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(racine, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(PORT_SERVEUR, '127.0.0.1')

let ws, id = 0
const attentes = new Map()
const evenements = []
let couches = [], picCouches = null
async function connecter() {
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((x) => x.type === 'page'); if (p) return p.webSocketDebuggerUrl } catch {}
    await attendre(200)
  }
  throw new Error('Chrome ne répond pas')
}
const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; attentes.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const evalJs = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails)); return r.result.value }
const J = (x) => JSON.stringify(x)
const BASE = `http://127.0.0.1:${PORT_SERVEUR}/`
const f1 = (x) => String(Math.round(x * 10) / 10)

const ids = PALETTE.map((c) => c.id)
const reserve = { supprimer: 3, tourner: 3, changer: 3, annuler: 3 }
const defi = { points: 99999, coups: 8, scoreDebut: 0, coupsFaits: 0 }
const NIVEAU = Number(process.env.NIVEAU ?? 1)
// GRILLE=1 (BS94) : la case « Grille dessinée d'un seul bloc » allumée, la grille peinte dans son canvas.
const GRILLE = process.env.GRILLE
// Le haut de la grille (lignes 0 à 4) vide, un milieu de partie mêlé et sans ligne pleine (lignes 5 à 9).
const mele = (l, c) => (l < 5 || (l + c * 2) % 5 === 0 ? null : ids[(l * 3 + c) % 20])
// Chaque scénario : la partie, l'index de la pièce de la main à poser, et la case visée (ligne, colonne du coin haut gauche, taille).
function scenario(nom, graine) {
  const base = { reserve, niveau: NIVEAU, graine, defi }
  let e, piece, cible, grille
  if (nom === 'simple' || nom === 'fin') {
    const enCours = nom === 'fin' ? [null, null, 'bloc.0'] : ['coin.0', 'barre3.0', 'bloc.0']
    e = depuisTexte({ ...base, enCours, suivantes: ['barre2.0', 'coin.0', 'carre2.0'] })
    piece = 2; cible = { l: 1, c: 4, h: 1, w: 1 }
    grille = Array.from({ length: 10 }, (_, l) => Array.from({ length: 10 }, (_, c) => mele(l, c)))
  } else if (nom === 'colonne') {
    // BS95 : une colonne (la 3) qui se complète : ses six premières cases sont posées, la barre de 4 debout (barre4.1) les rejoint.
    e = depuisTexte({ ...base, enCours: ['barre4.1', 'bloc.0', 'barre2.0'], suivantes: ['bloc.0', 'barre2.0', 'coin.0'] })
    piece = 0; cible = { l: 6, c: 3, h: 4, w: 1 }
    grille = Array.from({ length: 10 }, (_, l) => Array.from({ length: 10 }, (_, c) => (c === 3 ? (l < 6 ? ids[(l * 5 + 2) % 20] : null) : mele(l, c))))
  } else {
    // La ligne 9 a ses six premières cases, la barre de 4 la complète ; `pleines` lignes déjà pleines au-dessus partent avec elle.
    const pleines = { ligne1: 0, lignes2: 1, lignes4: 3 }[nom]
    e = depuisTexte({ ...base, enCours: ['barre4.0', 'bloc.0', 'barre2.0'], suivantes: ['bloc.0', 'barre2.0', 'coin.0'] })
    piece = 0; cible = { l: 9, c: 6, h: 1, w: 4 }
    grille = Array.from({ length: 10 }, (_, l) => Array.from({ length: 10 }, (_, c) => {
      if (l === 9) return c < 6 ? ids[c % 20] : null
      if (l >= 9 - pleines) return ids[(l * 7 + c) % 20]
      return mele(l, c)
    }))
  }
  const ex = JSON.parse(J(exporterPartie(e)))
  // NATUREL=1 (BS104) : une case sur quatre de la grille et la première pièce de la main en « bois naturel » (la teinte du Bois, hors palette).
  if (process.env.NATUREL) {
    let n = 0
    for (const r of grille) for (let c = 0; c < r.length; c++) if (r[c] !== null && n++ % 4 === 0) r[c] = 'bois-naturel'
  }
  ex.grille = grille
  ex.enCours = ex.enCours.map((p, i) => p && { ...p, couleur: ['framboise', 'turquoise', 'citron'][i] })
  if (process.env.NATUREL) ex.enCours = ex.enCours.map((p, i) => p && (i === 0 ? { ...p, couleur: 'bois-naturel' } : p))
  ex.suivantes = ex.suivantes.map((p, i) => p && { ...p, couleur: ['orange', 'violet', 'sapin'][i] })
  return { partie: ex, piece, cible }
}
async function charger(partie, style) {
  await avantPistes(style)
  await cdp('Page.navigate', { url: BASE }); await attendre(300)
  await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose'); localStorage.setItem('block-pose.meilleur', '2000000'); localStorage.setItem('block-pose.style', ${J(style)});
    localStorage.setItem('block-pose.reserve', ${J(J(reserve))}); localStorage.setItem('block-pose.partie', ${J(J(partie))});
    if (${J(Boolean(GRILLE))}) localStorage.setItem('block-pose.grille-dessinee', '1') })()`)
  await cdp('Page.navigate', { url: BASE }); await attendre(1800)
  // La grille dessinée (BS94) : la planche des sprites se photographie au chargement ; la mesure attend qu'elle soit à l'écran.
  if (GRILLE && !(await evalJs(`(async () => { for (let i = 0; i < 300 && !document.querySelector('#pose.grille-dessinee'); i++) await new Promise((r) => setTimeout(r, 20)); return Boolean(document.querySelector('#pose.grille-dessinee')) })()`))) throw new Error(`grille dessinée pas prête (${style})`)
  await injecterPistes(style)
}
// Les pistes (BS92) : du CSS et du JS posés par-dessus le jeu chargé, jamais dans le jeu. Le JS d'une piste peut lire `window.__piste`
// (le style, la largeur de la case) et rend une promesse quand il a fini de se mettre en place.
const DOSSIER_PISTES = join(dirname(fileURLToPath(import.meta.url)), 'pistes')
const PISTES = (process.env.PISTE ?? '').split(',').filter(Boolean)
const contexte = (style) => ({ cdp, evalJs, attendre, style, W, H, J, PALETTE, BASE, dossier: DOSSIER_PISTES })
// Un crochet `avant` (côté Node) d'une piste tourne avant le chargement de la partie mesurée, sur une page à lui : c'est là qu'une piste
// prépare ce qu'il lui faut (les sprites, par exemple) sans toucher à la partie.
async function avantPistes(style) {
  for (const nom of PISTES) {
    const f = join(DOSSIER_PISTES, `${nom}.mjs`)
    if (existsSync(f)) { const m = await import(pathToFileURL(f).href); if (m.avant) await m.avant(contexte(style)) }
  }
}
async function injecterPistes(style) {
  for (const nom of PISTES) {
    const css = join(DOSSIER_PISTES, `${nom}.css`), js = join(DOSSIER_PISTES, `${nom}.js`), noeud = join(DOSSIER_PISTES, `${nom}.mjs`)
    if (existsSync(css)) await evalJs(`(() => { const s = document.createElement('style'); s.dataset.piste = ${J(nom)}; s.textContent = ${J(readFileSync(css, 'utf8'))}; document.head.append(s); return 1 })()`)
    if (existsSync(js)) {
      await evalJs(`window.__piste = ${J({ style, nom })}`)
      await evalJs(`(async () => { ${readFileSync(js, 'utf8')} })()`)
    }
    // `<nom>.mjs` : un crochet côté Node (il a Chrome sous la main : captures, fichiers), appelé après le CSS et avant le JS de la piste
    if (existsSync(noeud)) await (await import(pathToFileURL(noeud).href)).default(contexte(style))
    if (!existsSync(css) && !existsSync(js) && !existsSync(noeud)) throw new Error(`piste inconnue : ${nom}`)
  }
  if (PISTES.length) await attendre(400)
}
const toucher = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
const geom = () => evalJs(`(() => { const g = document.getElementById('pose-grille').getBoundingClientRect(); const cell = parseFloat(getComputedStyle(document.getElementById('pose')).getPropertyValue('--cell'));
  return { g: { x: g.left, y: g.top }, cell, emp: [...document.querySelectorAll('#pose-main .pose-emplacement')].map(s => { const p = s.querySelector('.pose-piece'); if (!p) return null; const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }) } })()`)
const metriques = async () => Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
const instrumenter = () => evalJs(`(() => { window.__t = []; window.__a = []; window.__n0 = document.getElementsByTagName('*').length; window.__nmax = window.__n0;
  const f = (t) => { window.__t.push(t); window.__nmax = Math.max(window.__nmax, document.getElementsByTagName('*').length);
    for (const a of document.getAnimations()) if (!a.__vu) { a.__vu = 1; const k = a.effect?.getKeyframes?.() ?? []; const props = new Set(); for (const x of k) for (const p of Object.keys(x)) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(p)) props.add(p); window.__a.push([...props].sort().join('+') || '?') }
    window.__r = requestAnimationFrame(f) }; window.__r = requestAnimationFrame(f); return 1 })()`)
const lire = () => evalJs(`(() => { cancelAnimationFrame(window.__r); const t = window.__t; const d = t.slice(1).map((x, i) => x - t[i]); const props = {}; for (const p of window.__a) props[p] = (props[p] ?? 0) + 1;
  const wc = [...document.querySelectorAll('#pose *')].filter((e) => { const s = getComputedStyle(e); return s.willChange !== 'auto' }).length;
  return { max: d.reduce((m, x) => Math.max(m, x), 0), plus33: d.filter((x) => x > 33.4).length, plus100: d.filter((x) => x > 100).length, anims: window.__a.length, props, ajoutes: window.__nmax - window.__n0, willChange: wc } })()`)

function resumeTrace() {
  const voulus = { UpdateLayoutTree: 'style', Layout: 'mise', PrePaint: 'prepeint', Paint: 'peint', Layerize: 'couches', Commit: 'commit', RasterTask: 'raster', 'Decode Image': 'decode', ImageDecodeTask: 'decode', FunctionCall: 'js', EventDispatch: 'evt' }
  const r = {}
  for (const e of evenements) if (e.ph === 'X' && voulus[e.name]) { const k = voulus[e.name]; r[k] = (r[k] ?? 0) + e.dur / 1000 }
  return r
}
const surfaceCouches = (l) => { const d = l.filter((x) => x.drawsContent); return { n: l.length, dessinent: d.length, mo: d.reduce((s, x) => s + x.width * x.height, 0) * 4 * 4 / 1e6 } }

async function essai(style, nom, graine) {
  const { partie, piece, cible } = scenario(nom, graine)
  await charger(partie, style)
  const gm = await geom(); const de = gm.emp[piece]
  if (!de) throw new Error(`pas de pièce ${piece} en main (${nom})`)
  const vx = gm.g.x + (cible.c + cible.w / 2) * gm.cell, vy = gm.g.y + (cible.l + cible.h) * gm.cell + 1.8 * gm.cell
  await toucher('touchStart', de.x, de.y); await attendre(150)
  for (let s = 1; s <= 20; s++) { await toucher('touchMove', de.x + ((vx - de.x) * s) / 20, de.y + ((vy - de.y) * s) / 20); await attendre(8) }
  await attendre(250)
  const avant = surfaceCouches(couches); picCouches = avant
  evenements.length = 0
  await cdp('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink,cc', transferMode: 'ReportEvents' })
  const m0 = await metriques(); await instrumenter()
  await toucher('touchEnd'); await attendre(FENETRE_MS)
  const r = await lire(); const m1 = await metriques()
  const fini = new Promise((res) => { globalThis.__fin = res }); await cdp('Tracing.end'); await fini
  // LONGS=1 (BS94) : les dix événements de trace les plus longs de la seconde mesurée, pour savoir ce qui fait une image longue.
  if (process.env.LONGS) { const cs = evenements.filter((e) => e.ph === 'X' && e.name === 'Commit').map((e) => f1(e.dur / 1000)); console.log('     commits :', cs.join(' ')) }
  if (process.env.LONGS) { const c = evenements.filter((e) => e.ph === 'X' && e.name === 'Commit').sort((a, b) => b.dur - a.dur)[0]
    if (c) console.log('     dans le commit le plus long :', evenements.filter((e) => e.ph === 'X' && e.ts >= c.ts && e.ts + e.dur <= c.ts + c.dur && e.dur > 1000 && e !== c).map((e) => `${e.tid === c.tid ? "" : "[autre] "}${e.name} ${f1(e.dur / 1000)}`).join(" | ")) }
  if (process.env.LONGS) console.log('    ', evenements.filter((e) => e.ph === 'X' && e.dur > 5000).sort((a, b) => b.dur - a.dur).slice(0, 10).map((e) => `${e.name} ${f1(e.dur / 1000)}`).join(' | '))
  const apres = await evalJs(`(() => { const e = JSON.parse(localStorage.getItem('block-pose.partie')); return { pleines: e.grille.flat().filter((x) => x).length, main: e.enCours.map((x) => x?.id ?? '-').join(',') } })()`)
  const avantPleines = partie.grille.flat().filter((x) => x).length
  return { ...r, tache: (m1.TaskDuration - m0.TaskDuration) * 1000, trace: resumeTrace(), avant, pic: picCouches, cases: `${avantPleines}→${apres.pleines}`, main: apres.main }
}

// Les captures (BS92) : au repos (la pièce tenue au-dessus de la grille), puis l'allumage et l'effacement figés à un instant précis
// de leurs animations (elles sont mises en pause à currentTime), pour comparer deux versions pixel à pixel.
async function captures(style, nom) {
  const dossierSortie = process.env.CAPTURE
  mkdirSync(dossierSortie, { recursive: true })
  const { partie, piece, cible } = scenario(nom, 5)
  const photo = async (suffixe) => {
    const r = await cdp('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } })
    writeFileSync(join(dossierSortie, `${style}-${nom}-${suffixe}.png`), Buffer.from(r.data, 'base64'))
  }
  // Un chargement par instant : les minuteurs du jeu courent pendant une capture et ne se figent pas.
  // INSTANTS (BS94) : d'autres instants, « allume:40,160;efface:30,120 », pris en temps réel (une case qui attend son délai
  // n'a pas commencé), pour comparer image par image l'animation CSS et celle de la grille dessinée.
  const instants = process.env.INSTANTS
    ? process.env.INSTANTS.split(';').flatMap((x) => { const [e, l] = x.split(':'); return l.split(',').map((ms) => [e, Number(ms)]) })
    : [['repos', 0], ['glisse', 0], ['allume', 150], ['efface', 120], ['apres', 0]]
  for (const [etat, ms] of instants) {
    await charger(partie, style)
    if (etat === 'repos') { await photo(etat); continue }
    const gm = await geom(); const de = gm.emp[piece]
    const vx = gm.g.x + (cible.c + cible.w / 2) * gm.cell, vy = gm.g.y + (cible.l + cible.h) * gm.cell + 1.8 * gm.cell
    await toucher('touchStart', de.x, de.y); await attendre(150)
    for (let s = 1; s <= 20; s++) { await toucher('touchMove', de.x + ((vx - de.x) * s) / 20, de.y + ((vy - de.y) * s) / 20); await attendre(8) }
    await attendre(250)
    if (etat === 'glisse') { await photo(etat); await toucher('touchEnd'); continue } // relâcher : un doigt resté posé fausse le geste du chargement suivant
    // Les minuteurs qui feraient passer à l'étape suivante (BS98 : l'allumage dure de 0,4 à 1 s, la fin de l'effacement plus d'une seconde) sont
    // repoussés de 4 s : l'étape photographiée reste à l'écran, ses animations figées. Pour l'effacement, seul celui de la fin est retenu.
    const seuil = etat === 'allume' ? 400 : 1000
    if (etat !== 'apres') await evalJs(`(() => { const st = window.setTimeout.bind(window); window.setTimeout = (f, d, ...a) => st(f, d >= ${seuil} ? d + 4000 : d, ...a); return 1 })()`)
    await toucher('touchEnd')
    if (etat === 'apres') { await attendre(1500); await photo(etat); continue }
    // Grille dessinée (BS94) : l'étape se lit sur le canvas des effets ; son horloge (performance.now) est figée à `ms` après le
    // début de l'étape, le canvas redessine cet instant-là.
    if (GRILLE) {
      const ok = await evalJs(`(async () => { const sel = 'canvas.pose-dessin-effets[data-etape="${etat}"]'
        for (let i = 0; i < 400 && !document.querySelector(sel); i++) await new Promise((r) => setTimeout(r, 5))
        const cv = document.querySelector(sel); if (!cv) return false
        const fige = Number(cv.dataset.debut) + ${ms}; performance.now = () => fige; return true })()`)
      if (ok) { await attendre(250); await photo(process.env.INSTANTS ? `${etat}-${ms}` : etat) } else console.log("pas d'étape", etat, 'pour', style, nom)
      continue
    }
    // attend la classe, fige les animations à `ms` (plus leur délai), photographie
    const ok = await evalJs(`(async () => { const sel = '#pose-grille .pose-bloc.${etat}'
      for (let i = 0; i < 400 && !document.querySelector(sel); i++) await new Promise((r) => setTimeout(r, 5))
      if (!document.querySelector(sel)) return false
      for (const a of document.getAnimations()) { try { a.pause(); a.currentTime = ${ms} + (${J(Boolean(process.env.INSTANTS))} ? 0 : (a.effect?.getTiming?.().delay ?? 0)) } catch {} } return true })()`)
    if (ok) { await attendre(150); await photo(process.env.INSTANTS ? `${etat}-${ms}` : etat) } else console.log('pas de classe', etat, 'pour', style, nom, await evalJs(`[...new Set([...document.querySelectorAll('#pose-grille .pose-bloc')].map((b) => b.className))].join(' ; ')`))
  }
}

async function main() {
  ws = new WebSocket(await connecter())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(JSON.stringify(d.error))) : a.res(d.result) }
    else if (d.method === 'Tracing.dataCollected') evenements.push(...d.params.value)
    else if (d.method === 'Tracing.tracingComplete') globalThis.__fin?.()
    else if (d.method === 'LayerTree.layerTreeDidChange') {
      couches = d.params.layers ?? couches
      if (picCouches) { const s = surfaceCouches(couches); if (s.mo > picCouches.mo || s.n > picCouches.n) picCouches = { n: Math.max(s.n, picCouches.n), dessinent: Math.max(s.dessinent, picCouches.dessinent), mo: Math.max(s.mo, picCouches.mo) } }
    }
  })
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Performance.enable'); await cdp('DOM.enable'); await cdp('LayerTree.enable')
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: Number(process.env.DPR ?? 2), mobile: true })
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true })
  const RATE = Number(process.env.RATE ?? 6)
  await cdp('Emulation.setCPUThrottlingRate', { rate: RATE })
  const ESSAIS = Number(process.env.ESSAIS ?? 2)
  if (process.env.CAPTURE) {
    await cdp('Emulation.setCPUThrottlingRate', { rate: 1 })
    for (const nom of SCENARIOS) for (const style of STYLES) { await captures(style, nom); console.log('capture', nom, style) }
    return
  }
  console.log(`CPU ralenti x${RATE}, niveau ${NIVEAU}, ${W}x${H}, ${ESSAIS} essais ; temps de trace en ms cumulés sur la seconde qui suit le relâchement`)
  for (const nom of SCENARIOS) for (const style of STYLES) {
    const rs = []
    for (let k = 0; k < ESSAIS; k++) {
      const r = await essai(style, nom, 5 + k); rs.push(r)
      if (process.env.DETAIL) console.log('   ', style, nom, J(r))
    }
    const pire = rs.reduce((a, b) => (b.max > a.max ? b : a))
    const med = (k) => rs.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(rs.length / 2)]
    pire.med = med('max'); pire.medTache = med('tache')
    const t = pire.trace, x = (k) => f1(t[k] ?? 0)
    const props = Object.entries(pire.props).map(([p, n]) => `${p}:${n}`).join(' ')
    console.log(`${nom.padEnd(7)} ${style.padEnd(7)} image max ${f1(pire.max).padStart(5)} méd ${f1(pire.med).padStart(5)} (${pire.plus33} >33, ${pire.plus100} >100)  tâches ${f1(pire.tache).padStart(5)} méd ${f1(pire.medTache).padStart(5)}  style ${x('style')} mise ${x('mise')} prépeint ${x('prepeint')} peint ${x('peint')} raster ${x('raster')} décodage ${x('decode')} couches ${x('couches')} commit ${x('commit')} js ${x('js')}  |  couches ${pire.avant.n}→${pire.pic.n} (dessinent ${pire.avant.dessinent}→${pire.pic.dessinent}), mémoire ${f1(pire.avant.mo)}→${f1(pire.pic.mo)} Mo  |  +${pire.ajoutes} éléments, will-change ${pire.willChange}, ${pire.anims} animations [${props}]  |  cases ${pire.cases}, main ${pire.main}`)
  }
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
