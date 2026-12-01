import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CATALOGUE,
  piece,
  POIDS_NIVEAUX,
  POIDS_FORMES_FACILES,
  FORMES,
  NIVEAU_MIN,
  NIVEAU_MAX,
  poidsDesPieces,
  tirerPieces,
} from '../src/pose/index.js'

const niveaux = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)

// La part (sur 1) des pièces tirées dont la difficulté est au moins `d`.
function partAuMoins(niveau, d) {
  const poids = poidsDesPieces(niveau)
  const total = poids.reduce((s, p) => s + p.poids, 0)
  return poids.filter((p) => piece(p.id).difficulte >= d).reduce((s, p) => s + p.poids, 0) / total
}

test('dix niveaux, chacun une part sur 100 par difficulté du catalogue', () => {
  assert.equal(POIDS_NIVEAUX.length, 10)
  const difficultes = Math.max(...CATALOGUE.map((p) => p.difficulte))
  for (const parts of POIDS_NIVEAUX) {
    assert.equal(parts.length, difficultes)
    assert.equal(parts.reduce((s, x) => s + x, 0), 100)
  }
})

// Les niveaux 1 et 2 ont leur propre mélange de formes (BS78, POIDS_FORMES_FACILES) : leurs parts par difficulté ne suivent plus POIDS_NIVEAUX
// (des T, des Z, des petits L de 3 y sont revenus à côté des barres, tous faciles à placer). La croissance de la difficulté du catalogue se
// vérifie donc du niveau 3 au niveau 10, et la difficulté vécue des niveaux 1 et 2 par la mesure (tools/progression-pose.js).
const NIVEAUX_DIFFICILES = niveaux.filter((n) => n >= 3)

test('la difficulté croît sans jamais décroître d\'un niveau au suivant, du niveau 3 au niveau 10', () => {
  for (let d = 2; d <= 4; d++) {
    for (const n of NIVEAUX_DIFFICILES.slice(1)) {
      assert.ok(partAuMoins(n, d) >= partAuMoins(n - 1, d) - 1e-12, `difficulté ${d}+ au niveau ${n}`)
    }
  }
  // Et la difficulté moyenne monte vraiment à chaque niveau.
  const moyenne = (n) => [2, 3, 4].reduce((s, d) => s + partAuMoins(n, d), 1)
  for (const n of NIVEAUX_DIFFICILES.slice(1)) assert.ok(moyenne(n) > moyenne(n - 1), `niveau ${n}`)
})

test('niveau 10 : surtout des petites et des tordues, de tout dans le catalogue ; les grandes pièces simples dominent encore au niveau 3', () => {
  // BS55 : la difficulté 1 est celle des grandes pièces simples (barres de 4, 5 et 6, rectangle, carré de 3).
  const formes = (d) => new Set(CATALOGUE.filter((p) => p.difficulte === d).map((p) => p.forme))
  assert.deepEqual([...formes(1)].sort(), ['barre4', 'barre5', 'barre6', 'carre3', 'rectangle'])
  assert.deepEqual([...formes(4)].sort(), ['coin', 's', 'z'])
  assert.ok(1 - partAuMoins(3, 2) >= 0.4, `niveau 3 : ${1 - partAuMoins(3, 2)} de grandes pièces simples`)
  assert.equal(partAuMoins(3, 4) > 0, true)
  // La barre de 6 ne sort qu'aux niveaux 1 et 2 : à 0 de là, et les autres niveaux gardent leur table d'avant (la part d'une difficulté
  // se partage entre les formes qui sortent).
  for (const n of NIVEAUX_DIFFICILES) {
    for (const id of ['barre6.0', 'barre6.1']) assert.equal(poidsDesPieces(n).find((p) => p.id === id).poids, 0, `${id} au niveau ${n}`)
  }
  assert.equal(poidsDesPieces(3).find((p) => p.id === 'barre5.0').poids, POIDS_NIVEAUX[2][0] / 4 / 2)
  assert.equal(poidsDesPieces(3).find((p) => p.id === 'coin.0').poids, POIDS_NIVEAUX[2][3] / 3 / 4)
  for (const p of poidsDesPieces(10)) if (!p.id.startsWith('barre6')) assert.ok(p.poids > 0, p.id)
  assert.ok(partAuMoins(10, 4) >= 0.5, `niveau 10 : ${partAuMoins(10, 4)} de pièces tordues`)
  assert.ok(1 - partAuMoins(10, 2) <= 0.05, 'presque plus de grandes pièces simples au niveau 10')
})

test('niveaux 1 et 2 (BS78) : moins de barres droites, des T, des Z, des L et des petits L de 3, la barre de 6, toutes les formes', () => {
  const barres = ['barre2', 'barre3', 'barre4', 'barre5', 'barre6']
  assert.equal(POIDS_FORMES_FACILES.length, 2)
  for (const [i, parts] of POIDS_FORMES_FACILES.entries()) {
    const niveau = i + 1
    assert.equal(Object.values(parts).reduce((s, x) => s + x, 0), 100, `niveau ${niveau} : une part sur 100 par forme`)
    for (const f of FORMES) assert.ok(parts[f.forme] > 0, `niveau ${niveau} : ${f.forme} sort`)
    for (const f of Object.keys(parts)) assert.ok(FORMES.some((x) => x.forme === f), `forme inconnue ${f}`)
    // Avant BS78, les barres étaient les trois quarts des pièces posées : la table n'en donne plus que le tiers.
    const part = (formes) => formes.reduce((s, f) => s + parts[f], 0)
    assert.ok(part(barres) <= 35, `niveau ${niveau} : ${part(barres)} % de barres droites`)
    assert.ok(part(['t']) >= 10, `niveau ${niveau} : des T`)
    assert.ok(part(['z', 's']) >= 8, `niveau ${niveau} : des Z`)
    assert.ok(part(['l', 'j']) >= 12, `niveau ${niveau} : des L`)
    assert.ok(part(['coin']) >= 6, `niveau ${niveau} : le petit L de 3 est revenu (difficulté 4 : il était à 0 au niveau 1 et à 2 % au niveau 2)`)
    assert.ok(part(['barre6']) >= 4, `niveau ${niveau} : des barres de 6`)
    // Les poids des pièces suivent les parts des formes, entre leurs orientations.
    const poids = poidsDesPieces(niveau)
    const total = poids.reduce((s, p) => s + p.poids, 0)
    assert.ok(Math.abs(total - 100) < 1e-9, `${total}`)
    for (const f of FORMES) {
      const de = poids.filter((p) => piece(p.id).forme === f.forme)
      assert.ok(Math.abs(de.reduce((s, p) => s + p.poids, 0) - parts[f.forme]) < 1e-9, `${f.forme} au niveau ${niveau}`)
    }
  }
})

test('la taille des pièces suit le niveau : les grandes aux niveaux faciles, de moins en moins du niveau 3 au niveau 10', () => {
  const casesMoyennes = (n) => {
    const poids = poidsDesPieces(n)
    const total = poids.reduce((s, p) => s + p.poids, 0)
    return poids.reduce((s, p) => s + p.poids * piece(p.id).cases.length, 0) / total
  }
  const moyennes = niveaux.map(casesMoyennes)
  // BS78 : les niveaux 1 et 2 ont des formes de 3 et 4 cases (T, Z, L, petit L de 3) à côté des barres, leur taille moyenne passe sous celle du niveau 3.
  for (let i = 3; i < niveaux.length; i++) assert.ok(moyennes[i] < moyennes[i - 1], `niveau ${niveaux[i]} : ${moyennes}`)
  assert.ok(moyennes[0] > moyennes[9] && moyennes[2] - moyennes[9] > 0.6, `${moyennes}`)
  // Les barres de 4 et de 5, le rectangle et le carré de 3 : jamais plus rares qu'au niveau suivant (du niveau 3 au niveau 10, et du 1 au 2).
  const grandesSimples = (n) => poidsDesPieces(n).filter((p) => piece(p.id).difficulte === 1).reduce((s, p) => s + p.poids, 0)
  for (const n of [2, ...NIVEAUX_DIFFICILES.slice(1)]) assert.ok(grandesSimples(n) < grandesSimples(n - 1), `niveau ${n}`)
})

test('le tirage simple ne sort que des pièces de poids non nul, à peu près dans leurs parts', () => {
  let s = 7
  const aleatoire = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  for (const niveau of [1, 10]) {
    const ids = tirerPieces({ aleatoire, niveau, nombre: 6000 })
    const permis = new Set(poidsDesPieces(niveau).filter((p) => p.poids > 0).map((p) => p.id))
    assert.ok(ids.every((id) => permis.has(id)), `niveau ${niveau}`)
    const faciles = ids.filter((id) => piece(id).difficulte === 1).length / ids.length
    assert.ok(Math.abs(faciles - (1 - partAuMoins(niveau, 2))) < 0.03, `niveau ${niveau} : ${faciles}`)
  }
})

test('un niveau hors de 1 à 10 est refusé par la table', () => {
  assert.throws(() => poidsDesPieces(0), RangeError)
  assert.throws(() => poidsDesPieces(11), RangeError)
  assert.throws(() => poidsDesPieces(2.5), RangeError)
})
