// L'effacement de la Laine dans la grille dessinée (BS96, refait en BS99, le zigzag en BS106, le fil tiré en BS107).
// - L'allumage : rien qu'un bloc au repos. Le gros fil retordu qui traversait la ligne (BS96, d'après le CSS) est supprimé (BS106) : il ne
//   servait à rien et jurait avec le tricot.
// - L'effacement : le tricot se détricote vraiment, EN ZIGZAG, comme un pull dont on tire le fil. La case est faite de RANGS couches de mailles ;
//   un seul fil défait la première couche de toute la ligne d'un bout à l'autre (de la droite vers la gauche, du bas vers le haut pour une
//   colonne), fait demi-tour au bout, défait la couche suivante en sens inverse, et ainsi de suite jusqu'à ce que tout soit défait. La ligne
//   s'amincit d'une couche à chaque aller ou retour. Ce qui reste de la case est le dessin du repos, tel quel, rogné.
// - Le fil défait (BS107) n'est pas une gerbe qui s'éteint : c'est UN fil par ligne, continu et opaque, de l'épaisseur d'une maille et de la
//   couleur de la pièce. Il reste attaché au point où la passe défait les mailles, monte en une courbe au-dessus de la ligne et sort par le
//   bout d'où la première passe est partie, où il s'enroule en pelote ; on le voit glisser, tiré par une main qu'on ne voit pas. À la fin des
//   passes, son bout libre est tiré jusqu'à la pelote, qui roule hors de la grille. Rien ne s'estompe sur place.

import { peindre } from './effets-commun.js'

// Les couches de la case : le dessin du repos a cinq rangs de mailles par case (BS37) ; une couche est un de ces rangs. Plus fines, elles
// laisseraient moins de temps à chaque aller ou retour : à 2 s en tout, il faut qu'on suive le fil.
export const RANGS = 5
// Les mailles par rang et par case : les cinq colonnes du dessin.
export const MAILLES = 5
// Les allers et retours se partagent BALAYAGE de la durée (RANGS passes, l'une après l'autre) ; puis le bout libre du fil est tiré dans la
// pelote pendant RETRAIT, et la pelote roule hors de la grille le temps qui reste. Au plus : BALAYAGE + RETRAIT < 1.
export const BALAYAGE = 0.8
export const RETRAIT = 0.07
// Le fil : où se pose le centre de la pelote au-delà du bout de la ligne, son rayon à la fin des passes, la plus haute montée du fil au-dessus
// de la ligne, de combien la pelote roule à la fin (tout en côtés de case), la vitesse à laquelle le fil glisse (côtés de case par seconde),
// la longueur d'onde de ses frisures (côtés de case) et leur amplitude (part de son épaisseur).
const BORD = 0.45
const PELOTE = 0.3
const HAUT = 0.9
const ROULE = 1.6
const GLISSE = 7
const ONDE = 0.42
const FRISURE = 0.34
// Au plus de points sur un fil (un point tous les 5 centièmes de côté de case sur dix cases : 200).
const NMAX = 260

// La passe de la couche r va de la fin de la ligne vers son début quand r est pair (de la droite vers la gauche), à l'envers quand il est impair.
const versLeDebut = (r) => r % 2 === 0

export const laine = {
  nom: 'laine',
  morceaux: [],

  allume(c) {
    peindre(c.ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    return c.t < c.duree
  },

  // Ce qu'une case montre à l'instant c.t : pour chaque couche, les mailles pas encore défaites (le dessin du repos rogné), puis le fil de la
  // ligne, par-dessus toutes les cases (c.apres) : une seule case par ligne le trace.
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
    if (!encore) return false
    const trace = () => fil(c, t)
    if (c.apres) {
      // une ligne, un fil : la première de ses cases à passer le demande, les autres le trouvent déjà demandé
      let vues = demandes.get(c.apres)
      if (!vues) demandes.set(c.apres, (vues = new Set()))
      const cle = vertical ? `v${c.col}` : `h${c.ligne}`
      if (!vues.has(cle)) {
        vues.add(cle)
        c.apres.push(trace)
      }
    } else trace()
    return encore
  },
}

// Les lignes dont le fil est déjà demandé à cette image (la liste c.apres est neuve à chaque image).
const demandes = new WeakMap()

// Les points du fil en cours de tracé (un seul à la fois) : sa place, sa tangente, sa normale, et sa longueur depuis la pelote.
const X = new Float32Array(NMAX + 1)
const Y = new Float32Array(NMAX + 1)
const NX = new Float32Array(NMAX + 1)
const NY = new Float32Array(NMAX + 1)
const TX = new Float32Array(NMAX + 1)
const TY = new Float32Array(NMAX + 1)
const S = new Float32Array(NMAX + 1)

// Le fil de la ligne de la case c, à la part t de l'effacement : sa courbe de la pelote au point où la passe défait, ses frisures, sa
// torsion, son ombre, puis la pelote. Tout est calculé d'après la place de la case dans la ligne : le fil est le même, quelle case le trace.
function fil(c, t) {
  const { ctx, cols, position, vertical, densite, cote } = c
  const total = cols * MAILLES
  const bloc = cote - 2 * densite
  const maille = bloc / MAILLES
  const epaisseur = bloc / RANGS
  // Le long de la ligne : le début de sa première case, et la place de la limite entre deux mailles (comptées depuis le début de la ligne).
  const origine = (vertical ? c.y : c.x) - position * cote
  const le = (j) => origine + Math.floor(Math.min(j, total - 1) / MAILLES) * cote + densite + (j >= total ? bloc : (j % MAILLES) * maille)
  // En travers : le milieu de la ligne. w monte (vers le haut d'une ligne, vers la gauche d'une colonne).
  const travers = (vertical ? c.x : c.y) + densite + bloc / 2
  const pt = (a, w) => (vertical ? [travers - w, a] : [a, travers - w])
  const sens = vertical ? -1 : 1

  // Où la passe défait : la couche en cours, au nombre de mailles défaites ; une fois les passes finies, là où la dernière s'est arrêtée.
  const fait = (t * RANGS) / BALAYAGE
  const r = Math.min(RANGS - 1, Math.floor(fait))
  const f = Math.floor(Math.min(1, Math.max(0, fait - r)) * total)
  const tete = le(versLeDebut(r) ? total - f : f)
  const bande = (RANGS / 2 - r - 0.5) * epaisseur
  // La pelote : au-delà du bout où la première passe commence, de plus en plus grosse ; à la fin elle roule plus loin.
  const bout = le(total) + BORD * cote
  const rayon = PELOTE * cote * Math.sqrt(Math.min(1, t / BALAYAGE))
  const retrait = Math.min(1, Math.max(0, (t - BALAYAGE) / RETRAIT))
  const roule = Math.min(1, Math.max(0, (t - BALAYAGE - RETRAIT) / (1 - BALAYAGE - RETRAIT)))
  const deplace = ROULE * cote * roule * roule
  const [px, py] = pt(bout + deplace, 0)

  const alpha = ctx.globalAlpha
  const l = Math.abs(bout - tete)
  if (retrait < 1 && l > 0) {
    const [tx, ty] = pt(tete, bande)
    // Le fil monte au-dessus de la ligne, d'autant plus qu'il est long : une courbe du second degré de la pelote à la tête.
    const monte = Math.min(HAUT * cote, 0.3 * cote + 0.1 * l)
    const [cx, cy] = pt((tete + bout) / 2, (4 * monte - bande) / 2)
    const fin = 1 - retrait // à la fin, le bout libre est tiré vers la pelote
    const n = Math.max(6, Math.min(NMAX, Math.round((l * fin) / (cote * 0.05))))
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * fin
      const v = 1 - u
      X[i] = v * v * px + 2 * v * u * cx + u * u * tx
      Y[i] = v * v * py + 2 * v * u * cy + u * u * ty
      const dx = 2 * v * (cx - px) + 2 * u * (tx - cx)
      const dy = 2 * v * (cy - py) + 2 * u * (ty - cy)
      const m = Math.hypot(dx, dy) || 1
      TX[i] = dx / m
      TY[i] = dy / m
      NX[i] = (-dy / m) * sens
      NY[i] = (dx / m) * sens
      S[i] = i === 0 ? 0 : S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1])
    }
    const longueur = S[n]
    const epais = Math.max(2 * densite, epaisseur * 0.8)
    const onde = ONDE * cote
    const glisse = GLISSE * cote * (c.t / 1000)
    // Les frisures des mailles défaites : plus marquées près du bout libre, elles glissent vers la pelote avec le fil.
    for (let i = 0; i <= n; i++) {
      const pres = Math.max(0, 1 - (longueur - S[i]) / (0.7 * cote))
      const a = FRISURE * epais * (1 + 1.3 * pres) * Math.sin((2 * Math.PI * (S[i] + glisse)) / onde)
      X[i] += NX[i] * a
      Y[i] += NY[i] * a
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const chemin = () => {
      ctx.beginPath()
      ctx.moveTo(X[0], Y[0])
      for (let i = 1; i <= n; i++) ctx.lineTo(X[i], Y[i])
    }
    // Son ombre, le fil, la torsion (de petits traits en biais qui glissent avec lui), le reflet du dessus.
    ctx.save()
    ctx.translate(0.02 * cote, 0.05 * cote)
    chemin()
    ctx.globalAlpha = alpha * 0.3
    ctx.lineWidth = epais * 1.15
    ctx.strokeStyle = '#000'
    ctx.stroke()
    ctx.restore()
    chemin()
    ctx.globalAlpha = alpha
    ctx.lineWidth = epais
    ctx.strokeStyle = c.couleur
    ctx.stroke()
    ctx.beginPath()
    const demi = epais * 0.5
    const pas = epais * 0.85
    let dernier = -1
    for (let i = 0; i <= n; i++) {
      const k = Math.floor((S[i] + glisse) / pas)
      if (k === dernier) continue
      dernier = k
      ctx.moveTo(X[i] - NX[i] * demi - TX[i] * demi * 0.55, Y[i] - NY[i] * demi - TY[i] * demi * 0.55)
      ctx.lineTo(X[i] + NX[i] * demi + TX[i] * demi * 0.55, Y[i] + NY[i] * demi + TY[i] * demi * 0.55)
    }
    ctx.globalAlpha = alpha * 0.32
    ctx.lineWidth = Math.max(1, epais * 0.16)
    ctx.strokeStyle = '#000'
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(X[0] + NX[0] * epais * 0.24, Y[0] + NY[0] * epais * 0.24)
    for (let i = 1; i <= n; i++) ctx.lineTo(X[i] + NX[i] * epais * 0.24, Y[i] + NY[i] * epais * 0.24)
    ctx.globalAlpha = alpha * 0.28
    ctx.lineWidth = Math.max(1, epais * 0.22)
    ctx.strokeStyle = '#fff'
    ctx.stroke()
    ctx.globalAlpha = alpha
  }
  if (rayon > 0.5) pelote(ctx, c.couleur, px, py, rayon, (deplace / rayon) * sens, alpha, vertical)
}

// La pelote : un disque de la couleur du fil, enroulé de fils en biais, son ombre dessous, un reflet dessus. `tour` : de combien elle a roulé
// (en radians), les fils tournent avec elle.
function pelote(ctx, couleur, x, y, rayon, tour, alpha, vertical) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x + rayon * 0.07, y + rayon * 0.14, rayon * 1.04, 0, 2 * Math.PI)
  ctx.globalAlpha = alpha * 0.3
  ctx.fillStyle = '#000'
  ctx.fill()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(x, y, rayon, 0, 2 * Math.PI)
  ctx.fillStyle = couleur
  ctx.fill()
  ctx.clip()
  ctx.lineWidth = Math.max(1, rayon * 0.1)
  for (let i = 0; i < 7; i++) {
    ctx.beginPath()
    ctx.ellipse(x, y, rayon * 1.25, rayon * (0.25 + 0.1 * i), tour + (vertical ? Math.PI / 2 : 0) + i * 0.7, 0, 2 * Math.PI)
    ctx.strokeStyle = i % 2 ? '#fff' : '#000'
    ctx.globalAlpha = alpha * (i % 2 ? 0.2 : 0.3)
    ctx.stroke()
  }
  ctx.globalAlpha = alpha * 0.22
  ctx.beginPath()
  ctx.arc(x - rayon * 0.3, y - rayon * 0.35, rayon * 0.45, 0, 2 * Math.PI)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.restore()
  ctx.beginPath()
  ctx.arc(x, y, rayon, 0, 2 * Math.PI)
  ctx.lineWidth = Math.max(1, rayon * 0.08)
  ctx.strokeStyle = '#000'
  ctx.globalAlpha = alpha * 0.35
  ctx.stroke()
  ctx.globalAlpha = alpha
}
