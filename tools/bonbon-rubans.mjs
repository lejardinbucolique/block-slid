// Les rubans du Bonbon (BS105) : un bonbon à rubans enroulés (torsade, spirale de sucette). Un seul dessin SVG par variante, posé en fond du
// bloc ; la couleur de la pièce est le fond (`background` de la case), la dominante : le dessin ne trace que les rubans blancs et d'accent
// par-dessus, le reste laisse voir la couleur de la pièce. Un ruban est dessiné une fois et répété par rotation (<use>), les bords sont
// adoucis par trois tracés superposés de moins en moins transparents : aucun filtre SVG, rien de calculé à l'affichage.
// Usage : node tools/bonbon-rubans.mjs          écrit tools/perf/pistes/bs105-a.css, bs105-b.css, bs105-c.css (la planche à choisir, non retenues
//         sauf A) ; node tools/bonbon-rubans.mjs --maj   réécrit dans src/pose/pose.css la règle entre /*rubans-bonbon*/ et /*fin-rubans-bonbon*/
//         (la torsade A, décidée le 07/12/2026 : block-pose seulement, block-slid garde son bonbon gélifié)
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const R = 78 // le rayon dessiné : au-delà du coin de la case (70,7 pour une case de 100)
const f = (x) => (Math.round(x * 10) / 10).toString()

export const ACCENTS = { vert: '#22b573', jaune: '#ffd21f', rose: '#ff5c93', orange: '#ff9a2e', blanc: '#ffffff' }

// Un ruban en coin (torsade) : entre les angles a0 et a1 (en tours d'une période, 0..1), il part du centre pincé et s'enroule d'autant plus
// qu'il s'éloigne (`vrille` radians au rayon R). `doux` : les trois couches de l'adoucissement (écart en part de la largeur, opacité).
function coin(a0, a1, periode, vrille, id) {
  const th = (r) => vrille * (r / R) ** 0.85
  const bord = (a, e) => {
    const pts = []
    for (let r = 2; r <= R; r += 3.25) {
      const t = th(r) + (a + e) * periode
      pts.push([50 + r * Math.cos(t), 50 + r * Math.sin(t)])
    }
    return pts
  }
  const l = (a1 - a0) * periode
  const couche = (e, o) => {
    const g = bord(a0, -e), d = bord(a1, e).reverse()
    const p = [...g, ...d].map(([x, y]) => `${f(x)} ${f(y)}`)
    return `<path id='${id}${o}' fill-opacity='${o === 'a' ? 0.3 : o === 'b' ? 0.55 : 1}' d='M${p.join('L')}Z'/>`
  }
  return [couche(0.22 * (a1 - a0), 'a'), couche(0.1 * (a1 - a0), 'b'), couche(0, 'c')].join('')
}

// Un fil de spirale (sucette) : r = pas × angle / 2π, tracé en trait épais ; `largeur` en unités de 100 par case.
function spirale(pas, depart) {
  const pts = []
  for (let t = depart; ; t += Math.PI / 14) {
    const r = (pas * t) / (2 * Math.PI)
    if (r > R) break
    pts.push([50 + r * Math.cos(t), 50 + r * Math.sin(t)])
  }
  return `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`
}

const svg = (corps) => `<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' viewBox='0 0 100 100' preserveAspectRatio='none'>${corps}</svg>`
const url = (s) => `url("data:image/svg+xml,${s.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`

// Un groupe de rubans (une période), répété `n` fois par rotation autour du centre.
function torsade({ n, periode, vrille, rubans }) {
  let defs = ''
  const util = []
  rubans.forEach(([a0, a1, couleur], i) => {
    const id = `r${i}`
    defs += coin(a0, a1, periode, vrille, id)
    for (const o of ['a', 'b', 'c']) util.push(`<use xlink:href='#${id}${o}' fill='${couleur}'/>`)
  })
  const groupe = `<g id='p'>${util.join('')}</g>`
  let tours = ''
  for (let k = 1; k < n; k++) tours += `<use xlink:href='#p' transform='rotate(${f((360 * k) / n)} 50 50)'/>`
  return svg(`<defs>${defs}${groupe}</defs><use xlink:href='#p'/>${tours}`)
}

// Une spirale de sucette : `fils` fils entrelacés (un trait chacun, de la couleur donnée ; le fond de la case est la dominante).
function sucette({ pas, fils }) {
  const n = fils.length
  let corps = ''
  fils.forEach((fil, k) => {
    if (!fil) return
    const d = spirale(pas, 0.5)
    const rot = (360 * k) / n
    for (const [l, o] of [[fil.l * 1.9, 0.28], [fil.l * 1.35, 0.5], [fil.l, 1]]) {
      corps += `<path d='${d}' fill='none' stroke='${fil.c}' stroke-width='${f(l)}' stroke-opacity='${o}' stroke-linecap='round' transform='rotate(${f(rot)} 50 50)'/>`
    }
  })
  return svg(corps)
}
export const VARIANTES = {
  // A : torsade à rubans larges, 3 périodes : la dominante la plus large, un ruban blanc large, du vert, du jaune, du blanc fin.
  a: torsade({
    n: 3, periode: (2 * Math.PI) / 3, vrille: 2.2,
    rubans: [[0.03, 0.2, ACCENTS.blanc], [0.24, 0.36, ACCENTS.vert], [0.4, 0.46, ACCENTS.blanc], [0.5, 0.62, ACCENTS.jaune], [0.66, 0.71, ACCENTS.blanc]],
  }),
  // B : spirale de sucette à filets fins et serrés, six fils entrelacés (blanc, vert, blanc, jaune, rose, la dominante) qui tournent depuis le centre.
  b: sucette({
    pas: 34,
    fils: [{ c: ACCENTS.blanc, l: 2.8 }, { c: ACCENTS.vert, l: 3 }, { c: ACCENTS.blanc, l: 2 }, { c: ACCENTS.jaune, l: 3 }, null, { c: ACCENTS.rose, l: 2.2 }, null],
  }),
  // C : intermédiaire, 4 périodes, rubans moyens (blanc, rose, blanc fin, vert, jaune fin), vrille plus forte.
  c: torsade({
    n: 4, periode: (2 * Math.PI) / 4, vrille: 3.4,
    rubans: [[0.02, 0.14, ACCENTS.blanc], [0.18, 0.28, ACCENTS.rose], [0.31, 0.35, ACCENTS.blanc], [0.39, 0.49, ACCENTS.vert], [0.53, 0.57, ACCENTS.blanc], [0.61, 0.69, ACCENTS.jaune], [0.72, 0.75, ACCENTS.blanc]],
  }),
}

// Le dessin des cases : les rubans (l'image), un reflet, le fond de la couleur de la pièce, dominante.
export function regle(image) {
  return `#pose[data-style="bonbon"] .pose-bloc > i {
  background:
    radial-gradient(ellipse 30% 20% at 30% 21%, rgba(255, 255, 255, .8), rgba(255, 255, 255, .3) 55%, transparent 78%),
    radial-gradient(ellipse 11% 8% at 75% 80%, rgba(255, 255, 255, .55), transparent 80%),
    radial-gradient(circle at 50% 50%, transparent 52%, color-mix(in srgb, var(--c2) 70%, #000 30%) 135%),
    ${image} center / 100% 100% no-repeat,
    radial-gradient(ellipse 75% 70% at 50% 58%, var(--c1) 0, var(--c1) 62%, color-mix(in srgb, var(--c1) 82%, #fff 18%) 100%);
}
`
}

const racine = join(dirname(fileURLToPath(import.meta.url)), '..')
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--maj')) {
    const chemin = join(racine, 'src', 'pose', 'pose.css')
    const pose = readFileSync(chemin, 'utf8')
    const re = /\/\*rubans-bonbon\*\/[^]*?\/\*fin-rubans-bonbon\*\//
    if (!re.test(pose)) throw new Error('marqueurs /*rubans-bonbon*/ absents de pose.css')
    const regleA = regle(url(VARIANTES.a))
    writeFileSync(chemin, pose.replace(re, () => `/*rubans-bonbon*/
${regleA}/*fin-rubans-bonbon*/`))
    console.log('pose.css mis à jour,', regleA.length, 'octets')
  } else {
    const dossier = join(racine, 'tools', 'perf', 'pistes')
    for (const [k, s] of Object.entries(VARIANTES)) {
      writeFileSync(join(dossier, `bs105-${k}.css`), `/* BS105, proposition ${k.toUpperCase()} : voir tools/bonbon-rubans.mjs (le dessin des rubans). */
${regle(url(s))}`)
      console.log(k, s.length, 'caractères')
    }
  }
}
