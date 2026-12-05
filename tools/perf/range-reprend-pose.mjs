// Le trou d'affichage de block-pose quand on range une pièce dans la future main puis qu'on en reprend une aussitôt (BS90).
// CPU ralenti, Chrome headless, vrai geste au doigt aux niveaux 1 et 2 (la future main se joue) : la pièce de la main est lâchée sur une
// place de la future main, puis le doigt reprend une pièce tout de suite. Pour chaque phase (rangement, reprise, relâche), rapporte les
// images (la plus longue, le nombre au-dessus de 33 ms et de 100 ms) et ce que Chrome y passe (style, mise en page, tâche) ; avec TRACE=1,
// le détail de la trace (peinture, rastérisation, composition) et le nombre et la surface des couches.
// Usage : RATE=6 node range-reprend-pose.mjs <dépôt> [styles] [largeur] [hauteur]
//   NIVEAU=1  GESTES=4 (répétitions)  TRACE=1  GPU=1 (sans --disable-gpu)  CSS="…" (règle d'essai)  SANS_FOND=1 (sans fil de travail)
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9399
const [, , dossier, LISTE = 'uni,marbre', LARG = '412', HAUT = '800'] = process.argv
const W = Number(LARG), H = Number(HAUT)
const STYLES = LISTE.split(',')
const racine = existsSync(join(dossier, 'index.html')) ? dossier : join(process.cwd(), 'maj', dossier)
const M = await import(pathToFileURL(join(racine, 'src/pose/index.js')).href)
const { depuisTexte, exporterPartie, PALETTE } = M

const profil = mkdtempSync(join(tmpdir(), 'bs-rr-'))
const options = ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank']
if (!process.env.GPU) options.splice(1, 0, '--disable-gpu')
const chrome = spawn(CHROME, options, { stdio: 'ignore' })
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const serveur = createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(racine, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(8799, '127.0.0.1')

let ws, id = 0
const attentes = new Map()
const evenements = []
let couches = []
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
const BASE = 'http://127.0.0.1:8799/'
const f1 = (x) => String(Math.round(x * 10) / 10)

const ids = PALETTE.map((c) => c.id)
const reserve = { supprimer: 3, tourner: 3, changer: 3, annuler: 3 }
const defi = { points: 99999, coups: 8, scoreDebut: 0, coupsFaits: 0 }
const niveau = Number(process.env.NIVEAU ?? 1)
function partie() {
  const e = depuisTexte({ enCours: ['coin.0', 'barre3.0', 'carre2.0'], suivantes: ['bloc.0', 'barre2.0', 'coin.0'], reserve, niveau, graine: 5, defi })
  const ex = JSON.parse(J(exporterPartie(e)))
  ex.grille = Array.from({ length: 10 }, (_, l) => Array.from({ length: 10 }, (_, c) => ((l + c * 2) % 5 === 0 || l < 2 ? null : ids[(l * 3 + c) % 20])))
  ex.enCours = ex.enCours.map((p, i) => ({ ...p, couleur: ['framboise', 'turquoise', 'citron'][i] }))
  ex.suivantes = ex.suivantes.map((p, i) => ({ ...p, couleur: ['orange', 'violet', 'sapin'][i] }))
  return ex
}
async function charger(style) {
  await cdp('Page.navigate', { url: BASE }); await attendre(300)
  await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose'); localStorage.setItem('block-pose.meilleur', '2000000'); localStorage.setItem('block-pose.style', ${J(style)});
    localStorage.setItem('block-pose.reserve', ${J(J(reserve))}); localStorage.setItem('block-pose.partie', ${J(J(partie()))}) })()`)
  await cdp('Page.navigate', { url: BASE }); await attendre(1800)
  if (process.env.CSS) await evalJs('(() => { const s = document.createElement("style"); s.textContent = ' + J(process.env.CSS) + '; document.head.appendChild(s) })()')
  await attendre(300)
}
const toucher = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
const cellule = () => evalJs(`parseFloat(getComputedStyle(document.getElementById('pose')).getPropertyValue('--cell'))`)
const places = () => evalJs(`(() => [...document.querySelectorAll('#pose-main .pose-emplacement, #pose-apercu .pose-emplacement')].map((s) => { const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, vide: !s.querySelector('.pose-piece') } }))()`)
const metriques = async () => Object.fromEntries((await cdp('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
const instrumenter = () => evalJs(`(() => { window.__t = []; const f = (t) => { window.__t.push(t); window.__r = requestAnimationFrame(f) }; window.__r = requestAnimationFrame(f); return 1 })()`)
const lire = () => evalJs(`(() => { cancelAnimationFrame(window.__r); const t = window.__t; const d = t.slice(1).map((x, i) => x - t[i]); const max = d.reduce((m, x) => Math.max(m, x), 0); return { imgs: d.length, max, plus33: d.filter((x) => x > 33.4).length, plus100: d.filter((x) => x > 100).length } })()`)

async function phase(f) {
  const m0 = await metriques(); await instrumenter()
  await f()
  const r = await lire(); const m1 = await metriques()
  return { ...r, tache: (m1.TaskDuration - m0.TaskDuration) * 1000, style: (m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000, mise: (m1.LayoutDuration - m0.LayoutDuration) * 1000, recalcs: m1.RecalcStyleCount - m0.RecalcStyleCount, nbmise: m1.LayoutCount - m0.LayoutCount }
}
async function glisser(de, vers, n = 12) {
  await toucher('touchStart', de.x, de.y); await attendre(60)
  for (let s = 1; s <= n; s++) { await toucher('touchMove', de.x + ((vers.x - de.x) * s) / n, de.y + ((vers.y - de.y) * s) / n); await attendre(8) }
  await attendre(80)
}

function resumeTrace() {
  const parNom = new Map()
  for (const e of evenements) if (e.ph === 'X') {
    const a = parNom.get(e.name) ?? { n: 0, dur: 0, max: 0 }
    a.n++; a.dur += e.dur / 1000; a.max = Math.max(a.max, e.dur / 1000); parNom.set(e.name, a)
  }
  const voulus = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'RasterTask', 'ImageDecodeTask', 'Decode Image', 'DrawFrame', 'GPUTask', 'FunctionCall', 'EventDispatch', 'UpdateLayer']
  return voulus.filter((v) => parNom.has(v)).map((v) => { const a = parNom.get(v); return `${v} x${a.n} ${f1(a.dur)} ms (max ${f1(a.max)})` }).join(' | ')
}

async function main() {
  ws = new WebSocket(await connecter())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(JSON.stringify(d.error))) : a.res(d.result) }
    else if (d.method === 'Tracing.dataCollected') evenements.push(...d.params.value)
    else if (d.method === 'Tracing.tracingComplete') globalThis.__fin?.()
    else if (d.method === 'LayerTree.layerTreeDidChange') couches = d.params.layers ?? couches
  })
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Performance.enable')
  if (process.env.SANS_FOND) await cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.Worker = undefined' })
  await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true })
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true })
  const RATE = Number(process.env.RATE ?? 6)
  await cdp('Emulation.setCPUThrottlingRate', { rate: RATE })
  const GESTES = Number(process.env.GESTES ?? 4)
  for (const style of STYLES) {
    await charger(style)
    if (process.env.TRACE) { await cdp('DOM.enable'); await cdp('LayerTree.enable') }
    const lignes = []
    for (let g = 0; g < GESTES; g++) {
      const p = await places()
      // main : places 0 à 2, future main : places 3 à 5. La pièce 0 va dans la future main (place 3, échange), la pièce 1 est reprise aussitôt.
      if (process.env.TRACE) { evenements.length = 0; await cdp('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,blink,cc,gpu,viz', transferMode: 'ReportEvents' }) }
      // Le doigt tient la pièce 1,8 case plus bas que son centre : pour que la pièce couvre la place visée, le doigt va plus bas.
      const cell = await cellule()
      if (g === 0 && process.env.DEBUG) console.log(J({ cell, p }))
      const A = await phase(async () => { await glisser(p[0], { x: p[3].x, y: p[3].y + 2.8 * cell }); await toucher('touchEnd'); await attendre(30) })
      const rangee = await evalJs(`(() => { const e = JSON.parse(localStorage.getItem('block-pose.partie')); return e.enCours.map((x) => x?.id).join(',') + ' / ' + e.suivantes.map((x) => x?.id).join(',') })()`)
      const B = await phase(async () => { await glisser(p[1], { x: p[1].x, y: p[1].y - 120 }, 6); await attendre(200) })
      const C = await phase(async () => { await toucher('touchEnd'); await attendre(900) })
      let trace = ''
      if (process.env.TRACE) {
        const fini = new Promise((r) => { globalThis.__fin = r }); await cdp('Tracing.end'); await fini
        trace = resumeTrace()
      }
      lignes.push({ A, B, C })
      const fmt = (n, x) => `${n}: image max ${f1(x.max).padStart(6)} ms (${x.plus33} >33, ${x.plus100} >100) tâches ${f1(x.tache).padStart(6)} ms style ${f1(x.style)} ms x${x.recalcs} mise ${f1(x.mise)} ms x${x.nbmise}`
      console.log(`${style.padEnd(7)} geste ${g + 1} (main / future main après le rangement : ${rangee})  ${fmt('rangement', A)}  |  ${fmt('reprise', B)}  |  ${fmt('relâche', C)}`)
      if (trace) console.log(`   TRACE ${trace}`)
      if (process.env.TRACE && couches.length) {
        const surface = couches.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0)
        console.log(`   COUCHES ${couches.length} (${couches.filter((l) => l.drawsContent).length} dessinent), surface ${f1(surface / 1e6)} Mpx CSS, ${f1((surface * 4 * 4) / 1e6)} Mo à l'échelle 2`)
      }
      await charger(style)
    }
    const pire = (ph) => Math.max(...lignes.map((l) => l[ph].max))
    console.log(`${style.padEnd(7)} PIRE image : rangement ${f1(pire('A'))} ms, reprise ${f1(pire('B'))} ms, relâche ${f1(pire('C'))} ms (CPU ralenti x${RATE}, niveau ${niveau})`)
  }
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
