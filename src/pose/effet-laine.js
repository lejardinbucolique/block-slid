// L'effacement de la Laine dans la grille dessinée (BS96), refait d'après son animation CSS (style.css, « Laine » ; pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : le fil, épais et retordu, de la couleur du bloc, se faufile de gauche à droite (de haut en bas pour une colonne), de bloc en bloc.
// - L'effacement : le fil reste tendu et la bande se défait vers la droite en se resserrant sur lui, de bloc en bloc ; puis elle retombe en
//   pivotant et s'estompe. Le CSS voudrait un rétrécissement par crans (steps(5, end) sur la clé 0 %), mais le navigateur n'applique la
//   fonction d'une clé qu'aux propriétés que cette clé déclare, et la clé 0 % n'en déclare aucune : mesuré dans Chrome, le rétrécissement y
//   est continu. Le canvas fait comme l'écran (CRANS = 0) ; CRANS = 5 rend les cinq crans voulus.
// Le fil est le vrai : photographié avec le CSS du style (src/pose/sprites.js, « fil », « filV »). En plus du CSS : quelques brins de
// laine qui se détachent de la bande à chaque cran (BRINS_EN_PLUS).

import { borne, entre, peindre, bezier, cles, hasard, echelle, translation, rotation, composer, melanger, transformerAutour, EASE_IN } from './effets-commun.js'

// laine-fil : cubic-bezier(.3, .6, .4, 1), sur 60 % de la durée, avec le délai de sa case (40 % de la durée sur la ligne).
const FIL = bezier(0.3, 0.6, 0.4, 1)
// Les brins de plus qu'au CSS : de courts traits de la couleur du bloc, lâchés à chaque cran de la bande, qui tombent en s'éteignant.
// Mis à 0 pour retrouver le CSS.
export const BRINS_EN_PLUS = 5
// Le nombre de crans du rétrécissement : 0 pour le rendre continu comme le navigateur le joue, 5 pour les cinq crans que le CSS annonce.
export const CRANS = 0

// La matrice et l'opacité de laine-efface à la progression p (0 à 1) de l'animation, pour une bande de côté `dalle` : d'abord son
// rétrécissement jusqu'à 70 % du temps (continu, ou en `crans` crans), où elle ne fait plus que 14 % de large (en colonne : de haut) et 60 % de l'autre sens ; puis, en
// ease-in, elle tombe de 110 % de côté en pivotant de 35° (-35° en colonne) en s'estompant. L'origine : le bord droit (en colonne, le bas).
// m est null avant le début.
export function bande(p, dalle, vertical, crans = CRANS) {
  const fin = vertical
    ? composer(translation(1.1 * dalle, 0), echelle(0.6, 0.14), rotation(-35))
    : composer(translation(0, 1.1 * dalle), echelle(0.14, 0.6), rotation(35))
  const milieu = vertical ? echelle(0.6, 0.14) : echelle(0.14, 0.6)
  if (p < 0) return { m: null, opacite: 1 }
  if (p <= 0.7) {
    const q = p / 0.7
    const cran = crans > 0 ? Math.floor(q * crans) / crans : q
    return { m: vertical ? echelle(entre(1, 0.6, cran), entre(1, 0.14, cran)) : echelle(entre(1, 0.14, cran), entre(1, 0.6, cran)), opacite: 1 }
  }
  const q = EASE_IN((p - 0.7) / 0.3)
  return { m: melanger(milieu, fin, q), opacite: 1 - q }
}

export const laine = {
  nom: 'laine',
  morceaux: ['fil', 'filV'],

  allume(c) {
    const { ctx, duree, densite } = c
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    const delai = (c.position / c.cols) * duree * 0.4
    const p = (c.t - delai) / (duree * 0.6)
    if (p > 0) {
      const e = p >= 1 ? 1 : FIL(p)
      // Le fil dépasse de 2 px la bande (left et right : -2px ; en colonne top et bottom), son origine est son bord de départ.
      const bord = c.x + densite - 2 * densite
      const haut = c.y + densite - 2 * densite
      ctx.save()
      if (c.vertical) {
        ctx.translate(0, haut)
        ctx.scale(1, e)
        ctx.translate(0, -haut)
      } else {
        ctx.translate(bord, 0)
        ctx.scale(e, 1)
        ctx.translate(-bord, 0)
      }
      peindre(ctx, c.planche, c.sprite(c.vertical ? `filV:${c.couleur}` : `fil:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    return c.t < Math.max(duree, delai + duree * 0.6)
  },

  efface(c) {
    const { ctx, duree, densite, vertical } = c
    const delai = (c.position / c.cols) * duree * 0.35
    const p = (c.t - delai) / (duree * 0.65)
    const encore = c.t < duree
    if (p >= 1) return encore
    const dalle = c.cote - 2 * densite // la bande : 1 px de chaque côté du bloc
    const alpha = ctx.globalAlpha
    // La bande (laine-efface) : voir bande().
    const { m, opacite } = bande(p, dalle, vertical)
    const ox = vertical ? c.x + c.cote / 2 : c.x + densite + dalle
    const oy = vertical ? c.y + densite + dalle : c.y + c.cote / 2
    ctx.save()
    ctx.globalAlpha = alpha * opacite
    if (m) transformerAutour(ctx, m, ox, oy)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    peindre(ctx, c.planche, c.sprite(vertical ? `filV:${c.couleur}` : `fil:${c.couleur}`), c.x, c.y) // le fil tendu, sur la bande
    ctx.restore()
    ctx.globalAlpha = alpha
    if (BRINS_EN_PLUS > 0 && p > 0) brins(c, p)
    return encore
  },
}

// Les brins de plus : de courts traits courbés, un par cran de la bande, qui se détachent du bord qui se défait, tombent et s'éteignent.
// Tous ceux d'une case d'un seul tracé ; les trajectoires viennent de hasard(ligne, col).
function brins(c, p) {
  const { ctx, ligne, col, cote, densite, vertical } = c
  const fade = Math.max(0, 1 - 1.3 * p)
  if (fade <= 0) return
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  for (let i = 0; i < BRINS_EN_PLUS; i++) {
    const depart = (i + 1) * 0.14 // le cran où le brin se détache (en fraction de la durée)
    const k = borne((p - depart) / 0.5)
    if (k <= 0) continue
    const h1 = hasard(ligne, col, 110 + i)
    const h2 = hasard(ligne, col, 130 + i)
    // le long de la bande, au bord qui se défait : le côté droit (le bas en colonne)
    const along = cote * (0.2 + 0.6 * h1)
    const bx = vertical ? c.x + along : c.x + cote - cote * 0.14 * (i + 1) * 0.5
    const by = vertical ? c.y + cote - cote * 0.14 * (i + 1) * 0.5 : c.y + along
    const dx = (vertical ? 0.2 : 0.7) * cote * (h2 - 0.2) * k
    const dy = (vertical ? 0.7 : 0.2) * cote * (h2 + 0.3) * k + cote * 0.5 * k * k
    const x = bx + dx
    const y = by + dy
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + cote * 0.12 * (h1 - 0.5), y + cote * 0.1, x + cote * 0.2 * (h2 - 0.5), y + cote * 0.22)
  }
  ctx.lineWidth = Math.max(1, Math.round(densite * 1.5))
  ctx.lineCap = 'round'
  ctx.strokeStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.stroke()
  ctx.globalAlpha = alpha
}
