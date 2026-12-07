// L'effacement du Métal dans la grille dessinée (BS95, refait en BS101).
// - L'allumage (BS95, d'après le CSS : style.css, « Métal », et pose.css pour la colonne) : la plaque vibre (elle monte d'un pixel,
//   redescend d'un demi) pendant qu'un éclair de soudure, un point blanc-jaune brûlant suivi d'un halo chaud, la parcourt de gauche à droite
//   (de haut en bas pour une colonne), de case en case.
// - L'effacement (BS101) : le métal fond et coule. La CHAUFFE : la plaque passe de l'acier au rouge sombre, puis à l'orange et au jaune vif,
//   avec une lueur autour. La FONTE : elle se ramollit, ses arêtes et ses rivets disparaissent sous le métal liquide aux coins de plus en plus
//   ronds, elle s'affaisse et se tasse vers le bas en s'élargissant un peu. La COULÉE : le métal fondu coule de son bord bas en gouttes et
//   filets épais et brillants, qui s'étirent, descendent sous la grille et refroidissent (retour au rouge puis à l'acier sombre) en
//   s'éteignant. De case en case : le décalage de la ligne, et pour chaque case ses filets (nombre, place, épaisseur, vitesse) et un léger
//   écart de chauffe.
// La soudure de l'allumage est la vraie : photographiée avec le CSS du style (src/pose/sprites.js, « soudure », « soudureV »). Le rendu en
// éléments (case d'essai éteinte) garde l'effacement du CSS, partagé avec block-slid.

import { borne, peindre, cles, hasard, EASE_OUT, EASE_IN, EASE_IN_OUT } from './effets-commun.js'

// L'inset du dessin de la plaque dans son bloc (style.css : inset: 1.5px), en px CSS.
const INSET = 1.5
// Les temps de l'effacement, en part de sa durée : la chauffe, la fonte (la plaque s'affaisse), la flaque qui se vide dans les filets, la
// coulée (les filets partent, puis refroidissent et s'éteignent).
const CHAUFFE = [0, 0.32]
const FONTE = [0.2, 0.6]
const VIDAGE = [0.55, 0.85]
const COULEE = 0.3
const REFROIDIT = [0.62, 1]
const ETEINT = [0.86, 1]
// Les filets par case (de FILETS_MIN à FILETS_MAX), et jusqu'où descend leur goutte, en côtés de case.
export const FILETS_MIN = 2
export const FILETS_MAX = 4
const DESCENTE = [1.6, 2.6]
// Les teintes du métal selon sa chaleur (0 : acier froid ; 1 : jaune presque blanc).
const CHALEUR = [
  [0, [70, 74, 82]],
  [0.3, [122, 22, 10]],
  [0.55, [214, 66, 14]],
  [0.8, [255, 154, 26]],
  [1, [255, 240, 160]],
]

export const metal = {
  nom: 'metal',
  morceaux: ['soudure', 'soudureV'],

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
    const { duree } = c
    // Le décalage de case en case, le long de la ligne (de la colonne).
    const delai = (c.position / c.cols) * duree * 0.15
    const p = (c.t - delai) / duree
    if (p >= 1) return false
    plaque(c, borne(p))
    // Les filets, par-dessus toutes les plaques : ils coulent sur les cases du dessous et hors de la grille.
    if (p > COULEE) {
      const trace = () => filets(c, p)
      if (c.apres) c.apres.push(trace)
      else trace()
    }
    return true
  },
}

const phase = ([a, b], p) => borne((p - a) / (b - a))

// La teinte du métal à la chaleur k, en rgb().
export function teinte(k) {
  k = borne(k)
  let i = 1
  while (i < CHALEUR.length - 1 && CHALEUR[i][0] < k) i++
  const [a, ca] = CHALEUR[i - 1]
  const [b, cb] = CHALEUR[i]
  const e = (k - a) / (b - a)
  return `rgb(${ca.map((v, n) => Math.round(v + (cb[n] - v) * e)).join(',')})`
}

// Un rectangle aux coins arrondis, ajouté au chemin courant.
function arrondi(ctx, x, y, l, h, r) {
  r = Math.max(0, Math.min(r, l / 2, h / 2))
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + l, y, x + l, y + h, r)
  ctx.arcTo(x + l, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + l, y, r)
  ctx.closePath()
}

// La plaque qui chauffe, fond et se vide : le dessin du repos, tassé vers son bord bas, sous un métal liquide de plus en plus opaque et
// arrondi, qui finit en flaque et se vide dans les filets.
function plaque(c, p) {
  const { ctx, densite, ligne, col } = c
  const alpha = ctx.globalAlpha
  const ecart = 0.06 * (hasard(ligne, col, 7) - 0.5) // chaque case chauffe un peu avant ou après sa voisine
  const h = EASE_OUT(phase(CHAUFFE, p + ecart))
  const f = EASE_IN_OUT(phase(FONTE, p + ecart))
  const v = EASE_IN(phase(VIDAGE, p))
  const cote = c.cote - 2 * INSET * densite
  const bas = c.y + INSET * densite + cote
  const cx = c.x + c.cote / 2
  // La flaque : sa hauteur tombe à 30 % pendant la fonte, puis à rien pendant le vidage ; sa largeur gagne 10 %, puis se resserre.
  const haut = cote * (1 - 0.7 * f) * (1 - v)
  const large = cote * (1 + 0.1 * f - 0.25 * v)
  if (haut < 0.5) return
  // La lueur, autour : un halo de la teinte, plus large que la plaque.
  if (h > 0) {
    const m = 0.14 * cote * h
    ctx.globalAlpha = alpha * 0.28 * h * (1 - v)
    ctx.fillStyle = teinte(0.5 + 0.5 * h)
    ctx.beginPath()
    arrondi(ctx, cx - large / 2 - m, bas - haut - m, large + 2 * m, haut + 2 * m, 0.2 * cote + m)
    ctx.fill()
  }
  // Le dessin du repos, tassé vers le bas ; il disparaît sous le liquide à la fin de la fonte.
  if (f < 1) {
    ctx.globalAlpha = alpha
    ctx.save()
    ctx.translate(cx, bas)
    ctx.scale(large / cote, haut / cote)
    ctx.translate(-cx, -bas)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    ctx.restore()
  }
  // Le métal chauffé : une couche de sa teinte, de plus en plus opaque, aux coins de plus en plus ronds (les arêtes et les rivets s'effacent).
  const couvre = Math.min(1, 0.75 * h + 0.6 * f)
  if (couvre > 0) {
    ctx.globalAlpha = alpha * couvre
    ctx.fillStyle = teinte(0.15 + 0.85 * h - 0.1 * v)
    ctx.beginPath()
    arrondi(ctx, cx - large / 2, bas - haut, large, haut, (0.04 + 0.4 * f) * cote)
    ctx.fill()
    // Le reflet du liquide : une bande claire en haut de la flaque.
    if (f > 0 && v < 1) {
      ctx.globalAlpha = alpha * 0.6 * f * (1 - v)
      ctx.fillStyle = teinte(1)
      ctx.beginPath()
      arrondi(ctx, cx - large * 0.3, bas - haut * 0.88, large * 0.45, Math.max(1, haut * 0.14), haut * 0.07)
      ctx.fill()
    }
  }
  ctx.globalAlpha = alpha
}

// Les filets de métal fondu : chacun part du bord bas de la plaque, à son heure, s'étire en tombant de plus en plus vite (sa tête, une goutte
// plus grosse que le filet), se détache de la plaque quand elle s'est vidée, puis refroidit et s'éteint. Deux tracés par filet : le corps
// (sa teinte dépend de son âge) et le reflet de la goutte.
function filets(c, p) {
  const { ctx, densite, ligne, col } = c
  const alpha = ctx.globalAlpha
  const cote = c.cote - 2 * INSET * densite
  const bas = c.y + INSET * densite + cote
  const n = FILETS_MIN + Math.floor(hasard(ligne, col, 11) * (FILETS_MAX - FILETS_MIN + 1))
  const froid = phase(REFROIDIT, p)
  const eteint = 1 - phase(ETEINT, p)
  const chute = phase([0.7, 1], p) ** 2
  for (let i = 0; i < n; i++) {
    const h1 = hasard(ligne, col, 20 + i)
    const h2 = hasard(ligne, col, 40 + i)
    const h3 = hasard(ligne, col, 60 + i)
    const depart = COULEE + 0.18 * h2
    const g = borne((p - depart) / (1 - depart))
    if (g <= 0) continue
    // La place du filet : réparti sur la largeur, un peu décalé.
    const x = c.x + c.cote * ((i + 0.5) / n + (h1 - 0.5) * (0.6 / n))
    const epais = cote * (0.15 + 0.1 * h3)
    const tete = bas + cote * (DESCENTE[0] + (DESCENTE[1] - DESCENTE[0]) * h2) * g * g
    // La queue reste à la plaque tant qu'elle se vide, puis le filet tombe tout entier.
    const queue = Math.min(tete, bas - epais * 0.5 + cote * 1.4 * chute)
    const rayon = epais * (0.75 + 0.4 * g)
    ctx.globalAlpha = alpha * eteint
    ctx.fillStyle = teinte(1 - 0.25 * g - 0.75 * froid)
    ctx.beginPath()
    // Le filet s'amincit vers le haut, la goutte est en bas.
    ctx.moveTo(x - epais * 0.35, queue)
    ctx.lineTo(x + epais * 0.35, queue)
    ctx.lineTo(x + epais * 0.5, tete)
    ctx.lineTo(x - epais * 0.5, tete)
    ctx.closePath()
    ctx.moveTo(x + rayon, tete)
    ctx.arc(x, tete, rayon, 0, 2 * Math.PI)
    ctx.fill()
    // Le reflet brillant, tant que le métal est chaud.
    if (froid < 1) {
      ctx.globalAlpha = alpha * eteint * 0.7 * (1 - froid)
      ctx.fillStyle = teinte(1)
      ctx.beginPath()
      ctx.arc(x - rayon * 0.3, tete - rayon * 0.3, rayon * 0.32, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  ctx.globalAlpha = alpha
}
