// L'effacement du Bois brut dans la grille dessinée (BS96), refait d'après son animation CSS (style.css, « Bois » ; pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : la planche tressaille (elle s'étire de 5 % puis se tasse de 3 %) pendant qu'une fente suit son fil, de bloc en bloc, de
//   gauche à droite (de haut en bas pour une colonne).
// - L'effacement : la planche s'ouvre le long de la fente et s'aplatit en s'estompant, pendant que deux volées de copeaux et d'éclats
//   dans sa couleur s'envolent en tournant, retombent et s'estompent.
// La fente et les copeaux sont les vrais : photographiés avec le CSS du style (src/pose/sprites.js, « fissure », « fissureV »,
// « copeauxA », « copeauxB »). En plus du CSS : quelques échardes qui giclent de la fente (ECHARDES_EN_PLUS).

import { borne, peindre, bezier, cles, hasard, translation, rotation, composer, transformerAutour, EASE_IN, EASE_OUT } from './effets-commun.js'

// bois-copeaux-a et -b : cubic-bezier(.2, .6, .5, 1) entre chaque paire de clés.
const COPEAUX = bezier(0.2, 0.6, 0.5, 1)
// Les échardes de plus qu'au CSS : de fins traits de la couleur du bloc, lancés de la fente. Mis à 0 pour retrouver le CSS.
export const ECHARDES_EN_PLUS = 7
// Les copeaux tournent de 10 à 28° au CSS : refaire cette rotation dans le canvas coûte (quatre lignes à CPU x6 : médiane 250 ms avec, 133 sans, l'effet
// générique 117), la volée ne fait donc que se déplacer. 1 pour retrouver la rotation du CSS.
export const ROTATION_COPEAUX = 0

export const bois = {
  nom: 'bois',
  morceaux: ['fissure', 'fissureV', 'copeauxA', 'copeauxB'],

  allume(c) {
    const { ctx, duree, densite } = c
    const p = borne(c.t / duree)
    // La planche (bois-allume, ease-out entre les clés) : étirée de 5 % en hauteur à 40 %, tassée de 3 % à 60 %. La fente est dans son dessin.
    const sy = cles([{ a: 0, v: 1 }, { a: 0.4, v: 1.05 }, { a: 0.6, v: 0.97 }, { a: 1, v: 1 }], p, EASE_OUT)
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, sy)
    ctx.translate(-cx, -cy)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    // La fente (bois-fente : 55 % de la durée, ease-out, avec le délai de sa case ; elle part de la gauche, ou du haut, et passe de .4 à 1 d'opacité).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / (duree * 0.55)
    if (q > 0) {
      const e = q >= 1 ? 1 : EASE_OUT(q)
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * (0.4 + 0.6 * e)
      if (c.vertical) {
        const haut = c.y + densite
        ctx.translate(0, haut)
        ctx.scale(1, e)
        ctx.translate(0, -haut)
      } else {
        const bord = c.x + densite
        ctx.translate(bord, 0)
        ctx.scale(e, 1)
        ctx.translate(-bord, 0)
      }
      peindre(ctx, c.planche, c.sprite(c.vertical ? 'fissureV' : 'fissure'), c.x, c.y)
      ctx.globalAlpha = alpha
    }
    ctx.restore()
    return c.t < Math.max(duree, delai + duree * 0.55)
  },

  efface(c) {
    const { ctx, duree } = c
    const p = c.t / duree
    if (p >= 1) return false
    const alpha = ctx.globalAlpha
    const cx = c.x + c.cote / 2
    const cy = c.y + c.cote / 2
    // Les copeaux (bois-copeaux-a, -b) : ::before sous la planche, ::after par-dessus ; leur boîte déborde de 10 % en haut et en bas
    // (1,2 fois la case de haut), les décalages se comptent en parts de cette boîte.
    const copeaux = (nom, dx, dy, deg) => {
      const opacite = cles([{ a: 0, v: 0 }, { a: 0.15, v: 1 }, { a: 1, v: 0 }], p, COPEAUX)
      if (opacite <= 0) return
      const m = composer(
        translation(cles([{ a: 0, v: 0 }, { a: 0.45, v: dx[0] }, { a: 1, v: dx[1] }], p, COPEAUX) * c.cote,
          cles([{ a: 0, v: 0 }, { a: 0.45, v: dy[0] }, { a: 1, v: dy[1] }], p, COPEAUX) * c.cote * 1.2),
        rotation(ROTATION_COPEAUX * cles([{ a: 0, v: 0 }, { a: 0.45, v: deg[0] }, { a: 1, v: deg[1] }], p, COPEAUX)),
      )
      ctx.save()
      ctx.globalAlpha = alpha * opacite
      transformerAutour(ctx, m, cx, cy)
      peindre(ctx, c.planche, c.sprite(`${nom}:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    copeaux('copeauxB', [0.06, 0.09], [-0.75, 0.25], [12, 28])
    // La planche (bois-eclate, ease-in entre les clés) : à 20 % elle s'est élargie de 4 % et aplatie à 90 % ; puis elle s'ouvre (1,1 fois
    // de large, 15 % de haut) en s'estompant.
    const sx = cles([{ a: 0, v: 1 }, { a: 0.2, v: 1.04 }, { a: 1, v: 1.1 }], p, EASE_IN)
    const sy = cles([{ a: 0, v: 1 }, { a: 0.2, v: 0.9 }, { a: 1, v: 0.15 }], p, EASE_IN)
    const opacitePlanche = cles([{ a: 0, v: 1 }, { a: 0.2, v: 1 }, { a: 1, v: 0 }], p, EASE_IN)
    if (opacitePlanche > 0) {
      ctx.save()
      ctx.globalAlpha = alpha * opacitePlanche
      ctx.translate(cx, cy)
      ctx.scale(sx, sy)
      ctx.translate(-cx, -cy)
      peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    copeaux('copeauxA', [-0.06, -0.1], [-0.55, 0.4], [-10, -24])
    if (ECHARDES_EN_PLUS > 0) echardes(c, p, alpha)
    return true
  },
}

// Les échardes de plus : de fins traits qui partent de la fente (à mi-hauteur), filent en tournoyant vers le haut et les côtés,
// retombent et s'éteignent. Tous ceux d'une case d'un seul tracé ; les trajectoires viennent de hasard(ligne, col).
function echardes(c, p, alpha) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.2 * p)
  if (fade <= 0) return
  const e = COPEAUX(Math.min(1, p * 1.2))
  ctx.beginPath()
  for (let i = 0; i < ECHARDES_EN_PLUS; i++) {
    const h1 = hasard(ligne, col, 150 + i)
    const h2 = hasard(ligne, col, 170 + i)
    const angle = -Math.PI * (0.05 + 0.9 * h1)
    const vitesse = cote * (0.5 + 0.7 * h2)
    const x = c.x + cote * (0.1 + 0.8 * h2) + Math.cos(angle) * vitesse * e * 0.6
    const y = c.y + cote / 2 + Math.sin(angle) * vitesse * e + cote * 0.7 * p * p
    const long = cote * (0.12 + 0.12 * h1)
    const a = angle + p * (h2 - 0.5) * 8
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long)
  }
  ctx.lineWidth = Math.max(1, Math.round(densite))
  ctx.lineCap = 'round'
  ctx.strokeStyle = c.couleur
  ctx.globalAlpha = alpha * fade
  ctx.stroke()
  ctx.globalAlpha = alpha
}
