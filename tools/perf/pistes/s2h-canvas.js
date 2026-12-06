// BS92, piste 2 (variante hybride) : seules les cases au repos sont dans le canvas ; celles qui s'allument ou s'effacent restent des
// éléments du DOM, avec l'animation propre au style. Ce qui reste de la piste 2 : toute la grille dans un seul canvas. Le canvas lit l'état dans le DOM (la classe `occupee` d'une case, sa couleur,
// `allume` et `efface` d'un bloc), le redessine à l'image suivante quand il change, et joue l'effacement lui-même : une case qui s'efface
// rétrécit et s'estompe, de case en case le long de la ligne (le décalage --col du style). Les effets propres à chaque style
// (étincelles, fissures, éclats) n'y sont pas : c'est le prix de cette piste, à juger sur les captures.
const S = window.__sprites
const grille = document.getElementById('pose-grille')
const dpr = window.devicePixelRatio || 1
const cases = [...grille.querySelectorAll('.pose-case')]
const decode = async (url) => { const i = new Image(); i.src = url; await i.decode(); return createImageBitmap(i) }
const images = {}
for (const [c, u] of Object.entries(S.couleurs)) images[c] = await decode(u)
const vide = await decode(S.vide)
const pad = S.pad
const cv = document.createElement('canvas'); cv.className = 'cv-grille'
grille.prepend(cv)
const L = grille.clientWidth, H = grille.clientHeight
cv.style.left = `${grille.offsetLeft}px`; cv.style.top = `${grille.offsetTop}px`
cv.style.width = `${L}px`; cv.style.height = `${H}px`; cv.width = Math.round(L * dpr); cv.height = Math.round(H * dpr)
const ctx = cv.getContext('2d')
const geo = cases.map((e) => ({ x: e.offsetLeft - grille.offsetLeft, y: e.offsetTop - grille.offsetTop, w: e.offsetWidth, h: e.offsetHeight }))
const debut = new Map() // case -> instant où son effacement commence
let prevu = false, enAnim = false
const couleurDe = (bloc) => bloc.style.getPropertyValue('--couleur').trim()
function dessiner(t) {
  prevu = false
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, L, H)
  let animer = false
  for (let i = 0; i < cases.length; i++) {
    const e = cases[i], g = geo[i]
    ctx.drawImage(vide, g.x - pad, g.y - pad, g.w + 2 * pad, g.h + 2 * pad)
    if (!e.classList.contains('occupee')) continue
    const bloc = e.firstElementChild
    if (bloc.classList.contains('efface') || bloc.classList.contains('allume')) continue
    const img = images[couleurDe(bloc)]
    if (!img) continue
    let echelle = 1, alpha = 1
    if (bloc.classList.contains('efface')) {
      if (!debut.has(i)) debut.set(i, t)
      const duree = parseFloat(bloc.style.getPropertyValue('--duree')) || 260
      const col = parseFloat(bloc.style.getPropertyValue('--col')) || 0
      const p = Math.min(1, Math.max(0, (t - debut.get(i) - col * duree * 0.05) / duree))
      echelle = 1 - 0.8 * p * p; alpha = 1 - p; animer = true
    } else debut.delete(i)
    ctx.globalAlpha = alpha
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2
    ctx.drawImage(img, cx - (g.w / 2 + pad) * echelle, cy - (g.h / 2 + pad) * echelle, (g.w + 2 * pad) * echelle, (g.h + 2 * pad) * echelle)
    ctx.globalAlpha = 1
  }
  if (animer) planifier()
}
function planifier() { if (!prevu) { prevu = true; requestAnimationFrame(dessiner) } }
new MutationObserver(planifier).observe(grille, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] })
planifier()
