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
//   - Finir le tableau (BS81) : les suites d'une à trois pièces qui vident la grille en entier, la main du joueur comprise. La
//     recherche regarde la grille comme un joueur : chaque case occupée part avec sa ligne ou sa colonne, il faut donc combler ce
//     qui manque à l'une des deux, dans le sens exact que ce creux demande.
//
// Rien ici ne touche au hasard : les mêmes rangées donnent toujours les mêmes plans.

import { CATALOGUE, disponible } from './pieces.js'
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

// --- Finir le tableau : vider la grille en quelques coups (BS81) ---------------------------------

// Coups d'une suite qui vide la grille, au plus (la main compte : deux ou trois coups, pas plus).
export const FINIR_COUPS = 3
// Une ligne (ou une colonne) à combler par une seule pièce n'a pas plus de cases libres que la plus longue pièce n'en met sur une
// rangée (la barre de 6) ; ces cases se touchent (chaque pièce du catalogue est d'un seul tenant sur chacune de ses rangées).
export const FINIR_MANQUE_MAX = 6
// Cases de la plus grosse pièce du catalogue (le carré de 4) : une pose qui vide la grille n'en comble pas davantage.
export const FINIR_CASES_MAX = 16
// Places de pièces essayées au plus par recherche (de quoi épuiser une grille sans jamais boucler) ; suites gardées au plus.
export const FINIR_BUDGET = 3_000
export const FINIR_SUITES_MAX = 24

// Les pièces qui sortent à ce niveau, en masques et avec leurs cases, et la table « forme des cases -> pièce » qui reconnaît une
// pièce d'après les cases à combler. Mémorisé par niveau.
const FINIR_PAR_NIVEAU = new Map()
function piecesDeFinir(niveau) {
  let t = FINIR_PAR_NIVEAU.get(niveau)
  if (!t) {
    const liste = CATALOGUE.filter((p) => disponible(p.id, niveau)).map((p) => ({ ...infos(p.id), cases: p.cases }))
    t = { liste, parForme: new Map(liste.map((q) => [formeDes(q.cases), q.id])) }
    FINIR_PAR_NIVEAU.set(niveau, t)
  }
  return t
}

// La clé d'un ensemble de cases { ligne, col }, ramené au coin haut gauche.
function formeDes(cases) {
  const l0 = Math.min(...cases.map((c) => c.ligne))
  const c0 = Math.min(...cases.map((c) => c.col))
  return cases.map((c) => `${c.ligne - l0},${c.col - c0}`).sort().join(' ')
}

// Des cases libres (en bits) qui se touchent, de 1 à FINIR_MANQUE_MAX : une seule pièce les comble sur cette rangée.
function blocUnique(m) {
  const n = nombreDeBits(m)
  return n >= 1 && n <= FINIR_MANQUE_MAX && m === (m & -m) * ((1 << n) - 1)
}

// Les poses d'une seule pièce qui vident cette grille : [{ id, l, k }]. Une pose vide la grille quand tout ce qui s'y trouve, la
// pièce comprise, part avec une ligne ou une colonne pleine : pour chaque case occupée, on choisit la ligne ou la colonne qui
// l'emporte, et ce qui manque à ces lignes et colonnes est la pièce (si le catalogue du niveau en a une de cette forme).
export function finisseursUniques(rangees, dim, niveau, depasse = null) {
  const { hauteur, largeur, plein } = dim
  // Le plus souvent la réponse est non, et dès la première case occupée : ni sa ligne ni sa colonne ne tient d'une pièce.
  let i0 = 0
  while (i0 < hauteur && rangees[i0] === 0) i0++
  if (i0 === hauteur) return []
  const j0 = rang(rangees[i0] & -rangees[i0])
  if (nombreDeBits(plein & ~rangees[i0]) > FINIR_MANQUE_MAX) {
    let manque = 0
    for (let r = 0; r < hauteur; r++) if (!(rangees[r] & (1 << j0))) manque++
    if (manque > FINIR_MANQUE_MAX) return []
  }
  const { parForme } = piecesDeFinir(niveau)
  const trouves = []
  const vus = new Set()
  // Les cases à combler, par rangée.
  const ajout = Array(hauteur).fill(0)
  let pas = 0
  let coupe = false
  const rec = (lignes, colonnes, cases) => {
    // L'échéance de la recherche (BS85, scenario.js : creerEcheance) : passée, on rend ce qu'on a trouvé.
    if (coupe) return
    if (depasse !== null && (++pas & 255) === 0 && depasse()) { coupe = true; return }
    // La première case occupée que ni une ligne ni une colonne choisie n'emporte.
    let i = -1
    let j = -1
    for (let r = 0; r < hauteur; r++) {
      if (lignes & (1 << r)) continue
      const m = rangees[r] & ~colonnes
      if (m !== 0) { i = r; j = rang(m & -m); break }
    }
    if (i < 0) {
      if (cases === 0) return
      const liste = []
      for (let r = 0; r < hauteur; r++) for (let c = 0; c < largeur; c++) if (ajout[r] & (1 << c)) liste.push({ ligne: r, col: c })
      const id = parForme.get(formeDes(liste))
      if (id === undefined) return
      const l = Math.min(...liste.map((x) => x.ligne))
      const k = Math.min(...liste.map((x) => x.col))
      const cle = `${id}@${l},${k}`
      if (!vus.has(cle)) { vus.add(cle); trouves.push({ id, l, k }) }
      return
    }
    // La ligne i l'emporte : on y comble ce qui manque.
    const manqueL = plein & ~rangees[i]
    if (blocUnique(manqueL)) {
      const avant = ajout[i]
      const neuves = nombreDeBits(manqueL & ~avant)
      if (cases + neuves <= FINIR_CASES_MAX) {
        ajout[i] |= manqueL
        rec(lignes | (1 << i), colonnes, cases + neuves)
        ajout[i] = avant
      }
    }
    // La colonne j l'emporte.
    let manqueC = 0
    for (let r = 0; r < hauteur; r++) if (!(rangees[r] & (1 << j))) manqueC |= 1 << r
    if (blocUnique(manqueC)) {
      let neuves = 0
      for (let r = 0; r < hauteur; r++) if ((manqueC & (1 << r)) && !(ajout[r] & (1 << j))) neuves++
      if (cases + neuves <= FINIR_CASES_MAX) {
        const avant = ajout.slice()
        for (let r = 0; r < hauteur; r++) if (manqueC & (1 << r)) ajout[r] |= 1 << j
        rec(lignes, colonnes | (1 << j), cases + neuves)
        for (let r = 0; r < hauteur; r++) ajout[r] = avant[r]
      }
    }
  }
  if (rangees.some((r) => r !== 0)) rec(0, 0, 0)
  return trouves
}

// Les suites d'au plus `coups` pièces du catalogue du niveau qui vident la grille, posées dans l'ordre : [{ poses: [{ id, l, k }] }].
// La première case occupée part avec sa ligne ou sa colonne : la pose suivante comble la première case qui manque à l'une des deux
// (toutes les pièces et tous les sens qui la couvrent), jusqu'au dernier coup, qui vide la grille d'un coup (finisseursUniques). Les
// suites sont rendues dans l'ordre de la recherche, au plus FINIR_SUITES_MAX, une par jeu de pièces ; une grille déjà vide n'a
// rien à finir.
export function suitesQuiVident(rangees, dim, { niveau, coups = FINIR_COUPS, budget = FINIR_BUDGET, echeance = null } = {}) {
  // La même grille revient (le bonus changer répété, la main puis la liste des pièces utiles) : la recherche ne se refait pas.
  const cle = `${niveau}|${coups}|${budget}|${rangees.join(',')}`
  let suites = SUITES_VUES.get(cle)
  if (!suites) {
    suites = chercherSuites(rangees, dim, niveau, coups, budget, echeance)
    // Une recherche coupée par l'échéance (BS85) n'est pas gardée : elle ne dépend plus du jeu seul, la prochaine fois elle ira plus loin.
    if (echeance === null || !echeance()) {
      if (SUITES_VUES.size >= FINIR_MEMO_MAX) SUITES_VUES.clear()
      SUITES_VUES.set(cle, suites)
    }
  }
  return suites
}
const SUITES_VUES = new Map()
export const FINIR_MEMO_MAX = 64

function chercherSuites(rangees, dim, niveau, coups, budget, depasse = null) {
  const { hauteur, largeur, plein } = dim
  if (rangees.every((r) => r === 0)) return []
  const { liste } = piecesDeFinir(niveau)
  // Les places { p, l, k } de pièces qui couvrent la case (r0, c0) et tiennent dans la grille vide, mémorisées par case.
  const couvrant = new Map()
  const placesCouvrant = (r0, c0) => {
    const cle = r0 * 32 + c0
    let places = couvrant.get(cle)
    if (!places) {
      places = []
      for (const p of liste) {
        for (const c of p.cases) {
          const l = r0 - c.ligne
          const k = c0 - c.col
          if (l >= 0 && k >= 0 && l + p.hauteur <= hauteur && k + p.largeur <= largeur) places.push({ p, l, k })
        }
      }
      couvrant.set(cle, places)
    }
    return places
  }
  const suites = []
  const vues = new Set()
  const perdus = new Set()
  let reste = budget
  let descentes = 0
  let coupe = false
  const ajouter = (poses) => {
    const cle = poses.map((x) => x.id).sort().join(' ')
    if (vues.has(cle)) return
    vues.add(cle)
    suites.push({ poses })
  }
  const rec = (g, restants, poses) => {
    // L'échéance passée (BS85) : plus de budget, la recherche rend les suites déjà trouvées.
    if (coupe) return
    if (depasse !== null && (++descentes & 15) === 0 && depasse()) { coupe = true; reste = 0; return }
    // La grille est vidée avant le dernier coup permis : la suite est finie.
    if (g.every((r) => r === 0)) { if (poses.length > 0) ajouter(poses); return }
    if (restants === 1) {
      for (const u of finisseursUniques(g, dim, niveau, depasse)) ajouter(poses.concat(u))
      return
    }
    // Un jeu de pièces de moins, depuis cette grille, qui n'a rien donné : inutile de le refaire.
    const cle = `${restants}|${g.join(',')}`
    if (perdus.has(cle)) return
    const avant = suites.length
    let i0 = 0
    while (g[i0] === 0) i0++
    const j0 = rang(g[i0] & -g[i0])
    // Les cases trop chargées pour les coups qui restent après celui-ci : leur ligne et leur colonne ont toutes deux plus de cases libres
    // que FINIR_MANQUE_MAX fois les coups d'après. La pose d'aujourd'hui doit toucher la ligne ou la colonne de chacune, sans quoi
    // aucune suite ne finit (une pose ne comble que les lignes et colonnes qu'elle traverse).
    const manqueC = Array(largeur).fill(hauteur)
    for (let r = 0; r < hauteur; r++) for (let m = g[r]; m !== 0; m &= m - 1) manqueC[rang(m & -m)]--
    const lourdes = []
    const seuil = FINIR_MANQUE_MAX * (restants - 1)
    for (let r = 0; r < hauteur; r++) {
      const ml = largeur - nombreDeBits(g[r])
      for (let m = g[r]; m !== 0; m &= m - 1) {
        const c = rang(m & -m)
        if (ml > seuil && manqueC[c] > seuil) lourdes.push(r * 32 + c)
      }
    }
    // Ce qu'il faut combler pour vider la première case occupée : sa ligne, ou sa colonne ; la moins creuse d'abord (une recherche qui
    // s'épuise sur la plus creuse ne manque pas la suite courte de l'autre).
    const manqueLigne = plein & ~g[i0]
    let manqueColonne = 0
    for (let r = 0; r < hauteur; r++) if (!(g[r] & (1 << j0))) manqueColonne |= 1 << r
    const cibles = [
      { n: nombreDeBits(manqueLigne), r0: i0, c0: rang(manqueLigne & -manqueLigne) },
      { n: nombreDeBits(manqueColonne), r0: rang(manqueColonne & -manqueColonne), c0: j0 },
    ].sort((a, b) => a.n - b.n)
    for (const { n, r0, c0 } of cibles) {
      if (n < 1 || n > FINIR_MANQUE_MAX * restants) continue
      for (const { p, l, k } of placesCouvrant(r0, c0)) {
        let touche = true
        for (let x = 0; x < lourdes.length && touche; x++) {
          const r = lourdes[x] >> 5
          const c = lourdes[x] & 31
          if ((r < l || r >= l + p.hauteur) && (c < k || c >= k + p.largeur)) touche = false
        }
        if (!touche || !tientEn(g, p, l, k)) continue
        if (--reste < 0 || suites.length >= FINIR_SUITES_MAX) return
        rec(poserEn(g, p, l, k, plein), restants - 1, poses.concat({ id: p.id, l, k }))
      }
    }
    if (suites.length === avant && reste > 0) perdus.add(cle)
  }
  // Les suites courtes d'abord : une recherche plus profonde ne prive pas les plus courtes de ce qu'elle dépense.
  for (let profondeur = 1; profondeur <= Math.max(1, coups) && suites.length < FINIR_SUITES_MAX && reste > 0; profondeur++) rec(rangees, profondeur, [])
  return suites
}

// Les suites qui vident la grille, de la meilleure à la moins bonne pour une main qui a déjà les pièces `main` :
// [{ poses: [{ id, l, k, effaces, gain, cases, points }], neuves: [id], effaces, points }] avec `neuves` les pièces à donner en plus
// de la main pour jouer la suite, `points` ceux de la suite jouée dans son ordre. D'abord le moins de coups (le tableau se finit au
// plus vite), puis le plus de points, puis le moins de pièces à donner.
export function finir(rangees, dim, { main = [], niveau, coups = FINIR_COUPS, budget, echeance = null } = {}) {
  const liste = []
  for (const { poses } of suitesQuiVident(rangees, dim, { niveau, coups, budget, echeance })) {
    const jouees = []
    let g = rangees
    let points = 0
    let effaces = 0
    for (const { id, l, k } of poses) {
      const c = compter(g, infos(id), CATALOGUE.find((x) => x.id === id).cases.length, l, k, dim)
      jouees.push({ id, l, k, effaces: c.effaces, gain: c.gain, cases: c.cases, points: c.points })
      points += c.points
      effaces += c.effaces
      g = c.grille
    }
    const reste = main.slice()
    const neuves = []
    for (const { id } of poses) {
      const i = reste.indexOf(id)
      if (i >= 0) reste.splice(i, 1)
      else neuves.push(id)
    }
    liste.push({ poses: jouees, neuves, effaces, points })
  }
  return liste.sort((a, b) => a.poses.length - b.poses.length || b.points - a.points || a.neuves.length - b.neuves.length)
}
