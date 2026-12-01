// Les gros coups (BS67) : quand la grille permet d'effacer beaucoup de lignes d'un coup (une barre longue sur des lignes
// presque pleines, le cas de la capture du 28/11 : huit lignes pleines sauf la dernière colonne), la main qui arrive en
// contient la pièce, aux dépens de ses pièces les moins utiles. Aussi pour la main neuve du bonus changer.
//
// Les vérifications sont indépendantes du tirage : `effaceMax` rejoue les poses à la main (cases, lignes et colonnes
// pleines comptées sur la grille en booléens), le solveur de pose-verificateur.js dit si la main se pose.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  NIVEAU_MIN,
  NIVEAU_MAX,
  GROS_COUPS,
  GROS_COUPS_MAX,
  grosCoupDuNiveau,
  planDuNiveau,
  emboitementDuNiveau,
  CATALOGUE,
  piece,
  depuisTexte,
  nouvellePartie,
  poser,
  changerPieces,
  piecesJouables,
  positionsPossibles,
  reserveInitiale,
  videApres,
} from '../src/pose/index.js'
import { grosCoups } from '../src/pose/scenario.js'
import { NIVEAU_APERCU_JOUABLE } from '../src/pose/niveaux.js'
import { versMasques } from '../src/pose/masques.js'
import { suite as solveur, grilleDe, effaceMax } from './pose-verificateur.js'

const H = REGLAGES.lignes
const L = REGLAGES.colonnes
const DIM = { hauteur: H, largeur: L, plein: (1 << L) - 1 }
const NIVEAUX = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
const SANS = { ...REGLAGES, grosCoups: null }

const grilleDeTexte = (dessin) => dessin.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
const booleens = (dessin) => dessin.map((r) => [...r].map((v) => v === '#'))
const ids = (liste) => liste.filter(Boolean).map((x) => x.id)

// La capture du 28/11 : lignes 3 à 10 pleines sauf la dernière colonne, lignes 1 et 2 vides. Une barre debout de 5 efface
// cinq lignes d'un coup, une de 3 les trois qui restent.
const CAPTURE = ['..........', '..........', ...Array(8).fill('#########.')]
const PAUVRE = ['bloc.0', 'carre2.0', 'barre2.0']

// Les pièces de tous les niveaux : la barre de 6 (BS78, niveaux 1 et 2) est une pièce de variété, les gros coups ne l'imposent pas.
const catalogue = CATALOGUE.filter((p) => p.niveauMax === undefined).map((p) => p.id)

test('les seuils : une ligne au niveau 1 (BS71), trois dès le niveau 5 comme en BS67, et le seuil ne baisse jamais d\'un niveau au suivant', () => {
  assert.equal(GROS_COUPS.length, NIVEAU_MAX - NIVEAU_MIN + 1)
  for (let i = 0; i < GROS_COUPS.length; i++) {
    assert.ok(GROS_COUPS[i] >= 1, `niveau ${i + 1}`)
    if (i >= 4) assert.ok(GROS_COUPS[i] >= 3, `niveau ${i + 1}`)
    if (i > 0) assert.ok(GROS_COUPS[i] >= GROS_COUPS[i - 1], `niveau ${i + 1}`)
    assert.equal(grosCoupDuNiveau(i + 1), GROS_COUPS[i])
  }
  assert.equal(GROS_COUPS[0], 1)
  assert.ok(GROS_COUPS_MAX >= 2)
})

test('la capture : la main pauvre reçoit la barre qui efface cinq lignes, puis celle qui efface les trois autres, à chaque niveau', () => {
  const g = grilleDeTexte(CAPTURE)
  assert.equal(effaceMax(booleens(CAPTURE), catalogue), 5)
  assert.equal(effaceMax(booleens(CAPTURE), PAUVRE), 2, 'la main pauvre : deux colonnes au mieux (le carré de 2 sur les deux lignes vides)')
  for (const niveau of NIVEAUX) {
    const r = grosCoups({ grille: g, niveau, main: PAUVRE })
    assert.ok(r, `niveau ${niveau}`)
    assert.equal(r.main.length, 3)
    assert.ok(r.imposees.length >= 1 && r.imposees.length <= GROS_COUPS_MAX, `niveau ${niveau}`)
    assert.equal(effaceMax(booleens(CAPTURE), r.main), 5, `niveau ${niveau} : ${r.main}`)
    // Chaque pièce imposée est dans la main et fait son coup à la place dite ; la main se pose en entier.
    for (const x of r.imposees) assert.ok(r.main.includes(x.id))
    assert.ok(solveur(booleens(CAPTURE), [r.main]), `niveau ${niveau} : ${r.main} se pose`)
    // Une barre efface cinq lignes ; l'autre, sur la grille que la première laisse, les trois autres. Les deux ordres rapportent autant
    // (BS78 : le départage des plans de même gain choisit la barre de 3 en haut ou en bas), le plus qu'on efface d'un coup reste cinq.
    const effaces = r.imposees.map((x) => x.effaces).sort()
    if (r.imposees.length > 1) assert.deepEqual(effaces, [3, 5], `niveau ${niveau}`)
    else assert.equal(effaces[0], 5, `niveau ${niveau}`)
  }
})

test('les pièces gardées : une main qui a déjà le gros coup ne change pas, une pièce qui fait aussi bien suffit', () => {
  const g = grilleDeTexte(CAPTURE)
  for (const niveau of NIVEAUX) {
    assert.equal(grosCoups({ grille: g, niveau, main: ['barre5.1', 'barre3.1', 'bloc.0'] }), null, `niveau ${niveau}`)
    // Une seule barre de 5 : le premier gros coup est servi ; le second (trois lignes, sur la grille que le premier laisse) est
    // imposé à la place de la pièce la moins utile, quand le seuil du niveau le permet.
    const r = grosCoups({ grille: g, niveau, main: ['barre5.1', 'bloc.0', 'carre2.0'] })
    if (grosCoupDuNiveau(niveau) > 3) {
      assert.equal(r, null, `niveau ${niveau}`)
      continue
    }
    assert.ok(r, `niveau ${niveau}`)
    assert.equal(r.imposees.length, 1)
    assert.equal(r.imposees[0].id, 'barre3.1')
    assert.equal(r.main[0], 'barre5.1', 'la pièce qui servait reste à sa place')
    assert.equal(effaceMax(booleens(CAPTURE), r.main), 5)
  }
})

test('rien à offrir : une grille vide ne change jamais la main, ni une grille à deux lignes seulement dès que le seuil du niveau les dépasse', () => {
  const deux = [...Array(8).fill('..........'), '#########.', '#########.']
  assert.equal(effaceMax(booleens(deux), catalogue), 2)
  for (const niveau of NIVEAUX) {
    assert.equal(grosCoups({ grille: grilleDeTexte(Array(H).fill('.'.repeat(L))), niveau, main: PAUVRE }), null, `niveau ${niveau}`)
    const r = grosCoups({ grille: grilleDeTexte(deux), niveau, main: PAUVRE })
    if (grosCoupDuNiveau(niveau) > 2) {
      assert.equal(r, null, `niveau ${niveau}`)
    } else {
      // Aux niveaux faciles (BS71), deux lignes presque pleines sont déjà un coup à offrir : la main pauvre n'en efface qu'une avec le carré de 2.
      assert.ok(r, `niveau ${niveau}`)
      assert.equal(effaceMax(booleens(deux), r.main), 2, `niveau ${niveau} : ${r.main}`)
    }
  }
})

test('le seuil du niveau : trois lignes presque pleines sont un gros coup jusqu\'au niveau 7, pas au-delà', () => {
  const trois = [...Array(7).fill('..........'), '#########.', '#########.', '#########.']
  assert.equal(effaceMax(booleens(trois), catalogue), 3)
  for (const niveau of NIVEAUX) {
    const r = grosCoups({ grille: grilleDeTexte(trois), niveau, main: PAUVRE })
    if (grosCoupDuNiveau(niveau) <= 3) {
      assert.ok(r, `niveau ${niveau}`)
      assert.equal(effaceMax(booleens(trois), r.main), 3)
    } else {
      assert.equal(r, null, `niveau ${niveau}`)
    }
  }
  assert.ok(grosCoupDuNiveau(NIVEAU_MAX) > 3 && grosCoupDuNiveau(NIVEAU_MIN) <= 3)
})

test('une main moins fournie (l\'aperçu des niveaux 1 et 2 en partie posé) : une seule pièce cède, jamais plus de places que de pièces', () => {
  const g = grilleDeTexte(CAPTURE)
  const r = grosCoups({ grille: g, niveau: 1, main: ['bloc.0'] })
  assert.ok(r)
  assert.equal(r.main.length, 1)
  assert.equal(r.imposees.length, 1)
  assert.equal(r.main[0], 'barre5.1')
  // Une main à compléter (planNeuf) : les places libres d'abord, les pièces de la main restent.
  const neuve = grosCoups({ grille: g, niveau: 1, main: [], nombre: 3 })
  // Les deux barres, dans l'ordre que le départage des coups de même gain donne (BS78).
  assert.deepEqual([...neuve.main].sort(), ['barre3.1', 'barre5.1'])
  const un = grosCoups({ grille: g, niveau: 1, main: ['carre2.0'], nombre: 3 })
  assert.ok(un.main.includes('carre2.0') && un.main.length === 3)
})

// --- Dans le moteur ---------------------------------------------------------------------------

// Une partie à la fin de son tour : la dernière pièce de la main (un bloc) est à poser hors de la grille d'intérêt, et
// l'aperçu, qui va arriver en main, est la main pauvre.
function finDeTour(niveau, reglages) {
  const e = depuisTexte({ rangees: CAPTURE, enCours: ['bloc.0', null, null], suivantes: PAUVRE, niveau, reglages })
  return poser(e, 0, 0, 0)
}

// Aux niveaux 1 et 2 (BS79), la future main annoncée arrive telle quelle : les gros coups ne la changent plus.
test('à la fin du tour, aux niveaux 1 et 2, la main qui arrive est l\'aperçu annoncé, même pauvre', () => {
  for (const niveau of NIVEAUX.filter((n) => n <= NIVEAU_APERCU_JOUABLE)) {
    const apres = finDeTour(niveau, REGLAGES)
    assert.deepEqual(ids(apres.enCours), PAUVRE, `niveau ${niveau}`)
    assert.equal(apres.dernierCoup.mainRemplacee, false, `niveau ${niveau}`)
  }
})

test('à la fin du tour, la main qui arrive sur la capture contient les barres, aux niveaux 3 à 10, et se pose en entier', () => {
  for (const niveau of NIVEAUX.filter((n) => n > NIVEAU_APERCU_JOUABLE)) {
    const apres = finDeTour(niveau, REGLAGES)
    assert.equal(apres.dernierCoup.nouveauTour, true)
    assert.equal(apres.dernierCoup.mainRemplacee, true, `niveau ${niveau}`)
    const main = ids(apres.enCours)
    assert.equal(main.length, 3)
    assert.equal(effaceMax(grilleDe(apres), main), 5, `niveau ${niveau} : ${main}`)
    assert.ok(solveur(grilleDe(apres), [main, ids(apres.suivantes)]), `niveau ${niveau} : la main puis l'aperçu se posent`)
    // Le scénario tient : la main et l'aperçu en sont les six premières pièces, il vide la grille réelle.
    assert.ok(apres.scenario, `niveau ${niveau}`)
    assert.equal(apres.scenario.visibles, 6)
    assert.equal(videApres(versMasques(apres.grille), apres.scenario.suite, DIM), true, `niveau ${niveau}`)
    assert.deepEqual([...main, ...ids(apres.suivantes)].sort(), apres.scenario.suite.slice(0, 6).map((x) => x.id).sort())
  }
})

test('sans le réglage, la main qui arrive est l\'aperçu d\'avant, comme avant', () => {
  for (const niveau of NIVEAUX) {
    const apres = finDeTour(niveau, SANS)
    assert.deepEqual(ids(apres.enCours), PAUVRE, `niveau ${niveau}`)
    assert.equal(apres.dernierCoup.mainRemplacee, false, `niveau ${niveau}`)
  }
})

test('le bonus changer : la main neuve sur la capture contient les barres, et le scénario la suit', () => {
  const reserve = { ...reserveInitiale(), changer: 3 }
  for (const niveau of NIVEAUX) {
    for (const graine of [1, 2, 3]) {
      const e = depuisTexte({ rangees: CAPTURE, enCours: PAUVRE, suivantes: PAUVRE, niveau, graine, reserve })
      const c = changerPieces(e)
      const main = ids(c.enCours)
      assert.equal(main.length, 3)
      assert.equal(effaceMax(grilleDe(c), main), 5, `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(solveur(grilleDe(c), [main, ids(c.suivantes)]), `niveau ${niveau}, graine ${graine}`)
      assert.equal(videApres(versMasques(c.grille), c.scenario.suite, DIM), true)
      assert.deepEqual([...main, ...ids(c.suivantes)], c.scenario.suite.slice(0, c.scenario.visibles).map((x) => x.id))
    }
  }
})

test('le bonus changer sans le réglage : la main neuve ne regarde pas la capture de plus près', () => {
  // Sans gros coups imposés, la main n'est pas toujours celle qui efface cinq lignes (le tirage seul, BS63).
  const reserve = { ...reserveInitiale(), changer: 3 }
  let manques = 0
  for (let graine = 1; graine <= 30; graine++) {
    const e = depuisTexte({ rangees: CAPTURE, enCours: PAUVRE, suivantes: PAUVRE, niveau: 8, graine, reserve, reglages: SANS })
    if (effaceMax(grilleDe(changerPieces(e)), ids(changerPieces(e).enCours)) < 5) manques++
  }
  assert.ok(manques > 0, 'sans le réglage, des mains manquent le gros coup')
})

// Des parties jouées au hasard : à chaque main qui arrive sur une grille qui offre un gros coup, la main le contient.
test('en partie : une main qui arrive sur un gros coup le contient (joueur au hasard, tous niveaux)', () => {
  let occasions = 0
  for (const niveau of NIVEAUX) {
    for (const graine of [11, 12, 13, 14]) {
      let e = nouvellePartie({ graine, niveau })
      let s = (graine * 2654435761) >>> 0
      const alea = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
      for (let n = 0; n < 150 && piecesJouables(e).length > 0; n++) {
        // Aux niveaux faciles (BS71) la main suit des plans de plusieurs pièces et des emboîtements, qu'une pièce seule ne mesure pas :
        // voir test/pose-emboitement.test.js. Ici, les niveaux où la main ne cherche que les gros coups d'une pièce (BS67).
        if (e.dernierCoup && e.dernierCoup.nouveauTour && planDuNiveau(niveau) === 1 && emboitementDuNiveau(niveau) === 0) {
          const g = grilleDe(e)
          const meilleur = effaceMax(g, catalogue)
          if (meilleur >= grosCoupDuNiveau(niveau)) {
            occasions++
            assert.ok(effaceMax(g, ids(e.enCours)) >= meilleur, `niveau ${niveau}, graine ${graine}, pose ${n} : ${ids(e.enCours)} sur un coup de ${meilleur}`)
          }
        }
        const jouables = piecesJouables(e)
        const index = jouables[Math.floor(alea() * jouables.length)]
        const places = positionsPossibles(e, index)
        const { ligne, col } = places[Math.floor(alea() * places.length)]
        e = poser(e, index, ligne, col)
      }
    }
  }
  assert.ok(occasions > 0, 'au moins une occasion dans ces parties')
})
