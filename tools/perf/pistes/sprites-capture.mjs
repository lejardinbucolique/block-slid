// BS92, piste 1 (préparation) : photographie, avec le vrai CSS du jeu, un bloc de chaque couleur de la palette et une case vide, dans le
// style demandé. Chaque photo est un PNG transparent à la densité de l'écran, avec une marge de PAD pixels CSS pour les ombres qui
// débordent. Le résultat (window.__sprites) sert aux pistes s1-sprites (le dessin des blocs en image), s2-canvas (la grille dans un
// canvas) et s3c-ligne (un calque par ligne qui s'efface). Rien n'est écrit dans le jeu : la page photographiée est jetée.
//
// Un sprite a ce que le CSS d'un bloc au repos dessine (fond, ombres, liseré, veines) et rien de ce qui bouge : le fond de la case et les
// animations restent à leur place. Dans le jeu, ces images viendraient d'un outil qui rejoue ce même CSS hors ligne (voir BS92).
export const PAD = 4

const cache = new Map()

export async function avant({ cdp, evalJs, attendre, style, BASE, J, PALETTE }) {
  if (cache.has(style)) return
  await cdp('Page.navigate', { url: BASE }); await attendre(300)
  await evalJs(`(() => { localStorage.clear(); localStorage.setItem('appli.jeu', 'block-pose'); localStorage.setItem('block-pose.meilleur', '2000000'); localStorage.setItem('block-pose.style', ${J(style)}); return 1 })()`)
  await cdp('Page.navigate', { url: BASE }); await attendre(1800)
  // Tout est transparent sauf la case 55 (ligne 5, colonne 5), seule photographiée.
  await evalJs(`(() => { const s = document.createElement('style'); s.id = 'capture'; s.textContent = \`
    html, body, #app { background: transparent !important; } #pose { background: transparent !important; } #pose::before, #pose::after { display: none !important; }
    #pose > *:not(#pose-zone) { visibility: hidden !important; }
    #pose-plateau { background: none !important; box-shadow: none !important; }
    #pose-grille { background: none !important; }
    #pose .pose-case { background: none !important; }
    #pose .pose-case.vide-visible { background: var(--pose-motif-case), var(--pose-case-vide) !important; }
    #pose .pose-case.vide-visible > .pose-bloc { display: none; }\`; document.head.append(s); return 1 })()`)
  await cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
  const photo = async () => {
    const r = await evalJs(`(() => { const e = document.querySelectorAll('#pose-grille .pose-case')[55].getBoundingClientRect(); return { x: e.left, y: e.top, w: e.width, h: e.height } })()`)
    const p = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true, clip: { x: r.x - PAD, y: r.y - PAD, width: r.w + 2 * PAD, height: r.h + 2 * PAD, scale: 1 } })
    return { donnees: `data:image/png;base64,${p.data}`, w: r.w, h: r.h }
  }
  const sprites = { pad: PAD, couleurs: {}, vide: null, case: null }
  for (const c of PALETTE) {
    await evalJs(`(() => { const e = document.querySelectorAll('#pose-grille .pose-case')[55]; e.className = 'pose-case occupee'; e.firstElementChild.className = 'pose-bloc'; e.firstElementChild.style.setProperty('--couleur', ${J(c.valeur)}); return 1 })()`)
    await attendre(60)
    const ph = await photo()
    sprites.couleurs[c.valeur] = ph.donnees; sprites.case = { w: ph.w, h: ph.h }
  }
  await evalJs(`(() => { const e = document.querySelectorAll('#pose-grille .pose-case')[55]; e.className = 'pose-case vide-visible'; return 1 })()`)
  await attendre(60)
  sprites.vide = (await photo()).donnees
  await cdp('Emulation.setDefaultBackgroundColorOverride', {})
  cache.set(style, sprites)
}

// Dans la page de la partie : les sprites du style, à lire par les pistes JS.
export default async function ({ evalJs, style, J }) {
  await evalJs(`window.__sprites = ${J(cache.get(style))}`)
}

// Le poids des sprites d'un style (octets du PNG, vingt couleurs et la case vide), pour la piste 1 : voir sprites-taille.mjs.
export const poids = (style) => {
  const s = cache.get(style)
  const o = (u) => Math.round((u.length - 'data:image/png;base64,'.length) * 0.75)
  return { couleurs: Object.values(s.couleurs).map(o), vide: o(s.vide) }
}
