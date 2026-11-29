// Calage des défis de block-pose, niveau par niveau (BS57, puis BS70 pour toutes leurs sortes).
//
// Le robot glouton (simulateur-pose.js) joue des parties à chaque niveau ; on garde, pose après pose, ce qu'elle a
// effacé (lignes, colonnes, cases) et le score. Sur ces suites, on rejoue la mécanique du défi (avancerDefi et
// issueDuDefi de gains.js : un défi fini, réussi ou raté, est aussitôt remplacé par un autre de la même sorte) et on
// mesure la part de défis réussis. Elle doit baisser d'un niveau au suivant, du niveau 1 au niveau 10 : la cible est
// celle du défi « points » de GAINS.defis, mesurée de la même façon. Pour chaque sorte et chacune des trois tranches
// de nombres de coups (TRANCHES_COUPS), on cherche la variante [cible, coups] dont la part de réussite s'en approche le plus.
//
//   node tools/calage-defis-pose.js [parties=60] [poses=300] [niveaux=1,...,10]
//
// Sort le tableau, puis la table `defisVaries` à coller dans src/pose/gains.js.

import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { NIVEAU_MIN, NIVEAU_MAX, GAINS, GENRES_DEFI, LIGNES_MAX_PAR_COUP, COLONNES_MAX_PAR_COUP, nouveauDefi, avancerDefi, issueDuDefi } from '../src/pose/index.js'
import { jouer } from './simulateur-pose.js'

// Les poses de `parties` parties du robot à ce niveau : une suite par partie de { lignes, colonnes, cases, score }.
export function suites({ niveau, parties, poses }) {
  const rendues = []
  for (let i = 0; i < parties; i++) {
    const suite = []
    jouer({
      niveau, graine: 7000 * niveau + i + 1, poses,
      suivre: (etat) => {
        const c = etat.dernierCoup
        suite.push({ lignes: c.lignes.length, colonnes: c.colonnes.length, cases: c.casesDisparues.length, score: etat.score })
      },
    })
    rendues.push(suite)
  }
  return rendues
}

// Défis réussis et ratés, sur ces suites, d'une sorte de défi (cible, coups) rejouée sans arrêt.
export function reussites(suitesDeParties, genre, cible, coups, niveau = 1, gains = GAINS) {
  let reussis = 0
  let rates = 0
  for (const suite of suitesDeParties) {
    let defi = { ...nouveauDefi(niveau, 0, gains, { genre }), cible, coups }
    for (const pose of suite) {
      defi = avancerDefi(defi, pose, pose.score)
      const fin = issueDuDefi(defi)
      if (!fin) continue
      if (fin === 'reussi') reussis++
      else rates++
      defi = { ...defi, scoreDebut: pose.score, coupsFaits: 0, progres: 0 }
    }
  }
  const total = reussis + rates
  return { reussis, rates, part: total ? reussis / total : 0 }
}

// Les nombres de coups essayés, en trois tranches : une variante par tranche (courte, moyenne, longue).
export const TRANCHES_COUPS = Object.freeze([[4, 5, 6], [7, 8, 9], [10, 11, 12, 13, 14]])

// Les cibles essayées d'une sorte : entières, sauf les cases, qui vont de cinq en cinq (une ligne en efface dix).
const cibles = (genre, coups) => {
  if (genre === 'gros') return Array.from({ length: Math.min(LIGNES_MAX_PAR_COUP, COLONNES_MAX_PAR_COUP) }, (_, i) => i + 1)
  if (genre === 'serie' || genre === 'croisement') return Array.from({ length: coups }, (_, i) => i + 1)
  if (genre === 'points') return Array.from({ length: 400 }, (_, i) => 10 * (i + 1))
  if (genre === 'cases') return Array.from({ length: 40 }, (_, i) => 5 * (i + 1))
  return Array.from({ length: 80 }, (_, i) => i + 1)
}

// La variante [cible, coups] dont la part de réussite est la plus proche (en rapport) de la part visée, pour chaque
// tranche de coups : { cible, coups, part }.
export function variantesPour(suitesDeParties, genre, visee, niveau = 1, gains = GAINS) {
  return TRANCHES_COUPS.map((tranche) => {
    let meilleur = null
    for (const coups of tranche) {
      for (const cible of cibles(genre, coups)) {
        const { part } = reussites(suitesDeParties, genre, cible, coups, niveau, gains)
        const ecart = Math.abs(Math.log((part || 1e-4) / visee))
        if (!meilleur || ecart < meilleur.ecart) meilleur = { cible, coups, part, ecart }
        // La part ne remonte pas quand la cible monte : inutile d'aller plus loin une fois sous la moitié de la visée.
        if (part < visee / 2) break
      }
    }
    return meilleur
  })
}

if (!isMainThread) {
  parentPort.postMessage(suites(workerData))
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parties = Number(process.argv[2] ?? 60)
  const poses = Number(process.argv[3] ?? 300)
  const niveaux = process.argv[4] ? process.argv[4].split(',').map(Number) : Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
  const resultats = await Promise.all(niveaux.map((niveau) => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { niveau, parties, poses } })
    w.on('message', resolve)
    w.on('error', reject)
  })))
  const table = Object.fromEntries(GENRES_DEFI.map((g) => [g, []]))
  console.log('niveau | part visée (le défi points de GAINS.defis) | par sorte : cible/coups (part obtenue)')
  niveaux.forEach((niveau, i) => {
    const t = resultats[i]
    const [pts, coupsPts] = GAINS.defis[niveau - 1]
    const visee = reussites(t, 'points', pts, coupsPts, niveau).part
    const lignes = []
    for (const genre of GENRES_DEFI) {
      const variantes = variantesPour(t, genre, visee, niveau)
      lignes.push(`${genre} ${variantes.map((v) => `${v.cible}/${v.coups} (${(100 * v.part).toFixed(1)} %)`).join(', ')}`)
      table[genre].push(variantes.map((v) => [v.cible, v.coups]))
    }
    console.log(`${String(niveau).padStart(6)} | ${(100 * visee).toFixed(1)} % | ${lignes.join(' ; ')}`)
  })
  console.log('\nconst DEFIS_VARIES = {')
  for (const [genre, parNiveau] of Object.entries(table)) {
    console.log(`  ${genre}: [`)
    for (const v of parNiveau) console.log(`    ${JSON.stringify(v)},`)
    console.log('  ],')
  }
  console.log('}')
}
