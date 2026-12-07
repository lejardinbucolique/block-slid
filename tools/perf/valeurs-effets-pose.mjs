// Les effets de la grille dessinée contre le CSS (BS97) : pour un style, un genre (allume, efface), une direction (ligne, colonne), une place
// le long de la ligne et des instants, compare ce que Chrome calcule pour les vraies animations (opacité et transformation de chaque
// élément animé : le dessin, son ::after, le ::before et le ::after du bloc) à ce que dessine le module d'effet (opacité et matrice de
// chaque sprite copié). Un écart se lit en pixels de l'écran (densité 2) pour une translation, en nombre pour une matrice ou une opacité.
// Usage : node valeurs-effets-pose.mjs <dépôt> [styles] [genres] [instants en ms, séparés par des virgules]
//   POSITION=<rang dans la ligne> (4 par défaut)  COLONNE=1 (la version verticale)
// Le CSS est joué sur un bloc posé à la main dans la grille de la page chargée, ses animations mises en pause à chaque instant (currentTime,
// délai compris) ; l'effet est joué dans Node, sur un contexte qui note la matrice et l'opacité de chaque drawImage.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9402
const [, , dossier = '.', LISTE = 'verre,neon,gemme,uni', GENRES = 'allume,efface', TEMPS = '20,60,100,140,180,220,260,300'] = process.argv
const racine = existsSync(join(dossier, 'index.html')) ? dossier : join(process.cwd(), dossier)
const POSITION = Number(process.env.POSITION ?? 4)
const VERTICAL = Boolean(process.env.COLONNE)
const DENSITE = 2
const profil = mkdtempSync(join(tmpdir(), 'bs-ve-'))
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }
const serveur = createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(racine, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(8802, '127.0.0.1')
let ws, id = 0
const attentes = new Map()
async function connecter() {
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((x) => x.type === 'page'); if (p) return p.webSocketDebuggerUrl } catch {}
    await attendre(200)
  }
  throw new Error('Chrome ne répond pas')
}
const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; attentes.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const evalJs = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails)); return r.result.value }
const J = JSON.stringify
const BASE = 'http://127.0.0.1:8802/'
// Les durées du jeu à la vitesse « Normal » (BS98, src/pose/vitesse-effacement.js).
const { dureesEffacement } = await import(pathToFileURL(join(racine, 'src/pose/vitesse-effacement.js')).href)
const dureeDe = (style, genre) => dureesEffacement(style)[genre] || 500 // l'Uni n'a pas d'allumage

// --- Le CSS ------------------------------------------------------------------------------------------

// Pose un bloc d'essai (comme ecran.js : --col, --duree, les classes allume/efface et v), met ses animations en pause à chaque instant et rend
// le style calculé de ses éléments.
const LIRE_CSS = (genre, duree, position, vertical, temps) => `(async () => {
  const grille = document.getElementById('pose-grille')
  const cell = parseFloat(getComputedStyle(document.getElementById('pose')).getPropertyValue('--cell'))
  const caseEl = document.createElement('div')
  caseEl.className = 'pose-case occupee'
  caseEl.style.cssText = 'position:absolute;left:0;top:0;width:' + (cell - 2) + 'px;height:' + (cell - 2) + 'px;background:none;grid-area:auto'
  const bloc = document.createElement('div')
  bloc.className = 'pose-bloc'
  bloc.dataset.largeur = '1'
  bloc.style.cssText = '--couleur:#cc3333;--col:' + ${position} + ';--duree:' + ${duree} + 'ms'
  bloc.append(document.createElement('i'))
  caseEl.append(bloc)
  grille.append(caseEl)
  bloc.classList.toggle('v', ${vertical})
  bloc.classList.add(${J(genre)})
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const anims = bloc.getAnimations({ subtree: true })
  for (const a of anims) a.pause()
  const i = bloc.querySelector(':scope > i')
  const lire = (el, pseudo) => { const s = getComputedStyle(el, pseudo); return { opacite: parseFloat(s.opacity), transform: s.transform, filtre: s.filter, contenu: pseudo ? s.content : 'x', affiche: s.display } }
  const sorties = []
  for (const t of ${J(temps)}) {
    for (const a of anims) a.currentTime = t
    sorties.push({ t, i: lire(i), iApres: lire(i, '::after'), blocAvant: lire(bloc, '::before'), blocApres: lire(bloc, '::after'), bloc: lire(bloc) })
  }
  caseEl.remove()
  return { cell, anims: anims.length, sorties }
})()`

// "matrix(a, b, c, d, e, f)" ou "none" -> [a, b, c, d, e, f]
const matrice = (t) => (t && t !== 'none' ? t.replace(/matrix\(|\)/g, '').split(',').map(Number) : [1, 0, 0, 1, 0, 0])
const produit = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
// brightness(x) -> x
const eclat = (f) => (f && f !== 'none' ? Number(/brightness\(([\d.]+)\)/.exec(f)?.[1] ?? 1) : 1)

// --- Le canvas ---------------------------------------------------------------------------------------

// Un contexte qui note, pour chaque drawImage, la matrice courante et l'opacité ; le sprite se reconnaît à son abscisse de découpe.
function contexteNote(noms) {
  let m = [1, 0, 0, 1, 0, 0]
  const pile = []
  const dessins = []
  const etat = { globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none' }
  const ctx = new Proxy(etat, {
    get: (o, k) => {
      if (k === 'save') return () => pile.push([m, o.globalAlpha, o.globalCompositeOperation])
      if (k === 'restore') return () => { [m, o.globalAlpha, o.globalCompositeOperation] = pile.pop() }
      if (k === 'translate') return (x, y) => { m = produit(m, [1, 0, 0, 1, x, y]) }
      if (k === 'scale') return (x, y) => { m = produit(m, [x, 0, 0, y, 0, 0]) }
      if (k === 'rotate') return (a) => { m = produit(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]) }
      if (k === 'transform') return (a, b, c, d, e, f) => { m = produit(m, [a, b, c, d, e, f]) }
      if (k === 'drawImage') return (img, sx, sy, sl, sh, dx, dy, dl, dh) => dessins.push({ nom: noms[sx], m, alpha: o.globalAlpha, mode: o.globalCompositeOperation, filtre: o.filter, dx, dy, dl, dh })
      if (k in o) return o[k]
      return () => {}
    },
    set: (o, k, v) => { o[k] = v; return true },
  })
  return { ctx, dessins }
}

// Joue l'effet à l'instant t : la liste des sprites dessinés, avec l'opacité (produit des opacités) et le déplacement du centre du bloc.
function jouer(effet, genre, t, duree, cote) {
  const noms = []
  const sprite = (nom) => { if (!noms.includes(nom)) noms.push(nom); return { x: noms.indexOf(nom), y: 0, l: cote, h: cote, marge: 0, dx: 0, dy: 0 } }
  const { ctx, dessins } = contexteNote(noms)
  const x = 100, y = 200
  effet[genre]({ ctx, planche: {}, sprite, couleur: '#cc3333', x, y, cote, densite: DENSITE, t, duree, position: POSITION, cols: 10, vertical: VERTICAL, ligne: 9, col: POSITION, apres: [] })
  const cx = x + cote / 2, cy = y + cote / 2
  return dessins.map((d) => {
    // Le sprite copié à sa taille de planche (cote) ou redimensionné par le drawImage lui-même (peindreEchelle) : l'échelle du dessin
    // s'ajoute à la matrice, autour du centre de la copie.
    const ex = d.dl / cote, ey = d.dh / cote
    const px = d.dx + d.dl / 2, py = d.dy + d.dh / 2
    const centre = [d.m[0] * px + d.m[2] * py + d.m[4], d.m[1] * px + d.m[3] * py + d.m[5]]
    return { nom: d.nom, alpha: d.alpha, mode: d.mode, filtre: d.filtre, lin: [d.m[0] * ex, d.m[1] * ex, d.m[2] * ey, d.m[3] * ey], dep: [centre[0] - cx, centre[1] - cy] }
  })
}

// --- Comparaison -------------------------------------------------------------------------------------

// Pour chaque style et genre, quels sprites répondent à quel élément du CSS : [nom du sprite, [chemins des éléments dont les opacités et
// transformations se multiplient]].
const CORRESPONDANCES = {
  verre: {
    allume: [['eclat', ['iApres']], ['eclatV', ['iApres']]],
    efface: [['eclatA:#cc3333', ['i']], ['eclatB:#cc3333', ['blocAvant']], ['eclatC:#cc3333', ['blocApres']]],
  },
  neon: {
    allume: [['bloc:#cc3333', ['i']]],
    efface: [['eteint:#cc3333', ['i']], ['halo:#cc3333', ['i', 'iApres']]],
  },
  gemme: {
    allume: [['bloc:#cc3333', ['i']], ['balayage', ['blocApres']], ['balayageV', ['blocApres']]],
    efface: [['bloc:#cc3333', ['i']], ['etoiles:#cc3333', ['blocApres']]],
  },
  uni: {
    allume: [],
    efface: [['bloc:#cc3333', ['i']]],
  },
}

async function main() {
  ws = new WebSocket(await connecter())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(JSON.stringify(d.error))) : a.res(d.result) }
  })
  await cdp('Page.enable'); await cdp('Runtime.enable')
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 800, deviceScaleFactor: DENSITE, mobile: true })
  const effets = (await import(pathToFileURL(join(racine, 'src/pose/effets.js')).href)).EFFETS
  // Les rotations qu'un effet a éteintes pour le coût (ROTATION_ECLATS du Verre, ROTATION_PIERRE de la Gemme : 0) : la matrice attendue est alors celle du CSS sans sa rotation.
  const sansRotation = new Set()
  if ((await import(pathToFileURL(join(racine, 'src/pose/effet-verre.js')).href)).ROTATION_ECLATS === 0) for (const n of ['eclatA', 'eclatB', 'eclatC']) sansRotation.add(`verre:${n}`)
  if ((await import(pathToFileURL(join(racine, 'src/pose/effet-gemme.js')).href)).ROTATION_PIERRE === 0) sansRotation.add('gemme:bloc')
  const temps = TEMPS.split(',').map(Number)
  let pireGlobal = 0
  for (const style of LISTE.split(',')) {
    await cdp('Page.navigate', { url: BASE }); await attendre(300)
    await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose'); localStorage.setItem('block-pose.meilleur', '2000000'); localStorage.setItem('block-pose.style', ${J(style)}) })()`)
    await cdp('Page.navigate', { url: BASE }); await attendre(1500)
    for (const genre of GENRES.split(',')) {
      const duree = dureeDe(style, genre)
      const css = await evalJs(LIRE_CSS(genre, duree, POSITION, VERTICAL, temps))
      const cote = css.cell * DENSITE
      const vu = effets[style]
      console.log(`\n${style} ${genre} ${VERTICAL ? 'colonne' : 'ligne'} place ${POSITION}, durée ${duree} ms, ${css.anims} animations CSS`)
      for (const s of css.sorties) {
        const dessins = jouer(vu, genre, s.t, duree, cote)
        const lignes = []
        for (const [nom, chemins] of CORRESPONDANCES[style][genre]) {
          if (nom.endsWith('V') !== VERTICAL && /^(eclat|balayage)V?$/.test(nom)) continue // la bande d'une colonne ou d'une ligne, pas les deux
          const d = dessins.filter((x) => x.nom === nom && x.mode === 'source-over')
          const el = chemins.map((c) => s[c])
          let opacite = el.reduce((p, e) => p * e.opacite, 1)
          const m = el.map((e) => matrice(e.transform)).reduce(produit, [1, 0, 0, 1, 0, 0])
          const visible = opacite > 0.003
          if (!d.length) { if (visible) lignes.push(`${nom} : le CSS le montre (opacité ${opacite.toFixed(3)}) et le canvas non`); continue }
          if (d.length > 1) lignes.push(`${nom} : dessiné ${d.length} fois`)
          const x = d[0]
          const ecartAlpha = Math.abs(x.alpha - opacite)
          // la translation du centre : en px de l'écran ; la partie linéaire : sans le biais d'une bande (c, d du CSS), qui est dans le sprite
          const ecartDep = Math.hypot(x.dep[0] - m[4] * DENSITE, x.dep[1] - m[5] * DENSITE)
          const sansBiais = nom.startsWith('balayage')
          const norme = Math.hypot(m[0], m[1])
          const attendue = sansRotation.has(`${style}:${nom.split(':')[0]}`) && genre === 'efface' ? [norme, 0, 0, norme] : m.slice(0, 4)
          const ecartLin = sansBiais ? 0 : Math.max(...x.lin.map((v, i) => Math.abs(v - attendue[i])))
          const bad = ecartAlpha > 0.01 || ecartDep > 0.6 || ecartLin > 0.01
          pireGlobal = Math.max(pireGlobal, ecartAlpha * 100, ecartDep, ecartLin * 100)
          lignes.push(`${bad ? '✗' : '✓'} ${nom.padEnd(14)} opacité ${opacite.toFixed(3)} / ${x.alpha.toFixed(3)}  déplacement ${(m[4] * DENSITE).toFixed(2)},${(m[5] * DENSITE).toFixed(2)} / ${x.dep[0].toFixed(2)},${x.dep[1].toFixed(2)}  matrice ${m.slice(0, 4).map((v) => v.toFixed(3)).join(' ')} / ${x.lin.map((v) => v.toFixed(3)).join(' ')}`)
        }
        if (style === 'uni' && genre === 'efface') {
          // l'éclat : les passes « lighter » (bloc opaque) ou le filtre brightness() du canvas (bloc qui s'estompe)
          const passes = dessins.filter((x) => x.mode === 'lighter')
          const filtre = dessins.find((x) => x.filtre && x.filtre !== 'none')
          const k = filtre ? eclat(filtre.filtre) - 1 : passes.reduce((p, x) => p + x.alpha / (dessins[0].alpha || 1), 0)
          const brillance = eclat(s.i.filtre)
          // Tant que le bloc est opaque l'éclat est exact (« lighter ») ; quand il s'estompe, un voile blanc le remplace (effet-uni.js, voile) : ce n'est pas comparable.
          const voile = dessins.length && s.i.opacite < 1 && brillance > 1.05
          const bad = !voile && Math.abs(k - (brillance - 1)) > 0.02 && !(brillance <= 1 && k < 0.01)
          lignes.push(`${voile ? '~' : bad ? '✗' : '✓'} éclat (brightness) ${brillance.toFixed(3)} / ${voile ? 'voile blanc' : (1 + k).toFixed(3)}`)
        }
        console.log(`  t=${String(s.t).padStart(3)} ms\n    ${lignes.join('\n    ')}`)
      }
    }
  }
  console.log(`\npire écart : ${pireGlobal.toFixed(2)} (centièmes d'opacité, pixels, centièmes de matrice)`)
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
