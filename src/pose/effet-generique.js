// L'effet d'effacement générique de la grille dessinée (BS94), pour les styles qui n'ont pas encore le leur : la ligne s'éclaire
// d'une pulsation douce, puis chaque case rétrécit et s'estompe, de case en case le long de la ligne (le prototype de BS92).

import { borne, peindre, peindreEchelle, eclaircir } from './effets-commun.js'

export const generique = {
  nom: 'generique',
  morceaux: [],
  // c : voir effets.js. Rend vrai tant que l'effet a encore quelque chose à montrer.
  allume(c) {
    const s = c.sprite(`bloc:${c.couleur}`)
    const delai = (c.position / c.cols) * c.duree * 0.4
    const p = borne((c.t - delai) / (c.duree * 0.6))
    peindre(c.ctx, c.planche, s, c.x, c.y)
    eclaircir(c.ctx, c.planche, s, c.x, c.y, 0.22 * Math.sin(Math.PI * p))
    return c.t < c.duree
  },
  efface(c) {
    const s = c.sprite(`bloc:${c.couleur}`)
    const delai = (c.position / c.cols) * c.duree * 0.25
    const p = borne((c.t - delai) / (c.duree * 0.75))
    if (p >= 1) return false
    const alpha = c.ctx.globalAlpha
    c.ctx.globalAlpha = alpha * (1 - p)
    peindreEchelle(c.ctx, c.planche, s, c.x, c.y, c.cote, 1 - 0.8 * p * p)
    c.ctx.globalAlpha = alpha
    return true
  },
}
