// L'allumage et l'effacement du Bonbon dans la grille dessinée (BS96, effacement refait en BS103).
// - L'allumage (BS96, d'après son animation CSS, style.css, « Bonbon » : mêmes durées, mêmes délais, mêmes courbes) : le bonbon gonfle
//   comme une bulle, de gauche à droite, de bloc en bloc, pendant qu'un anneau clair s'élargit autour. L'anneau est le vrai : photographié
//   avec le CSS du style (src/pose/sprites.js, « anneau »).
// - L'effacement (BS103) : le bonbon a pris l'eau et fond. MOUILLÉ : il devient luisant, un reflet humide le recouvre. AFFAISSÉ : il perd sa
//   forme, se tasse vers le bas en s'élargissant, sous un sirop de sa dominante aux coins de plus en plus ronds. DÉGOULINE : le sirop coule de
//   son bord bas en filets épais qui s'étirent de plus en plus vite, terminés d'une grosse goutte brillante, pendant que la flaque se vide ;
//   une petite goutte se détache de chaque filet. Les filets passent sous la grille et s'estompent. De case en case : le décalage de la
//   ligne, et pour chaque case ses filets (nombre, place, épaisseur, vitesse). Le rendu en éléments (case d'essai éteinte) garde
//   l'effacement du CSS, partagé avec block-slid.

import { borne, peindre, eclaircir, cles, hasard, echelle, transformerAutour, EASE_OUT, EASE_IN, EASE_IN_OUT } from './effets-commun.js'

// L'inset du dessin du bonbon dans son bloc (style.css : inset: 2px), en px CSS.
const INSET = 2
// Les temps de l'effacement, en part de sa durée : le mouillé, l'affaissement (le bonbon se tasse), la flaque qui se vide dans les filets,
// le départ des filets, et leur fin (ils s'estompent).
const MOUILLE = [0, 0.25]
const AFFAISSE = [0.12, 0.55]
const VIDAGE = [0.5, 0.85]
const COULEE = 0.22
const ETEINT = [0.84, 1]
// Les filets par case (de FILETS_MIN à FILETS_MAX), et jusqu'où descend leur goutte, en côtés de case.
export const FILETS_MIN = 2
export const FILETS_MAX = 4
const DESCENTE = [1.5, 2.7]

// La dominante du bonbon (BS105) : la couleur que montre le fond de ses rubans, --c1 de pose.css (la couleur du bloc à 80 %, du blanc pour le reste).
// Le sirop et les filets la prennent : ils coulent de la couleur qu'on voit sur le bonbon, non de la couleur brute de la palette.
const dominantes = new Map()
function dominante(couleur) {
  let d = dominantes.get(couleur)
  if (d === undefined) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(couleur)
    if (!m) d = couleur
    else {
      const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1]
      d = `rgb(${[0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * 0.8 + 255 * 0.2)).join(', ')})`
    }
    dominantes.set(couleur, d)
  }
  return d
}

export const bonbon = {
  nom: 'bonbon',
  morceaux: ['anneau'],

  allume(c) {
    const { ctx, duree } = c
    const delai = (c.position / c.cols) * duree * 0.3
    const p = borne((c.t - delai) / duree)
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    // Le bonbon (bonbon-gonfle, ease-in-out entre les clés) : à 45 % 1,06 de large et 1,14 de haut, à 70 % 1,1 et 1,08, puis il se pose.
    const sx = cles([{ a: 0, v: 1 }, { a: 0.45, v: 1.06 }, { a: 0.7, v: 1.1 }, { a: 1, v: 1 }], p, EASE_IN_OUT)
    const sy = cles([{ a: 0, v: 1 }, { a: 0.45, v: 1.14 }, { a: 0.7, v: 1.08 }, { a: 1, v: 1 }], p, EASE_IN_OUT)
    ctx.save()
    transformerAutour(ctx, echelle(sx, sy), cx, cy)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    // L'anneau (bonbon-anneau : sans délai, ease-out ; il naît à .85 fois, grandit à 1,35 de large et 1,6 de haut, son opacité monte à 30 %
    // puis retombe), dans le dessin du bonbon : il suit son gonflement.
    const q = c.t / duree
    if (q < 1) {
      const e = EASE_OUT(Math.max(0, q))
      const opacite = cles([{ a: 0, v: 0 }, { a: 0.3, v: 1 }, { a: 1, v: 0 }], q, EASE_OUT)
      if (opacite > 0) {
        const alpha = ctx.globalAlpha
        ctx.globalAlpha = alpha * opacite
        transformerAutour(ctx, echelle(0.85 + (1.35 - 0.85) * e, 0.85 + (1.6 - 0.85) * e), cx, cy)
        peindre(ctx, c.planche, c.sprite(`anneau:${c.couleur}`), c.x, c.y)
        ctx.globalAlpha = alpha
      }
    }
    ctx.restore()
    return c.t < Math.max(duree, delai + duree)
  },

  efface(c) {
    const { duree } = c
    // Le décalage de case en case, le long de la ligne (de la colonne).
    const delai = (c.position / c.cols) * duree * 0.15
    const p = (c.t - delai) / duree
    if (p >= 1) return false
    bonbonFondu(c, borne(p))
    // Les filets, par-dessus tous les bonbons : ils coulent sur les cases du dessous et hors de la grille.
    if (p > COULEE) {
      const trace = () => filets(c, p)
      if (c.apres) c.apres.push(trace)
      else trace()
    }
    return true
  },
}

const phase = ([a, b], p) => borne((p - a) / (b - a))

// Un rectangle aux coins arrondis, ajouté au chemin courant.
function arrondi(ctx, x, y, l, h, r) {
  r = Math.max(0, Math.min(r, l / 2, h / 2))
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + l, y, x + l, y + h, r)
  ctx.arcTo(x + l, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + l, y, r)
  ctx.closePath()
}

// Le bonbon qui prend l'eau : le dessin du repos, de plus en plus luisant, tassé vers son bord bas sous un sirop de sa couleur de plus en
// plus opaque et arrondi, qui finit en flaque et se vide dans les filets.
function bonbonFondu(c, p) {
  const { ctx, densite } = c
  const alpha = ctx.globalAlpha
  const m = EASE_OUT(phase(MOUILLE, p))
  const f = EASE_IN_OUT(phase(AFFAISSE, p))
  const v = EASE_IN(phase(VIDAGE, p))
  const cote = c.cote - 2 * INSET * densite
  const bas = c.y + INSET * densite + cote
  const cx = c.x + c.cote / 2
  // La flaque : sa hauteur tombe à 28 % pendant l'affaissement, puis à rien pendant le vidage ; elle s'élargit de 14 %, puis se resserre.
  const haut = cote * (1 - 0.72 * f) * (1 - v)
  const large = cote * (1 + 0.14 * f - 0.3 * v)
  if (haut < 0.5) return
  // Le dessin du repos, luisant (mouillé), tassé vers le bas ; il disparaît sous le sirop à la fin de l'affaissement.
  if (f < 1) {
    ctx.globalAlpha = alpha
    ctx.save()
    ctx.translate(cx, bas)
    ctx.scale(large / cote, haut / cote)
    ctx.translate(-cx, -bas)
    const s = c.sprite(`bloc:${c.couleur}`)
    peindre(ctx, c.planche, s, c.x, c.y)
    eclaircir(ctx, c.planche, s, c.x, c.y, 0.3 * m * (1 - f))
    ctx.restore()
  }
  // Le sirop : sa couleur, de plus en plus opaque, aux coins de plus en plus ronds (la forme du bonbon se perd).
  const couvre = Math.min(1, 0.55 * m + 0.7 * f)
  if (couvre > 0) {
    ctx.globalAlpha = alpha * couvre
    ctx.fillStyle = dominante(c.couleur)
    ctx.beginPath()
    arrondi(ctx, cx - large / 2, bas - haut, large, haut, (0.2 + 0.3 * f) * cote)
    ctx.fill()
    // Le reflet humide : une bande claire en haut du sirop, et un point brillant.
    ctx.fillStyle = '#fff'
    ctx.globalAlpha = alpha * (0.5 * m + 0.2 * f) * (1 - v)
    ctx.beginPath()
    arrondi(ctx, cx - large * 0.34, bas - haut * 0.9, large * 0.5, Math.max(1.5, haut * 0.16), haut * 0.08)
    ctx.fill()
    ctx.globalAlpha = alpha * 0.55 * f * (1 - v)
    ctx.beginPath()
    ctx.arc(cx + large * 0.22, bas - haut * 0.45, Math.max(1, haut * 0.07), 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.globalAlpha = alpha
}

// Les filets de sirop : chacun part du bord bas du bonbon, à son heure, s'étire en tombant de plus en plus vite, plus large à sa naissance
// (le sirop qui s'écoule), plus mince à mi-hauteur, terminé d'une goutte plus grosse que le filet. Il se détache de la flaque quand elle
// s'est vidée, et une petite goutte s'en échappe. Chaque filet : son corps, son reflet (un point clair sur son corps) et la brillance de
// sa goutte.
function filets(c, p) {
  const { ctx, densite, ligne, col } = c
  const alpha = ctx.globalAlpha
  const cote = c.cote - 2 * INSET * densite
  const bas = c.y + INSET * densite + cote
  const n = FILETS_MIN + Math.floor(hasard(ligne, col, 11) * (FILETS_MAX - FILETS_MIN + 1))
  const eteint = 1 - phase(ETEINT, p)
  const chute = phase([0.68, 1], p) ** 2
  ctx.fillStyle = dominante(c.couleur)
  ctx.beginPath()
  const reflets = []
  const perles = []
  for (let i = 0; i < n; i++) {
    const h1 = hasard(ligne, col, 20 + i)
    const h2 = hasard(ligne, col, 40 + i)
    const h3 = hasard(ligne, col, 60 + i)
    const depart = COULEE + 0.2 * h2
    const g = borne((p - depart) / (1 - depart))
    if (g <= 0) continue
    // La place du filet : réparti sur la largeur, un peu décalé.
    const x = c.x + c.cote * ((i + 0.5) / n + (h1 - 0.5) * (0.5 / n))
    const epais = cote * (0.14 + 0.09 * h3)
    const tete = bas + cote * (DESCENTE[0] + (DESCENTE[1] - DESCENTE[0]) * h2) * g ** 1.7
    // La queue reste à la flaque tant qu'elle se vide, puis le filet tombe tout entier.
    const queue = Math.min(tete - epais, bas - epais * 0.6 + cote * 1.5 * chute)
    const rayon = epais * (0.8 + 0.45 * Math.min(1, g * 1.5))
    const cou = epais * (0.3 - 0.1 * Math.min(1, g))
    // Sa racine s'amincit et se referme quand il se détache de la flaque.
    const base = epais * (0.62 - 0.4 * borne(chute * 3))
    const mi = queue + (tete - queue) * 0.5
    ctx.moveTo(x - base, queue)
    ctx.bezierCurveTo(x - cou, mi - (tete - queue) * 0.15, x - rayon * 0.6, tete - rayon * 1.9, x - rayon, tete)
    ctx.arc(x, tete, rayon, Math.PI, 0, true)
    ctx.bezierCurveTo(x + rayon * 0.6, tete - rayon * 1.9, x + cou, mi - (tete - queue) * 0.15, x + base, queue)
    ctx.closePath()
    reflets.push([x, mi, tete, rayon])
    // La goutte qui se détache : plus bas, plus petite, plus vite.
    const d = phase([0.45, 1], g)
    if (d > 0) perles.push([x, tete + rayon * (1.2 + 3.5 * d * d) + cote * 0.5 * d ** 3, rayon * (0.5 - 0.15 * d)])
  }
  ctx.globalAlpha = alpha * eteint
  ctx.fill()
  // Les gouttes détachées, de la couleur du sirop.
  if (perles.length) {
    ctx.beginPath()
    for (const [x, y, r] of perles) {
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, 2 * Math.PI)
    }
    ctx.fill()
  }
  // Le reflet humide : un point clair sur chaque filet et un autre, plus gros, sur sa goutte.
  ctx.fillStyle = '#fff'
  ctx.globalAlpha = alpha * eteint * 0.55
  ctx.beginPath()
  for (const [x, mi, tete, rayon] of reflets) {
    const r1 = Math.max(0.6, rayon * 0.12)
    ctx.moveTo(x - rayon * 0.2 + r1, mi)
    ctx.arc(x - rayon * 0.2, mi, r1, 0, 2 * Math.PI)
    const r2 = rayon * 0.3
    ctx.moveTo(x - rayon * 0.3 + r2, tete - rayon * 0.3)
    ctx.arc(x - rayon * 0.3, tete - rayon * 0.3, r2, 0, 2 * Math.PI)
  }
  ctx.fill()
  ctx.globalAlpha = alpha
}
