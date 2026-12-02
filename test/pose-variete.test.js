// La variété des pièces aux niveaux 1 et 2 (BS78) : le tirage donnait surtout des barres droites (les trois quarts des pièces posées par le
// robot glouton), plus de petit L de 3 (le coin, difficulté 4 : à 0 au niveau 1), et la barre de 5 était la plus longue. Maintenant :
// moins de barres, des T, des Z, des L, des petits L de 3, et des barres de 6, couchées et debout. Seulement aux niveaux 1 et 2 : les niveaux
// 3 à 10 restent comme avant. Le tirage cherche toujours ce qui manque à la grille (gros coups, plans, emboîtements) : la variété
// n'entre que pour départager des coups qui rapportent autant (scenario.js : grosCoups).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  nouvellePartie,
  depuisTexte,
  poser,
  bloquee,
  piece,
  positionsPossibles,
  piecesJouables,
  grosCoups,
  disponible,
} from '../src/pose/index.js'
import { mesurer } from '../tools/mesure-niveaux-pose.js'

// Les parts des formes parmi les pièces posées par le robot (tools/mesure-niveaux-pose.js), sur quelques parties de chaque niveau.
const mesures = {}
const mesure = (niveau) => (mesures[niveau] ??= mesurer({ niveau, parties: 6, plafond: 200 }))
const part = (niveau, formes) => formes.reduce((s, f) => s + (mesure(niveau).formes[f] ?? 0), 0)

test('niveaux 1 et 2 : moins de la moitié de barres droites, et des T, des Z, des L, des petits L de 3 et des barres de 6', () => {
  for (const niveau of [1, 2]) {
    const barres = part(niveau, ['barre2', 'barre3', 'barre4', 'barre5', 'barre6'])
    // Avant BS78 : 74 % de barres au niveau 1, 71 % au niveau 2 (mesure du robot sur quarante parties).
    assert.ok(barres < 0.6, `niveau ${niveau} : ${Math.round(100 * barres)} % de barres droites`)
    assert.ok(part(niveau, ['t']) >= 0.025, `niveau ${niveau} : des T (${part(niveau, ['t'])})`)
    assert.ok(part(niveau, ['z', 's']) >= 0.01, `niveau ${niveau} : des Z (${part(niveau, ['z', 's'])})`)
    assert.ok(part(niveau, ['l', 'j']) >= 0.05, `niveau ${niveau} : des L (${part(niveau, ['l', 'j'])})`)
    assert.ok(part(niveau, ['coin']) >= 0.03, `niveau ${niveau} : des petits L de 3 (${part(niveau, ['coin'])})`)
    assert.ok(part(niveau, ['barre6']) >= 0.01, `niveau ${niveau} : des barres de 6 (${part(niveau, ['barre6'])})`)
    // Toujours des pièces faciles : la partie du robot ne se perd pas.
    assert.equal(mesure(niveau).bloquees, 0, `niveau ${niveau} : aucune partie perdue`)
  }
})

test('la barre de 6 ne sort jamais au-dessus du niveau 2, ni en partie ni dans les gros coups', () => {
  for (const niveau of [3, 4, 6, 10]) {
    let e = nouvellePartie({ niveau, graine: 31 })
    for (let n = 0; n < 60 && !bloquee(e); n++) {
      for (const x of [...e.enCours, ...e.suivantes]) if (x) assert.ok(disponible(x.id, niveau), `${x.id} au niveau ${niveau}`)
      const index = piecesJouables(e)[0]
      const { ligne, col } = positionsPossibles(e, index)[n % positionsPossibles(e, index).length]
      e = poser(e, index, ligne, col)
    }
  }
  // Les gros coups ne l'imposent à aucun niveau : une ligne à qui il manque six cases se finit avec les pièces de tous les niveaux. Mais
  // BS81 : quand le tableau tout entier se finit d'une barre de 6 (aux niveaux 1 et 2 seulement, un seul coup), elle est donnée.
  const L = REGLAGES.colonnes
  const grille = Array.from({ length: REGLAGES.lignes }, (_, i) => (i === 4 ? Array.from({ length: L }, (_, j) => (j < 4 ? 'x' : null)) : Array(L).fill(null)))
  for (const niveau of [3, 4, 6, 10]) {
    const r = grosCoups({ grille, niveau, main: ['bloc.0', 'bloc.0', 'bloc.0'] })
    for (const id of r ? r.main : []) assert.ok(!id.startsWith('barre6'), `niveau ${niveau} : ${r.main}`)
  }
  for (const niveau of [1, 2]) {
    const r = grosCoups({ grille, niveau, main: ['bloc.0', 'bloc.0', 'bloc.0'] })
    assert.deepEqual(r.imposees.map((x) => x.id), ['barre6.0'], `niveau ${niveau} : ${r.main}`)
  }
})

test('une barre de 6 se pose couchée et debout sur la grille de 10', () => {
  for (const [id, ligne, col] of [['barre6.0', 3, 4], ['barre6.1', 4, 9], ['barre6.1', 0, 0]]) {
    const e = depuisTexte({ enCours: [id, 'bloc.0', 'bloc.0'], suivantes: ['bloc.0', 'bloc.0', 'bloc.0'], niveau: 1 })
    const apres = poser(e, 0, ligne, col)
    assert.equal(apres.dernierCoup.casesPosees.length, 6, id)
    assert.equal(piece(id).cases.length, 6)
  }
  // Une barre de 6 debout efface six lignes d'un coup quand elles ne manquent que de cette colonne.
  const rangees = ['..........', '..........', '..........', '..........', ...Array(6).fill('#########.')]
  const e = depuisTexte({ rangees, enCours: ['barre6.1', 'bloc.0', 'bloc.0'], suivantes: ['bloc.0', 'bloc.0', 'bloc.0'], niveau: 1 })
  const apres = poser(e, 0, 4, 9)
  assert.equal(apres.dernierCoup.lignes.length, 6)
})

test('les mêmes rangées donnent toujours la même main : la variété ne tire rien au hasard', () => {
  const rangees = ['..........', '..........', '..........', '.#########', '.#########', '.#########', '#########.', '#########.', '#########.', '.........#']
  const grille = rangees.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
  for (const niveau of [1, 2]) {
    const a = grosCoups({ grille, niveau, main: ['bloc.0', 'bloc.0', 'bloc.0'] })
    const b = grosCoups({ grille, niveau, main: ['bloc.0', 'bloc.0', 'bloc.0'] })
    assert.deepEqual(a, b, `niveau ${niveau}`)
  }
})
