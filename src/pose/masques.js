// Pièces et grille en masques de bits, communs au tirage garanti (BS41) et au scénario (BS63).
// Une rangée de la grille est un entier dont le bit c vaut 1 si la colonne c est occupée ; une
// pièce est, par rangée, le masque de ses cases (bit c : colonne c). Rien ici ne touche au hasard.

import { piece } from './pieces.js'

const INFOS = new Map()

// La pièce en masques : { id, lignes, colonnes, hauteur, largeur, bords } (les `bords` sont les cases
// voisines de la pièce, hors d'elle, pour mesurer le contact).
export function infos(id) {
  let i = INFOS.get(id)
  if (!i) {
    const p = piece(id)
    const lignes = Array(p.hauteur).fill(0)
    for (const c of p.cases) lignes[c.ligne] |= 1 << c.col
    const dans = new Set(p.cases.map((c) => `${c.ligne},${c.col}`))
    const bords = []
    for (const c of p.cases) {
      for (const [dl, dk] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (!dans.has(`${c.ligne + dl},${c.col + dk}`)) bords.push({ ligne: c.ligne + dl, col: c.col + dk })
      }
    }
    const colonnes = Array(p.largeur).fill(0)
    for (const c of p.cases) colonnes[c.col] |= 1 << c.ligne
    i = { id, lignes, colonnes, hauteur: p.hauteur, largeur: p.largeur, bords }
    INFOS.set(id, i)
  }
  return i
}

// Une grille de cases (null : vide) en rangées de masques.
export const versMasques = (grille) => grille.map((r) => r.reduce((m, v, c) => (v !== null ? m | (1 << c) : m), 0))

// La pièce tient-elle en (l, k), son coin haut gauche, sur ces rangées ? (La grille est supposée assez grande.)
export const tientEn = (rangees, p, l, k) => {
  for (let r = 0; r < p.hauteur; r++) if (rangees[l + r] & (p.lignes[r] << k)) return false
  return true
}

export const rang = (bit) => 31 - Math.clz32(bit)

export const nombreDeBits = (x) => {
  let n = 0
  for (; x !== 0; x &= x - 1) n++
  return n
}

// La grille après la pose de p en (l, k) et l'effacement des lignes et colonnes
// pleines, toutes en même temps. `plein` : le masque d'une rangée pleine.
export function poserEn(rangees, p, l, k, plein) {
  const n = rangees.slice()
  for (let r = 0; r < p.hauteur; r++) n[l + r] |= p.lignes[r] << k
  let colonnes = plein
  let lignePleine = false
  for (const r of n) {
    colonnes &= r
    if (r === plein) lignePleine = true
  }
  if (colonnes !== 0 || lignePleine) {
    for (let i = 0; i < n.length; i++) n[i] = n[i] === plein ? 0 : n[i] & ~colonnes
  }
  return n
}
