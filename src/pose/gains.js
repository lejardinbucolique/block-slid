// Gains de bonus de block-pose (BS43), cadrés en BS38 : les manières de GAGNER un bonus.
//
// Les conditions sont volontairement dures, et plus dures quand le niveau monte (BS57) : pour le
// robot glouton (tools/simulateur-pose.js), un bonus toutes les vingt-cinq pièces posées environ au
// niveau 1, toutes les soixante-cinq au niveau 10. Toutes les constantes à caler en jouant sont dans
// GAINS, ci-dessous, et nulle part ailleurs : on les ajuste sans toucher au code (nouvellePartie({
// reglages: { ...REGLAGES, gains: { ...GAINS, palier: 100000 } } })). Une constante vaut pour tous
// les niveaux (un nombre) ou niveau par niveau (une table de dix valeurs, voir duNiveau).
//
// Six manières, une sorte de bonus gagnée par condition :
//   lignes      3 à 5 lignes (ou colonnes) d'un seul coup       -> annuler
//   croisement  2 à 3 lignes ET 2 à 3 colonnes d'un seul coup   -> tourner
//   grilleVidee la grille entièrement vidée                      -> un bonus au hasard, parmi les
//               sortes pas encore pleines (aucun si toutes le sont), et des points (BS64)
//   defi        un défi réussi en N coups (six sortes, BS70)     -> supprimer
//   palier      tous les `palier` points de la partie            -> changer
//   surprise    effacer la case surprise avant que son compte à rebours tombe à zéro
//               -> un bonus au hasard (hasard de la partie, reproductible)
//
// Ce module ne connaît ni l'état ni la grille : il décide, d'après un coup, quels gains
// sont mérités. Le moteur (moteur.js) les ajoute à la réserve et les range dans le
// résultat du coup (dernierCoup.gains).

import { LIGNES_MAX_PAR_COUP, COLONNES_MAX_PAR_COUP } from './pieces.js'

// Le « bonus » d'un gain au choix : pas encore une sorte, c'est le joueur qui la choisit
// (choisirBonus dans moteur.js).
export const AU_CHOIX = 'choix'

// Les causes d'un gain, dans l'ordre où le moteur les rend.
export const CAUSES = Object.freeze(['lignes', 'croisement', 'grilleVidee', 'defi', 'palier', 'surprise'])

// Les sortes de défi (BS70), de quoi ne pas lasser avec toujours le même :
//   points      X points gagnés                          (tous les coups comptent)
//   lignes      X lignes ou colonnes effacées en tout
//   cases       X cases effacées en tout
//   gros        une seule pose qui efface X lignes ou colonnes
//   croisement  X poses qui effacent une ligne ET une colonne
//   serie       X poses qui effacent, de suite sans une pose qui n'efface rien entre elles
// Le premier défi d'une partie est toujours « points » ; ensuite le tirage varie (defiSuivant).
export const GENRES_DEFI = Object.freeze(['points', 'lignes', 'cases', 'gros', 'croisement', 'serie'])

// Une constante de GAINS vaut pour tous les niveaux (un nombre) ou niveau par niveau (une table de
// dix valeurs, du niveau 1 au niveau 10) : BS57 règle ainsi la difficulté des bonus d'un niveau au suivant.
export const duNiveau = (valeur, niveau) =>
  (Array.isArray(valeur) ? valeur[Math.min(Math.max(niveau, 1), valeur.length) - 1] : valeur)

// Les variantes [cible, coups] de chaque sorte, par niveau (voir GAINS.defisVaries) : sortie de tools/calage-defis-pose.js
// (60 parties de 300 poses du robot), qui donne trois variantes par sorte et par niveau, de 4-6, 7-9 et 10-14 coups ;
// pour « points », la variante moyenne est GAINS.defis et ne se répète pas ici.
const DEFIS_VARIES = {
  points: [
    [[520, 5], [1040, 11]],
    [[610, 5], [1310, 14]],
    [[620, 6], [1140, 13]],
    [[620, 6], [1240, 14]],
    [[620, 6], [1240, 14]],
    [[840, 5], [1570, 14]],
    [[920, 4], [1790, 14]],
    [[1090, 5], [1920, 12]],
    [[1060, 4], [2270, 13]],
    [[1370, 5], [2090, 10]],
  ],
  lignes: [
    [[3, 5], [4, 7], [6, 12]],
    [[3, 4], [4, 7], [6, 12]],
    [[3, 4], [4, 7], [5, 10]],
    [[3, 4], [4, 7], [5, 10]],
    [[3, 4], [4, 7], [5, 10]],
    [[4, 5], [5, 8], [7, 13]],
    [[4, 5], [6, 9], [8, 14]],
    [[5, 6], [6, 8], [7, 10]],
    [[5, 5], [7, 9], [9, 14]],
    [[5, 5], [7, 9], [9, 13]],
  ],
  cases: [
    [[30, 5], [35, 7], [55, 12]],
    [[25, 4], [35, 7], [55, 12]],
    [[25, 4], [40, 7], [50, 10]],
    [[25, 4], [40, 7], [50, 10]],
    [[25, 4], [40, 7], [50, 10]],
    [[40, 6], [50, 8], [70, 13]],
    [[40, 5], [50, 7], [80, 14]],
    [[50, 6], [55, 8], [65, 10]],
    [[50, 6], [60, 8], [80, 12]],
    [[45, 5], [65, 9], [85, 13]],
  ],
  gros: [
    [[2, 6], [2, 7], [2, 10]],
    [[2, 5], [2, 7], [3, 14]],
    [[2, 6], [2, 7], [3, 14]],
    [[2, 6], [2, 7], [3, 14]],
    [[2, 6], [2, 7], [3, 14]],
    [[3, 6], [3, 7], [3, 10]],
    [[3, 4], [3, 7], [3, 10]],
    [[3, 6], [3, 7], [3, 10]],
    [[3, 6], [3, 7], [4, 14]],
    [[3, 6], [3, 9], [3, 10]],
  ],
  croisement: [
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 14]],
    [[1, 6], [1, 9], [1, 11]],
    [[1, 6], [1, 7], [1, 10]],
    [[1, 5], [1, 7], [1, 10]],
    [[1, 4], [1, 7], [1, 10]],
  ],
  serie: [
    [[2, 4], [3, 9], [3, 13]],
    [[2, 4], [3, 9], [3, 11]],
    [[2, 4], [3, 9], [3, 14]],
    [[2, 4], [3, 9], [3, 14]],
    [[2, 4], [3, 9], [3, 14]],
    [[3, 6], [3, 8], [3, 10]],
    [[3, 5], [3, 7], [4, 14]],
    [[4, 6], [4, 7], [4, 10]],
    [[4, 6], [4, 7], [5, 14]],
    [[4, 4], [5, 9], [5, 10]],
  ],
}

export const GAINS = Object.freeze({
  // Lignes (ou, par symétrie, colonnes) à effacer d'un seul coup pour annuler le dernier coup, par
  // niveau (BS57) : 4 aux niveaux 1 à 5, puis 5, le maximum d'une pose. Le robot glouton n'en fait
  // presque jamais (une pose sur 7000 en efface quatre au niveau 1, aucune cinq) : ces seuils sont à
  // retoucher en jouant.
  lignesPourAnnuler: [4, 4, 4, 4, 4, 5, 5, 5, 5, 5],
  // Lignes ET colonnes effacées d'un seul coup (au moins) pour tourner une pièce, par niveau : 2 et 2
  // aux niveaux 1 à 3, puis 3 lignes et 2 colonnes, et 3 et 3 aux niveaux 7 à 10.
  croisementLignes: [2, 2, 2, 3, 3, 3, 3, 3, 3, 3],
  croisementColonnes: [2, 2, 2, 2, 2, 2, 3, 3, 3, 3],

  // Défis (supprimer une pièce), un seul à la fois. Le compte part du début du défi ; raté, rien ne se perd et un
  // autre arrive aussitôt (BS70 : d'une autre sorte que lui, voir GENRES_DEFI et defiSuivant).
  //
  // `defis` : la sorte « points », par niveau [points, coups]. Le score d'un coup est dans reglages.js : une pose
  // simple rapporte quelques points, un effacement des centaines, si bien qu'un défi demande d'enchaîner des lignes.
  // BS57 : la part de défis réussis baisse d'un niveau au suivant, du niveau 1 (environ 9 % pour le robot glouton,
  // soit un bonus de défi toutes les cent poses) au niveau 10 (environ 1,5 %). Les points sont calés par
  // tools/calage-defis-pose.js d'après ce que le robot marque en huit coups.
  // BS63 : avec le scénario, le robot marque peu aux niveaux 1 à 5 (les pièces qui prolongent les lignes ne les
  // finissent pas tout de suite) et de plus en plus ensuite (les scénarios longs des niveaux difficiles se finissent
  // en gros coups), si bien que les seuils sont à peu près les mêmes aux niveaux 1 à 5 puis montent jusqu'au niveau 10.
  // Un joueur qui prépare ses coups fera mieux : à retoucher en jouant.
  defis: Object.freeze([
    [740, 8],
    [745, 8],
    [735, 8],
    [735, 8],
    [735, 8],
    [1060, 8],
    [1235, 8],
    [1480, 8],
    [1650, 8],
    [1700, 8],
  ].map(Object.freeze)),

  // BS70 : les autres sortes, par niveau, une liste de variantes [cible, coups] dont le tirage choisit une (le
  // nombre de coups varie aussi, pour que deux défis de la même sorte ne se ressemblent pas). Calées par
  // tools/calage-defis-pose.js pour que chaque variante réussisse à peu près aussi souvent, pour le robot glouton,
  // que le défi « points » du niveau : le gain de bonus par défi ne change pas, seule la manière d'y arriver.
  defisVaries: Object.freeze(DEFIS_VARIES),

  // Palier de score : un changer tous les `palier` points de la partie en cours (un gros
  // coup qui en franchit deux en donne deux), par niveau (BS57) : plus loin quand le niveau
  // monte, de 30 000 au niveau 1 à 75 000 au niveau 10. Le robot n'en atteint aucun en 400 poses.
  // Points de la grille vidée (BS64), par niveau, ajoutés au score du coup avant le défi et le palier :
  // une grille vidée vaut à peu près un défi et demi au niveau 1 (1 000 points), davantage quand elle
  // se fait rare, jusqu'à 4 000 au niveau 10. À retoucher en jouant.
  pointsGrilleVidee: [1000, 1200, 1400, 1600, 1800, 2200, 2600, 3000, 3500, 4000],

  palier: [30000, 35000, 40000, 45000, 50000, 55000, 60000, 65000, 70000, 75000],

  // Case surprise : `frequence` est la chance qu'une pièce tirée en porte une (si aucune
  // n'existe déjà : une seule à la fois) ; `compte` le nombre de poses accordées pour
  // l'effacer, par niveau, à partir de celle qui la pose (pas comprise). BS57 : le compte
  // baisse de 10 poses au niveau 1 à 3 au niveau 10. Pour le robot glouton, la case surprise
  // rapporte un bonus toutes les 36 poses au niveau 1 et toutes les 75 au niveau 10.
  surprise: Object.freeze({
    frequence: 0.04,
    compte: Object.freeze([10, 10, 9, 8, 8, 7, 6, 5, 4, 3]),
  }),
})

// Les variantes [cible, coups] d'une sorte de défi à ce niveau (au moins une). Celle de « points » qui ouvre la partie
// est toujours la première : GAINS.defis ; GAINS.defisVaries.points y ajoute d'autres nombres de points et de coups.
export function variantesDefi(genre, niveau, gains = GAINS) {
  const rang = (table) => Math.min(Math.max(niveau, 1), table.length) - 1
  if (genre !== 'points') return gains.defisVaries[genre][rang(gains.defisVaries[genre])]
  const autres = gains.defisVaries.points
  return [gains.defis[rang(gains.defis)], ...(autres ? autres[rang(autres)] : [])]
}

// Un défi neuf du niveau, commencé à ce score : { genre, cible, coups, scoreDebut, coupsFaits, progres }.
// `genre` et `variante` le choisissent (le premier défi d'une partie : points, première variante).
export function nouveauDefi(niveau, score, gains = GAINS, { genre = 'points', variante = 0 } = {}) {
  const variantes = variantesDefi(genre, niveau, gains)
  const [cible, coups] = variantes[variante % variantes.length]
  return { genre, cible, coups, scoreDebut: score, coupsFaits: 0, progres: 0 }
}

// Un mélange d'entiers qui se ressemblent (score, nombre de poses...) en un entier sans ressemblance. Le défi qui
// suit se tire de l'état de la partie sans toucher à ses hasards : les pièces tirées ne changent pas d'une version
// à l'autre, et une pose annulée puis rejouée redonne le même défi.
export function melanger(...valeurs) {
  let h = 0x9e3779b9
  for (const v of valeurs) {
    h = Math.imul(h ^ (v | 0), 0x85ebca6b)
    h ^= h >>> 13
    h = Math.imul(h, 0xc2b2ae35)
    h ^= h >>> 16
  }
  return h >>> 0
}

// Le défi qui suit `precedent`, fini à ce score : d'une autre sorte que lui (la sorte, puis la variante, se tirent de
// `melange`), jamais deux fois de suite la même. Une seule sorte permise (réglage d'essai) : la variante change.
export function defiSuivant(precedent, niveau, score, melange, gains = GAINS) {
  const genres = (gains.genresDefi ?? GENRES_DEFI).filter((g) => g === 'points' || gains.defisVaries[g])
  const autres = genres.filter((g) => g !== precedent.genre)
  const permis = autres.length > 0 ? autres : genres
  const genre = permis[melange % permis.length]
  const nombre = variantesDefi(genre, niveau, gains).length
  let variante = Math.floor(melange / permis.length) % nombre
  if (autres.length === 0 && nombre > 1) {
    // Même sorte : pas la même variante que le défi qui finit.
    const [cible, coups] = variantesDefi(genre, niveau, gains)[variante]
    if (cible === precedent.cible && coups === precedent.coups) variante = (variante + 1) % nombre
  }
  return nouveauDefi(niveau, score, gains, { genre, variante })
}

// Le défi après une pose : coups comptés et progrès mis à jour. `coup` : { lignes, colonnes, cases } effacées par
// la pose (nombres) ; `score` : celui d'après la pose.
export function avancerDefi(defi, { lignes, colonnes, cases }, score) {
  const effaces = lignes + colonnes
  let progres = defi.progres
  switch (defi.genre) {
    case 'lignes': progres += effaces; break
    case 'cases': progres += cases; break
    case 'gros': progres = Math.max(progres, effaces); break
    case 'croisement': if (lignes > 0 && colonnes > 0) progres += 1; break
    case 'serie': progres = effaces > 0 ? progres + 1 : 0; break
    default: progres = score - defi.scoreDebut
  }
  return { ...defi, coupsFaits: defi.coupsFaits + 1, progres }
}

// Comment le défi finit : 'reussi' dès que la cible est atteinte (même au dernier coup), 'rate' si les coups sont
// épuisés, null s'il continue.
export function issueDuDefi(defi) {
  if (defi.progres >= defi.cible) return 'reussi'
  return defi.coupsFaits >= defi.coups ? 'rate' : null
}

// Le défi en toutes lettres, pour l'écran.
export function texteDefi({ genre, cible, coups }) {
  const n = (x) => Number(x).toLocaleString('fr-FR')
  const delai = `en ${n(coups)} ${coups > 1 ? 'coups' : 'coup'}`
  switch (genre) {
    case 'lignes': return `${n(cible)} lignes ou colonnes ${delai}`
    case 'cases': return `${n(cible)} cases effacées ${delai}`
    case 'gros': return `${n(cible)} lignes ou colonnes d'un coup, ${delai}`
    case 'croisement': return `ligne + colonne d'un coup, ${cible > 1 ? `${n(cible)} fois ` : ''}${delai}`
    case 'serie': return `${n(cible)} coups de suite qui effacent, ${delai}`
    default: return `${n(cible)} ${cible > 1 ? 'points' : 'point'} ${delai}`
  }
}

// Les poses accordées pour effacer une case surprise à ce niveau.
export const compteSurprise = (niveau, gains = GAINS) => duNiveau(gains.surprise.compte, niveau)

// Les gains que le seul coup mérite, hors défi, palier et surprise (qui dépendent de
// l'état) : [{ cause, sorte }], `sorte` valant AU_CHOIX pour la grille vidée : le moteur la
// tire au hasard (BS64), le joueur ne choisit plus.
export function gainsDeCoup({ lignes, colonnes, grilleVidee }, gains = GAINS, niveau = 1) {
  const rendus = []
  const pourAnnuler = duNiveau(gains.lignesPourAnnuler, niveau)
  if (lignes >= pourAnnuler || colonnes >= pourAnnuler) {
    rendus.push({ cause: 'lignes', sorte: 'annuler' })
  }
  if (lignes >= duNiveau(gains.croisementLignes, niveau) && colonnes >= duNiveau(gains.croisementColonnes, niveau)) {
    rendus.push({ cause: 'croisement', sorte: 'tourner' })
  }
  if (grilleVidee) rendus.push({ cause: 'grilleVidee', sorte: AU_CHOIX })
  return rendus
}

// Le défi se règle d'après la formule du score ; ce qui suit en donne la borne théorique,
// pour qu'un test prouve qu'un défi reste atteignable. Une pose traverse au plus
// LIGNES_MAX_PAR_COUP lignes et COLONNES_MAX_PAR_COUP colonnes : au mieux elles
// s'effacent toutes, avec leurs croisements comptés une fois.
export function pointsMaxParPose(reglages) {
  const { pointsParCase, pointsParCaseEffacee } = reglages
  let meilleur = 0
  for (let l = 0; l <= LIGNES_MAX_PAR_COUP; l++) {
    for (let c = 0; c <= COLONNES_MAX_PAR_COUP; c++) {
      if (l + c === 0) continue
      const cases = l * reglages.colonnes + c * reglages.lignes - l * c
      meilleur = Math.max(meilleur, cases * pointsParCaseEffacee * (l + c))
    }
  }
  // Les cases posées s'ajoutent : au plus celles de la plus grosse pièce, ici 16 (4x4 ;
  // le grand L et le 5x1 en ont moins). Majorant large : 25 cases.
  return meilleur + 25 * pointsParCase
}

// Le plus de points que N coups puissent rapporter, série comprise (le k-ième coup de
// suite compte min(k, plafond) fois) : borne haute, jamais atteinte en jeu. La série n'a
// plus de plafond (BS80), mais les cibles des défis gardent l'ancien de 5 pour ne pas
// s'envoler : une borne sans plafond croîtrait comme le carré des coups.
const PLAFOND_SERIE_DEFIS = 5
export function pointsMaxEnCoups(coups, reglages) {
  const parPose = pointsMaxParPose(reglages)
  let total = 0
  for (let k = 1; k <= coups; k++) total += Math.min(k, reglages.plafondSerie, PLAFOND_SERIE_DEFIS) * parPose
  return total
}
