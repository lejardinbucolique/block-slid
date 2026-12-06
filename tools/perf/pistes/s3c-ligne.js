// BS92, piste 3c : un calque par ligne (ou colonne) qui s'efface, au lieu d'une animation par case. Quand les blocs prennent la classe
// `efface`, ce script les cache, pose à leur place un seul élément dont le fond est la suite de leurs sprites (sprites-capture.mjs),
// et l'anime en transform et opacity : il tombe d'un bloc et s'estompe. Le prix : plus de décalage de case en case ni d'effets propres
// au style pendant la chute.
const S = window.__sprites
const grille = document.getElementById('pose-grille')
const cases = [...grille.querySelectorAll('.pose-case')]
const pad = S.pad
const couleurDe = (bloc) => bloc.style.getPropertyValue('--couleur').trim()
const deja = new WeakSet()
function lancer() {
  const nouveaux = [...grille.querySelectorAll('.pose-bloc.efface')].filter((b) => !deja.has(b))
  if (!nouveaux.length) return
  const groupes = new Map()
  for (const b of nouveaux) {
    deja.add(b)
    const i = cases.indexOf(b.parentElement), l = Math.floor(i / 10), c = i % 10, v = b.classList.contains('v')
    const cle = v ? `c${c}` : `l${l}`
    if (!groupes.has(cle)) groupes.set(cle, { v, blocs: [] })
    groupes.get(cle).blocs.push({ b, i })
  }
  for (const { v, blocs } of groupes.values()) {
    const g = blocs.map(({ i }) => ({ i, e: cases[i] }))
    const x0 = Math.min(...g.map(({ e }) => e.offsetLeft)), y0 = Math.min(...g.map(({ e }) => e.offsetTop))
    const x1 = Math.max(...g.map(({ e }) => e.offsetLeft + e.offsetWidth)), y1 = Math.max(...g.map(({ e }) => e.offsetTop + e.offsetHeight))
    const ov = document.createElement('div'); ov.className = 'ov-ligne'
    ov.style.left = `${x0 - pad}px`; ov.style.top = `${y0 - pad}px`; ov.style.width = `${x1 - x0 + 2 * pad}px`; ov.style.height = `${y1 - y0 + 2 * pad}px`
    const images = [], positions = [], tailles = []
    for (const { e } of g) {
      const url = S.couleurs[couleurDe(e.firstElementChild)]
      if (!url) continue
      images.push(`url("${url}")`); positions.push(`${e.offsetLeft - x0}px ${e.offsetTop - y0}px`); tailles.push(`${e.offsetWidth + 2 * pad}px ${e.offsetHeight + 2 * pad}px`)
    }
    ov.style.backgroundImage = images.join(','); ov.style.backgroundPosition = positions.join(','); ov.style.backgroundSize = tailles.join(',')
    grille.append(ov)
    for (const { b } of blocs) b.classList.add('cache-ov')
    const duree = parseFloat(blocs[0].b.style.getPropertyValue('--duree')) || 260
    const a = ov.animate([{ transform: 'none', opacity: 1 }, { transform: v ? 'translateX(14%) scale(.25, 1)' : 'translateY(16%) scale(1, .25)', opacity: 0 }], { duration: duree, easing: 'ease-in', fill: 'forwards' })
    a.onfinish = () => ov.remove()
  }
}
new MutationObserver(lancer).observe(grille, { subtree: true, attributes: true, attributeFilter: ['class'] })
