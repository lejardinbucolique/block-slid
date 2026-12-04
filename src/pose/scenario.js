// Scénario de block-pose (BS63) : à tous les niveaux, le tirage imagine, à partir de la grille, une suite de
// pièces qui la vide en entier. Le joueur qui voit comment finir y arrive ; la difficulté vient de la réflexion
// qu'il faut (voir loin), non du hasard du tirage : une solution existe toujours. Le niveau règle la longueur et
// la complexité du scénario : court et évident au niveau 1 (les pièces prolongent les bouts de ligne que la grille
// contient), long et tortueux au niveau 10 (la grille entière, des pièces mêlées, peu qui s'effacent en route).
//
// Un scénario est une suite de poses `{ id, l, k }` (la pièce `id`, son coin haut gauche en ligne l, colonne k)
// qui, rejouée dans l'ordre sur la grille, la laisse vide (rejouer). C'est le témoin : les pièces d'une main sont
// des pièces du scénario, dans l'ordre où elles sont données, trois par trois ; le joueur les pose où il veut, et
// si sa pose s'écarte du témoin le scénario est refait depuis la grille réelle (moteur.js).
//
// Méthode : paver plutôt que chercher. Vider la grille, c'est compléter des lignes ou des colonnes : une phase choisit
// des lignes (ou des colonnes) à compléter et les paye en pièces ; aucune autre case que celles de ces lignes n'est
// touchée, si bien que toute pièce de la phase peut se poser dans n'importe quel ordre sans rien gêner, et que les
// lignes complétées s'effacent sans reprendre une case posée plus tôt. Les phases se suivent : d'abord les lignes qui
// couvrent ce que la grille contient (puis les colonnes qui couvrent ce qu'elles laissent, ou l'inverse), puis, jusqu'à
// la longueur du niveau (COUVERTURES), d'autres lignes sur la grille vidée. Chaque phase est payée par un pavage : la
// première case non couverte reçoit une pièce tirée au hasard selon la table de poids du niveau (et sa taille, TAILLES),
// jusqu'à tout couvrir (le bloc d'une case tient toujours : le pavage n'échoue jamais). Les pièces d'une phase arrivent
// dans un ordre plus ou moins mêlé (ETALEMENTS).
//
// Les pièges. Un pavage donne beaucoup de scénarios (autant d'ordres d'arrivée) ; on en construit plusieurs (RECHERCHES)
// et l'on garde celui que le niveau vise (PIEGES) : le plus sûr au niveau 1, le plus piégeux au niveau 10, d'après la
// fragilité de ce qu'on voit (la main puis l'aperçu) pour un joueur qui ne suit pas le scénario (tirage-garanti.js :
// fragilite). Le scénario vide toujours la grille : seul ce qu'il montre en premier change.
//
// Tout le hasard vient de `aleatoire()`.

import { CATALOGUE, piece } from './pieces.js'
import { poidsDesPieces, couvertureDuNiveau, etalementDuNiveau, grosDuNiveau, piegeDuNiveau, gloutonDuNiveau, hostiliteDuNiveau, tailleDuNiveau, rechercheDuNiveau, bandesDuNiveau, grosCoupDuNiveau, planDuNiveau, emboitementDuNiveau, finirDuNiveau, partDeForme, avecVariete, GROS_COUPS_MAX } from './niveaux.js'
import { infos, versMasques, poserEn, nombreDeBits, rang, tientEn } from './masques.js'
import { fragilite, manques, effacements } from './tirage-garanti.js'
import { coupsSimples, plans, emboitements, poserEmboitement, finir } from './emboitement.js'

// Une pièce qui isole une case libre (aucun voisin libre) pèse ce facteur de moins, par case isolée : elle condamne
// un bloc d'une case.
export const ISOLEE = 0.04
// Une pièce de une ou deux cases (le bloc, la barre de 2) pèse ce facteur de moins : elles bouchent les trous, on ne
// s'en sert que quand rien d'autre ne tient.
export const PETITES = 0.1
// Les lignes d'une même phase se touchent d'autant plus que le niveau est haut : le poids d'une option est
// exp(BANDE * rang du niveau * nombre de paires de lignes voisines). Une bande épaisse se pave de grosses pièces, des
// lignes éparses seulement de petites.
export const BANDE = 3
// Points d'une case effacée, fois le nombre de lignes et colonnes effacées d'un coup (comme reglages.js : pointsParCaseEffacee).
const POINTS_EFFACES = 10
// Écart de fragilité qu'on accepte pour s'arrêter de chercher (elle se mesure sur ESSAIS_FRAGILITE parties d'essai).
export const TOLERANCE_PIEGE = 0.06

// --- Pièces : ancrage et transposée --------------------------------------------------

// Chaque pièce se pose par sa première case (la plus haute, puis la plus à gauche) : `ancre` est sa colonne.
let PAVEURS = null
const paveurs = () => (PAVEURS ??= CATALOGUE.map((p) => {
  const i = infos(p.id)
  return { ...i, cases: p.cases.length, ancre: p.cases[0].col }
}))

// La transposée d'une pièce (lignes et colonnes échangées) est une pièce du catalogue : les formes y sont
// avec leur symétrique (L et J, S et Z).
let TRANSPOSEES = null
function transposee(id) {
  if (!TRANSPOSEES) {
    const cle = (cases) => cases.map((c) => `${c.ligne},${c.col}`).join(' ')
    const parCle = new Map(CATALOGUE.map((p) => [cle(p.cases), p.id]))
    TRANSPOSEES = new Map(CATALOGUE.map((p) => {
      const t = p.cases.map((c) => ({ ligne: c.col, col: c.ligne })).sort((a, b) => a.ligne - b.ligne || a.col - b.col)
      const autre = parCle.get(cle(t))
      if (!autre) throw new Error(`transposée de ${p.id} absente du catalogue`)
      return [p.id, autre]
    }))
  }
  return TRANSPOSEES.get(id)
}

// Les rangées d'une zone, transposées : le bit r de la rangée c est le bit c de la rangée r.
function transposer(zone, largeur) {
  const t = Array(largeur).fill(0)
  for (let r = 0; r < zone.length; r++) for (let c = 0; c < largeur; c++) if (zone[r] & (1 << c)) t[c] |= 1 << r
  return t
}

// --- Rejouer ----------------------------------------------------------------------------

// Les rangées après avoir posé la suite dans l'ordre, lignes et colonnes pleines effacées après chaque pose ;
// null si une pièce ne tient pas à sa place.
export function rejouer(rangees, suite, dim) {
  let g = rangees
  for (const { id, l, k } of suite) {
    const p = infos(id)
    if (l < 0 || k < 0 || l + p.hauteur > dim.hauteur || k + p.largeur > dim.largeur || !tientEn(g, p, l, k)) return null
    g = poserEn(g, p, l, k, dim.plein)
  }
  return g
}

// La suite, rejouée sur ces rangées, les vide-t-elle ?
export const videApres = (rangees, suite, dim) => {
  const fin = rejouer(rangees, suite, dim)
  return fin !== null && fin.every((r) => r === 0)
}

// --- Pavage -----------------------------------------------------------------------------

// Couvre les cases de `zone` (rangées de masques) de pièces posées dans la zone, la première case non couverte
// (ligne par ligne) recevant à chaque fois une pièce tirée selon `poids` (id -> poids) fois sa taille puissance
// `taille`. Rend les poses dans l'ordre du pavage.
function paver(zone, poids, taille, dim, aleatoire) {
  const { hauteur, largeur } = dim
  const reste = zone.slice()
  const poses = []
  const candidats = []
  for (let r = 0; r < hauteur; r++) {
    while (reste[r] !== 0) {
      const c = rang(reste[r] & -reste[r])
      candidats.length = 0
      let total = 0
      for (const q of paveurs()) {
        const k = c - q.ancre
        if (k < 0 || k + q.largeur > largeur || r + q.hauteur > hauteur) continue
        let tient = true
        for (let i = 0; i < q.hauteur; i++) if ((q.lignes[i] << k) & ~reste[r + i]) { tient = false; break }
        if (!tient) continue
        let w = (poids.get(q.id) ?? 0) * q.cases ** taille * (q.cases <= 2 ? PETITES : 1)
        if (w <= 0) continue
        // Une pièce qui isole une case libre condamne un bloc d'une case : on l'évite.
        const rangee = (i) => (i >= r && i < r + q.hauteur ? reste[i] & ~(q.lignes[i - r] << k) : reste[i])
        const libre = (i, j) => i >= 0 && i < hauteur && j >= 0 && j < largeur && (rangee(i) & (1 << j)) !== 0
        for (const b of q.bords) {
          const br = r + b.ligne
          const bc = k + b.col
          if (!libre(br, bc)) continue
          if (!libre(br - 1, bc) && !libre(br + 1, bc) && !libre(br, bc - 1) && !libre(br, bc + 1)) w *= ISOLEE
        }
        candidats.push({ q, k, w })
        total += w
      }
      // Le bloc d'une case tient toujours ; sans poids (jamais avec les tables du jeu), il se pose.
      let choix = candidats[candidats.length - 1]
      if (candidats.length === 0) choix = { q: infos('bloc.0'), k: c }
      else {
        let x = aleatoire() * total
        for (const cand of candidats) if ((x -= cand.w) < 0) { choix = cand; break }
      }
      for (let i = 0; i < choix.q.hauteur; i++) reste[r + i] &= ~(choix.q.lignes[i] << choix.k)
      poses.push({ id: choix.q.id, l: r, k: choix.k })
    }
  }
  return poses
}

// Les poses qui couvrent `zone` ; si `colonnes`, la zone est lue colonne par colonne (les colonnes se
// complètent l'une après l'autre) : on pave sa transposée avec les pièces transposées.
function paverPhase(zone, colonnes, poids, taille, dim, aleatoire) {
  if (!colonnes) return paver(zone, poids, taille, dim, aleatoire)
  const t = { hauteur: dim.largeur, largeur: dim.hauteur }
  const poidsT = new Map([...poids].map(([id, w]) => [transposee(id), w]))
  return paver(transposer(zone, dim.largeur), poidsT, taille, t, aleatoire).map(({ id, l, k }) => ({ id: transposee(id), l: k, k: l }))
}

// --- Phases -----------------------------------------------------------------------------

// Une phase complète des lignes ou des colonnes : { colonnes, lignes: masque des lignes (ou des colonnes) }.
// Ce que la phase fait de la grille, en supposant qu'elle aboutit : les cases à couvrir (zone) et la grille
// laissée.
function effetPhase(rangees, { colonnes, lignes }, dim) {
  const { hauteur, plein } = dim
  const zone = Array(hauteur).fill(0)
  const apres = rangees.slice()
  if (!colonnes) {
    for (let r = 0; r < hauteur; r++) if (lignes & (1 << r)) { zone[r] = plein & ~rangees[r]; apres[r] = 0 }
  } else {
    for (let r = 0; r < hauteur; r++) { zone[r] = lignes & ~rangees[r]; apres[r] = rangees[r] & ~lignes }
  }
  return { zone, apres }
}

// Les sous-ensembles de lignes (ou de colonnes) à compléter d'abord, puis ce que cela laisse à couvrir de l'autre
// sens : les options qui vident la grille en deux phases (dont une peut être vide), avec leur coût en cases à poser.
function options(rangees, dim) {
  const { hauteur, largeur } = dim
  const trouvees = []
  // Les rangées occupées de chaque colonne, en bits de rangées.
  const occupees = Array(largeur).fill(0)
  for (let r = 0; r < hauteur; r++) for (let c = 0; c < largeur; c++) if (rangees[r] & (1 << c)) occupees[c] |= 1 << r
  const libresL = rangees.map((r) => largeur - nombreDeBits(r))
  const somme = new Int32Array(1 << hauteur)
  // Lignes d'abord : le sous-ensemble R de lignes ; les colonnes couvrent ce qui reste hors de R, après l'effacement de R :
  // une colonne a alors toutes ses cases libres dans R, et celles de ses cases hors de R qui le sont.
  for (let R = 0; R < 1 << hauteur; R++) {
    if (R !== 0) somme[R] = somme[R & (R - 1)] + libresL[rang(R & -R)]
    let cases = somme[R]
    let reste = 0
    for (let r = 0; r < hauteur; r++) if (!(R & (1 << r))) reste |= rangees[r]
    for (let c = 0; c < largeur; c++) if (reste & (1 << c)) cases += hauteur - nombreDeBits(occupees[c] & ~R)
    trouvees.push({ colonnesDabord: false, premier: R, second: reste, cases })
  }
  // Colonnes d'abord : le sous-ensemble C de colonnes ; les lignes couvrent ce qui reste hors de C.
  const libresC = occupees.map((o) => hauteur - nombreDeBits(o))
  const sommeC = new Int32Array(1 << largeur)
  for (let C = 0; C < 1 << largeur; C++) {
    if (C !== 0) sommeC[C] = sommeC[C & (C - 1)] + libresC[rang(C & -C)]
    let cases = sommeC[C]
    let lignesCouvrir = 0
    for (let r = 0; r < hauteur; r++) {
      const reste = rangees[r] & ~C
      if (reste === 0) continue
      lignesCouvrir |= 1 << r
      cases += largeur - nombreDeBits(reste)
    }
    trouvees.push({ colonnesDabord: true, premier: C, second: lignesCouvrir, cases })
  }
  return trouvees
}

// Les phases d'une option, sans les phases vides.
function phasesDe(o) {
  const liste = []
  if (o.premier !== 0) liste.push({ colonnes: o.colonnesDabord, lignes: o.premier })
  if (o.second !== 0) liste.push({ colonnes: !o.colonnesDabord, lignes: o.second })
  return liste
}

// L'ordre où les pièces d'une phase arrivent. L'étalement (de 0 à 1) : à 0, dans l'ordre du pavage, les lignes se
// complètent l'une après l'autre ; plus il est grand, plus les pièces sont mêlées (la clé de chacune est tirée au
// hasard sur toute la phase) et plus les lignes se complètent tard. `gros` : les grosses pièces passent d'autant plus devant
// (la clé de chacune baisse de gros fois sa taille sur 16, fois le nombre de pièces). Une pièce qui vide la grille avant la fin de la
// phase est reculée : la grille ne se vide qu'une fois par phase, à son dernier coup (un joueur qui complète une
// ligne sur une grille vide la vide aussitôt, et gagne le bonus d'une grille vidée).
function ordonner(depart, poses, etalement, gros, dim, aleatoire) {
  const n = poses.length
  if (n < 2) return poses
  const cles = poses.map(({ id }, i) => i + etalement * (aleatoire() - 0.5) * 2 * n - gros * n * infos(id).lignes.reduce((t, m) => t + nombreDeBits(m), 0) / 16)
  const restantes = poses.map((_, i) => i).sort((a, b) => cles[a] - cles[b])
  const ordre = []
  let g = depart
  while (restantes.length > 0) {
    let choix = 0
    if (restantes.length > 1) {
      const i = restantes.findIndex((j) => {
        const { id, l, k } = poses[j]
        return poserEn(g, infos(id), l, k, dim.plein).some((r) => r !== 0)
      })
      if (i >= 0) choix = i
    }
    const j = restantes.splice(choix, 1)[0]
    const { id, l, k } = poses[j]
    g = poserEn(g, infos(id), l, k, dim.plein)
    ordre.push(poses[j])
  }
  return ordre
}

// --- Le scénario ------------------------------------------------------------------------

// Des suites de poses qui vident `rangees`, une à une : `pavages` pavages, chacun dans `ordres` ordres d'arrivée différents ;
// moins si certains ne vident pas la grille (jamais avec des grilles que le jeu rend, aux effacements imprévus près). Chacune
// pose `couverture` (la part de la grille ; défaut : celle du niveau) de cases, au moins ce qu'il faut pour vider la grille.
export function* candidatsDepuis({ rangees, dim, niveau, aleatoire, pavages, ordres, couverture = couvertureDuNiveau(niveau) }) {
  if (pavages === undefined || ordres === undefined) [pavages = 1, ordres = 1] = rechercheDuNiveau(niveau)
  const poidsTable = new Map(poidsDesPieces(niveau).map((q) => [q.id, q.poids]))
  const etalement = etalementDuNiveau(niveau)
  const gros = grosDuNiveau(niveau)
  const taille = tailleDuNiveau(niveau)
  const rangNiveau = bandesDuNiveau(niveau)

  // Ce qu'il faut au moins pour vider la grille, puis les options qui s'approchent de la longueur voulue.
  const toutes = options(rangees, dim)
  const minimum = Math.min(...toutes.map((o) => o.cases))
  const cible = Math.max(Math.round(couverture * dim.hauteur * dim.largeur), minimum)
  let meilleur = Infinity
  for (const o of toutes) meilleur = Math.min(meilleur, Math.abs(o.cases - cible))
  const proches = toutes.filter((o) => Math.abs(o.cases - cible) <= meilleur + 1)
  const contigues = (x) => nombreDeBits(x & (x >> 1))
  const poidsOptions = proches.map((o) => Math.exp(BANDE * rangNiveau * (contigues(o.premier) + contigues(o.second))))
  const totalOptions = poidsOptions.reduce((s, w) => s + w, 0)
  const tirerOption = () => {
    let x = aleatoire() * totalOptions
    for (let i = 0; i < proches.length; i++) if ((x -= poidsOptions[i]) < 0) return proches[i]
    return proches[proches.length - 1]
  }

  let trouvees = 0
  for (let essai = 0; essai < pavages; essai++) {
    const o = tirerOption()
    let grille = rangees
    const phases = phasesDe(o)
    let cases = o.cases
    // Plus court que voulu de plus d'une demi-ligne : des lignes (ou des colonnes) de plus sur la grille vidée, en une phase,
    // à la suite l'une de l'autre au niveau haut (une bande), au hasard plus bas.
    const colonnesExtra = aleatoire() < 0.5
    const longueurExtra = colonnesExtra ? dim.hauteur : dim.largeur
    if (cible - cases > longueurExtra / 2) {
      const colonnes = colonnesExtra
      const total = colonnes ? dim.largeur : dim.hauteur
      const longueur = longueurExtra
      const n = Math.min(Math.max(1, Math.round((cible - cases) / longueur)), total)
      let lignes = 0
      const bande = aleatoire() < rangNiveau
      const debut = Math.floor(aleatoire() * (total - n + 1))
      for (let m = 0; m < n; m++) {
        let i = debut + m
        if (!bande) do { i = Math.floor(aleatoire() * total) } while (lignes & (1 << i))
        lignes |= 1 << i
      }
      phases.push({ colonnes, lignes })
      cases += n * longueur
    }
    const etapes = []
    for (const phase of phases) {
      const { zone, apres } = effetPhase(grille, phase, dim)
      etapes.push({ avant: grille, poses: paverPhase(zone, phase.colonnes, poidsTable, taille, dim, aleatoire) })
      grille = apres
    }
    for (let m = 0; m < ordres; m++) {
      const suite = etapes.flatMap(({ avant, poses }) => ordonner(avant, poses, etalement, gros, dim, aleatoire))
      if (videApres(rangees, suite, dim)) { trouvees++; yield suite }
    }
  }
  // Aucun pavage n'a vidé la grille (une colonne complétée en route a repris des cases posées : des grilles très pleines) :
  // le scénario de secours, sûr à défaut d'être court.
  if (trouvees === 0) {
    const sauvetage = secours(rangees, dim)
    if (sauvetage !== null) yield sauvetage
  }
}

// Un scénario de secours, qui ne dépend d'aucun pavage : la rangée à qui il manque le moins de cases est complétée de barres couchées
// (la plus longue qui tient d'abord), puis la suivante, sur la grille jouée pose après pose. null si une grille s'obstine à ne pas se vider.
function secours(rangees, dim) {
  const { hauteur, largeur, plein } = dim
  const couchees = ['barre5.0', 'barre4.0', 'barre3.0', 'barre2.0', 'bloc.0'].map(infos)
  let g = rangees
  const suite = []
  for (let n = 0; n < 4 * hauteur * largeur; n++) {
    let r = -1
    let manque = Infinity
    for (let i = 0; i < hauteur; i++) {
      if (g[i] !== 0 && largeur - nombreDeBits(g[i]) < manque) { r = i; manque = largeur - nombreDeBits(g[i]) }
    }
    if (r < 0) return suite
    const libres = ~g[r] & plein
    const c = rang(libres & -libres)
    const p = couchees.find((q) => c + q.largeur <= largeur && tientEn(g, q, r, c))
    suite.push({ id: p.id, l: r, k: c })
    g = poserEn(g, p, r, c, plein)
  }
  return null
}

// Un scénario qui vide `rangees` (le premier des candidats), ou null.
export function scenarioDepuis(contexte) {
  for (const suite of candidatsDepuis({ ...contexte, pavages: 1, ordres: 1 })) return suite
  return null
}

// --- Les pièces en main : leur place sur la grille ---------------------------------------

// Poses essayées au plus pour placer la main ; au-delà la recherche est dite épuisée et le tirage d'avant le
// scénario (tirage-garanti.js) prend le relais.
export const BUDGET_PLACEMENT = 60_000
export const BUDGET_AUTRES_PLACEMENTS = 6_000
// Façons différentes de placer la main, dont on garde le meilleur scénario.
export const PLACEMENTS = 3

// Une échéance (BS85) : `depasse()` dit si `ms` millisecondes se sont écoulées depuis maintenant ; null sans limite (`ms` absent ou nul).
// Sur l'appareil, les recherches du fil principal en reçoivent une (reglages.js : REGLAGES_EN_JEU) : un téléphone lent y passait des
// secondes, la page figée, jusqu'à ce que le système la dise « ne répond pas ». Une recherche qui la dépasse s'arrête comme si son budget
// était épuisé : le tirage d'avant le scénario prend le relais. Sans échéance, la recherche ne dépend que de son budget, donc du jeu seul.
export function creerEcheance(ms, horloge = () => performance.now()) {
  if (!(ms > 0)) return null
  const fin = horloge() + ms
  return () => horloge() >= fin
}

// Une place pour chacune des pièces `ids` (dans un ordre libre, lignes et colonnes pleines effacées entre deux
// poses) : { poses: [{ id, l, k }], arrivee } dans l'ordre où elles se posent ; null s'il n'y en a pas ; { epuise }
// si le budget est dépassé avant de conclure. `conseils` : des places { id, l, k } à essayer d'abord (le témoin du
// scénario d'avant), dans l'ordre où il les posait ; sans conseil, le départ est tiré au hasard pour que deux
// recherches donnent des places différentes. `depasse` : l'échéance de la recherche (creerEcheance), qui la déclare épuisée quand le
// temps est écoulé, vérifiée toutes les 64 descentes.
export function placerMain(rangees, ids, dim, aleatoire, conseils = [], budget = BUDGET_PLACEMENT, depasse = null) {
  const { hauteur, largeur, plein } = dim
  const pieces = ids.map(infos)
  let reste = budget
  let epuise = false
  let descentes = 0
  const perdus = new Set()
  const libres = conseils.slice()
  const conseil = pieces.map((p) => {
    const i = libres.findIndex((c) => c.id === p.id)
    return i < 0 ? null : libres.splice(i, 1)[0]
  })

  // Les places conseillées d'abord, dans l'ordre des conseils.
  if (conseil.every(Boolean)) {
    let g = rangees
    const poses = []
    const ordre = pieces.map((_, i) => i).sort((a, b) => conseils.indexOf(conseil[a]) - conseils.indexOf(conseil[b]))
    let tient = true
    for (const i of ordre) {
      const { l, k } = conseil[i]
      const p = pieces[i]
      if (l < 0 || k < 0 || l + p.hauteur > hauteur || k + p.largeur > largeur || !tientEn(g, p, l, k)) { tient = false; break }
      g = poserEn(g, p, l, k, plein)
      poses.push({ id: p.id, l, k })
    }
    if (tient) return { poses, arrivee: g }
  }

  function descendre(grille, restantes, poses) {
    if (restantes.length === 0) return { poses, arrivee: grille }
    if (depasse !== null && (++descentes & 63) === 0 && depasse()) { epuise = true; return null }
    const cle = restantes.length < pieces.length ? `${restantes.join('')}|${grille.join(',')}` : null
    if (cle !== null && perdus.has(cle)) return null
    const decalage = Math.floor(aleatoire() * restantes.length)
    const essayees = new Set()
    for (let t = 0; t < restantes.length; t++) {
      const idx = restantes[(t + decalage) % restantes.length]
      const p = pieces[idx]
      if (essayees.has(p.id)) continue
      essayees.add(p.id)
      const rest = restantes.filter((x) => x !== idx)
      const colonnes = largeur - p.largeur + 1
      const total = (hauteur - p.hauteur + 1) * colonnes
      const debut = Math.floor(aleatoire() * total)
      // La place conseillée est essayée avant les autres.
      const c = conseil[idx]
      const ordre = c && c.l >= 0 && c.k >= 0 && c.l + p.hauteur <= hauteur && c.k < colonnes ? [c.l * colonnes + c.k] : []
      for (let u = 0; u < total; u++) ordre.push((debut + u) % total)
      for (const n of ordre) {
        const l = Math.floor(n / colonnes)
        const k = n % colonnes
        if (!tientEn(grille, p, l, k)) continue
        if (--reste < 0) { epuise = true; return null }
        const fin = descendre(poserEn(grille, p, l, k, plein), rest, poses.concat({ id: p.id, l, k }))
        if (fin) return fin
        if (epuise) return null
      }
    }
    if (cle !== null) perdus.add(cle)
    return null
  }

  const fin = descendre(rangees, pieces.map((_, i) => i), [])
  return fin ?? (epuise ? { epuise: true } : null)
}

// --- Les gros coups (BS67) ----------------------------------------------------------------

// Le coup qui rapporte le plus parmi les pièces `ids` sur ces rangées, tous les emplacements essayés : ce que la pose efface
// (cases disparues fois lignes et colonnes effacées d'un coup, la formule de reglages.js sans la série) ; à égalité la pièce
// de moins de cases, puis le premier dans l'ordre des pièces et des places. { id, l, k, effaces, gain, cases, points }, avec
// points le gain plus les cases posées, ou null si aucune pièce n'efface rien nulle part.
function meilleurCoup(rangees, ids, dim) {
  const { hauteur, largeur, plein } = dim
  const manque = manques(rangees, plein)
  let meilleur = null
  for (const id of ids) {
    const p = infos(id)
    const cases = piece(id).cases.length
    for (let l = 0; l + p.hauteur <= hauteur; l++) {
      for (let k = 0; k + p.largeur <= largeur; k++) {
        if (!tientEn(rangees, p, l, k)) continue
        let lignes = 0
        let colonnes = 0
        for (let r = 0; r < p.hauteur; r++) if (p.lignes[r] << k === manque.lignes[l + r]) lignes++
        for (let c = 0; c < p.largeur; c++) if (p.colonnes[c] << l === manque.colonnes[k + c]) colonnes++
        const effaces = lignes + colonnes
        if (effaces === 0) continue
        const gain = (lignes * largeur + colonnes * hauteur - lignes * colonnes) * POINTS_EFFACES * effaces
        // À gain égal, la pièce qui laisse le moins de cases sur la grille : la plus petite.
        if (meilleur === null || gain > meilleur.gain || (gain === meilleur.gain && cases < meilleur.cases)) meilleur = { id, l, k, effaces, gain, cases, points: cases + gain }
      }
    }
  }
  return meilleur
}

// Cases de plus qu'un coup peut poser, par rapport au plus net des coups de même gain, pour que la variété le préfère (voir variete).
export const ECART_CASES = 1

// La préférence de forme de deux coups qui rapportent autant (BS78) : aux niveaux 1 et 2, le coup qui sort le plus souvent des barres
// droites (la plus petite pièce qui finit une ligne) donnait à la main un air de répétition. Chaque coup tire une clé au sort sur la grille
// (un hachage de ses rangées et des pièces du coup, sans hasard : les mêmes rangées donnent toujours la même clé), pondérée par la part
// des formes du coup dans le mélange du niveau (niveaux.js : POIDS_FORMES_FACILES) : les formes que le niveau veut plus souvent
// l'emportent plus souvent, aucune n'est exclue. Hors de ces niveaux, 0 : le départage reste celui d'avant.
function variete(niveau, rangees, coup) {
  const parts = coup.poses.map((x) => partDeForme(niveau, piece(x.id).forme))
  if (parts.some((w) => w === null)) return 0
  const poids = Math.exp(parts.reduce((s, w) => s + Math.log(Math.max(w, 0.5)), 0) / parts.length)
  let h = 2166136261
  const texte = `${rangees}|${coup.poses.map((x) => `${x.id}@${x.l},${x.k}`).join(' ')}`
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619)
  const u = ((h >>> 0) + 1) / 4294967297
  return Math.log(u) / poids
}

// Le classement des coups de la grille (BS67, BS78) : pose `variete` sur chaque candidat { poses, gain, cases, petite } et rend
// `mieux(a, b)` (vrai si b vaut mieux que a). Le plus de points des cases effacées ; à égalité (BS78, niveaux 1 et 2) la forme que la
// variété du niveau préfère (voir variete), sinon la grille la plus nette (le moins de cases posées, comme BS67), puis les plus grosses
// pièces (la plus petite du plan la plus grande), puis le moins de pièces.
function preferer(candidats, g, niveau) {
  const cle = g.join(',')
  // Seuls les coups les plus simples de leur gain entrent dans le choix : ceux qui demandent le moins de pièces (une seule pièce qui finit
  // le coup ne cède pas la place à un plan de deux), et qui laissent la grille aussi nette (au plus ECART_CASES cases de plus) que le plus
  // net d'entre eux (une grosse pièce de plus sur une grille presque pleine ne laisse plus de place au reste de la main).
  const simple = new Map()
  const net = new Map()
  if (avecVariete(niveau)) {
    for (const c of candidats) simple.set(c.gain, Math.min(c.poses.length, simple.get(c.gain) ?? Infinity))
    for (const c of candidats) if (c.poses.length === simple.get(c.gain)) net.set(c.gain, Math.min(c.cases, net.get(c.gain) ?? Infinity))
  }
  for (const c of candidats) {
    const admis = c.poses.length === simple.get(c.gain) && c.cases <= net.get(c.gain) + ECART_CASES
    c.variete = avecVariete(niveau) ? (admis ? variete(niveau, cle, c) : -Infinity) : 0
  }
  return (a, b) => {
    if (b.gain !== a.gain) return b.gain > a.gain
    if (b.variete !== a.variete) return b.variete > a.variete
    if (b.cases !== a.cases) return b.cases < a.cases
    if (b.petite !== a.petite) return b.petite > a.petite
    return b.poses.length < a.poses.length
  }
}

// Les gros coups de la grille (BS67, niveaux.js : GROS_COUPS) et ce qui lui manque (BS71, emboitement.js). Sur la grille réelle, la
// main qui arrive doit contenir de quoi la finir : d'abord le coup (une pièce, ou un plan de PLANS[niveau] pièces au plus qui comblent
// ensemble une bande de lignes presque pleines) qui rapporte le plus de points en effaçant au moins le seuil du niveau en lignes et
// colonnes, puis, à son tour, le coup qui rapporte le plus sur la grille que le premier laisse (GROS_COUPS_MAX coups au plus), puis
// jusqu'à EMBOITEMENTS[niveau] pièces qui épousent un creux de la grille (un puits, une poche en T ou en Z), dans les places qui restent.
// `main` : les pièces déjà en main (leurs identifiants), `nombre` : la taille de la main une fois complète (au moins celle de `main`,
// les places en plus sont libres). Une pièce de la main qui sert est gardée ; à égalité de points avec le meilleur coup, on prend
// celui qui demande le moins de pièces nouvelles. Ce qui manque vient dans une place libre, à défaut à la place de la pièce de la main
// qui sert le moins sur la grille d'aujourd'hui.
// Rend null s'il n'y a rien à changer, ou si la main changée ne se poserait plus en entier (alors les dernières pièces imposées sont
// retirées une à une, tant qu'il en reste) ; sinon { main, imposees } : la main au complet (celle d'avant, ses places changées, les pièces
// en plus au bout), et pour les pièces imposées leur place { id, l, k, effaces, gain, cases, points } où elles font leur coup, dans
// l'ordre où elles se posent (un conseil pour le scénario).
export function grosCoups({ grille, niveau, main, nombre = main.length, echeance = null }) {
  const dim = { hauteur: grille.length, largeur: grille[0].length, plein: (1 << grille[0].length) - 1 }
  const seuil = grosCoupDuNiveau(niveau)
  const piecesMax = planDuNiveau(niveau)
  const emboites = emboitementDuNiveau(niveau)
  const rangees = versMasques(grille)
  const gardees = new Set()
  const imposees = []
  const libres = () => nombre - gardees.size - imposees.length
  const chez = (id, prises = []) => main.findIndex((x, i) => x === id && !gardees.has(i) && !prises.includes(i))
  let g = rangees
  // Finir le tableau (BS81, niveaux 1 et 2) : une suite de pièces qui vide la grille, la main comprise, passe avant tout le reste. Si la
  // main la joue déjà, il n'y a rien à changer ; sinon les pièces qui manquent à la suite viennent dans la main, chacune dans le sens
  // exact que le creux de la grille demande.
  let fini = false
  if (finirDuNiveau(niveau) > 0) {
    const suites = suitesPourFinir(rangees, dim, main, niveau, FINIR_ECART_COUPS, echeance)
    // La main finit déjà le tableau : rien à changer.
    if (suites.some((s) => s.neuves.length === 0)) return null
    const suite = suites.find((s) => s.neuves.length <= libres())
    if (suite) {
      const prises = []
      for (const x of suite.poses) {
        const i = chez(x.id, prises)
        if (i >= 0) prises.push(i)
        else imposees.push(x)
      }
      prises.forEach((i) => gardees.add(i))
      fini = true
    }
  }
  for (let tour = 0; tour < GROS_COUPS_MAX && libres() > 0 && !fini; tour++) {
    const candidats = []
    for (const c of [...coupsSimples(g, dim, seuil), ...plans(g, dim, piecesMax, seuil)]) {
      if (c.poses.length > libres()) continue
      // Les pièces de la main qui servent déjà au plan, et celles qu'il faut ajouter.
      const prises = []
      const neuves = []
      for (const x of c.poses) {
        const i = chez(x.id, prises)
        if (i >= 0) prises.push(i)
        else neuves.push(x)
      }
      candidats.push({
        ...c,
        prises,
        neuves,
        gain: c.poses.reduce((t, x) => t + x.gain, 0),
        cases: c.poses.reduce((t, x) => t + x.cases, 0),
        petite: Math.min(...c.poses.map((x) => x.cases)),
      })
    }
    if (candidats.length === 0) break
    const mieux = preferer(candidats, g, niveau)
    const meilleur = candidats.reduce((a, b) => (mieux(a, b) ? b : a))
    let choix = meilleur
    for (const c of candidats) {
      if (c.gain < meilleur.gain) continue
      if (c.neuves.length < choix.neuves.length || (c.neuves.length === choix.neuves.length && mieux(choix, c))) choix = c
    }
    choix.prises.forEach((i) => gardees.add(i))
    imposees.push(...choix.neuves)
    g = choix.apres
  }
  // Les creux de la grille : des pièces qui les épousent, dans les places qui restent.
  for (let n = 0; n < emboites && libres() > 0 && !fini; n++) {
    const liste = emboitements(g, dim).sort((a, b) => b.cases - a.cases || a.ouverts - b.ouverts)
    if (liste.length === 0) break
    // Une pièce de la main qui épouse presque aussi bien (une case de moins au plus) fait l'affaire.
    const servie = liste.find((e) => e.cases >= liste[0].cases - 1 && chez(e.id) >= 0)
    const e = servie ?? liste[0]
    const i = chez(e.id)
    if (i >= 0) gardees.add(i)
    else imposees.push({ id: e.id, l: e.l, k: e.k, effaces: 0, gain: 0, cases: e.cases, points: e.cases, emboitement: true })
    g = poserEmboitement(g, e, dim)
  }
  if (imposees.length === 0) return null
  // Les places de la main qui cèdent : d'abord les places libres, puis les pièces qui servent le moins sur la grille d'aujourd'hui
  // (celles qui effacent le moins, celles qui épousent un creux comptent un peu ; à égalité les dernières).
  const creux = new Set(emboites > 0 ? emboitements(rangees, dim).map((e) => e.id) : [])
  const utilite = (i) => (meilleurCoup(rangees, [main[i]], dim)?.effaces ?? 0) + (creux.has(main[i]) ? 0.5 : 0)
  const cedent = main.map((_, i) => i).filter((i) => !gardees.has(i)).sort((a, b) => utilite(a) - utilite(b) || b - a)
  // Les pièces imposées une à une retirées tant que la main ne se pose pas en entier.
  for (let m = imposees.length; m > 0; m--) {
    const gardes = imposees.slice(0, m)
    const nouvelle = main.slice()
    gardes.forEach((x, j) => {
      if (j < nombre - main.length) nouvelle.push(x.id)
      else nouvelle[cedent[j - (nombre - main.length)]] = x.id
    })
    const posee = placerMain(rangees, nouvelle, dim, () => 0, gardes.map(({ id, l, k }) => ({ id, l, k })), BUDGET_PLACEMENT, echeance)
    if (posee !== null && !posee.epuise) return { main: nouvelle, imposees: gardes }
  }
  return null
}

// --- Les pièces utiles de la grille (BS81) ---------------------------------------------------

// Plus de coups qu'au plus court d'une suite qui vide la grille : au-delà, la suite n'est plus une manière de finir le tableau qu'on
// offre, seulement une façon contournée d'y arriver.
export const FINIR_ECART_COUPS = 1

// Les suites qui vident la grille et qu'on offre (BS81, emboitement.js : finir), la meilleure d'abord, pour une main qui contient
// déjà les pièces `main` : les suites les plus courtes et celles qui ont un coup de plus ; d'abord le moins de pièces à donner (la main
// garde ce qu'elle a), puis le moins de coups, puis le moins de pièces de variété (la barre de 6 ne vient que si elle épargne une
// pièce), puis le plus de points. Vide aux niveaux qui ne cherchent pas à finir le tableau.
function suitesPourFinir(rangees, dim, main, niveau, ecart = FINIR_ECART_COUPS, echeance = null) {
  const coups = finirDuNiveau(niveau)
  if (coups === 0) return []
  const suites = finir(rangees, dim, { main, niveau, coups, echeance })
  const court = suites.reduce((m, s) => Math.min(m, s.poses.length), Infinity)
  const variete = (s) => s.poses.filter((x) => piece(x.id).niveauMax !== undefined).length
  return suites
    .filter((s) => s.poses.length <= court + ecart)
    .sort((a, b) => a.neuves.length - b.neuves.length || a.poses.length - b.poses.length || variete(a) - variete(b) || b.points - a.points)
}

// Les pièces utiles de cette grille, de la meilleure à la moins bonne : [{ id, l, k, raison }], `l` et `k` la place où la pièce fait
// son coup (le conseil du scénario), `raison` : « gros » (la main de grosCoups : une suite qui finit le tableau, sinon les plus gros
// coups puis les creux), « finir » (les autres suites qui vident la grille), « points » (les autres coups, du plus de points au moins),
// « creux » (une pièce qui épouse un creux). Chaque pièce n'y est qu'une fois (les pièces d'une même suite viennent ensemble, avec leur
// nombre). `main` : les pièces déjà en main, que la suite n'a pas à redonner ; `nombre` : la taille de la main de grosCoups. Le choix de
// la pièce suit la grille, jamais le hasard : les mêmes rangées donnent toujours la même liste.
export function piecesUtiles({ grille, niveau, main = [], nombre = 3, echeance = null }) {
  const dim = { hauteur: grille.length, largeur: grille[0].length, plein: (1 << grille[0].length) - 1 }
  const rangees = versMasques(grille)
  const groupes = []
  // 0. Ce que donnerait la main qui arrive (grosCoups), en tête : le premier changement donne la même main.
  const gros = grosCoups({ grille, niveau, main, nombre, echeance })
  if (gros) groupes.push(gros.imposees.map((x) => ({ id: x.id, l: x.l, k: x.k, raison: 'gros' })))
  // 1. Finir le tableau.
  if (finirDuNiveau(niveau) > 0) {
    // Seulement les suites les plus courtes : deux blocs ne sont pas une autre manière de finir ce que le domino finit.
    for (const s of suitesPourFinir(rangees, dim, main, niveau, 0, echeance)) {
      if (s.neuves.length === 0) continue
      const reste = s.poses.slice()
      groupes.push(s.neuves.map((id) => {
        const i = reste.findIndex((x) => x.id === id)
        const [x] = reste.splice(i, 1)
        return { id, l: x.l, k: x.k, raison: 'finir' }
      }))
    }
  }
  // 2. Les coups qui rapportent le plus (au moins le seuil du niveau), du plus de points au moins.
  const seuil = grosCoupDuNiveau(niveau)
  const candidats = [...coupsSimples(rangees, dim, seuil), ...plans(rangees, dim, planDuNiveau(niveau), seuil)].map((c) => ({
    ...c,
    gain: c.poses.reduce((t, x) => t + x.gain, 0),
    cases: c.poses.reduce((t, x) => t + x.cases, 0),
    petite: Math.min(...c.poses.map((x) => x.cases)),
  }))
  const mieux = preferer(candidats, rangees, niveau)
  candidats.sort((a, b) => (mieux(a, b) ? 1 : mieux(b, a) ? -1 : 0))
  for (const c of candidats) groupes.push(c.poses.map((x) => ({ id: x.id, l: x.l, k: x.k, raison: 'points' })))
  // 3. Les creux : les pièces qui les épousent, les plus grosses d'abord.
  const creux = emboitements(rangees, dim).sort((a, b) => b.cases - a.cases || a.ouverts - b.ouverts)
  for (const e of creux) groupes.push([{ id: e.id, l: e.l, k: e.k, raison: 'creux' }])
  // Chaque pièce une fois : celles d'un groupe viennent ensemble (avec leur nombre), les groupes d'après ne les redonnent pas.
  const vues = new Set()
  const liste = []
  for (const groupe of groupes) {
    const neuves = groupe.filter((x) => !vues.has(x.id))
    for (const x of neuves) liste.push(x)
    for (const x of neuves) vues.add(x.id)
  }
  return liste
}

// Les `nombre` pièces utiles que la main (les `nMain` premières) et la future main reçoivent, au lieu d'un tirage : les premières de la
// liste de piecesUtiles que `exclus` et `deja` (les pièces déjà proposées sur cette grille par les changements d'avant) n'écartent
// pas, de la meilleure à la moins bonne, parmi celles qui se posent toutes (la main en entier, puis la future main sur la grille
// qu'elle laisse). Une fois la liste parcourue (moins de `nombre` pièces trouvées), elle reprend au début, sans les pièces de `exclus`.
// Rend { ids, poses, recommence } : les identifiants (au plus `nombre`, moins si la grille n'a pas assez de pièces utiles), leurs places,
// et vrai si la liste a été reprise.
export function choisirUtiles({ grille, niveau, nombre, nMain, exclus = [], deja = [], echeance = null }) {
  const dim = { hauteur: grille.length, largeur: grille[0].length, plein: (1 << grille[0].length) - 1 }
  const rangees = versMasques(grille)
  const liste = piecesUtiles({ grille, niveau, nombre: Math.max(nMain, 1), echeance })
  const ids = []
  const poses = []
  const sePose = (candidates) => {
    const main = candidates.slice(0, nMain)
    const apercu = candidates.slice(nMain)
    const m = placerMain(rangees, main.map((x) => x.id), dim, () => 0, main.map(({ id, l, k }) => ({ id, l, k })), BUDGET_UTILES, echeance)
    if (m === null || m.epuise) return false
    if (apercu.length === 0) return true
    const a = placerMain(m.arrivee, apercu.map((x) => x.id), dim, () => 0, [], BUDGET_UTILES, echeance)
    return a !== null && !a.epuise
  }
  const passe = (ecartes) => {
    let essais = 0
    for (const x of liste) {
      if (ids.length >= nombre || essais >= UTILES_ESSAIS_MAX || echeance?.()) return
      if (ecartes.has(x.id) || poses.includes(x)) continue
      essais++
      if (!sePose([...poses, x])) continue
      ids.push(x.id)
      poses.push(x)
    }
  }
  passe(new Set([...exclus, ...deja]))
  const recommence = ids.length < nombre && deja.length > 0
  if (recommence) passe(new Set(exclus))
  return { ids, poses, recommence }
}

// Poses essayées au plus pour savoir si des pièces utiles se posent toutes, et pièces essayées au plus par choix.
export const BUDGET_UTILES = 6_000
export const UTILES_ESSAIS_MAX = 40

// --- Le joueur glouton -------------------------------------------------------------------

// Un joueur qui ne suit pas le scénario et pose pour le plus de points (lignes et colonnes effacées), à égalité pour le
// plus de contact : celui du simulateur (tools/simulateur-pose.js). Il joue `groupes` de pièces, une main après l'autre,
// et dans une main la pièce et la place qui valent le plus à chaque pose. Rend vrai s'il se bloque : aucune pièce de la
// main ne tient nulle part.
export function gloutonSeBloque(depart, groupes, dim) {
  const { hauteur, largeur, plein } = dim
  let g = depart
  for (const groupe of groupes) {
    const restantes = groupe.map((id) => ({ ...infos(id), cases: piece(id).cases.length }))
    while (restantes.length > 0) {
      let meilleur = null
      for (let i = 0; i < restantes.length; i++) {
        const p = restantes[i]
        for (let l = 0; l + p.hauteur <= hauteur; l++) {
          for (let k = 0; k + p.largeur <= largeur; k++) {
            if (!tientEn(g, p, l, k)) continue
            // Les lignes et colonnes que la pose complète : les points de la pose (formule de reglages.js, sans la série).
            const posee = g.slice()
            for (let r = 0; r < p.hauteur; r++) posee[l + r] |= p.lignes[r] << k
            let pleines = plein
            let lignesPleines = 0
            for (const r of posee) { pleines &= r; if (r === plein) lignesPleines++ }
            const colonnesPleines = nombreDeBits(pleines)
            const effaces = lignesPleines + colonnesPleines
            const disparues = lignesPleines * largeur + colonnesPleines * hauteur - lignesPleines * colonnesPleines
            let contact = 0
            for (const b of p.bords) {
              const ligne = l + b.ligne
              const col = k + b.col
              if (ligne < 0 || col < 0 || ligne >= hauteur || col >= largeur || (g[ligne] & (1 << col)) !== 0) contact++
            }
            const points = p.cases + disparues * POINTS_EFFACES * effaces
            if (meilleur === null || points > meilleur.points || (points === meilleur.points && contact > meilleur.contact)) meilleur = { i, l, k, points, contact }
          }
        }
      }
      if (meilleur === null) return true
      g = poserEn(g, restantes[meilleur.i], meilleur.l, meilleur.k, plein)
      restantes.splice(meilleur.i, 1)
    }
  }
  return false
}

// Une pièce efface-t-elle une ligne ou une colonne quelque part sur ces rangées ? `manque` : manques(rangees, plein).
function peutEffacer(rangees, id, dim, manque) {
  const p = infos(id)
  for (let l = 0; l + p.hauteur <= dim.hauteur; l++) {
    for (let k = 0; k + p.largeur <= dim.largeur; k++) if (tientEn(rangees, p, l, k) && effacements(manque, p, l, k) > 0) return true
  }
  return false
}

// --- Le tirage par scénario ----------------------------------------------------------------

// La suite de poses du scénario d'une main : { suite, dejaPosees } avec `dejaPosees` le nombre de poses du début de
// la suite qui sont celles des pièces déjà tirées (`fixes` puis `apres`), le reste étant le scénario qui vide la grille
// d'arrivée. Elle compte au moins `besoin` poses de plus ; `nombre` pièces suivent celles déjà tirées dans ce que le
// joueur voit (l'aperçu), c'est d'elles et des pièces déjà tirées que dépend le piège.
//   fixes     les pièces déjà en main, qu'il faut placer d'abord (aucune : un scénario neuf depuis la grille)
//   apres     celles déjà tirées pour l'aperçu, à placer ensuite
//   conseils  leurs places dans le scénario d'avant
//   echeance  l'échéance de la recherche des places de la main (creerEcheance), vide sans limite : passée, la recherche est épuisée (null)
//   effort    de 0 à 1 : la part de la recherche (RECHERCHES) qu'on fait ; moins que 1 pour répondre vite (la partie sur
//             un appareil lent), le scénario reste valable, seul le piège est moins soigné
//   rend null si la recherche est épuisée ou le scénario introuvable (le tirage d'avant prend le relais) ;
//         { impossible: true } si les pièces fixes ne se placent nulle part, en entier
export function planifier({ grille, niveau, fixes = [], apres = [], conseils = [], aleatoire, besoin = 3, nombre = 3, effort = 1, echeance = null }) {
  const dim = { hauteur: grille.length, largeur: grille[0].length, plein: (1 << grille[0].length) - 1 }
  const rangees = versMasques(grille)
  const [pavagesMax, ordresMax] = rechercheDuNiveau(niveau)
  const pavages = Math.max(1, Math.round(pavagesMax * effort))
  const ordres = Math.max(1, Math.round(ordresMax * effort))
  let departs
  if (fixes.length === 0 && apres.length === 0) departs = [{ poses: [], arrivee: rangees }]
  else {
    departs = []
    const vues = new Set()
    const placements = effort >= 1 ? PLACEMENTS : 1
    for (let t = 0; t < placements; t++) {
      const budget = t === 0 ? BUDGET_PLACEMENT : BUDGET_AUTRES_PLACEMENTS
      let r = fixes.length === 0 ? { poses: [], arrivee: rangees } : placerMain(rangees, fixes, dim, aleatoire, t === 0 ? conseils : [], budget, echeance)
      if (t === 0) {
        if (r === null) return { impossible: true }
        if (r.epuise) return null
      }
      if (!r || r.epuise) continue
      // L'aperçu se place sur la grille qu'a laissée la main.
      if (apres.length > 0) {
        const suite = placerMain(r.arrivee, apres, dim, aleatoire, t === 0 ? conseils : [], budget, echeance)
        if (suite === null && t === 0) return { impossible: true }
        if (!suite || suite.epuise) continue
        r = { poses: r.poses.concat(suite.poses), arrivee: suite.arrivee }
      }
      if (!vues.has(r.arrivee.join(','))) {
        vues.add(r.arrivee.join(','))
        departs.push(r)
      }
    }
    if (departs.length === 0) return null
  }
  // Le scénario gardé parmi ceux qu'on construit. Le piège du niveau : la fragilité visée (PIEGES) ; et, avec la chance
  // GLOUTONS, un scénario où le joueur glouton se bloque sur ce qu'il voit (les pièces déjà tirées, puis celles du scénario
  // qui viennent : l'aperçu, la main d'après), s'il s'en trouve un parmi ceux qu'on construit. On s'arrête dès qu'on a ce
  // qu'on cherche.
  // Un scénario neuf (aucune pièce déjà tirée : début de partie, main remplacée) ne piège personne : rien n'a été joué qui l'écarte.
  const neuf = fixes.length === 0 && apres.length === 0
  const vise = neuf ? 0 : piegeDuNiveau(niveau)
  const cherchePiege = !neuf && aleatoire() < gloutonDuNiveau(niveau)
  const hostilite = neuf ? 0 : hostiliteDuNiveau(niveau)
  let gardee = null
  cherche:
  for (const d of departs) {
    for (let suite of candidatsDepuis({ rangees: d.arrivee, dim, niveau, aleatoire, pavages, ordres })) {
      // Un scénario trop court pour donner de quoi tirer : la grille est vidée, un autre commence.
      while (suite.length < besoin) {
        const suivant = scenarioDepuis({ rangees: Array(dim.hauteur).fill(0), dim, niveau, aleatoire })
        if (suivant === null) break
        suite = suite.concat(suivant)
      }
      if (suite.length < besoin) continue
      const futur = suite.map((x) => x.id)
      const fragile = fragilite(rangees, fixes.concat(apres, futur.slice(0, nombre)), dim, aleatoire)
      const groupes = [fixes, apres, futur.slice(0, nombre), futur.slice(nombre, 2 * nombre)].filter((x) => x.length > 0)
      const piege = cherchePiege && gloutonSeBloque(rangees, groupes, dim)
      // L'hostilité du niveau : moins l'aperçu a de pièces qui effacent, plus la grille se remplit.
      let efface = 0
      if (hostilite > 0) {
        const manque = manques(d.arrivee, dim.plein)
        for (const id of futur.slice(0, nombre)) if (peutEffacer(d.arrivee, id, dim, manque)) efface++
      }
      const valeur = -Math.abs(fragile - vise) - hostilite * efface / nombre
      const candidat = { fragile, piege, efface, valeur, suite, poses: d.poses }
      // Mieux : le piège s'il est cherché, puis la valeur.
      if (gardee === null || (piege && !gardee.piege) || (piege === gardee.piege && valeur > gardee.valeur)) gardee = candidat
      if (Math.abs(gardee.fragile - vise) <= TOLERANCE_PIEGE && (gardee.piege || !cherchePiege) && (hostilite === 0 || gardee.efface === 0)) break cherche
    }
  }
  if (gardee === null) return null
  return { suite: gardee.poses.concat(gardee.suite), dejaPosees: gardee.poses.length, fragilite: gardee.fragile, piege: gardee.piege }
}
