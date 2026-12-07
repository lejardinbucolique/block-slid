// L'effacement du Bois brut dans la grille dessinée (BS96, effacement refait en BS104).
// - L'allumage (BS96, d'après son animation CSS : style.css, « Bois » ; pose.css pour la colonne) : la planche tressaille (elle s'étire de 5 %
//   puis se tasse de 3 %) pendant qu'une fente suit son fil, de bloc en bloc, de gauche à droite (de haut en bas pour une colonne). La fente est
//   la vraie, photographiée avec le CSS du style (src/pose/sprites.js, « fissure », « fissureV »).
// - L'effacement (BS104) : le bois se casse. La CRAQUE (le début) : la planche vibre pendant que les lignes de rupture, tirées pour la case,
//   s'ouvrent en noir. La RUPTURE : la planche se sépare en deux ou trois morceaux, tantôt fendue dans le sens du fil (deux lattes), tantôt
//   rompue en travers (deux moitiés), tantôt les deux (une latte entière et une latte rompue) ; leurs bords sont déchiquetés, en dents de scie, avec
//   quelques longues échardes. Les morceaux basculent et tombent ; entre eux, des fibres du bois pendent, s'étirent et cèdent ; de la sciure et
//   quelques éclats partent de la cassure. De case en case : le décalage de la ligne, et pour chaque case et chaque coup une cassure différente.
// Les morceaux sont la planche (le sprite du bloc) découpée de leur contour, tournée et déplacée ; les bords, les fibres, la sciure et les éclats
// se tracent (un seul tracé chacun par case). Le CSS (copeaux qui s'envolent) n'est pas refait : l'ancien rendu en éléments le garde.

import { borne, peindre, cles, hasard, EASE_OUT } from './effets-commun.js'

// 1 : les morceaux basculent en tombant ; 0 : ils ne font que se déplacer (BS96 avait coupé la rotation des copeaux, qui coûtait).
export const ROTATION_MORCEAUX = 1
// Les morceaux d'une planche : de 2 à 3.
export const MORCEAUX_MIN = 2
export const MORCEAUX_MAX = 3
// La sciure et les éclats d'une case.
export const SCIURE = 9
export const ECLATS = 3
// Le dessin de la cassure déborde de 4 % du bloc pour garder l'ombre et le liseré du sprite ; les fibres par cassure.
const DEBORD = 0.04
// La craque, en part de l'effacement : la planche vibre et ses lignes de rupture s'ouvrent ; ensuite elle se rompt.
export const CRAQUE = 0.22

// La part de la rupture où le dessin de la planche entière s'éteint sous les morceaux.
const GHOST = 0.07
const TONS_SCIURE = ['#e0bd86', '#c99a5c', '#a87440']

export const bois = {
  nom: 'bois',
  morceaux: ['fissure', 'fissureV'],

  allume(c) {
    const { ctx, duree, densite } = c
    const p = borne(c.t / duree)
    // La planche (bois-allume, ease-out entre les clés) : étirée de 5 % en hauteur à 40 %, tassée de 3 % à 60 %. La fente est dans son dessin.
    const sy = cles([{ a: 0, v: 1 }, { a: 0.4, v: 1.05 }, { a: 0.6, v: 0.97 }, { a: 1, v: 1 }], p, EASE_OUT)
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, sy)
    ctx.translate(-cx, -cy)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    // La fente (bois-fente : 55 % de la durée, ease-out, avec le délai de sa case ; elle part de la gauche, ou du haut, et passe de .4 à 1 d'opacité).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / (duree * 0.55)
    if (q > 0) {
      const e = q >= 1 ? 1 : EASE_OUT(q)
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * (0.4 + 0.6 * e)
      if (c.vertical) {
        const haut = c.y + densite
        ctx.translate(0, haut)
        ctx.scale(1, e)
        ctx.translate(0, -haut)
      } else {
        const bord = c.x + densite
        ctx.translate(bord, 0)
        ctx.scale(e, 1)
        ctx.translate(-bord, 0)
      }
      peindre(ctx, c.planche, c.sprite(c.vertical ? 'fissureV' : 'fissure'), c.x, c.y)
      ctx.globalAlpha = alpha
    }
    ctx.restore()
    return c.t < Math.max(duree, delai + duree * 0.55)
  },

  efface(c) {
    const { duree } = c
    // Le décalage de case en case, le long de la ligne (de la colonne), pris sur la durée : le dernier bois finit avec l'étape.
    const delai = (c.position / c.cols) * duree * 0.18
    const p = (c.t - delai) / (duree * 0.82)
    if (p >= 1) return false
    const d = decouper(c)
    if (p < CRAQUE) {
      craque(c, d, Math.max(0, p) / CRAQUE)
      return true
    }
    // Quand les morceaux tombent, ils passent par-dessus les cases voisines : leur tracé attend qu'elles soient toutes dessinées.
    if (c.apres) c.apres.push(() => rupture(c, d, (p - CRAQUE) / (1 - CRAQUE)))
    else rupture(c, d, (p - CRAQUE) / (1 - CRAQUE))
    return true
  },
}

// Les trois teintes du bois d'une couleur (le haut, le milieu et le bas de la planche) : le dégradé du CSS (style.css, « Bois » : la lasure de la
// couleur, mêlée de blanc, multiplie le bois miel), recalculé ici en sRGB comme color-mix et background-blend-mode le font, et un peu assombri
// pour le fil. La planche de sprites ne se lit pas (le canvas où le navigateur photographie le CSS est marqué « pollué » : getImageData
// refuse) ; les morceaux sont donc remplis de ces teintes et se tracent. Tourner un sprite découpé coûtait plus que tout le reste de l'effet
// (CPU x6, quatre lignes : médiane 317 ms, contre 167 à 183 pour l'ancien effet ; 267 ms sans la rotation), tourner des sommets ne coûte
// presque rien (BS97 l'avait déjà vu pour le Verre).
const teintes = new Map()
const rvb = (hex) => {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1]
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}
const melange = (a, b, part) => a.map((v, i) => v * part + b[i] * (1 - part))
const BOIS_HAUT = [233, 191, 128] // style.css : linear-gradient(176deg, #e9bf80, #cf9c58)
const BOIS_BAS = [207, 156, 88]
function teintesDe(c) {
  let t = teintes.get(c.couleur)
  if (t) return t
  const base = rvb(c.couleur)
  if (!base) t = [c.couleur, c.couleur, c.couleur]
  else {
    const c1 = melange(melange(base, [255, 255, 255], 0.8), [255, 255, 255], 0.76) // --c1 de pose.css, puis la lasure du CSS
    const c2 = melange(melange(base, [0, 0, 0], 0.86), [255, 255, 255], 0.84)
    t = [0.15, 0.5, 0.85].map((q) => {
      const lasure = melange(c2, c1, q)
      const bois = melange(BOIS_BAS, BOIS_HAUT, q)
      return `rgb(${lasure.map((v, i) => Math.round((v * bois[i]) / 255 * 0.95)).join(', ')})`
    })
  }
  teintes.set(c.couleur, t)
  return t
}

// --- La cassure d'une case --------------------------------------------------------------------------------------------------

const decoupes = new Map()
const DECOUPES_GARDEES = 160

function graineDe(c) {
  return (c.ligne ?? 0) * 1009 + (c.col ?? 0) * 31 + (c.graine ?? 0) * 7919
}

// Le bloc grossi de DEBORD autour de son centre : les contours des morceaux, qui gardent ainsi l'ombre et le liseré du sprite.
const gros = ([u, v]) => [0.5 + (u - 0.5) * (1 + 2 * DEBORD), 0.5 + (v - 0.5) * (1 + 2 * DEBORD)]

// Une ligne de rupture dans le sens du fil, de gauche à droite : presque droite, en petites dents irrégulières (ni régulières ni alternées, des
// points d'abscisse décalée), avec une ou deux longues échardes (un point qui s'écarte beaucoup : l'une des deux lattes porte une pointe, l'autre
// une encoche).
function ligneFil(h, y0) {
  const N = 14
  const pente = (h(2) - 0.5) * 0.1
  const pts = []
  const echardes = new Map()
  for (let k = 0; k < 2; k++) echardes.set(2 + Math.floor(h(3 + k) * (N - 4)), (h(5 + k) < 0.5 ? -1 : 1) * (0.05 + 0.05 * h(7 + k)))
  for (let i = 0; i <= N; i++) {
    const bord = i === 0 || i === N
    const x = i / N + (bord ? 0 : (h(60 + i) - 0.5) * 0.045)
    let y = y0 + pente * (x - 0.5) + 0.018 * Math.sin(x * 7 + h(8) * 6)
    if (!bord) y += (h(20 + i) - 0.5) * 2 * (0.008 + 0.026 * h(90 + i)) + (echardes.get(i) ?? 0)
    pts.push([x, y])
  }
  return pts
}

// Une ligne de rupture en travers du fil, de (xDepart, yDepart) jusqu'en bas (y = 1) : en dents irrégulières plus franches, avec une ou deux
// pointes plus longues (le bois se rompt en biseau).
function ligneTravers(h, xDepart, yDepart, base) {
  const M = 11
  const pts = []
  const pointes = new Map()
  for (let k = 0; k < 2; k++) pointes.set(1 + Math.floor(h(base + 3 + k) * (M - 2)), (h(base + 5 + k) < 0.5 ? -1 : 1) * (0.07 + 0.07 * h(base + 7 + k)))
  for (let i = 0; i <= M; i++) {
    const y = yDepart + (1 - yDepart) * (i / M + (i === 0 || i === M ? 0 : (h(base + 60 + i) - 0.5) * 0.05))
    let x = xDepart
    if (i > 0) x += (h(base + 20 + i) - 0.5) * 2 * (0.02 + 0.05 * h(base + 90 + i)) + 0.035 * Math.sin(i * 0.8 + h(base + 8) * 6) + (pointes.get(i) ?? 0)
    pts.push([x, y])
  }
  // la dernière dent reste dans le bloc
  pts[M][0] = borne(pts[M][0], 0.12, 0.88)
  return pts
}

// Les veines d'un morceau : sept fils du bois, presque droits et un peu penchés, coupés au contour du morceau (les segments de chaque fil qui
// sont à l'intérieur), à plat dans le bloc : [x0, y0, x1, y1, ...].
const VEINES = 7
function veinesDe(poly, h) {
  const segments = []
  for (let i = 0; i < VEINES; i++) {
    const y0 = 0.5 + ((i + 0.5) / VEINES - 0.5) * (1 + 2 * DEBORD) * 0.96 + (h(800 + i) - 0.5) * 0.04
    const pente = (h(820 + i) - 0.5) * 0.09
    const xs = []
    for (let j = 0; j < poly.length; j++) {
      const p = poly[j]
      const q = poly[(j + 1) % poly.length]
      const fp = p[1] - (y0 + pente * (p[0] - 0.5))
      const fq = q[1] - (y0 + pente * (q[0] - 0.5))
      if (fp < 0 !== fq < 0) xs.push(p[0] + (q[0] - p[0]) * (fp / (fp - fq)))
    }
    xs.sort((m, n) => m - n)
    for (let j = 0; j + 1 < xs.length; j += 2) {
      const a = xs[j] + 0.02
      const b = xs[j + 1] - 0.02
      if (b - a > 0.05) segments.push(a, y0 + pente * (a - 0.5), b, y0 + pente * (b - 0.5))
    }
  }
  return segments
}

function morceau(poly, bords, h) {
  const grossi = poly.map(gros)
  let gx = 0
  let gy = 0
  for (const [u, v] of grossi) { gx += u; gy += v }
  return { poly: grossi, bords: bords.map((b) => b.map(gros)), gx: gx / grossi.length, gy: gy / grossi.length, veines: veinesDe(grossi, h) }
}

// La cassure d'une case et d'un coup : { morceaux, coupes, fibres, centre, ... }, calculée une fois (gardée dans un petit cache).
export function decouper(c) {
  const graine = graineDe(c)
  if (decoupes.has(graine)) return decoupes.get(graine)
  const h = (rang) => hasard(graine, 29, rang)
  const genre = h(1) < 0.36 ? 'fil' : h(1) < 0.8 ? 'mixte' : 'travers'
  const morceaux = []
  const coupes = [] // les lignes de rupture, dans le bloc non grossi
  const fibres = [] // { a, b, u, v } : une fibre tendue entre les morceaux a et b, au point (u, v) de la cassure
  let centre
  const fibresSur = (ligne, a, b, depart, fin) => {
    for (let i = depart; i <= fin; i++) {
      if (i <= 0 || i >= ligne.length - 1) continue
      // une sur deux environ, et toujours celle du milieu de la cassure : jamais sans fibre
      if (i !== Math.round((depart + fin) / 2) && hasard(graine, 31, 600 + i * 7 + a) < 0.45) continue
      fibres.push({ a, b, p: gros(ligne[i]), h: hasard(graine, 37, 700 + i * 5 + a) })
    }
  }
  if (genre === 'travers') {
    const x0 = 0.3 + 0.4 * h(2)
    const ligne = ligneTravers(h, x0, 0, 100)
    ligne[0][0] = x0
    coupes.push(ligne)
    morceaux.push(morceau([[0, 0], ...ligne, [0, 1]], [ligne], h))
    morceaux.push(morceau([[1, 0], [1, 1], ...[...ligne].reverse()], [ligne], h))
    fibresSur(ligne, 0, 1, 1, ligne.length - 2)
    centre = [x0, 0.5]
  } else {
    const y0 = 0.4 + 0.2 * h(2)
    const fil = ligneFil(h, y0)
    coupes.push(fil)
    morceaux.push(morceau([[0, 0], [1, 0], ...[...fil].reverse()], [fil], h))
    if (genre === 'fil') {
      morceaux.push(morceau([...fil, [1, 1], [0, 1]], [fil], h))
      fibresSur(fil, 0, 1, 1, fil.length - 2)
    } else {
      // la latte du bas se rompt en travers, à partir de la ligne de fil
      const k = 4 + Math.floor(h(4) * (fil.length - 8))
      const travers = ligneTravers(h, fil[k][0], fil[k][1], 200)
      coupes.push(travers)
      morceaux.push(morceau([...fil.slice(0, k + 1), ...travers.slice(1), [0, 1]], [fil.slice(0, k + 1), travers], h))
      morceaux.push(morceau([...fil.slice(k), [1, 1], ...travers.slice(1).reverse()], [fil.slice(k), travers], h))
      fibresSur(fil, 0, 1, 1, k)
      fibresSur(fil, 0, 2, k + 1, fil.length - 2)
      fibresSur(travers, 1, 2, 1, travers.length - 2)
    }
    centre = [0.5, y0]
  }
  // le mouvement de chaque morceau : il s'écarte du centre de la planche, tombe, bascule d'un côté ou de l'autre
  for (let i = 0; i < morceaux.length; i++) {
    const m = morceaux[i]
    const dx = m.gx - 0.5
    const dy = m.gy - 0.5
    const dist = Math.hypot(dx, dy) || 1
    const ecart = 0.06 + 0.2 * h(300 + i)
    m.vx = (dx / dist) * ecart + (h(310 + i) - 0.5) * 0.08
    m.vy = (dy / dist) * ecart * 0.7 - 0.05 - 0.1 * h(320 + i)
    m.chute = 0.8 + 0.5 * h(330 + i)
    m.tour = (dx + dy * 0.37 >= 0 ? 1 : -1) * (0.1 + 0.42 * h(340 + i))
    m.retard = 0.06 * h(350 + i) // un morceau cède un peu après l'autre
  }
  // la sciure et les éclats : lancés de la cassure
  const sciure = Array.from({ length: SCIURE }, (_, i) => ({
    angle: -Math.PI * (0.05 + 0.9 * h(400 + i)) + (h(420 + i) - 0.5) * 0.8, vitesse: 0.15 + 0.4 * h(440 + i), chute: 0.3 + 0.5 * h(460 + i), ton: Math.floor(h(480 + i) * TONS_SCIURE.length), taille: 0.012 + 0.014 * h(500 + i),
  }))
  const eclats = Array.from({ length: ECLATS }, (_, i) => ({
    angle: -Math.PI * (0.1 + 0.8 * h(520 + i)), vitesse: 0.25 + 0.4 * h(540 + i), chute: 0.5 + 0.5 * h(560 + i), tour: (h(580 + i) - 0.5) * 12, taille: 0.05 + 0.05 * h(590 + i),
  }))
  const resultat = { genre, morceaux, coupes, fibres, centre, sciure, eclats }
  decoupes.set(graine, resultat)
  if (decoupes.size > DECOUPES_GARDEES) decoupes.delete(decoupes.keys().next().value)
  return resultat
}

// --- La craque ---------------------------------------------------------------------------------------------------------------

// La planche entière qui vibre, et les lignes de rupture qui s'ouvrent en noir, de gauche à droite (du haut vers le bas pour la rupture en
// travers). q de 0 à 1.
function craque(c, d, q) {
  const { ctx, cote, densite } = c
  const alpha = ctx.globalAlpha
  const vibre = Math.sin(q * 52) * 0.011 * cote * q
  const vibreY = Math.sin(q * 71 + 1) * 0.006 * cote * q
  ctx.save()
  ctx.translate(vibre, vibreY)
  peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
  const avance = EASE_OUT(Math.min(1, q * 1.5))
  ctx.beginPath()
  for (const ligne of d.coupes) {
    const n = ligne.length - 1
    const jusqu = avance * n
    for (let i = 0; i < n && i < jusqu + 1e-9; i++) {
      const a = ligne[i]
      const b = ligne[i + 1]
      const f = Math.min(1, jusqu - i)
      if (i === 0) ctx.moveTo(c.x + a[0] * cote, c.y + a[1] * cote)
      ctx.lineTo(c.x + (a[0] + (b[0] - a[0]) * f) * cote, c.y + (a[1] + (b[1] - a[1]) * f) * cote)
    }
  }
  ctx.lineWidth = Math.max(1, densite * (0.6 + 0.8 * q))
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#1f0c00'
  ctx.globalAlpha = alpha * (0.55 + 0.4 * q)
  ctx.stroke()
  ctx.restore()
  ctx.globalAlpha = alpha
}

// --- La rupture --------------------------------------------------------------------------------------------------------------

// Où en est le morceau m quand la rupture en est à k0 : un morceau cède un peu après l'autre (son retard).
function avance(m, k0) {
  const k = borne((k0 - m.retard) / (1 - m.retard))
  return { k, sortie: EASE_OUT(k) }
}

// Le centre du morceau m et son angle à l'avancement s (pixels du canvas, radians).
function pose(c, m, s) {
  return [c.x + (m.gx + m.vx * s.sortie) * c.cote, c.y + (m.gy + m.vy * s.sortie + m.chute * s.k * s.k) * c.cote, ROTATION_MORCEAUX * m.tour * s.sortie]
}

// La place d'un point (u, v) du bloc porté par le morceau m : le point suit le morceau.
function place(c, m, s, u, v) {
  const [px, py, a] = pose(c, m, s)
  const dx = (u - m.gx) * c.cote
  const dy = (v - m.gy) * c.cote
  return [px + dx * Math.cos(a) - dy * Math.sin(a), py + dx * Math.sin(a) + dy * Math.cos(a)]
}

// Les morceaux qui tombent, k de 0 à 1 : le bois découpé de son contour, ses bords clairs (le bois frais), les fibres qui pendent entre
// les morceaux, la sciure et les éclats.
function rupture(c, d, k0) {
  const { ctx, cote, densite } = c
  const alpha = ctx.globalAlpha
  const k = borne(k0)
  // le bois s'estompe sur la fin de sa chute
  const fade = k <= 0.55 ? 1 : Math.max(0, 1 - ((k - 0.55) / 0.45) ** 1.3)
  if (fade <= 0) return
  const teintes3 = teintesDe(c)
  const largeurBord = Math.max(1, densite * 0.8)
  // Les fibres : tendues entre les deux morceaux au point de la cassure, elles s'étirent et cèdent quand les morceaux s'éloignent ; elles
  // pendent un peu plus à mesure qu'elles se tendent.
  ctx.beginPath()
  let fibres = false
  for (const f of d.fibres) {
    const ma = d.morceaux[f.a]
    const mb = d.morceaux[f.b]
    const a = place(c, ma, avance(ma, k0), f.p[0], f.p[1])
    const b = place(c, mb, avance(mb, k0), f.p[0], f.p[1])
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]) / cote
    const reste = 1 - dist / (0.34 + 0.2 * f.h)
    if (reste <= 0) continue
    ctx.moveTo(a[0], a[1])
    ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + cote * 0.1 * (1 - reste) * (0.5 + f.h), b[0], b[1])
    fibres = true
  }
  if (fibres) {
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1, densite * 0.7)
    ctx.strokeStyle = '#d3a766'
    ctx.globalAlpha = alpha * fade * 0.9
    ctx.stroke()
  }
  // Le raccord avec la planche entière de la craque : son dessin (le sprite) s'éteint dans les premiers instants, sous les morceaux.
  if (k0 < GHOST) {
    ctx.globalAlpha = alpha * (1 - k0 / GHOST)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    ctx.globalAlpha = alpha * fade
  }
  // Les morceaux : leur remplissage (un par teinte), puis tous leurs traits (veines, contours, bois frais des cassures, un tracé chacun pour la case),
  // les sommets placés à la main. Un remplissage et un tracé par morceau, dans son repère tourné, coûtaient trois fois l'ancien effet entier
  // (micro-effet-pose.mjs, 40 cases : 30 ms par image contre 11).
  const poses = d.morceaux.map((m) => {
    const [px, py, a] = pose(c, m, avance(m, k0))
    return [px, py, Math.cos(a), Math.sin(a)]
  })
  const ligne = (i, pts) => {
    const m = d.morceaux[i]
    const [px, py, ca, sa] = poses[i]
    for (let j = 0; j < pts.length; j++) {
      const dx = (pts[j][0] - m.gx) * cote
      const dy = (pts[j][1] - m.gy) * cote
      if (j === 0) ctx.moveTo(px + dx * ca - dy * sa, py + dx * sa + dy * ca)
      else ctx.lineTo(px + dx * ca - dy * sa, py + dx * sa + dy * ca)
    }
  }
  ctx.globalAlpha = alpha * fade
  for (let t = 0; t < 3; t++) {
    let vu = false
    ctx.beginPath()
    for (let i = 0; i < d.morceaux.length; i++) {
      const m = d.morceaux[i]
      if ((m.gy < 0.42 ? 0 : m.gy > 0.58 ? 2 : 1) !== t) continue
      ligne(i, m.poly)
      ctx.closePath()
      vu = true
    }
    if (!vu) continue
    ctx.fillStyle = teintes3[t]
    ctx.fill()
  }
  const trait = (alphaTrait, largeur, couleur, jonction, dessin) => {
    ctx.beginPath()
    for (let i = 0; i < d.morceaux.length; i++) dessin(d.morceaux[i], i)
    ctx.lineJoin = jonction
    ctx.lineWidth = largeur
    ctx.strokeStyle = couleur
    ctx.globalAlpha = alpha * fade * alphaTrait
    ctx.stroke()
  }
  trait(0.28, Math.max(1, densite * 0.7), '#3a1c06', 'round', (m, i) => {
    const [px, py, ca, sa] = poses[i]
    for (let j = 0; j < m.veines.length; j += 4) {
      const dx0 = (m.veines[j] - m.gx) * cote
      const dy0 = (m.veines[j + 1] - m.gy) * cote
      const dx1 = (m.veines[j + 2] - m.gx) * cote
      const dy1 = (m.veines[j + 3] - m.gy) * cote
      ctx.moveTo(px + dx0 * ca - dy0 * sa, py + dx0 * sa + dy0 * ca)
      ctx.lineTo(px + dx1 * ca - dy1 * sa, py + dx1 * sa + dy1 * ca)
    }
  })
  trait(0.5, Math.max(1, densite * 0.9), '#3a1c06', 'round', (m, i) => {
    ligne(i, m.poly)
    ctx.closePath()
  })
  // le bois frais le long des cassures : un trait clair
  trait(0.8, largeurBord, '#ecc98f', 'miter', (m, i) => { for (const bord of m.bords) ligne(i, bord) })
  ctx.globalAlpha = alpha
  poussieres(c, d, k, alpha)
}

// La sciure (de petits carrés de bois, trois tons) et les éclats (de petits triangles dans la couleur du bloc), lancés de la cassure.
function poussieres(c, d, k, alpha) {
  const { ctx, cote } = c
  const vol = EASE_OUT(Math.min(1, k * 1.25))
  const fade = Math.max(0, 1 - 1.15 * k)
  if (fade <= 0) return
  const x0 = c.x + d.centre[0] * cote
  const y0 = c.y + d.centre[1] * cote
  for (let ton = 0; ton < TONS_SCIURE.length; ton++) {
    ctx.beginPath()
    let vu = false
    for (const g of d.sciure) {
      if (g.ton !== ton) continue
      const x = x0 + Math.cos(g.angle) * g.vitesse * vol * cote
      const y = y0 + (Math.sin(g.angle) * g.vitesse * vol + g.chute * k * k) * cote
      const t = g.taille * cote
      ctx.rect(x - t / 2, y - t / 2, t, t)
      vu = true
    }
    if (!vu) continue
    ctx.fillStyle = TONS_SCIURE[ton]
    ctx.globalAlpha = alpha * fade
    ctx.fill()
  }
  ctx.beginPath()
  for (const e of d.eclats) {
    const x = x0 + Math.cos(e.angle) * e.vitesse * vol * cote
    const y = y0 + (Math.sin(e.angle) * e.vitesse * vol + e.chute * k * k) * cote
    const a = e.tour * vol
    const t = e.taille * cote
    ctx.moveTo(x + Math.cos(a) * t, y + Math.sin(a) * t)
    ctx.lineTo(x + Math.cos(a + 2.4) * t * 0.45, y + Math.sin(a + 2.4) * t * 0.45)
    ctx.lineTo(x + Math.cos(a + 3.9) * t * 0.6, y + Math.sin(a + 3.9) * t * 0.6)
    ctx.closePath()
  }
  ctx.fillStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.fill()
  ctx.globalAlpha = alpha
}
