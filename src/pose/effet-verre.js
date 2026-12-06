// L'effacement du Verre dans la grille dessinée (BS97), refait d'après son animation CSS (style.css, « Verre » ; pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes, mêmes découpes.
// - L'allumage : une bande de lumière blanche, en biais, balaie la dalle de gauche à droite (de haut en bas pour une colonne), de dalle en
//   dalle ; elle ne se voit que dans la dalle (le dessin coupe ce qui déborde).
// - L'effacement : la dalle se brise en trois éclats, découpés dans le même verre (clip-path), qui tombent chacun de leur côté (en tournant, si
//   ROTATION_ECLATS le veut) et s'estompent.
// La bande et les éclats sont les vrais : photographiés avec le CSS du style (src/pose/sprites.js, « eclat », « eclatV », « eclatA »,
// « eclatB », « eclatC »). En plus du CSS : un éclair blanc le long des cassures et des esquilles qui giclent (ECLATS_EN_PLUS).

import { borne, peindre, bezier, cles, hasard, composer, translation, rotation, transformerAutour, EASE_IN_OUT } from './effets-commun.js'

// verre-eclat-a, -b et -c : cubic-bezier(.4, 0, .9, .6), la dalle ne bouge pas avant 10 % du temps.
const BRISE = bezier(0.4, 0, 0.9, 0.6)
// L'inset du dessin de la dalle dans son bloc (style.css : inset: 1.5px) et son coin arrondi, en px CSS.
const INSET = 1.5
const RAYON = 3
// Les éclats : le sprite, et la fin de verre-eclat-a, -b, -c (translate en fractions de la dalle, rotate en degrés).
const ECLATS = [
  { sprite: 'eclatB', x: 0.24, y: 0.7, angle: 30 },
  { sprite: 'eclatA', x: -0.22, y: 0.9, angle: -24 },
  { sprite: 'eclatC', x: 0.04, y: 1.3, angle: -10 },
]
// Les cassures de la dalle (les arêtes des polygones des trois éclats), en fractions de la dalle : le point d'impact, d'où elles partent.
const IMPACT = [0.38, 0.45]
const CASSURES = [[[0.55, 0], IMPACT], [IMPACT, [0, 0.7]], [IMPACT, [0.62, 0.52], [1, 0.6]]]
// Les éclats tournent de 10 à 30° au CSS : refaire ces rotations dans le canvas coûte (quatre lignes à CPU x6, 3 essais, plus longue image / médiane :
// 217/217 avec, 117/100 sans, l'effet générique 117/100), les éclats ne font donc que se déplacer et s'estomper. 1 pour retrouver la rotation du CSS.
export const ROTATION_ECLATS = 0
// Les esquilles de plus qu'au CSS : de petits triangles de verre teinté, lancés du point d'impact. Mis à 0 pour retrouver le CSS (l'éclair
// des cassures s'éteint avec).
export const ECLATS_EN_PLUS = 7

export const verre = {
  nom: 'verre',
  morceaux: ['eclat', 'eclatV', 'eclatA', 'eclatB', 'eclatC'],

  allume(c) {
    const { ctx, duree, densite } = c
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    // La bande (verre-eclat : ease-in-out, avec le délai de sa case) : elle traverse de -110 % à 110 % de la dalle, son opacité monte à 1
    // à 15 % du temps et retombe à 85 %. Le dessin de la dalle coupe ce qui déborde (overflow: hidden, coins arrondis).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / duree
    if (q > 0 && q < 1) {
      const opacite = cles([{ a: 0, v: 0 }, { a: 0.15, v: 1 }, { a: 0.85, v: 1 }, { a: 1, v: 0 }], q, EASE_IN_OUT)
      if (opacite > 0) {
        const dalle = c.cote - 2 * INSET * densite
        const marche = (-1.1 + 2.2 * EASE_IN_OUT(q)) * dalle
        const alpha = ctx.globalAlpha
        ctx.save()
        ctx.beginPath()
        if (typeof ctx.roundRect === 'function') ctx.roundRect(c.x + INSET * densite, c.y + INSET * densite, dalle, dalle, RAYON * densite)
        else ctx.rect(c.x + INSET * densite, c.y + INSET * densite, dalle, dalle)
        ctx.clip()
        ctx.globalAlpha = alpha * opacite
        if (c.vertical) ctx.translate(0, marche)
        else ctx.translate(marche, 0)
        peindre(ctx, c.planche, c.sprite(c.vertical ? 'eclatV' : 'eclat'), c.x, c.y)
        ctx.restore()
        ctx.globalAlpha = alpha
      }
    }
    return c.t < Math.max(duree, delai + duree)
  },

  efface(c) {
    const { ctx, duree, densite } = c
    const p = c.t / duree
    if (p >= 1) return false
    // Les trois éclats (ease verre : rien avant 10 % du temps, puis la courbe jusqu'à la fin) : chacun tombe de son côté en tournant, et
    // s'estompe. Le ::before (éclat B) se peint avant le dessin (A), le ::after (C) après.
    const u = p <= 0.1 ? 0 : BRISE((p - 0.1) / 0.9)
    const dalle = c.cote - 2 * INSET * densite
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    const alpha = ctx.globalAlpha
    ctx.globalAlpha = alpha * (1 - u)
    for (const e of ECLATS) {
      ctx.save()
      transformerAutour(ctx, composer(translation(e.x * dalle * u, e.y * dalle * u), rotation(ROTATION_ECLATS * e.angle * u)), cx, cy)
      peindre(ctx, c.planche, c.sprite(`${e.sprite}:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    ctx.globalAlpha = alpha
    if (ECLATS_EN_PLUS > 0) {
      if (p < 0.3) cassures(c, p, dalle)
      esquilles(c, p, alpha, dalle)
    }
    return true
  },
}

// L'éclair le long des cassures : un trait blanc qui s'éteint avec les premiers instants de la chute.
function cassures(c, p, dalle) {
  const { ctx, densite } = c
  const x0 = c.x + INSET * densite
  const y0 = c.y + INSET * densite
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  for (const ligne of CASSURES) {
    ctx.moveTo(x0 + ligne[0][0] * dalle, y0 + ligne[0][1] * dalle)
    for (let i = 1; i < ligne.length; i++) ctx.lineTo(x0 + ligne[i][0] * dalle, y0 + ligne[i][1] * dalle)
  }
  ctx.lineWidth = Math.max(1, Math.round(densite))
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#fff'
  ctx.globalAlpha = alpha * 0.9 * (1 - p / 0.3)
  ctx.stroke()
  ctx.globalAlpha = alpha
}

// Les esquilles : de petits triangles du verre de la dalle, qui partent des cassures, filent vers le bas et les côtés, retombent en tournant
// et s'éteignent. Tous ceux d'une case d'un seul tracé, avec un liseré blanc fin ; les trajectoires viennent de hasard(ligne, col).
function esquilles(c, p, alpha, dalle) {
  const { ctx, ligne, col, densite } = c
  if (p < 0.1) return
  const fade = Math.max(0, 1 - 1.25 * p) * Math.min(1, (p - 0.1) / 0.08)
  if (fade <= 0) return
  const k = borne((p - 0.1) / 0.9)
  const e = BRISE(k) * 0.55 + k * 0.45
  const x0 = c.x + INSET * densite
  const y0 = c.y + INSET * densite
  ctx.beginPath()
  for (let i = 0; i < ECLATS_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 310 + i)
    const h2 = hasard(ligne, col, 330 + i)
    // le point de départ : sur une des cassures, entre ses deux premiers points
    const [a, b] = CASSURES[i % CASSURES.length]
    const t = 0.15 + 0.7 * h1
    const sx = x0 + (a[0] + (b[0] - a[0]) * t) * dalle
    const sy = y0 + (a[1] + (b[1] - a[1]) * t) * dalle
    const angle = Math.PI * (0.1 + 0.8 * h2) // vers le bas et les côtés
    const portee = dalle * (0.25 + 0.5 * h2)
    const x = sx + Math.cos(angle + Math.PI * (i % 2)) * portee * e
    const y = sy + Math.sin(angle) * portee * e + dalle * 0.8 * k * k
    const r = dalle * (0.035 + 0.035 * h1)
    const rot = (h2 - 0.5) * 7 * k + i
    ctx.moveTo(x + Math.cos(rot) * r * 1.4, y + Math.sin(rot) * r * 1.4)
    ctx.lineTo(x + Math.cos(rot + 2.4) * r, y + Math.sin(rot + 2.4) * r)
    ctx.lineTo(x + Math.cos(rot + 4) * r, y + Math.sin(rot + 4) * r)
    ctx.closePath()
  }
  ctx.fillStyle = c.couleur
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = Math.max(1, Math.round(densite * 0.5))
  ctx.globalAlpha = alpha * fade
  ctx.fill()
  ctx.stroke()
  ctx.globalAlpha = alpha
}
