// L'effacement de la Laine dans la grille dessinée (BS96, refait en BS99).
// - L'allumage (BS96, d'après le CSS : style.css, « Laine » ; pose.css pour la colonne) : le fil, épais et retordu, de la couleur du bloc,
//   se faufile de gauche à droite (de haut en bas pour une colonne), de bloc en bloc.
// - L'effacement (BS99) : le tricot se détricote vraiment. La case est faite de RANGS couches de mailles, enlevées l'une après l'autre du
//   haut vers le bas (de la gauche vers la droite pour une colonne), si bien que la case s'amincit ; chaque couche se défait maille par
//   maille le long de la ligne, d'une case à la suivante (le défaire parcourt toute la ligne en BALAYAGE de la durée). Ce qui reste de la
//   case est le dessin du repos, tel quel, rogné. Chaque maille défaite devient du fil, qui file en arrière du défaire en ondulant, de plus
//   en plus bouclé, monte et s'en va hors de la grille en s'éteignant. Les points du fil ne dépendent que de la place sur la ligne et du
//   temps : le fil passe d'une case à la suivante sans coupure.
// Le fil de l'allumage est le vrai : photographié avec le CSS du style (src/pose/sprites.js, « fil », « filV »).

import { peindre, bezier } from './effets-commun.js'

// laine-fil : cubic-bezier(.3, .6, .4, 1), sur 60 % de la durée, avec le délai de sa case (40 % de la durée sur la ligne).
const FIL = bezier(0.3, 0.6, 0.4, 1)
// Les couches de la case : de 10 à 14 voulues ; 10, soit deux couches par rang de mailles du dessin (cinq rangs par case, BS37).
export const RANGS = 10
// Les mailles par rang et par case : les cinq colonnes du dessin.
export const MAILLES = 5
// Le défaire d'une couche parcourt la ligne en cette part de la durée ; la couche suivante part ETALEMENT / RANGS plus tard (la dernière,
// ETALEMENT après la première) ; un bout de fil file pendant la part VIE de la durée avant de s'éteindre. Au plus : .3 + .4 + .26 < 1.
export const BALAYAGE = 0.3
export const ETALEMENT = 0.4
export const VIE = 0.26
// Le fil : points par maille, longueur d'onde de ses bouclettes (en mailles), rayon des bouclettes (en part de l'épaisseur d'une couche),
// et où il va (en côtés de case) : en arrière du défaire, vers le haut.
const POINTS = 6
const ONDE = 1.3
const BOUCLE = 0.7
const RECUL = 2.2
const LEVER = 1.4
// Le fil s'estompe en trois temps (opacité de chaque tiers de sa vie).
const OPACITES = [1, 0.7, 0.35]

export const laine = {
  nom: 'laine',
  morceaux: ['fil', 'filV'],

  allume(c) {
    const { ctx, duree, densite } = c
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    const delai = (c.position / c.cols) * duree * 0.4
    const p = (c.t - delai) / (duree * 0.6)
    if (p > 0) {
      const e = p >= 1 ? 1 : FIL(p)
      // Le fil dépasse de 2 px la bande (left et right : -2px ; en colonne top et bottom), son origine est son bord de départ.
      const bord = c.x + densite - 2 * densite
      const haut = c.y + densite - 2 * densite
      ctx.save()
      if (c.vertical) {
        ctx.translate(0, haut)
        ctx.scale(1, e)
        ctx.translate(0, -haut)
      } else {
        ctx.translate(bord, 0)
        ctx.scale(e, 1)
        ctx.translate(-bord, 0)
      }
      peindre(ctx, c.planche, c.sprite(c.vertical ? `filV:${c.couleur}` : `fil:${c.couleur}`), c.x, c.y)
      ctx.restore()
    }
    return c.t < Math.max(duree, delai + duree * 0.6)
  },

  // Ce qu'une case montre à l'instant c.t : pour chaque couche, les mailles pas encore défaites (le dessin du repos rogné), puis le fil des
  // mailles défaites, par-dessus toutes les cases (c.apres) : il passe sur les cases voisines.
  efface(c) {
    const { duree, cols, position, vertical } = c
    const encore = c.t < duree
    const s = c.sprite(`bloc:${c.couleur}`)
    if (!s) return encore
    const t = c.t / duree
    const total = cols * MAILLES
    const debut = position * MAILLES
    // Les bornes des mailles (le long de la ligne) et des couches (en travers) dans le sprite : celles du bloc, la première et la dernière
    // allant jusqu'au bord du sprite (les ombres du bloc).
    const bloc = c.cote - 2 * c.densite
    const longU = vertical ? s.h : s.l
    const longV = vertical ? s.l : s.h
    const bornes = (n, long) => Array.from({ length: n + 1 }, (_, i) => (i === 0 ? 0 : i === n ? long : s.marge + c.densite + Math.round((i * bloc) / n)))
    const bu = bornes(MAILLES, longU)
    const bv = bornes(RANGS, longV)
    const fronts = new Array(RANGS)
    for (let r = 0; r < RANGS; r++) {
      // Les mailles défaites de la couche r, comptées depuis le début de la ligne : sans borne, le fil finit de s'éteindre après le défaire.
      const f = Math.floor(((t - (ETALEMENT * r) / RANGS) / BALAYAGE) * total)
      fronts[r] = f
      const k = Math.min(MAILLES, Math.max(0, f - debut))
      if (k >= MAILLES) continue
      const hv = bv[r + 1] - bv[r]
      const su = longU - bu[k]
      if (vertical) c.ctx.drawImage(c.planche, s.x + bv[r], s.y + bu[k], hv, su, c.x - s.marge + bv[r], c.y - s.marge + bu[k], hv, su)
      else c.ctx.drawImage(c.planche, s.x + bu[k], s.y + bv[r], su, hv, c.x - s.marge + bu[k], c.y - s.marge + bv[r], su, hv)
    }
    const trace = () => fil(c, fronts, t, bloc)
    if (c.apres) c.apres.push(trace)
    else trace()
    return encore
  },
}

// Les points du fil d'une case : RANGS rangées de MAILLES * POINTS + 1 points au plus, calculées dans ces tableaux (une case à la fois).
const RANGEE = MAILLES * POINTS + 1
const X = new Float32Array(RANGS * RANGEE)
const Y = new Float32Array(X.length)
const TIERS = new Int8Array(X.length) // 0 à 2 : le tiers de sa vie ; -1 : éteint

// Le fil des mailles défaites de la case : à l'abscisse q (en mailles depuis le début de la ligne), il a l'âge a = (défaire - q) / vie, il
// recule et monte de plus en plus (ease-out), ondule et boucle.
function fil(c, fronts, t, bloc) {
  const { ctx, cols, position, vertical, densite } = c
  const total = cols * MAILLES
  const debut = position * MAILLES
  const maille = c.cote / MAILLES
  const epaisseur = bloc / RANGS
  const k = BALAYAGE / (total * VIE) // l'âge d'une maille de recul
  const departU = vertical ? c.y : c.x
  const departV = vertical ? c.x : c.y
  const nombre = new Array(RANGS).fill(0)
  let vivants = 0
  for (let r = 0; r < RANGS; r++) {
    const f = fronts[r]
    const defaites = Math.min(MAILLES, Math.max(0, f - debut))
    if (defaites === 0) continue
    const v0 = departV + densite + (r + 0.5) * epaisseur
    const n = defaites * POINTS
    nombre[r] = n + 1
    for (let j = 0; j <= n; j++) {
      const q = debut + j / POINTS
      const a = (f - q) * k
      const i = r * RANGEE + j
      if (a >= 1) { TIERS[i] = -1; continue }
      vivants++
      const e = 1 - (1 - a) ** 1.6
      const rayon = BOUCLE * epaisseur * Math.min(1, 3 * a)
      const phi = (2 * Math.PI * q) / ONDE + r * 0.9 - 7 * t
      const u = departU + (j / POINTS) * maille - RECUL * c.cote * e + rayon * Math.cos(phi)
      const v = v0 - LEVER * c.cote * e + rayon * Math.sin(phi)
      X[i] = vertical ? v : u
      Y[i] = vertical ? u : v
      TIERS[i] = a < 1 / 3 ? 0 : a < 2 / 3 ? 1 : 2
    }
  }
  if (!vivants) return
  const alpha = ctx.globalAlpha
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let tiers = 0; tiers < 3; tiers++) {
    // un tracé par tiers de vie : une seule opacité par tracé
    ctx.beginPath()
    for (let r = 0; r < RANGS; r++) {
      let ouvert = false
      for (let j = 0; j < nombre[r]; j++) {
        const i = r * RANGEE + j
        if (TIERS[i] !== tiers) { ouvert = false; continue }
        if (!ouvert) {
          const p = j > 0 && TIERS[i - 1] >= 0 ? i - 1 : i
          ctx.moveTo(X[p], Y[p])
          ouvert = true
        }
        ctx.lineTo(X[i], Y[i])
      }
    }
    ctx.globalAlpha = alpha * OPACITES[tiers]
    ctx.lineWidth = Math.max(1, epaisseur * 0.8)
    ctx.strokeStyle = c.couleur
    ctx.stroke()
  }
  ctx.globalAlpha = alpha
}
