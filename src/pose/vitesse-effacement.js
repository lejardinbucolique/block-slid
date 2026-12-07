// La durée des effacements de block-pose (BS98) : de quoi voir chaque destruction (la fissure, puis la chute, l'éclatement, l'envol...)
// au lieu d'un éclair. Chaque style a deux étapes, l'allumage (ce qui casse d'abord) puis l'effacement (ce qui tombe ou part), et sa
// durée à la vitesse « Normal » : environ 1,5 s, jusqu'à 2 s pour ceux qui s'y prêtent (la Laine qui se défait). Le curseur « Vitesse
// des effacements » des réglages les multiplie : « Rapide » rend à peu près ce qu'étaient les effacements avant BS98 (0,6 s).

export const VITESSES = Object.freeze([
  { nom: 'Rapide', facteur: 0.4 },
  { nom: 'Vif', facteur: 0.7 },
  { nom: 'Normal', facteur: 1 },
  { nom: 'Lent', facteur: 1.25 },
  { nom: 'Très lent', facteur: 1.5 },
])
export const VITESSE_DEFAUT = 2

// Les durées à « Normal », en ms : [allumage, effacement]. Le total, au Marbre et au Papier 1,8 s, à la Laine 2 s, ailleurs 1,5 s ;
// l'Uni, sans allumage, s'efface seul en 1,2 s.
const DUREES_MS = Object.freeze({
  defaut: [500, 1000],
  laine: [700, 1300],
  marbre: [600, 1200],
  papier: [600, 1200],
  beton: [500, 1100],
  uni: [0, 1200],
})

// Les deux durées d'un coup, pour le style et la vitesse (l'indice dans VITESSES) : { allume, efface } en ms.
export function dureesEffacement(style, vitesse = VITESSE_DEFAUT) {
  const [allume, efface] = DUREES_MS[style] ?? DUREES_MS.defaut
  const facteur = (VITESSES[vitesse] ?? VITESSES[VITESSE_DEFAUT]).facteur
  return { allume: Math.round(allume * facteur), efface: Math.round(efface * facteur) }
}
