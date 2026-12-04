// Le scénario de block-pose (BS63) : à tous les niveaux, le tirage imagine une suite de pièces qui vide la grille, et les
// mains en sont les pièces, trois par trois. Court et évident au niveau 1, de plus en plus long et piégeux jusqu'au
// niveau 10 ; une solution existe toujours, et se refait quand le joueur s'écarte du scénario.
//
// Les vérifications rejouent les poses à la main (rejouer, scenario.js, dont les masques sont éprouvés ailleurs) et
// avec le solveur indépendant de pose-verificateur.js.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  REGLAGES_EN_JEU,
  NIVEAU_MIN,
  NIVEAU_MAX,
  NIVEAU_DIFFICILE,
  COUVERTURES,
  ETALEMENTS,
  PIEGES,
  GLOUTONS,
  GROS,
  RECHERCHES,
  HOSTILITES,
  piece,
  CATALOGUE,
  nouvellePartie,
  poser,
  positionsPossibles,
  piecesJouables,
  pieceA,
  indicesEnJeu,
  bloquee,
  supprimerPiece,
  tournerPiece,
  changerPieces,
  annulerCoup,
  exporterPartie,
  importerPartie,
  reserveInitiale,
  requeteScenario,
  accepterScenario,
  planifier,
  scenarioDepuis,
  rejouer,
  videApres,
  couvertureDuNiveau,
  changerNiveau,
  grosCoupDuNiveau,
  planDuNiveau,
  emboitementDuNiveau,
} from '../src/pose/index.js'
import { placerMain, gloutonSeBloque, candidatsDepuis } from '../src/pose/scenario.js'
import { mainPosable } from '../src/pose/tirage-garanti.js'
import { versMasques, nombreDeBits } from '../src/pose/masques.js'
import { creerFond } from '../src/pose/fond.js'
import { suite as solveur, grilleDe, effaceMax } from './pose-verificateur.js'

const H = REGLAGES.lignes
const L = REGLAGES.colonnes
const DIM = { hauteur: H, largeur: L, plein: (1 << L) - 1 }
const NIVEAUX = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
const VIDE = Array(H).fill(0)

function generateur(graine) {
  let s = graine >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Une grille en texte (une chaîne par ligne, '#' pour une case posée) en rangées de masques, et en grille de cases.
const masques = (dessin) => dessin.map((r) => [...r].reduce((m, v, c) => (v === '#' ? m | (1 << c) : m), 0))
const grilleDeTexte = (dessin) => dessin.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
const ids = (liste) => liste.map((x) => (x ? x.id : null))
const nombreDeCases = (suite) => suite.reduce((n, { id }) => n + piece(id).cases.length, 0)
const damierMasques = () => masques(Array.from({ length: H }, (_, i) => [...'.'.repeat(L)].map((_, j) => ((i + j) % 2 === 0 ? '#' : '.')).join('')))

// Les cases que touche une suite de poses.
function cases(suite) {
  const pris = []
  for (const { id, l, k } of suite) for (const c of piece(id).cases) pris.push([l + c.ligne, k + c.col])
  return pris
}

// La grille de la capture du niveau 1 : un bout de trois à l'horizontale, un L de trois, une case seule.
const CAPTURE = [
  '..........',
  '..........',
  '...###....',
  '..........',
  '.#........',
  '.##.......',
  '..........',
  '......#...',
  '..........',
  '..........',
]

// --- Les tables -------------------------------------------------------------------------------

test('les tables du scénario : chaque niveau demande au moins autant que le précédent', () => {
  const monte = (table, nom) => {
    assert.equal(table.length, NIVEAUX.length, nom)
    for (let i = 1; i < table.length; i++) assert.ok(table[i] >= table[i - 1], `${nom} : niveau ${i + 1} (${table})`)
    assert.ok(table[table.length - 1] > table[0], `${nom} : du premier au dernier niveau`)
  }
  monte(COUVERTURES, 'couvertures')
  monte(ETALEMENTS, 'étalements')
  monte(PIEGES, 'pièges')
  monte(GLOUTONS, 'chance du piège glouton')
  monte(GROS, 'grosses pièces d\'abord')
  monte(HOSTILITES, 'hostilité')
  monte(RECHERCHES.map(([pavages, ordres]) => pavages * ordres), 'recherche')
  assert.ok(COUVERTURES.every((c) => c > 0 && c <= 2))
  assert.ok(COUVERTURES[NIVEAU_MAX - 1] >= 1, 'au niveau 10, la grille entière au moins')
  assert.ok(COUVERTURES[NIVEAU_MIN - 1] <= 0.5, 'au niveau 1, moins de la moitié')
  assert.equal(PIEGES[NIVEAU_MIN - 1], 0, 'au niveau 1, aucun piège')
  assert.equal(GLOUTONS[NIVEAU_MAX - 1], 1, 'au niveau 10, le piège glouton quand il se trouve')
  for (const n of NIVEAUX) {
    if (n < NIVEAU_DIFFICILE) assert.equal(GLOUTONS[n - 1], 0, `niveau ${n} : pas de piège glouton aux niveaux faciles`)
    assert.equal(couvertureDuNiveau(n), COUVERTURES[n - 1])
  }
})

// --- Rejouer et vider -----------------------------------------------------------------------

test('rejouer : une suite de poses vide la grille quand les lignes complétées s\'effacent', () => {
  // Une rangée de dix en deux barres de cinq : la grille est vide après la seconde.
  const suite = [{ id: 'barre5.0', l: 3, k: 0 }, { id: 'barre5.0', l: 3, k: 5 }]
  assert.deepEqual(rejouer(VIDE, suite, DIM), VIDE)
  assert.equal(videApres(VIDE, suite, DIM), true)
  assert.equal(videApres(VIDE, suite.slice(0, 1), DIM), false, 'une moitié de rangée ne vide rien')
  // Une pose qui ne tient pas : null.
  assert.equal(rejouer(VIDE, [{ id: 'barre5.0', l: 0, k: 7 }], DIM), null)
  assert.equal(rejouer(masques(['#.........']), [{ id: 'bloc.0', l: 0, k: 0 }], DIM), null)
  // Des colonnes de même.
  const debout = [{ id: 'barre5.1', l: 0, k: 4 }, { id: 'barre5.1', l: 5, k: 4 }]
  assert.equal(videApres(VIDE, debout, DIM), true)
})

// --- Un scénario depuis une grille ---------------------------------------------------------

test('le scénario vide la grille, à chaque niveau, depuis des grilles de toutes sortes, même très pleines', () => {
  const alea = generateur(11)
  for (const niveau of NIVEAUX) {
    const grilles = [VIDE, masques(CAPTURE), damierMasques()]
    for (let i = 0; i < 10; i++) {
      // Une grille éparse ou très pleine au hasard, sans ligne ni colonne pleine.
      const densite = 0.1 + alea() * 0.6
      const g = Array.from({ length: H }, () => {
        let m = 0
        for (let c = 0; c < L; c++) if (alea() < densite) m |= 1 << c
        return m === DIM.plein ? m & ~1 : m
      })
      let colonnes = DIM.plein
      for (const r of g) colonnes &= r
      if (colonnes === 0) grilles.push(g)
    }
    for (const rangees of grilles) {
      const suite = scenarioDepuis({ rangees, dim: DIM, niveau, aleatoire: alea })
      assert.ok(suite, `niveau ${niveau}\n${rangees.map((r) => r.toString(2).padStart(L, '0')).join('\n')}`)
      assert.ok(suite.every((x) => piece(x.id)), `niveau ${niveau} : des pièces du catalogue`)
      assert.equal(videApres(rangees, suite, DIM), true, `niveau ${niveau}\n${rangees.map((r) => r.toString(2).padStart(L, '0')).join('\n')}`)
    }
  }
})

test('le scénario le plus court : des bouts de ligne se prolongent dans leur sens, des bouts de colonne de même', () => {
  const alea = generateur(5)
  for (const niveau of NIVEAUX) {
    // Un bout de trois à l'horizontale sur une grille vide : des barres couchées, toutes dans sa rangée.
    const horizontal = masques(['..........', '..........', '...###....', ...Array(7).fill('..........')])
    const h = scenarioDepuis({ rangees: horizontal, dim: DIM, niveau, aleatoire: alea, couverture: 0 })
    assert.ok(h.length >= 1 && h.length <= 4, `niveau ${niveau} : ${h.length} pièces`)
    assert.ok(cases(h).every(([l]) => l === 2), `niveau ${niveau} : tout dans la rangée du bout`)
    assert.ok(h.every(({ id }) => piece(id).hauteur === 1), `niveau ${niveau} : que des pièces couchées`)
    assert.equal(nombreDeCases(h), 7)
    // Un bout debout de même.
    const debout = masques(Array.from({ length: H }, (_, i) => (i >= 3 && i <= 5 ? '....#.....' : '..........')))
    const d = scenarioDepuis({ rangees: debout, dim: DIM, niveau, aleatoire: alea, couverture: 0 })
    assert.ok(cases(d).every(([, c]) => c === 4), `niveau ${niveau} : tout dans la colonne du bout`)
    assert.ok(d.every(({ id }) => piece(id).largeur === 1), `niveau ${niveau} : que des pièces debout`)
    assert.equal(nombreDeCases(d), 7)
    // Un carré de deux sur deux : ses deux rangées (ou ses deux colonnes) complétées, rien d'autre.
    const carre = masques(['..........', '....##....', '....##....', ...Array(7).fill('..........')])
    const c = scenarioDepuis({ rangees: carre, dim: DIM, niveau, aleatoire: alea, couverture: 0 })
    assert.equal(nombreDeCases(c), 16)
    const lignes = new Set(cases(c).map(([l]) => l))
    const colonnes = new Set(cases(c).map(([, k]) => k))
    assert.ok((lignes.size === 2 && [...lignes].every((l) => l === 1 || l === 2)) || (colonnes.size === 2 && [...colonnes].every((k) => k === 4 || k === 5)), `niveau ${niveau}`)
  }
})

test('la grille de la capture, au niveau 1 : un scénario court, qui vide la grille', () => {
  const alea = generateur(3)
  for (let essai = 0; essai < 20; essai++) {
    const suite = scenarioDepuis({ rangees: masques(CAPTURE), dim: DIM, niveau: 1, aleatoire: alea })
    assert.equal(videApres(masques(CAPTURE), suite, DIM), true)
    // Trois mains au plus de quoi finir : sept cases posées, des lignes entières complétées.
    assert.ok(suite.length >= 6 && suite.length <= 14, `${suite.length} pièces`)
  }
})

test('la longueur du scénario croît avec le niveau : de quelques lignes au niveau 1 à la grille entière au niveau 10', () => {
  const alea = generateur(8)
  const moyenne = (niveau) => {
    let total = 0
    for (let i = 0; i < 12; i++) total += nombreDeCases(scenarioDepuis({ rangees: VIDE, dim: DIM, niveau, aleatoire: alea }))
    return total / 12
  }
  const parNiveau = NIVEAUX.map(moyenne)
  for (let i = 1; i < parNiveau.length; i++) assert.ok(parNiveau[i] >= parNiveau[i - 1] - 2, `niveau ${i + 1} : ${parNiveau}`)
  assert.ok(parNiveau[0] <= 45, `niveau 1 : ${parNiveau[0]} cases`)
  assert.ok(parNiveau[NIVEAU_MAX - 1] >= 90, `niveau 10 : ${parNiveau[NIVEAU_MAX - 1]} cases`)
})

test('les pièces d\'un niveau facile sont grandes et simples, celles d\'un niveau difficile plus tordues', () => {
  const alea = generateur(2)
  const moyenne = (niveau, f) => {
    let somme = 0
    let n = 0
    for (let i = 0; i < 20; i++) {
      for (const { id } of scenarioDepuis({ rangees: VIDE, dim: DIM, niveau, aleatoire: alea })) { somme += f(piece(id)); n++ }
    }
    return somme / n
  }
  assert.ok(moyenne(1, (p) => p.difficulte) < moyenne(10, (p) => p.difficulte), 'des pièces de plus en plus tordues')
  // Au niveau 1, des pièces de forme (S, Z, petit L de 3 : BS78 les remet à côté des barres), sans que le scénario soit tordu : le
  // mélange de formes de ce niveau y est, la barre de 6 comprise, et rien d'autre.
  const vues = new Set()
  for (let i = 0; i < 60; i++) {
    for (const { id } of scenarioDepuis({ rangees: VIDE, dim: DIM, niveau: 1, aleatoire: alea })) vues.add(piece(id).forme)
  }
  for (const f of ['t', 'z', 'l', 'j', 'coin', 'barre6', 'barre3']) assert.ok(vues.has(f), `${f} sort au niveau 1 : ${[...vues]}`)
})

test('la grille se remplit de plus en plus en suivant le scénario : au niveau 1 peu de cases en même temps, au niveau 10 beaucoup', () => {
  const alea = generateur(4)
  const crete = (niveau) => {
    let somme = 0
    for (let i = 0; i < 20; i++) {
      const suite = scenarioDepuis({ rangees: VIDE, dim: DIM, niveau, aleatoire: alea })
      let g = VIDE
      let haut = 0
      for (const pose of suite) {
        g = rejouer(g, [pose], DIM)
        haut = Math.max(haut, g.reduce((n, r) => n + nombreDeBits(r), 0))
      }
      somme += haut
    }
    return somme / 20
  }
  const parNiveau = NIVEAUX.map(crete)
  for (let i = 1; i < parNiveau.length; i++) assert.ok(parNiveau[i] >= parNiveau[i - 1] - 6, `niveau ${i + 1} : ${parNiveau}`)
  assert.ok(parNiveau[0] <= 25, `niveau 1 : ${parNiveau[0]} cases`)
  assert.ok(parNiveau[NIVEAU_MAX - 1] >= 50, `niveau 10 : ${parNiveau[NIVEAU_MAX - 1]} cases`)
})

test('depuis une grille vide, la grille ne se vide qu\'à la fin de chaque grille remplie : jamais une grille vidée en route', () => {
  const alea = generateur(6)
  for (const niveau of NIVEAUX) {
    // Au-delà d'une grille entière (couverture plus grande que 1), une seconde commence sur la grille vidée.
    const permis = couvertureDuNiveau(niveau) > 1 ? 1 : 0
    for (let i = 0; i < 12; i++) {
      const suite = scenarioDepuis({ rangees: VIDE, dim: DIM, niveau, aleatoire: alea })
      let g = VIDE
      let vides = 0
      for (let n = 0; n < suite.length; n++) {
        g = rejouer(g, [suite[n]], DIM)
        if (n < suite.length - 1 && g.every((r) => r === 0)) vides++
      }
      assert.ok(vides <= permis, `niveau ${niveau} : ${vides} grilles vidées en route`)
      assert.ok(g.every((r) => r === 0))
    }
  }
})

// --- Placer la main ------------------------------------------------------------------------

test('placerMain : une place pour chaque pièce, dans un ordre libre, ou null s\'il n\'y en a pas', () => {
  const alea = generateur(1)
  const r = placerMain(VIDE, ['barre5.0', 'carre3.0', 'bloc.0'], DIM, alea)
  assert.equal(r.poses.length, 3)
  assert.deepEqual(rejouer(VIDE, r.poses, DIM), r.arrivee)
  assert.deepEqual(r.poses.map((x) => x.id).sort(), ['barre5.0', 'bloc.0', 'carre3.0'])
  // Un damier : seuls des blocs tiennent.
  const damier = damierMasques()
  assert.equal(placerMain(damier, ['carre3.0'], DIM, alea), null)
  assert.ok(placerMain(damier, ['bloc.0', 'bloc.0'], DIM, alea).poses.length === 2)
  // Le budget : trop court, la recherche est épuisée et ne dit rien de plus.
  const trop = placerMain(damier, ['bloc.0', 'bloc.0', 'bloc.0', 'barre2.0'], DIM, alea, [], 3)
  assert.ok(trop === null || trop.epuise === true || Array.isArray(trop.poses))
})

test('placerMain : les places conseillées passent d\'abord', () => {
  const alea = generateur(1)
  const conseils = [{ id: 'barre5.0', l: 7, k: 2 }, { id: 'bloc.0', l: 0, k: 9 }]
  const r = placerMain(VIDE, ['bloc.0', 'barre5.0'], DIM, alea, conseils)
  assert.deepEqual(r.poses, [{ id: 'barre5.0', l: 7, k: 2 }, { id: 'bloc.0', l: 0, k: 9 }])
  // Un conseil qui ne tient plus : la recherche prend le relais.
  const occupee = masques(['.........#', ...Array(9).fill('..........')])
  const autre = placerMain(occupee, ['bloc.0', 'barre5.0'], DIM, alea, conseils)
  assert.equal(autre.poses.length, 2)
  assert.deepEqual(rejouer(occupee, autre.poses, DIM), autre.arrivee)
})

// --- planifier ---------------------------------------------------------------------------

test('planifier : les pièces imposées d\'abord, puis un scénario qui vide la grille d\'arrivée', () => {
  const alea = generateur(9)
  for (const niveau of NIVEAUX) {
    const grille = grilleDeTexte(CAPTURE)
    const fixes = ['barre4.0', 'carre2.0', 'bloc.0']
    const plan = planifier({ grille, niveau, fixes, aleatoire: alea })
    assert.ok(plan && !plan.impossible, `niveau ${niveau}`)
    assert.equal(plan.dejaPosees, 3)
    assert.deepEqual(plan.suite.slice(0, 3).map((x) => x.id).sort(), [...fixes].sort())
    assert.equal(videApres(masques(CAPTURE), plan.suite, DIM), true, `niveau ${niveau}`)
    assert.ok(plan.suite.length >= 3 + 3, 'de quoi tirer l\'aperçu')
  }
})

test('planifier : l\'aperçu déjà tiré se place après la main, le besoin est respecté, sans pièce un scénario neuf', () => {
  const alea = generateur(4)
  const plan = planifier({ grille: grilleDeTexte(CAPTURE), niveau: 3, fixes: ['barre4.0'], apres: ['carre2.0', 'bloc.0'], aleatoire: alea, besoin: 3 })
  assert.equal(plan.dejaPosees, 3)
  assert.equal(plan.suite[0].id, 'barre4.0', 'la main avant l\'aperçu')
  assert.ok(plan.suite.length >= 6)
  assert.equal(videApres(masques(CAPTURE), plan.suite, DIM), true)
  const neuf = planifier({ grille: grilleDeTexte(CAPTURE), niveau: 3, aleatoire: alea, besoin: 6 })
  assert.equal(neuf.dejaPosees, 0)
  assert.ok(neuf.suite.length >= 6)
  // Une grille vide, un besoin plus long que ce qu'un scénario rend d'une traite : un autre scénario suit.
  const long = planifier({ grille: grilleDeTexte(Array(H).fill('..........')), niveau: 1, aleatoire: alea, besoin: 60 })
  assert.ok(long.suite.length >= 60)
  assert.equal(videApres(VIDE, long.suite, DIM), true)
})

test('planifier : des pièces qui ne se placent nulle part sont dites impossibles ; l\'effort réduit rend un scénario valable', () => {
  const alea = generateur(2)
  const damier = grilleDeTexte(Array.from({ length: H }, (_, i) => [...'.'.repeat(L)].map((_, j) => ((i + j) % 2 === 0 ? '#' : '.')).join('')))
  assert.deepEqual(planifier({ grille: damier, niveau: 4, fixes: ['carre3.0'], aleatoire: alea }), { impossible: true })
  assert.deepEqual(planifier({ grille: damier, niveau: 4, fixes: ['bloc.0'], apres: ['carre3.0'], aleatoire: alea }), { impossible: true })
  for (const effort of [0.1, 0.3, 1]) {
    for (const niveau of NIVEAUX) {
      const plan = planifier({ grille: grilleDeTexte(CAPTURE), niveau, fixes: ['barre3.0'], aleatoire: alea, effort })
      assert.equal(videApres(masques(CAPTURE), plan.suite, DIM), true, `niveau ${niveau}, effort ${effort}`)
    }
  }
})

test('le joueur glouton : bloqué sur une grille où la pièce ne tient pas, libre sur une grille vide', () => {
  assert.equal(gloutonSeBloque(damierMasques(), [['carre3.0']], DIM), true)
  assert.equal(gloutonSeBloque(VIDE, [['carre3.0', 'bloc.0', 'barre5.0'], ['carre4.0']], DIM), false)
  // Il finit ses mains une à une : six carrés de 4 ne tiennent pas, deux mains de trois non plus.
  assert.equal(gloutonSeBloque(VIDE, [['carre4.0', 'carre4.0', 'carre4.0'], ['carre4.0', 'carre4.0', 'carre4.0']], DIM), true)
})

test('candidatsDepuis : plusieurs ordres d\'un même pavage, tous valables', () => {
  const alea = generateur(1)
  const vus = []
  for (const suite of candidatsDepuis({ rangees: masques(CAPTURE), dim: DIM, niveau: 8, aleatoire: alea, pavages: 2, ordres: 3 })) {
    assert.equal(videApres(masques(CAPTURE), suite, DIM), true)
    vus.push(suite.map((x) => x.id).join('+'))
  }
  assert.equal(vus.length, 6)
  assert.ok(new Set(vus).size > 1, 'des ordres, ou des pavages, différents')
})

// --- Dans le moteur ---------------------------------------------------------------------------

// Le joueur qui suit le scénario : il pose la première pose du témoin dont la pièce est à poser (main, ou aperçu aux niveaux
// où il se joue), dans l'ordre du témoin, à sa place.
function suivre(etat) {
  const sc = etat.scenario
  assert.ok(sc, 'un scénario')
  for (const pose of sc.suite.slice(0, sc.visibles)) {
    const index = indicesEnJeu(etat).find((i) => pieceA(etat, i).id === pose.id)
    if (index !== undefined) return { index, pose }
  }
  return null
}

test('une partie neuve a un scénario : la main et l\'aperçu en sont les six premières pièces, qui vide la grille', () => {
  for (const niveau of NIVEAUX) {
    for (const graine of [1, 2, 3]) {
      const e = nouvellePartie({ graine, niveau })
      assert.ok(e.scenario, `niveau ${niveau}`)
      assert.equal(e.scenario.visibles, 6)
      assert.deepEqual([...ids(e.enCours), ...ids(e.suivantes)], e.scenario.suite.slice(0, 6).map((x) => x.id))
      assert.equal(videApres(versMasques(e.grille), e.scenario.suite, DIM), true)
    }
  }
})

test('suivre le scénario : la grille se vide, sans jamais s\'en écarter, à chaque niveau', () => {
  for (const niveau of NIVEAUX) {
    let e = nouvellePartie({ graine: 40 + niveau, niveau })
    let vides = 0
    let tours = 0
    for (let n = 0; n < 240; n++) {
      const coup = suivre(e)
      assert.ok(coup, `niveau ${niveau}, pose ${n} : une pièce du scénario à poser`)
      assert.ok(!bloquee(e), `niveau ${niveau}, pose ${n} : jamais bloqué`)
      const apres = poser(e, coup.index, coup.pose.l, coup.pose.k)
      assert.ok(apres, `niveau ${niveau}, pose ${n} : la pose du témoin tient`)
      // La main n'est remplacée que pour un gros coup (BS67) que la grille offre : la main neuve le contient. Aux niveaux faciles (BS71) elle
      // l'est aussi pour un plan de plusieurs pièces ou une pièce qui épouse un creux : voir test/pose-emboitement.test.js.
      if (apres.dernierCoup.mainRemplacee && planDuNiveau(niveau) === 1 && emboitementDuNiveau(niveau) === 0) {
        const main = apres.enCours.filter(Boolean).map((x) => x.id)
        assert.ok(effaceMax(grilleDe(apres), main) >= grosCoupDuNiveau(niveau), `niveau ${niveau}, pose ${n} : main remplacée sans gros coup, ${main}`)
      }
      if (apres.dernierCoup.grilleVidee) vides++
      if (apres.dernierCoup.nouveauTour) tours++
      e = apres
    }
    assert.ok(vides >= 1, `niveau ${niveau} : la grille se vide au moins une fois`)
    assert.ok(tours >= 20, `niveau ${niveau}`)
  }
})

test('suivre le scénario : il tient à chaque pose, la grille réelle reste celle du témoin', () => {
  let e = nouvellePartie({ graine: 7, niveau: 5 })
  for (let n = 0; n < 60; n++) {
    const coup = suivre(e)
    e = poser(e, coup.index, coup.pose.l, coup.pose.k)
    assert.equal(videApres(versMasques(e.grille), e.scenario.suite, DIM), true, `pose ${n}`)
    assert.equal(e.scenario.visibles, [...e.enCours, ...e.suivantes].filter(Boolean).length)
  }
})

test('s\'écarter du scénario : il est refait à la fin du tour, depuis la grille réelle, et vide encore la grille', () => {
  for (const niveau of NIVEAUX) {
    let e = nouvellePartie({ graine: 90 + niveau, niveau })
    const alea = generateur(niveau)
    let refaits = 0
    for (let n = 0; n < 150 && !bloquee(e); n++) {
      const jouables = piecesJouables(e)
      const index = jouables[Math.floor(alea() * jouables.length)]
      const places = positionsPossibles(e, index)
      const { ligne, col } = places[Math.floor(alea() * places.length)]
      const avant = e.scenario
      e = poser(e, index, ligne, col)
      if (e.dernierCoup.nouveauTour) {
        if (!e.scenario) {
          // Seule une main impossible, aux niveaux difficiles (où le joueur s'est mis dans l'impasse), n'a plus de scénario.
          assert.ok(niveau >= NIVEAU_DIFFICILE && !mainPosable(e.grille, e.enCours.filter(Boolean).map((x) => x.id)).posable, `niveau ${niveau}, pose ${n} : un scénario neuf`)
          continue
        }
        assert.equal(videApres(versMasques(e.grille), e.scenario.suite, DIM), true, `niveau ${niveau}, pose ${n}`)
        assert.equal(e.scenario.visibles, [...e.enCours, ...e.suivantes].filter(Boolean).length)
        if (e.scenario !== avant) refaits++
      }
    }
    assert.ok(refaits > 0, `niveau ${niveau}`)
  }
})

test('un joueur qui suit le scénario n\'est jamais bloqué, même aux niveaux difficiles (solveur indépendant)', () => {
  for (const niveau of [1, 4, 6, 8, 10]) {
    let e = nouvellePartie({ graine: 300 + niveau, niveau })
    for (let n = 0; n < 90; n++) {
      if (n % 3 === 0 || e.dernierCoup?.nouveauTour) {
        const main = e.enCours.filter(Boolean).map((x) => x.id)
        const apercu = e.suivantes.filter(Boolean).map((x) => x.id)
        assert.ok(solveur(grilleDe(e), [main, apercu]), `niveau ${niveau}, pose ${n} : ${main} puis ${apercu}`)
      }
      const coup = suivre(e)
      e = poser(e, coup.index, coup.pose.l, coup.pose.k)
    }
  }
})

test('les bonus gardent le scénario cohérent : supprimer, tourner, changer, annuler', () => {
  const reserve = { ...reserveInitiale(), supprimer: 3, tourner: 3, changer: 3, annuler: 3 }
  for (const niveau of [1, 4, 8]) {
    const e0 = nouvellePartie({ graine: 12 + niveau, niveau, reserve })
    // Supprimer : la pièce et sa pose quittent le scénario.
    const s = supprimerPiece(e0, 0)
    assert.equal(s.scenario.visibles, e0.scenario.visibles - 1)
    assert.equal(s.scenario.suite.length, e0.scenario.suite.length - 1)
    // Tourner : la pose de la pièce tournée quitte le scénario (elle n'est plus celle du témoin).
    const index = [0, 1, 2].find((i) => CATALOGUE.filter((p) => p.forme === piece(pieceA(e0, i).id).forme).length > 1)
    if (index !== undefined) {
      const t = tournerPiece(e0, index)
      assert.equal(t.scenario.visibles, e0.scenario.visibles - 1)
    }
    // Changer : un scénario neuf, ses premières pièces sont celles qu'on voit.
    const c = changerPieces(e0)
    assert.equal(videApres(versMasques(c.grille), c.scenario.suite, DIM), true)
    assert.deepEqual([...ids(c.enCours), ...ids(c.suivantes)].filter(Boolean), c.scenario.suite.slice(0, c.scenario.visibles).map((x) => x.id))
    // Annuler : le scénario d'avant la pose.
    const { ligne, col } = positionsPossibles(e0, 0)[0]
    const p = poser(e0, 0, ligne, col)
    const a = annulerCoup({ ...p, reserve })
    assert.deepEqual(a.scenario, e0.scenario)
  }
})

test('une partie gardée garde son scénario ; sans scénario, ou avec un scénario illisible, elle se reprend quand même', () => {
  const e = nouvellePartie({ graine: 5, niveau: 6 })
  const gardee = JSON.parse(JSON.stringify(exporterPartie(e)))
  assert.ok(Array.isArray(gardee.scenario.suite) && gardee.scenario.suite[0].length === 3)
  const lue = importerPartie(gardee)
  assert.deepEqual(lue.scenario, e.scenario)
  const sans = { ...gardee }
  delete sans.scenario
  assert.equal(importerPartie(sans).scenario, null)
  for (const mauvais of [null, 3, { suite: 'x', visibles: 0 }, { suite: [['pas-une-piece', 0, 0]], visibles: 1 }, { suite: [['bloc.0', 0, 0]], visibles: 4 }, { suite: [['bloc.0', 'a', 0]], visibles: 0 }]) {
    const r = importerPartie({ ...gardee, scenario: mauvais })
    assert.ok(r, 'la partie reste lisible')
    assert.equal(r.scenario, null)
  }
  // Une partie lue sans scénario en refait un à la fin du tour.
  let r = importerPartie(sans)
  for (let n = 0; n < 6 && !r.dernierCoup?.nouveauTour; n++) {
    const index = piecesJouables(r)[0]
    const { ligne, col } = positionsPossibles(r, index)[0]
    r = poser(r, index, ligne, col)
  }
  assert.ok(r.scenario)
  assert.equal(videApres(versMasques(r.grille), r.scenario.suite, DIM), true)
})

test('reproductible : même graine, mêmes mains et mêmes scénarios', () => {
  for (const niveau of [1, 7, 10]) {
    const jouer = () => {
      let e = nouvellePartie({ graine: 33, niveau })
      const trace = []
      for (let n = 0; n < 40 && !bloquee(e); n++) {
        const index = piecesJouables(e)[0]
        const { ligne, col } = positionsPossibles(e, index)[n % positionsPossibles(e, index).length]
        e = poser(e, index, ligne, col)
        trace.push(`${ids(e.enCours)}|${ids(e.suivantes)}|${e.scenario ? e.scenario.suite.length : '-'}`)
      }
      return trace
    }
    assert.deepEqual(jouer(), jouer(), `niveau ${niveau}`)
  }
})

test('sans reglages.scenario, ou quand il ne trouve rien, le tirage garanti donne les pièces comme avant', () => {
  const ancien = { ...REGLAGES, scenario: null }
  const e = nouvellePartie({ graine: 4, niveau: 3, reglages: ancien })
  assert.equal(e.scenario, null)
  let f = e
  for (let n = 0; n < 12 && !bloquee(f); n++) {
    const index = piecesJouables(f)[0]
    const { ligne, col } = positionsPossibles(f, index)[0]
    f = poser(f, index, ligne, col)
    assert.equal(f.scenario, null)
  }
  const introuvable = { ...REGLAGES, scenario: () => null }
  const g = nouvellePartie({ graine: 4, niveau: 3, reglages: introuvable })
  assert.equal(g.scenario, null)
  assert.equal(g.enCours.length, 3)
  assert.equal(g.suivantes.length, 3)
  let h = g
  for (let n = 0; n < 12 && !bloquee(h); n++) {
    const index = piecesJouables(h)[0]
    const { ligne, col } = positionsPossibles(h, index)[0]
    h = poser(h, index, ligne, col)
    assert.equal(h.scenario, null, 'jamais un scénario d\'avant qui ne tient plus')
  }
  assert.ok(h.coups >= 6)
  // Un scénario qui disparaît en route : le tirage garanti reprend, et l'ancien scénario s'en va.
  let capricieux = true
  const parfois = { ...REGLAGES, scenario: (c) => (capricieux ? REGLAGES.scenario(c) : null) }
  let k = nouvellePartie({ graine: 8, niveau: 2, reglages: parfois })
  assert.ok(k.scenario)
  capricieux = false
  // Une pose écarte du témoin : l'ancien scénario ne tient plus, rien d'autre ne peut le continuer (BS78 : aux niveaux 1 et 2 il est plus long,
  // et peut encore servir au tour suivant quand la main suit son témoin).
  k = ecarter(k)
  while (!k.dernierCoup?.nouveauTour) {
    const index = piecesJouables(k)[0]
    const { ligne, col } = positionsPossibles(k, index)[0]
    k = poser(k, index, ligne, col)
  }
  assert.equal(k.scenario, null)
})

// --- Le scénario en sous-marin -------------------------------------------------------------------

// Pose une pièce de la main ailleurs que sur n'importe quelle place du témoin pour cette pièce (deux pièces pareilles se
// remplacent : en poser une à la place de l'autre n'écarte de rien).
function ecarter(etat, scenario = etat.scenario) {
  for (const index of piecesJouables(etat).filter((i) => i < 3)) {
    const sc = scenario
    const p = pieceA(etat, index)
    const temoins = sc.suite.filter((x) => x.id === p.id)
    const ailleurs = positionsPossibles(etat, index).find(({ ligne, col }) => !temoins.some((t) => t.l === ligne && t.k === col))
    if (ailleurs) return poser(etat, index, ailleurs.ligne, ailleurs.col)
  }
  throw new Error('aucune pose hors du témoin')
}

test('requeteScenario : rien à demander tant que le scénario tient, une demande dès qu\'une pose l\'a écarté', () => {
  let e = nouvellePartie({ graine: 21, niveau: 9 })
  assert.equal(requeteScenario(e), null)
  const coup = suivre(e)
  e = poser(e, coup.index, coup.pose.l, coup.pose.k)
  assert.equal(requeteScenario(e), null)
  const f = ecarter(e)
  const requete = requeteScenario(f)
  assert.ok(requete, 'la pose écartée demande un scénario')
  assert.equal(requete.niveau, 9)
  assert.deepEqual([...requete.fixes, ...requete.apres].sort(), [...ids(f.enCours), ...ids(f.suivantes)].filter(Boolean).sort())
  assert.equal(requete.besoin, 3)
  assert.equal(requete.grille.length, H)
  // Une même demande : la même graine (le hasard du scénario ne dépend que de l'état).
  assert.deepEqual(requeteScenario(f), requete)
  assert.deepEqual(JSON.parse(JSON.stringify(requete)), requete, 'elle passe au fil de travail telle quelle')
  // Sans scénario dans les réglages, jamais de demande.
  assert.equal(requeteScenario(nouvellePartie({ graine: 21, niveau: 9, reglages: { ...REGLAGES, scenario: null } })), null)
})

test('accepterScenario : le plan que le fil de travail rend devient celui de la partie, avant la fin du tour', () => {
  for (const niveau of [3, 9]) {
    let e = nouvellePartie({ graine: 50 + niveau, niveau })
    e = ecarter(e)
    const requete = requeteScenario(e)
    assert.ok(requete)
    // Ce que fait planificateur-fond.js : planifier à pleine recherche, avec la graine de la demande.
    const plan = planifier({ ...requete, aleatoire: generateur(requete.graine), effort: 1 })
    assert.ok(plan && !plan.impossible)
    const f = accepterScenario(e, requete, plan)
    assert.notEqual(f, e)
    assert.equal(f.scenario.visibles, [...e.enCours, ...e.suivantes].filter(Boolean).length)
    assert.equal(requeteScenario(f), null, 'il tient')
    // Il sert à la fin du tour : l'aperçu en est la suite, sans nouvelle recherche.
    let appels = 0
    let g = { ...f, reglages: { ...f.reglages, scenario: (c) => { appels++; return f.reglages.scenario(c) } } }
    while (!g.dernierCoup?.nouveauTour) {
      const coup = suivre(g)
      g = poser(g, coup.index, coup.pose.l, coup.pose.k)
    }
    assert.equal(appels, 0, `niveau ${niveau} : le scénario donné d'avance sert sans nouvelle recherche`)
    assert.equal(videApres(versMasques(g.grille), g.scenario.suite, DIM), true)
  }
})

test('accepterScenario : un plan qui ne va plus à la partie est refusé, la partie ne change pas', () => {
  let e = nouvellePartie({ graine: 61, niveau: 7 })
  e = ecarter(e)
  const requete = requeteScenario(e)
  const plan = planifier({ ...requete, aleatoire: generateur(requete.graine), effort: 1 })
  // Le joueur a posé une autre pièce, ailleurs, depuis la demande : le plan ne vide plus la grille.
  const autre = ecarter(e, plan)
  assert.equal(accepterScenario(autre, requete, plan), autre)
  // Pas de plan, ou un plan impossible : rien.
  assert.equal(accepterScenario(e, requete, null), e)
  assert.equal(accepterScenario(e, requete, { impossible: true }), e)
  // Une autre main : le plan ne s'y applique pas.
  const neuve = nouvellePartie({ graine: 62, niveau: 7 })
  assert.equal(accepterScenario(neuve, requete, plan), neuve)
  // Un autre niveau, réglé depuis la demande : le plan est celui de l'ancien niveau, il n'est pas pris.
  const autreNiveau = changerNiveau(e, 2)
  assert.equal(accepterScenario(autreNiveau, requete, plan), autreNiveau)
})

test('accepterScenario : une pièce posée au témoin depuis la demande reste acceptée', () => {
  let e = nouvellePartie({ graine: 71, niveau: 9 })
  e = ecarter(e)
  const requete = requeteScenario(e)
  const plan = planifier({ ...requete, aleatoire: generateur(requete.graine), effort: 1 })
  // Entre la demande et la réponse, le joueur a posé la pièce suivante à la place où le plan la voulait.
  const temoin = plan.suite.slice(0, plan.dejaPosees)
  const index = piecesJouables(e).find((i) => i < 3 && temoin.some((x) => x.id === pieceA(e, i).id))
  const pose = temoin.find((x) => x.id === pieceA(e, index).id)
  const f = poser(e, index, pose.l, pose.k)
  const g = accepterScenario(f, requete, plan)
  assert.equal(g.scenario.visibles, plan.dejaPosees - 1)
  assert.equal(requeteScenario(g), null)
})

test('le niveau change en cours de partie : le scénario garde ses pièces visibles, la suite se refait au niveau neuf', () => {
  const e = nouvellePartie({ graine: 31, niveau: 10 })
  assert.ok(e.scenario.suite.length > e.scenario.visibles + 6)
  const f = changerNiveau(e, 1)
  assert.equal(f.scenario.suite.length, f.scenario.visibles, 'la suite du niveau 10 est oubliée')
  assert.deepEqual(f.scenario.suite, e.scenario.suite.slice(0, e.scenario.visibles))
  assert.equal(e.scenario.suite.length > e.scenario.visibles, true, "l'état d'avant n'est pas modifié")
  // Il ne vide plus la grille : un scénario du niveau 1 est demandé à son tour.
  const requete = requeteScenario(f)
  assert.equal(requete.niveau, 1)
  const plan = planifier({ ...requete, aleatoire: generateur(requete.graine), effort: 1 })
  const g = accepterScenario(f, requete, plan)
  assert.equal(requeteScenario(g), null)
  assert.ok(g.scenario.suite.length < e.scenario.suite.length, 'plus court : celui du niveau 1')
  // Sans demande, la fin du tour le refait seule.
  let h = f
  while (!h.dernierCoup?.nouveauTour) {
    const coup = suivre(h)
    h = poser(h, coup.index, coup.pose.l, coup.pose.k)
  }
  assert.equal(videApres(versMasques(h.grille), h.scenario.suite, DIM), true)
  assert.equal(h.niveau, 1)
})

// --- Le fil de travail --------------------------------------------------------------------------

class FauxFil {
  static dernier = null
  static refuser = false
  constructor(url, options) {
    if (FauxFil.refuser) throw new Error('pas de module')
    this.url = String(url)
    this.options = options
    this.messages = []
    FauxFil.dernier = this
  }
  postMessage(m) { this.messages.push(m) }
}

test('le fil de travail : une demande part, la réponse la résout, et il ne bloque jamais l\'écran', async () => {
  const avant = globalThis.Worker
  globalThis.Worker = FauxFil
  try {
    const fond = creerFond()
    assert.equal(fond.disponible(), true)
    const promesse = fond.demander({ niveau: 1 })
    assert.match(FauxFil.dernier.url, /planificateur-fond\.js$/)
    assert.equal(FauxFil.dernier.options.type, 'module')
    assert.equal(FauxFil.dernier.messages.length, 1)
    const { id, requete } = FauxFil.dernier.messages[0]
    assert.deepEqual(requete, { niveau: 1 })
    FauxFil.dernier.onmessage({ data: { id, plan: { suite: [] } } })
    assert.deepEqual(await promesse, { suite: [] })
    // Un fil qui tombe rend null pour ce qui attendait, puis pour tout le reste.
    const p2 = fond.demander({ niveau: 2 })
    FauxFil.dernier.onerror(new Error('tombé'))
    assert.equal(await p2, null)
    assert.equal(fond.disponible(), false)
    assert.equal(await fond.demander({ niveau: 3 }), null)
  } finally {
    globalThis.Worker = avant
  }
})

test('le fil de travail : sans fil sur l\'appareil, ou qui refuse de s\'ouvrir, la réponse est null', async () => {
  const avant = globalThis.Worker
  try {
    delete globalThis.Worker
    const sans = creerFond()
    assert.equal(sans.disponible(), false)
    assert.equal(await sans.demander({}), null)
    globalThis.Worker = FauxFil
    FauxFil.refuser = true
    const refus = creerFond()
    assert.equal(await refus.demander({}), null)
    assert.equal(refus.disponible(), false)
  } finally {
    FauxFil.refuser = false
    if (avant === undefined) delete globalThis.Worker
    else globalThis.Worker = avant
  }
})

test('le fil de travail : son script répond planifier à la demande qu\'il reçoit, avec le hasard de la graine', async () => {
  const avant = globalThis.self
  const envoyes = []
  globalThis.self = { postMessage: (m) => envoyes.push(m) }
  try {
    await import('../src/pose/planificateur-fond.js')
    let e = nouvellePartie({ graine: 83, niveau: 8 })
    e = ecarter(e)
    const requete = requeteScenario(e)
    globalThis.self.onmessage({ data: { id: 7, requete } })
    globalThis.self.onmessage({ data: { id: 8, requete } })
    assert.equal(envoyes.length, 2)
    assert.equal(envoyes[0].id, 7)
    assert.deepEqual(envoyes[0].plan, envoyes[1].plan, 'la même demande, le même scénario')
    assert.equal(videApres(versMasques(e.grille), accepterScenario(e, requete, envoyes[0].plan).scenario.suite, DIM), true)
    // Une demande illisible : null, jamais une exception.
    globalThis.self.onmessage({ data: { id: 9, requete: { niveau: 1 } } })
    assert.equal(envoyes[2].plan, null)
  } finally {
    if (avant === undefined) delete globalThis.self
    else globalThis.self = avant
  }
})

test('le scénario en jeu : les réglages de l\'appareil cherchent à effort réduit, ceux des essais à pleine recherche', () => {
  assert.equal(REGLAGES.scenario, planifier)
  assert.notEqual(REGLAGES_EN_JEU.scenario, planifier)
  const plan = REGLAGES_EN_JEU.scenario({ grille: grilleDeTexte(CAPTURE), niveau: 10, fixes: ['bloc.0'], aleatoire: generateur(1) })
  assert.equal(videApres(masques(CAPTURE), plan.suite, DIM), true)
  // Seules les recherches du fil principal ont une échéance sur l'appareil (BS85, pose-echeance.test.js) : le reste est le même.
  const AVEC_ECHEANCE = ['scenario', 'grosCoups', 'utiles']
  for (const k of Object.keys(REGLAGES)) if (!AVEC_ECHEANCE.includes(k)) assert.equal(REGLAGES_EN_JEU[k], REGLAGES[k], k)
  // Aux niveaux 3 et plus, sans échéance, les gros coups et les pièces utiles rendent ce que rendaient les réglages des essais.
  const contexte = { grille: grilleDeTexte(CAPTURE), niveau: 10, main: ['bloc.0'], nombre: 3 }
  assert.deepEqual(REGLAGES_EN_JEU.grosCoups(contexte), REGLAGES.grosCoups(contexte))
  const utiles = { grille: grilleDeTexte(CAPTURE), niveau: 10, nombre: 3, nMain: 3 }
  assert.deepEqual(REGLAGES_EN_JEU.utiles(utiles), REGLAGES.utiles(utiles))
})

// --- Tirages de référence du scénario -----------------------------------------------------------

// Les mains et aperçus des premiers tours de parties jouées de façon fixe, résumés par un hachage. Relevés lors de BS63, recalés en BS67
// (les gros coups changent les mains qui arrivent sur une grille qui en offre), puis en BS71 pour les niveaux 1 à 5 seulement (la main suit
// les plans et les emboîtements) : les niveaux 6 à 10 sont restés tels que BS67 les rendait ; en BS78 les niveaux 1 et 2 seulement (le mélange
// de formes de ces niveaux, la barre de 6, le départage des coups de même gain) : les niveaux 3 à 10 sont restés tels que BS71 les rendait. Un
// changement du scénario ou de ses tables doit être voulu, puis les valeurs de AVANT recalées ici
// (REGENERER=1 node --test test/pose-scenario.test.js les affiche).
function empreinte(niveau, graine) {
  let e = nouvellePartie({ graine, niveau })
  const vus = []
  for (let n = 0; n < 120 && piecesJouables(e).length > 0; n++) {
    if (e.dernierCoup === null || e.dernierCoup.nouveauTour) vus.push(ids(e.enCours).join('+'), ids(e.suivantes).join('+'))
    const index = piecesJouables(e)[0]
    const places = positionsPossibles(e, index)
    const { ligne, col } = places[(n * 7) % places.length]
    e = poser(e, index, ligne, col)
  }
  let h = 2166136261
  for (const c of vus.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return { tours: vus.length / 2, h }
}

const AVANT = {
  1: { h: 2232426426, tours: 240 },
  2: { h: 3717938986, tours: 272 },
  3: { h: 913274390, tours: 304 },
  4: { h: 342422789, tours: 159 },
  5: { h: 3384719838, tours: 175 },
  6: { h: 3855225633, tours: 97 },
  7: { h: 1289957804, tours: 58 },
  8: { h: 1130749173, tours: 50 },
  9: { h: 1430802781, tours: 63 },
  10: { h: 2094384850, tours: 43 },
}

test('tirages de référence : mêmes mains que lors du dernier calage, pour une même graine', () => {
  const trouves = {}
  for (const niveau of NIVEAUX) {
    let h = 0
    let tours = 0
    for (let g = 11; g <= 20; g++) {
      const r = empreinte(niveau, g)
      h = (Math.imul(h ^ r.h, 16777619) + r.tours) >>> 0
      tours += r.tours
    }
    trouves[niveau] = { h, tours }
  }
  if (process.env.REGENERER) console.log(JSON.stringify(trouves))
  assert.deepEqual(trouves, AVANT)
})
