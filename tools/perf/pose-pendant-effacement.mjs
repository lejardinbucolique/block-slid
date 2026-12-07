// Le jeu pendant un effacement (BS98) : une pose complète une ligne ; pendant que l'effacement se joue, le doigt reprend une autre pièce et la
// pose sur une case que l'effacement libère. Vérifie, dans Chrome (CPU normal), que :
//   - le score est déjà celui d'après le coup quand l'effacement commence (rien n'attend sa fin) ;
//   - la pièce suivante se prend et se pose sans couper l'effacement (le canvas des effets joue encore après la pose) ;
//   - la case reprise garde son bloc neuf, les autres cases de la ligne disparaissent, et le canvas finit caché ;
//   - aucune erreur de page.
// Usage : node pose-pendant-effacement.mjs <dépôt> [styles]   VITESSE=<0 à 4>  GRILLE=0 (la grille en éléments, comme avant)
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, extname } from 'node:path'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = 9403
const [, , dossier = '.', LISTE = 'marbre,metal,laine,papier,uni'] = process.argv
const racine = existsSync(join(dossier, 'index.html')) ? dossier : join(process.cwd(), dossier)
const { depuisTexte, exporterPartie, PALETTE } = await import(pathToFileURL(join(racine, 'src/pose/index.js')).href)
const GRILLE = process.env.GRILLE !== '0'
const VITESSE = process.env.VITESSE ?? '2'
const profil = mkdtempSync(join(tmpdir(), 'bs-pe-'))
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
}).listen(8803, '127.0.0.1')

let ws, id = 0
const attentes = new Map()
const erreurs = []
const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; attentes.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })) })
const evalJs = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails)); return r.result.value }
const J = JSON.stringify
const BASE = 'http://127.0.0.1:8803/'
const toucher = (type, x, y) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
const geom = () => evalJs(`(() => { const g = document.getElementById('pose-grille').getBoundingClientRect(); const cell = parseFloat(getComputedStyle(document.getElementById('pose')).getPropertyValue('--cell'));
  return { g: { x: g.left, y: g.top }, cell, emp: [...document.querySelectorAll('#pose-main .pose-emplacement')].map(s => { const p = s.querySelector('.pose-piece'); if (!p) return null; const r = p.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }) } })()`)

const ids = PALETTE.map((c) => c.id)
const reserve = { supprimer: 3, tourner: 3, changer: 3, annuler: 3 }
const defi = { points: 99999, coups: 8, scoreDebut: 0, coupsFaits: 0 }
const mele = (l, c) => (l < 5 || (l + c * 2) % 5 === 0 ? null : ids[(l * 3 + c) % 20])
function partie() {
  const e = depuisTexte({ reserve, niveau: 1, graine: 5, defi, enCours: ['barre4.0', 'bloc.0', 'barre2.0'], suivantes: ['bloc.0', 'barre2.0', 'coin.0'] })
  const ex = JSON.parse(J(exporterPartie(e)))
  ex.grille = Array.from({ length: 10 }, (_, l) => Array.from({ length: 10 }, (_, c) => (l === 9 ? (c < 6 ? ids[c % 20] : null) : mele(l, c))))
  ex.enCours = ex.enCours.map((p, i) => p && { ...p, couleur: ['framboise', 'turquoise', 'citron'][i] })
  ex.suivantes = ex.suivantes.map((p, i) => p && { ...p, couleur: ['orange', 'violet', 'sapin'][i] })
  return ex
}
async function glisser(depart, l, c, h, w) {
  const gm = await geom(); const de = gm.emp[depart]
  if (!de) throw new Error(`pas de pièce ${depart} en main`)
  const vx = gm.g.x + (c + w / 2) * gm.cell, vy = gm.g.y + (l + h) * gm.cell + 1.8 * gm.cell
  await toucher('touchStart', de.x, de.y); await attendre(150)
  for (let s = 1; s <= 20; s++) { await toucher('touchMove', de.x + ((vx - de.x) * s) / 20, de.y + ((vy - de.y) * s) / 20); await attendre(8) }
  await attendre(250)
  await toucher('touchEnd')
}
const etat = () => evalJs(`(() => { const p = JSON.parse(localStorage.getItem('block-pose.partie')); const cv = document.querySelector('canvas.pose-dessin-effets')
  return { score: document.getElementById('pose-score').textContent, ligne9: p.grille[9].map((v) => (v === null ? '.' : 'x')).join(''), effets: cv ? { etape: cv.dataset.etape ?? null, cache: cv.style.visibility === 'hidden' } : null,
    classes: [...new Set([...document.querySelectorAll('#pose-grille .pose-bloc')].map((b) => b.className).filter((x) => /allume|efface/.test(x)))] } })()`)

async function essai(style) {
  const ex = partie()
  await cdp('Page.navigate', { url: BASE }); await attendre(300)
  await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose'); localStorage.setItem('block-pose.meilleur', '2000000'); localStorage.setItem('block-pose.style', ${J(style)});
    localStorage.setItem('block-pose.reserve', ${J(J(reserve))}); localStorage.setItem('block-pose.partie', ${J(J(ex))}); localStorage.setItem('block-pose.vitesse-effacement', ${J(VITESSE)});
    if (${J(GRILLE)}) localStorage.setItem('block-pose.grille-dessinee', '1') })()`)
  await cdp('Page.navigate', { url: BASE }); await attendre(1800)
  if (GRILLE && !(await evalJs(`(async () => { for (let i = 0; i < 300 && !document.querySelector('#pose.grille-dessinee'); i++) await new Promise((r) => setTimeout(r, 20)); return Boolean(document.querySelector('#pose.grille-dessinee')) })()`))) throw new Error(`grille dessinée pas prête (${style})`)
  const avant = await etat()
  await glisser(0, 9, 6, 1, 4) // la barre de 4 complète la ligne 9
  await attendre(450)
  const pendant1 = await etat()
  await glisser(1, 9, 0, 1, 1) // le bloc seul sur la case 9,0 que l'effacement libère
  await attendre(150)
  const pendant2 = await etat()
  await attendre(3200)
  const fin = await etat()
  const res = { style, scoreAvant: avant.score, scoreALAllumage: pendant1.score, ligne9Apres1: pendant1.ligne9, ligne9Apres2: pendant2.ligne9, effetsApres2: pendant2.effets, classesApres2: pendant2.classes, ligne9Fin: fin.ligne9, effetsFin: fin.effets, classesFin: fin.classes }
  const bon = pendant1.score !== avant.score && pendant1.ligne9 === '..........' && pendant2.ligne9 === 'x.........' && fin.ligne9 === 'x.........'
    && (GRILLE ? pendant2.effets?.etape && !pendant2.effets.cache && fin.effets?.cache : pendant2.classes.length > 0 && fin.classes.length === 0)
  console.log(bon ? 'OK   ' : 'ÉCHEC', J(res))
  return bon
}

async function main() {
  const url = await (async () => { for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); const p = l.find((x) => x.type === 'page'); if (p) return p.webSocketDebuggerUrl } catch {} await attendre(200) } throw new Error('Chrome ne répond pas') })()
  ws = new WebSocket(url)
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data)
    if (d.id && attentes.has(d.id)) { const a = attentes.get(d.id); attentes.delete(d.id); d.error ? a.rej(new Error(JSON.stringify(d.error))) : a.res(d.result) }
    else if (d.method === 'Runtime.exceptionThrown') erreurs.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text)
  })
  await cdp('Page.enable'); await cdp('Runtime.enable')
  await cdp('Emulation.setDeviceMetricsOverride', { width: 412, height: 800, deviceScaleFactor: 2, mobile: true })
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true })
  let tout = true
  for (const style of LISTE.split(',')) tout = (await essai(style)) && tout
  console.log(erreurs.length ? `ERREURS DE PAGE : ${erreurs.join(' | ')}` : 'aucune erreur de page')
  console.log(tout && !erreurs.length ? 'TOUT BON' : 'ÉCHEC')
}
try { await main() } catch (e) { console.log('ERREUR', e.stack ?? e.message) } finally { try { chrome.kill() } catch {} serveur.close(); process.exit(0) }
