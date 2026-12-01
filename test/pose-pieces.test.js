import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FORMES,
  CATALOGUE,
  piece,
  pieceSuivante,
  LIGNES_MAX_PAR_COUP,
  COLONNES_MAX_PAR_COUP,
  disponible,
} from '../src/pose/index.js'

const dessin = (p) => p.cases.map((c) => `${c.ligne},${c.col}`).join(' ')

test('le catalogue a chaque forme cadrée dans toutes ses orientations, 40 pièces (L et J de BS50, barre de 6 de BS78) en tout', () => {
  const attendues = {
    bloc: 1, barre2: 2, barre3: 2, barre4: 2, barre5: 2,
    rectangle: 2, carre2: 1, carre3: 1, carre4: 1,
    coin: 4, grandL: 4, t: 4, l: 4, j: 4, s: 2, z: 2,
    barre6: 2,
  }
  const comptees = {}
  for (const p of CATALOGUE) comptees[p.forme] = (comptees[p.forme] ?? 0) + 1
  assert.deepEqual(comptees, attendues)
  assert.equal(CATALOGUE.length, 40)
})

test('aucune pièce en double, ni par son id ni par son dessin', () => {
  assert.equal(new Set(CATALOGUE.map((p) => p.id)).size, CATALOGUE.length)
  assert.equal(new Set(CATALOGUE.map(dessin)).size, CATALOGUE.length)
})

test('une barre couchée et une barre debout sont deux pièces', () => {
  assert.deepEqual([piece('barre4.0').hauteur, piece('barre4.0').largeur], [1, 4])
  assert.deepEqual([piece('barre4.1').hauteur, piece('barre4.1').largeur], [4, 1])
  assert.deepEqual([piece('rectangle.0').hauteur, piece('rectangle.0').largeur], [2, 3])
  assert.deepEqual([piece('rectangle.1').hauteur, piece('rectangle.1').largeur], [3, 2])
})

test('chaque pièce a le nombre de cases de sa forme, collées au coin haut gauche', () => {
  for (const f of FORMES) {
    const cases = f.motif.join('').replaceAll('.', '').length
    for (const p of CATALOGUE.filter((q) => q.forme === f.forme)) {
      assert.equal(p.cases.length, cases, p.id)
      assert.equal(Math.min(...p.cases.map((c) => c.ligne)), 0, p.id)
      assert.equal(Math.min(...p.cases.map((c) => c.col)), 0, p.id)
    }
  }
  assert.equal(piece('grandL.0').cases.length, 5)
  assert.equal(piece('carre4.0').cases.length, 16)
})

test('la rotation passe à l\'orientation suivante d\'un quart de tour horaire, en boucle', () => {
  for (const p of CATALOGUE) {
    const suivante = piece(pieceSuivante(p.id))
    assert.equal(suivante.forme, p.forme)
    // Quart de tour horaire du dessin de p, ramené au coin haut gauche.
    const tournees = p.cases.map((c) => ({ ligne: c.col, col: p.hauteur - 1 - c.ligne }))
      .sort((a, b) => a.ligne - b.ligne || a.col - b.col)
    assert.equal(dessin({ cases: tournees }), dessin(suivante), p.id)
  }
  // Le coin revient sur lui-même après quatre quarts de tour, la barre après deux.
  let id = 'coin.0'
  for (let i = 0; i < 4; i++) id = pieceSuivante(id)
  assert.equal(id, 'coin.0')
  assert.equal(pieceSuivante(pieceSuivante('barre5.0')), 'barre5.0')
  assert.equal(pieceSuivante('carre3.0'), 'carre3.0')
  assert.equal(pieceSuivante('inconnue.0'), undefined)
})

test('faisabilité : au plus autant de lignes (colonnes) d\'un coup que la plus haute (large) pièce de tous les niveaux', () => {
  // Calculé d'après le catalogue, pour suivre si on y ajoute des pièces. BS78 : sans la barre de 6, qui ne sort qu'aux niveaux 1 et 2 :
  // les conditions de bonus ne dépendent pas du niveau.
  const detous = CATALOGUE.filter((p) => p.niveauMax === undefined)
  assert.equal(LIGNES_MAX_PAR_COUP, Math.max(...detous.map((p) => p.hauteur)))
  assert.equal(COLONNES_MAX_PAR_COUP, Math.max(...detous.map((p) => p.largeur)))
  assert.equal(LIGNES_MAX_PAR_COUP, 5)
  assert.equal(COLONNES_MAX_PAR_COUP, 5)
})

test('la barre de 6 (BS78) : couchée et debout, 6 cases, seulement aux niveaux 1 et 2', () => {
  assert.deepEqual([piece('barre6.0').hauteur, piece('barre6.0').largeur], [1, 6])
  assert.deepEqual([piece('barre6.1').hauteur, piece('barre6.1').largeur], [6, 1])
  assert.equal(piece('barre6.0').cases.length, 6)
  assert.equal(pieceSuivante('barre6.0'), 'barre6.1')
  assert.equal(pieceSuivante('barre6.1'), 'barre6.0')
  for (const id of ['barre6.0', 'barre6.1']) {
    assert.equal(disponible(id, 1), true)
    assert.equal(disponible(id, 2), true)
    assert.equal(disponible(id, 3), false)
    assert.equal(disponible(id, 10), false)
  }
  assert.equal(disponible('barre5.0', 10), true)
})
