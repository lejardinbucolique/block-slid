// Réglages de block-pose (BS40), en un seul endroit.
// Pour essayer d'autres valeurs : nouvellePartie({ reglages: { ...REGLAGES, plafondSerie: 8 } }).

import { tirageGaranti, mainPosable, mainEfface, mainBesoins } from './tirage-garanti.js'
import { planifier, grosCoups, choisirUtiles, creerEcheance } from './scenario.js'
import { GAINS } from './gains.js'
import { NIVEAU_APERCU_JOUABLE } from './niveaux.js'

// Multiplicateur le plus haut d'une série de coups qui effacent : le deuxième
// coup de suite double tout, le troisième triple... sans limite depuis BS80.
export const PLAFOND_SERIE = Infinity

export const REGLAGES = Object.freeze({
  lignes: 10,
  colonnes: 10,
  // Pièces en main à chaque tour, et autant dans l'aperçu du tour suivant.
  piecesParTour: 3,

  // Score (BS38) : par case posée ; par case qui disparaît, multiplié par le nombre
  // de lignes et de colonnes effacées d'un seul coup ; puis tout par la série.
  pointsParCase: 1,
  pointsParCaseEffacee: 10,
  plafondSerie: PLAFOND_SERIE,

  // Gains de bonus (BS43) : conditions, défi, palier, cases surprises, voir gains.js.
  gains: GAINS,

  // Couleur des pièces données à la main aux essais (depuisTexte). Les pièces tirées en
  // partie prennent celle de l'entrée en cours de la liste des couleurs (couleurs.js, BS44).
  couleurPiece: 'uni',

  // Tirage garanti (BS41, tirage-garanti.js) : les pièces d'un tour, puis celles de
  // l'aperçu, peuvent toujours toutes se poser. Remplaçable ; interface dans tirage.js
  // (tirerPieces, le tirage simple sans garantie, reste pour les essais).
  tirage: tirageGaranti,
  // Le filet des niveaux faciles (BS51, moteur.js) : la main qui arrive est-elle posable en
  // entier ? Sans cette fonction, aucun filet.
  mainPosable,
  // La garantie d'effacement des niveaux faciles (BS55, moteur.js) : la main qui arrive a-t-elle une
  // pièce qui efface ? Sans cette fonction, aucune garantie.
  mainEfface,
  // Les besoins des niveaux faciles (BS62, moteur.js) : la main qui arrive termine-t-elle les lignes et
  // colonnes presque pleines autant qu'une main le pourrait ? Sans cette fonction, aucun contrôle.
  mainBesoins,
  // Le scénario (BS63, scenario.js) : le tirage imagine une suite de pièces qui vide la grille, et les mains en
  // sont les pièces, trois par trois. Sans cette fonction, le tirage garanti ci-dessus donne seul les pièces.
  scenario: planifier,
  // Les gros coups (BS67, scenario.js) : quand la grille permet d'effacer beaucoup de lignes d'un coup, la main qui arrive (ou
  // la main neuve du scénario) en contient la pièce. Sans cette fonction, la main ne regarde pas la grille de plus près.
  grosCoups,
  // Les pièces utiles de la grille (BS81, scenario.js : choisirUtiles) : le bonus changer aux niveaux 1 et 2 donne, l'une après l'autre,
  // celles qui finissent le tableau puis celles des plus gros coups, dans le sens exact que la grille demande. Sans cette fonction,
  // changer donne un scénario neuf comme avant.
  utiles: choisirUtiles,
})

// Les réglages de la partie sur l'appareil (BS63) : le scénario du tirage de fin de tour se cherche à effort réduit, de
// quoi répondre vite sur un appareil lent ; le gros de la recherche (les pièges des niveaux difficiles) se fait pendant que
// le joueur joue, dans un fil à part (fond.js), et le scénario ainsi refait est donné à la partie quand il arrive.
export const EFFORT_EN_JEU = 0.3

// L'échéance des recherches du fil principal (BS85), en millisecondes d'horloge : au-delà, la recherche s'arrête comme si son budget était
// épuisé et le tirage d'avant le scénario prend le relais (vite : moins de 100 ms sur un ordinateur). Sans elle, la recherche des places de
// la main pouvait aller jusqu'à ses 60 000 poses (un demi-seconde sur un ordinateur, des secondes sur un téléphone lent) au moment où le
// joueur relâche la pièce : la page figée, ses touchers en attente, jusqu'au « la page ne répond pas » du système qui la ferme. Elle ne
// vaut qu'aux niveaux où la future main se joue (1 et 2) : le tirage des niveaux 3 à 10 reste tel qu'il était. Chaque recherche a la sienne
// (la future main et le scénario d'un même coup en ont chacune une).
export const ECHEANCE_EN_JEU_MS = 100
const echeanceDuNiveau = (niveau) => (niveau <= NIVEAU_APERCU_JOUABLE ? creerEcheance(ECHEANCE_EN_JEU_MS) : null)

export const REGLAGES_EN_JEU = Object.freeze({
  ...REGLAGES,
  scenario: (contexte) => planifier({ ...contexte, effort: EFFORT_EN_JEU, echeance: echeanceDuNiveau(contexte.niveau) }),
  grosCoups: (contexte) => grosCoups({ ...contexte, echeance: echeanceDuNiveau(contexte.niveau) }),
  utiles: (contexte) => choisirUtiles({ ...contexte, echeance: echeanceDuNiveau(contexte.niveau) }),
})
