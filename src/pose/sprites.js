// Les sprites de la grille dessinée (BS94) : chaque dessin dont la grille a besoin (case libre, bloc de chaque couleur, ombre de
// l'aperçu, bandes, et les morceaux qu'un effet d'effacement demande), photographié dans la page même avec le vrai CSS du jeu.
//
// La photographie : une image SVG dont un foreignObject contient une copie des éléments du jeu (#pose, .pose-case, .pose-bloc...)
// et les règles de style.css et pose.css qui les habillent. Le navigateur la dessine avec son moteur habituel, à la densité de
// l'écran, dans une planche (un canvas) où la grille dessinée vient ensuite copier ses cases, pixel pour pixel. Rien à livrer
// (BS92 : 1,5 Mo d'images pour les onze styles), rien à refaire quand une texture change dans style.css : la planche suit.
// Elle se refait quand le style, la taille de case ou la densité changent ; les trois dernières restent en mémoire.
//
// Une planche ne montre que le repos : les animations y sont coupées. Les effets d'effacement se jouent dans le canvas
// (src/pose/effets.js, un fichier effet-<style>.js par style), avec ces morceaux.

import { gabaritPlanche, margeBloc, margeDebord } from './canvas-geo.js'

// Les règles qui habillent la grille : celles qui nomment #pose ou une classe de la grille, et les règles universelles. Les autres styles de blocs, block-slid
// (#plateau) et le style quitté pendant un changement (data-avant) n'ont rien à faire dans la planche.
export function regleUtile(selecteurs, style) {
  // Les règles de toute la page qui touchent aussi la grille : `* { box-sizing: border-box }` (sans elle, un bloc à bordure, le Métal,
  // le Verre ou le Papier, se dessine un pixel plus bas et plus à droite), et les variables de :root.
  if (/^(\*|:root)$/.test(selecteurs.trim())) return true
  return selecteurs.split(',').some((s) => /#pose\b|\.pose-(case|bloc|ombre-case|bande)\b/.test(s)
    && !s.includes('#plateau') && !s.includes('data-avant')
    && (!s.includes('data-style="') || s.includes(`data-style="${style}"`)))
}

// Ce qui s'ajoute aux règles du jeu dans la planche : le décor de la page ôté (fond transparent), les animations coupées, et deux
// variantes du bloc qui s'allume ou s'efface, pour les effets : la fissure seule (le trait de l'allumage, en ligne et en colonne),
// chaque moitié de la plaque fendue seule (avec sa découpe, le clip-path du CSS) et la poussière seule.
const RETOUCHES = `
#pose { position: absolute !important; inset: 0 !important; padding: 0 !important; background: transparent !important; display: block !important; }
#pose::before, #pose::after { display: none !important; }
#pose *, #pose *::before, #pose *::after { animation: none !important; transition: none !important; }
#pose .sprite-moitieHaut::after, #pose .sprite-moitieHaut > i, #pose .sprite-moitieBas::before, #pose .sprite-moitieBas > i { display: none !important; }
#pose .sprite-poussiere::before, #pose .sprite-poussiere::after { display: none !important; }
#pose .sprite-fissure > i { background: none !important; box-shadow: none !important; outline: none !important; filter: none !important; }
#pose .sprite-fissure > i::before { display: none !important; }
#pose .sprite-grains > i, #pose .sprite-etincelles > i, #pose .sprite-gouttes > i, #pose .sprite-copeauxA > i, #pose .sprite-copeauxB > i { display: none !important; }
#pose .sprite-copeauxA::before, #pose .sprite-copeauxB::after { display: none !important; }
#pose .sprite-eteint > i::after { display: none !important; }
#pose .sprite-halo > i { background: none !important; border-color: transparent !important; box-shadow: none !important; outline: none !important; }
#pose .sprite-halo > i::after { opacity: 1 !important; }
#pose .sprite-balayage > i, #pose .sprite-etoiles > i { display: none !important; }
#pose .sprite-balayage { overflow: visible !important; }
#pose .sprite-balayage::after { transform: skewX(-25deg) !important; opacity: 1 !important; }
#pose .sprite-balayage.v::after { transform: skewY(-25deg) !important; }
`

// Les morceaux qu'un effet peut demander (effets.js) ; ceux qui ne dépendent pas de la couleur du bloc ne se photographient qu'une fois.
// - fissure, fissureV : le trait qui s'ouvre à l'allumage (::after de la plaque), au ras du bloc (Marbre, Béton) ;
// - soudure, soudureV : le même élément quand il déborde de la plaque (l'éclair de soudure du Métal), avec de quoi tenir son débord ;
// - grains : le nuage de poussière du Béton (::after du bloc, teinté de la couleur du bloc) ;
// - etincelles : les étincelles du Métal (::before du bloc), plus grandes que le bloc : un « grand » sprite, rangé à part.
// BS96 :
// - fil, filV : le fil de la Laine (::after du dessin, une fois à plat), teinté de la couleur du bloc ;
// - copeauxA, copeauxB : les deux volées de copeaux du Bois (::after et ::before du bloc, 10 % de plus en haut et en bas) ;
// - anneau : l'anneau clair du Bonbon qui gonfle (::after du dessin, son halo déborde du bloc) ;
// - gouttes : les gouttes du Bonbon qui éclate (::before du bloc, 40 % de plus en haut et en bas, 10 % de côté).
// BS97 :
// - eclat, eclatV : la bande de lumière du Verre qui balaie la dalle (::after du dessin, à sa place d'origine, sans la découpe de la dalle) ;
// - eteint, halo : le tube du Néon qui s'éteint (le dessin sans son second tube, que l'effacement remplace) et son halo qui enfle (::after
//   du dessin, avec son ombre qui déborde du bloc) ;
// - balayage, balayageV : la bande de lumière en biais de la Gemme (::after du bloc, à sa place d'origine, sans la découpe du bloc) ;
// - etoiles : la gerbe d'étincelles et d'étoiles de la Gemme qui éclate (::after du bloc, 40 % de plus en haut et en bas, 10 % de côté).
export const MORCEAUX = ['moitieHaut', 'moitieBas', 'poussiere', 'fissure', 'fissureV', 'soudure', 'soudureV', 'grains', 'etincelles', 'fil', 'filV', 'copeauxA', 'copeauxB', 'anneau', 'gouttes',
  'eclat', 'eclatV', 'eteint', 'halo', 'balayage', 'balayageV', 'etoiles']
// BS104 : les styles dont les blocs ne se ressemblent pas tous (le Bois : le fil d'une planche, une case différente de sa voisine). Un bloc a
// alors `VARIANTES` aspects, choisis d'après sa case (data-variante pour le DOM) ; la planche de sprites en photographie un par variante et par
// couleur (clés « bloc:<couleur>~<variante> », la variante 0 gardant la clé « bloc:<couleur> »).
export const VARIANTES = 5
export const variantesDe = (style) => (style === 'bois' ? VARIANTES : 1)
// La variante du bloc de la case (ligne, col) : deux cases voisines, en ligne, en colonne ou en diagonale, n'ont jamais la même.
export const varianteDe = (ligne, col) => (((ligne + col * 2) % VARIANTES) + VARIANTES) % VARIANTES
export const cleBloc = (couleur, variante = 0) => (variante ? `bloc:${couleur}~${variante}` : `bloc:${couleur}`)

export const MORCEAUX_SANS_COULEUR = ['poussiere', 'fissure', 'fissureV', 'soudure', 'soudureV', 'etincelles', 'eclat', 'eclatV', 'balayage', 'balayageV']
// Les morceaux qui débordent de leur bloc, et de combien (en fraction de la case, de chaque côté).
const DEBORDS = { soudure: 0.2, soudureV: 0.2, fil: 0.15, filV: 0.15, copeauxA: 0.12, copeauxB: 0.12, anneau: 0.3, gouttes: 0.4, halo: 0.35, etoiles: 0.4 }
const MORCEAUX_GRANDS = ['etincelles']

const imagesEnLigne = new Map() // adresse d'une image du CSS -> son contenu en data:, lu une fois
async function enLigne(adresse) {
  if (!imagesEnLigne.has(adresse)) {
    imagesEnLigne.set(adresse, fetch(adresse).then(async (r) => {
      if (!r.ok) throw new Error(`${adresse} : ${r.status}`)
      const type = r.headers.get('content-type')?.split(';')[0] || 'image/svg+xml'
      if (type === 'image/svg+xml') return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await r.text())}`
      const octets = new Uint8Array(await r.arrayBuffer())
      let binaire = ''
      for (const o of octets) binaire += String.fromCharCode(o)
      return `data:${type};base64,${btoa(binaire)}`
    }))
  }
  return imagesEnLigne.get(adresse)
}

// Les règles de premier niveau d'une feuille, telles qu'écrites : [{ selecteurs, texte }] ; une règle @ (@keyframes, @media) a pour
// sélecteurs son en-tête. Le texte de la feuille et non sa relecture par le navigateur (CSSOM) : une règle qui déclare des variables
// et une forme raccourcie à var() suivie d'une de ses parties (le Papier : background, puis background-size) s'y relit sans son fond.
export function reglesDuTexte(css) {
  const regles = []
  let debut = 0
  let profondeur = 0
  let i = 0
  while (i < css.length) {
    const c = css[i]
    if (c === '/' && css[i + 1] === '*') {
      const fin = css.indexOf('*/', i + 2)
      i = fin < 0 ? css.length : fin + 2
      if (profondeur === 0) debut = i
      continue
    }
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < css.length && css[j] !== c) j += css[j] === '\\' ? 2 : 1
      i = j + 1
      continue
    }
    if (c === '{') profondeur++
    else if (c === '}') {
      profondeur--
      if (profondeur === 0) {
        const texte = css.slice(debut, i + 1).trim()
        regles.push({ selecteurs: texte.slice(0, texte.indexOf('{')).trim(), texte })
        debut = i + 1
      }
    }
    i++
  }
  return regles
}

// Le CSS du style `style`, pris dans les feuilles chargées (leur texte, relu par le réseau ou le cache du service worker), ses images
// mises en ligne (une image SVG ne charge rien d'autre).
const textesFeuilles = new Map()
const cssParStyle = new Map()
export async function cssDuStyle(doc, style) {
  if (cssParStyle.has(style)) return cssParStyle.get(style)
  const morceaux = []
  for (const feuille of doc.styleSheets) {
    if (!feuille.href) continue
    if (!textesFeuilles.has(feuille.href)) {
      textesFeuilles.set(feuille.href, fetch(feuille.href).then((r) => (r.ok ? r.text() : '')).catch(() => ''))
    }
    for (const r of reglesDuTexte(await textesFeuilles.get(feuille.href))) {
      if (r.selecteurs.startsWith('@') || !regleUtile(r.selecteurs, style)) continue
      let texte = r.texte
      for (const [entier, , adresse] of [...texte.matchAll(/url\((["']?)([^"')]+)\1\)/g)]) {
        // seulement un fichier d'image : ni une image déjà en ligne, ni une référence d'un SVG en ligne (url(#b) du Laine)
        if (!/^[\w./-]+\.(svg|png|jpe?g|webp|gif)$/i.test(adresse)) continue
        texte = texte.replace(entier, `url("${await enLigne(new URL(adresse, feuille.href).href)}")`)
      }
      morceaux.push(texte)
    }
  }
  const css = morceaux.join('\n')
  cssParStyle.set(style, css)
  return css
}

// Le HTML d'un sprite à sa place dans la planche, avec ce que portent les blocs de la grille (data-largeur : un bloc d'une case, comme
// ceux de creerBloc dans ecran.js ; le Métal y met un rivet au lieu de quatre). (x, y) : le coin du bloc (la case et sa marge de 1 px), en px CSS.
function htmlSprite(sorte, couleur, x, y, cellule, colonnes, lignes, variante = 0) {
  const place = (dx, dy, l, h) => `position:absolute;margin:0;left:${x + dx}px;top:${y + dy}px;width:${l}px;height:${h}px`
  const cote = cellule - 2
  switch (sorte) {
    case 'vide': return `<div class="pose-case" style="${place(1, 1, cote, cote)}"></div>`
    case 'bloc': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc" data-largeur="1" data-variante="${variante}" style="--couleur:${couleur}"><i></i></div></div>`
    case 'moitieHaut':
    case 'moitieBas': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc efface sprite-${sorte}" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'soudure': return htmlSprite('fissure', couleur, x, y, cellule)
    case 'soudureV': return htmlSprite('fissureV', couleur, x, y, cellule)
    // le fil de la Laine et l'anneau du Bonbon : le même élément que la fissure, un ::after du dessin, teinté de la couleur du bloc
    case 'fil':
    case 'anneau': return htmlSprite('fissure', couleur, x, y, cellule)
    case 'filV': return htmlSprite('fissureV', couleur, x, y, cellule)
    // la bande de lumière du Verre : le même élément que la fissure (un ::after du dessin, allumé)
    case 'eclat': return htmlSprite('fissure', couleur, x, y, cellule)
    case 'eclatV': return htmlSprite('fissureV', couleur, x, y, cellule)
    case 'balayage':
    case 'balayageV': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc allume sprite-balayage${sorte === 'balayageV' ? ' v' : ''}" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'eteint':
    case 'halo':
    case 'etoiles':
    case 'copeauxA':
    case 'copeauxB':
    case 'gouttes': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc efface sprite-${sorte}" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'grains':
    case 'etincelles': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc efface sprite-${sorte}" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'fissure':
    case 'fissureV': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc allume sprite-fissure${sorte === 'fissureV' ? ' v' : ''}" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'poussiere': return `<div class="pose-case occupee" style="${place(1, 1, cote, cote)};background:none"><div class="pose-bloc efface sprite-poussiere" data-largeur="1" style="--couleur:${couleur}"><i></i></div></div>`
    case 'ombre': return `<div class="pose-ombre-case" style="left:${x + 1}px;top:${y + 1}px"></div>`
    case 'bandeLigne': return `<div class="pose-bande pose-bande-ligne" style="left:${x + 1}px;top:${y + 1}px"></div>`
    case 'bandeColonne': return `<div class="pose-bande pose-bande-colonne" style="left:${x + 1}px;top:${y + 1}px"></div>`
    default: throw new Error(`sprite inconnu : ${sorte}`)
  }
}

const planches = new Map() // clé (style, case, densité, demandes) -> promesse de la planche
const PLANCHES_GARDEES = 3

// La planche d'un style : { canvas, sprites: Map(clé -> { x, y, l, h, marge }) }, en pixels de l'écran. Les clés : « vide »,
// « ombre », « bandeLigne », « bandeColonne », « bloc:<couleur> » (et « bloc:<couleur>~<variante> » pour un style à variantes), et pour chaque morceau demandé « <morceau>:<couleur> ».
// `variables` : les propriétés posées sur #pose par ecran.js (--cell, --cols...), que les textures lisent.
export function planche({ doc = document, style, cellule, densite, couleurs, morceaux = [], variables = '', colonnes = 10, lignes = 10 }) {
  const cle = [style, cellule, densite, morceaux.join('+'), couleurs.length, variantesDe(style)].join('|')
  if (!planches.has(cle)) {
    const p = photographier({ doc, style, cellule, densite, couleurs, morceaux, variables, colonnes, lignes })
    p.catch(() => planches.delete(cle))
    planches.set(cle, p)
    while (planches.size > PLANCHES_GARDEES) planches.delete(planches.keys().next().value)
  }
  return planches.get(cle)
}

async function photographier({ doc, style, cellule, densite, couleurs, morceaux, variables, colonnes, lignes }) {
  const demandes = [{ cle: 'vide', sorte: 'vide' }, { cle: 'ombre', sorte: 'ombre' }]
  const variantes = variantesDe(style)
  for (const c of couleurs) for (let v = 0; v < variantes; v++) demandes.push({ cle: cleBloc(c, v), sorte: 'bloc', couleur: c, variante: v })
  for (const m of morceaux) {
    if (MORCEAUX_SANS_COULEUR.includes(m)) demandes.push({ cle: m, sorte: m, couleur: couleurs[0] })
    else for (const c of couleurs) demandes.push({ cle: `${m}:${c}`, sorte: m, couleur: c })
  }
  // Les « grands » (plus qu'un bloc) ont leur bande ; les autres tiennent chacun dans une case de la planche.
  const petits = demandes.filter((d) => !MORCEAUX_GRANDS.includes(d.sorte))
  const grands = demandes.filter((d) => MORCEAUX_GRANDS.includes(d.sorte))
  const g = gabaritPlanche({ cellule, densite, cases: petits.length, colonnes, lignes, grands: grands.length })
  const sprites = new Map()
  let html = ''
  // Seule l'ombre de l'aperçu a besoin de toute la marge (son halo) ; les autres sprites de case se découpent plus serré.
  const rogne = Math.round((g.marge - Math.min(g.marge, margeBloc(densite))) * densite)
  // Un morceau qui déborde de sa plaque (la soudure) garde de quoi tenir son débord, sans toute la marge de l'ombre de l'aperçu.
  const rogneDebord = (sorte) => Math.round((g.marge - Math.min(g.marge, margeDebord(cellule, densite, DEBORDS[sorte]))) * densite)
  // Les morceaux d'effet tiennent dans leur bloc : découpés au ras, ils coûtent deux fois moins à copier, à chaque image.
  petits.forEach((d, i) => {
    const { x, y } = g.cases[i]
    html += htmlSprite(d.sorte, d.couleur, x + g.marge, y + g.marge, cellule, colonnes, lignes, d.variante)
    const r = d.sorte === 'ombre' ? 0 : d.sorte in DEBORDS ? rogneDebord(d.sorte) : MORCEAUX.includes(d.sorte) ? g.margeDev : rogne
    sprites.set(d.cle, { x: Math.round(x * densite) + r, y: Math.round(y * densite) + r, l: g.caseDev - 2 * r, h: g.caseDev - 2 * r, marge: g.margeDev - r })
  })
  // Un grand sprite : le bloc au milieu de sa place, `dx` et `dy` (pixels de l'écran) donnent le coin du sprite par rapport à celui du bloc.
  grands.forEach((d, i) => {
    const { x, y } = g.grands[i]
    html += htmlSprite(d.sorte, d.couleur, x + g.grand.ml, y + g.grand.mt, cellule)
    sprites.set(d.cle, { x: Math.round(x * densite), y: Math.round(y * densite), l: g.grand.lDev, h: g.grand.hDev, marge: 0, dx: -Math.round(g.grand.ml * densite), dy: -Math.round(g.grand.mt * densite) })
  })
  html += htmlSprite('bandeLigne', null, g.bandeLigne.x + g.marge, g.bandeLigne.y + g.marge, cellule)
  sprites.set('bandeLigne', { x: Math.round(g.bandeLigne.x * densite), y: Math.round(g.bandeLigne.y * densite), l: g.bandeLigne.lDev, h: g.caseDev, marge: g.margeDev })
  html += htmlSprite('bandeColonne', null, g.bandeColonne.x + g.marge, g.bandeColonne.y + g.marge, cellule)
  sprites.set('bandeColonne', { x: Math.round(g.bandeColonne.x * densite), y: Math.round(g.bandeColonne.y * densite), l: g.caseDev, h: g.bandeColonne.hDev, marge: g.margeDev })

  const debut = performance.now()
  const css = await cssDuStyle(doc, style)
  // La planche se met en page à la taille de l'écran (zoom de la densité), comme la page elle-même : les motifs fins (stries du
  // Métal à .5 px, trame du Papier) s'y dessinent pixel pour pixel comme dans la grille, et non agrandis après coup.
  const lDev = Math.round(g.largeur * densite)
  const hDev = Math.round(g.hauteur * densite)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lDev}" height="${hDev}"><foreignObject x="0" y="0" width="100%" height="100%">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;zoom:${densite};width:${g.largeur}px;height:${g.hauteur}px">`
    + `<style><![CDATA[${css}\n${RETOUCHES}]]></style>`
    + `<div id="pose" data-style="${style}" style="${variables.replace(/"/g, "'")}">${html}</div></div></foreignObject></svg>`
  const adresse = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const image = new Image()
    image.src = adresse
    await image.decode()
    const canvas = doc.createElement('canvas')
    canvas.width = Math.round(g.largeur * densite)
    canvas.height = Math.round(g.hauteur * densite)
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    // Figée en image : le canvas garderait le dessin de l'image SVG en recette, et chaque copie d'un sprite referait alors la page
    // entière du foreignObject (des images de 50 à 150 ms sur le PC ralenti).
    const fige = typeof createImageBitmap === 'function' ? await createImageBitmap(canvas) : canvas
    // `duree` : ce qu'a coûté la photographie (lecture du CSS, image, dessin), en ms, pour le journal des incidents.
    return { canvas: fige, sprites, style, cellule, densite, variantes, duree: Math.round(performance.now() - debut) }
  } finally {
    URL.revokeObjectURL(adresse)
  }
}
