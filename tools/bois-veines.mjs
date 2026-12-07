// Le dessin du fil du Bois (BS104) : une bande de dix cases de bois naturel (fil en flammes et arches emboîtées, cernes autour de quelques
// nœuds, une fente de temps en temps), chaque case différente. style.css la pose en fond du dessin des blocs (`i::before`) : chaque
// variante de bloc (data-variante) en montre une case, les blocs de block-slid un morceau de bande selon leur largeur et leur couleur.
// Usage : node tools/bois-veines.mjs            écrit tools/perf/pistes/captures/bois-veines.svg (à regarder)
//         node tools/bois-veines.mjs --css      imprime l'url("data:...") à coller dans style.css (voir « Bois » de style.css)
//         node tools/bois-veines.mjs --maj      remplace dans style.css l'image entre les marqueurs /*veines-bois*/ ... /*fin-veines-bois*/
import { writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const CASES = 10
const L = 100 // une case : 100 unités de côté
const f = (x) => (Math.round(x * 10) / 10).toString()
const e = (x) => Math.round(x).toString() // les sommets d'un fil, à l'unité : une unité vaut 0,4 px

function hasard(graine) {
  let a = graine >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Ce que montre chaque case : des arches (flammes) { xc, tip, dir, n, ... }, des nœuds, des fentes, des ondes. Les coordonnées sont celles de la case.
const CASES_DESSIN = [
  { arches: [{ xc: 54, tip: 18, dir: 1, n: 7, gap: 7, w0: 24 }], noeuds: [], fentes: [] },
  { arches: [{ xc: 28, tip: 30, dir: 1, n: 5, gap: 7, w0: 18 }, { xc: 78, tip: 14, dir: 1, n: 5, gap: 7, w0: 22 }], noeuds: [{ x: 66, y: 66, rx: 9, ry: 4.6 }], fentes: [] },
  { arches: [{ xc: 40, tip: 82, dir: -1, n: 7, gap: 7, w0: 26 }], noeuds: [], fentes: [{ x: 14, y: 30, l: 56 }] },
  { arches: [], ondes: 12, noeuds: [{ x: 34, y: 40, rx: 11, ry: 5.4 }], fentes: [] },
  { arches: [{ xc: 62, tip: 8, dir: 1, n: 8, gap: 6.5, w0: 22 }], noeuds: [{ x: 24, y: 78, rx: 7.5, ry: 3.8 }], fentes: [] },
  { arches: [{ xc: 46, tip: 22, dir: 1, n: 7, gap: 7.5, w0: 27 }], noeuds: [], fentes: [{ x: 52, y: 74, l: 44 }] },
  { arches: [{ xc: 70, tip: 70, dir: -1, n: 5, gap: 7, w0: 22 }, { xc: 26, tip: 26, dir: 1, n: 5, gap: 7, w0: 20 }], noeuds: [{ x: 62, y: 30, rx: 10, ry: 4.8 }], fentes: [] },
  { arches: [{ xc: 36, tip: 16, dir: 1, n: 6, gap: 7, w0: 25 }], noeuds: [], fentes: [] },
  { arches: [{ xc: 60, tip: 76, dir: -1, n: 6, gap: 7, w0: 24 }], noeuds: [{ x: 22, y: 34, rx: 8.5, ry: 4.2 }], fentes: [{ x: 40, y: 56, l: 50 }] },
  { arches: [{ xc: 50, tip: 12, dir: 1, n: 7, gap: 7, w0: 24 }], noeuds: [], fentes: [] },
]

const ENCRES = ['#4a2a0c', '#5e3512', '#74461b']

function courbe(pts) {
  let d = `M${e(pts[0][0])} ${e(pts[0][1])}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    d += `Q${e(pts[i][0])} ${e(pts[i][1])} ${e(mx)} ${e(my)}`
  }
  const p = pts[pts.length - 1]
  return d + `L${e(p[0])} ${e(p[1])}`
}

function dessinerCase(k, spec, X = k * L) {
  const r = hasard(1000 + k * 77)
  const sortie = []
  // le décalage d'un fil autour des nœuds de la case : il s'écarte du nœud et revient
  const devie = (x, y) => {
    let dy = 0
    for (const n of spec.noeuds) {
      const u = (x - n.x) / (n.rx * 2.8)
      const s = Math.sign(y - n.y) || 1
      dy += s * Math.max(0, n.ry * 3.6 - Math.abs(y - n.y)) * Math.exp(-u * u)
    }
    return dy
  }
  const trace = (profil, largeur, opacite, encre) => {
    const pts = []
    for (let x = -12; x <= L + 12; x += 12) {
      const y = profil(x)
      pts.push([X + x, y + devie(x, y)])
    }
    sortie.push(`<path d='${courbe(pts)}' stroke='${encre}' stroke-width='${f(largeur)}' stroke-opacity='${f(opacite * 100) / 100}'/>`)
  }
  // Les flammes : des arches emboîtées, le sommet de plus en plus bas (haut si dir = -1) et de plus en plus large.
  for (const a of spec.arches) {
    for (let i = 0; i < a.n; i++) {
      const tip = a.tip + a.dir * i * (a.gap + 1.5 * r())
      const w = a.w0 + i * (4.5 + 1.5 * r())
      const amplitude = (a.dir === 1 ? 62 : 62) + i * 2
      const bruit = r() * 6.28
      const bruit2 = r() * 6.28
      const gras = i % 3 === 0
      trace((x) => {
        const u = Math.abs(x - a.xc) / w
        const pic = 1 / (1 + u ** 1.9)
        return tip + a.dir * amplitude * (1 - pic) + 0.9 * Math.sin(x / 9 + bruit) + 0.5 * Math.sin(x / 4.3 + bruit2)
      }, gras ? 2.3 + r() * 0.8 : 1.3 + r() * 0.9, gras ? 0.46 + r() * 0.12 : 0.3 + r() * 0.14, ENCRES[Math.floor(r() * 3)])
    }
  }
  // Un fil droit en haut et en bas de la case, pour qu'il n'y ait pas de vide entre les flammes et les bords.
  const fils = spec.ondes ?? 3
  for (let i = 0; i < fils; i++) {
    const y0 = 6 + (88 / fils) * (i + 0.2 + 0.6 * r())
    const p1 = r() * 6.28
    const p2 = r() * 6.28
    const amp = 1.6 + 2.4 * r()
    trace((x) => y0 + amp * Math.sin(x / 17 + p1) + 0.8 * Math.sin(x / 6.5 + p2), 1.3 + r() * 0.9, 0.28 + r() * 0.14, ENCRES[Math.floor(r() * 3)])
  }
  // Quelques brins clairs, entre les fils sombres : le bois est plus clair entre les cernes.
  for (let i = 0; i < 3; i++) {
    const y0 = 10 + 80 * r()
    const p1 = r() * 6.28
    trace((x) => y0 + 3 * Math.sin(x / 14 + p1), 1.3, 0.3, '#fff3d6')
  }
  // Les nœuds : un cœur sombre et des cernes concentriques.
  for (const n of spec.noeuds) {
    const cx = X + n.x
    const e = (rx, ry, op, trait) => `<ellipse cx='${f(cx)}' cy='${f(n.y)}' rx='${f(rx)}' ry='${f(ry)}' fill='none' stroke='${ENCRES[0]}' stroke-opacity='${op}' stroke-width='${trait}'/>`
    sortie.push(e(n.rx * 2.3, n.ry * 2.5, 0.22, 1.1))
    sortie.push(e(n.rx * 1.75, n.ry * 1.85, 0.32, 1.3))
    sortie.push(e(n.rx * 1.35, n.ry * 1.4, 0.42, 1.5))
    sortie.push(`<ellipse cx='${f(cx)}' cy='${f(n.y)}' rx='${f(n.rx)}' ry='${f(n.ry)}' fill='#3a1c06' fill-opacity='.78' stroke='#2a1204' stroke-opacity='.8' stroke-width='1.4'/>`)
    sortie.push(`<ellipse cx='${f(cx - n.rx * 0.2)}' cy='${f(n.y - n.ry * 0.15)}' rx='${f(n.rx * 0.5)}' ry='${f(n.ry * 0.45)}' fill='#150800' fill-opacity='.5'/>`)
  }
  // Les fentes : une gerce le long du fil, sombre au fond, son bord éclairé juste dessous.
  for (const fe of spec.fentes) {
    const pts = []
    let y = fe.y
    for (let x = 0; x <= fe.l; x += 5) {
      y += (r() - 0.5) * 1.6
      pts.push([X + fe.x + x, y])
    }
    sortie.push(`<path d='${courbe(pts)}' stroke='#1d0c00' stroke-opacity='.8' stroke-width='2.1' stroke-linecap='round'/>`)
    sortie.push(`<path d='${courbe(pts.map(([x, yy]) => [x, yy + 2.3]))}' stroke='#fff3d6' stroke-opacity='.4' stroke-width='1.2' stroke-linecap='round'/>`)
    const b = Math.floor(pts.length * (0.3 + 0.3 * r()))
    sortie.push(`<path d='M${f(pts[b][0])} ${f(pts[b][1])}l${f(6 + 5 * r())} ${f(4 + 4 * r())}' stroke='#1d0c00' stroke-opacity='.6' stroke-width='1.2' stroke-linecap='round'/>`)
  }
  return sortie.join('')
}

export function bande() {
  // chaque case est coupée à sa place : le fil d'une case ne déborde pas sur la voisine
  const coupes = CASES_DESSIN.map((_, k) => `<clipPath id='c${k}'><rect x='${k * L}' y='0' width='${L}' height='${L}'/></clipPath>`).join('')
  const groupes = CASES_DESSIN.map((spec, k) => `<g clip-path='url(#c${k})' fill='none' stroke-linecap='round'>${dessinerCase(k, spec)}</g>`).join('')
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${CASES * L} ${L}' preserveAspectRatio='none'><defs>${coupes}</defs>${groupes}</svg>`
}

// Une case seule (viewBox 100 x 100) : une variante de bloc de block-pose l'a pour fond, plus légère à dessiner que la bande entière (un bloc
// dessinait les dix cases de la bande pour n'en montrer qu'une : 5 s de photographie de la planche à CPU x6, contre 1 s ensuite).
export function cellule(k) {
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${L} ${L}' preserveAspectRatio='none'><g fill='none' stroke-linecap='round'>${dessinerCase(k, CASES_DESSIN[k], 0)}</g></svg>`
}
export const VARIANTES = 5

const url = (svg) => `url("data:image/svg+xml,${svg.replace(/%/g, '%25').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23').replace(/"/g, "'")}")`

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const racine = join(dirname(fileURLToPath(import.meta.url)), '..')
  const svg = bande()
  if (process.argv.includes('--css')) console.log(url(svg))
  else if (process.argv.includes('--maj')) {
    const chemin = join(racine, 'style.css')
    const css = readFileSync(chemin, 'utf8')
    const re = /\/\*veines-bois\*\/[^]*?\/\*fin-veines-bois\*\//
    if (!re.test(css)) throw new Error('marqueurs /*veines-bois*/ absents de style.css')
    writeFileSync(chemin, css.replace(re, () => `/*veines-bois*/${url(svg)}/*fin-veines-bois*/`))
    console.log('style.css mis à jour,', url(svg).length, 'octets')
    // pose.css : une règle par variante, l'image d'une case ; plus spécifique que celle de style.css (.pose-bloc[data-variante] > i::before)
    const cheminPose = join(racine, 'src', 'pose', 'pose.css')
    const pose = readFileSync(cheminPose, 'utf8')
    const rePose = /\/\*cellules-bois\*\/[^]*?\/\*fin-cellules-bois\*\//
    if (!rePose.test(pose)) throw new Error('marqueurs /*cellules-bois*/ absents de pose.css')
    const regles = Array.from({ length: VARIANTES }, (_, k) => `#pose[data-style="bois"] .pose-bloc[data-variante="${k}"] > i::before { background-image: ${url(cellule(k))}; background-position: 0 0; background-size: 100% 100%; }`).join(String.fromCharCode(10))
    writeFileSync(cheminPose, pose.replace(rePose, () => ['/*cellules-bois*/', regles, '/*fin-cellules-bois*/'].join(String.fromCharCode(10))))
    console.log('pose.css mis à jour,', regles.length, 'octets')
  } else {
    const sortie = join(racine, 'tools', 'perf', 'pistes', 'captures', 'bois-veines.svg')
    writeFileSync(sortie, svg)
    console.log(sortie, svg.length, 'octets')
  }
}
