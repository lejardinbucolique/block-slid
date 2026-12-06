// L'effacement du Bonbon dans la grille dessinée (BS96), refait d'après son animation CSS (style.css, « Bonbon ») : mêmes durées,
// mêmes délais, mêmes courbes.
// - L'allumage : le bonbon gonfle comme une bulle, de gauche à droite, de bloc en bloc, pendant qu'un anneau clair s'élargit autour.
// - L'effacement : la bulle s'ouvre et s'efface (55 % de la durée) pendant que des gouttes de sa couleur giclent et s'estompent.
// L'anneau et les gouttes sont les vrais : photographiés avec le CSS du style (src/pose/sprites.js, « anneau », « gouttes »). En plus
// du CSS : des gouttelettes qui giclent plus loin (GOUTTES_EN_PLUS).

import { borne, peindre, bezier, cles, hasard, echelle, translation, composer, transformerAutour, EASE_OUT, EASE_IN_OUT } from './effets-commun.js'

// bonbon-gouttes : cubic-bezier(.2, .7, .4, 1).
const GICLE = bezier(0.2, 0.7, 0.4, 1)
// Les gouttelettes de plus qu'au CSS : de petits ronds de la couleur du bloc, d'un seul tracé. Mis à 0 pour retrouver le CSS.
export const GOUTTES_EN_PLUS = 6

export const bonbon = {
  nom: 'bonbon',
  morceaux: ['anneau', 'gouttes'],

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
    const { ctx, duree } = c
    const alpha = ctx.globalAlpha
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    // Les gouttes (bonbon-gouttes : toute la durée, sans délai) : ::before du bloc, sous le bonbon. Elles naissent à .3 fois, grandissent à
    // 1,25 en descendant de 12 % de leur boîte (1,8 fois la case de haut) ; opacité 0, 1 à 20 %, 0.
    const g = c.t / duree
    if (g < 1) {
      const e = GICLE(Math.max(0, g))
      const opacite = cles([{ a: 0, v: 0 }, { a: 0.2, v: 1 }, { a: 1, v: 0 }], g, GICLE)
      if (opacite > 0) {
        ctx.save()
        ctx.globalAlpha = alpha * opacite
        transformerAutour(ctx, composer(echelle(0.3 + 0.95 * e), translation(0, 0.12 * 1.8 * c.cote * e)), cx, cy)
        peindre(ctx, c.planche, c.sprite(`gouttes:${c.couleur}`), c.x, c.y)
        ctx.restore()
      }
      if (GOUTTES_EN_PLUS > 0) gouttelettes(c, g, alpha)
    }
    // Le bonbon (bonbon-eclate : 55 % de la durée, ease-out entre les clés) : il s'élargit à 1,18 de large et 1,25 de haut à 30 %, puis à
    // 1,4 et 1,5 en s'effaçant.
    const p = c.t / (duree * 0.55)
    if (p < 1) {
      const sx = cles([{ a: 0, v: 1 }, { a: 0.3, v: 1.18 }, { a: 1, v: 1.4 }], p, EASE_OUT)
      const sy = cles([{ a: 0, v: 1 }, { a: 0.3, v: 1.25 }, { a: 1, v: 1.5 }], p, EASE_OUT)
      ctx.save()
      ctx.globalAlpha = alpha * cles([{ a: 0, v: 1 }, { a: 0.3, v: 1 }, { a: 1, v: 0 }], p, EASE_OUT)
      transformerAutour(ctx, echelle(sx, sy), cx, cy)
      peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    return c.t < duree
  },
}

// Les gouttelettes de plus : elles partent du centre de la bulle, filent plus loin que les gouttes du CSS, retombent un peu et
// s'éteignent. Des ronds pleins de la couleur du bloc, tous d'un seul tracé ; leurs trajectoires viennent de hasard(ligne, col).
function gouttelettes(c, g, alpha) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.25 * g)
  if (fade <= 0) return
  const e = GICLE(g)
  const r = Math.max(1, 0.05 * cote)
  ctx.beginPath()
  for (let i = 0; i < GOUTTES_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 190 + i)
    const h2 = hasard(ligne, col, 210 + i)
    const angle = Math.PI * 2 * (i / GOUTTES_EN_PLUS + 0.1 * h1)
    const portee = cote * (0.55 + 0.45 * h2)
    const x = c.x + c.cote / 2 + Math.cos(angle) * portee * e
    const y = c.y + c.cote / 2 + Math.sin(angle) * portee * e + cote * 0.25 * g * g
    ctx.moveTo(x + r * (1 - 0.4 * g), y)
    ctx.arc(x, y, r * (1 - 0.4 * g), 0, Math.PI * 2)
  }
  ctx.fillStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.fill()
  ctx.globalAlpha = alpha
}
