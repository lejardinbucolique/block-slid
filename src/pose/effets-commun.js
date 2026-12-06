// Ce que partagent les effets de la grille dessinée (BS94) : copier un sprite de la planche, l'éclaircir, et les courbes
// d'animation du CSS, pour qu'un effet refait dans le canvas suive les mêmes temps que son animation CSS.

export const borne = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const entre = (a, b, p) => a + (b - a) * p

// Copie le sprite `s` de la planche, le coin de son bloc en (x, y) (pixels du canvas, dans la transformation en cours).
export function peindre(ctx, planche, s, x, y) {
  ctx.drawImage(planche, s.x, s.y, s.l, s.h, x - s.marge, y - s.marge, s.l, s.h)
}

// Seulement les rangs de pixels du sprite entre les fractions `de` et `a` de sa hauteur (0 : son bord haut, 1 : son bord bas), à leur
// place : une moitié de plaque ou un nuage qui n'occupe qu'une partie de son sprite se copie sans le transparent qui l'entoure.
export function peindreRangs(ctx, planche, s, x, y, de, a) {
  const y0 = Math.max(0, Math.floor(s.h * de))
  const h = Math.min(s.h, Math.ceil(s.h * a)) - y0
  if (h > 0) ctx.drawImage(planche, s.x, s.y + y0, s.l, h, x - s.marge, y - s.marge + y0, s.l, h)
}

// Le même sprite agrandi ou réduit d'un facteur `echelle` autour du centre de son bloc (`cote` : la taille du bloc).
export function peindreEchelle(ctx, planche, s, x, y, cote, echelle) {
  if (echelle === 1) return peindre(ctx, planche, s, x, y)
  const cx = x + cote / 2
  const cy = y + cote / 2
  ctx.drawImage(planche, s.x, s.y, s.l, s.h, cx - (cote / 2 + s.marge) * echelle, cy - (cote / 2 + s.marge) * echelle, s.l * echelle, s.h * echelle)
}

// brightness(1 + k) du CSS : le sprite, puis le sprite encore, ajouté (« lighter ») à l'opacité k. Sur un pixel opaque, c'est
// exactement couleur × (1 + k), plafonné au blanc.
export function eclaircir(ctx, planche, s, x, y, k, cote = 0, echelle = 1) {
  if (k <= 0) return
  const avant = ctx.globalCompositeOperation
  const alpha = ctx.globalAlpha
  ctx.globalCompositeOperation = 'lighter'
  let reste = k
  while (reste > 0) { // au-delà de 1 (brightness 2,2), deux passes
    ctx.globalAlpha = alpha * Math.min(1, reste)
    if (echelle === 1) peindre(ctx, planche, s, x, y)
    else peindreEchelle(ctx, planche, s, x, y, cote, echelle)
    reste -= 1
  }
  ctx.globalCompositeOperation = avant
  ctx.globalAlpha = alpha
}

// cubic-bezier(x1, y1, x2, y2) du CSS : la progression rendue pour une progression du temps p, par dichotomie (assez juste
// pour l'image : 1/4096).
export function bezier(x1, y1, x2, y2) {
  const coord = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  return (p) => {
    if (p <= 0) return 0
    if (p >= 1) return 1
    let bas = 0
    let haut = 1
    for (let i = 0; i < 12; i++) {
      const milieu = (bas + haut) / 2
      if (coord(milieu, x1, x2) < p) bas = milieu
      else haut = milieu
    }
    return coord((bas + haut) / 2, y1, y2)
  }
}
export const EASE = bezier(0.25, 0.1, 0.25, 1)
export const EASE_IN = bezier(0.42, 0, 1, 1)
export const EASE_OUT = bezier(0, 0, 0.58, 1)
export const EASE_IN_OUT = bezier(0.42, 0, 0.58, 1)

// La valeur d'une propriété animée par des clés [{ a: 0..1, v }] (triées), à la progression p de l'animation, la courbe `courbe`
// appliquée à chaque intervalle entre deux clés, comme le CSS le fait.
export function cles(liste, p, courbe = (x) => x) {
  if (p <= liste[0].a) return liste[0].v
  for (let i = 1; i < liste.length; i++) {
    const a = liste[i - 1]
    const b = liste[i]
    if (p <= b.a) return entre(a.v, b.v, courbe((p - a.a) / (b.a - a.a)))
  }
  return liste[liste.length - 1].v
}

// Un nombre pseudo-aléatoire stable pour une case (sa ligne, sa colonne) et un rang : les éclats d'une case tombent toujours
// pareil d'une image à l'autre.
export function hasard(ligne, col, rang) {
  let h = (ligne * 73856093) ^ (col * 19349663) ^ (rang * 83492791)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

// --- Matrices 2D (BS96) -----------------------------------------------------------------------------------------------------
// Quand deux listes de transformations du CSS n'ont pas les mêmes fonctions (la Laine : scaleX scaleY puis translateY scaleX scaleY
// rotate ; le Papier : scale rotate puis rotate scale skew...), le navigateur décompose chaque matrice (translation, rotation, biais,
// échelle) et interpole les morceaux. Ici la même chose, sur des matrices [a, b, c, d, e, f] (celles de ctx.transform et de matrix()).

export const IDENTITE = [1, 0, 0, 1, 0, 0]
const RAD = Math.PI / 180

// m puis n : appliquer m après n au point (le CSS « m n » : m(n(point))).
export const produit = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
]
export const composer = (...ms) => ms.reduce(produit, IDENTITE)
export const translation = (x, y = 0) => [1, 0, 0, 1, x, y]
export const echelle = (x, y = x) => [x, 0, 0, y, 0, 0]
export const rotation = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD), -Math.sin(deg * RAD), Math.cos(deg * RAD), 0, 0]
// skew(ax, ay) du CSS : le biais en x de ax degrés (suivant y), en y de ay degrés (suivant x).
export const biais = (ax, ay = 0) => [1, Math.tan(ay * RAD), Math.tan(ax * RAD), 1, 0, 0]

// translation, échelle, biais, angle (degrés) : la décomposition d'une matrice 2D, celle de la spécification du CSS.
export function decomposer([a, b, c, d, e, f]) {
  let sx = Math.hypot(a, b)
  let sy
  const r0x = sx ? a / sx : 1
  const r0y = sx ? b / sx : 0
  let skew = r0x * c + r0y * d
  let r1x = c - r0x * skew
  let r1y = d - r0y * skew
  sy = Math.hypot(r1x, r1y)
  if (sy) { r1x /= sy; r1y /= sy; skew /= sy }
  // un déterminant négatif : un axe retourné
  let angle = Math.atan2(r0y, r0x) / RAD
  if (r0x * r1y - r0y * r1x < 0) {
    sx = -sx; sy = -sy; skew = -skew
    angle += angle < 0 ? 180 : -180
  }
  return { tx: e, ty: f, sx, sy, skew, angle }
}

export function recomposer({ tx, ty, sx, sy, skew, angle }) {
  return composer(translation(tx, ty), rotation(angle), [1, 0, skew, 1, 0, 0], echelle(sx, sy))
}

// La matrice à la fraction e de m0 vers m1, comme le navigateur l'interpole : chaque morceau de la décomposition, la rotation par le
// plus court chemin.
export function melanger(m0, m1, e) {
  const a = decomposer(m0)
  const b = decomposer(m1)
  let delta = b.angle - a.angle
  if (delta > 180) delta -= 360
  else if (delta < -180) delta += 360
  return recomposer({
    tx: entre(a.tx, b.tx, e), ty: entre(a.ty, b.ty, e),
    sx: entre(a.sx, b.sx, e), sy: entre(a.sy, b.sy, e),
    skew: entre(a.skew, b.skew, e), angle: a.angle + delta * e,
  })
}

// Pose sur le contexte la matrice `m` autour du point (ox, oy) : transform-origin du CSS.
export function transformerAutour(ctx, m, ox, oy) {
  ctx.translate(ox, oy)
  ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5])
  ctx.translate(-ox, -oy)
}
