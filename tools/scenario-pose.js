// Mesure du scénario de block-pose (BS63), niveau par niveau :
//   - un joueur qui SUIT le scénario (il pose chaque pièce à la place du témoin, dans l'ordre du témoin) : combien de poses
//     avant la première grille vidée, combien de grilles vidées pour cent poses, s'il se bloque jamais, et la part des fins de
//     tour où le scénario tenait encore (donc n'a pas été refait) : toujours, s'il le suit bien ;
//   - le robot glouton qui ne le connaît pas (tools/simulateur-pose.js) : le coût du tirage de fin de tour avec la recherche
//     entière (les essais, les tests) puis avec celle de l'appareil (REGLAGES_EN_JEU), et la part des fins de tour où le scénario
//     a dû être refait ;
//   - la longueur du scénario d'une grille vide : pièces et cases.
// Les pertes du robot par niveau (la difficulté) se lisent avec tools/progression-pose.js.
//
//   node tools/scenario-pose.js [parties=12] [poses=240] [niveaux=1,2,...,10]

import { performance } from 'node:perf_hooks'
import {
  REGLAGES, REGLAGES_EN_JEU, NIVEAU_MIN, NIVEAU_MAX, nouvellePartie, poser, bloquee, pieceA, indicesEnJeu, scenarioDepuis, piece,
} from '../src/pose/index.js'
import { meilleurCoup } from './simulateur-pose.js'

const DIM = { hauteur: REGLAGES.lignes, largeur: REGLAGES.colonnes, plein: (1 << REGLAGES.colonnes) - 1 }

// La pose du témoin que le joueur qui suit le scénario fait : la première, dans l'ordre du témoin, dont la pièce est à poser.
function posesDuTemoin(etat) {
  const sc = etat.scenario
  if (!sc) return null
  for (const pose of sc.suite.slice(0, sc.visibles)) {
    const index = indicesEnJeu(etat).find((i) => pieceA(etat, i).id === pose.id)
    if (index !== undefined) return { index, pose }
  }
  return null
}

// Le scénario a tenu à la fin d'un tour s'il est le même : sa dernière pose est la même (le même objet), la partie n'en a pas
// refait un autre.
const tenu = (avant, apres) => Boolean(avant && apres && apres.suite[apres.suite.length - 1] === avant.suite[avant.suite.length - 1])

export function suivre({ niveau, parties, poses }) {
  const m = { niveau, parties, poses: 0, vides: 0, premiere: [], bloquees: 0, sansScenario: 0, toursTenus: 0, tours: 0 }
  for (let i = 0; i < parties; i++) {
    let e = nouvellePartie({ niveau, graine: 5000 * niveau + i + 1 })
    let premiere = null
    for (let n = 0; n < poses; n++) {
      if (bloquee(e)) { m.bloquees++; break }
      const coup = posesDuTemoin(e)
      if (!coup) { m.sansScenario++; break }
      const avant = e.scenario
      const apres = poser(e, coup.index, coup.pose.l, coup.pose.k)
      if (!apres) { m.sansScenario++; break }
      m.poses++
      if (apres.dernierCoup.grilleVidee) { m.vides++; if (premiere === null) premiere = n + 1 }
      if (apres.dernierCoup.nouveauTour) {
        m.tours++
        if (tenu(avant, apres.scenario)) m.toursTenus++
      }
      e = apres
    }
    if (premiere !== null) m.premiere.push(premiere)
  }
  return m
}

// Le coût du tirage de fin de tour et la part des scénarios refaits, pour le robot glouton.
export function cout({ niveau, parties, poses, reglages }) {
  const temps = []
  let refaits = 0
  let tours = 0
  for (let i = 0; i < parties; i++) {
    let e = nouvellePartie({ niveau, graine: 7000 * niveau + i + 1, reglages })
    for (let n = 0; n < poses; n++) {
      if (bloquee(e)) break
      const coup = meilleurCoup(e)
      const avant = e.scenario
      const t0 = performance.now()
      const apres = poser(e, coup.index, coup.ligne, coup.col)
      const duree = performance.now() - t0
      if (apres.dernierCoup.nouveauTour) {
        temps.push(duree)
        tours++
        if (!tenu(avant, apres.scenario)) refaits++
      }
      e = apres
    }
  }
  temps.sort((a, b) => a - b)
  const q = (p) => (temps.length ? temps[Math.min(temps.length - 1, Math.floor(p * temps.length))] : 0)
  return { tours, moyenne: temps.reduce((s, t) => s + t, 0) / (temps.length || 1), p95: q(0.95), pire: temps[temps.length - 1] ?? 0, refaits }
}

// La longueur d'un scénario d'une grille vide : pièces et cases, en moyenne.
export function longueur({ niveau, essais = 30 }) {
  let pieces = 0
  let cases = 0
  let x = 12345 + niveau
  const alea = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296 }
  for (let i = 0; i < essais; i++) {
    const suite = scenarioDepuis({ rangees: Array(DIM.hauteur).fill(0), dim: DIM, niveau, aleatoire: alea })
    pieces += suite.length
    cases += suite.reduce((n, { id }) => n + piece(id).cases.length, 0)
  }
  return { pieces: pieces / essais, cases: cases / essais }
}

// La longueur du scénario (en pièces, puis en mains de trois) selon le nombre de cases déjà posées sur la grille : des grilles éparses
// au hasard, sans ligne ni colonne pleine.
export function longueurSelonCases({ niveau, cases, essais = 30 }) {
  let x = 777 + niveau * 31 + cases
  const alea = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296 }
  let pieces = 0
  for (let i = 0; i < essais; i++) {
    const rangees = Array(DIM.hauteur).fill(0)
    let posees = 0
    while (posees < cases) {
      const l = Math.floor(alea() * DIM.hauteur)
      const k = Math.floor(alea() * DIM.largeur)
      if (rangees[l] & (1 << k) || (rangees[l] | (1 << k)) === DIM.plein) continue
      rangees[l] |= 1 << k
      posees++
    }
    pieces += scenarioDepuis({ rangees, dim: DIM, niveau, aleatoire: alea }).length
  }
  return pieces / essais
}

import { fileURLToPath } from 'node:url'
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parties = Number(process.argv[2] ?? 12)
  const poses = Number(process.argv[3] ?? 240)
  const niveaux = process.argv[4] ? process.argv[4].split(',').map(Number) : Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
  console.log('niveau | grille vide : pièces / cases | suiveur : 1re grille vidée (poses) | vidées / 100 poses | bloqué | scénario tenu | robot : fin de tour ms plein (95e) | en jeu (95e) | scénarios refaits plein / en jeu')
  for (const niveau of niveaux) {
    const l = longueur({ niveau })
    const s = suivre({ niveau, parties, poses })
    const premiere = s.premiere.length ? s.premiere.reduce((a, b) => a + b, 0) / s.premiere.length : NaN
    const plein = cout({ niveau, parties, poses, reglages: REGLAGES })
    const enJeu = cout({ niveau, parties, poses, reglages: REGLAGES_EN_JEU })
    console.log([
      String(niveau).padStart(6), `${l.pieces.toFixed(1)} / ${l.cases.toFixed(0)}`, premiere.toFixed(1), (100 * s.vides / s.poses).toFixed(1),
      `${s.bloquees}/${s.parties}`, `${s.toursTenus}/${s.tours}`,
      `${plein.moyenne.toFixed(1)} (${plein.p95.toFixed(1)})`, `${enJeu.moyenne.toFixed(1)} (${enJeu.p95.toFixed(1)})`, `${plein.refaits}/${plein.tours} · ${enJeu.refaits}/${enJeu.tours}`,
    ].join(' | '))
  }
  console.log('\nlongueur du scénario selon le nombre de cases déjà posées, en pièces (en mains de trois) :')
  const posees = [0, 7, 15, 30, 50]
  console.log(`niveau | ${posees.map((n) => `${n} cases`).join(' | ')}`)
  for (const niveau of niveaux) {
    console.log([String(niveau).padStart(6), ...posees.map((n) => { const p = longueurSelonCases({ niveau, cases: n }); return `${p.toFixed(1)} (${(p / 3).toFixed(1)})` })].join(' | '))
  }
}
