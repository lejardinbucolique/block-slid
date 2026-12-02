// Moteur de block-pose (BS40) : les règles du deuxième jeu, sans écran ni navigateur.
//
// L'état est un objet simple, jamais modifié en place : poser rend un nouvel état,
// ou null si la pose est refusée (l'ancien état reste alors valable).
//
// Grille de reglages.lignes × reglages.colonnes : lignes de haut (0) en bas,
// colonnes de gauche (0) à droite. Une case vaut null (vide) ou la couleur de la
// pièce posée là, simple valeur transmise par la pièce (un identifiant de la palette,
// couleurs.js). Aucune gravité.
//
// Un tour : trois pièces en main (enCours ; une place passe à null quand sa pièce
// est posée) et l'aperçu des trois du tour suivant (suivantes). Une pièce en main :
// { id, couleur }, l'id étant celui du catalogue (pieces.js) ; une pièce aux couleurs
// mélangées porte en plus couleurs, une couleur par case dans l'ordre des cases de la pièce
// (sa couleur est alors la première). Quand les trois sont
// posées, l'aperçu passe en main et un nouvel aperçu est tiré par reglages.tirage.
//
// La future main se joue aussi aux niveaux 1 et 2 (BS58, niveaux.js : NIVEAU_APERCU_JOUABLE) : une
// pièce se désigne alors par sa place `index`, de 0 à 2 pour la main, de 3 à 5 pour l'aperçu
// (pieceA, indicesEnJeu). Une pièce posée, ou retirée, de l'aperçu y laisse une place à null. Quand
// la main est finie, l'aperçu passe en main tel qu'il est, ses places vides comprises : la main
// compte alors moins de trois pièces, et celles déjà posées ne reviennent pas. Si les trois de
// l'aperçu étaient déjà posées, la main est un tirage neuf sur la grille réelle. Le niveau décide à
// chaque appel : le changer fait jouer l'aperçu, ou non, tout de suite, sans toucher aux pièces.
//
// Un coup rend, dans dernierCoup, de quoi animer et compter : cases posées, lignes
// et colonnes effacées, cases disparues, points, grille vidée, rang dans la série.
//
// Bonus (BS42, bonus.js) : la réserve est au joueur, pas à la partie. Elle entre par
// nouvellePartie({ reserve }) et se lit dans etat.reserve. Quatre effets, chacun rend
// un nouvel état ou null (refusé : rien ne change, le bonus n'est pas consommé) :
// supprimerPiece, tournerPiece, changerPieces, annulerCoup. gagnerBonus ajoute un bonus
// à la réserve ; les conditions qui en gagnent sont ci-dessous (BS43).
// « Tourner » (BS65) rend la pièce tournable (pièce.tournable) jusqu'à sa pose : tournerLibre la tourne
// ensuite d'un quart de tour autant de fois qu'on veut, sans autre bonus.
//
// Gains (BS43, gains.js) : chaque pose peut rapporter des bonus, rangés dans
// dernierCoup.gains [{ cause, sorte, ajoute }] et ajoutés à la réserve (plafonnée). Cinq
// causes sont mesurées au coup ou à l'état (lignes, croisement, grilleVidee, defi, palier),
// la sixième est la case surprise : portée par une case d'une pièce du tirage (pièce.surprise
// = { ligne, col } dans la pièce), elle prend sa place sur la grille (etat.surprise = { ligne,
// col, reste }) quand la pièce est posée, son compte à rebours baisse à chaque pose suivante.
// Une grille vidée donne un gain « au choix » : etat.choix compte les choix en attente,
// choisirBonus(etat, sorte) en consomme un. Le défi (etat.defi), le prochain palier
// (etat.palier) et la surprise font partie de la partie exportée. Leur hasard (la sorte d'une
// surprise gagnée, la pièce qui la porte) a sa propre suite, etat.hasardGains, à part de celle
// du tirage : ajouter les gains n'a pas changé un seul tirage.
//
// Couleurs (BS44, couleurs.js) : la couleur d'une pièce est fixée à son tirage, selon l'entrée
// en cours de la liste de choix (etat.couleurs = { entree, avances }). Chaque grille
// vidée passe à l'entrée suivante, et les pièces visibles (main et aperçu) la prennent
// aussitôt (BS60). Le hasard des couleurs (l'entrée tirée après le premier
// tour, la couleur de chaque pièce ou de chaque case) a sa propre suite, etat.hasardCouleurs :
// les pièces tirées ne dépendent jamais de l'avancement des couleurs.
//
// Scénario (BS63, scenario.js) : le tirage imagine une suite de poses qui vide la grille (etat.scenario =
// { suite, visibles }) : ses `visibles` premières poses sont celles des pièces en main et dans l'aperçu qui ne
// sont pas encore posées (leur place dans le témoin), le reste est ce qu'il faut tirer ensuite, trois pièces
// par trois. Quand une main finit, l'aperçu qui arrive est la main, et le nouvel aperçu est la suite du
// scénario, tant que ses poses, rejouées sur la grille réelle, la vident encore (videApres) ; sinon le
// scénario est refait depuis la grille réelle, avec la main pour pièces imposées, en reprenant les places
// du témoin d'avant (les conseils). Sans reglages.scenario, ou quand il ne trouve rien, le tirage garanti
// (tirage-garanti.js) donne les pièces comme avant (et la partie n'a plus de scénario). Le scénario se garde avec la
// partie (exporterPartie) ; sans lui, ou s'il ne tient plus, il se refait à la fin du tour. En sous-marin (requeteScenario,
// accepterScenario), l'écran le fait refaire pendant que le joueur joue, dans un fil à part (fond.js).
//
// Gros coups (BS67, scenario.js : grosCoups) : quand la grille réelle permet d'effacer beaucoup de lignes d'un coup (barres
// longues sur des lignes presque pleines), la main qui arrive, et la main neuve du bonus changer, en contiennent la pièce : les
// pièces les moins utiles de la main lui cèdent la place, le scénario se refait avec elles pour pièces imposées. Sans
// reglages.grosCoups, ou sans reglages.scenario, rien de tel. BS71 : aux niveaux faciles la main regarde la grille de plus près (emboitement.js) :
// une ligne presque pleine suffit au niveau 1, des plans de deux ou trois pièces comblent ensemble ce qui manque à une bande de lignes,
// des pièces épousent les creux (barre debout dans un puits, T ou Z dans une poche) ; l'aide s'estompe jusqu'au niveau 6.
//
// Fin de partie : bloquee(etat) dit seulement qu'aucune pièce en main ne tient nulle
// part, et piecesJouables(etat) lesquelles tiennent. La partie n'est perdue
// (perdue(etat)) que si, en plus, aucun bonus de la réserve ne peut changer cela.

import { REGLAGES } from './reglages.js'
import { piece, pieceSuivante } from './pieces.js'
import { NIVEAU_PAR_DEFAUT, NIVEAU_DIFFICILE, NIVEAU_APERCU_JOUABLE, niveauValide, aideDuNiveau, poidsDesPieces, finirDuNiveau } from './niveaux.js'
import { SORTES, sorteValide, reserveVide, ajouterBonus, retirerBonus, lireReserve, RESERVE_MAX } from './bonus.js'
import { AU_CHOIX, GENRES_DEFI, nouveauDefi, defiSuivant, avancerDefi, issueDuDefi, melanger, compteSurprise, gainsDeCoup, duNiveau } from './gains.js'
import { LISTE, couleursDepart, couleursSuivantes, couleursDePieces, lireCouleurs } from './couleurs.js'
import { versMasques } from './masques.js'
import { videApres } from './scenario.js'

// Le niveau est un réglage de la partie, qui peut changer en cours de route (changerNiveau) :
// un niveau illisible retombe sur le niveau 1.
// La réserve de bonus est celle du joueur (sans réserve donnée, la partie commence à
// vide : le moteur n'en crée jamais) ; une réserve illisible est une erreur de l'appelant.
export function nouvellePartie({ graine = Date.now(), niveau = NIVEAU_PAR_DEFAUT, reserve = reserveVide(), reglages = REGLAGES } = {}) {
  const lue = lireReserve(reserve)
  if (!lue) throw new TypeError(`réserve de bonus illisible : ${JSON.stringify(reserve)}`)
  const etat = etatVide(reglages, graine, niveau)
  etat.reserve = lue
  const n = reglages.piecesParTour
  const neuves = planNeuf(etat, n, n)
  etat.enCours = neuves ? habiller(etat, neuves.main) : tirer(etat, n)
  etat.suivantes = neuves ? habiller(etat, neuves.apercu) : tirer(etat, n)
  return etat
}

function etatVide(reglages, graine, niveauDemande) {
  const niveau = niveauValide(niveauDemande) ? niveauDemande : NIVEAU_PAR_DEFAUT
  return {
    reglages,
    niveau,
    grille: Array.from({ length: reglages.lignes }, () => Array(reglages.colonnes).fill(null)),
    enCours: [],
    suivantes: [],
    score: 0,
    // Pièces posées, et tours commencés depuis le premier (0 au premier tour).
    coups: 0,
    tours: 0,
    // Rang dans la série : combien de coups de suite ont effacé quelque chose.
    serie: 0,
    hasard: graine >>> 0,
    // Hasard des gains (sorte d'une surprise gagnée, pièce qui en porte une), à part.
    hasardGains: (graine ^ 0x9e3779b9) >>> 0,
    // Hasard des couleurs (entrée tirée, couleur d'une pièce ou d'une case), à part aussi, et
    // l'entrée de la liste en cours : une partie commence par la première.
    hasardCouleurs: (graine ^ 0x7f4a7c15) >>> 0,
    couleurs: couleursDepart(),
    // La réserve de bonus du joueur.
    reserve: reserveVide(),
    // Le défi en cours { points, coups, scoreDebut, coupsFaits } ; le prochain palier de
    // score ; la case surprise posée sur la grille { ligne, col, reste }, ou null ; les
    // gains « au choix » en attente.
    defi: nouveauDefi(niveau, 0, reglages.gains),
    palier: duNiveau(reglages.gains.palier, niveau),
    surprise: null,
    choix: 0,
    // Le scénario en cours { suite, visibles } (voir plus haut), ou null.
    scenario: null,
    // L'état d'avant la dernière pose, pour annulerCoup ; null s'il n'y a rien à annuler.
    annulation: null,
    dernierCoup: null,
    // Le dernier bonus employé, pour l'affichage ; remis à null par la pose suivante.
    dernierBonus: null,
  }
}

// --- Jouer ----------------------------------------------------------------

// L'aperçu se joue-t-il à ce niveau ? Oui aux niveaux 1 et 2 (BS58).
export const apercuJouable = (etat) => etat.niveau <= NIVEAU_APERCU_JOUABLE

// La pièce à la place `index` : de 0 à 2 la main, de 3 à 5 l'aperçu quand il se joue ; null si la
// place est vide, hors des six, ou si c'est une place de l'aperçu qui ne se joue pas.
export function pieceA(etat, index) {
  if (!Number.isInteger(index) || index < 0) return null
  const n = etat.reglages.piecesParTour
  if (index < n) return etat.enCours[index] ?? null
  if (index < 2 * n && apercuJouable(etat)) return etat.suivantes[index - n] ?? null
  return null
}

// Les places des pièces qu'on peut poser ou viser d'un bonus : celles de la main qui n'est pas
// finie, et celles de l'aperçu quand il se joue.
export function indicesEnJeu(etat) {
  const n = etat.reglages.piecesParTour
  const places = []
  for (let i = 0; i < 2 * n; i++) if (pieceA(etat, i)) places.push(i)
  return places
}

// Vide la place `index` de l'état `e` (copie), ou y met `pieceNeuve`.
function ranger(e, index, pieceNeuve = null) {
  const n = e.reglages.piecesParTour
  if (index < n) e.enCours[index] = pieceNeuve
  else e.suivantes[index - n] = pieceNeuve
}

// Pose la pièce à la place `index` (voir pieceA), son coin haut gauche en (ligne, col).
// Refusée (null) si la place est vide, si la pièce sort de la grille ou recouvre
// une case occupée.
export function poser(etat, index, ligne, col) {
  const enMain = pieceA(etat, index)
  if (!enMain || !tient(etat, enMain.id, ligne, col)) return null
  const p = piece(enMain.id)
  const { reglages } = etat
  const e = cloner(etat)
  e.annulation = instantane(etat)
  e.dernierBonus = null

  const casesPosees = p.cases.map((c) => ({ ligne: ligne + c.ligne, col: col + c.col }))
  casesPosees.forEach((c, i) => { e.grille[c.ligne][c.col] = enMain.couleurs ? enMain.couleurs[i] : enMain.couleur })

  // Lignes et colonnes pleines, effacées toutes en même temps : une case à leur
  // croisement ne disparaît qu'une fois.
  const lignes = rangs(reglages.lignes).filter((l) => e.grille[l].every((v) => v !== null))
  const colonnes = rangs(reglages.colonnes).filter((k) => e.grille.every((r) => r[k] !== null))
  const casesDisparues = []
  for (let l = 0; l < reglages.lignes; l++) {
    for (let k = 0; k < reglages.colonnes; k++) {
      if (lignes.includes(l) || colonnes.includes(k)) casesDisparues.push({ ligne: l, col: k, couleur: e.grille[l][k] })
    }
  }
  for (const c of casesDisparues) e.grille[c.ligne][c.col] = null

  const effaces = lignes.length + colonnes.length
  e.serie = effaces > 0 ? etat.serie + 1 : 0
  const multiplicateur = effaces > 0 ? Math.min(e.serie, reglages.plafondSerie) : 1
  const points = multiplicateur *
    (casesPosees.length * reglages.pointsParCase + casesDisparues.length * reglages.pointsParCaseEffacee * effaces)
  const grilleVidee = e.grille.every((r) => r.every((v) => v === null))
  // La grille vidée rapporte des points en plus (BS64), hors série, comptés pour le défi et le palier.
  const pointsGrilleVidee = grilleVidee ? duNiveau(reglages.gains.pointsGrilleVidee ?? 0, e.niveau) : 0
  e.score += points + pointsGrilleVidee
  e.coups += 1

  ranger(e, index)
  e.scenario = sansPiece(e.scenario, enMain.id, ligne, col)
  const { gains, defiFini, surprise } = gagner(e, enMain, { lignes, colonnes, casesDisparues, ligne, col, grilleVidee })
  e.annulation.gagnes = appliquerGains(e, gains)
  // Une grille vidée change l'entrée des couleurs avant le prochain tirage.
  if (grilleVidee) {
    e.couleurs = couleursSuivantes(e.couleurs, () => aleatoire(e, 'hasardCouleurs'))
    recolorer(e)
  }
  const apercuAvant = e.suivantes
  const nouveauTour = finDeTour(e) || (remplirApercu(e), false)
  // La main qui est arrivée n'est pas l'aperçu annoncé : le filet des niveaux faciles l'a remplacée.
  const mainRemplacee = nouveauTour && e.enCours !== apercuAvant

  e.dernierCoup = {
    index,
    // Posée depuis l'aperçu (niveaux 1 et 2).
    apercu: index >= reglages.piecesParTour,
    piece: enMain.id,
    ligne,
    col,
    casesPosees,
    lignes,
    colonnes,
    casesDisparues,
    points,
    pointsGrilleVidee,
    multiplicateur,
    serie: e.serie,
    grilleVidee,
    nouvelleEntree: grilleVidee ? LISTE[e.couleurs.entree].id : null,
    gains,
    defiFini,
    surprise,
    nouveauTour,
    mainRemplacee,
    bloquee: bloquee(e),
    perdue: perdue(e),
  }
  return e
}

// Quand les trois pièces sont posées ou retirées, l'aperçu passe en main et un nouvel
// aperçu est tiré. Rend vrai si un nouveau tour commence.
//
// Filet des niveaux faciles (BS51, niveaux.js) : si le joueur a rendu l'aperçu impossible à
// poser en entier, la main n'est pas cet aperçu mais un tirage neuf, garanti sur la grille réelle,
// et le nouvel aperçu se tire à partir d'elle. Une main dont la recherche épuise son budget reste.
//
// Les besoins (BS62) : de même, si la main termine moins de lignes et de colonnes presque pleines que ne le
// ferait une main du catalogue, elle est tirée de nouveau, avec la même chance, pour en terminer le plus.
//
// Garantie d'effacement (BS55) : aux niveaux faciles, si aucune pièce de la main ne peut effacer
// une ligne ou une colonne sur la grille réelle alors qu'une pièce de la table le pourrait, la main
// est tirée de nouveau pour en contenir une. La chance en est pleine au niveau 1 et s'estompe jusqu'au
// niveau 6 (aideDuNiveau). La main impossible à poser est remplacée dans les mêmes conditions de chance.
//
// Aperçu joué en avance (BS58) : la main qui arrive peut compter moins de trois pièces (places de
// l'aperçu déjà posées). Si elle n'en compte aucune, elle est un tirage neuf, garanti comme les autres.
function finDeTour(e) {
  if (!e.enCours.every((x) => x === null)) return false
  e.enCours = e.suivantes
  // Aux niveaux 1 et 2 (BS79), la future main annoncée arrive telle quelle : pas de gros coups qui la changent.
  const imposees = gardeLaMain(e) ? [] : grosCoupsDeLaMain(e)
  if (typeof e.reglages.scenario === 'function' && distribuerParScenario(e, imposees)) {
    e.tours += 1
    return true
  }
  // Le scénario ne trouve rien : le tirage garanti, et plus de scénario d'avant, qui ne tient plus.
  e.scenario = null
  distribuerParLeTirage(e)
  e.tours += 1
  return true
}

// L'aperçu vidé avant la main (BS75, niveaux 1 et 2) : la grille a changé depuis son tirage, il est rempli aussitôt par un
// tirage sur la grille réelle, à la suite des pièces restées en main (qui ne changent pas) : d'abord ce qui manque à la grille
// pour ses gros coups (grosCoups, la main en tête), puis le scénario qui la vide, la main et ces pièces pour pièces fixes ; à
// défaut, le tirage garanti. Rend vrai si l'aperçu a été rempli.
function remplirApercu(e) {
  const n = e.reglages.piecesParTour
  const main = e.enCours.filter(Boolean).map((x) => x.id)
  if (main.length === 0 || e.suivantes.length === 0 || e.suivantes.some(Boolean)) return false
  const { scenario } = e.reglages
  const grille = () => e.grille.map((r) => [...r])
  const { avec: extras, conseils } = apercuUtile(e, main)
  if (typeof scenario === 'function') {
    for (const avec of extras.length > 0 ? [extras, []] : [[]]) {
      const plan = scenario({
        grille: grille(),
        niveau: e.niveau,
        fixes: [...main, ...avec],
        conseils: avec.length > 0 ? conseils : [],
        aleatoire: () => aleatoire(e),
        besoin: n - avec.length,
      })
      if (!plan || plan.impossible) continue
      const ajout = plan.suite.slice(plan.dejaPosees, plan.dejaPosees + n - avec.length).map((x) => x.id)
      if (avec.length + ajout.length !== n) continue
      e.suivantes = habiller(e, [...avec, ...ajout])
      e.scenario = { suite: plan.suite, visibles: plan.dejaPosees + ajout.length }
      return true
    }
  }
  e.scenario = null
  e.suivantes = tirer(e, n)
  return true
}

// Ce que la grille réclame pour la future main des niveaux 1 et 2 (BS75, BS81), la main `main` restant telle qu'elle est : { avec, conseils },
// les pièces à donner en tête de la future main (une suite qui finit le tableau, les gros coups, les creux, voir grosCoups) et leurs
// places. Vide si la grille ne demande rien, ou si le niveau ne regarde pas de plus près.
function apercuUtile(e, main) {
  const { grosCoups } = e.reglages
  if (typeof grosCoups !== 'function') return { avec: [], conseils: [] }
  const r = grosCoups({ grille: e.grille.map((x) => [...x]), niveau: e.niveau, main, nombre: main.length + e.reglages.piecesParTour })
  // La main reste telle qu'elle est : un gros coup qui la changerait n'est pas pris.
  if (r && memesIds(r.main.slice(0, main.length), main)) return { avec: r.main.slice(main.length), conseils: r.imposees }
  return { avec: [], conseils: [] }
}

// Le tirage d'avant le scénario (BS51, BS55, BS62) : la main qui arrive est l'aperçu, remplacée au besoin, et un
// aperçu se tire sur la grille réelle.
function distribuerParLeTirage(e) {
  const vide = e.enCours.every((x) => x === null)
  const garde = !vide && gardeLaMain(e)
  // Aux niveaux 1 et 2 (BS79), seul le cas limite remplace la main annoncée : aucune pièce ne se pose nulle part.
  const impossible = !vide && (garde ? aucunePiecePosable(e) : mainImpossible(e))
  const sansEffacement = !vide && !garde && !impossible && (mainSansEffacement(e) || mainSansBesoin(e))
  if (vide || impossible || sansEffacement) {
    const exigerEfface = e.niveau < NIVEAU_DIFFICILE && aleatoire(e) < aideDuNiveau(e.niveau)
    if (vide || impossible || exigerEfface) {
      e.enCours = []
      e.suivantes = []
      e.enCours = tirer(e, e.reglages.piecesParTour, exigerEfface)
    }
  }
  e.suivantes = tirer(e, e.reglages.piecesParTour)
}

// --- Le scénario (BS63) ---

const dimDe = (e) => ({ hauteur: e.reglages.lignes, largeur: e.reglages.colonnes, plein: (1 << e.reglages.colonnes) - 1 })

// Le scénario une fois la pièce `id` posée (en (l, k) si on le dit) : sa pose est retirée des poses visibles, celle
// qui a la même place, à défaut la première de la même pièce. null s'il n'y a pas de scénario, ou plus de pose de
// cette pièce (le scénario ne tient plus).
function sansPiece(scenario, id, l, k) {
  if (!scenario) return null
  const { suite, visibles } = scenario
  let i = -1
  for (let j = 0; j < visibles; j++) {
    if (suite[j].id !== id) continue
    if (suite[j].l === l && suite[j].k === k) { i = j; break }
    if (i < 0) i = j
  }
  if (i < 0) return null
  return { suite: [...suite.slice(0, i), ...suite.slice(i + 1)], visibles: visibles - 1 }
}

// Les gros coups (BS67) : la main qui arrive (e.enCours, l'aperçu d'avant) rate-t-elle un coup qui efface beaucoup de lignes d'un
// coup sur la grille réelle ? Alors ses pièces les moins utiles cèdent la place à celles qui le font. Rend les places { id, l, k }
// où les pièces ajoutées font leur coup (les conseils du scénario), vide s'il n'y a rien à changer. La main change de tableau :
// le moteur la compte comme remplacée (dernierCoup.mainRemplacee).
function grosCoupsDeLaMain(e) {
  const { grosCoups, scenario } = e.reglages
  if (typeof grosCoups !== 'function' || typeof scenario !== 'function') return []
  const places = e.enCours.flatMap((x, i) => (x ? [i] : []))
  if (places.length === 0) return []
  const r = grosCoups({ grille: e.grille.map((x) => [...x]), niveau: e.niveau, main: places.map((i) => e.enCours[i].id) })
  if (!r) return []
  const changees = places.filter((i, j) => e.enCours[i].id !== r.main[j])
  const neuves = habiller(e, changees.map((i) => r.main[places.indexOf(i)]))
  e.enCours = e.enCours.slice()
  changees.forEach((i, j) => { e.enCours[i] = neuves[j] })
  return r.imposees
}

// Un scénario neuf depuis la grille réelle, sans pièce imposée (sauf les gros coups de la grille, BS67) : les `nMain` premières
// pièces sont la main et les `nApercu` suivantes l'aperçu (leurs identifiants). Le scénario est posé dans e.scenario. null (et
// e.scenario inchangé) si le scénario ne trouve rien : le tirage garanti prend le relais.
function planNeuf(e, nMain, nApercu) {
  const { scenario, grosCoups } = e.reglages
  if (typeof scenario !== 'function') return null
  const grille = e.grille.map((r) => [...r])
  // Les gros coups de la grille sont les premières pièces imposées du scénario, posées là où elles font leur coup.
  // Aux niveaux 1 et 2 (BS81), ce que la grille réclame vaut aussi pour la future main : les places libres sont celles des six pièces.
  const nombre = finirDuNiveau(e.niveau) > 0 ? nMain + nApercu : nMain
  const gros = nMain > 0 && typeof grosCoups === 'function' ? grosCoups({ grille, niveau: e.niveau, main: [], nombre }) : null
  let plan = null
  if (gros) {
    plan = scenario({ grille, niveau: e.niveau, fixes: gros.imposees.map((x) => x.id), conseils: gros.imposees, aleatoire: () => aleatoire(e), besoin: nMain - gros.imposees.length + nApercu })
    if (plan && plan.impossible) plan = null
  }
  if (!plan) plan = scenario({ grille, niveau: e.niveau, fixes: [], aleatoire: () => aleatoire(e), besoin: nMain + nApercu })
  if (!plan || plan.impossible) return null
  const ids = plan.suite.slice(0, nMain + nApercu).map((x) => x.id)
  e.scenario = { suite: plan.suite, visibles: nMain + nApercu }
  return { main: ids.slice(0, nMain), apercu: ids.slice(nMain) }
}

// Les identifiants de ce qui reste à poser en main et dans l'aperçu.
const visiblesDe = (e) => [...e.enCours, ...e.suivantes].filter(Boolean).map((x) => x.id)
const memesIds = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

// Le scénario tient-il : ses poses visibles sont celles des pièces à poser (par défaut la main et l'aperçu), et rejouées
// sur la grille réelle elles la vident encore ?
function scenarioTient(e, visibles = visiblesDe(e)) {
  const sc = e.scenario
  if (!sc) return false
  return sc.visibles === visibles.length && memesIds(sc.suite.slice(0, sc.visibles).map((x) => x.id), visibles) &&
    videApres(versMasques(e.grille), sc.suite, dimDe(e))
}

// Un scénario à refaire en fond (BS63), pendant que le joueur joue : la demande à faire à reglages.scenario (ou à son
// équivalent dans un fil à part), ou null s'il n'y a rien à faire (pas de scénario dans les réglages, ou il tient encore).
// Le joueur a posé une pièce ailleurs que le témoin : le scénario d'avant ne vide plus la grille, et la main qui finira
// ce tour demandera le sien ; refait avant, il lui est donné tout de suite (accepterScenario), sans attendre la fin du tour.
export function requeteScenario(etat) {
  if (typeof etat.reglages.scenario !== 'function' || scenarioTient(etat)) return null
  const main = etat.enCours.filter(Boolean)
  if (main.length === 0) return null
  const sc = etat.scenario
  return {
    grille: etat.grille.map((r) => r.map((v) => (v === null ? null : 1))),
    niveau: etat.niveau,
    fixes: main.map((x) => x.id),
    apres: etat.suivantes.filter(Boolean).map((x) => x.id),
    conseils: sc ? sc.suite.slice(0, sc.visibles) : [],
    besoin: etat.reglages.piecesParTour,
    // Le hasard du scénario : de l'état de la partie, sans l'avancer ; la même demande donne le même scénario.
    graine: ((etat.hasard ^ Math.imul(etat.coups + 1, 0x9e3779b1)) >>> 0),
  }
}

// Le scénario `plan` (la réponse de planifier à la demande `requete`) devient celui de la partie, si l'état d'aujourd'hui
// s'y prête : le niveau est le même, les pièces à poser sont celles de la demande (moins celles posées depuis, dont la pose
// quitte le scénario), et il vide encore la grille réelle. Sinon rien ne change (une autre demande est partie depuis). Rend l'état.
export function accepterScenario(etat, requete, plan) {
  if (!plan || plan.impossible || !Array.isArray(plan.suite) || requete.niveau !== etat.niveau) return etat
  let sc = { suite: plan.suite, visibles: plan.dejaPosees }
  const restantes = visiblesDe(etat)
  for (const id of [...requete.fixes, ...requete.apres]) {
    const i = restantes.indexOf(id)
    if (i >= 0) restantes.splice(i, 1)
    else sc = sansPiece(sc, id)
    if (!sc) return etat
  }
  if (restantes.length > 0 || !videApres(versMasques(etat.grille), sc.suite, dimDe(etat))) return etat
  return { ...etat, scenario: sc }
}

// Le nouvel aperçu quand la main finie laisse place à l'ancien aperçu : la suite du scénario si ses poses vident
// encore la grille réelle, sinon un scénario refait depuis elle, la main pour pièces imposées. Rend faux si le
// scénario ne trouve rien (le tirage garanti s'en charge, e est alors intact hormis le hasard avancé).
function distribuerParScenario(e, imposees = []) {
  const n = e.reglages.piecesParTour
  const main = e.enCours.filter(Boolean)
  const sc = e.scenario
  const vide = main.length === 0
  const besoin = vide ? 2 * n : n
  // Aux niveaux 1 et 2 (BS81), la future main qui arrive donne d'abord ce que la grille d'aujourd'hui réclame (finir le tableau, les
  // gros coups) : la suite du scénario d'avant n'est reprise que si la grille ne réclame rien de plus.
  // Une main dont aucune pièce ne se pose nulle part est remplacée d'abord (BS79), comme quand le scénario la trouve impossible.
  if (!vide && gardeLaMain(e) && finirDuNiveau(e.niveau) > 0 && aucunePiecePosable(e)) return neufParScenario(e)
  const { avec, conseils: places } = vide || !gardeLaMain(e) ? { avec: [], conseils: [] } : apercuUtile(e, main.map((x) => x.id))
  if (avec.length === 0 && sc && sc.suite.length - sc.visibles >= besoin && scenarioTient(e, main.map((x) => x.id))) {
    const ids = sc.suite.slice(sc.visibles, sc.visibles + besoin).map((x) => x.id)
    if (vide) {
      e.enCours = habiller(e, ids.slice(0, n))
      e.suivantes = habiller(e, ids.slice(n))
    } else {
      e.suivantes = habiller(e, ids)
    }
    e.scenario = { suite: sc.suite, visibles: sc.visibles + besoin }
    return true
  }
  if (vide) return neufParScenario(e)
  // Avec ce que la grille réclame pour la future main ; si la main et ces pièces ne se posent pas toutes, la main seule, comme avant.
  let plan = null
  let ajout = []
  for (const piecesEnPlus of avec.length > 0 ? [avec, []] : [[]]) {
    plan = e.reglages.scenario({
      grille: e.grille.map((r) => [...r]),
      niveau: e.niveau,
      fixes: [...main.map((x) => x.id), ...piecesEnPlus],
      conseils: (piecesEnPlus.length > 0 ? places : []).concat(imposees, sc ? sc.suite.slice(0, sc.visibles) : []),
      aleatoire: () => aleatoire(e),
      besoin: besoin - piecesEnPlus.length,
    })
    if (plan && !plan.impossible) { ajout = piecesEnPlus; break }
  }
  if (!plan) return false
  if (plan.impossible) {
    // La main ne se pose pas en entier : aux niveaux faciles elle est remplacée (le filet, BS51) ; plus haut elle reste
    // et le joueur s'est mis dans l'impasse, l'aperçu est tiré sur la grille réelle.
    if (e.niveau < NIVEAU_DIFFICILE && !gardeLaMain(e)) return neufParScenario(e)
    // Aux niveaux 1 et 2 (BS79), la main annoncée reste, sauf si aucune de ses pièces ne se pose nulle part.
    if (gardeLaMain(e) && aucunePiecePosable(e)) return neufParScenario(e)
    const neuf = planNeuf(e, 0, n)
    if (!neuf) return false
    e.scenario = null
    e.suivantes = habiller(e, neuf.apercu)
    return true
  }
  e.suivantes = habiller(e, [...ajout, ...plan.suite.slice(plan.dejaPosees, plan.dejaPosees + n - ajout.length).map((x) => x.id)])
  e.scenario = { suite: plan.suite, visibles: plan.dejaPosees + n - ajout.length }
  return true
}

// La main et l'aperçu d'un scénario neuf sur la grille réelle (main vide, ou main impossible remplacée).
function neufParScenario(e) {
  const n = e.reglages.piecesParTour
  const sauve = { enCours: e.enCours, suivantes: e.suivantes }
  e.enCours = []
  e.suivantes = []
  const neuf = planNeuf(e, n, n)
  if (!neuf) {
    e.enCours = sauve.enCours
    e.suivantes = sauve.suivantes
    return false
  }
  e.enCours = habiller(e, neuf.main)
  e.suivantes = habiller(e, neuf.apercu)
  return true
}

// Aux niveaux où la future main se joue (1 et 2, BS79), les pièces déjà montrées ne changent plus d'elles-mêmes.
const gardeLaMain = (e) => apercuJouable(e)

// Aucune pièce de la main ne se pose nulle part sur la grille réelle : la partie serait perdue par le tirage.
function aucunePiecePosable(e) {
  const { lignes, colonnes } = e.reglages
  return e.enCours.filter(Boolean).every((x) => {
    for (let l = 0; l < lignes; l++) for (let k = 0; k < colonnes; k++) if (tient(e, x.id, l, k)) return false
    return true
  })
}

function mainImpossible(e) {
  const { mainPosable } = e.reglages
  if (e.niveau >= NIVEAU_DIFFICILE || typeof mainPosable !== 'function') return false
  const { posable, epuise } = mainPosable(e.grille, e.enCours.filter(Boolean).map((x) => x.id))
  return !posable && !epuise
}

// Aux niveaux faciles : la main qui arrive n'a aucune pièce à poser qui efface, alors qu'une pièce
// du tirage du niveau (poids non nul) le ferait sur la grille du moment.
function mainSansEffacement(e) {
  const { mainEfface } = e.reglages
  if (e.niveau >= NIVEAU_DIFFICILE || typeof mainEfface !== 'function') return false
  const possibles = poidsDesPieces(e.niveau).filter((q) => q.poids > 0).map((q) => q.id)
  const { efface, possible } = mainEfface(e.grille, e.enCours.filter(Boolean).map((x) => x.id), possibles)
  return !efface && possible
}

// Aux niveaux faciles (BS62) : la main qui arrive termine moins de lignes et de colonnes presque pleines
// (au plus trois cases à combler) que ne le ferait une main du catalogue de même taille.
function mainSansBesoin(e) {
  const { mainBesoins } = e.reglages
  if (e.niveau >= NIVEAU_DIFFICILE || typeof mainBesoins !== 'function') return false
  const { couverts, atteignables } = mainBesoins(e.grille, e.enCours.filter(Boolean).map((x) => x.id))
  return couverts < atteignables
}

// Ce qu'annulerCoup rend : l'état d'une partie hors réserve et niveau, en données simples.
// La réserve n'y figure pas : annulerCoup en retire seulement ce que la pose a rapporté.
function instantane(etat) {
  return {
    grille: etat.grille.map((r) => [...r]),
    enCours: etat.enCours.map((x) => x && { ...x }),
    suivantes: etat.suivantes.map((x) => x && { ...x }),
    score: etat.score,
    coups: etat.coups,
    tours: etat.tours,
    serie: etat.serie,
    hasard: etat.hasard,
    hasardGains: etat.hasardGains,
    hasardCouleurs: etat.hasardCouleurs,
    couleurs: { ...etat.couleurs },
    defi: { ...etat.defi },
    palier: etat.palier,
    surprise: etat.surprise && { ...etat.surprise },
    choix: etat.choix,
    scenario: etat.scenario,
    // Les bonus que la pose rapportera à la réserve (rempli par poser, une fois les gains
    // connus) : annulerCoup les retire avec la pose, sans toucher au reste de la réserve.
    gagnes: reserveVide(),
  }
}

// La pièce à la place `index` peut-elle se poser en (ligne, col) ?
export function peutPoser(etat, index, ligne, col) {
  const enMain = pieceA(etat, index)
  return Boolean(enMain) && tient(etat, enMain.id, ligne, col)
}

// Toutes les places { ligne, col } où la pièce à `index` peut se poser.
export function positionsPossibles(etat, index) {
  const enMain = pieceA(etat, index)
  if (!enMain) return []
  return positionsDe(etat, enMain.id)
}

// Les places (index) des pièces qu'on peut poser (main, et aperçu aux niveaux 1 et 2) qui tiennent
// quelque part. Une pièce tournable (BS65) compte si l'une de ses orientations tient : on la tourne autant qu'on veut.
export function piecesJouables(etat) {
  return indicesEnJeu(etat).filter((i) => {
    const x = pieceA(etat, i)
    return (x.tournable ? orientationsDe(x.id) : [x.id]).some((id) => positionsDe(etat, id, 1).length > 0)
  })
}

// Les orientations d'une pièce, la sienne d'abord, chacune une fois.
function orientationsDe(id) {
  const ids = [id]
  for (let suivante = pieceSuivante(id); suivante !== id; suivante = pieceSuivante(suivante)) ids.push(suivante)
  return ids
}

// Aucune pièce qu'on peut poser ne tient nulle part.
export const bloquee = (etat) => piecesJouables(etat).length === 0

// Où une pièce du catalogue tiendrait sur la grille de l'état ; au plus `max` places.
function positionsDe(etat, id, max = Infinity) {
  const p = piece(id)
  const places = []
  for (let l = 0; l + p.hauteur <= etat.reglages.lignes; l++) {
    for (let k = 0; k + p.largeur <= etat.reglages.colonnes; k++) {
      if (tient(etat, id, l, k)) places.push({ ligne: l, col: k })
      if (places.length >= max) return places
    }
  }
  return places
}

function tient(etat, id, ligne, col) {
  const p = piece(id)
  if (!p || !Number.isInteger(ligne) || !Number.isInteger(col)) return false
  if (ligne < 0 || col < 0 || ligne + p.hauteur > etat.reglages.lignes || col + p.largeur > etat.reglages.colonnes) return false
  return p.cases.every((c) => etat.grille[ligne + c.ligne][col + c.col] === null)
}

// --- Bonus -----------------------------------------------------------------

// Un bonus est employé quand on veut ; chaque effet est refusé (null, rien ne change,
// aucun bonus consommé) s'il n'y en a plus de cette sorte ou s'il ne peut rien faire.

// Ajoute `n` bonus de cette sorte à la réserve (plafonnée : le surplus est perdu).
// Rend un nouvel état ; le même si la sorte est inconnue.
export function gagnerBonus(etat, sorte, n = 1) {
  const reserve = ajouterBonus(etat.reserve, sorte, n)
  return reserve === etat.reserve ? etat : { ...etat, reserve }
}

// Grille vidée : le gain est « au choix ». Il attend dans etat.choix (le nombre de choix
// non faits) ; choisirBonus en consomme un et ajoute à la réserve la sorte choisie (plafond
// comme tout gain : le surplus est perdu). Refusé (null, rien ne change) s'il n'y a aucun
// choix en attente ou si la sorte est inconnue. Choisir empêche d'annuler la pose, comme
// employer un bonus : le gain qu'on vient de prendre ne doit pas se gagner deux fois.
export function choisirBonus(etat, sorte) {
  if (!(etat.choix > 0) || !sorteValide(sorte)) return null
  const e = cloner(etat)
  e.choix -= 1
  e.reserve = ajouterBonus(etat.reserve, sorte)
  e.annulation = null
  e.dernierCoup = null
  e.dernierBonus = { sorte: 'choisir', choisie: sorte, ajoute: e.reserve[sorte] > etat.reserve[sorte] }
  return e
}

// Le bonus de cette sorte est-il employable maintenant (en réserve, et son effet
// possible) ? `index` est la place de la pièce visée, pour supprimer et tourner.
export function peutUtiliser(etat, sorte, index) {
  if (!(etat.reserve[sorte] > 0)) return false
  const enMain = pieceA(etat, index)
  switch (sorte) {
    case 'supprimer': return Boolean(enMain)
    case 'tourner': return Boolean(enMain) && !enMain.tournable && pieceSuivante(enMain.id) !== enMain.id
    case 'changer': return true
    case 'annuler': return etat.annulation !== null
    default: return false
  }
}

// Début d'un effet : copie de l'état, un bonus de moins, plus rien à annuler (sauf
// pour l'annulation elle-même, qui lit l'ancien état), ni coup à rejouer à l'écran.
function employer(etat, sorte, index) {
  if (!peutUtiliser(etat, sorte, index)) return null
  const e = cloner(etat)
  e.reserve = retirerBonus(etat.reserve, sorte)
  e.annulation = null
  e.dernierCoup = null
  return e
}

// Supprimer : la pièce à la place `index` (main, ou aperçu aux niveaux 1 et 2) disparaît, le tour
// continue avec les autres ; il finit quand les trois de la main sont posées ou retirées.
export function supprimerPiece(etat, index) {
  const e = employer(etat, 'supprimer', index)
  if (!e) return null
  const retiree = pieceA(e, index).id
  ranger(e, index)
  // La pièce retirée n'est plus dans le scénario : il ne vide plus la grille, il sera refait à la fin du tour.
  e.scenario = sansPiece(e.scenario, retiree)
  const nouveauTour = finDeTour(e) || (remplirApercu(e), false)
  e.dernierBonus = { sorte: 'supprimer', index, piece: retiree, nouveauTour }
  return e
}

// Tourner (BS65) : un seul bonus rend la pièce tournable, jusqu'à sa pose (ou son retrait) ; elle fait
// aussitôt un quart de tour (voir pieceSuivante), puis tournerLibre la tourne autant qu'on veut sans autre
// bonus. Refusé pour une pièce qui n'a qu'une orientation, ou qui est déjà tournable (le bonus serait perdu).
export function tournerPiece(etat, index) {
  const e = employer(etat, 'tourner', index)
  if (!e) return null
  pivoter(e, index, true)
  return e
}

// Un quart de tour de plus d'une pièce déjà tournable : aucun bonus dépensé. Refusé (null) si la pièce n'est pas
// tournable. Comme poser et contrairement aux bonus, il laisse l'annulation de la pose d'avant : la pièce y revient telle
// qu'elle était alors, sans que rien soit perdu.
export function tournerLibre(etat, index) {
  const x = pieceA(etat, index)
  if (!x || !x.tournable || pieceSuivante(x.id) === x.id) return null
  const e = cloner(etat)
  e.dernierCoup = null
  pivoter(e, index, false)
  return e
}

// Ranger (BS76) : la pièce à la place `de` va à la place `vers` (voir pieceA : 0 à 2 la main, 3 à 5 la future main). Une place
// vide la reçoit, une place occupée échange sa pièce avec elle : la main et la future main gardent chacune leurs trois places,
// le joueur met de côté une pièce qu'il ne veut pas poser tout de suite. Réservé aux niveaux où la future main se joue (1 et 2) ;
// refusé (null) ailleurs, pour une place hors des six, la même place ou une place de départ vide. Ce n'est pas un coup : ni point,
// ni coup compté, ni défi, ni bonus dépensé, et l'annulation de la pose d'avant reste. Les pièces gardent leur état (tournable, couleurs,
// surprise), et le scénario aussi : il ne compte que les pièces visibles, peu importe leur rangée. Si la main se vide (sa dernière
// pièce est partie dans la future main), le tour finit comme à une pose : la future main passe en main.
export function deplacerPiece(etat, de, vers) {
  if (!apercuJouable(etat)) return null
  const n = etat.reglages.piecesParTour
  const placeValide = (i) => Number.isInteger(i) && i >= 0 && i < 2 * n
  if (!placeValide(de) || !placeValide(vers) || de === vers) return null
  const enMain = pieceA(etat, de)
  if (!enMain) return null
  const e = cloner(etat)
  const autre = pieceA(e, vers)
  ranger(e, de, autre)
  ranger(e, vers, copiePiece(enMain))
  e.dernierCoup = null
  // La future main vidée avant la main (sa dernière pièce est venue en main) est remplie aussitôt (BS75).
  const nouveauTour = finDeTour(e) || (remplirApercu(e), false)
  e.dernierBonus = { sorte: 'ranger', de, vers, echange: autre !== null, nouveauTour }
  return e
}

// Peut-on ranger la pièce de la place `de` à la place `vers` ?
export const peutDeplacer = (etat, de, vers) => deplacerPiece(etat, de, vers) !== null

// La pièce de la place `index` de `e` (copie) passe à son orientation suivante ; `rendre` la marque tournable.
function pivoter(e, index, rendre) {
  const avant = pieceA(e, index)
  const tournee = { ...avant, id: pieceSuivante(avant.id) }
  if (rendre) tournee.tournable = true
  if (avant.couleurs) {
    tournee.couleurs = couleursTournees(avant)
    // La couleur d'une pièce mélangée est celle de sa première case.
    tournee.couleur = tournee.couleurs[0]
  }
  // La case surprise tourne avec la pièce : un quart de tour horaire envoie (l, c) en
  // (c, hauteur - 1 - l), comme le catalogue (pieces.js).
  if (avant.surprise) tournee.surprise = { ligne: avant.surprise.col, col: piece(avant.id).hauteur - 1 - avant.surprise.ligne }
  ranger(e, index, tournee)
  // Tournée, la pièce n'est plus celle du scénario : sa pose y est retirée, il sera refait à la fin du tour.
  e.scenario = sansPiece(e.scenario, avant.id)
  e.dernierBonus = { sorte: 'tourner', index, avant: avant.id, apres: tournee.id, ...(rendre ? {} : { libre: true }) }
}

// Changer aux niveaux 1 et 2 (BS81) : au lieu d'un scénario neuf, la main et la future main reçoivent les pièces utiles de la grille, la
// meilleure d'abord (reglages.utiles, scenario.js : choisirUtiles) : celles qui finissent le tableau, puis celles des plus gros coups,
// chacune dans le sens que la grille demande. Les changements qui se suivent sur la même grille parcourent cette liste (etat.proposees
// retient ce qui a déjà été donné, la liste reprend au début une fois parcourue). Les pièces montrées avant le premier changement, elles,
// peuvent revenir : elles sont remplacées aussi, la meilleure ne doit pas se perdre. Si la
// grille n'a pas assez de pièces utiles, le scénario donne le reste. Rend { main, apercu } (identifiants) et pose le scénario, ou null
// (pas de pièces utiles, ou pas de niveau qui les cherche) : le scénario neuf prend alors le relais.
function changerParLesUtiles(e, nMain, nApercu) {
  const { utiles, scenario } = e.reglages
  if (typeof utiles !== 'function' || typeof scenario !== 'function' || finirDuNiveau(e.niveau) === 0 || nMain + nApercu === 0) return null
  const cle = e.grille.map((r) => r.map((v) => (v === null ? 0 : 1)).join('')).join('/')
  const deja = e.proposees && e.proposees.cle === cle ? e.proposees.ids : []
  const grille = e.grille.map((r) => [...r])
  const r = utiles({ grille, niveau: e.niveau, nombre: nMain + nApercu, nMain, deja })
  if (r.ids.length === 0) return null
  const main = r.ids.slice(0, nMain)
  const apres = r.ids.slice(nMain)
  const manque = nMain + nApercu - r.ids.length
  const plan = scenario({ grille, niveau: e.niveau, fixes: main, apres, conseils: r.poses, aleatoire: () => aleatoire(e), besoin: manque })
  if (!plan || plan.impossible) return null
  e.proposees = { cle, ids: r.recommence ? r.ids : [...deja, ...r.ids] }
  const ajout = plan.suite.slice(plan.dejaPosees, plan.dejaPosees + manque).map((x) => x.id)
  e.scenario = { suite: plan.suite, visibles: plan.dejaPosees + manque }
  const aMain = nMain - main.length
  // Les pièces se montrent dans l'ordre du scénario (la main, puis la future main), celui où le témoin les pose.
  const ordre = plan.suite.slice(0, plan.dejaPosees).map((x) => x.id)
  return { main: [...ordre.slice(0, main.length), ...ajout.slice(0, aMain)], apercu: [...ordre.slice(main.length), ...ajout.slice(aMain)] }
}

// Changer : les pièces restantes du tour sont retirées et remplacées, aux mêmes places
// et en même nombre, par un tirage neuf ; l'aperçu est tiré de nouveau avec elles. Le
// tirage garanti s'applique comme au début d'une partie : les pièces neuves se posent,
// puis celles de l'aperçu. Retirer aussi l'aperçu est la manière la plus simple de
// tenir la garantie, et l'aperçu montré reste la vérité. Les places de l'aperçu déjà posées
// (niveaux 1 et 2, BS58) restent vides : changer ne rend aucune pièce posée.
export function changerPieces(etat) {
  const e = employer(etat, 'changer')
  if (!e) return null
  const anciennes = e.enCours.map((x) => x && x.id)
  const places = e.enCours.flatMap((x, i) => (x ? [i] : []))
  const placesApercu = e.suivantes.flatMap((x, i) => (x ? [i] : []))
  e.enCours = e.enCours.map(() => null)
  // L'aperçu va être retiré aussi : une surprise qu'il portait ne compte plus.
  e.suivantes = e.suivantes.map(() => null)
  // Un scénario neuf depuis la grille réelle donne les pièces de la main puis celles de l'aperçu ; à défaut, le tirage garanti.
  e.scenario = null
  // Aux niveaux 1 et 2 (BS81), les pièces utiles de la grille, l'une après l'autre ; à défaut, le scénario neuf.
  const plan = changerParLesUtiles(e, places.length, placesApercu.length) ?? planNeuf(e, places.length, placesApercu.length)
  const neuves = plan ? habiller(e, plan.main) : tirer(e, places.length)
  places.forEach((place, i) => { e.enCours[place] = neuves[i] })
  const neuvesApercu = plan ? habiller(e, plan.apercu) : placesApercu.length > 0 ? tirer(e, placesApercu.length) : []
  placesApercu.forEach((place, i) => { e.suivantes[place] = neuvesApercu[i] })
  e.dernierBonus = { sorte: 'changer', anciennes, neuves: e.enCours.map((x) => x && x.id) }
  return e
}

// Le niveau change en cours de partie (BS55) et vaut tout de suite : les pièces déjà en main et dans
// l'aperçu restent comme elles sont, les tirages suivants (le scénario qui suit, BS63) et le prochain défi suivent le nouveau
// niveau. Rien d'autre ne bouge, et annuler un coup ne ramène pas l'ancien niveau (le niveau
// n'est pas dans l'instantané). Refusé (null) si le niveau n'est pas de 1 à 10.
export function changerNiveau(etat, niveau) {
  if (!niveauValide(niveau)) return null
  if (niveau === etat.niveau) return etat
  const e = cloner(etat)
  e.niveau = niveau
  // Le scénario déjà imaginé garde ses pièces visibles, mais plus ce qui suit : le niveau neuf imagine la suite (en fond,
  // ou à la fin du tour), de la longueur et de la complexité qu'il demande.
  if (e.scenario) e.scenario = { suite: e.scenario.suite.slice(0, e.scenario.visibles), visibles: e.scenario.visibles }
  return e
}

// Annuler : rend l'état exact d'avant la dernière pose (grille, score, série, pièces du
// tour, aperçu, compteurs, état du hasard, défi, palier, surprise, choix en attente : la
// suite reste cohérente). Les bonus que cette pose avait rapportés sont retirés de la
// réserve : annuler ne permet pas de les gagner deux fois. Un seul coup en
// arrière, jamais deux de suite ; le bonus consommé n'est pas rendu. Refusé s'il n'y a
// pas de coup à annuler : début de partie, coup déjà annulé, ou bonus de supprimer,
// tourner ou changer employé depuis la pose (il a touché aux pièces que l'état d'avant
// contient, et le rendre gaspillerait ce bonus).
export function annulerCoup(etat) {
  const e = employer(etat, 'annuler')
  if (!e) return null
  const avant = etat.annulation
  e.grille = avant.grille.map((r) => [...r])
  e.enCours = avant.enCours.map((x) => x && copiePiece(x))
  e.suivantes = avant.suivantes.map((x) => x && copiePiece(x))
  e.score = avant.score
  e.coups = avant.coups
  e.tours = avant.tours
  e.serie = avant.serie
  e.hasard = avant.hasard
  e.hasardGains = avant.hasardGains
  e.hasardCouleurs = avant.hasardCouleurs
  e.couleurs = { ...avant.couleurs }
  e.defi = { ...avant.defi }
  e.palier = avant.palier
  e.surprise = avant.surprise && { ...avant.surprise }
  e.choix = avant.choix
  e.scenario = avant.scenario ?? null
  // Les bonus gagnés par la pose s'en vont avec elle (le choix en attente aussi, plus haut) ;
  // celui qu'on vient d'employer n'est pas rendu.
  for (const sorte of SORTES) e.reserve[sorte] = Math.max(0, e.reserve[sorte] - avant.gagnes[sorte])
  e.dernierBonus = { sorte: 'annuler' }
  return e
}

// Les sortes de bonus de la réserve qui peuvent changer une partie bloquée : supprimer
// et changer s'il y en a un ; annuler s'il y a un coup à annuler ; tourner si l'une des
// pièces en main, pas encore tournable, se pose dans une autre orientation (un seul bonus
// donne toutes les orientations, BS65).
export function bonusUtiles(etat) {
  return SORTES.filter((sorte) => (sorte === 'tourner' ? tournerUtile(etat) : peutUtiliser(etat, sorte, indicesEnJeu(etat)[0])))
}

function tournerUtile(etat) {
  return etat.reserve.tourner > 0 && indicesEnJeu(etat).some((index) => {
    const x = pieceA(etat, index)
    return !x.tournable && orientationsDe(x.id).slice(1).some((id) => positionsDe(etat, id, 1).length > 0)
  })
}

// La partie est perdue quand aucune pièce restante ne se pose et qu'aucun bonus de la
// réserve ne peut changer cela. Tant qu'il en existe un, la partie continue : le joueur
// doit l'utiliser (un « supprimer » compte même s'il y a plus de pièces bloquées que de
// bonus : il faut aller au bout).
// Un bonus « au choix » en attente (grille vidée) compte aussi : il peut donner supprimer ou changer.
export const perdue = (etat) => bloquee(etat) && etat.choix === 0 && bonusUtiles(etat).length === 0

// --- Gains ------------------------------------------------------------------

// Les gains que la pose vient de mériter, d'après le coup (grille déjà effacée, score et
// compteurs à jour) : le défi, le palier et la case surprise y sont décidés et l'état `e`
// les reflète. Rend { gains, defiFini, surprise } : la liste [{ cause, sorte }] dans l'ordre
// de gains.js, comment le défi a fini ('reussi', 'rate' ou null), ce qu'il est advenu de la
// case surprise ('posee', 'gagnee', 'perdue' ou null).
function gagner(e, enMain, { lignes, colonnes, casesDisparues, ligne, col, grilleVidee }) {
  const g = e.reglages.gains
  const gains = gainsDeCoup({ lignes: lignes.length, colonnes: colonnes.length, grilleVidee }, g, e.niveau)
  // Grille vidée (BS64) : le bonus est tiré au hasard parmi les sortes pas encore pleines, compte tenu des
  // gains de ce même coup ; toutes pleines, il n'y en a pas.
  const auChoix = gains.findIndex((x) => x.sorte === AU_CHOIX)
  if (auChoix >= 0) {
    const reserve = gains.reduce((r, x) => ajouterBonus(r, x.sorte), e.reserve)
    const possibles = SORTES.filter((s) => reserve[s] < RESERVE_MAX)
    if (possibles.length === 0) gains.splice(auChoix, 1)
    else gains[auChoix] = { cause: 'grilleVidee', sorte: possibles[Math.floor(aleatoire(e, 'hasardGains') * possibles.length)] }
  }

  // Défi : ce que la pose lui rapporte, dans les coups accordés (points : tous ceux gagnés depuis son début).
  const defi = avancerDefi(e.defi, { lignes: lignes.length, colonnes: colonnes.length, cases: casesDisparues.length }, e.score)
  const defiFini = issueDuDefi(defi)
  if (defiFini === 'reussi') gains.push({ cause: 'defi', sorte: 'supprimer' })
  // Fini, réussi ou raté : un autre défi arrive aussitôt (BS70 : d'une autre sorte), compté à partir de maintenant.
  e.defi = defiFini ? defiSuivant(defi, e.niveau, e.score, melanger(e.coups, e.score, e.hasardGains), g) : defi

  // Paliers de score : un par seuil franchi, un gros coup peut en franchir plusieurs.
  while (e.score >= e.palier) {
    gains.push({ cause: 'palier', sorte: 'changer', palier: e.palier })
    e.palier += duNiveau(g.palier, e.niveau)
  }

  // Case surprise. Celle de la grille : effacée avant que son numéro tombe à zéro, elle
  // rapporte un bonus au hasard ; la pose qui l'efface compte même si c'était la dernière.
  // Celle que la pièce posée porte prend la place de la grille à son tour (et, si cette
  // pose la complète, elle est gagnée tout de suite). Une seule à la fois : la porteuse
  // ne peut arriver que si la grille n'en a plus.
  let surprise = null
  const effacee = (s) => casesDisparues.some((c) => c.ligne === s.ligne && c.col === s.col)
  const gagnee = () => {
    surprise = 'gagnee'
    gains.push({ cause: 'surprise', sorte: SORTES[Math.floor(aleatoire(e, 'hasardGains') * SORTES.length)] })
  }
  if (e.surprise) {
    if (effacee(e.surprise)) {
      gagnee()
      e.surprise = null
    } else if (e.surprise.reste <= 1) {
      surprise = 'perdue'
      e.surprise = null
    } else {
      e.surprise = { ...e.surprise, reste: e.surprise.reste - 1 }
    }
  }
  if (enMain.surprise) {
    const place = { ligne: ligne + enMain.surprise.ligne, col: col + enMain.surprise.col }
    if (effacee(place)) gagnee()
    else {
      e.surprise = { ...place, reste: compteSurprise(e.niveau, g) }
      surprise = 'posee'
    }
  }
  return { gains, defiFini, surprise }
}

// Ajoute les gains à la réserve de `e` (plafonnée) ou aux choix en attente, et complète
// chaque gain de `ajoute` : vrai s'il est entré dans la réserve, faux s'il est perdu au-delà
// du plafond ou « au choix » (pas encore choisi). Rend les bonus réellement gagnés, par
// sorte, de quoi les retirer si la pose est annulée.
function appliquerGains(e, gains) {
  const gagnes = reserveVide()
  for (const gain of gains) {
    gain.ajoute = false
    if (gain.sorte === AU_CHOIX) {
      e.choix += 1
      continue
    }
    const avant = e.reserve[gain.sorte]
    e.reserve = ajouterBonus(e.reserve, gain.sorte)
    gain.ajoute = e.reserve[gain.sorte] > avant
    if (gain.ajoute) gagnes[gain.sorte] += 1
  }
  return gagnes
}

// --- Garder une partie ----------------------------------------------------

// Change quand la forme des données gardées change : une partie gardée avec un
// autre numéro n'est plus relue.
// 2 (BS42) : la réserve de bonus et l'instantané d'annulation s'ajoutent à la partie.
// 3 (BS43) : le défi, le palier, la case surprise (sur la grille et sur les pièces), les choix
// en attente, le hasard des gains et les bonus rapportés par la dernière pose (annulation).
// 4 (BS44) : l'entrée des couleurs en cours, son hasard, et les couleurs par case d'une pièce mélangée.
export const SCHEMA_PARTIE = 4

// L'état d'une partie en données simples (JSON), sans `reglages` (il contient une
// fonction), `dernierCoup` ni `dernierBonus` (utiles au seul affichage du dernier geste).
// La réserve y figure : c'est celle du joueur, que l'interface garde aussi à part pour
// la partie suivante ; l'instantané d'annulation aussi, pour qu'on puisse annuler après
// avoir relancé l'appli.
export function exporterPartie(etat) {
  return {
    schema: SCHEMA_PARTIE,
    niveau: etat.niveau,
    ...figerInstantane(etat),
    reserve: { ...etat.reserve },
    annulation: etat.annulation && { ...figerInstantane(etat.annulation), gagnes: { ...etat.annulation.gagnes } },
  }
}

// Les données qu'un instantané et une partie ont en commun : tout, hors niveau et réserve.
function figerInstantane(x) {
  const figer = (p) => p && { id: p.id, couleur: p.couleur, ...(p.tournable && { tournable: true }), ...(p.couleurs && { couleurs: [...p.couleurs] }), ...(p.surprise && { surprise: { ligne: p.surprise.ligne, col: p.surprise.col } }) }
  return {
    grille: x.grille.map((r) => [...r]),
    enCours: x.enCours.map(figer),
    suivantes: x.suivantes.map(figer),
    score: x.score,
    coups: x.coups,
    tours: x.tours,
    serie: x.serie,
    hasard: x.hasard,
    hasardGains: x.hasardGains,
    hasardCouleurs: x.hasardCouleurs,
    couleurs: { ...x.couleurs },
    defi: { ...x.defi },
    palier: x.palier,
    surprise: x.surprise && { ...x.surprise },
    choix: x.choix,
    scenario: x.scenario && { suite: x.scenario.suite.map(({ id, l, k }) => [id, l, k]), visibles: x.scenario.visibles },
  }
}

// Le scénario d'une partie gardée, ou null s'il manque ou s'il est illisible (la partie reste valable : il se refait
// à la fin du tour).
function lireScenario(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.suite) || !Number.isInteger(d.visibles)) return null
  if (d.visibles < 0 || d.visibles > d.suite.length) return null
  const suite = []
  for (const x of d.suite) {
    if (!Array.isArray(x) || x.length !== 3 || !piece(x[0]) || !Number.isInteger(x[1]) || !Number.isInteger(x[2])) return null
    suite.push({ id: x[0], l: x[1], k: x[2] })
  }
  return { suite, visibles: d.visibles }
}

// Reconstruit un état jouable depuis des données exportées, ou null si elles sont
// d'une autre version, de forme invalide ou incohérentes.
export function importerPartie(donnees, reglages = REGLAGES) {
  try {
    return lirePartie(donnees, reglages)
  } catch {
    return null
  }
}

function lirePartie(d, reglages) {
  if (!d || typeof d !== 'object' || d.schema !== SCHEMA_PARTIE) return null
  if (!niveauValide(d.niveau)) return null
  const reserve = lireReserve(d.reserve)
  const photo = lireInstantane(d, reglages)
  if (!reserve || !photo) return null
  // Rien à annuler (null), ou l'état d'avant la dernière pose, lu avec les mêmes règles.
  const annulation = d.annulation === null ? null : lireInstantane(d.annulation, reglages)
  if (d.annulation !== null && !annulation) return null
  // Ce que la pose à annuler a rapporté à la réserve : une réserve (entiers de 0 au plafond).
  const gagnes = annulation && lireReserve(d.annulation.gagnes)
  if (annulation && !gagnes) return null
  if (annulation) annulation.gagnes = gagnes

  return { ...etatVide(reglages, photo.hasard, d.niveau), ...photo, reserve, annulation }
}

// Les données communes à une partie et à son instantané d'annulation, relues et
// vérifiées : un objet { grille, enCours, suivantes, score, coups, tours, serie,
// hasard }, ou null si elles sont de forme invalide.
function lireInstantane(d, reglages) {
  if (!d || typeof d !== 'object') return null
  const entier = (n, min, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && n >= min && n <= max
  if (!entier(d.score, 0) || !entier(d.coups, 0) || !entier(d.tours, 0) || !entier(d.serie, 0) || !entier(d.hasard, 0, 0xffffffff)) return null

  const couleur = (v) => typeof v === 'string' && v.length > 0
  const { lignes, colonnes, piecesParTour } = reglages
  if (!Array.isArray(d.grille) || d.grille.length !== lignes) return null
  if (!d.grille.every((r) => Array.isArray(r) && r.length === colonnes && r.every((v) => v === null || couleur(v)))) return null

  // Une pièce { id, couleur } et, si elle porte la case surprise, sa place dans la pièce.
  const lirePiece = (x) => {
    if (!x || typeof x !== 'object' || !piece(x.id) || !couleur(x.couleur)) return undefined
    const lue = { id: x.id, couleur: x.couleur }
    if (x.tournable === true) lue.tournable = true
    if (x.couleurs !== undefined) {
      const cases = piece(x.id).cases.length
      if (!Array.isArray(x.couleurs) || x.couleurs.length !== cases || !x.couleurs.every(couleur) || x.couleurs[0] !== x.couleur) return undefined
      lue.couleurs = [...x.couleurs]
    }
    if (x.surprise === undefined) return lue
    const s = x.surprise
    if (!s || typeof s !== 'object' || !piece(x.id).cases.some((c) => c.ligne === s.ligne && c.col === s.col)) return undefined
    return { ...lue, surprise: { ligne: s.ligne, col: s.col } }
  }
  if (!Array.isArray(d.enCours) || d.enCours.length !== piecesParTour) return null
  if (!Array.isArray(d.suivantes) || d.suivantes.length !== piecesParTour) return null
  const enCours = d.enCours.map((x) => (x === null ? null : lirePiece(x)))
  // Une place de l'aperçu déjà posée (niveaux 1 et 2, BS58) est null.
  const suivantes = d.suivantes.map((x) => (x === null ? null : lirePiece(x)))
  if (enCours.includes(undefined) || suivantes.includes(undefined)) return null
  // Un tour dont les trois pièces sont posées a déjà laissé place au suivant.
  if (enCours.every((x) => x === null)) return null

  const gains = lireGains(d, reglages, entier)
  if (!gains) return null
  const couleurs = lireCouleurs(d.couleurs)
  if (!couleurs || !entier(d.hasardCouleurs, 0, 0xffffffff)) return null
  // Une seule case surprise à la fois, sur la grille ou sur une pièce, et posée sur une case occupée.
  const portees = [...enCours, ...suivantes].filter((x) => x && x.surprise).length
  if (portees + (gains.surprise ? 1 : 0) > 1) return null
  if (gains.surprise && d.grille[gains.surprise.ligne][gains.surprise.col] === null) return null
  if (d.palier <= d.score) return null

  return {
    grille: d.grille.map((r) => [...r]),
    enCours,
    suivantes,
    score: d.score,
    coups: d.coups,
    tours: d.tours,
    serie: d.serie,
    hasard: d.hasard,
    hasardCouleurs: d.hasardCouleurs,
    couleurs,
    scenario: lireScenario(d.scenario),
    ...gains,
  }
}

// Le défi, le palier, la case surprise de la grille, les choix en attente et le hasard des
// gains, relus et vérifiés : { hasardGains, defi, palier, surprise, choix }, ou null.
function lireGains(d, reglages, entier) {
  const { defi, surprise } = d
  if (!entier(d.hasardGains, 0, 0xffffffff) || !entier(d.palier, 1) || !entier(d.choix, 0)) return null
  if (!defi || typeof defi !== 'object' || !entier(defi.coups, 1)) return null
  // Une partie d'avant BS70 n'a ni sorte ni progrès : son défi est « points » (sa cible s'appelait `points`).
  const genre = defi.genre ?? 'points'
  const cible = defi.genre === undefined ? defi.points : defi.cible
  if (!GENRES_DEFI.includes(genre) || !entier(cible, 1) || !entier(defi.scoreDebut, 0, d.score) || !entier(defi.coupsFaits, 0, defi.coups - 1)) return null
  // Les points d'un défi « points » se lisent sur le score : son progrès, s'il manque (partie d'avant BS70), s'en déduit.
  const progres = defi.progres === undefined && genre === 'points' ? d.score - defi.scoreDebut : defi.progres
  if (!entier(progres, 0)) return null
  if (surprise !== null) {
    if (!surprise || typeof surprise !== 'object') return null
    if (!entier(surprise.ligne, 0, reglages.lignes - 1) || !entier(surprise.col, 0, reglages.colonnes - 1)) return null
    if (!entier(surprise.reste, 1, Math.max(...reglages.gains.surprise.compte))) return null
  }
  return {
    hasardGains: d.hasardGains,
    defi: { genre, cible, coups: defi.coups, scoreDebut: defi.scoreDebut, coupsFaits: defi.coupsFaits, progres },
    palier: d.palier,
    surprise: surprise && { ligne: surprise.ligne, col: surprise.col, reste: surprise.reste },
    choix: d.choix,
  }
}

// --- Pour les essais --------------------------------------------------------

// La grille en texte, une chaîne par ligne : '.' vide ; sinon la couleur si elle
// tient en un caractère, '#' autrement.
export function versTexte(etat) {
  return etat.grille.map((r) => r.map((v) => (v === null ? '.' : v.length === 1 ? v : '#')).join(''))
}

// Un état depuis un dessin de la grille (la rangée i est la ligne i, les rangées
// absentes sont vides ; tout caractère autre que '.' est une case de cette couleur)
// et des pièces données par leur id (null : déjà posée) ou par { id, surprise: { ligne,
// col }, tournable } pour une pièce qui porte la case surprise ou qu'un bonus a rendue tournable. Sans pièces données, elles sont
// tirées comme en partie. Défi, palier, surprise (de la grille) et choix se posent à la
// main pour les essais ; sans eux, ce sont ceux d'une partie qui commence.
export function depuisTexte({ rangees = [], enCours, suivantes, niveau = NIVEAU_PAR_DEFAUT, graine = 1, reserve = reserveVide(), reglages = REGLAGES, score, defi, palier, surprise, choix }) {
  const e = etatVide(reglages, graine, niveau)
  e.reserve = { ...reserve }
  if (score !== undefined) e.score = score
  if (defi) e.defi = { ...e.defi, ...defi }
  if (palier !== undefined) e.palier = palier
  if (surprise) e.surprise = { ...surprise }
  if (choix !== undefined) e.choix = choix
  rangees.forEach((r, l) => {
    if (r.length !== reglages.colonnes) throw new RangeError(`rangée ${l} de ${r.length} cases au lieu de ${reglages.colonnes}`)
    e.grille[l] = [...r].map((c) => (c === '.' ? null : c))
  })
  const enMain = (donnee) => {
    if (donnee === null) return null
    const { id, surprise: porte, tournable } = typeof donnee === 'string' ? { id: donnee } : donnee
    if (!piece(id)) throw new RangeError(`pièce inconnue : ${id}`)
    return { id, couleur: reglages.couleurPiece, ...(tournable && { tournable: true }), ...(porte && { surprise: { ...porte } }) }
  }
  e.enCours = enCours ? enCours.map(enMain) : tirer(e, reglages.piecesParTour)
  e.suivantes = suivantes ? suivantes.map(enMain) : tirer(e, reglages.piecesParTour)
  return e
}

// --- Interne ----------------------------------------------------------------

// `nombre` pièces, par le tirage des réglages (remplaçable, voir tirage.js) : trois pour
// un tour, moins pour remplacer les pièces restantes d'un tour (changerPieces).
function tirer(etat, nombre, exigerEfface = false) {
  const { reglages } = etat
  const ids = reglages.tirage({
    exigerEfface,
    aleatoire: () => aleatoire(etat),
    niveau: etat.niveau,
    nombre,
    grille: etat.grille.map((r) => [...r]),
    enCours: etat.enCours.filter(Boolean).map((x) => x.id),
    reglages,
  })
  if (!Array.isArray(ids) || ids.length !== nombre || !ids.every((id) => piece(id))) {
    throw new Error(`tirage invalide : ${JSON.stringify(ids)}`)
  }
  return habiller(etat, ids)
}

// Les pièces d'identifiants `ids`, avec leur couleur (celle de l'entrée en cours de la liste, BS44) et peut-être la
// case surprise.
function habiller(etat, ids) {
  const couleurs = couleursDePieces(etat.couleurs, ids.map((id) => piece(id).cases.length), () => aleatoire(etat, 'hasardCouleurs'))
  return marquerSurprise(etat, ids.map((id, i) => ({ id, ...couleurs[i] })))
}

// Une pièce tirée peut porter la case surprise (chance reglages.gains.surprise.frequence),
// tant qu'aucune n'existe, ni sur la grille ni dans une pièce en main ou en aperçu : une
// seule à la fois. Le hasard vient de la suite des gains.
function marquerSurprise(etat, pieces) {
  const { frequence } = etat.reglages.gains.surprise
  let existe = etat.surprise !== null || [...etat.enCours, ...etat.suivantes].some((x) => x && x.surprise)
  return pieces.map((x) => {
    if (existe || !(aleatoire(etat, 'hasardGains') < frequence)) return x
    existe = true
    const cases = piece(x.id).cases
    const c = cases[Math.floor(aleatoire(etat, 'hasardGains') * cases.length)]
    return { ...x, surprise: { ligne: c.ligne, col: c.col } }
  })
}

const rangs = (n) => Array.from({ length: n }, (_, i) => i)

// Générateur reproductible (mulberry32) : sa graine vit dans l'état, qui reste
// ainsi un objet simple qu'on peut enregistrer et rejouer.
// Deux suites : `hasard` (le tirage) et `hasardGains` (les gains), pour que l'une
// n'avance pas quand l'autre sert.
function aleatoire(etat, suite = 'hasard') {
  let t = (etat[suite] = (etat[suite] + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function cloner(etat) {
  return {
    ...etat,
    grille: etat.grille.map((r) => [...r]),
    enCours: etat.enCours.map((x) => x && copiePiece(x)),
    suivantes: etat.suivantes.map((x) => x && copiePiece(x)),
    reserve: { ...etat.reserve },
    couleurs: { ...etat.couleurs },
  }
}

// Après une grille vidée (BS60) : les pièces visibles (main en cours et aperçu) prennent
// aussitôt leurs couleurs d'après la nouvelle entrée, tirées dans la suite des couleurs ; le
// tirage des pièces et leur surprise ne changent pas.
function recolorer(e) {
  const visibles = [...(e.enCours || []), ...(e.suivantes || [])].filter(Boolean)
  const couleurs = couleursDePieces(e.couleurs, visibles.map((x) => piece(x.id).cases.length), () => aleatoire(e, 'hasardCouleurs'))
  visibles.forEach((x, i) => {
    delete x.couleurs
    Object.assign(x, couleurs[i])
  })
}

// Une pièce en main copiée, avec ses couleurs par case et sa surprise.
function copiePiece(x) {
  return { ...x, ...(x.couleurs && { couleurs: [...x.couleurs] }), ...(x.surprise && { surprise: { ...x.surprise } }) }
}

// Les couleurs par case d'une pièce après un quart de tour : chaque case garde sa couleur en
// tournant avec la pièce (même rotation que le catalogue, pieces.js).
function couleursTournees(avant) {
  const p = piece(avant.id)
  const suivante = piece(pieceSuivante(avant.id))
  return suivante.cases.map((n) => {
    const i = p.cases.findIndex((c) => c.col === n.ligne && p.hauteur - 1 - c.ligne === n.col)
    return avant.couleurs[i]
  })
}
