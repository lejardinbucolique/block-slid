// L'échéance des recherches du fil principal (BS85) : la recherche des places de la main allait jusqu'à ses 60 000 poses quand la
// grille s'y prêtait mal (un demi-seconde sur un ordinateur, des secondes sur un téléphone lent), au moment où le joueur relâche la
// pièce : la page figée, ses touchers en attente, jusqu'au « la page ne répond pas » du système. Sur l'appareil (REGLAGES_EN_JEU),
// elle s'arrête désormais à ECHEANCE_EN_JEU_MS, aux niveaux 1 et 2 seulement, et le tirage d'avant le scénario prend le relais.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  REGLAGES_EN_JEU,
  ECHEANCE_EN_JEU_MS,
  NIVEAU_APERCU_JOUABLE,
  nouvellePartie,
  poser,
  perdue,
  indicesEnJeu,
  positionsPossibles,
  planifier,
  creerEcheance,
  placerMain,
  suitesQuiVident,
} from '../src/pose/index.js'
import { versMasques } from '../src/pose/masques.js'

// Une grille et une main que la recherche épuise sans conclure : 3 520 descentes avant de dire qu'aucune place ne convient.
const GRILLE = [
  'X.XX.XX.X.',
  '..X.X..XXX',
  '..XXXX...X',
  '.....XXXXX',
  '..XX...XX.',
  '.XXX.X.X..',
  '..........',
  'X..XX.....',
  'X..XX.X..X',
  'XX.XXX..X.',
].map((r) => [...r].map((c) => (c === 'X' ? 'bleu' : null)))
const MAIN = ['carre4.0', 'bloc.0', 'barre2.1']
const DIM = { hauteur: 10, largeur: 10, plein: (1 << 10) - 1 }
const RANGEES = versMasques(GRILLE)
const fixe = () => 0.5

// Une horloge qui saute d'un million de millisecondes à chaque lecture : toute échéance créée est dépassée dès qu'on la regarde.
function avecHorlogePressee(f) {
  const vraie = performance.now
  let t = 0
  performance.now = () => (t += 1e6)
  try { return f() } finally { performance.now = vraie }
}

test('une échéance sans durée n\'existe pas, une échéance se dépasse avec l\'horloge', () => {
  for (const ms of [undefined, null, 0, -5, Number.NaN]) assert.equal(creerEcheance(ms), null, String(ms))
  let t = 1000
  const depasse = creerEcheance(100, () => t)
  assert.equal(depasse(), false)
  t = 1099
  assert.equal(depasse(), false)
  t = 1100
  assert.equal(depasse(), true)
})

test('sans échéance, la recherche épuisée de la grille d\'essai ne trouve rien ; échéance passée, elle est dite épuisée', () => {
  assert.equal(placerMain(RANGEES, MAIN, DIM, fixe), null)
  assert.deepEqual(placerMain(RANGEES, MAIN, DIM, fixe, [], 60_000, () => true), { epuise: true })
})

test('une échéance qui ne passe pas ne change rien à la recherche, et n\'est regardée que toutes les 64 descentes', () => {
  let regards = 0
  const res = placerMain(RANGEES, MAIN, DIM, fixe, [], 60_000, () => { regards++; return false })
  assert.equal(res, null)
  assert.ok(regards >= 40 && regards <= 60, `${regards} regards pour 3 520 descentes`)
  // Une recherche courte ne la regarde jamais.
  let courts = 0
  const vide = Array(10).fill(0)
  const ok = placerMain(vide, ['bloc.0', 'bloc.0', 'bloc.0'], DIM, fixe, [], 60_000, () => { courts++; return true })
  assert.ok(ok && !ok.epuise)
  assert.equal(courts, 0)
})

test('le scénario cherché avec une échéance passée rend null (le tirage d\'avant prend le relais), non « impossible »', () => {
  const contexte = { grille: GRILLE, niveau: 1, fixes: MAIN, aleatoire: fixe }
  assert.deepEqual(planifier(contexte), { impossible: true })
  assert.equal(planifier({ ...contexte, echeance: () => true }), null)
})

test('sur l\'appareil, le scénario des niveaux 1 et 2 a une échéance, celui des niveaux 3 et plus n\'en a pas', () => {
  assert.equal(typeof ECHEANCE_EN_JEU_MS, 'number')
  assert.ok(ECHEANCE_EN_JEU_MS > 0 && ECHEANCE_EN_JEU_MS <= 200)
  const contexte = (niveau) => ({ grille: GRILLE, niveau, fixes: MAIN, aleatoire: fixe })
  for (let niveau = 1; niveau <= NIVEAU_APERCU_JOUABLE; niveau++) {
    assert.equal(avecHorlogePressee(() => REGLAGES_EN_JEU.scenario(contexte(niveau))), null, `niveau ${niveau}`)
    // Sans horloge pressée, la même recherche va à son terme : c'est bien l'échéance qui l'arrête.
    assert.deepEqual(REGLAGES_EN_JEU.scenario(contexte(niveau)), { impossible: true }, `niveau ${niveau}`)
  }
  for (const niveau of [NIVEAU_APERCU_JOUABLE + 1, 5, 10]) {
    assert.deepEqual(avecHorlogePressee(() => REGLAGES_EN_JEU.scenario(contexte(niveau))), { impossible: true }, `niveau ${niveau}`)
  }
})

test('les réglages de la partie sur l\'appareil ne changent que le scénario, les gros coups et les pièces utiles', () => {
  const changes = Object.keys(REGLAGES_EN_JEU).filter((k) => REGLAGES_EN_JEU[k] !== REGLAGES[k])
  assert.deepEqual(changes.sort(), ['grosCoups', 'scenario', 'utiles'])
})

test('une pose dont la recherche dépasse l\'échéance rend quand même une partie jouable, vite', () => {
  // Beaucoup de parties au hasard, l'horloge toujours dépassée : aucune ne se bloque ni ne s'arrête sur une main impossible.
  let graine = 7
  const hasard = () => { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296 }
  for (let partie = 0; partie < 6; partie++) {
    let etat = nouvellePartie({ graine: partie + 1, niveau: 1 + (partie % 2), reglages: REGLAGES_EN_JEU })
    for (let i = 0; i < 80 && !perdue(etat); i++) {
      const jouables = indicesEnJeu(etat).filter((k) => positionsPossibles(etat, k).length > 0)
      if (jouables.length === 0) break
      const k = jouables[Math.floor(hasard() * jouables.length)]
      const places = positionsPossibles(etat, k)
      const p = places[Math.floor(hasard() * places.length)]
      const suivant = avecHorlogePressee(() => poser(etat, k, p.ligne, p.col))
      assert.ok(suivant, `partie ${partie}, coup ${i}`)
      assert.ok(suivant.enCours.some(Boolean), 'une main en cours')
      etat = suivant
    }
    assert.ok(etat.coups > 0, `partie ${partie} jouée`)
  }
})

// Une grille presque pleine où la recherche des suites qui vident le tableau ne trouve rien, après des milliers de pas (330 ms sur un
// ordinateur à froid : la même grille revenue est mémorisée).
const GRILLE_PLEINE = [
  '.XXX.XXXXX',
  'XXXXXXXXX.',
  'XX.XXXXXXX',
  'XXXXXXXX.X',
  'XXXXXX.XXX',
  '....X.....',
  'XXX.XXXXXX',
  'X.XXXXXXXX',
  'XXXXXXXXX.',
  '.XXXXXXXXX',
].map((r) => [...r].map((c) => (c === 'X' ? 'bleu' : null)))

test("la recherche des suites qui finissent le tableau s'arrête à l'échéance, et ce qu'elle coupe n'est pas mémorisé", () => {
  const rangees = versMasques(GRILLE_PLEINE)
  const regards = (rendre) => { const f = () => { f.n++; return rendre }; f.n = 0; return f }
  // Échéance passée : la recherche s'arrête au premier regard.
  const passee = regards(true)
  assert.deepEqual(suitesQuiVident(rangees, DIM, { niveau: 2, echeance: passee }), [])
  assert.ok(passee.n >= 1 && passee.n <= 3, `${passee.n} regards`)
  // La grille revenue sans échéance qui passe : la recherche se refait en entier (la coupée n'a pas été gardée)...
  const complete = regards(false)
  suitesQuiVident(rangees, DIM, { niveau: 2, echeance: complete })
  assert.ok(complete.n > 20, `${complete.n} regards`)
  // ... puis se mémorise : la troisième fois ne cherche plus.
  const memo = regards(false)
  suitesQuiVident(rangees, DIM, { niveau: 2, echeance: memo })
  assert.equal(memo.n, 0)
})
