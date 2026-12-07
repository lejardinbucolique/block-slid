// L'effacement du Papier dans la grille dessinée (BS96, refait en BS102).
// - L'allumage (BS96, d'après le CSS : style.css, « Papier » ; pose.css pour la colonne) : chaque feuille se rabat en accordéon sur ses plis,
//   de gauche à droite (de haut en bas pour une colonne), de bloc en bloc, et finit un peu plus petite, légèrement penchée. Le CSS la rabat
//   en perspective (rotateY, rotateX en colonne) : le canvas 2D n'a pas de perspective, la feuille s'y rétrécit du cosinus de l'angle, sans
//   le trapèze (un peu moins de 10 % d'écart sur les bords, pendant 100 ms).
// - L'effacement (BS102) : la feuille se froisse complètement, puis la boule tombe. Le FROISSAGE : le contour de la feuille (douze points
//   pris sur son pourtour) se replie vers le centre, les coins avant les milieux de côtés, et se déforme ; la feuille se découpe de ce
//   contour et se couvre de facettes claires et sombres, des plis qui se creusent peu à peu ; elle rétrécit et tourne jusqu'à une boule
//   irrégulière. La CHUTE : la boule saute un peu, puis tombe de plus en plus vite en tournant, sous la grille, et s'estompe. De case en
//   case : le décalage de la ligne, et pour chaque case ses coins repliés, ses facettes, son sens de rotation et sa dérive.
// Le rendu en éléments (case d'essai éteinte) garde l'effacement du CSS, partagé avec block-slid.

import { borne, peindre, hasard, IDENTITE, echelle, rotation, biais, composer, melanger, transformerAutour, EASE_IN_OUT } from './effets-commun.js'

// La feuille à plat, après l'allumage (le dernier cadre de papier-plie).
const PLIEE = composer(echelle(0.82, 0.9), rotation(-3))
// La texture de la boule : le bloc réduit à ce qui couvre la boule.
const TEXTURE = echelle(0.75)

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

// Les points du contour : douze, pris sur le pourtour de la feuille (les quatre coins et deux points par côté).
export const POINTS = 12
// Les temps de l'effacement, en part de sa durée : le froissage, puis la boule qui saute et tombe, et la fin qui s'estompe.
export const FROISSAGE = [0, 0.48]
const CHUTE = [0.48, 1]
const ESTOMPE = [0.8, 1]
// La boule, en part du côté de la feuille : son rayon moyen ; jusqu'où elle tombe (en côtés de case) ; la hauteur de son saut, en côtés de case.
const BOULE = 0.3
const DESCENTE = [2.6, 3.1]
const SAUT = 0.15
// Les facettes : trois couronnes de douze triangles, chacun d'une des quatre teintes (sombre fort, sombre doux, clair doux, clair fort)
// avec son opacité à plein froissage.
const FACETTES = 3 * POINTS
const TEINTES = [['rgba(48, 32, 16, ', 0.28], ['rgba(48, 32, 16, ', 0.13], ['rgba(255, 255, 255, ', 0.16], ['rgba(255, 255, 255, ', 0.3]]

const phase = ([a, b], p) => borne((p - a) / (b - a))

// Les tirages d'une case (sa ligne, sa colonne) : toujours les mêmes d'une image à l'autre, gardés pour ne pas les recalculer à chaque image.
const tirages = new Map()
function tirageDe(ligne, col) {
  const cle = ligne * 64 + col
  let t = tirages.get(cle)
  if (!t) {
    const par = (debut, n) => Array.from({ length: n }, (_, i) => hasard(ligne, col, debut + i))
    t = { h1: par(300, POINTS), h2: par(320, POINTS), h3: par(340, POINTS), creux: par(360, POINTS), niveaux: par(400, FACETTES).map((h) => Math.floor(h * TEINTES.length)), chute: hasard(ligne, col, 380), sens: hasard(ligne, col, 381) < 0.5 ? -1 : 1 }
    tirages.set(cle, t)
  }
  return t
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
    const { duree } = c
    // Le décalage de case en case, le long de la ligne (de la colonne), pris sur la durée : la dernière boule finit avec l'étape.
    const delai = (c.position / c.cols) * duree * 0.18
    const p = (c.t - delai) / (duree * 0.82)
    if (p >= 1) return false
    if (p <= 0) {
      feuille(c, 0) // en attendant son tour, la feuille reste entière
      return true
    }
    // Quand la boule saute puis tombe, elle passe par-dessus les cases voisines : son tracé attend qu'elles soient toutes dessinées.
    if (p > FROISSAGE[1] && c.apres) c.apres.push(() => feuille(c, p))
    else feuille(c, p)
    return true
  },
}

// Le contour de la feuille froissée à l'avancement `ph` (0 : le carré ; 1 : la boule) : douze points du bord, puis douze points du fond
// des plis, en coordonnées du centre de la case (pixels du canvas) ; `demi` : la demi-feuille.
export function contour(c, ph, demi) {
  const { h1, h2, h3, creux: hc } = tirageDe(c.ligne, c.col)
  const haut = []
  const creux = []
  const bruit = Math.sin(Math.PI * ph) * 0.3 * demi
  for (let i = 0; i < POINTS; i++) {
    // le point de la feuille : un coin tous les trois points, deux points par côté entre eux
    const f = ((i % 3) / 3) * 2
    const [px, py] = [[-1 + f, -1], [1, -1 + f], [1 - f, 1], [-1, 1 - f]][Math.floor(i / 3)]
    // (la feuille à plat de l'allumage : elle repart de là, rapetissée et penchée)
    const sx = (PLIEE[0] * px + PLIEE[2] * py) * demi
    const sy = (PLIEE[1] * px + PLIEE[3] * py) * demi
    // le point de la boule : même direction, à peine tournée, un rayon irrégulier
    const angle = Math.atan2(sy, sx) + (h1[i] - 0.5) * 0.35
    const rayon = BOULE * 2 * demi * (0.78 + 0.44 * h2[i])
    // les coins se replient avant les milieux de côtés
    const e = ph ** (i % 3 === 0 ? 0.75 : 1.25)
    haut.push([sx + (rayon * Math.cos(angle) - sx) * e + (h2[i] - 0.5) * bruit, sy + (rayon * Math.sin(angle) - sy) * e + (h3[i] - 0.5) * bruit])
  }
  for (let i = 0; i < POINTS; i++) {
    const a = haut[i]
    const b = haut[(i + 1) % POINTS]
    const k = 0.35 + 0.35 * hc[i]
    creux.push([((a[0] + b[0]) / 2) * k, ((a[1] + b[1]) / 2) * k])
  }
  return { haut, creux }
}

// La place de la boule à l'avancement p : { dx, dy, angle } depuis le centre de la case, en pixels du canvas et en degrés. La chute est un
// tir balistique : la boule monte de SAUT côtés puis retombe, de plus en plus vite, jusqu'à sa place la plus basse.
export function trajet(c, p) {
  const { chute: h, sens } = tirageDe(c.ligne, c.col)
  const ph = EASE_IN_OUT(phase(FROISSAGE, p))
  const tau = phase(CHUTE, p)
  const fond = (DESCENTE[0] + (DESCENTE[1] - DESCENTE[0]) * h) * c.cote
  const saut = SAUT * c.cote
  // y(τ) = -a τ + (fond + a) τ² : son creux, -a² / (4 (fond + a)), vaut -saut.
  const a = 2 * saut + 2 * Math.sqrt(saut * saut + saut * fond)
  return { dx: (h - 0.5) * 0.5 * c.cote * tau, dy: -a * tau + (fond + a) * tau * tau, angle: sens * (25 * ph + 200 * tau * tau) }
}

// Une case de papier à l'avancement p de l'effacement (0 : la feuille entière) : le papier qui se froisse, la boule, sa chute.
function feuille(c, p) {
  const { ctx, densite } = c
  const { niveaux } = tirageDe(c.ligne, c.col)
  const alpha = ctx.globalAlpha
  const demi = (c.cote - 3 * densite) / 2 // la feuille : 1,5 px de chaque côté du bloc
  const ph = EASE_IN_OUT(phase(FROISSAGE, p))
  const { dx, dy, angle } = trajet(c, p)
  const tasse = 1 - 0.1 * Math.sin(Math.PI * phase([0.4, 0.56], p)) // la boule se tasse un instant avant de sauter
  const { haut, creux } = contour(c, ph, demi)
  const fp = phase([0, 0.6], ph) ** 1.2 // les plis se creusent peu à peu
  ctx.save()
  ctx.globalAlpha = alpha * (1 - phase(ESTOMPE, p))
  ctx.translate(c.x + c.cote / 2 + dx, c.y + c.cote / 2 + dy)
  ctx.rotate((angle * Math.PI) / 180)
  ctx.scale(1, tasse)
  // Le papier se découpe du contour ; sa texture se resserre avec la feuille, de la feuille à plat de l'allumage à la boule.
  ctx.beginPath()
  ctx.moveTo(haut[0][0], haut[0][1])
  for (let i = 1; i < POINTS; i++) ctx.lineTo(haut[i][0], haut[i][1])
  ctx.closePath()
  ctx.save()
  ctx.clip()
  const m = melanger(PLIEE, TEXTURE, ph ** 0.8)
  ctx.transform(m[0], m[1], m[2], m[3], m[4], m[5])
  peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), -c.cote / 2, -c.cote / 2)
  ctx.restore()
  if (fp > 0.01) {
    // Les facettes : trois couronnes de triangles (le bord, entre le bord et le fond, le fond), chacun d'une des quatre teintes ; un seul
    // remplissage par teinte.
    for (let n = 0; n < TEINTES.length; n++) {
      ctx.beginPath()
      for (let t = 0; t < FACETTES; t++) {
        if (niveaux[t] !== n) continue
        const i = t % POINTS
        const j = (i + 1) % POINTS
        const couronne = Math.floor(t / POINTS)
        const [p0, p1, p2] = couronne === 0 ? [haut[i], haut[j], creux[i]]
          : couronne === 1 ? [haut[j], creux[i], creux[j]]
          : [creux[i], creux[j], [0, 0]]
        ctx.moveTo(p0[0], p0[1])
        ctx.lineTo(p1[0], p1[1])
        ctx.lineTo(p2[0], p2[1])
        ctx.closePath()
      }
      ctx.fillStyle = `${TEINTES[n][0]}${(TEINTES[n][1] * fp).toFixed(3)})`
      ctx.fill()
    }
    // Les plis : les arêtes du fond, en traits fins sombres, puis le contour.
    ctx.lineWidth = Math.max(1, densite * 0.7)
    ctx.strokeStyle = `rgba(48, 32, 16, ${(0.2 * fp).toFixed(3)})`
    ctx.beginPath()
    for (let i = 0; i < POINTS; i++) {
      ctx.moveTo(haut[i][0], haut[i][1])
      ctx.lineTo(creux[i][0], creux[i][1])
      ctx.lineTo(creux[(i + 1) % POINTS][0], creux[(i + 1) % POINTS][1])
    }
    ctx.stroke()
    ctx.strokeStyle = `rgba(48, 32, 16, ${(0.3 * phase([0.15, 1], ph)).toFixed(3)})`
    ctx.beginPath()
    ctx.moveTo(haut[0][0], haut[0][1])
    for (let i = 1; i < POINTS; i++) ctx.lineTo(haut[i][0], haut[i][1])
    ctx.closePath()
    ctx.stroke()
  }
  ctx.restore()
  ctx.globalAlpha = alpha
}
