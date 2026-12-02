// Un oracle de test pour « finir le tableau » (BS81), indépendant du tirage et de la recherche du jeu (emboitement.js : finir) : il
// n'en partage que le catalogue des pièces, qui est la donnée. Grille en tableaux de booléens, pose et effacement réécrits ici ; toutes
// les pièces du catalogue, dans toutes leurs orientations, à toutes leurs places, seules, puis par deux, puis par trois.
//
//   suitesMinimales(dessin, { coups })  les suites de pièces qui vident la grille en le moins de coups (au plus `coups`) :
//                                       { coups, pieces: Set des identifiants qui y figurent, suites: [[{ id, l, k }]] }
//   videAvec(dessin, ids)               les pièces `ids`, dans un ordre libre et à des places libres, peuvent-elles vider la grille
//                                       (toutes, ou une partie d'entre elles) ?
//   meilleursCoups(dessin, ids)         le plus de points qu'un coup rapporte parmi ces pièces (cases posées, plus cases effacées fois
//                                       lignes et colonnes effacées d'un coup), et la pièce qui le fait
//
// La grille d'un dessin : '#' plein, '.' vide, comme dans les autres tests de block-pose.

import { REGLAGES, CATALOGUE } from '../src/pose/index.js'

const H = REGLAGES.lignes
const L = REGLAGES.colonnes

export const booleens = (dessin) => dessin.map((r) => [...r].map((v) => v === '#'))
const vide = (g) => g.every((r) => r.every((v) => !v))

// La grille après la pose de p en (l, k), lignes et colonnes pleines effacées toutes en même temps ; null si la pièce ne tient pas.
function poserSur(g, p, l, k) {
  if (l < 0 || k < 0 || l + p.hauteur > H || k + p.largeur > L) return null
  if (p.cases.some((c) => g[l + c.ligne][k + c.col])) return null
  const n = g.map((r) => [...r])
  for (const c of p.cases) n[l + c.ligne][k + c.col] = true
  const lignes = n.map((r, i) => (r.every(Boolean) ? i : -1)).filter((i) => i >= 0)
  const colonnes = n[0].map((_, j) => (n.every((r) => r[j]) ? j : -1)).filter((j) => j >= 0)
  for (let i = 0; i < H; i++) for (let j = 0; j < L; j++) if (lignes.includes(i) || colonnes.includes(j)) n[i][j] = false
  return n
}

// Les poses de p sur g : [{ l, k, apres }].
function poses(g, p) {
  const liste = []
  for (let l = 0; l + p.hauteur <= H; l++) {
    for (let k = 0; k + p.largeur <= L; k++) {
      const apres = poserSur(g, p, l, k)
      if (apres) liste.push({ l, k, apres })
    }
  }
  return liste
}

// Condition nécessaire, écrite à la main, pour qu'une seule pièce vide la grille : chaque case pleine a sa ligne ou sa colonne à six cases
// libres au plus (la plus longue pièce met six cases sur une rangée).
function unCoupPossible(g) {
  const libresL = g.map((r) => r.filter((v) => !v).length)
  const libresC = g[0].map((_, j) => g.filter((r) => !r[j]).length)
  for (let i = 0; i < H; i++) for (let j = 0; j < L; j++) if (g[i][j] && libresL[i] > 6 && libresC[j] > 6) return false
  return true
}

// Les suites de `n` pièces du catalogue qui vident g, [[{ id, l, k }]]. Depuis le deuxième coup avant la fin, seules les grilles où
// un coup de plus peut suffire sont poursuivies (unCoupPossible).
function suitesDe(g, n, parmi) {
  const trouvees = []
  const rec = (grille, restants, suite) => {
    for (const p of parmi) {
      for (const { l, k, apres } of poses(grille, p)) {
        const faite = suite.concat({ id: p.id, l, k })
        if (vide(apres)) { trouvees.push(faite); continue }
        if (restants > 1 && (restants > 2 || unCoupPossible(apres))) rec(apres, restants - 1, faite)
      }
    }
  }
  rec(g, n, [])
  return trouvees
}

export function suitesMinimales(dessin, { coups = 2, parmi = CATALOGUE } = {}) {
  const g = booleens(dessin)
  if (vide(g)) return { coups: 0, pieces: new Set(), suites: [] }
  for (let n = 1; n <= coups; n++) {
    const suites = suitesDe(g, n, parmi)
    if (suites.length > 0) return { coups: n, pieces: new Set(suites.flat().map((x) => x.id)), suites }
  }
  return { coups: Infinity, pieces: new Set(), suites: [] }
}

// Les pièces `ids`, dans un ordre libre, à des places libres, vident-elles la grille (une partie d'entre elles peut suffire) ?
export function videAvec(dessin, ids) {
  const vues = new Set()
  const rec = (g, restantes) => {
    const cle = `${restantes.join(',')}|${g.map((r) => r.map(Number).join('')).join('/')}`
    if (vues.has(cle)) return false
    vues.add(cle)
    const essayees = new Set()
    for (let i = 0; i < restantes.length; i++) {
      if (essayees.has(restantes[i])) continue
      essayees.add(restantes[i])
      const p = CATALOGUE.find((x) => x.id === restantes[i])
      const reste = restantes.filter((_, j) => j !== i)
      for (const { apres } of poses(g, p)) {
        if (vide(apres)) return true
        if (reste.length > 0 && rec(apres, reste)) return true
      }
    }
    return false
  }
  const g = booleens(dessin)
  return !vide(g) && rec(g, ids)
}

// Les points d'une pose : cases posées, plus cases effacées fois le nombre de lignes et de colonnes effacées d'un coup.
function points(g, p, l, k) {
  const apres = poserSur(g, p, l, k)
  const avant = g.flat().filter(Boolean).length
  const effacees = avant + p.cases.length - apres.flat().filter(Boolean).length
  const n = g.map((r) => [...r])
  for (const c of p.cases) n[l + c.ligne][k + c.col] = true
  const lignes = n.filter((r) => r.every(Boolean)).length
  const colonnes = n[0].filter((_, j) => n.every((r) => r[j])).length
  return p.cases.length + effacees * 10 * (lignes + colonnes)
}

export function meilleursCoups(dessin, ids) {
  const g = booleens(dessin)
  let meilleur = { points: 0, id: null }
  for (const id of ids) {
    const p = CATALOGUE.find((x) => x.id === id)
    for (const { l, k } of poses(g, p)) {
      const v = points(g, p, l, k)
      if (v > meilleur.points) meilleur = { points: v, id }
    }
  }
  return meilleur
}

// Une grille où la seule pièce `id`, posée en (l, k), vide tout : les lignes et les colonnes que la pièce traverse sont pleines, sauf ses
// cases. Un trou évident, dans le sens exact de la pièce.
export function trouPour(id, l, k) {
  const p = CATALOGUE.find((x) => x.id === id)
  const lignes = new Set(p.cases.map((c) => l + c.ligne))
  const colonnes = new Set(p.cases.map((c) => k + c.col))
  const creux = new Set(p.cases.map((c) => `${l + c.ligne},${k + c.col}`))
  return Array.from({ length: H }, (_, i) => Array.from({ length: L }, (_, j) => ((lignes.has(i) || colonnes.has(j)) && !creux.has(`${i},${j}`) ? '#' : '.')).join(''))
}
