// Mesure de « finir le tableau » (BS81) aux niveaux 1 et 2 de block-pose : un robot glouton (il pose chaque pièce pour le plus de points, à
// égalité pour le plus de contact, sans bonus) joue des parties et rapporte, par niveau :
//   - les grilles vidées pour 100 poses, les points par pose et le score moyen, les pertes pour mille poses ;
//   - le tableau « finissable » : à chaque début de tour, la grille se vide-t-elle en trois coups au plus avec des pièces du catalogue
//     (emboitement.js : finir, le même juge pour toutes les mesures) ? Et la main avec la future main (les six pièces visibles) contiennent-elles
//     de quoi le finir ? C'est la part des tableaux finissables que le jeu offre à finir.
//
//   node tools/mesure-finir-pose.js [parties=40] [poses=400] [niveaux=1,2] [racine=.]
//
// `racine` : le dossier d'une autre copie du jeu (par exemple celle d'avant BS81, git archive d'un ancien commit) : le jeu qui joue est le
// sien ; le juge est toujours celui de ce dossier-ci, donc le même avant et après.

import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { finir } from '../src/pose/emboitement.js'
import { versMasques } from '../src/pose/masques.js'

const ICI = path.dirname(fileURLToPath(import.meta.url))

// Les points d'une pose, d'après la formule de reglages.js, sans la jouer (la jouer tire de nouvelles pièces quand le tour finit).
function evaluer(etat, p, ligne, col) {
  const { lignes: H, colonnes: L, pointsParCase, pointsParCaseEffacee, plafondSerie } = etat.reglages
  const g = etat.grille.map((r) => r.map((v) => v !== null))
  for (const c of p.cases) g[ligne + c.ligne][col + c.col] = true
  const pleinesL = g.flatMap((r, i) => (r.every(Boolean) ? [i] : []))
  const pleinesC = g[0].flatMap((_, j) => (g.every((r) => r[j]) ? [j] : []))
  let disparues = 0
  for (let i = 0; i < H; i++) for (let j = 0; j < L; j++) if (pleinesL.includes(i) || pleinesC.includes(j)) disparues++
  const effaces = pleinesL.length + pleinesC.length
  const mult = effaces > 0 ? Math.min(etat.serie + 1, plafondSerie) : 1
  let contact = 0
  for (const c of p.cases) {
    for (const [dl, dk] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const i = ligne + c.ligne + dl
      const j = col + c.col + dk
      const dedans = p.cases.some((q) => ligne + q.ligne === i && col + q.col === j)
      if (!dedans && (i < 0 || j < 0 || i >= H || j >= L || etat.grille[i][j] !== null)) contact++
    }
  }
  return { points: mult * (p.cases.length * pointsParCase + disparues * pointsParCaseEffacee * effaces), contact }
}

export async function mesurer({ niveau, parties, poses, racine = path.join(ICI, '..') }) {
  const jeu = await import(pathToFileURL(path.join(racine, 'src/pose/index.js')).href)
  const { nouvellePartie, poser, bloquee, piece, piecesJouables, positionsPossibles, pieceA } = jeu
  const t = { poses: 0, videes: 0, points: 0, bloquees: 0, tours: 0, finissables: 0, offerts: 0, scores: [], ms: 0, pire: 0 }
  for (let i = 0; i < parties; i++) {
    let etat = nouvellePartie({ niveau, graine: 1000 * niveau + i + 1 })
    let n = 0
    while (n < poses) {
      if (bloquee(etat)) { t.bloquees++; break }
      if (n === 0 || etat.dernierCoup.nouveauTour) {
        const rangees = versMasques(etat.grille)
        const dim = { hauteur: etat.reglages.lignes, largeur: etat.reglages.colonnes, plein: (1 << etat.reglages.colonnes) - 1 }
        if (rangees.some((r) => r !== 0)) {
          t.tours++
          if (finir(rangees, dim, { niveau, main: [] }).length > 0) {
            t.finissables++
            const visibles = [...etat.enCours, ...etat.suivantes].filter(Boolean).map((x) => x.id)
            if (finir(rangees, dim, { niveau, main: visibles }).some((s) => s.neuves.length === 0)) t.offerts++
          }
        }
      }
      let meilleur = null
      for (const index of piecesJouables(etat)) {
        for (const { ligne, col } of positionsPossibles(etat, index)) {
          const { points, contact } = evaluer(etat, piece(pieceA(etat, index).id), ligne, col)
          if (!meilleur || points > meilleur.points || (points === meilleur.points && contact > meilleur.contact)) meilleur = { index, ligne, col, points, contact }
        }
      }
      const t0 = performance.now()
      etat = poser(etat, meilleur.index, meilleur.ligne, meilleur.col)
      const duree = performance.now() - t0
      t.ms += duree
      t.pire = Math.max(t.pire, duree)
      n++
      if (etat.dernierCoup.grilleVidee) t.videes++
    }
    t.poses += n
    t.points += etat.score
    t.scores.push(etat.score)
  }
  return {
    niveau, parties, poses: t.poses,
    videesPour100: (100 * t.videes) / t.poses,
    pointsParPose: t.points / t.poses,
    scoreMoyen: t.points / parties,
    pertesPourMille: (1000 * t.bloquees) / t.poses,
    finissables: t.tours > 0 ? t.finissables / t.tours : 0,
    offertsParmiFinissables: t.finissables > 0 ? t.offerts / t.finissables : 0,
    tours: t.tours,
    msParPose: t.ms / t.poses,
    pirePose: t.pire,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parties = Number(process.argv[2] ?? 40)
  const poses = Number(process.argv[3] ?? 400)
  const niveaux = process.argv[4] ? process.argv[4].split(',').map(Number) : [1, 2]
  const racine = process.argv[5] ? path.resolve(process.argv[5]) : path.join(ICI, '..')
  console.log(`racine ${racine}`)
  console.log('niveau | poses | grilles vidées / 100 poses | points / pose | score moyen | pertes / 1000 poses | tableaux finissables (tours) | offerts parmi eux | ms / pose | pire pose ms')
  for (const niveau of niveaux) {
    const m = await mesurer({ niveau, parties, poses, racine })
    console.log([
      String(m.niveau).padStart(6), m.poses, m.videesPour100.toFixed(2), m.pointsParPose.toFixed(1), m.scoreMoyen.toFixed(0), m.pertesPourMille.toFixed(2),
      `${(100 * m.finissables).toFixed(1)} % (${m.tours})`, `${(100 * m.offertsParmiFinissables).toFixed(0)} %`, m.msParPose.toFixed(2), m.pirePose.toFixed(1),
    ].join(' | '))
  }
}
