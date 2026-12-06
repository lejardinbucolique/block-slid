// L'effacement de la Gemme dans la grille dessinée (BS97), refait d'après son animation CSS (style.css, « Gemme » ; pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : la pierre scintille (son opacité ondule) pendant qu'un balayage de lumière en biais la traverse, de gauche à droite (de haut
//   en bas pour une colonne), de pierre en pierre ; le bloc coupe ce qui déborde.
// - L'effacement : la pierre se resserre en tournant de 8° et s'éteint, pendant qu'une gerbe d'étincelles et de petites étoiles s'écarte de
//   son centre en s'estompant.
// Le balayage et la gerbe sont les vrais : photographiés avec le CSS du style (src/pose/sprites.js, « balayage », « balayageV », « etoiles »).
// En plus du CSS : des étincelles en losange qui giclent et des éclats de la couleur de la pierre (ETINCELLES_EN_PLUS).

import { borne, peindre, cles, hasard, transformerAutour, echelle, rotation, composer, EASE_IN, EASE_OUT, EASE_IN_OUT } from './effets-commun.js'

// Les étincelles de plus qu'au CSS : de petits losanges blancs qui giclent du centre de la pierre, et des éclats de sa couleur (la moitié, en
// plus petit) qui retombent. Tous d'un tracé par couleur. Mis à 0 pour retrouver le CSS.
export const ETINCELLES_EN_PLUS = 8

// La pierre tourne de 8° en se réduisant au CSS : refaire cette rotation dans le canvas coûte (quatre lignes à CPU x6, 3 essais, plus longue
// image / médiane : 250/200 avec la gerbe et la rotation, 167/150 sans la rotation, 150/133 sans la gerbe, l'effet générique 100/100), la pierre
// ne fait donc que se réduire et s'éteindre. 1 pour retrouver la rotation du CSS.
export const ROTATION_PIERRE = 0

export const gemme = {
  nom: 'gemme',
  morceaux: ['balayage', 'balayageV', 'etoiles'],

  allume(c) {
    const { ctx, duree } = c
    const alpha = ctx.globalAlpha
    // La pierre (gemme-scintille, linéaire, sans délai) : 82 % à 30 %, 88 % à 60 % du temps.
    const scintille = cles([{ a: 0, v: 1 }, { a: 0.3, v: 0.82 }, { a: 0.45, v: 1 }, { a: 0.6, v: 0.88 }, { a: 1, v: 1 }], borne(c.t / duree))
    ctx.globalAlpha = alpha * scintille
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    ctx.globalAlpha = alpha
    // Le balayage (gemme-balaie : 55 % de la durée, ease-in-out, avec le délai de sa case) : une bande de .7 case de large, de -120 % de sa
    // largeur jusqu'au bord opposé et 60 % de plus, son opacité de 1 à .6 ; le bloc (overflow: hidden) la coupe à son bord.
    const delai = (c.position / c.cols) * duree * 0.45
    const q = (c.t - delai) / (duree * 0.55)
    if (q > 0 && q < 1) {
      const e = EASE_IN_OUT(q)
      const bande = 0.7 * c.cote
      const marche = -1.2 * bande + (c.cote + 0.6 * bande + 1.2 * bande) * e
      ctx.save()
      ctx.beginPath()
      ctx.rect(c.x, c.y, c.cote, c.cote)
      ctx.clip()
      ctx.globalAlpha = alpha * (1 - 0.4 * e)
      if (c.vertical) ctx.translate(0, marche)
      else ctx.translate(marche, 0)
      peindre(ctx, c.planche, c.sprite(c.vertical ? 'balayageV' : 'balayage'), c.x, c.y)
      ctx.restore()
      ctx.globalAlpha = alpha
    }
    return c.t < Math.max(duree, delai + duree * 0.55)
  },

  efface(c) {
    const { ctx, duree } = c
    const p = c.t / duree
    if (p >= 1) return false
    const alpha = ctx.globalAlpha
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    // La pierre (gemme-eclate, ease-in entre les clés) : à 25 % elle a grossi de 6 % ; elle finit réduite à .35, tournée de 8°, éteinte.
    const opacite = cles([{ a: 0, v: 1 }, { a: 0.25, v: 1 }, { a: 1, v: 0 }], p, EASE_IN)
    if (opacite > 0) {
      const ech = cles([{ a: 0, v: 1 }, { a: 0.25, v: 1.06 }, { a: 1, v: 0.35 }], p, EASE_IN)
      const angle = cles([{ a: 0, v: 0 }, { a: 0.25, v: 0 }, { a: 1, v: 8 }], p, EASE_IN)
      ctx.save()
      ctx.globalAlpha = alpha * opacite
      transformerAutour(ctx, composer(echelle(ech), rotation(ROTATION_PIERRE * angle)), cx, cy)
      peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    // La gerbe (gemme-etincelles, ease-out entre les clés), par-dessus : de .5 à 1,5 fois sa taille, son opacité monte à 1 à 25 % puis
    // retombe. Le CSS décale ses étoiles d'une colonne à l'autre : le canvas retourne la gerbe une colonne sur deux.
    const lumiere = cles([{ a: 0, v: 0 }, { a: 0.25, v: 1 }, { a: 1, v: 0 }], p, EASE_OUT)
    if (lumiere > 0) {
      const ech = cles([{ a: 0, v: 0.5 }, { a: 0.25, v: 0.8 }, { a: 1, v: 1.5 }], p, EASE_OUT)
      ctx.save()
      ctx.globalAlpha = alpha * lumiere
      if (c.col % 2) {
        ctx.translate(cx, 0)
        ctx.scale(-1, 1)
        ctx.translate(-cx, 0)
      }
      // Le sprite de la gerbe a 40 % de marge de chaque côté ; elle ne déborde que de 10 % de la case sur les côtés : on ne copie que ce qu'elle occupe.
      const s = c.sprite(`etoiles:${c.couleur}`)
      const rogne = Math.max(0, Math.floor(s.marge - 0.1 * c.cote - 2 * c.densite))
      ctx.drawImage(c.planche, s.x + rogne, s.y, s.l - 2 * rogne, s.h, cx - (c.cote / 2 + s.marge - rogne) * ech, cy - (c.cote / 2 + s.marge) * ech, (s.l - 2 * rogne) * ech, s.h * ech)
      ctx.restore()
    }
    if (ETINCELLES_EN_PLUS > 0) etincelles(c, p, alpha)
    return true
  },
}

// Les étincelles de plus : des losanges blancs (des étoiles à quatre branches, sans leur creux) qui filent du centre de la pierre, et des éclats
// de sa couleur (des cerfs-volants) qui s'écartent moins vite et retombent. Chaque sorte d'un seul tracé ; les trajectoires viennent de
// hasard(ligne, col).
function etincelles(c, p, alpha) {
  const { ctx, ligne, col, cote } = c
  const fade = Math.max(0, 1 - 1.15 * p) * Math.min(1, p / 0.1)
  if (fade <= 0) return
  const e = EASE_OUT(p)
  const cx = c.x + cote / 2
  const cy = c.y + cote / 2
  const losange = (x, y, r) => {
    ctx.moveTo(x, y - r * 1.4)
    ctx.lineTo(x + r * 0.55, y)
    ctx.lineTo(x, y + r * 1.4)
    ctx.lineTo(x - r * 0.55, y)
    ctx.closePath()
  }
  for (const [couleur, debut, nombre, vitesse, taille] of [['#fff', 0, Math.ceil(ETINCELLES_EN_PLUS / 2), 1, 0.07], [c.couleur, 100, Math.floor(ETINCELLES_EN_PLUS / 2), 0.7, 0.09]]) {
    if (!nombre) continue
    ctx.beginPath()
    for (let i = 0; i < nombre; i++) {
      const h1 = hasard(ligne, col, 900 + debut + i)
      const h2 = hasard(ligne, col, 950 + debut + i)
      const angle = Math.PI * 2 * ((i + 0.5 * h1) / nombre)
      const portee = cote * (0.4 + 0.45 * h2) * vitesse
      const depart = cote * 0.2 // elles partent du bord de la table, non du centre où elles se superposeraient
      const x = cx + Math.cos(angle) * (depart + portee * e)
      const y = cy + Math.sin(angle) * (depart + portee * e) + cote * 0.35 * p * p * (debut ? 1 : 0.3)
      losange(x, y, cote * taille * (1 - 0.5 * p) * (0.7 + 0.5 * h2))
    }
    ctx.fillStyle = couleur
    ctx.globalAlpha = alpha * fade
    ctx.fill()
  }
  ctx.globalAlpha = alpha
}
