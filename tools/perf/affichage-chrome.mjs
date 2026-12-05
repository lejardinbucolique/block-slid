// Essai du relevé de l'affichage dans un vrai Chrome (BS89) : la page reste 10 s sans rien faire (aucune ligne attendue), puis une boucle
// fige le fil principal 2 s (« trou d'affichage », et « longue tâche » si Chrome la donne), puis la page est gelée et reprise par CDP
// (Page.setWebLifecycleState : « gel » puis « reprise »). Lit les lignes du journal après chaque cas.
// Usage : node tools/perf/affichage-chrome.mjs <dossier du dépôt>
import { spawn, execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9398
const racine = process.argv[2] ?? '.'
const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const serveur = createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname
  if (p.endsWith('/')) p += 'index.html'
  const f = join(racine, p)
  if (!existsSync(f)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  res.end(readFileSync(f))
}).listen(8798, '127.0.0.1')
const profil = mkdtempSync(join(tmpdir(), 'bs-affichage-'))
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
let ws, id = 0
const attentes = new Map()
for (let i = 0; i < 50 && !ws; i++) {
  try { const p = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl) } catch {}
  if (!ws) await attendre(200)
}
await new Promise((r) => ws.addEventListener('open', r))
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && attentes.has(d.id)) { attentes.get(d.id)(d.result); attentes.delete(d.id) } })
const cdp = (method, params = {}) => new Promise((res) => { const n = ++id; attentes.set(n, res); ws.send(JSON.stringify({ id: n, method, params })) })
const evalJs = async (expr) => (await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value
const lignes = () => evalJs(`JSON.parse(localStorage.getItem('appli.incidents') || '[]').map((x) => x.type + ' : ' + x.detail)`)

await cdp('Page.enable'); await cdp('Page.navigate', { url: 'http://127.0.0.1:8798/' }); await attendre(3000)
await evalJs(`localStorage.removeItem('appli.incidents'); 1`)
const cas = []
await attendre(10000)
cas.push(['10 s sans rien faire : aucune ligne', await lignes(), (l) => l.length === 0])
await evalJs(`setTimeout(() => { const f = performance.now() + 2000; while (performance.now() < f); }, 0); 1`)
await attendre(3500)
cas.push(["boucle de 2 s : trou d'affichage", await lignes(), (l) => l.some((x) => /^trou d'affichage : \d+ ms sans image/.test(x))])
await evalJs(`localStorage.removeItem('appli.incidents'); 1`)
await cdp('Page.setWebLifecycleState', { state: 'frozen' }); await attendre(3000); await cdp('Page.setWebLifecycleState', { state: 'active' }); await attendre(1000)
cas.push(['gel puis reprise', await lignes(), (l) => l.some((x) => /^gel/.test(x)) && l.some((x) => /^reprise : page reprise, gelée \d+ s/.test(x))])
let ok = true
for (const [nom, l, test] of cas) { const bon = test(l); ok &&= bon; console.log(`${bon ? 'OK ' : 'KO '} ${nom}\n   ${l.join('\n   ')}`) }
try { execSync(`taskkill /F /T /PID ${chrome.pid}`, { stdio: 'ignore' }) } catch {}
serveur.close(); process.exit(ok ? 0 : 1)
