// Ranger les pièces au doigt (BS76) : entre la main et la future main, aux niveaux 1 et 2, une pièce se met de côté
// sur une place vide ou échange sa place avec celle qui l'occupe. Ce n'est pas un coup.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  deplacerPiece,
  peutDeplacer,
  poser,
  pieceA,
  supprimerPiece,
  annulerCoup,
  exporterPartie,
  importerPartie,
  depuisTexte,
  reserveVide,
} from '../src/pose/index.js'

const ids = (liste) => liste.map((x) => x && x.id)
const copie = (x) => JSON.parse(JSON.stringify(x))

// Une partie sur grille vide : trois barres de 2 en main, un bloc, un carré et un T en future main.
const partie = (niveau = 1, extra = {}) => depuisTexte({
  niveau,
  enCours: ['barre2.0', 'barre2.0', 'barre2.0'],
  suivantes: ['bloc.0', 'carre2.0', 't.0'],
  reserve: { ...reserveVide(), annuler: 1 },
  ...extra,
})

test('ranger : une pièce de la main échange sa place avec celle de la future main', () => {
  const e = partie()
  const r = deplacerPiece(e, 0, 4)
  assert.ok(r)
  assert.deepEqual(ids(r.enCours), ['carre2.0', 'barre2.0', 'barre2.0'])
  assert.deepEqual(ids(r.suivantes), ['bloc.0', 'barre2.0', 't.0'])
  assert.equal(r.dernierBonus.echange, true)
  // L'ancien état n'a pas bougé.
  assert.deepEqual(ids(e.enCours), ['barre2.0', 'barre2.0', 'barre2.0'])
  assert.deepEqual(ids(e.suivantes), ['bloc.0', 'carre2.0', 't.0'])
})

test("ranger : de la future main vers la main, et d'une place à l'autre de la même rangée", () => {
  const e = partie()
  const vers = deplacerPiece(e, 5, 1)
  assert.deepEqual(ids(vers.enCours), ['barre2.0', 't.0', 'barre2.0'])
  assert.deepEqual(ids(vers.suivantes), ['bloc.0', 'carre2.0', 'barre2.0'])
  const dans = deplacerPiece(e, 3, 5)
  assert.deepEqual(ids(dans.suivantes), ['t.0', 'carre2.0', 'bloc.0'])
  assert.deepEqual(ids(dans.enCours), ids(e.enCours))
})

test("ranger : lâchée sur une place vide, la pièce s'y range et laisse sa place vide", () => {
  // La place 4 de la future main est vide (sa pièce est déjà posée).
  const e = partie(1, { suivantes: ['bloc.0', null, 't.0'] })
  const r = deplacerPiece(e, 0, 4)
  assert.deepEqual(ids(r.enCours), [null, 'barre2.0', 'barre2.0'])
  assert.deepEqual(ids(r.suivantes), ['bloc.0', 'barre2.0', 't.0'])
  assert.equal(r.dernierBonus.echange, false)
  assert.equal(r.dernierBonus.nouveauTour, false)
  // Le contraire : une place vide de la main reçoit une pièce de la future main.
  const m = partie(2, { enCours: ['barre2.0', null, 'barre2.0'] })
  const s = deplacerPiece(m, 3, 1)
  assert.deepEqual(ids(s.enCours), ['barre2.0', 'bloc.0', 'barre2.0'])
  assert.deepEqual(ids(s.suivantes), [null, 'carre2.0', 't.0'])
  assert.equal(pieceA(s, 1).id, 'bloc.0')
})

test('ranger : ni coup, ni point, ni défi, ni bonus dépensé', () => {
  const e = partie()
  const r = deplacerPiece(e, 1, 3)
  assert.equal(r.coups, e.coups)
  assert.equal(r.score, e.score)
  assert.equal(r.serie, e.serie)
  assert.equal(r.tours, e.tours)
  assert.deepEqual(r.defi, e.defi)
  assert.equal(r.palier, e.palier)
  assert.deepEqual(r.grille, e.grille)
  assert.deepEqual(r.reserve, e.reserve)
  assert.equal(r.dernierCoup, null)
  assert.equal(r.dernierBonus.sorte, 'ranger')
})

test('ranger : les pièces gardent leur état (tournable) et leur couleur', () => {
  const e = partie(1, { enCours: [{ id: 'barre2.0', tournable: true }, 'barre2.0', 'barre2.0'] })
  const r = deplacerPiece(e, 0, 3)
  assert.equal(r.suivantes[0].tournable, true)
  assert.equal(r.suivantes[0].couleur, e.enCours[0].couleur)
  assert.equal(r.enCours[0].id, 'bloc.0')
  // Une copie : changer la nouvelle ne touche pas l'ancienne.
  r.suivantes[0].tournable = false
  assert.equal(e.enCours[0].tournable, true)
})

test('ranger : refusé aux niveaux 3 à 10, où la future main ne se joue pas', () => {
  for (const niveau of [3, 4, 7, 10]) {
    const e = partie(niveau)
    assert.equal(deplacerPiece(e, 0, 3), null, `niveau ${niveau}`)
    assert.equal(peutDeplacer(e, 0, 1), false, `niveau ${niveau}`)
  }
  for (const niveau of [1, 2]) assert.equal(peutDeplacer(partie(niveau), 0, 3), true, `niveau ${niveau}`)
})

test('ranger : refusé pour une place hors des six, la même place ou un départ vide', () => {
  const e = partie(1, { enCours: ['barre2.0', null, 'barre2.0'] })
  assert.equal(deplacerPiece(e, 0, 0), null)
  assert.equal(deplacerPiece(e, 1, 3), null, 'place de départ vide')
  assert.equal(deplacerPiece(e, -1, 3), null)
  assert.equal(deplacerPiece(e, 0, 6), null)
  assert.equal(deplacerPiece(e, 0, 1.5), null)
  assert.equal(deplacerPiece(e, '0', 3), null)
  assert.equal(deplacerPiece(e, 0, undefined), null)
})

test('ranger : la dernière pièce de la main partie dans la future main finit le tour', () => {
  const e = partie(1, { enCours: [null, 'barre2.0', null], suivantes: ['bloc.0', null, 't.0'] })
  const r = deplacerPiece(e, 1, 4)
  assert.equal(r.dernierBonus.nouveauTour, true)
  assert.equal(r.tours, e.tours + 1)
  // La pièce rangée est passée en main avec le reste de la future main ; le coup n'est pas compté pour autant.
  assert.equal(r.coups, e.coups)
  assert.equal(r.score, e.score)
})

test('ranger : une pièce rangée se pose ensuite depuis sa nouvelle place', () => {
  const e = partie()
  const r = deplacerPiece(e, 0, 3)
  // La place 3 tient maintenant une barre ; le bloc est en main à la place 0.
  assert.equal(pieceA(r, 3).id, 'barre2.0')
  const p = poser(r, 3, 0, 0)
  assert.ok(p)
  assert.equal(p.coups, 1)
  assert.equal(p.dernierCoup.apercu, true)
  assert.equal(p.dernierCoup.piece, 'barre2.0')
  assert.equal(pieceA(p, 3), null)
  assert.equal(pieceA(p, 0).id, 'bloc.0')
})

test("ranger : l'annulation de la pose d'avant reste possible", () => {
  const posee = poser(partie(), 0, 0, 0)
  const r = deplacerPiece(posee, 1, 3)
  assert.ok(r.annulation)
  const a = annulerCoup(r)
  assert.ok(a)
  assert.equal(a.coups, 0)
  assert.deepEqual(ids(a.enCours), ['barre2.0', 'barre2.0', 'barre2.0'])
})

test('ranger : ranger puis supprimer la pièce rangée', () => {
  const e = partie(1, { reserve: { ...reserveVide(), supprimer: 1 } })
  const r = deplacerPiece(e, 0, 5)
  const s = supprimerPiece(r, 5)
  assert.ok(s)
  assert.equal(pieceA(s, 5), null)
  assert.equal(pieceA(s, 0).id, 't.0')
})

test('ranger : la partie rangée se garde et se reprend telle quelle', () => {
  const e = partie(2)
  const r = deplacerPiece(e, 2, 3)
  const donnees = copie(exporterPartie(r))
  const relue = importerPartie(donnees)
  assert.ok(relue)
  assert.deepEqual(ids(relue.enCours), ['barre2.0', 'barre2.0', 'bloc.0'])
  assert.deepEqual(ids(relue.suivantes), ['barre2.0', 'carre2.0', 't.0'])
  assert.equal(relue.coups, 0)
  assert.deepEqual(exporterPartie(relue), donnees)
  // Et la partie reprise se range encore.
  assert.ok(deplacerPiece(relue, 3, 0))
})

test('ranger : le scénario en cours reste valable, les mêmes pièces sont toujours visibles', () => {
  const e = partie()
  e.scenario = { suite: [{ id: 'barre2.0', l: 0, k: 0 }, { id: 'bloc.0', l: 5, k: 5 }], visibles: 2 }
  const r = deplacerPiece(e, 0, 3)
  assert.deepEqual(r.scenario, e.scenario)
})

test('ranger : la future main vidée par un rangement est remplie aussitôt, la main ne change pas', () => {
  // Une seule pièce reste dans la future main ; elle vient dans la place vide de la main.
  const e = partie(1, { enCours: ['barre2.0', null, 'barre2.0'], suivantes: [null, 'carre2.0', null] })
  const r = deplacerPiece(e, 4, 1)
  assert.deepEqual(ids(r.enCours), ['barre2.0', 'carre2.0', 'barre2.0'])
  assert.equal(r.suivantes.length, 3)
  assert.ok(r.suivantes.every(Boolean), 'trois pièces neuves en future main')
  assert.equal(r.dernierBonus.nouveauTour, false)
  assert.equal(r.coups, e.coups)
  assert.equal(r.score, e.score)
})
