// Le coût du scénario en sous-marin (BS90) : combien de temps le fil de travail (planificateur-fond.js) met à répondre à une
// demande de scénario (planifier, effort 1), sur le PC, au fil d'une partie jouée par le robot glouton ; et combien de demandes
// DIFFÉRENTES partent quand le joueur range une pièce de la main dans la future main puis la reprend (niveaux 1 et 2).
// Usage : node tools/perf/fond-cout-pose.mjs [niveau=1] [parties=6] [poses=60]
import { performance } from 'node:perf_hooks'
import { REGLAGES_EN_JEU, nouvellePartie, poser, perdue, requeteScenario, deplacerPiece, indicesEnJeu, peutDeplacer } from '../../src/pose/index.js'
import { planifier } from '../../src/pose/scenario.js'
import { meilleurCoup } from '../simulateur-pose.js'

const niveau = Number(process.argv[2] ?? 1), parties = Number(process.argv[3] ?? 6), poses = Number(process.argv[4] ?? 60)
function hasard(graine) { let s = graine >>> 0; return () => { let t = (s = (s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const duree = []
let demandes = 0, rangements = 0, nouvelles = 0
for (let p = 0; p < parties; p++) {
  let etat = nouvellePartie({ niveau, reserve: { supprimer: 3, tourner: 3, changer: 3, annuler: 3 }, reglages: REGLAGES_EN_JEU, graine: 100 + p })
  for (let k = 0; k < poses && !perdue(etat); k++) {
    const coup = meilleurCoup(etat)
    if (!coup) break
    etat = poser(etat, coup.index, coup.ligne, coup.col)
    if (!etat) break
    const r = requeteScenario(etat)
    if (r) { const t = performance.now(); planifier({ ...r, aleatoire: hasard(r.graine), effort: 1 }); duree.push(performance.now() - t); demandes++ }
    // Le joueur range une pièce de la main dans la future main : la demande change-t-elle ?
    if (r) {
      const avant = JSON.stringify(r)
      for (const de of indicesEnJeu(etat).filter((i) => i < 3)) {
        for (const vers of [3, 4, 5]) {
          if (!peutDeplacer(etat, de, vers)) continue
          const e2 = deplacerPiece(etat, de, vers)
          const r2 = requeteScenario(e2)
          rangements++
          if (r2 && JSON.stringify(r2) !== avant) nouvelles++
          break
        }
        break
      }
    }
  }
}
duree.sort((a, b) => a - b)
const q = (x) => duree[Math.min(duree.length - 1, Math.floor(x * duree.length))]
console.log(`niveau ${niveau} : ${demandes} demandes de scénario, durée du plan sur le PC : médiane ${q(.5).toFixed(1)} ms, 95e ${q(.95).toFixed(1)} ms, max ${duree[duree.length - 1].toFixed(1)} ms`)
console.log(`rangements essayés ${rangements}, dont ${nouvelles} changent la demande au fil de travail (${Math.round((100 * nouvelles) / Math.max(1, rangements))} %)`)
