// L'effacement du Métal dans la grille dessinée (BS95), refait d'après son animation CSS (style.css, « Métal », et pose.css pour la
// colonne) : mêmes durées, mêmes délais, mêmes courbes.
// - L'allumage : la plaque vibre (elle monte d'un pixel, redescend d'un demi) pendant qu'un éclair de soudure, un point blanc-jaune
//   brûlant suivi d'un halo chaud, la parcourt de gauche à droite (de haut en bas pour une colonne), de case en case.
// - L'effacement : la plaque, détachée, tombe en glissant de côté (pivot : son coin haut gauche) en s'estompant, pendant que des
//   étincelles jaillissent, grossissent et s'éteignent.
// La soudure et les étincelles sont les vraies : photographiées avec le CSS du style (src/pose/sprites.js, « soudure », « soudureV »,
// « etincelles »). En plus du CSS : des étincelles qui filent en laissant une traînée (traits, voir ETINCELLES_EN_PLUS).

import { borne, peindre, bezier, cles, hasard, EASE_OUT } from './effets-commun.js'

// metal-chute : cubic-bezier(.5, 0, .9, .6), la plaque ne bouge pas avant 15 % ; metal-etincelles : cubic-bezier(.2, .7, .4, 1).
// BS98 : sur des effacements de 1,2 s, la plaque restait presque en place plus de la moitié du temps ; le canvas la lâche à 8 % et la fait
// tomber plus tôt (le rendu en éléments garde le CSS).
const TENUE = 0.08
const CHUTE = bezier(0.4, 0, 0.8, 0.7)
const JAILLIT = bezier(0.2, 0.7, 0.4, 1)
// L'inset du dessin de la plaque dans son bloc (style.css : inset: 1.5px), en px CSS.
const INSET = 1.5

// Les étincelles de plus qu'au CSS, lancées de la fente de la plaque : pas de fichier, pas de sprite, des traits de deux ou trois
// pixels. Mis à 0 pour retrouver exactement le CSS.
export const ETINCELLES_EN_PLUS = 6
const COULEURS_ETINCELLES = ['#fff6c0', '#ffd34d', '#ff9a1a']

export const metal = {
  nom: 'metal',
  morceaux: ['soudure', 'soudureV', 'etincelles'],

  allume(c) {
    const { ctx, duree, densite } = c
    const s = c.sprite(`bloc:${c.couleur}`)
    const p = c.t / duree
    // La plaque vibre (metal-allume : ease-out entre les clés).
    const dy = Math.round(cles([{ a: 0, v: 0 }, { a: 0.3, v: -1 }, { a: 0.5, v: 0.5 }, { a: 1, v: 0 }], borne(p), EASE_OUT) * densite)
    peindre(ctx, c.planche, s, c.x, c.y + dy)
    // L'éclair de soudure (metal-soudure), avec son délai de case en case, dans l'élan de la plaque (c'est son ::after).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / duree
    if (q > 0 && q < 1) {
      const opacite = cles([{ a: 0, v: 0 }, { a: 0.2, v: 1 }, { a: 0.7, v: 0.9 }, { a: 1, v: 0 }], q, EASE_OUT)
      const marche = cles([{ a: 0, v: -0.45 }, { a: 0.7, v: 0.45 }, { a: 1, v: 0.45 }], q, EASE_OUT)
      const echelle = cles([{ a: 0, v: 0.5 }, { a: 0.7, v: 1 }, { a: 1, v: 1 }], q, EASE_OUT)
      // Le dessin fait 120 % de la plaque dans le sens du parcours (inset : -10 %), qui est aussi son sens de translation.
      const plaque = c.cote - 2 * INSET * densite
      const cx = c.x + c.cote / 2
      const cy = c.y + dy + c.cote / 2
      const alpha = ctx.globalAlpha
      ctx.globalAlpha = alpha * opacite
      ctx.save()
      if (c.vertical) {
        ctx.translate(cx, cy + marche * plaque * 1.2)
        ctx.scale(1, echelle)
      } else {
        ctx.translate(cx + marche * plaque * 1.2, cy)
        ctx.scale(echelle, 1)
      }
      ctx.translate(-cx, -cy)
      peindre(ctx, c.planche, c.sprite(c.vertical ? 'soudureV' : 'soudure'), c.x, c.y + dy)
      ctx.restore()
      ctx.globalAlpha = alpha
    }
    return c.t < Math.max(duree, delai + duree)
  },

  efface(c) {
    const { ctx, duree, densite } = c
    const p = c.t / duree
    const delai = (c.position / c.cols) * duree * 0.15
    const q = (c.t - delai) / duree
    const alpha = ctx.globalAlpha
    // La plaque : immobile jusqu'à 8 % du temps (TENUE), puis elle glisse de 18 % de sa largeur et chute de 120 % de sa hauteur en pivotant
    // de 9° autour de son coin haut gauche, en s'estompant.
    const u = p <= TENUE ? 0 : CHUTE((p - TENUE) / (1 - TENUE))
    if (p < 1 && u < 1) {
      const plaque = c.cote - 2 * INSET * densite
      const ox = c.x + INSET * densite
      const oy = c.y + INSET * densite
      ctx.save()
      ctx.globalAlpha = alpha * (1 - u)
      ctx.translate(ox + 0.18 * plaque * u, oy + 1.2 * plaque * u)
      ctx.rotate((9 * u * Math.PI) / 180)
      ctx.translate(-ox, -oy)
      peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
      ctx.restore()
      ctx.globalAlpha = alpha
    }
    // Les étincelles, par-dessus toutes les plaques (z-index 2 au CSS) : elles se tracent quand les plaques de la ligne sont faites.
    if (q > 0 && q < 1) {
      const trace = () => etincelles(c, q)
      if (c.apres) c.apres.push(trace)
      else trace()
    }
    return c.t < duree + delai
  },
}

// metal-etincelles : le nuage grossit de .35 à 1,3 fois en descendant de 10 % de sa hauteur ; son opacité monte à 1 à 15 % du temps puis
// retombe à 0.
function etincelles(c, q) {
  const { ctx } = c
  const e = JAILLIT(q)
  const opacite = cles([{ a: 0, v: 0 }, { a: 0.15, v: 1 }, { a: 1, v: 0 }], q, JAILLIT)
  const alpha = ctx.globalAlpha
  const cx = c.x + c.cote / 2
  const cy = c.y + c.cote / 2
  if (opacite > 0) {
    const s = c.sprite('etincelles')
    const echelle = 0.35 + (1.3 - 0.35) * e
    ctx.save()
    ctx.globalAlpha = alpha * opacite
    ctx.translate(cx, cy)
    ctx.scale(echelle, echelle)
    ctx.translate(0, 0.1 * 2.2 * c.cote * e)
    ctx.translate(-cx, -cy)
    ctx.drawImage(c.planche, s.x, s.y, s.l, s.h, c.x + s.dx, c.y + s.dy, s.l, s.h)
    ctx.restore()
  }
  if (ETINCELLES_EN_PLUS > 0) traits(c, q, cx, cy)
  ctx.globalAlpha = alpha
}

// Les traits d'étincelles : chacun part de la fente de la plaque (à mi-hauteur), file dans sa direction en retombant, s'éteint avant la
// fin. Une couleur, un tracé : le nombre d'appels ne dépend pas du nombre d'étincelles. Les trajectoires viennent de hasard(ligne, col).
function traits(c, q, cx, cy) {
  const { ctx, ligne, col, cote, densite } = c
  const fade = Math.max(0, 1 - 1.15 * q)
  if (fade <= 0) return
  const e = JAILLIT(q)
  const alpha = ctx.globalAlpha
  const epais = Math.max(1, Math.round(densite))
  ctx.lineWidth = epais
  ctx.lineCap = 'round'
  for (let k = 0; k < COULEURS_ETINCELLES.length; k++) {
    ctx.beginPath()
    for (let i = k; i < ETINCELLES_EN_PLUS; i += COULEURS_ETINCELLES.length) {
      const h1 = hasard(ligne, col, 30 + i)
      const h2 = hasard(ligne, col, 50 + i)
      const angle = -Math.PI * (0.1 + 0.8 * h1) // vers le haut et les côtés
      const vitesse = cote * (0.6 + 0.9 * h2)
      const x = cx + Math.cos(angle) * vitesse * e
      const y = cy + Math.sin(angle) * vitesse * e + cote * 0.9 * q * q
      // La traîne : là où l'étincelle était un instant plus tôt.
      const e0 = JAILLIT(Math.max(0, q - 0.08))
      const q0 = Math.max(0, q - 0.08)
      const x0 = cx + Math.cos(angle) * vitesse * e0
      const y0 = cy + Math.sin(angle) * vitesse * e0 + cote * 0.9 * q0 * q0
      ctx.moveTo(x0, y0)
      ctx.lineTo(x, y)
    }
    ctx.strokeStyle = COULEURS_ETINCELLES[k]
    ctx.globalAlpha = alpha * fade
    ctx.stroke()
  }
  ctx.globalAlpha = alpha
}
