// L'effacement du Béton dans la grille dessinée (BS95), refait d'après son animation CSS (style.css, « Béton », et pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : la dalle tressaute (un pixel à gauche, un pixel à droite) pendant qu'une fissure en zigzag, un trait sombre bordé de
//   clair, apparaît de bloc en bloc, de gauche à droite (de haut en bas pour une colonne), en trois pas et grossissant de .85 à 1 fois.
// - L'effacement : la dalle s'effrite, elle s'aplatit sur son bord bas en s'estompant, pendant que son nuage de poussière, des grains de
//   sa couleur, descend en s'étirant et s'éteint.
// La fissure et la poussière sont les vraies : photographiées avec le CSS du style (src/pose/sprites.js, « fissure », « fissureV »,
// « grains »). En plus du CSS : des grains qui se détachent de la dalle et tombent (GRAINS_EN_PLUS).

import { borne, peindre, cles, hasard, EASE_IN, EASE_OUT } from './effets-commun.js'

// Les grains de plus qu'au CSS : de petits carrés de la couleur de la dalle, lâchés par son bord bas, dont un sur trois est un éclat
// deux fois plus gros. Mis à 0 pour retrouver le CSS.
export const GRAINS_EN_PLUS = 12

export const beton = {
  nom: 'beton',
  morceaux: ['fissure', 'fissureV', 'grains'],

  allume(c) {
    const { ctx, duree, densite } = c
    const s = c.sprite(`bloc:${c.couleur}`)
    const p = c.t / duree
    // La dalle tressaute (beton-allume : ease-out entre les clés), fissure comprise : c'est le ::after de la dalle.
    const dx = Math.round(cles([{ a: 0, v: 0 }, { a: 0.3, v: -1 }, { a: 0.55, v: 1 }, { a: 1, v: 0 }], borne(p), EASE_OUT) * densite)
    peindre(ctx, c.planche, s, c.x + dx, c.y)
    // La fissure (beton-fissure : la moitié de la durée, en trois pas, avec le délai de sa case ; sa première image est transparente).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / (duree * 0.5)
    if (q > 0) {
      const pas = q >= 1 ? 1 : Math.floor(q * 3) / 3
      if (pas > 0) {
        const echelle = 0.85 + 0.15 * pas
        const cx = c.x + dx + c.cote / 2
        const cy = c.y + c.cote / 2
        const alpha = ctx.globalAlpha
        ctx.globalAlpha = alpha * pas
        ctx.save()
        ctx.translate(cx, cy)
        ctx.scale(echelle, echelle)
        ctx.translate(-cx, -cy)
        peindre(ctx, c.planche, c.sprite(c.vertical ? 'fissureV' : 'fissure'), c.x + dx, c.y)
        ctx.restore()
        ctx.globalAlpha = alpha
      }
    }
    return c.t < Math.max(duree, delai + duree * 0.5)
  },

  efface(c) {
    const { ctx, duree, densite } = c
    const p = c.t / duree
    if (p >= 1) return false
    const alpha = ctx.globalAlpha
    // La dalle (beton-effrite, ease-in entre les clés) : à 25 % elle s'est aplatie à 90 % ; puis elle s'écrase sur son bord bas (échelle
    // verticale 0, 8 % plus bas) en perdant de son opacité jusqu'à .4.
    const sy = cles([{ a: 0, v: 1 }, { a: 0.25, v: 0.9 }, { a: 1, v: 0 }], p, EASE_IN)
    if (sy > 0) {
      const dalle = c.cote - 2 * densite // l'inset de son dessin : 1 px
      const ox = c.x + c.cote / 2
      const oy = c.y + densite + dalle
      ctx.save()
      ctx.globalAlpha = alpha * cles([{ a: 0, v: 1 }, { a: 0.25, v: 1 }, { a: 1, v: 0.4 }], p, EASE_IN)
      ctx.translate(ox, oy + cles([{ a: 0, v: 0 }, { a: 0.25, v: 0 }, { a: 1, v: 0.08 }], p, EASE_IN) * dalle)
      ctx.scale(1, sy)
      ctx.translate(-ox, -oy)
      peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    // Le nuage de poussière (beton-poussiere, ease-in) : il monte de 20 % au-dessus de la dalle puis descend de 70 % en s'étirant à
    // 1,3 fois, son opacité de 0 à 1 à 20 % du temps puis à 0. Le CSS décale ses grains d'une colonne à l'autre ; ici une colonne sur deux
    // est retournée.
    const e = EASE_IN(p)
    const opacite = cles([{ a: 0, v: 0 }, { a: 0.2, v: 1 }, { a: 1, v: 0 }], p, EASE_IN)
    if (opacite > 0) {
      const cx = c.x + c.cote / 2
      const cy = c.y + c.cote / 2
      ctx.save()
      ctx.globalAlpha = alpha * opacite
      ctx.translate(cx, cy + (-0.2 + 0.9 * e) * c.cote)
      ctx.scale(c.position % 2 ? -1 : 1, 1 + 0.3 * e)
      ctx.translate(-cx, -cy)
      peindre(ctx, c.planche, c.sprite(`grains:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    if (GRAINS_EN_PLUS > 0) grains(c, p, alpha)
    return true
  },
}

// Les grains de plus : ils quittent le bord bas de la dalle, tombent en s'écartant et s'éteignent. Des carrés pleins de la couleur de
// la dalle, tous ceux d'une case d'un seul tracé (des carrés pleins, sans rotation : une rotation par éclat coûtait, voir effet-marbre.js) ;
// leurs trajectoires viennent de hasard(ligne, col).
function grains(c, p, alpha) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.25 * p)
  if (fade <= 0) return
  const g = Math.max(1, Math.round(densite * 1.2))
  ctx.beginPath()
  for (let i = 0; i < GRAINS_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 70 + i)
    const h2 = hasard(ligne, col, 90 + i)
    const x = c.x + cote * (0.1 + 0.8 * h1) + cote * (h2 - 0.5) * 0.5 * p
    const y = c.y + cote * (0.55 + 0.4 * h2) + cote * (0.15 + 0.5 * h1) * p + cote * 0.6 * p * p
    const t = i % 3 === 0 ? 2 * g : g
    ctx.rect(Math.round(x), Math.round(y), t, t)
  }
  ctx.fillStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.fill()
  ctx.globalAlpha = alpha
}
