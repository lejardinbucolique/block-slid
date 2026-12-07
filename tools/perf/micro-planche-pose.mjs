// Ce que coûte la photographie de la planche de sprites d'un style (BS104 : le Bois en photographie sept fois plus, une variante de bloc par case
// voisine), sans le jeu autour : la planche d'un style, refaite REPETITIONS fois (une taille de case différente à chaque fois pour passer le cache),
// durée rendue par la planche elle-même (lecture du CSS, image, dessin), en ms, au CPU ralenti de RATE (1 par défaut : le PC), avec sa taille.
// Usage : RATE=6 node micro-planche-pose.mjs <dépôt> [styles]
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = Number(process.env.PORT_CHROME ?? 9431)
const PORT_SERVEUR = Number(process.env.PORT_SERVEUR ?? 8831)
const [, , dossier, LISTE = 'bois,bonbon,uni'] = process.argv
const RATE = Number(process.env.RATE ?? 1)
const REPETITIONS = Number(process.env.REPETITIONS ?? 4)

const profil = mkdtempSync(join(tmpdir(), 'bs-planche-'))
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }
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
  await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose') })()`)
  await cdp('Page.navigate', { url: `http://127.0.0.1:${PORT_SERVEUR}/index.html` }); await attendre(1800)
  await cdp('Emulation.setCPUThrottlingRate', { rate: RATE })
  for (const style of LISTE.split(',')) {
    const r = await evalJs(`(async () => {
      const { planche } = await import('/src/pose/sprites.js')
      const { PALETTE } = await import('/src/pose/couleurs.js')
      const { effetDuStyle } = await import('/src/pose/effets.js')
      const couleurs = [...PALETTE.map((c) => c.valeur), '#8a8a8a']
      const variables = document.getElementById('pose')?.style.cssText ?? ''
      const duree = []
      let taille = null
      for (let k = 0; k < ${REPETITIONS}; k++) {
        const p = await planche({ style: ${JSON.stringify(style)}, cellule: 38 + k, densite: 2.625, couleurs, morceaux: effetDuStyle(${JSON.stringify(style)}).morceaux, variables })
        duree.push(p.duree)
        taille = [p.canvas.width, p.canvas.height, p.sprites.size]
      }
      duree.sort((a, b) => a - b)
      return { duree, taille }
    })()`)
    console.log(`${style.padEnd(7)} CPU x${RATE} photographie de la planche, ms : ${r.duree.join(' ')} (médiane ${r.duree[Math.floor(r.duree.length / 2)]}) ; planche ${r.taille[0]}x${r.taille[1]} px, ${r.taille[2]} sprites`)
  }
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
