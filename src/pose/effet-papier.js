// L'effacement du Papier dans la grille dessinée (BS96), refait d'après son animation CSS (style.css, « Papier » ; pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : chaque feuille se rabat en accordéon sur ses plis, de gauche à droite (de haut en bas pour une colonne), de bloc en bloc,
//   et finit un peu plus petite, légèrement penchée.
// - L'effacement : elle se froisse en boule serrée qui s'envole vers le haut en tournant et s'estompe.
// Le CSS rabat la feuille en perspective (rotateY, rotateX en colonne) : le canvas 2D n'a pas de perspective, la feuille s'y rétrécit du
// cosinus de l'angle, sans le trapèze (un peu moins de 10 % d'écart sur les bords, pendant 100 ms). La boule se découpe d'un coin
// arrondi qui s'arrondit, comme le border-radius du CSS. En plus du CSS : quelques bouts de papier qui s'échappent (BOUTS_EN_PLUS).

import { borne, peindre, bezier, cles, hasard, IDENTITE, echelle, translation, rotation, biais, composer, melanger, transformerAutour, EASE_IN_OUT } from './effets-commun.js'

// papier-envol : cubic-bezier(.4, 0, .7, 1) entre chaque paire de clés.
const ENVOL = bezier(0.4, 0, 0.7, 1)
// Les bouts de papier de plus qu'au CSS : de petits carrés de la couleur du bloc, d'un seul tracé. Mis à 0 pour retrouver le CSS.
export const BOUTS_EN_PLUS = 5
// La feuille à plat, après l'allumage (le dernier cadre de papier-plie, le premier de papier-envol).
const PLIEE = composer(echelle(0.82, 0.9), rotation(-3))

// Un interlude de papier-plie à la progression p (0 à 1), en matrice 2D : « perspective(200px) rotateY(a) scaleX(s) skewY(k) » devient
// scaleX(cos a × s) skewY(k) ; en colonne, rotateX, scaleY et skewX, de l'autre sens.
export function plie(p, vertical) {
  let angle
  let ech
  let skew
  if (p <= 0.4) {
    const q = EASE_IN_OUT(p / 0.4)
    angle = 28 * q; ech = 1 + (0.92 - 1) * q; skew = 0
  } else if (p <= 0.75) {
    const q = EASE_IN_OUT((p - 0.4) / 0.35)
    angle = 28 + (-18 - 28) * q; ech = 0.92 + (0.86 - 0.92) * q; skew = -3 * q
  } else {
    // 75 % → 100 % : « perspective rotateY scaleX skewY » vers « scale rotate » : le navigateur interpole les matrices.
    const q = EASE_IN_OUT((p - 0.75) / 0.25)
    const a75 = Math.cos((-18 * Math.PI) / 180) * 0.86
    const m75 = vertical ? composer(echelle(1, a75), biais(-3, 0)) : composer(echelle(a75, 1), biais(0, -3))
    return melanger(m75, PLIEE, q)
  }
  const k = Math.cos((angle * Math.PI) / 180) * ech
  return vertical ? composer(echelle(1, k), biais(skew, 0)) : composer(echelle(k, 1), biais(0, skew))
}

// La matrice et le coin arrondi de papier-envol à la progression p (0 à 1) de l'animation, pour une feuille de côté `cote` : de la feuille
// à plat à 35 % (tournée de 60°, réduite à .5, penchée de (10°, -8°), le coin à 45 %), puis à 100 % (montée de 170 % de sa hauteur, tournée de
// 260°, réduite à .32, le coin à 50 %, opacité 0). Les listes de transformations n'ont pas les mêmes fonctions d'une clé à l'autre : le
// navigateur interpole les matrices décomposées, comme melanger. `rayon` : le coin, en part du côté.
export function envol(p, cote) {
  const milieu = composer(rotation(60), echelle(0.5, 0.5), biais(10, -8))
  const fin = composer(translation(0, -1.7 * cote), rotation(260), echelle(0.32, 0.32), biais(10, -8))
  if (p <= 0) return { m: PLIEE, rayon: 1 / cote, opacite: 1 }
  if (p <= 0.35) {
    const q = ENVOL(p / 0.35)
    return { m: melanger(PLIEE, milieu, q), rayon: (1 + (0.45 * cote - 1) * q) / cote, opacite: 1 }
  }
  const q = ENVOL((p - 0.35) / 0.65)
  return { m: melanger(milieu, fin, q), rayon: 0.45 + 0.05 * q, opacite: 1 - q }
}

export const papier = {
  nom: 'papier',
  morceaux: [],

  allume(c) {
    const { ctx, duree } = c
    const delai = (c.position / c.cols) * duree * 0.35
    const p = borne((c.t - delai) / duree)
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    ctx.save()
    transformerAutour(ctx, p <= 0 ? IDENTITE : plie(p, c.vertical), cx, cy)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    ctx.restore()
    return c.t < Math.max(duree, delai + duree)
  },

  efface(c) {
    const { ctx, duree, densite } = c
    const delai = (c.position / c.cols) * duree * 0.25
    const p = (c.t - delai) / duree
    const encore = c.t < duree
    if (p >= 1) return encore
    const cote = c.cote - 3 * densite // la feuille : 1,5 px de chaque côté du bloc
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    const { m, rayon, opacite } = envol(p, cote)
    const alpha = ctx.globalAlpha
    ctx.save()
    ctx.globalAlpha = alpha * opacite
    transformerAutour(ctx, m, cx, cy)
    // Le coin qui s'arrondit : la feuille se découpe d'un rectangle arrondi du rayon courant (border-radius du CSS, en part de sa taille ; son
    // ombre, qui déborde de 2 px, s'arrête là : on ne la voit déjà plus guère sur une boule).
    if (rayon > 0.08) {
      ctx.beginPath()
      if (typeof ctx.roundRect === 'function') ctx.roundRect(cx - cote / 2, cy - cote / 2, cote, cote, Math.min(rayon, 0.5) * cote)
      else ctx.rect(cx - cote / 2, cy - cote / 2, cote, cote)
      ctx.clip()
    }
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    ctx.restore()
    ctx.globalAlpha = alpha
    if (BOUTS_EN_PLUS > 0 && p > 0.1) bouts(c, p)
    return encore
  },
}

// Les bouts de papier de plus : de petits carrés de la couleur du bloc qui se détachent de la boule, montent en s'écartant et
// s'éteignent. Tous ceux d'une case d'un seul tracé ; les trajectoires viennent de hasard(ligne, col).
function bouts(c, p) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.3 * p)
  if (fade <= 0) return
  const k = borne((p - 0.1) / 0.9)
  const e = ENVOL(k)
  const g = Math.max(1, Math.round(densite * 1.5))
  const alpha = ctx.globalAlpha
  ctx.beginPath()
  for (let i = 0; i < BOUTS_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 230 + i)
    const h2 = hasard(ligne, col, 250 + i)
    const x = c.x + cote * (0.2 + 0.6 * h1) + cote * (h2 - 0.5) * 0.8 * e
    const y = c.y + cote * (0.3 + 0.4 * h2) - cote * (0.4 + 0.9 * h1) * e
    ctx.rect(Math.round(x), Math.round(y), i % 2 ? g : 2 * g, g)
  }
  ctx.fillStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.fill()
  ctx.globalAlpha = alpha
}
