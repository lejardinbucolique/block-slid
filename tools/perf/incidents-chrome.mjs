// Essai du journal des incidents dans un vrai Chrome (BS88) : page servie avec son service worker, Chrome tué (taskkill /F) pendant que la
// page est visible, juste après qu'elle est passée en caché, ou figée par une boucle ; puis rechargement voulu et fermeture normale.
// Pour chaque cas, relance Chrome sur le même profil et lit la ligne des réglages au premier affichage.
// Usage : node tools/perf/incidents-chrome.mjs <dossier du dépôt>
// Le passage en caché est simulé dans la page (visibilityState redéfini puis visibilitychange) : Chrome headless ne cache pas un onglet seul.
import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9397
const racine = process.argv[2] ?? '.'
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(racine, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(8797, '127.0.0.1')
const URL_JEU = 'http://127.0.0.1:8797/'
const profil = mkdtempSync(join(tmpdir(), 'bs-incidents-'))

let chrome, ws, id = 0
const attentes = new Map()
async function lancer() {
  chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((x) => x.type === 'page'); if (p) { await brancher(p.webSocketDebuggerUrl); return } } catch {}
    await attendre(200)
  }
  throw new Error('Chrome ne répond pas')
}
async function brancher(url) {
  ws = new WebSocket(url)
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(d.error.message)) : a.res(d.result) } })
}
const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; attentes.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const evalJs = async (expr, attendrePromesse = true) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: attendrePromesse }); return r.result?.value }
function tuer() { try { execSync(`taskkill /F /T /PID ${chrome.pid}`, { stdio: 'ignore' }) } catch {} }
async function ouvrir() { await cdp('Page.enable'); await cdp('Page.navigate', { url: URL_JEU }); await attendre(2500) }
// Ce que montrent les réglages au premier affichage : le résumé, et les lignes du détail.
const lire = () => evalJs(`(() => { const el = document.getElementById('incidents'); return { visible: !el.hidden, resume: el.querySelector('summary').textContent, detail: el.querySelector('pre').textContent, sw: !!navigator.serviceWorker.controller } })()`)
async function relireApres(nom) {
  await attendre(1500)
  await lancer(); await ouvrir()
  const r = await lire()
  console.log(`\n== ${nom} (service worker actif : ${r.sw})\n${r.resume}\n${r.detail.split('\n').slice(0, 4).join('\n')}`)
  await evalJs(`localStorage.removeItem('appli.incidents')`)
  return r
}

await lancer(); await ouvrir()
await evalJs(`navigator.serviceWorker.ready.then(() => 1)`); await cdp('Page.reload'); await attendre(2500)
await evalJs(`localStorage.removeItem('appli.incidents')`)

// Chrome n'écrit le localStorage sur disque qu'après quelques secondes : attendre DISQUE avant de tuer, sauf là où le cas l'interdit.
const DISQUE = 7000
const cas = []
// 1. Processus tué, page visible.
await attendre(DISQUE); tuer(); cas.push(['tuée visible', await relireApres('processus tué, page visible'), /fin brutale/])
// 2. Page passée en caché, tuée dans la seconde.
await attendre(DISQUE)
await evalJs(`Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); 1`)
await attendre(300); tuer(); cas.push(['cachée puis tuée', await relireApres('cachée puis tuée dans la seconde'), /fin brutale|fin suspecte/])
// 3. Page figée par une boucle, puis tuée.
await attendre(DISQUE)
await evalJs(`setTimeout(() => { const f = Date.now() + 20000; while (Date.now() < f); }, 0); 1`)
await attendre(4000); tuer(); cas.push(['figée puis tuée', await relireApres('figée 4 s puis tuée'), /fin brutale/])
// 4. Rechargement voulu, puis l'utilisateur quitte la page (pagehide) et ferme Chrome normalement : tuer Chrome perdrait ici des
// écritures du localStorage pas encore sur disque, ce qu'une vraie fermeture ne fait pas.
await attendre(DISQUE); await cdp('Page.reload'); await attendre(DISQUE)
await cdp('Page.navigate', { url: 'about:blank' }); await attendre(1000)
await cdp('Browser.close').catch(() => {}); await attendre(2000); tuer()
cas.push(['rechargement puis sortie', await relireApres('rechargement voulu puis sortie de la page'), null])
let ok = true
for (const [nom, r, attendu] of cas) {
  const lignes = r.detail.split('\n').filter((l) => !/ lancement : /.test(l))
  const alarmes = lignes.filter((l) => /fin brutale|fin suspecte/.test(l))
  const bon = attendu ? attendu.test(r.detail) && r.visible : alarmes.length === 0
  ok &&= bon
  console.log(`${bon ? 'OK ' : 'KO '} ${nom}`)
}
tuer(); process.exit(ok ? 0 : 1)
