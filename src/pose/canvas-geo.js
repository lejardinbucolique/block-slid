// Les comptes de la grille dessinée (BS94), sans DOM, testés seuls (test/pose-grille-dessinee.test.js) : où tombe une case en
// pixels, quelle case est sous un pixel, où poser le canvas pour que ses pixels soient ceux de l'écran, comment ranger les
// sprites dans leur planche.
//
// Deux unités : le px CSS de la page (la case mesure `cellule` px, entière, voir tailleCellule) et le pixel de l'écran (px CSS
// × densité). Le canvas compte en pixels de l'écran, et sa grille de pixels tombe sur celle de l'écran : un sprite s'y copie un
// pour un, sans rééchantillonnage, donc sans flou.

// Le bloc d'une case (la case et sa marge de 1 px de chaque côté), en px CSS depuis le coin de la grille.
export function caseVersPixel(ligne, col, cellule) {
  return { x: col * cellule, y: ligne * cellule, cote: cellule }
}

// La case sous un point (px CSS depuis le coin de la grille), ou null hors de la grille.
export function pixelVersCase(x, y, cellule, lignes = 10, colonnes = 10) {
  const ligne = Math.floor(y / cellule)
  const col = Math.floor(x / cellule)
  if (ligne < 0 || col < 0 || ligne >= lignes || col >= colonnes) return null
  return { ligne, col }
}

// Le plus petit pas en px CSS qui tombe sur un pixel entier de l'écran (1 à densité 2 ou 3, 8 à 2,625, 4 à 2,75) : une position
// de la planche qui en est un multiple se dessine sur un pixel entier.
export function pasDensite(densite) {
  for (let q = 1; q <= 64; q++) if (Math.abs(q * densite - Math.round(q * densite)) < 1e-6) return q
  return 1
}

// La marge autour d'un sprite, en px CSS : de quoi tenir les ombres qui débordent de la case (le halo de l'ombre de l'aperçu,
// cellule × .35 de flou, l'ombre portée des bandes, 3 px + 8 px de flou).
export const margeSprite = (cellule) => Math.max(Math.ceil(cellule * 0.35) + 4, 14)

const versLeHaut = (v, q) => Math.ceil(v / q) * q

// La marge d'un sprite de case (case libre, bloc, morceaux d'effet), en px CSS, arrondie au pas : l'ombre portée la plus large d'un
// bloc au repos y tient (Néon : 0 0 4px 1px, Bonbon : 0 3px 5px -1px). Copier un sprite coûte sa surface entière, transparent
// compris : avec la marge de l'ombre de l'aperçu, quatre fois celle de la case.
export const margeBloc = (densite) => versLeHaut(8, pasDensite(densite))

// La marge d'un sprite qui déborde de son bloc de ce que le CSS lui donne en plus (la soudure du Métal : 20 % de la plaque d'un côté, 10 %
// de l'autre ; BS95), en px CSS, arrondie au pas, avec 2 px pour les bords adoucis. Un sprite de plus d'un bloc coûte sa surface à
// chaque copie : cette marge-là, plutôt que celle de l'ombre de l'aperçu.
export const margeDebord = (cellule, densite, fraction = 0.2) => versLeHaut(Math.ceil(cellule * fraction) + 2, pasDensite(densite))

// Le rangement d'une planche : `cases` sprites de la taille d'une case, puis une bande de ligne et une bande de colonne. Toutes les
// positions (px CSS) sont des multiples du pas de la densité. Rend les positions des coins de chaque sprite (marge comprise), leur
// taille en pixels de l'écran et la taille de la planche.
// `grands` (BS95) : des sprites plus grands qu'une case (les étincelles du Métal : 130 % de large, 220 % de haut) rangés sur une bande
// en dessous ; `grand` donne leur taille et la place du coin du bloc dans chacun (`ml`, `mt`), `debordGrand` { x, y } leurs débords en
// fractions de la case.
export function gabaritPlanche({ cellule, densite, cases, colonnes = 10, lignes = 10, grands = 0, debordGrand = { x: 0.15, y: 0.6 } }) {
  const q = pasDensite(densite)
  const marge = versLeHaut(margeSprite(cellule), q)
  const tailleCase = cellule + 2 * marge
  const pasCase = versLeHaut(tailleCase + 1, q)
  const largeurBande = colonnes * cellule + 2 * marge
  const parRang = Math.max(1, Math.floor((largeurBande + 1) / pasCase))
  const positions = []
  for (let i = 0; i < cases; i++) positions.push({ x: (i % parRang) * pasCase, y: Math.floor(i / parRang) * pasCase })
  const rangs = Math.ceil(cases / parRang)
  const bandeLigne = { x: 0, y: rangs * pasCase, lDev: Math.round(largeurBande * densite) }
  const gauche = versLeHaut(Math.max(parRang * pasCase, largeurBande + 1), q)
  const bandeColonne = { x: gauche, y: 0, hDev: Math.round((lignes * cellule + 2 * marge) * densite) }
  let largeur = gauche + pasCase
  let hauteur = Math.max(bandeLigne.y + pasCase, lignes * cellule + 2 * marge + 1)
  let grand = null
  const placesGrands = []
  if (grands > 0) {
    const ml = margeDebord(cellule, densite, debordGrand.x)
    const mt = margeDebord(cellule, densite, debordGrand.y)
    const l = cellule + 2 * ml
    const h = cellule + 2 * mt
    grand = { ml, mt, l, h, lDev: Math.round(l * densite), hDev: Math.round(h * densite) }
    const pasL = versLeHaut(l + 1, q)
    const y = versLeHaut(hauteur, q)
    for (let i = 0; i < grands; i++) placesGrands.push({ x: i * pasL, y })
    largeur = Math.max(largeur, grands * pasL)
    hauteur = y + versLeHaut(h + 1, q)
  }
  return {
    marge,
    margeDev: Math.round(marge * densite),
    caseDev: Math.round(tailleCase * densite),
    cases: positions,
    grands: placesGrands,
    grand,
    bandeLigne,
    bandeColonne,
    largeur: Math.ceil(largeur),
    hauteur: Math.ceil(hauteur),
  }
}

// Où poser le canvas : `debord` px CSS autour de la grille (`debordBas` en bas, s'il en faut plus) (ce qui déborde : halos de l'aperçu, morceaux qui tombent), arrondi au
// pas de la densité. Le canvas garde la même fraction de pixel que la grille (son coin est celui de la grille moins un nombre entier
// de px CSS) : le navigateur l'arrondit donc au pixel de l'écran comme il arrondit les cases (un canvas posé pile sur un pixel
// entier, lui, se peignait un pixel plus bas que les cases quand la grille tombait entre deux pixels). Sa taille en px CSS est un
// multiple du pas : un nombre entier de pixels de l'écran, copiés un pour un.
// `gauche`, `haut` : le coin de la grille dans la page (getBoundingClientRect), en px CSS. Rend la place du canvas par rapport au coin
// de la grille (px CSS), sa taille, et `origine`, son coin en pixels de l'écran de la page, tel que le navigateur l'arrondit.
// `zone` : les cases à couvrir seulement ({ l0, c0, l1, c1 }, bornes comprises), toute la grille sinon.
export function placeCanvas({ gauche, haut, cellule, densite, debord, debordBas = debord, colonnes = 10, lignes = 10, zone = null }) {
  const q = pasDensite(densite)
  const d = versLeHaut(debord, q)
  const z = zone ?? { l0: 0, c0: 0, l1: lignes - 1, c1: colonnes - 1 }
  const x = z.c0 * cellule - d
  const y = z.l0 * cellule - d
  const largeur = versLeHaut((z.c1 - z.c0 + 1) * cellule + 2 * d, q)
  const hauteur = versLeHaut((z.l1 - z.l0 + 1) * cellule + d + debordBas, q)
  return {
    origine: { x: Math.round((gauche + x) * densite), y: Math.round((haut + y) * densite) },
    gauche: x,
    haut: y,
    largeurDev: Math.round(largeur * densite),
    hauteurDev: Math.round(hauteur * densite),
    largeur,
    hauteur,
  }
}

// Le coin du bloc d'une case dans le canvas, en pixels de l'écran : la case (1 px CSS à l'intérieur du bloc) tombe sur le pixel où le
// navigateur peint la case du DOM (sa position arrondie), moins le coin du canvas ; le bloc est un pixel CSS, arrondi, plus haut et
// plus à gauche, comme dans la planche des sprites.
export function caseDansCanvas(ligne, col, { gauche, haut, cellule, densite, origine }) {
  const b = caseVersPixel(ligne, col, cellule)
  const un = Math.round(densite)
  return { x: Math.round((gauche + b.x + 1) * densite) - un - origine.x, y: Math.round((haut + b.y + 1) * densite) - un - origine.y }
}

// Les cases que couvre le canvas des effets : toute la grille quand l'aperçu se montre (bandes, ombre), sinon le rectangle des cases
// qui s'animent, null s'il n'y en a pas. Plus il est petit, moins chaque image coûte : le navigateur recopie le canvas entier à chaque
// image où il change (en rendu logiciel, 5 ms par million de pixels sur le PC, bien plus ralenti).
export function zoneEffets(cases, apercu, lignes = 10, colonnes = 10) {
  if (apercu) return { l0: 0, c0: 0, l1: lignes - 1, c1: colonnes - 1 }
  if (!cases.length) return null
  const z = { l0: lignes, c0: colonnes, l1: -1, c1: -1 }
  for (const { ligne, col } of cases) {
    z.l0 = Math.min(z.l0, ligne)
    z.l1 = Math.max(z.l1, ligne)
    z.c0 = Math.min(z.c0, col)
    z.c1 = Math.max(z.c1, col)
  }
  return z
}
