// Le scénario en sous-marin (BS63), côté écran : un fil de travail (planificateur-fond.js) cherche le scénario à pleine
// recherche pendant que le joueur joue, et le rend quand il l'a. `demander(requete)` rend une promesse du plan, ou de null
// quand il n'y en a pas : pas de fil de travail sur cet appareil, fil tombé, scénario introuvable. L'écran ne l'attend
// jamais : sans lui, le tirage de fin de tour cherche à effort réduit (reglages.js : REGLAGES_EN_JEU).

export function creerFond({ surErreur = () => {} } = {}) {
  let fil = null
  let tombe = typeof Worker === 'undefined'
  let numero = 0
  const attente = new Map()

  function ouvrir() {
    if (fil || tombe) return fil
    try {
      fil = new Worker(new URL('./planificateur-fond.js', import.meta.url), { type: 'module' })
      fil.onmessage = ({ data }) => {
        const resoudre = attente.get(data.id)
        if (resoudre) {
          attente.delete(data.id)
          resoudre(data.plan ?? null)
        }
      }
      fil.onerror = (e) => {
        surErreur(`${e?.message ?? 'erreur du fil de travail'}${e?.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno ?? 0})` : ''}`)
        tombe = true
        fil = null
        for (const resoudre of attente.values()) resoudre(null)
        attente.clear()
      }
    } catch (e) {
      surErreur(`le fil de travail ne s'ouvre pas : ${e?.message ?? e}`)
      tombe = true
      fil = null
    }
    return fil
  }

  return {
    disponible: () => !tombe,
    demander(requete) {
      const f = ouvrir()
      if (!f) return Promise.resolve(null)
      return new Promise((resolve) => {
        const id = ++numero
        attente.set(id, resolve)
        try {
          f.postMessage({ id, requete })
        } catch {
          attente.delete(id)
          resolve(null)
        }
      })
    },
  }
}
