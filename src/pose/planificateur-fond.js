// Le scénario en sous-marin (BS63) : le fil de travail qui cherche le scénario de block-pose pendant que le joueur
// joue, loin de l'écran (le calcul ne doit jamais tomber sur un glisser ni sur une pose, BS59 et BS61). Il reçoit
// { id, requete } (la demande que requeteScenario, moteur.js, prépare) et répond { id, plan } (planifier,
// scenario.js, à pleine recherche). Aucun état : la même demande donne le même scénario, son hasard vient de la graine
// qu'elle porte.

import { planifier } from './scenario.js'

// Générateur reproductible (mulberry32), comme celui du moteur.
function hasard(graine) {
  let etat = graine >>> 0
  return () => {
    let t = (etat = (etat + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

self.onmessage = ({ data: { id, requete } }) => {
  let plan = null
  try {
    plan = planifier({ ...requete, aleatoire: hasard(requete.graine), effort: 1 })
  } catch {
    plan = null
  }
  self.postMessage({ id, plan })
}
