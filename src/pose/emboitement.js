// Ce qui manque à la grille, et les pièces qui le remplissent (BS71) : de quoi donner à la main, aux niveaux faciles, les
// pièces qui finissent le travail au lieu de celles que le hasard apporte. Deux regards, sur la grille réelle :
//
//   - Les plans : un petit nombre de pièces (au plus trois, la main) qui comblent exactement ce qui manque à une bande de
//     lignes (ou de colonnes) presque pleines, et les effacent. C'est le gros coup de BS67 étendu aux cas où une seule pièce
//     ne suffit pas : deux barres de 5 debout sur une bande de cinq lignes à qui il manque deux colonnes, un carré de 3 puis deux
//     barres de 4 sur un escalier. Un plan se juge aux points qu'il rapporte (cases posées, cases effacées fois le nombre de lignes
//     et colonnes effacées d'un coup, comme reglages.js sans la série), la meilleure façon d'ordonner ses poses retenue.
//   - Les emboîtements : une pièce de trois cases ou plus qui épouse un creux de la grille, c'est-à-dire dont au plus un côté
//     reste ouvert (un puits : la barre debout y entre, la grille ne garde aucun trou autour d'elle ; une poche en forme de T ou
//     de Z : la pièce de cette forme, dans ce sens, la bouche exactement). Aucun effacement n'est demandé.
//
// Rien ici ne touche au hasard : les mêmes rangées donnent toujours les mêmes plans.

import { CATALOGUE } from './pieces.js'
import { infos, poserEn, rang, nombreDeBits, tientEn } from './masques.js'

// Points d'une case effacée, fois le nombre de lignes et colonnes effacées d'un coup (comme reglages.js : pointsParCaseEffacee).
const POINTS_EFFACES = 10

// Une ligne (ou une colonne) entre dans un plan s'il lui manque au plus ce nombre de cases : la bande à combler reste
// petite, et une grille presque vide n'a pas de plan (rien ne manque encore).
export const MANQUE_PLAN = 5
// Pavages gardés au plus par bande (les plus gros d'abord : les grandes pièces se tentent en premier), de quoi couvrir les
// bandes d'une grille sans jamais boucler.
export const PLANS_PAR_BANDE = 6
// Une pièce de moins de ce nombre de cases n'est pas un emboîtement : on bouche les trous d'une ou deux cases quand rien d'autre
// ne tient, on ne les offre pas.
export const EMBOITEMENT_CASES_MIN = 3
// Côtés ouverts qu'un emboîtement laisse au plus (le haut d'un puits).
export const EMBOITEMENT_OUVERTS_MAX = 1

// Les pièces du catalogue en masques, chacune avec sa taille et sa première case (la plus haute, puis la plus à gauche) : une
// pièce se pose par cette case-là.
// BS78 : sans les pièces réservées aux niveaux faciles (la barre de 6) : ce que la grille demande, les gros coups et les creux, se
// comble avec les pièces de tous les niveaux ; la barre de 6 est une pièce de variété, elle vient du tirage et du scénario.
let PAVEURS = null
const paveurs = () => (PAVEURS ??= CATALOGUE.filter((p) => p.niveauMax === undefined).map((p) => ({ ...infos(p.id), cases: p.cases.length, ancre: p.cases[0].col })))
// Les mêmes, les plus grosses d'abord (à taille égale, dans l'ordre du catalogue).
let PAR_TAILLE = null
const grosses = () => (PAR_TAILLE ??= [...paveurs()].sort((a, b) => b.cases - a.cases))

// --- Poser pour compter ----------------------------------------------------------------

// Les lignes et colonnes qu'effacerait la pose de p en (l, k) (elle doit tenir) : { lignes, colonnes }. La grille n'a ni ligne ni
// colonne pleine : seules celles que la pièce traverse peuvent le devenir. Sans rien copier, de quoi essayer toutes les places.
function effacementsDe(rangees, p, l, k, dim) {
  const { hauteur, plein } = dim
  let lignes = 0
  for (let r = 0; r < p.hauteur; r++) if ((rangees[l + r] | (p.lignes[r] << k)) === plein) lignes++
  let colonnes = 0
  for (let c = 0; c < p.largeur; c++) {
    const bit = 1 << (k + c)
    const occupees = p.colonnes[c]
    let pleine = true
    for (let i = 0; i < hauteur; i++) {
      if (rangees[i] & bit) continue
      const r = i - l
      if (r >= 0 && r < p.hauteur && ((occupees >> r) & 1) !== 0) continue
      pleine = false
      break
    }
    if (pleine) colonnes++
  }
  return { lignes, colonnes }
}

// Les points des cases qui disparaissent : cases disparues fois POINTS_EFFACES fois le nombre de lignes et colonnes effacées d'un coup.
const gainDe = (lignes, colonnes, dim) => (lignes * dim.largeur + colonnes * dim.hauteur - lignes * colonnes) * POINTS_EFFACES * (lignes + colonnes)

// La pose de p en (l, k) sur ces rangées (elle doit tenir) : { grille, effaces, gain, cases, points } avec `grille` les rangées
// une fois les lignes et colonnes pleines effacées, `effaces` leur nombre, `gain` les points des cases qui disparaissent,
// `points` les cases posées et le gain.
export function compter(rangees, p, cases, l, k, dim) {
  const { lignes, colonnes } = effacementsDe(rangees, p, l, k, dim)
  const effaces = lignes + colonnes
  const gain = gainDe(lignes, colonnes, dim)
  return { grille: poserEn(rangees, p, l, k, dim.plein), effaces, gain, cases, points: cases + gain }
}

// --- Les coups d'une pièce ---------------------------------------------------------------

// Pour chaque pièce du catalogue, sa meilleure pose sur ces rangées parmi celles qui effacent au moins `seuil` lignes et colonnes
// (le plus de gain, à égalité la première dans l'ordre des places) : [{ poses: [{ id, l, k, effaces, gain, cases, points }],
// effaces, points, apres }], `apres` les rangées laissées.
export function coupsSimples(rangees, dim, seuil) {
  const { hauteur, largeur } = dim
  const liste = []
  for (const q of paveurs()) {
    let meilleur = null
    for (let l = 0; l + q.hauteur <= hauteur; l++) {
      for (let k = 0; k + q.largeur <= largeur; k++) {
        if (!tientEn(rangees, q, l, k)) continue
        const { lignes, colonnes } = effacementsDe(rangees, q, l, k, dim)
        if (lignes + colonnes < seuil || lignes + colonnes === 0) continue
        const gain = gainDe(lignes, colonnes, dim)
        if (meilleur === null || gain > meilleur.gain) meilleur = { gain, l, k }
      }
    }
    if (meilleur) {
      const c = compter(rangees, q, q.cases, meilleur.l, meilleur.k, dim)
      liste.push({ poses: [{ id: q.id, l: meilleur.l, k: meilleur.k, effaces: c.effaces, gain: c.gain, cases: c.cases, points: c.points }], effaces: c.effaces, points: c.points, apres: c.grille })
    }
  }
  return liste
}

// --- Les plans : combler une bande ---------------------------------------------------------

// Couvre exactement les cases de `zone` (rangées de masques, modifiée en route puis rendue comme elle était) avec `n` pièces
// de plus (`total` en tout) posées dans la zone, la première case non couverte (ligne par ligne) recevant à chaque fois une pièce
// et `reste` le nombre de cases à couvrir. Chaque pavage trouvé est ajouté à `sortie` (au plus PLANS_PAR_BANDE).
function paver(zone, n, reste, total, dim, poses, sortie) {
  const { hauteur, largeur } = dim
  if (sortie.length >= PLANS_PAR_BANDE) return
  let r = 0
  while (r < hauteur && zone[r] === 0) r++
  if (r === hauteur) {
    // Un pavage de moins de `total` pièces est trouvé par un tour précédent.
    if (poses.length === total) sortie.push(poses.slice())
    return
  }
  if (n === 0) return
  const c = rang(zone[r] & -zone[r])
  for (const q of grosses()) {
    // La dernière pièce couvre ce qui reste, ni plus ni moins.
    if (q.cases > reste || (n === 1 && q.cases !== reste)) continue
    const k = c - q.ancre
    if (k < 0 || k + q.largeur > largeur || r + q.hauteur > hauteur) continue
    let tient = true
    for (let i = 0; i < q.hauteur; i++) if ((q.lignes[i] << k) & ~zone[r + i]) { tient = false; break }
    if (!tient) continue
    for (let i = 0; i < q.hauteur; i++) zone[r + i] &= ~(q.lignes[i] << k)
    poses.push({ id: q.id, l: r, k, cases: q.cases })
    paver(zone, n - 1, reste - q.cases, total, dim, poses, sortie)
    poses.pop()
    for (let i = 0; i < q.hauteur; i++) zone[r + i] |= q.lignes[i] << k
  }
}

// Les ordres d'une suite de poses (au plus trois : six ordres).
function ordres(poses) {
  if (poses.length <= 1) return [poses]
  const sortie = []
  const rec = (reste, fait) => {
    if (reste.length === 0) { sortie.push(fait); return }
    for (let i = 0; i < reste.length; i++) rec([...reste.slice(0, i), ...reste.slice(i + 1)], [...fait, reste[i]])
  }
  rec(poses, [])
  return sortie
}

// Le plan `poses` (un pavage) posé dans le meilleur ordre : celui qui rapporte le plus de points, à égalité le premier. Rend
// null si une pièce ne tient pas à sa place dans cet ordre (une pose qui efface avant la suivante a pu lui reprendre sa place).
function jouer(rangees, poses, dim) {
  let meilleur = null
  for (const ordre of ordres(poses)) {
    let g = rangees
    const faites = []
    let effaces = 0
    let points = 0
    let tient = true
    for (const { id, l, k, cases } of ordre) {
      const q = infos(id)
      if (!tientEn(g, q, l, k)) { tient = false; break }
      const c = compter(g, q, cases, l, k, dim)
      faites.push({ id, l, k, effaces: c.effaces, gain: c.gain, cases, points: c.points })
      effaces += c.effaces
      points += c.points
      g = c.grille
    }
    if (tient && (meilleur === null || points > meilleur.points)) meilleur = { poses: faites, effaces, points, apres: g }
  }
  return meilleur
}

// Les plans de `piecesMax` pièces au plus (deux ou plus : une seule se trouve par coupsSimples) qui effacent au moins `seuil`
// lignes et colonnes en comblant ce qui manque à une bande de lignes consécutives, ou de colonnes consécutives, dont chacune
// a au plus MANQUE_PLAN cases libres. Même forme que coupsSimples.
export function plans(rangees, dim, piecesMax, seuil) {
  if (piecesMax < 2) return []
  const { hauteur, largeur, plein } = dim
  const pavages = []
  const vus = new Set()
  // `longueur` : les lignes (ou colonnes) de la bande, que le plan efface toutes : sous le seuil, rien à chercher.
  const ajouter = (zone, longueur) => {
    if (longueur < seuil) return
    // Les pavages de deux pièces d'abord, puis de trois : le plafond par bande ne coupe pas les plus courts.
    const cases = zone.reduce((t, r) => t + nombreDeBits(r), 0)
    const trouves = []
    for (let total = 2; total <= piecesMax; total++) {
      const de = []
      paver(zone.slice(), total, cases, total, dim, [], de)
      trouves.push(...de)
    }
    for (const poses of trouves) {
      if (poses.length < 2) continue
      const cle = poses.map((x) => `${x.id}@${x.l},${x.k}`).sort().join(' ')
      if (vus.has(cle)) continue
      vus.add(cle)
      pavages.push(poses)
    }
  }
  // Lignes : chaque ligne de la bande a au moins une case libre et au plus MANQUE_PLAN.
  const manqueL = rangees.map((r) => nombreDeBits(plein & ~r))
  for (let i = 0; i < hauteur; i++) {
    const zone = Array(hauteur).fill(0)
    for (let j = i; j < hauteur && manqueL[j] >= 1 && manqueL[j] <= MANQUE_PLAN; j++) {
      zone[j] = plein & ~rangees[j]
      ajouter(zone, j - i + 1)
    }
  }
  // Colonnes.
  const manqueC = Array.from({ length: largeur }, (_, c) => rangees.reduce((n, r) => n + ((r >> c) & 1 ? 0 : 1), 0))
  for (let c0 = 0; c0 < largeur; c0++) {
    let masque = 0
    for (let c = c0; c < largeur && manqueC[c] >= 1 && manqueC[c] <= MANQUE_PLAN; c++) {
      masque |= 1 << c
      ajouter(rangees.map((r) => masque & ~r), c - c0 + 1)
    }
  }
  const liste = []
  for (const poses of pavages) {
    const jeu = jouer(rangees, poses, dim)
    if (jeu && jeu.effaces >= seuil) liste.push(jeu)
  }
  return liste
}

// --- Les emboîtements : épouser un creux ----------------------------------------------------

// Les pièces de EMBOITEMENT_CASES_MIN cases ou plus qui épousent un creux de ces rangées : [{ id, l, k, cases, ouverts }], avec
// `ouverts` le nombre de côtés de la pièce qui touchent une case libre (au plus EMBOITEMENT_OUVERTS_MAX). Les bords de la grille
// comptent comme des murs. Une pièce n'y figure qu'une fois, à sa place la plus fermée (à égalité la première).
export function emboitements(rangees, dim) {
  const { hauteur, largeur } = dim
  const liste = []
  for (const q of paveurs()) {
    if (q.cases < EMBOITEMENT_CASES_MIN) continue
    let meilleur = null
    for (let l = 0; l + q.hauteur <= hauteur; l++) {
      for (let k = 0; k + q.largeur <= largeur; k++) {
        if (!tientEn(rangees, q, l, k)) continue
        let ouverts = 0
        for (const b of q.bords) {
          const i = l + b.ligne
          const j = k + b.col
          if (i < 0 || j < 0 || i >= hauteur || j >= largeur || (rangees[i] & (1 << j)) !== 0) continue
          if (++ouverts > EMBOITEMENT_OUVERTS_MAX) break
        }
        if (ouverts > EMBOITEMENT_OUVERTS_MAX) continue
        if (meilleur === null || ouverts < meilleur.ouverts) meilleur = { id: q.id, l, k, cases: q.cases, ouverts }
      }
    }
    if (meilleur) liste.push(meilleur)
  }
  return liste
}

// La grille une fois l'emboîtement posé (sans autre effet que l'effacement éventuel).
export function poserEmboitement(rangees, e, dim) {
  return poserEn(rangees, infos(e.id), e.l, e.k, dim.plein)
}
