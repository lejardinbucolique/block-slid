// BS92, piste 5 (Marbre) : les veines, qui sont un SVG de 43 Ko rastérisé pour chaque bloc, deviennent une image bitmap calculée une fois
// (le SVG dessiné dans un canvas à la densité de l'écran), à rendu équivalent : la même image, à la même taille.
if (window.__piste.style !== 'marbre') return
const dpr = window.devicePixelRatio || 1
const cell = parseFloat(getComputedStyle(document.getElementById('pose')).getPropertyValue('--cell'))
const L = Math.round(cell * 5 * dpr), H = Math.round(cell * 3.75 * dpr)
const img = new Image(); img.src = 'textures/marbre-veines.svg'; await img.decode()
const cv = document.createElement('canvas'); cv.width = L; cv.height = H
cv.getContext('2d').drawImage(img, 0, 0, L, H)
// une adresse courte (blob:) : une image en data: de plusieurs centaines de Ko, dans une déclaration qui lit des variables, était relue pour chaque bloc
const url = URL.createObjectURL(await new Promise((r) => cv.toBlob(r, 'image/png')))
const reflet = 'linear-gradient(160deg, rgba(255, 255, 255, .22) 0, rgba(255, 255, 255, .07) 38%, transparent 40%, transparent 70%, rgba(255, 255, 255, .06))'
const el = document.createElement('style'); el.dataset.piste = 'p5-marbre-bitmap'
el.textContent = `
#pose[data-style="marbre"] .pose-bloc > i::before { background-image: ${reflet}, url("${url}") !important; }
#pose[data-style="marbre"] .pose-bloc.efface::before, #pose[data-style="marbre"] .pose-bloc.efface::after {
  background:
    ${reflet} 0 0 / 100% 100%,
    url("${url}") var(--veines-place) / var(--veines),
    radial-gradient(55% 70% at 25% 30%, color-mix(in srgb, var(--c1) 82%, #fff 18%), transparent 70%) 0 0 / 100% 100%,
    radial-gradient(60% 60% at 80% 85%, color-mix(in srgb, var(--c2) 78%, #000 22%), transparent 75%) 0 0 / 100% 100%,
    linear-gradient(135deg, var(--c1), var(--c2)) 0 0 / 100% 100% !important; }`
document.head.append(el)
