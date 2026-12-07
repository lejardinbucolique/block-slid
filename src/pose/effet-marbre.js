// L'effacement du Marbre dans la grille dessinée (BS94), refait d'après son animation CSS (style.css, « Marbre », et pose.css
// pour la colonne) : mêmes durées, mêmes délais, mêmes courbes, mêmes découpes.
// - L'allumage : la plaque s'éclaire un peu (brightness 1,1 à mi-course) et une fissure en zigzag, un trait sombre bordé de clair,
//   s'ouvre de gauche à droite, de bloc en bloc (de haut en bas pour une colonne).
// - L'effacement : la plaque se fend le long de la fissure, ses deux moitiés basculent chacune de leur côté et tombent en
//   s'estompant, pendant qu'un petit nuage de poussière claire monte et s'efface. En plus du CSS : des grains de poussière (grains).

import { borne, peindre, peindreRangs, eclaircir, bezier, cles, hasard, EASE_IN_OUT, EASE_OUT } from './effets-commun.js'

// Les deux moitiés de la plaque : leur sprite (photographié avec la découpe du CSS, son clip-path), les rangs du sprite qu'elle
// occupe (la découpe va de 34 à 62 % du bloc, avec une marge : copier un sprite coûte sa surface, transparent compris), le point
// fixe de la bascule (transform-origin, en fractions du bloc) et sa fin (marbre-haut, marbre-bas : translate en fractions du bloc,
// rotate en degrés).
const HAUT = { sprite: 'moitieHaut', rangs: [0, 0.68], origine: [0, 1], fin: { x: -0.1, y: 0.95, angle: -16 } }
const BAS = { sprite: 'moitieBas', rangs: [0.3, 1], origine: [1, 0], fin: { x: 0.1, y: 1.2, angle: 12 } }
// Les rangs du nuage de poussière (ses taches vont de 25 à 85 % du bloc).
const RANGS_POUSSIERE = [0.18, 0.92]
// BS98 : le CSS (bezier .45, 0, .9, .6 après 15 % d'immobilité) laissait les moitiés presque en place plus de la moitié du temps, ce que
// des effacements de 1,2 s font voir ; le canvas les lâche à 8 % et les fait tomber plus tôt (le rendu en éléments garde le CSS).
const TENUE = 0.08
const CHUTE = bezier(0.4, 0, 0.8, 0.7)

export const marbre = {
  nom: 'marbre',
  morceaux: ['fissure', 'fissureV', 'moitieHaut', 'moitieBas', 'poussiere'],

  allume(c) {
    const { ctx, duree } = c
    const s = c.sprite(`bloc:${c.couleur}`)
    const p = c.t / duree
    peindre(ctx, c.planche, s, c.x, c.y)
    eclaircir(ctx, c.planche, s, c.x, c.y, cles([{ a: 0, v: 0 }, { a: 0.5, v: 0.1 }, { a: 1, v: 0 }], borne(p), EASE_IN_OUT))
    // La fissure, avec son délai de case en case ; elle s'ouvre pendant la première moitié de l'animation, puis reste.
    const delai = (c.position / c.cols) * duree * 0.5
    const q = (c.t - delai) / duree
    const ouverture = q <= 0 ? 0 : q >= 0.5 ? 1 : EASE_OUT(q / 0.5)
    // Le trait est celui du CSS, photographié entier (sprites.js : fissure, fissureV) ; il s'ouvre en s'étirant depuis le bord gauche
    // du dessin (transform-origin: left center, scaleX), ou depuis son bord haut pour une colonne.
    if (ouverture > 0) {
      const ix = c.x + c.densite
      const iy = c.y + c.densite
      ctx.save()
      if (c.vertical) {
        ctx.translate(0, iy)
        ctx.scale(1, ouverture)
        ctx.translate(0, -iy)
      } else {
        ctx.translate(ix, 0)
        ctx.scale(ouverture, 1)
        ctx.translate(-ix, 0)
      }
      peindre(ctx, c.planche, c.sprite(c.vertical ? 'fissureV' : 'fissure'), c.x, c.y)
      ctx.restore()
    }
    return c.t < Math.max(duree, delai + duree * 0.5)
  },

  efface(c) {
    const { ctx, duree } = c
    const p = c.t / duree
    if (p >= 1) return false
    const d = c.densite
    const ix = c.x + d
    const iy = c.y + d
    const cote = c.cote - 2 * d
    const alpha = ctx.globalAlpha
    // La poussière (le dessin <i> de la case) : de .5 à 1,4 fois sa taille en montant de 12 %, son opacité de 0 à 1 au quart du
    // temps puis à 0.
    const e = EASE_OUT(borne(p))
    const opacite = cles([{ a: 0, v: 0 }, { a: 0.25, v: 1 }, { a: 1, v: 0 }], borne(p), EASE_OUT)
    if (opacite > 0) {
      ctx.save()
      ctx.globalAlpha = alpha * opacite
      ctx.translate(ix + cote / 2, iy + cote / 2 - 0.12 * cote * e)
      ctx.scale(0.5 + 0.9 * e, 0.5 + 0.9 * e)
      peindreRangs(ctx, c.planche, c.sprite('poussiere'), -c.cote / 2, -c.cote / 2, ...RANGS_POUSSIERE)
      ctx.restore()
    }
    // Les deux moitiés, par-dessus (z-index 1) : immobiles jusqu'à 8 % du temps (TENUE), puis elles tombent.
    const u = p <= TENUE ? 0 : CHUTE((p - TENUE) / (1 - TENUE))
    for (const m of [HAUT, BAS]) {
      if (1 - u <= 0) continue
      const ox = ix + m.origine[0] * cote
      const oy = iy + m.origine[1] * cote
      ctx.save()
      ctx.globalAlpha = alpha * (1 - u)
      ctx.translate(ox + m.fin.x * cote * u, oy + m.fin.y * cote * u)
      ctx.rotate((m.fin.angle * u * Math.PI) / 180)
      ctx.translate(-ox, -oy)
      peindreRangs(ctx, c.planche, c.sprite(`${m.sprite}:${c.couleur}`), c.x, c.y, ...m.rangs)
      ctx.restore()
    }
    if (u > 0) grains(c, u, ix, iy, cote)
    return true
  },
}

// L'enrichissement du canvas (BS94), que le CSS n'avait pas : quand la plaque se fend, des grains de poussière claire
// s'échappent de la fissure, sautent et retombent en s'éteignant. Des rectangles pleins, tous ceux d'une case d'un seul tracé :
// mesurés sans coût (4 lignes, CPU x6 : 133 ms au pire, comme sans eux). Des éclats de la plaque qui tournoient (trois petits carrés
// du sprite par case) ont été essayés et retirés : 17 à 33 ms de plus à 4 lignes, encore 0 à 17 sans rotation. Les trajectoires
// viennent de hasard(ligne, col) : la même d'une image à l'autre.
const GRAINS = 5
const POUSSIERE = 'rgba(240, 236, 228, 0.9)'

function grains(c, u, ix, iy, cote) {
  const { ctx, ligne, col } = c
  const alpha = ctx.globalAlpha
  // Ils montent depuis la fissure (à mi-hauteur), puis retombent, et s'éteignent avant la fin de la chute des moitiés.
  const opacite = Math.max(0, 1 - 1.4 * u)
  if (opacite > 0) {
    const g = Math.max(1, Math.round(c.densite * 1.5))
    ctx.beginPath()
    for (let i = 0; i < GRAINS; i++) {
      const h1 = hasard(ligne, col, i)
      const h2 = hasard(ligne, col, i + 10)
      const x = ix + cote * (0.1 + 0.8 * h1) + cote * (h2 - 0.5) * 0.7 * u
      const y = iy + cote * 0.5 - cote * (0.5 + 0.4 * h2) * u + cote * 0.8 * u * u
      ctx.rect(Math.round(x), Math.round(y), g, g)
    }
    ctx.fillStyle = POUSSIERE
    ctx.globalAlpha = alpha * opacite
    ctx.fill()
  }
  ctx.globalAlpha = alpha
}
