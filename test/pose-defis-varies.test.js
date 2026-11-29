// Les défis variés de block-pose (BS70) : six sortes au lieu du seul « X points en N coups », tirées sans se
// répéter, calées par niveau, relues depuis une partie gardée d'avant.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  GAINS,
  GENRES_DEFI,
  CATALOGUE,
  LIGNES_MAX_PAR_COUP,
  COLONNES_MAX_PAR_COUP,
  NIVEAU_MIN,
  NIVEAU_MAX,
  piece,
  nouveauDefi,
  variantesDefi,
  defiSuivant,
  avancerDefi,
  issueDuDefi,
  texteDefi,
  melanger,
  pointsMaxEnCoups,
  nouvellePartie,
  depuisTexte,
  poser,
  annulerCoup,
  exporterPartie,
  importerPartie,
  reserveVide,
} from '../src/pose/index.js'
import { jouer } from '../tools/simulateur-pose.js'

const NIVEAUX = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
const VIDE = '..........'
const GENRES_AUTRES = GENRES_DEFI.filter((g) => g !== 'points')

// Les cases d'une pièce posée en (0, 0) sont les seules à manquer aux lignes et colonnes données ; une case témoin
// en (9, 9) garde la grille de se vider.
function grillePourEffacer(id, lignes, colonnes) {
  const manque = new Set(piece(id).cases.map((c) => `${c.ligne},${c.col}`))
  return Array.from({ length: 10 }, (_, l) => [...VIDE].map((_, k) => (
    ((lignes.includes(l) || colonnes.includes(k)) && !manque.has(`${l},${k}`)) || (l === 9 && k === 9) ? '#' : '.'
  )).join(''))
}

function partie(options = {}) {
  return depuisTexte({
    enCours: ['bloc.0', 'bloc.0', 'bloc.0'],
    suivantes: ['bloc.0', 'bloc.0', 'bloc.0'],
    palier: 1e9,
    ...options,
  })
}

const defi = (genre, cible, coups, plus = {}) => ({ genre, cible, coups, scoreDebut: 0, coupsFaits: 0, progres: 0, ...plus })
const aucun = { lignes: 0, colonnes: 0, cases: 0 }

// --- Les tables ------------------------------------------------------------------------

test('chaque sorte a ses variantes à chaque niveau, entières et à la portée du catalogue', () => {
  const maxL = Math.min(LIGNES_MAX_PAR_COUP, COLONNES_MAX_PAR_COUP)
  for (const genre of GENRES_DEFI) {
    for (const niveau of NIVEAUX) {
      const variantes = variantesDefi(genre, niveau)
      assert.ok(variantes.length >= 1, `${genre}, niveau ${niveau}`)
      for (const [cible, coups] of variantes) {
        const quoi = `${genre}, niveau ${niveau} : ${cible} en ${coups}`
        assert.ok(Number.isInteger(cible) && cible >= 1 && Number.isInteger(coups) && coups >= 1, quoi)
        if (genre === 'points') assert.ok(cible <= pointsMaxEnCoups(coups, REGLAGES), quoi)
        if (genre === 'gros') assert.ok(cible <= maxL, quoi)
        if (genre === 'serie' || genre === 'croisement') assert.ok(cible <= coups, quoi)
        if (genre === 'lignes') assert.ok(cible <= coups * (LIGNES_MAX_PAR_COUP + COLONNES_MAX_PAR_COUP), quoi)
        if (genre === 'cases') assert.ok(cible <= coups * REGLAGES.lignes * REGLAGES.colonnes, quoi)
      }
    }
  }
  assert.ok(CATALOGUE.some((p) => p.hauteur >= maxL || p.largeur >= maxL), 'un gros coup demande une pièce assez longue')
})

test('à chaque niveau, une sorte a plusieurs variantes de nombres de coups différents (de quoi ne pas se répéter)', () => {
  for (const genre of GENRES_AUTRES) {
    for (const niveau of NIVEAUX) {
      const coups = new Set(variantesDefi(genre, niveau).map(([, c]) => c))
      assert.ok(coups.size >= 2, `${genre}, niveau ${niveau} : un seul nombre de coups`)
    }
  }
})

test('la variante « points » qui ouvre une partie est celle de GAINS.defis, la première de sa sorte', () => {
  for (const niveau of NIVEAUX) {
    assert.deepEqual(variantesDefi('points', niveau)[0], GAINS.defis[niveau - 1])
    assert.equal(nouveauDefi(niveau, 0).genre, 'points')
    assert.equal(nouvellePartie({ graine: 4, niveau }).defi.genre, 'points')
  }
  assert.deepEqual(variantesDefi('lignes', 99), variantesDefi('lignes', NIVEAU_MAX), 'un niveau hors table retombe sur le dernier')
})

// --- La progression de chaque sorte ----------------------------------------------------

test('points : le progrès est le score gagné depuis le début du défi', () => {
  const d = avancerDefi(defi('points', 100, 5, { scoreDebut: 40 }), aucun, 75)
  assert.equal(d.progres, 35)
  assert.equal(d.coupsFaits, 1)
  assert.equal(issueDuDefi(d), null)
  assert.equal(issueDuDefi(avancerDefi(d, aucun, 140)), 'reussi')
})

test('lignes et cases : tout ce qui s\'efface compte, poses après poses', () => {
  let d = defi('lignes', 5, 4)
  d = avancerDefi(d, { lignes: 2, colonnes: 0, cases: 20 }, 0)
  d = avancerDefi(d, aucun, 0)
  d = avancerDefi(d, { lignes: 1, colonnes: 1, cases: 19 }, 0)
  assert.equal(d.progres, 4)
  assert.equal(issueDuDefi(d), null)
  d = avancerDefi(d, { lignes: 0, colonnes: 1, cases: 10 }, 0)
  assert.equal(issueDuDefi(d), 'reussi', 'la cible est atteinte au dernier coup : réussi, pas raté')

  let c = defi('cases', 30, 4)
  c = avancerDefi(c, { lignes: 1, colonnes: 0, cases: 10 }, 0)
  c = avancerDefi(c, { lignes: 1, colonnes: 1, cases: 19 }, 0)
  assert.equal(c.progres, 29)
  c = avancerDefi(c, { lignes: 0, colonnes: 1, cases: 10 }, 0)
  assert.equal(issueDuDefi(c), 'reussi')
})

test('gros coup : seule la plus grosse pose compte, pas le cumul', () => {
  let d = defi('gros', 3, 5)
  d = avancerDefi(d, { lignes: 2, colonnes: 0, cases: 20 }, 0)
  d = avancerDefi(d, { lignes: 1, colonnes: 1, cases: 19 }, 0)
  d = avancerDefi(d, { lignes: 0, colonnes: 1, cases: 10 }, 0)
  assert.equal(d.progres, 2)
  assert.equal(issueDuDefi(d), null)
  d = avancerDefi(d, { lignes: 2, colonnes: 1, cases: 28 }, 0)
  assert.equal(issueDuDefi(d), 'reussi')
})

test('croisement : une ligne ET une colonne dans la même pose', () => {
  let d = defi('croisement', 2, 5)
  d = avancerDefi(d, { lignes: 3, colonnes: 0, cases: 30 }, 0)
  d = avancerDefi(d, { lignes: 0, colonnes: 2, cases: 20 }, 0)
  assert.equal(d.progres, 0, 'des lignes et des colonnes en deux poses ne font pas un croisement')
  d = avancerDefi(d, { lignes: 1, colonnes: 1, cases: 19 }, 0)
  assert.equal(d.progres, 1)
  d = avancerDefi(d, { lignes: 2, colonnes: 3, cases: 45 }, 0)
  assert.equal(issueDuDefi(d), 'reussi')
})

test('série : des poses qui effacent à la suite, une pose qui n\'efface rien remet à zéro', () => {
  let d = defi('serie', 3, 6)
  d = avancerDefi(d, { lignes: 1, colonnes: 0, cases: 10 }, 0)
  d = avancerDefi(d, { lignes: 0, colonnes: 1, cases: 10 }, 0)
  assert.equal(d.progres, 2)
  d = avancerDefi(d, aucun, 0)
  assert.equal(d.progres, 0)
  d = avancerDefi(d, { lignes: 1, colonnes: 0, cases: 10 }, 0)
  assert.equal(d.progres, 1)
  assert.equal(issueDuDefi(d), null)
  d = avancerDefi(d, { lignes: 1, colonnes: 0, cases: 10 }, 0)
  assert.equal(d.progres, 2)
  d = avancerDefi(d, aucun, 0)
  assert.equal(issueDuDefi(d), 'rate', 'six poses faites sans trois d\'affilée')
})

test('un défi dont les coups sont épuisés est raté, jamais avant', () => {
  let d = defi('lignes', 99, 3)
  for (let i = 0; i < 2; i++) {
    d = avancerDefi(d, aucun, 0)
    assert.equal(issueDuDefi(d), null)
  }
  assert.equal(issueDuDefi(avancerDefi(d, aucun, 0)), 'rate')
})

// --- Le tirage du défi suivant ---------------------------------------------------------

test('le défi suivant n\'est jamais de la même sorte que celui qui finit', () => {
  for (const niveau of NIVEAUX) {
    for (const genre of GENRES_DEFI) {
      for (let m = 0; m < 200; m++) {
        const suivant = defiSuivant(defi(genre, 1, 1), niveau, 500, melanger(m, niveau), GAINS)
        assert.notEqual(suivant.genre, genre, `niveau ${niveau}, après ${genre}`)
      }
    }
  }
})

test('toutes les sortes et toutes les variantes sortent, à chaque niveau', () => {
  for (const niveau of NIVEAUX) {
    const vus = new Set()
    let genre = 'points'
    for (let m = 0; m < 600; m++) {
      const suivant = defiSuivant(defi(genre, 1, 1), niveau, 0, melanger(m, 7 * m + 1), GAINS)
      vus.add(`${suivant.genre} ${suivant.cible}/${suivant.coups}`)
      genre = suivant.genre
    }
    for (const g of GENRES_DEFI) {
      for (const [cible, coups] of variantesDefi(g, niveau)) assert.ok(vus.has(`${g} ${cible}/${coups}`), `niveau ${niveau} : ${g} ${cible}/${coups} ne sort jamais`)
    }
  }
})

test('le tirage ne dépend que de l\'état : le même mélange rend le même défi', () => {
  const a = defiSuivant(defi('serie', 3, 8), 4, 900, melanger(12, 900, 77), GAINS)
  const b = defiSuivant(defi('serie', 3, 8), 4, 900, melanger(12, 900, 77), GAINS)
  assert.deepEqual(a, b)
  assert.equal(a.scoreDebut, 900)
  assert.equal(a.coupsFaits, 0)
  assert.equal(a.progres, 0)
})

test('une seule sorte permise : le défi change au moins de variante', () => {
  const gains = { ...GAINS, genresDefi: ['lignes'] }
  const precedent = nouveauDefi(5, 0, gains, { genre: 'lignes', variante: 0 })
  for (let m = 0; m < 60; m++) {
    const suivant = defiSuivant(precedent, 5, 0, melanger(m), gains)
    assert.equal(suivant.genre, 'lignes')
    assert.ok(suivant.cible !== precedent.cible || suivant.coups !== precedent.coups, 'la même variante revient')
  }
})

// --- Dans la partie --------------------------------------------------------------------

test('un défi « lignes » réussi : supprimer en gain, et un défi d\'une autre sorte arrive', () => {
  const rangees = grillePourEffacer('carre4.0', [0, 1, 2, 3], [])
  const e = poser(partie({ rangees, enCours: ['carre4.0', 'bloc.0', 'bloc.0'], defi: defi('lignes', 4, 6) }), 0, 0, 0)
  assert.equal(e.dernierCoup.lignes.length, 4)
  assert.equal(e.dernierCoup.defiFini, 'reussi')
  assert.deepEqual(e.dernierCoup.gains.find((g) => g.cause === 'defi'), { cause: 'defi', sorte: 'supprimer', ajoute: true })
  assert.notEqual(e.defi.genre, 'lignes')
  assert.equal(e.defi.scoreDebut, e.score)
  assert.equal(e.defi.coupsFaits, 0)
})

test('un défi « gros coup » : trois lignes d\'un coup le réussissent, une pose simple ne fait qu\'avancer les coups', () => {
  const simple = poser(partie({ defi: defi('gros', 3, 6) }), 0, 0, 0)
  assert.equal(simple.dernierCoup.defiFini, null)
  assert.deepEqual(simple.defi, defi('gros', 3, 6, { coupsFaits: 1 }))

  const rangees = grillePourEffacer('barre5.1', [0, 1, 2, 3, 4], [])
  const gros = poser(partie({ rangees, enCours: ['barre5.1', 'bloc.0', 'bloc.0'], defi: defi('gros', 3, 6) }), 0, 0, 0)
  assert.equal(gros.dernierCoup.defiFini, 'reussi')
})

test('un défi « série » raté : rien ne se perd, un autre défi arrive', () => {
  let e = partie({ defi: defi('serie', 2, 2), reserve: { ...reserveVide(), supprimer: 1 } })
  e = poser(e, 0, 0, 0)
  e = poser(e, 1, 0, 1)
  assert.equal(e.dernierCoup.defiFini, 'rate')
  assert.deepEqual(e.reserve, { ...reserveVide(), supprimer: 1 })
  assert.notEqual(e.defi.genre, 'serie')
})

test('annuler une pose qui finit un défi rend le défi d\'avant, et la rejouer redonne le même défi suivant', () => {
  const rangees = grillePourEffacer('carre4.0', [0, 1, 2, 3], [])
  const avant = partie({ rangees, enCours: ['carre4.0', 'bloc.0', 'bloc.0'], defi: defi('lignes', 4, 6), reserve: { ...reserveVide(), annuler: 1 } })
  const apres = poser(avant, 0, 0, 0)
  const retour = annulerCoup(apres)
  assert.deepEqual(retour.defi, avant.defi)
  assert.deepEqual(poser(retour, 0, 0, 0).defi, apres.defi)
})

test('le défi se garde et se relit, quelle que soit sa sorte', () => {
  for (const genre of GENRES_DEFI) {
    const e = partie({ defi: defi(genre, 2, 6, { coupsFaits: 2, progres: 1, scoreDebut: 0 }) })
    const d = JSON.parse(JSON.stringify(exporterPartie(e)))
    assert.equal(d.defi.genre, genre)
    const lue = importerPartie(d)
    assert.ok(lue, genre)
    assert.deepEqual(lue.defi, e.defi)
    assert.deepEqual(exporterPartie(lue), d)
  }
})

test('une partie gardée avant BS70 (défi sans sorte, avec `points`) se relit comme un défi « points »', () => {
  const e = partie({ score: 50, defi: { coups: 8, scoreDebut: 10, coupsFaits: 3 } })
  const d = JSON.parse(JSON.stringify(exporterPartie(e)))
  d.defi = { points: 740, coups: 8, scoreDebut: 10, coupsFaits: 3 }
  const lue = importerPartie(d)
  assert.ok(lue)
  assert.deepEqual(lue.defi, { genre: 'points', cible: 740, coups: 8, scoreDebut: 10, coupsFaits: 3, progres: 40 })
  assert.equal(poser(lue, 0, 0, 0).defi.progres, 51 - 10)
})

test('relire un défi abîmé : refusé', () => {
  const base = JSON.parse(JSON.stringify(exporterPartie(partie({ score: 5, defi: defi('lignes', 3, 5, { progres: 1 }) }))))
  assert.ok(importerPartie(JSON.parse(JSON.stringify(base))))
  const abime = (f) => { const d = JSON.parse(JSON.stringify(base)); f(d.defi); return importerPartie(d) }
  assert.equal(abime((x) => { x.genre = 'inconnue' }), null)
  assert.equal(abime((x) => { x.cible = 0 }), null)
  assert.equal(abime((x) => { x.progres = -1 }), null)
  assert.equal(abime((x) => { x.progres = 'x' }), null)
  assert.equal(abime((x) => { delete x.cible }), null)
})

// --- L'écran ---------------------------------------------------------------------------

test('le texte de chaque défi dit ce qu\'il faut faire et en combien de coups', () => {
  assert.equal(texteDefi(defi('points', 740, 8)), '740 points en 8 coups')
  assert.equal(texteDefi(defi('points', 1700, 8)), `${(1700).toLocaleString('fr-FR')} points en 8 coups`)
  assert.equal(texteDefi(defi('lignes', 6, 8)), '6 lignes ou colonnes en 8 coups')
  assert.equal(texteDefi(defi('cases', 60, 8)), '60 cases effacées en 8 coups')
  assert.equal(texteDefi(defi('gros', 3, 7)), "3 lignes ou colonnes d'un coup, en 7 coups")
  assert.equal(texteDefi(defi('croisement', 1, 9)), "ligne + colonne d'un coup, en 9 coups")
  assert.equal(texteDefi(defi('croisement', 2, 9)), "ligne + colonne d'un coup, 2 fois en 9 coups")
  assert.equal(texteDefi(defi('serie', 3, 9)), '3 coups de suite qui effacent, en 9 coups')
  for (const genre of GENRES_DEFI) {
    for (const niveau of NIVEAUX) {
      for (const [cible, coups] of variantesDefi(genre, niveau)) assert.ok(`Défi : ${texteDefi(defi(genre, cible, coups))}`.length <= 52, `${genre} ${cible}/${coups}`)
    }
  }
})

// --- Pour le robot --------------------------------------------------------------------

test('une partie du robot voit défiler les sortes, jamais deux fois la même de suite, et les défis restent difficiles', () => {
  for (const niveau of [1, 5, 10]) {
    const vus = []
    const m = jouer({ niveau, graine: 11, poses: 250, suivre: (e) => { if (vus.at(-1) !== e.defi.genre) vus.push(e.defi.genre) } })
    assert.ok(new Set(vus).size >= 3, `niveau ${niveau} : seulement ${[...new Set(vus)].join(', ')}`)
    assert.ok(m.defisReussis + m.defisRates > 5, `niveau ${niveau} : peu de défis finis`)
    const reussis = m.defisReussis / (m.defisReussis + m.defisRates)
    assert.ok(reussis < 0.35, `niveau ${niveau} : ${(100 * reussis).toFixed(0)} % de défis réussis`)
  }
})
