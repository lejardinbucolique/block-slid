// Le coût d'un effet d'effacement de la grille dessinée, sans le jeu autour (BS104) : 40 cases (quatre lignes) dessinées d'un coup, à plusieurs
// instants de l'effacement, dans un vrai canvas de Chrome (sans GPU, comme le banc pose-rendu-pose.mjs), le tracé forcé à chaque image par une
// lecture de pixel. Rend le temps par image en ms (médiane de REPETITIONS passes), au CPU ralenti de RATE (1 par défaut : le PC).
// Usage : RATE=1 node micro-effet-pose.mjs <dépôt> [style] [instants en part de l'étape, ex. 0.1,0.3,0.5,0.7]
//   La planche de sprites est factice (un dégradé) : seul le coût du tracé et des copies compte, pas l'aspect.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = Number(process.env.PORT_CHROME ?? 9421)
const PORT_SERVEUR = Number(process.env.PORT_SERVEUR ?? 8821)
const [, , dossier, STYLE = 'bois', INSTANTS = '0.1,0.25,0.4,0.55,0.7,0.85'] = process.argv
const RATE = Number(process.env.RATE ?? 1)
const REPETITIONS = Number(process.env.REPETITIONS ?? 7)
const DUREE = Number(process.env.DUREE ?? 1500)

const profil = mkdtempSync(join(tmpdir(), 'bs-micro-'))
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' }
const serveur = createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(dossier, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(PORT_SERVEUR, '127.0.0.1')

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

async function main() {
  ws = new WebSocket(await connecter())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(JSON.stringify(d.error))) : a.res(d.result) }
  })
  await cdp('Page.enable'); await cdp('Runtime.enable')
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 800, deviceScaleFactor: 2.625, mobile: true })
  await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT_SERVEUR}/index.html` }); await attendre(800)
  await cdp('Emulation.setCPUThrottlingRate', { rate: RATE })
  const r = await evalJs(`(async () => {
    const { effetDuStyle } = await import('/src/pose/effets.js')
    const effet = effetDuStyle(${JSON.stringify(STYLE)})
    const cote = 100, marge = 12
    const planche = document.createElement('canvas'); planche.width = 300; planche.height = 300
    const g = planche.getContext('2d'); const d = g.createLinearGradient(0, 0, 0, 300); d.addColorStop(0, '#d9a066'); d.addColorStop(1, '#a8703c'); g.fillStyle = d; g.fillRect(0, 0, 300, 300)
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(60,30,5,.3)'; g.fillRect(0, i * 10, 300, 1) }
    const cv = document.createElement('canvas'); cv.width = 1100; cv.height = 700; document.body.append(cv)
    const ctx = cv.getContext('2d')
    const sprite = () => ({ x: 20, y: 20, l: cote + 2 * marge, h: cote + 2 * marge, marge })
    const couleurs = ['#2a6fdb', '#f57c00', '#3aa655', '#9b44c8', '#f4c20d', '#0aa5a8', '#d62839', '#a6d21f', '#d81b86', '#6e4a2e']
    const instants = ${JSON.stringify(INSTANTS)}.split(',').map(Number)
    const duree = ${DUREE}
    const passe = (p) => {
      ctx.clearRect(0, 0, 1100, 700)
      const apres = []
      for (let l = 0; l < 4; l++) for (let col = 0; col < 10; col++) {
        const c = { ctx, planche, sprite, couleur: couleurs[(l * 3 + col) % 10], x: 10 + col * 104, y: 20 + l * 104, cote, densite: 2.625, t: p * duree, duree, position: col, cols: 10, vertical: false, ligne: 6 + l, col, graine: 3, apres }
        effet.efface(c)
      }
      for (const f of apres) f()
      ctx.getImageData(0, 0, 1, 1)
    }
    for (const p of instants) passe(p) // chauffe : tirages, caches
    const res = {}
    for (const p of instants) {
      const ts = []
      for (let k = 0; k < ${REPETITIONS}; k++) { const t0 = performance.now(); passe(p); ts.push(performance.now() - t0) }
      ts.sort((a, b) => a - b); res[p] = Math.round(ts[Math.floor(ts.length / 2)] * 10) / 10
    }
    return res
  })()`)
  const valeurs = Object.values(r)
  console.log(`${STYLE} CPU x${RATE} ms par image (40 cases) : ${Object.entries(r).map(([p, v]) => `${p}:${v}`).join(' ')}  | moyenne ${(valeurs.reduce((a, b) => a + b, 0) / valeurs.length).toFixed(1)}`)
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
