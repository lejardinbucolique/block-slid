// BS104 : génère les pistes CSS de l'aspect du Bois (bs104-b.css, bs104-c.css, bs104-d.css) : un fil du bois dessiné en SVG (une planche de
// 10 cases de long, dont chaque bloc montre un morceau, comme style.css le fait déjà), sans filtre SVG, pour ne rien coûter de plus à
// l'affichage. La proposition A (bs104-a.css) est l'ancien Bois veiné, à la main.
// Usage : node bs104-genere.mjs [dossier de sortie]  (par défaut : le dossier de ce fichier)
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const L = 600 // la planche : 10 cases de 60 unités
const H = 96 // 1,6 case de haut (background-size: var(--veine) 160%)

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
const f = (x) => (Math.round(x * 10) / 10).toString()

// Un fil : une courbe d'un bout à l'autre de la planche, y(x) donné par `profil`, lissée (quadratiques entre les points).
function fil(profil, pas = 20) {
  const pts = []
  for (let x = -pas; x <= L + 2 * pas; x += pas) pts.push([x, profil(x)])
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2
    const my = (pts[i][1] + pts[i + 1][1]) / 2
    d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(mx)} ${f(my)}`
  }
  return d
}

// La planche d'une proposition : `o` règle le fil (écart, ondulation, nœuds, arches, fentes), la couleur et la force des traits.
function planche(o) {
  const r = hasard(o.graine)
  const trace = []
  const noeuds = Array.from({ length: o.noeuds }, (_, i) => ({ x: (L / (o.noeuds + 1)) * (i + 1) + (r() - 0.5) * 60, y: 24 + r() * 48, rx: 9 + r() * 8, ry: 4 + r() * 3.5 }))
  const arches = Array.from({ length: o.arches }, (_, i) => ({ x: (L / o.arches) * (i + 0.5) + (r() - 0.5) * 70, larg: 55 + r() * 45 }))
  // la déviation du fil autour d'un nœud : le fil s'écarte du nœud (plus loin que lui, au-dessus ou au-dessous) et revient
  const deviation = (x, y) => {
    let dy = 0
    for (const n of noeuds) {
      const u = (x - n.x) / (n.rx * 3.2)
      const poids = Math.exp(-u * u)
      const dist = y - n.y
      const ecart = (Math.sign(dist) || 1) * Math.max(0, n.ry * 3.4 - Math.abs(dist)) * poids
      dy += ecart
    }
    return dy
  }
  // les fils : un de plus tous les `ecart` unités de haut en bas, un peu irréguliers
  let y0 = -30
  let k = 0
  while (y0 < H + 40) {
    const ecart = o.ecart * (0.6 + 0.9 * r())
    const phase = r() * 6.28
    const onde = o.onde * (0.5 + r())
    const lente = r() * 6.28
    // les arches (flammes) : les fils proches du centre d'une arche montent en U inversé
    const base = y0
    const profil = (x) => {
      let y = base + onde * Math.sin(x / 55 + phase) + 0.6 * onde * Math.sin(x / 23 + lente)
      for (const a of arches) {
        const u = (x - a.x) / (a.larg * (0.55 + (((base + 30) % 40) / 40) * 0.8))
        y -= o.hauteurArche * Math.exp(-u * u) * (0.4 + 0.6 * Math.abs(Math.sin(base * 0.17 + a.x)))
      }
      return y + deviation(x, y)
    }
    const fort = r() < o.partFort
    const largeur = (fort ? o.largeurFort : o.largeur) * (0.6 + 0.8 * r())
    const opacite = (fort ? o.opaciteFort : o.opacite) * (0.6 + 0.8 * r())
    trace.push(`<path d='${fil(profil)}' stroke='${o.encre}' stroke-width='${f(largeur)}' stroke-opacity='${f(opacite * 100) / 100}'/>`)
    if (o.clair && r() < o.clair) {
      // un fil clair juste à côté (le bois est plus clair entre les cernes foncés)
      trace.push(`<path d='${fil((x) => profil(x) + 1.6 + r() * 0.2)}' stroke='${o.lumiere}' stroke-width='${f(largeur * 1.2)}' stroke-opacity='${o.opaciteClair}'/>`)
    }
    y0 += ecart
    k++
  }
  // les nœuds : un cœur sombre, deux cernes qui l'entourent
  const noeudsSvg = noeuds.map((n) => `<ellipse cx='${f(n.x)}' cy='${f(n.y)}' rx='${f(n.rx * 1.35)}' ry='${f(n.ry * 1.4)}' fill='none' stroke='${o.encre}' stroke-opacity='.3' stroke-width='.9'/>`
    + `<ellipse cx='${f(n.x)}' cy='${f(n.y)}' rx='${f(n.rx)}' ry='${f(n.ry)}' fill='${o.coeur}' fill-opacity='.8' stroke='${o.encre}' stroke-opacity='.7' stroke-width='1'/>`
    + `<ellipse cx='${f(n.x - n.rx * 0.15)}' cy='${f(n.y - n.ry * 0.1)}' rx='${f(n.rx * 0.5)}' ry='${f(n.ry * 0.45)}' fill='#000' fill-opacity='.35'/>`).join('')
  // les fentes : de courtes gerces sombres le long du fil
  const fentes = Array.from({ length: o.fentes }, () => {
    const x = r() * L
    const y = 8 + r() * (H - 16)
    const l = 10 + r() * 22
    return `<path d='M${f(x)} ${f(y)}q${f(l * 0.5)} ${f(r() * 1.4 - 0.7)} ${f(l)} ${f(r() * 1.2 - 0.6)}' stroke='${o.coeur}' stroke-opacity='.7' stroke-width='${f(0.8 + r() * 0.8)}'/>`
  }).join('')
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${L} ${H}' preserveAspectRatio='none'><g fill='none' stroke-linecap='round'>${trace.join('')}${fentes}</g>${noeudsSvg}</svg>`
}

const ENTETE = (nom, texte) => `/* BS104, proposition ${nom} : ${texte} */\n`
const url = (svg) => `url("data:image/svg+xml,${svg.replace(/%/g, '%25').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23').replace(/"/g, "'")}")`

// Les trois propositions.
const PROPOSITIONS = {
  b: {
    texte: 'planche de chêne veinée, teintée dans la couleur du bloc. Le fil du bois court d\'un bout à l\'autre, s\'enroule en flammes (les arches des cernes\n   coupés en biais) et en cernes serrés ; un reflet satiné léger sur le haut, des arêtes sombres nettes.',
    svg: { graine: 11, noeuds: 0, arches: 3, hauteurArche: 15, ecart: 3.6, onde: 2.2, partFort: 0.28, largeur: 0.8, largeurFort: 1.5, opacite: 0.3, opaciteFort: 0.5, encre: '#3a1b06', clair: 0.5, lumiere: '#fbe7bf', opaciteClair: 0.22, coeur: '#2a1204', fentes: 0 },
    fond: 'linear-gradient(176deg, color-mix(in srgb, var(--c1) 62%, #d6a45f 38%), color-mix(in srgb, var(--c2) 62%, #a8702e 38%))',
    ombre: 'inset 0 0 0 1px rgba(58, 28, 6, .6), inset 0 1.5px 0 rgba(255, 238, 205, .38), inset 0 -2px 0 rgba(40, 18, 2, .22), 0 1px 0 rgba(30, 12, 0, .35)',
    ombrePetit: 'inset 0 0 0 1px rgba(58, 28, 6, .6), inset 0 1px 0 rgba(255, 238, 205, .35), 0 1px 0 rgba(30, 12, 0, .3)',
    voile: 'linear-gradient(180deg, rgba(255, 255, 255, .14), transparent 38%, transparent 62%, rgba(40, 18, 2, .14))',
    rayon: '2px',
  },
  c: {
    texte: 'bois clair poncé à nœuds (pin, hêtre), mat et doux. Un fil fin et serré qui contourne deux ou trois nœuds bruns, une teinte pâle\n   qui laisse la couleur du bloc en lasure légère ; arêtes adoucies, sans reflet.',
    svg: { graine: 23, noeuds: 2, arches: 0, hauteurArche: 0, ecart: 2.7, onde: 1.4, partFort: 0.18, largeur: 0.55, largeurFort: 1, opacite: 0.22, opaciteFort: 0.38, encre: '#6a3f14', clair: 0.25, lumiere: '#fff3d6', opaciteClair: 0.25, coeur: '#5a300c', fentes: 0 },
    fond: 'linear-gradient(178deg, color-mix(in srgb, var(--c1) 46%, #f0d7a8 54%), color-mix(in srgb, var(--c2) 46%, #dcb67c 54%))',
    ombre: 'inset 0 0 0 1px rgba(120, 76, 30, .55), inset 0 1px 0 rgba(255, 248, 228, .5), 0 1px 0 rgba(70, 36, 6, .28)',
    ombrePetit: 'inset 0 0 0 1px rgba(120, 76, 30, .55), inset 0 1px 0 rgba(255, 248, 228, .45), 0 1px 0 rgba(70, 36, 6, .25)',
    voile: 'linear-gradient(180deg, rgba(255, 255, 255, .1), transparent 40%, transparent 70%, rgba(90, 50, 10, .08))',
    rayon: '3px',
  },
  d: {
    texte: 'bois brut plus marqué : le bois de scierie d\'aujourd\'hui (BS52) mais avec ses cernes en arches très visibles, ses gerces et un fil sombre\n   franc, une teinte chaude plus soutenue ; mat, sans reflet.',
    svg: { graine: 37, noeuds: 1, arches: 2, hauteurArche: 11, ecart: 5.2, onde: 2.6, partFort: 0.35, largeur: 1.1, largeurFort: 2.1, opacite: 0.34, opaciteFort: 0.6, encre: '#2e1504', clair: 0.3, lumiere: '#f6dcae', opaciteClair: 0.2, coeur: '#220f02', fentes: 7 },
    fond: 'linear-gradient(174deg, color-mix(in srgb, var(--c1) 50%, #cf9a58 50%), color-mix(in srgb, var(--c2) 50%, #9b6228 50%))',
    ombre: 'inset 0 0 0 1px rgba(46, 21, 4, .7), inset 0 0 6px rgba(46, 21, 4, .3), 0 1px 0 rgba(30, 12, 0, .4)',
    ombrePetit: 'inset 0 0 0 1px rgba(46, 21, 4, .7), 0 1px 0 rgba(30, 12, 0, .35)',
    voile: 'linear-gradient(90deg, rgba(46, 21, 4, .1), transparent 12%, transparent 88%, rgba(46, 21, 4, .12))',
    rayon: '1px',
  },
}

const sortie = process.argv[2] ?? dirname(fileURLToPath(import.meta.url))
for (const [nom, p] of Object.entries(PROPOSITIONS)) {
  const css = `${ENTETE(nom.toUpperCase(), p.texte)}#pose[data-style="bois"] .pose-bloc > i::before { content: none; }
#pose[data-style="bois"] .pose-bloc > i {
  border-radius: ${p.rayon};
  background:
    ${url(planche(p.svg))} calc(var(--cw) * -1 * (var(--kx, 0) + var(--lx, 0))) var(--by, 50%) / calc(var(--cw) * 10) 160% no-repeat,
    ${p.voile},
    ${p.fond};
  box-shadow: ${p.ombre}, var(--anneau, 0 0 0 0 transparent);
}
#pose[data-style="bois"] .pose-bloc.a1 > i,
#pose[data-style="bois"] .pose-bloc.a2 > i { box-shadow: ${p.ombrePetit}, var(--anneau, 0 0 0 0 transparent); }
`
  writeFileSync(join(sortie, `bs104-${nom}.css`), css)
  console.log(nom, css.length, 'octets')
}
