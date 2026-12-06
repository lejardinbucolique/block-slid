// L'effacement du Néon dans la grille dessinée (BS97), refait d'après son animation CSS (style.css, « Néon ») : mêmes durées, mêmes délais,
// mêmes courbes.
// - L'allumage : le tube hésite, trois ou quatre sautes de lumière, décalées de colonne en colonne.
// - L'effacement : le halo enfle autour du tube, qui grossit un instant, puis tout s'éteint d'un coup et une rémanence pâle de la forme
//   s'estompe.
// Le tube et son halo sont les vrais : photographiés avec le CSS du style (src/pose/sprites.js, « eteint » : le dessin sans son second tube,
// que l'effacement remplace par le halo ; « halo »). En plus du CSS : un éclat de lumière à chaque reprise du tube et des étincelles
// électriques qui grésillent sur le tube puis giclent à l'extinction (ETINCELLES_EN_PLUS).

import { borne, peindre, peindreEchelle, eclaircir, cles, hasard, EASE_OUT } from './effets-commun.js'

// Les sauts de lumière (neon-grille, linéaire) : l'opacité du tube.
const GRILLE = [
  { a: 0, v: 1 }, { a: 0.12, v: 1 }, { a: 0.14, v: 0.3 }, { a: 0.22, v: 0.3 }, { a: 0.24, v: 1 }, { a: 0.4, v: 1 }, { a: 0.42, v: 0.45 },
  { a: 0.48, v: 0.45 }, { a: 0.5, v: 1 }, { a: 0.66, v: 1 }, { a: 0.68, v: 0.2 }, { a: 0.74, v: 0.2 }, { a: 0.76, v: 1 }, { a: 1, v: 1 },
]
// Les instants où le tube reprend (la fin de chaque saute), pour l'éclat de lumière en plus.
const REPRISES = [0.24, 0.5, 0.76]
// Les étincelles de plus qu'au CSS : des arcs électriques qui sautent sur le tube pendant qu'il grésille, puis des traits qui giclent à
// l'extinction. Mis à 0 pour retrouver le CSS.
export const ETINCELLES_EN_PLUS = 6

export const neon = {
  nom: 'neon',
  morceaux: ['eteint', 'halo'],

  allume(c) {
    const { ctx, duree } = c
    const s = c.sprite(`bloc:${c.couleur}`)
    // Le tube (neon-grille, avec le délai de sa case ; avant lui et après, plein).
    const delai = (c.position / c.cols) * duree * 0.25
    const p = borne((c.t - delai) / duree)
    const alpha = ctx.globalAlpha
    ctx.globalAlpha = alpha * cles(GRILLE, p)
    peindre(ctx, c.planche, s, c.x, c.y)
    ctx.globalAlpha = alpha
    if (ETINCELLES_EN_PLUS > 0) {
      // À chaque reprise, le tube flambe un instant (en plus du CSS).
      for (const r of REPRISES) if (p >= r && p < r + 0.06) eclaircir(ctx, c.planche, s, c.x, c.y, 0.5 * (1 - (p - r) / 0.06))
      if (c.t > delai && c.t < delai + duree) arcs(c, p, 0.9)
    }
    return c.t < Math.max(duree, delai + duree)
  },

  efface(c) {
    const { ctx, duree } = c
    const p = c.t / duree
    if (p >= 1) return false
    const alpha = ctx.globalAlpha
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    // Le tube (neon-eteint, linéaire) : à 30 % il a grossi de 7 %, à 31 % il s'éteint presque (8 %) et reprend 30 % de lumière à 45 %,
    // avant de s'effacer.
    const opacite = cles([{ a: 0, v: 1 }, { a: 0.3, v: 1 }, { a: 0.31, v: 0.08 }, { a: 0.45, v: 0.3 }, { a: 1, v: 0 }], p)
    const echelle = cles([{ a: 0, v: 1 }, { a: 0.3, v: 1.07 }, { a: 0.31, v: 1 }, { a: 1, v: 1 }], p)
    // Le halo (neon-halo, ease-out entre les clés) est dans le dessin du tube : son opacité se multiplie à celle du tube et il grossit avec.
    const halo = cles([{ a: 0, v: 0 }, { a: 0.28, v: 1 }, { a: 0.31, v: 0 }, { a: 1, v: 0 }], p, EASE_OUT)
    const grossit = cles([{ a: 0, v: 0.9 }, { a: 0.28, v: 1.1 }, { a: 0.31, v: 1.1 }, { a: 1, v: 1.1 }], p, EASE_OUT)
    if (opacite > 0) {
      ctx.globalAlpha = alpha * opacite
      peindreEchelle(ctx, c.planche, c.sprite(`eteint:${c.couleur}`), c.x, c.y, c.cote, echelle)
      if (halo > 0) {
        ctx.globalAlpha = alpha * opacite * halo
        peindreEchelle(ctx, c.planche, c.sprite(`halo:${c.couleur}`), c.x, c.y, c.cote, echelle * grossit)
      }
      ctx.globalAlpha = alpha
    }
    if (ETINCELLES_EN_PLUS > 0) {
      if (p < 0.31) arcs(c, p, 1)
      else jets(c, p)
    }
    return true
  },
}

// Les arcs : de courts zigzags blancs qui sautent sur le bord du tube, deux à la fois, chacun pendant un douzième du temps.
// Un tracé en tout ; les places viennent de hasard(ligne, col).
function arcs(c, p, force) {
  const { ctx, ligne, col, cote, densite } = c
  const pas = Math.floor(p * 14)
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  for (let k = 0; k < 2; k++) {
    const h1 = hasard(ligne, col, 400 + pas * 3 + k)
    const h2 = hasard(ligne, col, 500 + pas * 3 + k)
    // un point du bord du dessin (3 px + 2 px de tube), qu'on parcourt dans le sens de l'aiguille
    const bord = 4 * densite
    const dessin = cote - 2 * bord
    const t = h1 * 4
    const cote4 = Math.floor(t)
    const f = t - cote4
    const sens = [[1, 0], [0, 1], [-1, 0], [0, -1]][cote4]
    const origine = [[0, 0], [1, 0], [1, 1], [0, 1]][cote4]
    let x = c.x + bord + (origine[0] + sens[0] * f) * dessin
    let y = c.y + bord + (origine[1] + sens[1] * f) * dessin
    const longueur = cote * (0.18 + 0.14 * h2)
    ctx.moveTo(x, y)
    for (let i = 1; i <= 3; i++) {
      x += sens[0] * longueur / 3 + (hasard(ligne, col, 600 + pas * 7 + k * 3 + i) - 0.5) * cote * 0.14
      y += sens[1] * longueur / 3 + (hasard(ligne, col, 700 + pas * 7 + k * 3 + i) - 0.5) * cote * 0.14
      ctx.lineTo(x, y)
    }
  }
  ctx.lineWidth = Math.max(1, Math.round(densite))
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#fff'
  ctx.globalAlpha = alpha * 0.85 * force
  ctx.stroke()
  ctx.globalAlpha = alpha
}

// Les jets : à l'extinction, des traits de la couleur du tube giclent du dessin et retombent en s'éteignant. Un seul tracé.
function jets(c, p) {
  const { ctx, ligne, col, cote, densite } = c
  const k = (p - 0.31) / 0.69
  const fade = Math.max(0, 1 - 1.4 * k)
  if (fade <= 0) return
  const e = EASE_OUT(k)
  const cx = c.x + cote / 2
  const cy = c.y + cote / 2
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  for (let i = 0; i < ETINCELLES_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 800 + i)
    const h2 = hasard(ligne, col, 820 + i)
    const angle = Math.PI * 2 * (i / ETINCELLES_EN_PLUS + 0.1 * h1)
    const portee = cote * (0.45 + 0.4 * h2)
    const x = cx + Math.cos(angle) * portee * e
    const y = cy + Math.sin(angle) * portee * e + cote * 0.3 * k * k
    const e0 = EASE_OUT(Math.max(0, k - 0.1))
    ctx.moveTo(cx + Math.cos(angle) * portee * e0, cy + Math.sin(angle) * portee * e0 + cote * 0.3 * Math.max(0, k - 0.1) ** 2)
    ctx.lineTo(x, y)
  }
  ctx.lineWidth = Math.max(1, Math.round(densite * 1.5))
  ctx.lineCap = 'round'
  ctx.strokeStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.stroke()
  ctx.globalAlpha = alpha
}
