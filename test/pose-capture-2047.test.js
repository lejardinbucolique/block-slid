// La capture du 29/11 à 20 h 47 (BS74) : le joueur n'a reçu que des barres couchées sur une grille dont la colonne 0 et la colonne 1
// sont presque vides, il attendait des barres debout. Ce fichier rejoue la grille par chaque chemin qui tire des pièces (une main
// qui arrive, la main qui arrive après un « supprimer », la main neuve du bonus changer, l'aperçu joué ou supprimé d'avance aux
// niveaux 1 et 2) et à chaque niveau.
//
// Ce que les mesures disent de cette grille : les points se font en effaçant les COLONNES 3 à 9 d'un coup par la rangée du haut, que
// seules des barres couchées comblent ; le plan debout de la capture (colonnes 0 et 1) rapporte moins (2610 points contre 3410 pour
// la main de BS71 et 3715 au mieux avec trois pièces, cherchés sur toutes les pièces du catalogue). Ces tests fixent ce que le tirage
// sait faire sur cette grille (la main qui arrive est celle du plus gros coup) ; ils ne tranchent pas l'attente « barres debout » de
// la tâche BS74, laissée au joueur (voir le journal) : la main de la capture, elle, a été tirée avant que la grille soit dans cet état.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  REGLAGES_EN_JEU,
  NIVEAU_MIN,
  NIVEAU_MAX,
  NIVEAU_APERCU_JOUABLE,
  CATALOGUE,
  depuisTexte,
  poser,
  supprimerPiece,
  changerPieces,
  reserveInitiale,
  RESERVE_MAX,
  grosCoups,
} from '../src/pose/index.js'
import { infos, tientEn, versMasques } from '../src/pose/masques.js'
import { compter } from '../src/pose/emboitement.js'
import { suite as solveur, grilleDe } from './pose-verificateur.js'

const DIM = { hauteur: REGLAGES.lignes, largeur: REGLAGES.colonnes, plein: (1 << REGLAGES.colonnes) - 1 }
const NIVEAUX = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)

// La grille de la capture, rangée 0 en haut, colonne 0 à gauche.
const CAPTURE = [
  '#.........',
  '#.########',
  '#..#######',
  '...#######',
  '..########',
  '..########',
  '..########',
  '.#########',
  '.#########',
  '.#########',
]
// La main de la capture : trois barres couchées (2, 3, 2) ; la future main : une barre de 5 couchée.
const MAIN_CAPTURE = ['barre2.0', 'barre3.0', 'barre2.0']
const APERCU_CAPTURE = ['barre5.0', 'bloc.0', 'carre2.0']

const ids = (liste) => liste.filter(Boolean).map((x) => x.id)
const grilleDeTexte = (dessin) => dessin.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
const reserve = () => ({ ...reserveInitiale(), supprimer: RESERVE_MAX, changer: RESERVE_MAX })
const etatDeDepart = (niveau, graine, enCours = MAIN_CAPTURE, suivantes = APERCU_CAPTURE) =>
  depuisTexte({ rangees: CAPTURE, enCours, suivantes, niveau, graine, reserve: reserve(), reglages: REGLAGES_EN_JEU })

const cases = (id) => CATALOGUE.find((p) => p.id === id).cases.length

// Les points du meilleur emploi de ces pièces (toutes les façons de les poser, dans tous les ordres), rejoués avec les mêmes
// règles que reglages.js sans la série : cases posées, plus cases effacées fois le nombre de lignes et de colonnes effacées d'un coup.
function meilleurEmploi(dessin, liste) {
  const depart = versMasques(grilleDeTexte(dessin))
  let meilleur = 0
  const rec = (rangees, restantes, total) => {
    if (restantes.length === 0) { meilleur = Math.max(meilleur, total); return }
    const vues = new Set()
    restantes.forEach((id, n) => {
      if (vues.has(id)) return
      vues.add(id)
      const q = infos(id)
      const reste = restantes.filter((_, j) => j !== n)
      for (let l = 0; l + q.hauteur <= DIM.hauteur; l++) {
        for (let k = 0; k + q.largeur <= DIM.largeur; k++) {
          if (!tientEn(rangees, q, l, k)) continue
          const c = compter(rangees, q, cases(id), l, k, DIM)
          rec(c.grille, reste, total + c.points)
        }
      }
    })
  }
  rec(depart, liste, 0)
  return meilleur
}

const POINTS_CAPTURE = () => meilleurEmploi(CAPTURE, MAIN_CAPTURE)
const POINTS_PLAN_DEBOUT = () => meilleurEmploi(CAPTURE, ['barre5.1', 'barre2.1', 'barre3.1'])

test('la grille du test est bien celle de la capture', () => {
  assert.equal(CAPTURE.length, 10)
  assert.ok(CAPTURE.every((r) => r.length === 10))
  assert.equal(CAPTURE[0], '#.........')
  assert.equal(CAPTURE.join('').split('#').length - 1, 76, 'soixante-seize cases pleines')
})

test('la main de la capture rapportait peu : de quoi vider la rangée du haut seulement', () => {
  // Trois barres couchées : sept colonnes en trois coups, mais rien de plus gros.
  assert.ok(POINTS_CAPTURE() < 2000, `${POINTS_CAPTURE()} points`)
})

test('les barres debout de la capture rapportent moins que la barre de 5 couchée du haut : le sens vient de la grille', () => {
  const debout = POINTS_PLAN_DEBOUT()
  const avecLaCouchee = meilleurEmploi(CAPTURE, ['barre5.0', 'barre2.1', 'barre3.0'])
  assert.ok(avecLaCouchee > debout, `${avecLaCouchee} contre ${debout} points`)
})

test('une main qui arrive est celle des gros coups de la grille, à chaque niveau : la barre de 5 y est', () => {
  for (const niveau of NIVEAUX) {
    const r = grosCoups({ grille: grilleDeTexte(CAPTURE), niveau, main: MAIN_CAPTURE })
    assert.ok(r, `niveau ${niveau}`)
    assert.ok(r.main.includes('barre5.0'), `niveau ${niveau} : ${r.main}`)
    assert.ok(meilleurEmploi(CAPTURE, r.main) > POINTS_CAPTURE(), `niveau ${niveau} : ${r.main}`)
  }
})

test('main neuve (début de partie, main vide) : la barre de 5 y est, à chaque niveau et pour trois pièces', () => {
  for (const niveau of NIVEAUX) {
    for (const nombre of [1, 2, 3]) {
      const r = grosCoups({ grille: grilleDeTexte(CAPTURE), niveau, main: [], nombre })
      assert.ok(r, `niveau ${niveau}, ${nombre} pièces`)
      assert.ok(r.main.includes('barre5.0'), `niveau ${niveau}, ${nombre} pièces : ${r.main}`)
    }
  }
})

test('après un « supprimer » des trois pièces de la main, la main qui arrive contient la barre de 5, à chaque niveau', () => {
  for (const niveau of NIVEAUX) {
    for (let graine = 1; graine <= 8; graine++) {
      let e = etatDeDepart(niveau, graine)
      for (const i of [0, 1, 2]) e = supprimerPiece(e, i)
      assert.equal(e.dernierBonus.nouveauTour, true)
      const main = ids(e.enCours)
      assert.ok(main.includes('barre5.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(meilleurEmploi(CAPTURE, main.slice(0, 3)) > POINTS_CAPTURE(), `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(solveur(grilleDe(e), [main]), `niveau ${niveau}, graine ${graine} : la main se pose`)
    }
  }
})

test('aux niveaux 1 et 2 l\'aperçu se joue : supprimé d\'avance, la main qui arrive reste celle des gros coups', () => {
  for (const niveau of NIVEAUX.filter((n) => n <= NIVEAU_APERCU_JOUABLE)) {
    for (let graine = 1; graine <= 8; graine++) {
      let e = etatDeDepart(niveau, graine)
      for (const i of [3, 4, 5, 0, 1, 2]) e = supprimerPiece(e, i)
      const main = ids(e.enCours)
      assert.ok(main.includes('barre5.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(solveur(grilleDe(e), [main, ids(e.suivantes)]), `niveau ${niveau}, graine ${graine} : la main puis l'aperçu se posent`)
    }
  }
})

test('le bonus changer donne une main neuve avec la barre de 5, à chaque niveau', () => {
  for (const niveau of NIVEAUX) {
    for (let graine = 1; graine <= 8; graine++) {
      const c = changerPieces(etatDeDepart(niveau, graine))
      const main = ids(c.enCours)
      assert.ok(main.includes('barre5.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(solveur(grilleDe(c), [main, ids(c.suivantes)]), `niveau ${niveau}, graine ${graine}`)
    }
  }
})

// Aux niveaux 1 et 2 (BS79), la future main annoncée arrive telle quelle ; plus haut, les gros coups la changent.
test('la main qui arrive en fin de tour (la dernière pièce posée) est celle des gros coups aux niveaux 3 à 10, l\'aperçu annoncé aux niveaux 1 et 2', () => {
  for (const niveau of NIVEAUX) {
    for (let graine = 1; graine <= 8; graine++) {
      // Une main d'une seule pièce, l'aperçu de la capture : la pose finit le tour.
      const e = etatDeDepart(niveau, graine, ['bloc.0', null, null], MAIN_CAPTURE)
      const apres = poser(e, 0, 2, 1)
      assert.equal(apres.dernierCoup.nouveauTour, true)
      const main = ids(apres.enCours)
      if (niveau <= NIVEAU_APERCU_JOUABLE) {
        assert.deepEqual(main, ids(e.suivantes), `niveau ${niveau}, graine ${graine}`)
        assert.equal(apres.dernierCoup.mainRemplacee, false)
        continue
      }
      assert.ok(main.includes('barre5.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
    }
  }
})

// BS75 : aux niveaux 1 et 2, la future main vidée avant la main est remplie aussitôt, sur la grille du moment, sans toucher la main.
test('aperçu vidé avant la main : il est rempli aussitôt avec les gros coups de la grille du moment, la main ne change pas, tout se pose', () => {
  for (const niveau of NIVEAUX.filter((n) => n <= NIVEAU_APERCU_JOUABLE)) {
    for (let graine = 1; graine <= 8; graine++) {
      // La main de la capture, un aperçu de trois blocs posés dans la colonne 0 vide.
      let e = etatDeDepart(niveau, graine, MAIN_CAPTURE, ['bloc.0', 'bloc.0', 'bloc.0'])
      e = poser(e, 3, 7, 0)
      e = poser(e, 4, 8, 0)
      e = poser(e, 5, 9, 0)
      assert.ok(e, `niveau ${niveau}, graine ${graine} : les blocs se posent`)
      assert.equal(e.dernierCoup.nouveauTour, false)
      assert.deepEqual(ids(e.enCours), MAIN_CAPTURE, 'la main reste')
      const apercu = ids(e.suivantes)
      assert.equal(apercu.length, 3, `niveau ${niveau}, graine ${graine} : ${apercu}`)
      // Les pièces du plus gros coup sur la grille du moment, à la suite de la main.
      const gros = grosCoups({ grille: e.grille, niveau, main: MAIN_CAPTURE, nombre: 6 })
      for (const id of gros ? gros.main.slice(3) : []) assert.ok(apercu.includes(id), `niveau ${niveau}, graine ${graine} : ${apercu}, attendu ${gros.main}`)
      assert.ok(solveur(grilleDe(e), [ids(e.enCours), apercu]), `niveau ${niveau}, graine ${graine} : la main puis l'aperçu se posent`)
    }
  }
})

test('aperçu supprimé d\'avance : il est rempli aussitôt, la main ne change pas', () => {
  for (const niveau of NIVEAUX.filter((n) => n <= NIVEAU_APERCU_JOUABLE)) {
    let e = etatDeDepart(niveau, 3)
    for (const i of [3, 4, 5]) e = supprimerPiece(e, i)
    assert.equal(e.dernierBonus.nouveauTour, false)
    assert.deepEqual(ids(e.enCours), MAIN_CAPTURE)
    assert.equal(ids(e.suivantes).length, 3)
  }
})
