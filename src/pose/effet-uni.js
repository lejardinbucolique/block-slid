// L'effacement d'Uni dans la grille dessinée (BS97), refait d'après son animation CSS (pose.css, « pose-efface », .3 s ease-in) : même durée,
// mêmes courbes. Uni n'a pas d'allumage (la ligne s'efface tout de suite) : l'allumage ci-dessous ne sert que si l'écran le demandait, c'est
// celui de l'effet générique.
// - L'effacement : le bloc s'éclaire (brightness 1,8 puis 2,2 à 35 % du temps) en grossissant de 12 %, puis se réduit à .2 fois sa taille
//   et s'éteint, l'éclat retombant à la couleur du bloc.
// En plus du CSS, si PAILLETTES_EN_PLUS le veut : quelques paillettes, des carrés de la couleur du bloc et de blanc qui s'en écartent.

import { peindreEchelle, eclaircir, cles, hasard, EASE_IN, EASE_OUT } from './effets-commun.js'
import { generique } from './effet-generique.js'

// Les paillettes de plus qu'au CSS : de petits carrés de la couleur du bloc (un sur deux blanc), d'un tracé par couleur. Uni n'a presque rien à
// gagner du canvas (son DOM est déjà le plus léger) et chaque ajout se paie (quatre lignes à CPU x6, 3 essais, plus longue image / médiane :
// 233/200 avec les paillettes, 183/167 sans, 167/133 sans paillettes ni éclat ni voile ; DOM 250/183, effet générique 133/100) : à 0 par défaut,
// 6 les rend.
export const PAILLETTES_EN_PLUS = 0
// Le voile blanc du bloc qui s'estompe : sa part de blanc par point d'éclat du CSS (brightness - 1), et son plus.
const VOILE_PAR_ECLAT = 0.4
const VOILE_MAX = 0.6

export const uni = {
  nom: 'uni',
  morceaux: [],

  allume: (c) => generique.allume(c),

  efface(c) {
    const { ctx, duree } = c
    const p = c.t / duree
    if (p >= 1) return false
    const s = c.sprite(`bloc:${c.couleur}`)
    // pose-efface (ease-in entre les clés) : l'échelle 1, 1,12 à 35 %, .2 ; l'éclat de 1,8 à 2,2 puis, sans clé à 100 %, retour à 1 ; l'opacité
    // reste à 1 jusqu'à 35 %, puis tombe à 0.
    const ech = cles([{ a: 0, v: 1 }, { a: 0.35, v: 1.12 }, { a: 1, v: 0.2 }], p, EASE_IN)
    const opacite = cles([{ a: 0, v: 1 }, { a: 0.35, v: 1 }, { a: 1, v: 0 }], p, EASE_IN)
    const eclat = cles([{ a: 0, v: 1.8 }, { a: 0.35, v: 2.2 }, { a: 1, v: 1 }], p, EASE_IN)
    const alpha = ctx.globalAlpha
    if (opacite > 0) {
      ctx.globalAlpha = alpha * opacite
      // Le CSS éclaire le bloc avant de l'estomper (filter, puis opacity). « lighter » n'éclaire qu'un bloc opaque : sur un pixel à demi
      // transparent il ne fait que l'opacifier, et le filtre brightness() du canvas, exact, coûte trop (quatre lignes à CPU x6, 3 essais, plus
      // longue image / médiane : 217/200 avec, contre 183 pour le DOM et 133/100 pour l'effet générique). Pendant que le bloc s'estompe, il
      // se couvre donc d'un voile blanc de sa forme (inset 1 px, coin de 4 px), d'autant plus clair que l'éclat du CSS est fort : le même bloc
      // pâli, non éclairé à la teinte près.
      peindreEchelle(ctx, c.planche, s, c.x, c.y, c.cote, ech)
      if (opacite >= 1) eclaircir(ctx, c.planche, s, c.x, c.y, eclat - 1, c.cote, ech)
      else if (eclat > 1.05) voile(c, ech, alpha * opacite * Math.min(VOILE_MAX, (eclat - 1) * VOILE_PAR_ECLAT))
      ctx.globalAlpha = alpha
    }
    if (PAILLETTES_EN_PLUS > 0) paillettes(c, p, alpha)
    return true
  },
}

// Le bloc couvert de blanc à l'opacité `a`, à l'échelle `ech` autour de son centre : la forme du dessin d'Uni (pose.css : inset 1px, coin de 4px).
function voile(c, ech, a) {
  const { ctx, densite } = c
  const demi = (c.cote / 2 - densite) * ech
  const cx = c.x + c.cote / 2
  const cy = c.y + c.cote / 2
  const alpha = ctx.globalAlpha
  ctx.globalAlpha = a
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(cx - demi, cy - demi, 2 * demi, 2 * demi, 4 * densite * ech)
  else ctx.rect(cx - demi, cy - demi, 2 * demi, 2 * demi)
  ctx.fill()
  ctx.globalAlpha = alpha
}

// Les paillettes : des carrés qui partent du bloc, filent, retombent un peu et s'éteignent. La moitié blanche, la moitié de la couleur du
// bloc, chaque moitié d'un tracé ; les trajectoires viennent de hasard(ligne, col).
function paillettes(c, p, alpha) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.2 * p)
  if (fade <= 0) return
  const e = EASE_OUT(p)
  const cx = c.x + cote / 2
  const cy = c.y + cote / 2
  const g = Math.max(1, Math.round(densite * 1.5))
  for (const [couleur, reste] of [['#fff', 0], [c.couleur, 1]]) {
    ctx.beginPath()
    for (let i = reste; i < PAILLETTES_EN_PLUS; i += 2) {
      const h1 = hasard(ligne, col, 1000 + i)
      const h2 = hasard(ligne, col, 1050 + i)
      const angle = Math.PI * 2 * ((i + 0.6 * h1) / PAILLETTES_EN_PLUS)
      const portee = cote * (0.5 + 0.4 * h2)
      const x = cx + Math.cos(angle) * portee * e
      const y = cy + Math.sin(angle) * portee * e + cote * 0.25 * p * p
      const t = g * (i % 3 ? 1 : 2)
      ctx.rect(Math.round(x - t / 2), Math.round(y - t / 2), t, t)
    }
    ctx.fillStyle = couleur
    ctx.globalAlpha = alpha * fade
    ctx.fill()
  }
  ctx.globalAlpha = alpha
}
