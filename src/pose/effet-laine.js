// L'effacement de la Laine dans la grille dessinée (BS96, refait en BS99, le zigzag en BS106).
// - L'allumage : rien qu'un bloc au repos. Le gros fil retordu qui traversait la ligne (BS96, d'après le CSS) est supprimé (BS106) : il ne
//   servait à rien et jurait avec le tricot.
// - L'effacement : le tricot se détricote vraiment, EN ZIGZAG, comme un pull dont on tire le fil. La case est faite de RANGS couches de mailles ;
//   un seul fil défait la première couche de toute la ligne d'un bout à l'autre (de la droite vers la gauche, du bas vers le haut pour une
//   colonne), fait demi-tour au bout, défait la couche suivante en sens inverse, et ainsi de suite jusqu'à ce que tout soit défait. La ligne
//   s'amincit d'une couche à chaque aller ou retour. Ce qui reste de la case est le dessin du repos, tel quel, rogné. Chaque maille défaite
//   devient du fil, qui file en arrière du défaire en ondulant, de plus en plus bouclé, monte et s'en va hors de la grille en s'éteignant.
//   Les points du fil ne dépendent que de la place sur la ligne et du temps : il passe d'une case à la suivante sans coupure, et d'une couche
//   à la suivante sans coupure au bout de la ligne.

import { peindre } from './effets-commun.js'

// Les couches de la case : le dessin du repos a cinq rangs de mailles par case (BS37) ; une couche est un de ces rangs. Plus fines, elles
// laisseraient moins de temps à chaque aller ou retour : à 2 s en tout, il faut qu'on suive le fil.
export const RANGS = 5
// Les mailles par rang et par case : les cinq colonnes du dessin.
export const MAILLES = 5
// Les allers et retours se partagent BALAYAGE de la durée (RANGS passes, l'une après l'autre) ; un bout de fil file pendant la part VIE de la
// durée avant de s'éteindre. Au plus : BALAYAGE + VIE < 1.
export const BALAYAGE = 0.82
export const VIE = 0.16
// Le fil : points par maille, longueur d'onde de ses bouclettes (en mailles), rayon des bouclettes (en part de l'épaisseur d'une couche),
// et où il va (en côtés de case) : en arrière du défaire, vers le haut.
const POINTS = 6
const ONDE = 1.3
const BOUCLE = 0.7
const RECUL = 1.4
const LEVER = 1.4
// Le fil s'estompe en trois temps (opacité de chaque tiers de sa vie).
const OPACITES = [1, 0.7, 0.35]

// La passe de la couche r va de la fin de la ligne vers son début quand r est pair (de la droite vers la gauche), à l'envers quand il est impair.
const versLeDebut = (r) => r % 2 === 0

export const laine = {
  nom: 'laine',
  morceaux: [],

  allume(c) {
    peindre(c.ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    return c.t < c.duree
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
    for (let r = 0; r < RANGS; r++) {
      // Les mailles défaites de la couche r, comptées depuis le bout où sa passe commence.
      const f = Math.floor(Math.min(1, Math.max(0, (t * RANGS) / BALAYAGE - r)) * total)
      // Celles de cette case : les dernières de la case si la passe va vers le début, les premières sinon ; il reste le dessin de l'autre côté.
      const k = versLeDebut(r) ? Math.min(MAILLES, Math.max(0, f - (total - debut - MAILLES))) : Math.min(MAILLES, Math.max(0, f - debut))
      if (k >= MAILLES) continue
      const hv = bv[r + 1] - bv[r]
      const de = versLeDebut(r) ? 0 : bu[k]
      const su = versLeDebut(r) ? bu[MAILLES - k] : longU - bu[k]
      if (vertical) c.ctx.drawImage(c.planche, s.x + bv[r], s.y + de, hv, su, c.x - s.marge + bv[r], c.y - s.marge + de, hv, su)
      else c.ctx.drawImage(c.planche, s.x + de, s.y + bv[r], su, hv, c.x - s.marge + de, c.y - s.marge + bv[r], su, hv)
    }
    const trace = () => fil(c, t, bloc)
    if (c.apres) c.apres.push(trace)
    else trace()
    return encore
  },
}

// Les points du fil d'une case : RANGS rangées de MAILLES * POINTS + 1 points au plus, dans l'ordre où le fil les défait, calculées dans ces
// tableaux (une case à la fois).
const RANGEE = MAILLES * POINTS + 1
const X = new Float32Array(RANGS * RANGEE)
const Y = new Float32Array(X.length)
const TIERS = new Int8Array(X.length) // 0 à 2 : le tiers de sa vie ; -1 : éteint

// Le fil des mailles défaites de la case : à l'abscisse q (en mailles depuis le début de la ligne), il a l'âge a = (t - quand la passe l'a
// défait) / vie ; il recule et monte de plus en plus (ease-out), ondule et boucle.
function fil(c, t, bloc) {
  const { ctx, cols, position, vertical, densite } = c
  const total = cols * MAILLES
  const debut = position * MAILLES
  const maille = c.cote / MAILLES
  const epaisseur = bloc / RANGS
  const passe = BALAYAGE / RANGS
  const departU = vertical ? c.y : c.x
  const departV = vertical ? c.x : c.y
  const nombre = new Array(RANGS).fill(0)
  let vivants = 0
  for (let r = 0; r < RANGS; r++) {
    const vers = versLeDebut(r)
    const v0 = departV + densite + (r + 0.5) * epaisseur
    // Le sens de la passe, et donc l'arrière du défaire : du côté d'où elle vient.
    const sens = vers ? -1 : 1
    for (let m = 0; m <= MAILLES * POINTS; m++) {
      const jq = vers ? MAILLES * POINTS - m : m
      const q = debut + jq / POINTS
      const a = (t - (r + (vers ? total - q : q) / total) * passe) / VIE
      if (a < 0) break
      const i = r * RANGEE + m
      nombre[r] = m + 1
      if (a >= 1) { TIERS[i] = -1; continue }
      vivants++
      const e = 1 - (1 - a) ** 1.6
      const rayon = BOUCLE * epaisseur * Math.min(1, 3 * a)
      const phi = (2 * Math.PI * q) / ONDE + r * 0.9 - 7 * t
      const u = departU + (jq / POINTS) * maille - sens * RECUL * c.cote * e + rayon * Math.cos(phi)
      const v = v0 - LEVER * c.cote * e + rayon * Math.sin(phi)
      X[i] = vertical ? v : u
      Y[i] = vertical ? u : v
      TIERS[i] = a < 1 / 3 ? 0 : a < 2 / 3 ? 1 : 2
    }
  }
  if (!vivants) return
  // Le fil est un seul : il passe d'une couche à la suivante au bout de la ligne (le début de la ligne après une passe vers le début, la fin
  // après une passe vers la fin) ; seule la case qui porte ce bout le raccorde.
  const raccord = (r) => (versLeDebut(r - 1) ? position === 0 : position === cols - 1) && nombre[r - 1] > 0 && nombre[r] > 0
  const alpha = ctx.globalAlpha
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let tiers = 0; tiers < 3; tiers++) {
    // un tracé par tiers de vie : une seule opacité par tracé
    ctx.beginPath()
    for (let r = 0; r < RANGS; r++) {
      let ouvert = false
      for (let m = 0; m < nombre[r]; m++) {
        const i = r * RANGEE + m
        if (TIERS[i] !== tiers) { ouvert = false; continue }
        if (!ouvert) {
          // le point d'avant dans le fil, s'il vit encore : le tracé repart de lui, sans coupure entre deux tiers de vie
          const avant = m > 0 ? i - 1 : r > 0 && raccord(r) ? (r - 1) * RANGEE + nombre[r - 1] - 1 : -1
          const p = avant >= 0 && TIERS[avant] >= 0 ? avant : i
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
