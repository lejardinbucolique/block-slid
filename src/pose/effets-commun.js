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
