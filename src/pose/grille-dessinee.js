// La grille dessinée d'un seul bloc (BS94, essai) : la grille de block-pose peinte dans deux canvas au lieu de cent cases du DOM
// texturées. BS92 a mesuré que le coût de l'effacement venait d'animer quarante cases (chacune avec son dessin, ses pseudo-éléments
// et ses variables), et que seul le canvas rendait l'effacement vraiment fluide sur le téléphone.
//
// - Le canvas « repos », dans #pose-grille sous les cases : les cases libres et les blocs posés, redessiné seulement quand la
//   grille change. Ses sprites viennent d'une planche photographiée avec le vrai CSS du style (src/pose/sprites.js) et s'y copient
//   pixel pour pixel : au repos, la grille est celle du DOM.
// - Le canvas « effets », au-dessus (la place de #pose-lignes et #pose-ombre) : les cases qui s'allument, s'effacent ou viennent
//   d'être posées, les bandes que la pose compléterait et l'ombre de la pièce tirée. Redessiné à chaque image tant que quelque
//   chose bouge, puis laissé tel quel.
//
// Les cases du DOM restent : elles portent la mise en page, les gestes, et la case surprise (son pointillé et son numéro, dessinés
// par-dessus le canvas). Tant que la planche n'est pas prête, ou si elle échoue, la grille du DOM s'affiche comme avant : la classe
// `grille-dessinee` sur #pose ne se pose qu'une fois le canvas peint (pose.css cache alors les blocs et les couches du DOM).

import { planche as photographier, varianteDe, cleBloc } from './sprites.js'
import { BOIS_NATUREL } from './couleurs.js'
import { placeCanvas, caseDansCanvas, margeSprite, zoneEffets } from './canvas-geo.js'
import { effetDuStyle } from './effets.js'
import { peindre, peindreEchelle, eclaircir, EASE_OUT } from './effets-commun.js'

// La pose d'une pièce : le bloc arrive un peu plus grand et plus clair (pose.css, pose-nouveau : scale 1,25, brightness 1,5, 280 ms).
const DUREE_POP_MS = 280
// La durée d'un effacement sans durée donnée (Uni : pose.css, pose-efface, .3 s).
const DUREE_DEFAUT_MS = 300
// L'opacité du bloc de l'ombre de la pièce tirée (pose.css, .pose-ombre-case > .pose-bloc).
const OPACITE_OMBRE = 0.75
// Ce que le canvas du repos montre autour de la grille, en px CSS : l'ombre portée d'un bloc (Marbre : 0 1px 2px), avec de la marge.
const DEBORD_REPOS = 8
// Au-delà de ce nombre de cases changées, le repos se redessine en entier plutôt que case par case (avec leurs voisines).
const REPOS_PAR_CASE_MAX = 12

export function creerGrilleDessinee({ racine, grilleEl, coucheEl, couleurs, lignes = 10, colonnes = 10, surErreur = () => {}, surPret = () => {}, fenetre = window }) {
  const doc = racine.ownerDocument
  const repos = doc.createElement('canvas')
  repos.className = 'pose-dessin pose-dessin-repos'
  repos.setAttribute('aria-hidden', 'true')
  const effets = doc.createElement('canvas')
  effets.className = 'pose-dessin pose-dessin-effets'
  effets.setAttribute('aria-hidden', 'true')
  grilleEl.prepend(repos)
  coucheEl.after(effets)
  const cRepos = repos.getContext('2d')
  const cEffets = effets.getContext('2d')

  let voulu = false
  let montre = false
  let style = null
  let cellule = 0
  let densite = 1
  let feuille = null // la planche des sprites prête
  let jeton = 0
  let place = null // la place du canvas des effets ; celle du repos : placeRepos
  let placeRepos = null
  let zone = null // les cases que couvre le canvas des effets (canvas-geo.js, zoneEffets)
  let cleZone = ''
  let rect = null // le coin de la grille dans la page et celui du bloc qui contient les canvas, mesurés par placer()
  let valeurs = Array.from({ length: lignes }, () => Array(colonnes).fill(null))
  const animees = new Map() // « l,c » -> { genre: allume | efface | pop, debut, duree, position, vertical, couleur, ligne, col }
  let bandes = { lignes: [], colonnes: [] }
  let ombre = null // [{ ligne, col, couleur }]
  let reposSale = true
  let reposTout = true // tout le repos à redessiner (canvas replacé, planche neuve)
  const affiche = Array.from({ length: lignes }, () => Array(colonnes).fill(''))
  let effetsVides = true
  let image = 0
  let apresAllume = false // l'étape d'avant était un allumage : l'effacement qui suit est du même coup (même graine)
  let coups = Math.floor(Math.random() * 1e6) // le rang de l'étape en cours (marquer) : ce qui se joue au hasard, case par case, change d'un coup à l'autre et d'une partie à l'autre

  const maintenant = () => fenetre.performance.now()
  const cle = (l, c) => `${l},${c}`
  const sprite = (nom) => feuille.sprites.get(nom)
  const coin = (l, c, p = place) => caseDansCanvas(l, c, { gauche: p.gaucheGrille, haut: p.hautGrille, cellule, densite, origine: p.origine })

  // --- Mise en place ------------------------------------------------------------------------

  // Le canvas sur la grille, ses pixels sur ceux de l'écran (canvas-geo.js, placeCanvas).
  function placer() {
    if (!cellule) return
    const r = grilleEl.getBoundingClientRect()
    // Le bloc qui contient les canvas (#pose-plateau, positionné) : offsetLeft et offsetTop arrondiraient au pixel CSS.
    const contenant = (grilleEl.offsetParent ?? grilleEl.parentElement).getBoundingClientRect()
    // Un canvas, même immobile, coûte à chaque image à proportion de sa taille (le rendu logiciel le recopie : commit de 0,6 ms par
    // million de pixels sur le PC, sans ralentissement). Le repos ne déborde que de l'ombre portée des blocs ; les effets, des halos
    // de l'ombre de l'aperçu et des éclats, et en bas des moitiés de plaque qui tombent sous la dernière ligne.
    rect = { gauche: r.left, haut: r.top, dx: r.left - contenant.left, dy: r.top - contenant.top }
    placeRepos = poser(repos, { debord: DEBORD_REPOS })
    cleZone = ''
    placerEffets()
    reposSale = true
    reposTout = true
  }

  function poser(cv, options) {
    const p = { ...placeCanvas({ gauche: rect.gauche, haut: rect.haut, cellule, densite, colonnes, lignes, ...options }), gaucheGrille: rect.gauche, hautGrille: rect.haut }
    cv.style.left = `${rect.dx + p.gauche}px`
    cv.style.top = `${rect.dy + p.haut}px`
    cv.style.width = `${p.largeur}px`
    cv.style.height = `${p.hauteur}px`
    if (cv.width !== p.largeurDev) cv.width = p.largeurDev
    if (cv.height !== p.hauteurDev) cv.height = p.hauteurDev
    return p
  }

  // Le canvas des effets ne couvre que les cases qui bougent (ou toute la grille pendant l'aperçu) : il se reprend quand elles changent.
  function placerEffets() {
    zone = zoneEffets([...animees.values()], Boolean(ombre || bandes.lignes.length || bandes.colonnes.length), lignes, colonnes)
    const cle = zone ? `${zone.l0},${zone.c0},${zone.l1},${zone.c1}` : '-'
    if (cle === cleZone) return
    cleZone = cle
    effetsVides = false
    if (!zone) return
    place = poser(effets, { zone, debord: Math.max(margeSprite(cellule), Math.ceil(cellule * 0.8)), debordBas: Math.ceil(cellule * 1.5) })
  }

  function montrer() {
    if (montre) return planifier()
    placer()
    dessinerRepos()
    dessinerEffets()
    montre = true
    racine.classList.add('grille-dessinee')
  }

  function cacher() {
    montre = false
    racine.classList.remove('grille-dessinee')
    if (image) fenetre.cancelAnimationFrame(image)
    image = 0
  }

  // La planche du style, de la taille de case et de la densité en cours ; la grille du DOM reste en attendant.
  async function preparer() {
    const n = ++jeton
    const d = fenetre.devicePixelRatio || 1
    if (!voulu || !style || !cellule) {
      cacher()
      return
    }
    if (feuille && feuille.style === style && feuille.cellule === cellule && feuille.densite === d) {
      densite = d
      if (montre) placer()
      montrer()
      return
    }
    cacher()
    try {
      const p = await photographier({ doc, style, cellule, densite: d, couleurs: style === 'bois' ? [...couleurs, BOIS_NATUREL.valeur] : couleurs, morceaux: effetDuStyle(style).morceaux, variables: racine.style.cssText, colonnes, lignes })
      if (n !== jeton) return
      feuille = p
      densite = d
      montrer()
      surPret(p)
    } catch (e) {
      if (n !== jeton) return
      cacher()
      surErreur(e)
    }
  }

  // --- Dessin -------------------------------------------------------------------------------

  // Ce que le repos montre d'une case : la couleur de son bloc, '' pour une case libre ou une case dont l'effet (allumage,
  // effacement) se joue dans le canvas des effets. Le petit saut d'une pièce posée se joue par-dessus le bloc, qui reste au repos.
  function auRepos(l, c) {
    const a = animees.get(cle(l, c))
    return valeurs[l][c] === null || (a && a.genre !== 'pop') ? '' : valeurs[l][c]
  }

  // Le sprite du bloc de la case (l, c) : la variante de sa case pour un style qui en a (le Bois), sinon le bloc de sa couleur.
  const blocDe = (couleur, l, c) => cleBloc(couleur, (feuille?.variantes ?? 1) > 1 ? varianteDe(l, c) : 0)
  // La fonction sprite d'une case qui s'anime : les effets demandent « bloc:<couleur> », elle y met la variante de la case.
  const spriteDeCase = (l, c) => ((feuille?.variantes ?? 1) > 1
    ? (nom) => sprite(nom.startsWith('bloc:') && !nom.includes('~') ? cleBloc(nom.slice(5), varianteDe(l, c)) : nom)
    : sprite)

  function peindreCase(l, c) {
    const { x, y } = coin(l, c, placeRepos)
    peindre(cRepos, feuille.canvas, sprite('vide'), x, y)
    const v = auRepos(l, c)
    const s = v && sprite(blocDe(v, l, c))
    if (s) peindre(cRepos, feuille.canvas, s, x, y)
  }

  // Le repos ne redessine que les cases qui changent, avec leurs voisines sur la marge d'un sprite (ombres portées), dans l'ordre de
  // la grille : le navigateur ne repeint que ce qui a été tracé (une pose : quelques cases), au lieu des cent cases et de leurs blocs
  // à chaque changement (un commit de 40 à 60 ms par image, CPU ralenti x6). Au-delà de quelques cases, tout se redessine.
  function dessinerRepos() {
    reposSale = false
    const changees = []
    for (let l = 0; l < lignes; l++) for (let c = 0; c < colonnes; c++) if (reposTout || affiche[l][c] !== auRepos(l, c)) changees.push([l, c])
    if (!changees.length) return
    if (reposTout || changees.length > REPOS_PAR_CASE_MAX) {
      cRepos.clearRect(0, 0, repos.width, repos.height)
      for (let l = 0; l < lignes; l++) for (let c = 0; c < colonnes; c++) peindreCase(l, c)
    } else {
      const marge = sprite('vide').marge
      const cote = Math.ceil(cellule * densite)
      for (const [l, c] of changees) {
        const { x, y } = coin(l, c, placeRepos)
        cRepos.save()
        cRepos.beginPath()
        cRepos.rect(x - marge, y - marge, cote + 2 * marge, cote + 2 * marge)
        cRepos.clip()
        cRepos.clearRect(x - marge, y - marge, cote + 2 * marge, cote + 2 * marge)
        for (let vl = Math.max(0, l - 1); vl <= Math.min(lignes - 1, l + 1); vl++) {
          for (let vc = Math.max(0, c - 1); vc <= Math.min(colonnes - 1, c + 1); vc++) peindreCase(vl, vc)
        }
        cRepos.restore()
      }
    }
    for (let l = 0; l < lignes; l++) for (let c = 0; c < colonnes; c++) affiche[l][c] = auRepos(l, c)
    reposTout = false
  }

  // Une image du canvas des effets ; rend vrai si une animation n'est pas finie.
  function dessinerEffets() {
    if (effetsVides && !animees.size && !ombre && !bandes.lignes.length && !bandes.colonnes.length) return false
    placerEffets()
    cEffets.clearRect(0, 0, effets.width, effets.height)
    effets.style.visibility = ''
    const t = maintenant()
    const effet = effetDuStyle(style)
    let encore = false
    const apres = [] // ce qui se trace par-dessus toutes les cases (effet.efface le demande par c.apres)
    for (const [k, a] of animees) {
      const { x, y } = coin(a.ligne, a.col)
      const c = { ctx: cEffets, planche: feuille.canvas, sprite: spriteDeCase(a.ligne, a.col), couleur: a.couleur, x, y, cote: cellule * densite, densite, t: t - a.debut, duree: a.duree, position: a.position, cols: colonnes, vertical: a.vertical, ligne: a.ligne, col: a.col, graine: a.graine, apres }
      if (a.genre === 'pop') {
        if (pop(c)) encore = true
        else {
          animees.delete(k)
          encore = true // l'image suivante l'efface du canvas des effets
        }
      } else if (effet[a.genre](c)) encore = true
      else if (a.genre === 'efface') {
        // La case a fini de disparaître (BS98) : les effacements se chevauchent, la grille n'est plus remise à zéro entre deux.
        animees.delete(k)
        encore = true // l'image suivante l'efface du canvas des effets
      }
    }
    for (const trace of apres) trace()
    // Les bandes, les lignes puis les colonnes, puis l'ombre par-dessus : l'ordre des couches du DOM.
    for (const l of bandes.lignes) {
      const { x, y } = coin(l, 0)
      peindre(cEffets, feuille.canvas, sprite('bandeLigne'), x, y)
    }
    for (const c of bandes.colonnes) {
      const { x, y } = coin(0, c)
      peindre(cEffets, feuille.canvas, sprite('bandeColonne'), x, y)
    }
    if (ombre) {
      for (const o of ombre) {
        const { x, y } = coin(o.ligne, o.col)
        peindre(cEffets, feuille.canvas, sprite('ombre'), x, y)
        const s = sprite(blocDe(o.couleur, o.ligne, o.col))
        if (!s) continue
        cEffets.globalAlpha = OPACITE_OMBRE
        peindre(cEffets, feuille.canvas, s, x, y)
        cEffets.globalAlpha = 1
      }
    }
    effetsVides = !animees.size && !ombre && !bandes.lignes.length && !bandes.colonnes.length
    // Vide, il se cache : un canvas à l'écran coûte à chaque image, même immobile.
    if (effetsVides) effets.style.visibility = 'hidden'
    return encore
  }

  function pop(c) {
    const p = c.t / DUREE_POP_MS
    if (p >= 1) return false
    const s = c.sprite(`bloc:${c.couleur}`)
    if (!s) return false
    const e = EASE_OUT(Math.max(0, p))
    const echelle = 1.25 - 0.25 * e
    peindreEchelle(c.ctx, c.planche, s, c.x, c.y, c.cote, echelle)
    eclaircir(c.ctx, c.planche, s, c.x, c.y, 0.5 * (1 - e), c.cote, echelle)
    return true
  }

  function trame() {
    image = 0
    if (!montre || !feuille) return
    if (reposSale) dessinerRepos()
    if (dessinerEffets() || reposSale) planifier()
  }

  function planifier() {
    if (!image && montre) image = fenetre.requestAnimationFrame(trame)
  }

  // --- Ce que l'écran lui dit ----------------------------------------------------------------

  return {
    // Allume ou éteint la grille dessinée (la case d'essai des réglages).
    activer(oui) {
      voulu = Boolean(oui)
      preparer()
    },
    // Le canvas est-il à l'écran (planche prête) ? Sinon l'écran dessine dans le DOM.
    actif: () => montre,
    voulu: () => voulu,
    // Le style et la taille de case : une planche neuve si l'un d'eux ou la densité change, sinon le canvas se replace seulement
    // (preparer).
    regler(r) {
      style = r.style
      cellule = r.cellule
      preparer()
    },
    // La grille au repos : la valeur CSS de la couleur de chaque case, ou null. Efface les bandes, et toute animation sauf, avec
    // `garder` (BS98), celles des cases qui disparaissent encore (un effacement qui se joue pendant que la partie continue) : seule
    // celle d'une case reprise par un bloc neuf s'arrête, ce bloc se pose et fait son saut.
    grille(nouvelles, garder = false) {
      valeurs = nouvelles.map((r) => [...r])
      bandes = { lignes: [], colonnes: [] }
      if (garder) {
        for (const [k, a] of animees) {
          if (a.genre === 'pop' ? valeurs[a.ligne][a.col] === null : valeurs[a.ligne][a.col] !== null) animees.delete(k)
        }
      } else animees.clear()
      reposSale = true // seules les cases qui changent se redessinent (dessinerRepos)
      if (!animees.size) delete effets.dataset.etape
      planifier()
    },
    bandes(l, c) {
      bandes = { lignes: [...l], colonnes: [...c] }
      planifier()
    },
    ombre(cases) {
      ombre = cases?.length ? cases : null
      planifier()
    },
    // Les cases d'un coup qui s'allument ou s'effacent : [{ ligne, col, position, vertical, couleur }], comme sensEffacement les rend,
    // avec la couleur du bloc (BS98 : la grille a déjà pris son état d'après le coup quand l'étape suivante commence).
    marquer(marques, genre, duree = DUREE_DEFAUT_MS) {
      const debut = maintenant()
      if (genre === 'allume' || !apresAllume) coups++
      apresAllume = genre === 'allume'
      const graine = coups
      reposSale = true
      // L'étape en cours et son début, lisibles par les outils de mesure (tools/perf/pose-rendu-pose.mjs, CAPTURE) ; rien ne les lit en jeu.
      effets.dataset.etape = genre
      effets.dataset.debut = String(debut)
      for (const m of marques) {
        const couleur = m.couleur ?? animees.get(cle(m.ligne, m.col))?.couleur ?? valeurs[m.ligne][m.col]
        if (couleur === null) continue
        animees.set(cle(m.ligne, m.col), { genre, debut, duree, position: m.position, vertical: Boolean(m.vertical), couleur, ligne: m.ligne, col: m.col, graine })
      }
      planifier()
    },
    // Les cases d'une pièce posée : elles arrivent d'un petit saut.
    pop(cases) {
      const debut = maintenant()
      for (const { ligne, col } of cases) {
        const couleur = valeurs[ligne][col]
        if (couleur === null || animees.has(cle(ligne, col))) continue
        animees.set(cle(ligne, col), { genre: 'pop', debut, duree: DUREE_POP_MS, position: 0, vertical: false, couleur, ligne, col })
      }
      planifier()
    },
  }
}
