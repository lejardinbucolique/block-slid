// Petite fenêtre de confirmation, dans le style des jeux (BS82).
// Rend une promesse : vrai pour « Recommencer », faux pour « Continuer la partie »,
// qui est le choix par défaut (Échap, toucher hors de la fenêtre).

export const TEXTE_REJOUER = 'Abandonner la partie en cours et en recommencer une ?'

export function confirmerRejouer(parent) {
  return new Promise((resoudre) => {
    const voile = document.createElement('div')
    voile.className = 'voile confirmer'
    voile.innerHTML = `
      <div class="fenetre" role="alertdialog" aria-modal="true" aria-labelledby="confirmer-texte">
        <p id="confirmer-texte"></p>
        <button class="gros confirmer-continuer" type="button">Continuer la partie</button>
        <button class="confirmer-recommencer" type="button">Recommencer</button>
      </div>`
    voile.querySelector('#confirmer-texte').textContent = TEXTE_REJOUER
    const continuer = voile.querySelector('.confirmer-continuer')

    function clore(recommencer) {
      document.removeEventListener('keydown', touche, true)
      voile.remove()
      resoudre(recommencer)
    }
    function touche(e) {
      if (e.key !== 'Escape') return
      // Échap ferme cette fenêtre seule, pas les réglages en dessous.
      e.stopImmediatePropagation()
      clore(false)
    }

    continuer.addEventListener('click', () => clore(false))
    voile.querySelector('.confirmer-recommencer').addEventListener('click', () => clore(true))
    voile.addEventListener('click', (e) => { if (e.target === voile) clore(false) })
    document.addEventListener('keydown', touche, true)
    parent.append(voile)
    continuer.focus()
  })
}
