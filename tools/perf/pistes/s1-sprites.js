// BS92, piste 1 : le dessin d'un bloc au repos est une image (un sprite par couleur, photographié par sprites-capture.mjs) au lieu de
// dégradés, d'ombres, de liserés et de veines que le navigateur recalcule et repeint pour chaque case. Une règle par couleur, l'image
// déclarée directement (sans variable : une image lue dans une variable est relue pour chaque bloc, BS53).
// Les animations de l'effacement restent celles du style, sauf le Marbre dont les deux moitiés qui tombent reprennent le sprite.
const S = window.__sprites, style = window.__piste.style
const pad = S.pad, w = S.case.w
const P = ((pad / (w + 2)) * 100).toFixed(3)        // la marge, en % du bloc (la case + 1 px de chaque côté)
const R = (((w + 2 * pad) / w) * 100).toFixed(3)    // la taille du sprite, en % de la case
let css = `
#pose .pose-bloc > i { inset: calc(1px - ${P}%) !important; border-radius: 0 !important; box-shadow: none !important; outline: none !important; border: 0 !important; background-color: transparent !important; background-repeat: no-repeat !important; background-size: 100% 100% !important; background-position: 0 0 !important; }
#pose .pose-bloc > i::before { content: none !important; }
`
const exclu = style === 'marbre' ? ':not(.efface)' : ''
for (const [couleur, url] of Object.entries(S.couleurs)) {
  css += `#pose .pose-bloc${exclu}[style*="${couleur}"] > i { background-image: url("${url}") !important; }\n`
  if (style === 'marbre') css += `#pose[data-style="marbre"] .pose-bloc.efface[style*="${couleur}"]::before, #pose[data-style="marbre"] .pose-bloc.efface[style*="${couleur}"]::after { background: url("${url}") 50% 50% / ${R}% ${R}% no-repeat !important; box-shadow: none !important; }\n`
}
if (style === 'marbre') css += `#pose[data-style="marbre"] .pose-bloc.efface > i { inset: 1px !important; }\n`
const el = document.createElement('style'); el.dataset.piste = 's1-sprites'; el.textContent = css; document.head.append(el)
// laisse le temps de décoder les images avant la mesure
await Promise.all(Object.values(S.couleurs).map((u) => { const i = new Image(); i.src = u; return i.decode().catch(() => {}) }))
