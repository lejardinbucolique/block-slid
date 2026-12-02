// Niveaux de block-pose (BS40) : de 1 à 10, réglés par le joueur ; un changement vaut tout
// de suite pour les tirages suivants (BS55, il valait avant pour la partie suivante, BS38).
// Le niveau ne change pas le score : il ne sert qu'à choisir le mélange des pièces tirées.

import { CATALOGUE, disponible } from './pieces.js'

export const NIVEAU_MIN = 1
export const NIVEAU_MAX = 10
export const NIVEAU_PAR_DEFAUT = 1

// La seule table à retoucher pour caler la difficulté : pour chaque niveau, la part
// des pièces tirées (sur 100) de chaque difficulté du catalogue (1 : grandes pièces simples
// qui remplissent vite une ligne, à 4 : petites ou tordues, voir pieces.js). Au niveau 1,
// surtout des grandes pièces simples ; au niveau 10, surtout des petites et des tordues
// (S, Z, coin), qui ne bouchent rien d'un coup. D'un niveau au suivant, la part des
// difficultés 2 et plus, 3 et plus, 4 ne baisse jamais (un test le vérifie). L'écart entre
// le niveau 1 et le niveau 10 est grand à dessein (BS55). Valeurs à caler en jouant.
export const POIDS_NIVEAUX = Object.freeze([
  //  1   2   3   4
  [60, 32, 8, 0],
  [51, 35, 12, 2],
  [42, 37, 16, 5],
  [34, 36, 20, 10],
  [26, 34, 24, 16],
  [19, 31, 27, 23],
  [13, 27, 29, 31],
  [8, 21, 30, 41],
  [4, 14, 30, 52],
  [2, 8, 28, 62],
].map(Object.freeze))

// Les niveaux 1 et 2 (BS78) ont un mélange de formes à eux, que POIDS_NIVEAUX ne dit pas : la part (sur 100) de chaque forme, au lieu
// de celle de sa difficulté. Le tirage donnait surtout des barres droites (les trois quarts des pièces posées) et plus aucun petit L de 3
// (le coin est de difficulté 4, donc à 0 au niveau 1 et 2 % au niveau 2). Ici, moins de barres, la barre de 6 en plus, et un peu plus de pièces
// de forme, toutes faciles à placer : T, L, J, petit L de 3 (coin), et quelques S et Z. La part d'une forme se partage entre ses orientations.
// Les niveaux 3 à 10 ne changent pas. Valeurs à caler par la mesure (tools/mesure-niveaux-pose.js, avec FORMES=1).
export const POIDS_FORMES_FACILES = Object.freeze([
  {
    bloc: 3, barre2: 3, barre3: 6, barre4: 7, barre5: 5, barre6: 6,
    carre2: 5, carre3: 7, rectangle: 6, carre4: 2, grandL: 3,
    t: 14, l: 7, j: 7, coin: 9, s: 5, z: 5,
  },
  {
    bloc: 3, barre2: 3, barre3: 5, barre4: 6, barre5: 5, barre6: 6,
    carre2: 5, carre3: 6, rectangle: 5, carre4: 2, grandL: 3,
    t: 15, l: 8, j: 7, coin: 9, s: 6, z: 6,
  },
].map(Object.freeze))

// Le premier niveau « difficile » (BS51) : à partir de lui, le joueur planifie avec les six
// pièces (main et aperçu) et peut se mettre dans l'impasse. En dessous, deux aides : la main
// qui arrive est toujours posable en entier (le filet du moteur), et le tirage cherche les
// pièces qui comblent les espaces libres et finissent des lignes. Le seul endroit où changer ce seuil.
export const NIVEAU_DIFFICILE = 6

// Le dernier niveau où la future main (l'aperçu) se joue aussi (BS58) : jusqu'à lui, les six pièces
// sont posables à la fois, dans l'ordre qu'on veut ; au-dessus, seule la main en cours l'est et l'aperçu
// ne fait que se montrer. Le seul endroit où changer ce seuil.
export const NIVEAU_APERCU_JOUABLE = 2

// Les trois réglages du tirage qui font la difficulté, niveau par niveau (BS57), à caler ensemble
// par la mesure (tools/progression-pose.js) : la difficulté mesurée monte d'un niveau au suivant,
// jamais ne baisse (un test le vérifie sur les tables).
//
// AIDES : la force de l'aide au tirage, pleine (1) au niveau 1, qui s'estompe d'un niveau à
// l'autre jusqu'à 0 dès le niveau difficile (pas de marche brutale).
export const AIDES = Object.freeze([1, 0.8, 0.6, 0.4, 0.2, 0, 0, 0, 0, 0])

// HOSTILITES : la force du tirage hostile (BS55), 0 aux niveaux faciles puis de plus en plus forte
// jusqu'au niveau 10 : il favorise les pièces qui gênent, celles qui n'effacent rien sur la grille du moment.
export const HOSTILITES = Object.freeze([0, 0, 0, 0, 0, 0.2, 0.4, 0.6, 0.8, 1])

// RANGS : parmi les candidats du tirage, du plus large (0) au plus serré (1), celui qu'on garde.
export const RANGS = Object.freeze([0, 0.08, 0.2, 0.3, 0.5, 0.75, 0.8, 0.91, 0.96, 1])

// Le scénario (BS63, scenario.js) : à tous les niveaux, le tirage imagine une suite de pièces qui vide la grille, et les
// mains en sont les pièces. Ce qui change d'un niveau à l'autre, à caler ensemble par la mesure (tools/progression-pose.js,
// pertes du robot glouton qui ne connaît pas le scénario) ; chaque table monte d'un niveau au suivant sans jamais baisser
// (un test le vérifie), sauf TAILLES, qui repart des grosses pièces simples du niveau 1 :
//
// COUVERTURES : la longueur du scénario, la part de la grille qu'il faut remplir de pièces avant de la vider (au moins ce
// qu'il faut pour vider la grille du moment) : courte et évidente au niveau 1 (environ trois mains), la grille entière puis
// la moitié d'une autre au niveau 10 (environ huit mains). Au-dessus de 1, d'autres lignes se complètent sur la grille vidée.
export const COUVERTURES = Object.freeze([0.36, 0.4, 0.45, 0.5, 0.6, 0.8, 0.9, 1, 1.25, 1.5])
// ETALEMENTS : de 0 (les lignes se complètent l'une après l'autre, vite) à 1 (les pièces arrivent mêlées, rien ne
// s'efface avant la fin), de quoi rendre le scénario difficile à deviner.
export const ETALEMENTS = Object.freeze([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1])
// PIEGES : la fragilité (de 0 à 1, voir tirage-garanti.js : fragilite) du scénario gardé parmi ceux qu'on construit : la part
// des parties d'essai où un joueur qui ne suit pas le scénario se bloque sur ce qu'il voit (la main, puis l'aperçu). Nulle
// aux niveaux faciles, de plus en plus piégeuse ensuite, au plus haut que les candidats permettent au niveau 10.
export const PIEGES = Object.freeze([0, 0, 0, 0, 0, 0.12, 0.25, 0.4, 0.6, 1])
// GLOUTONS : la chance que le scénario gardé soit un piège pour le joueur glouton, qui pose chaque pièce pour le plus de points
// puis le plus de contact (le robot de tools/simulateur-pose.js) : sur ce qu'il voit, il se bloque. Nulle aux niveaux faciles, sûre
// au niveau 10 (quand un tel scénario se trouve parmi ceux qu'on construit, voir RECHERCHES).
export const GLOUTONS = Object.freeze([0, 0, 0, 0, 0, 0.2, 0.35, 0.5, 0.8, 1])
// TAILLES : à quel point le pavage préfère les grosses pièces (le poids d'une pièce est multiplié par sa taille puissance
// ce nombre) : des pièces simples et grandes aux niveaux faciles, des blocs lourds à placer aux niveaux difficiles.
export const TAILLES = Object.freeze([1.5, 1.4, 1.2, 1.05, 0.75, 1.5, 2, 2.5, 3, 3.5])
// GROS : à quel point les grosses pièces d'une phase arrivent d'abord (0 : l'ordre n'en tient pas compte) : elles demandent
// de la place, un joueur qui n'a pas gardé un grand espace libre s'y bloque.
export const GROS = Object.freeze([0, 0, 0, 0, 0, 0.5, 1, 1.5, 1.5, 2])
// RECHERCHES : l'effort de la recherche du scénario piégeux, [pavages, ordres] : combien de pavages de la grille on construit
// et dans combien d'ordres d'arrivée chacun, autant de candidats dont on mesure la fragilité. Un seul candidat suffit tant
// que PIEGES est nul.
// BANDES (BS78) : à quel point les lignes d'une même phase se touchent (de 0 à 1, comme RANGS qui le règle seul aux niveaux 3 et plus : on
// prend le plus grand des deux). Des lignes éparses se paient de barres couchées, des lignes voisines laissent la place aux T, aux Z et
// aux L : c'est ce qui donne de la variété aux niveaux 1 et 2, sans pièces plus difficiles.
export const BANDES = Object.freeze([0.8, 0.8, 0, 0, 0, 0, 0, 0, 0, 0])
export const RECHERCHES = Object.freeze([[2, 2], [2, 2], [2, 2], [2, 2], [2, 2], [2, 3], [2, 3], [3, 4], [3, 4], [3, 4]].map(Object.freeze))

// Les gros coups (BS67, scenario.js : grosCoups) : quand la grille permet à une pièce du catalogue d'effacer d'un coup
// au moins GROS_COUPS[niveau] lignes et colonnes (les barres longues sur des lignes presque pleines), la main qui arrive
// en contient une qui le fait aussi bien, au besoin à la place de ses pièces les moins utiles (au plus GROS_COUPS_MAX
// coups, en chaîne : le second sert sur la grille que le premier laisse). Le seuil ne baisse jamais d'un niveau au
// suivant : aux niveaux difficiles il ne faut que les très gros coups. Valeurs à caler en jouant.
export const GROS_COUPS = Object.freeze([1, 1, 2, 2, 3, 3, 3, 4, 4, 4])
export const GROS_COUPS_MAX = 2

// Ce qui manque à la grille (BS71, emboitement.js) : aux niveaux faciles la main regarde la grille de plus près que les seuls gros
// coups d'une pièce. Le seuil des gros coups ci-dessus tombe à une ligne au niveau 1 (la barre de 5 qui finit une ligne à qui il
// manque cinq cases) et remonte avec le niveau : l'aide s'estompe, comme AIDES, jusqu'aux seuls gros coups de BS67 (niveau 6 et plus).
// Valeurs à caler en jouant : le seuil ne baisse jamais d'un niveau au suivant, PLANS et EMBOITEMENTS ne remontent jamais (un test le vérifie).
//
// PLANS : le plus de pièces d'un plan, des pièces qui comblent ensemble ce qui manque à une bande de lignes presque pleines et les
// effacent (deux barres de 5 debout sur cinq lignes à qui il manque deux colonnes) ; 1 : une pièce seulement, le gros coup de BS67.
export const PLANS = Object.freeze([3, 3, 3, 2, 2, 1, 1, 1, 1, 1])
// EMBOITEMENTS : le plus de pièces que la main reçoit pour épouser un creux de la grille (une barre debout dans un puits, un T ou un Z
// dans une poche de leur forme), dans les places que les plans laissent ; 0 : aucune.
export const EMBOITEMENTS = Object.freeze([2, 2, 1, 1, 1, 0, 0, 0, 0, 0])

// Finir le tableau (BS81, emboitement.js : finir) : le plus de coups d'une suite qui vide la grille en entier, la main comprise, que la
// main qui arrive (et le bonus changer) cherche à donner ; 0 : aucune recherche. Aux niveaux 1 et 2 seulement : on ne touche pas aux
// niveaux 3 à 10. Une suite qui finit le tableau passe avant les gros coups et les creux (la grille vidée rapporte bonus et points), et
// la pièce est donnée dans le sens exact que la grille demande.
export const FINIR = Object.freeze([3, 3, 0, 0, 0, 0, 0, 0, 0, 0])

// La part (sur 100) d'une forme dans le mélange des niveaux 1 et 2 (POIDS_FORMES_FACILES), ou null aux autres niveaux : de quoi départager des
// pièces également utiles (scenario.js : grosCoups) selon la variété voulue.
export const partDeForme = (niveau, forme) => (niveauValide(niveau) ? POIDS_FORMES_FACILES[niveau - NIVEAU_MIN]?.[forme] ?? null : null)

// Le niveau a-t-il son mélange de formes (niveaux 1 et 2) ?
export const avecVariete = (niveau) => partDeForme(niveau, 'barre3') !== null

const duNiveau = (table, niveau) => table[Math.min(Math.max(niveau, NIVEAU_MIN), NIVEAU_MAX) - NIVEAU_MIN]
export const grosCoupDuNiveau = (niveau) => duNiveau(GROS_COUPS, niveau)
export const planDuNiveau = (niveau) => duNiveau(PLANS, niveau)
export const emboitementDuNiveau = (niveau) => duNiveau(EMBOITEMENTS, niveau)
export const finirDuNiveau = (niveau) => duNiveau(FINIR, niveau)
export const aideDuNiveau = (niveau) => duNiveau(AIDES, niveau)
export const hostiliteDuNiveau = (niveau) => duNiveau(HOSTILITES, niveau)
export const rangDuNiveau = (niveau) => duNiveau(RANGS, niveau)
export const couvertureDuNiveau = (niveau) => duNiveau(COUVERTURES, niveau)
export const piegeDuNiveau = (niveau) => duNiveau(PIEGES, niveau)
export const etalementDuNiveau = (niveau) => duNiveau(ETALEMENTS, niveau)
export const gloutonDuNiveau = (niveau) => duNiveau(GLOUTONS, niveau)
export const grosDuNiveau = (niveau) => duNiveau(GROS, niveau)
export const tailleDuNiveau = (niveau) => duNiveau(TAILLES, niveau)
export const bandesDuNiveau = (niveau) => Math.max(rangDuNiveau(niveau), duNiveau(BANDES, niveau))
export const rechercheDuNiveau = (niveau) => duNiveau(RECHERCHES, niveau)

export const niveauValide = (n) => Number.isInteger(n) && n >= NIVEAU_MIN && n <= NIVEAU_MAX

// Le poids de tirage de chaque pièce à un niveau : [{ id, poids }], dans l'ordre
// du catalogue. La part d'une difficulté se partage à égalité entre ses formes,
// celle d'une forme entre ses orientations : une forme à quatre orientations ne
// sort pas plus souvent qu'une barre qui n'en a que deux.
export function poidsDesPieces(niveau) {
  if (!niveauValide(niveau)) throw new RangeError(`niveau hors de ${NIVEAU_MIN} à ${NIVEAU_MAX} : ${niveau}`)
  return PAR_NIVEAU[niveau - NIVEAU_MIN]
}

const PAR_NIVEAU = POIDS_NIVEAUX.map((parts, i) => {
  const niveau = NIVEAU_MIN + i
  const orientations = (forme) => CATALOGUE.filter((p) => p.forme === forme).length
  const facile = POIDS_FORMES_FACILES[i]
  // La part d'une difficulté se partage entre les formes qui sortent à ce niveau (BS78 : la barre de 6 n'est pas de celles des niveaux 3 à 10).
  const formes = (d) => new Set(CATALOGUE.filter((p) => p.difficulte === d && disponible(p.id, niveau)).map((p) => p.forme)).size
  return Object.freeze(CATALOGUE.map((p) => Object.freeze({
    id: p.id,
    poids: !disponible(p.id, niveau) ? 0
      : facile ? (facile[p.forme] ?? 0) / orientations(p.forme)
        : parts[p.difficulte - 1] / formes(p.difficulte) / orientations(p.forme),
  })))
})
