// L'effacement du Verre dans la grille dessinée (BS97, refait en BS100).
// - L'allumage (BS97, d'après verre-eclat du CSS) : une bande de lumière blanche, en biais, balaie la dalle de gauche à droite (de haut en
//   bas pour une colonne), de dalle en dalle ; elle ne se voit que dans la dalle (le dessin coupe ce qui déborde).
// - L'effacement (BS100) : la dalle éclate. D'abord l'impact : un éclair au point où elle est frappée, d'où une étoile de fêlures s'étend sur la
//   dalle (la dalle entière, encore). Puis elle se brise en 8 à 15 éclats, une cassure différente pour chaque case et pour chaque coup (un
//   découpage de Voronoï autour de points tirés pour la case : de petits éclats serrés autour de l'impact, quelques gros plus loin) ; chaque
//   éclat part du point d'impact, ralentit, tourne, retombe en rapetissant et s'estompe, avec quelques esquilles fines et des scintillements.
// Les éclats sont tracés (polygones teintés, reflet, trait clair), non copiés de la planche : tourner un sprite découpé coûtait le double de
// l'effet générique (BS97), tourner des sommets ne coûte presque rien. Le CSS (trois éclats qui tombent) n'est pas refait.
// L'allumage garde les vrais sprites : la bande est photographiée avec le CSS du style (src/pose/sprites.js, « eclat », « eclatV »).

import { borne, peindre, cles, hasard, EASE_IN_OUT, EASE_OUT } from './effets-commun.js'

// L'inset du dessin de la dalle dans son bloc (style.css : inset: 1.5px) et son coin arrondi, en px CSS.
const INSET = 1.5
const RAYON = 3
// L'impact et l'étoile de fêlures : la part de la durée où la dalle est encore entière, puis les éclats partent.
const PART_IMPACT = 0.12
// Le sprite de la dalle entière s'éteint pendant ce début de l'éclatement, sous les éclats qui la remplacent (le raccord entre le dessin de
// la dalle et les éclats tracés ne se voit pas).
const RACCORD = 0.06
// Les éclats en plus de la dalle, par case : de 8 à 15 en tout. Les esquilles fines et les scintillements, par case.
export const ECLATS_MIN = 8
export const ECLATS_MAX = 15
export const ESQUILLES = 7
export const SCINTILLEMENTS = 5
// 1 : les éclats tournent ; 0 : ils ne font que se déplacer (BS97 l'avait coupée, elle coûtait avec des sprites tournés).
export const ROTATION_ECLATS = 1

// La portée d'un éclat (fraction de la dalle, de côté et vers le haut), la retombée (vers le bas) et le tour que fait un éclat (rad).
const PORTEE = [0.12, 0.5]
const PORTEE_PROCHE = 0.26
const CHUTE = [0.55, 1.05]
const TOUR = [2.5, 8]

// Les deux courbes de la bande de lumière (allumage) restent celles du CSS : ease-in-out, avec le délai de sa case.

// Le découpage d'une dalle : { impact, eclats: [{ sommets, centre, ... }] }, calculé une fois par case et par coup (une dalle dessinée à
// chaque image n'a pas à refaire sa géométrie), gardé dans un petit cache.
const decoupes = new Map()
const DECOUPES_GARDEES = 160

function graineDe(c) {
  return (c.ligne ?? 0) * 1009 + (c.col ?? 0) * 31 + (c.graine ?? 0) * 7919
}

// Le polygone convexe `poly` coupé par le demi-plan a·x + b·y <= d (Sutherland-Hodgman).
function couper(poly, a, b, d) {
  const sortie = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    const q = poly[(i + 1) % poly.length]
    const vp = a * p[0] + b * p[1] - d
    const vq = a * q[0] + b * q[1] - d
    if (vp <= 0) sortie.push(p)
    if ((vp < 0 && vq > 0) || (vp > 0 && vq < 0)) {
      const t = vp / (vp - vq)
      sortie.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }
  return sortie
}

function decouper(c) {
  const graine = graineDe(c)
  const cle = graine
  if (decoupes.has(cle)) return decoupes.get(cle)
  const h = (rang) => hasard(graine, 17, rang)
  const impact = [0.3 + 0.4 * h(1), 0.3 + 0.4 * h(2)]
  const n = ECLATS_MIN + Math.floor(h(3) * (ECLATS_MAX - ECLATS_MIN + 1))
  // Les points d'où naissent les éclats : tournés autour de l'impact, plus serrés près de lui (beaucoup de petits éclats autour de l'impact,
  // quelques gros sur les bords). Un point par secteur, de l'angle et de la distance tirés.
  const points = []
  const depart = h(4) * Math.PI * 2
  for (let i = 0; i < n; i++) {
    const angle = depart + ((i + 0.15 + 0.7 * h(10 + i)) / n) * Math.PI * 2
    const dist = 0.05 + 0.78 * h(40 + i) ** 1.7
    points.push([borne(impact[0] + Math.cos(angle) * dist, 0.03, 0.97), borne(impact[1] + Math.sin(angle) * dist, 0.03, 0.97)])
  }
  const eclats = []
  for (let i = 0; i < n; i++) {
    let poly = [[0, 0], [1, 0], [1, 1], [0, 1]]
    const [px, py] = points[i]
    // la coupe d'un autre point n'atteint la cellule que s'il est à moins de deux fois son sommet le plus éloigné
    let rayonMax2 = 2.25
    for (let j = 0; j < n && poly.length > 2; j++) {
      if (j === i) continue
      const a = points[j][0] - px
      const b = points[j][1] - py
      if (a * a + b * b > 4 * rayonMax2) continue
      poly = couper(poly, a, b, (points[j][0] ** 2 + points[j][1] ** 2 - px * px - py * py) / 2)
      rayonMax2 = 0
      for (const [x, y] of poly) rayonMax2 = Math.max(rayonMax2, (x - px) ** 2 + (y - py) ** 2)
    }
    if (poly.length < 3) continue
    let gx = 0
    let gy = 0
    for (const [x, y] of poly) { gx += x; gy += y }
    gx /= poly.length
    gy /= poly.length
    let rayon = 0
    for (const [x, y] of poly) rayon += Math.hypot(x - gx, y - gy)
    rayon /= poly.length
    const dx = gx - impact[0]
    const dy = gy - impact[1]
    const dist = Math.hypot(dx, dy)
    // la direction : loin de l'impact (au hasard si l'éclat le contient), un peu dispersée ; les petits éclats proches vont plus vite et plus loin
    const dir = dist > 0.02 ? Math.atan2(dy, dx) : h(70 + i) * Math.PI * 2
    const angle = dir + (h(100 + i) - 0.5) * 0.9
    const proche = borne(1 - dist / 0.7)
    const petit = borne(1 - rayon / 0.4)
    const portee = PORTEE[0] + PORTEE[1] * h(130 + i) + PORTEE_PROCHE * proche * (0.5 + 0.5 * petit)
    eclats.push({
      sommets: poly,
      gx, gy, rayon, dist,
      vx: Math.cos(angle) * portee,
      vy: Math.sin(angle) * portee,
      chute: CHUTE[0] + (CHUTE[1] - CHUTE[0]) * h(160 + i),
      tour: (h(190 + i) < 0.5 ? -1 : 1) * (TOUR[0] + (TOUR[1] - TOUR[0]) * (0.35 * h(220 + i) + 0.65 * petit)),
      groupe: i % 3,
      // le reflet : un triangle collé à un côté de l'éclat, du côté de la lumière (en haut à gauche)
      reflet: Math.floor(h(250 + i) * poly.length),
    })
  }
  // les esquilles : de fines aiguilles lancées de l'impact dans tous les sens, et les scintillements, posés sur des éclats
  const esquilles = []
  for (let i = 0; i < ESQUILLES; i++) {
    const angle = ((i + h(280 + i)) / ESQUILLES) * Math.PI * 2
    esquilles.push({
      angle, vitesse: 0.45 + 0.65 * h(300 + i), longueur: 0.1 + 0.16 * h(320 + i), chute: 0.35 + 0.5 * h(340 + i),
      tour: (h(360 + i) - 0.5) * 6, depart: 0.3 * h(380 + i),
    })
  }
  const scintillements = []
  for (let i = 0; i < SCINTILLEMENTS; i++) {
    scintillements.push({ eclat: Math.floor(h(400 + i) * eclats.length), phase: h(420 + i), rythme: 3 + 4 * h(440 + i), taille: 0.05 + 0.05 * h(460 + i) })
  }
  const resultat = { impact, eclats, esquilles, scintillements }
  decoupes.set(cle, resultat)
  if (decoupes.size > DECOUPES_GARDEES) decoupes.delete(decoupes.keys().next().value)
  return resultat
}

export const verre = {
  nom: 'verre',
  morceaux: ['eclat', 'eclatV'],

  allume(c) {
    const { ctx, duree, densite } = c
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
    // La bande (verre-eclat : ease-in-out, avec le délai de sa case) : elle traverse de -110 % à 110 % de la dalle, son opacité monte à 1
    // à 15 % du temps et retombe à 85 %. Le dessin de la dalle coupe ce qui déborde (overflow: hidden, coins arrondis).
    const delai = (c.position / c.cols) * duree * 0.4
    const q = (c.t - delai) / duree
    // La cassure de l'effacement qui suivra, préparée ici quand la bande de sa case part (le délai étale les cases d'une ligne) plutôt que
    // toutes d'un coup à l'impact : sa première image ne coûte alors pas plus que les suivantes.
    if (q > 0) decouper(c)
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
    const dalle = c.cote - 2 * INSET * densite
    const x0 = c.x + INSET * densite
    const y0 = c.y + INSET * densite
    const d = decouper(c)
    const alpha = ctx.globalAlpha
    if (p < PART_IMPACT) impact(c, d, p / PART_IMPACT, x0, y0, dalle)
    else eclatement(c, d, (p - PART_IMPACT) / (1 - PART_IMPACT), x0, y0, dalle)
    ctx.globalAlpha = alpha
    return true
  },
}

// L'impact : la dalle entière, un éclair au point frappé, et l'étoile de fêlures (les arêtes des futurs éclats, les plus proches de
// l'impact d'abord) qui s'étend à mesure.
function impact(c, d, q, x0, y0, dalle) {
  const { ctx, densite } = c
  const alpha = ctx.globalAlpha
  peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
  const portee = EASE_OUT(q) * 1.15
  ctx.beginPath()
  for (const e of d.eclats) {
    const s = e.sommets
    for (let i = 0; i < s.length; i++) {
      const a = s[i]
      const b = s[(i + 1) % s.length]
      // une arête à l'intérieur de la dalle (pas son contour), assez proche de l'impact
      if ((a[0] < 0.001 && b[0] < 0.001) || (a[0] > 0.999 && b[0] > 0.999) || (a[1] < 0.001 && b[1] < 0.001) || (a[1] > 0.999 && b[1] > 0.999)) continue
      const m = Math.hypot((a[0] + b[0]) / 2 - d.impact[0], (a[1] + b[1]) / 2 - d.impact[1])
      if (m > portee) continue
      ctx.moveTo(x0 + a[0] * dalle, y0 + a[1] * dalle)
      ctx.lineTo(x0 + b[0] * dalle, y0 + b[1] * dalle)
    }
  }
  ctx.lineWidth = Math.max(1, Math.round(densite))
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#fff'
  ctx.globalAlpha = alpha * (0.55 + 0.45 * q)
  ctx.stroke()
  // l'éclair : un disque blanc au point d'impact, qui s'élargit et s'éteint
  ctx.beginPath()
  ctx.arc(x0 + d.impact[0] * dalle, y0 + d.impact[1] * dalle, dalle * (0.05 + 0.13 * q), 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.globalAlpha = alpha * 0.85 * (1 - q * q)
  ctx.fill()
  ctx.globalAlpha = alpha
}

// L'éclatement, k de 0 à 1 : les éclats, par groupes de trois (chacun s'estompe à son heure), puis les esquilles et les scintillements.
function eclatement(c, d, k, x0, y0, dalle) {
  const { ctx, densite } = c
  const alpha = ctx.globalAlpha
  const sortie = EASE_OUT(k)
  const echelle = 1 - 0.4 * k
  const trait = Math.max(1, Math.round(densite * 0.8))
  // la dalle entière, qui s'éteint sous les éclats dans les premiers instants
  if (k < RACCORD) {
    ctx.globalAlpha = alpha * (1 - k / RACCORD)
    peindre(ctx, c.planche, c.sprite(`bloc:${c.couleur}`), c.x, c.y)
  }
  for (let g = 0; g < 3; g++) {
    // chaque groupe s'estompe à son heure : le premier à 40 % de la chute, les autres plus tard
    const fin = 0.38 + 0.14 * g
    const fade = k <= fin ? 1 : Math.max(0, 1 - ((k - fin) / (1 - fin)) ** 1.4)
    if (fade <= 0) continue
    ctx.beginPath() // les éclats du groupe
    const reflets = []
    const sommets = []
    for (const e of d.eclats) {
      if (e.groupe !== g) continue
      // la chute accélère (gravité) ; la projection ralentit (frottement)
      const cx = x0 + (e.gx + e.vx * sortie) * dalle
      const cy = y0 + (e.gy + e.vy * sortie + e.chute * k * k) * dalle
      const a = ROTATION_ECLATS * e.tour * sortie
      const cos = Math.cos(a) * echelle * dalle
      const sin = Math.sin(a) * echelle * dalle
      const s = e.sommets
      const n = s.length
      for (let i = 0; i < n; i++) {
        const ux = s[i][0] - e.gx
        const uy = s[i][1] - e.gy
        const px = cx + ux * cos - uy * sin
        const py = cy + ux * sin + uy * cos
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
        sommets[2 * i] = px
        sommets[2 * i + 1] = py
      }
      ctx.closePath()
      // le reflet de l'éclat : une arête et le milieu du chemin vers son centre
      const r = e.reflet
      const r2 = (r + 1) % n
      reflets.push(sommets[2 * r], sommets[2 * r + 1], sommets[2 * r2], sommets[2 * r2 + 1], cx, cy)
    }
    ctx.fillStyle = c.couleur
    ctx.globalAlpha = alpha * fade * 0.92
    ctx.fill()
    ctx.beginPath()
    for (let i = 0; i + 5 < reflets.length; i += 6) {
      const mx = reflets[i + 4]
      const my = reflets[i + 5]
      ctx.moveTo(reflets[i], reflets[i + 1])
      ctx.lineTo(reflets[i + 2], reflets[i + 3])
      ctx.lineTo(reflets[i] + (mx - reflets[i]) * 0.5, reflets[i + 1] + (my - reflets[i + 1]) * 0.5)
      ctx.closePath()
    }
    ctx.fillStyle = '#fff'
    ctx.globalAlpha = alpha * fade * 0.4
    ctx.fill()
    ctx.lineWidth = trait
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#fff'
    ctx.globalAlpha = alpha * fade * 0.85
    ctx.stroke()
  }
  esquilles(c, d, k, x0, y0, dalle, alpha)
  scintillements(c, d, k, x0, y0, dalle, alpha, sortie, echelle)
  ctx.globalAlpha = alpha
}

// Les esquilles : de fines aiguilles claires, lancées de l'impact dans tous les sens, qui retombent en tournant et s'éteignent vite.
function esquilles(c, d, k, x0, y0, dalle, alpha) {
  const { ctx } = c
  const fade = Math.max(0, 1 - 1.5 * k)
  if (fade <= 0) return
  ctx.beginPath()
  for (const e of d.esquilles) {
    const q = borne((k - e.depart) / (1 - e.depart))
    if (q <= 0) continue
    const sortie = EASE_OUT(q)
    const x = x0 + (d.impact[0] + Math.cos(e.angle) * e.vitesse * sortie) * dalle
    const y = y0 + (d.impact[1] + Math.sin(e.angle) * e.vitesse * sortie + e.chute * q * q) * dalle
    const a = e.angle + e.tour * sortie
    const l = e.longueur * dalle * (1 - 0.5 * q)
    const w = l * 0.16
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    ctx.moveTo(x + ca * l, y + sa * l)
    ctx.lineTo(x - sa * w, y + ca * w)
    ctx.lineTo(x + sa * w, y - ca * w)
    ctx.closePath()
  }
  ctx.fillStyle = '#fff'
  ctx.globalAlpha = alpha * fade * 0.85
  ctx.fill()
}

// Les scintillements : de petites étoiles à quatre branches qui s'allument et s'éteignent sur des éclats qui tombent.
function scintillements(c, d, k, x0, y0, dalle, alpha, sortie, echelle) {
  const { ctx, densite } = c
  const fade = Math.max(0, 1 - k * 1.1)
  if (fade <= 0) return
  ctx.beginPath()
  let vu = false
  for (const s of d.scintillements) {
    const e = d.eclats[s.eclat]
    if (!e) continue
    // allumé un instant sur deux, sur un rythme propre à chacun
    const onde = Math.sin((k * s.rythme + s.phase) * Math.PI * 2)
    if (onde < 0.35) continue
    const taille = s.taille * dalle * (0.4 + 0.6 * onde) * echelle
    const x = x0 + (e.gx + e.vx * sortie) * dalle
    const y = y0 + (e.gy + e.vy * sortie + e.chute * k * k) * dalle
    ctx.moveTo(x - taille, y)
    ctx.lineTo(x + taille, y)
    ctx.moveTo(x, y - taille)
    ctx.lineTo(x, y + taille)
    vu = true
  }
  if (!vu) return
  ctx.lineWidth = Math.max(1, Math.round(densite))
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#fff'
  ctx.globalAlpha = alpha * fade
  ctx.stroke()
}
