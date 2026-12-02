// Finir le tableau, et le bon sens des pièces (BS81) : aux niveaux 1 et 2, quand la grille réclame une pièce évidente (un domino pour finir une
// ligne, un L, un Z dans un sens précis), la main et la future main la donnent, dans le sens exact du creux, et le bonus changer la donne
// au premier changement, puis parcourt la liste des pièces utiles au lieu de tirer au hasard (constat du 02/12 : dix « changer » de suite
// sans le petit domino qui finissait le tableau).
//
// Les vérifications viennent de l'oracle de test.pose-oracle.js, indépendant du tirage : il essaie toutes les pièces du catalogue, dans toutes
// leurs orientations, à toutes leurs places, seules puis par deux.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  REGLAGES_EN_JEU,
  NIVEAU_MAX,
  FINIR,
  finirDuNiveau,
  CATALOGUE,
  depuisTexte,
  poser,
  supprimerPiece,
  changerPieces,
  reserveInitiale,
  grosCoups,
  piecesUtiles,
  choisirUtiles,
  finir,
  suitesQuiVident,
  finisseursUniques,
  videApres,
} from '../src/pose/index.js'
import { versMasques } from '../src/pose/masques.js'
import { suite as solveur, grilleDe } from './pose-verificateur.js'
import { suitesMinimales, videAvec, trouPour, meilleursCoups } from './pose-oracle.js'

const H = REGLAGES.lignes
const L = REGLAGES.colonnes
const DIM = { hauteur: H, largeur: L, plein: (1 << L) - 1 }
const FACILES = [1, 2]
const BLOCS = ['bloc.0', 'bloc.0', 'bloc.0']
const reserve = () => ({ ...reserveInitiale(), changer: 10, supprimer: 10 })

const ids = (liste) => liste.filter(Boolean).map((x) => x.id)
const grilleDeTexte = (dessin) => dessin.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
const masques = (dessin) => versMasques(grilleDeTexte(dessin))
const vide = '..........'
// Une rangée à qui il manque deux cases de suite, le reste de la grille vide : le domino couché la finit, et le tableau avec elle.
const LIGNE_A_FINIR = Array.from({ length: H }, (_, i) => (i === 4 ? '###..#####' : vide))
// Où poser une pièce pour son trou : le plus au centre que la grille permet.
const placeDe = (p) => [Math.min(3, H - p.hauteur), Math.min(3, L - p.largeur)]

test('la table FINIR : trois coups aux niveaux 1 et 2, rien au-dessus', () => {
  assert.equal(FINIR.length, NIVEAU_MAX)
  assert.deepEqual(FACILES.map(finirDuNiveau), [3, 3])
  for (let niveau = 3; niveau <= NIVEAU_MAX; niveau++) assert.equal(finirDuNiveau(niveau), 0, `niveau ${niveau}`)
})

// --- L'oracle -----------------------------------------------------------------------------------

test('l\'oracle : un trou fait pour une pièce n\'a qu\'une pièce qui le finisse, en un coup, dans chacune des 40 pièces et chaque sens', () => {
  assert.equal(CATALOGUE.length, 40)
  for (const p of CATALOGUE) {
    const [l, k] = placeDe(p)
    const r = suitesMinimales(trouPour(p.id, l, k), { coups: 1 })
    assert.equal(r.coups, 1, p.id)
    assert.deepEqual([...r.pieces], [p.id], p.id)
  }
})

test('l\'oracle : le domino couché finit la ligne, deux blocs ne la finissent pas (la colonne part avant la ligne), les deux blocs et le domino se jugent', () => {
  const r = suitesMinimales(trouPour('barre2.0', 3, 3), { coups: 2 })
  assert.deepEqual([...r.pieces], ['barre2.0'])
  assert.equal(videAvec(trouPour('barre2.0', 3, 3), ['bloc.0', 'bloc.0']), false)
  assert.equal(videAvec(trouPour('barre2.0', 3, 3), ['bloc.0', 'barre2.0']), true)
})

// --- La recherche du jeu contre l'oracle ------------------------------------------------------------

test('finisseursUniques et suitesQuiVident trouvent la pièce de l\'oracle, à sa place, pour chaque pièce du catalogue', () => {
  for (const p of CATALOGUE) {
    const [l, k] = placeDe(p)
    const rangees = masques(trouPour(p.id, l, k))
    assert.deepEqual(finisseursUniques(rangees, DIM, 1), [{ id: p.id, l, k }], p.id)
    const suites = suitesQuiVident(rangees, DIM, { niveau: 1, coups: 3 })
    assert.ok(suites.some((s) => s.poses.length === 1 && s.poses[0].id === p.id), p.id)
  }
})

test('finir : la meilleure suite est la plus courte ; une grille déjà vide, ou trop pleine, n\'a rien à finir', () => {
  const rangees = masques(LIGNE_A_FINIR)
  const liste = finir(rangees, DIM, { niveau: 1, main: [] })
  assert.ok(liste.length > 1)
  assert.deepEqual(liste[0].poses.map((x) => x.id), ['barre2.0'])
  assert.deepEqual(liste[0].neuves, ['barre2.0'])
  assert.ok(liste.every((s, i) => i === 0 || s.poses.length >= liste[i - 1].poses.length))
  // La main qui a le domino n'a rien de neuf à recevoir.
  assert.deepEqual(finir(rangees, DIM, { niveau: 1, main: ['barre2.0', 'bloc.0'] })[0].neuves, [])
  assert.deepEqual(suitesQuiVident(masques(Array(H).fill(vide)), DIM, { niveau: 1 }), [])
  const pleine = ['#.........', '#.########', '#..#######', '...#######', '..########', '..########', '..########', '.#########', '.#########', '.#########']
  assert.deepEqual(suitesQuiVident(masques(pleine), DIM, { niveau: 1, coups: 3 }), [])
})

test('finir : des suites qui vident la grille se rejouent bien sur la grille, dans l\'ordre, et la vident', () => {
  for (const dessin of [LIGNE_A_FINIR, trouPour('t.0', 3, 3), Array.from({ length: H }, (_, i) => (i === 4 ? '###..#####' : i === 7 ? '#.....####' : vide))]) {
    const rangees = masques(dessin)
    for (const s of finir(rangees, DIM, { niveau: 1, main: [] })) {
      assert.equal(videApres(rangees, s.poses.map(({ id, l, k }) => ({ id, l, k })), DIM), true, s.poses.map((x) => x.id).join('+'))
    }
  }
})

// --- Le bon sens : la main, la future main, le bonus changer ----------------------------------------

test('grosCoups : sur le trou de chaque pièce, la main donne cette pièce, à sa place, aux niveaux 1 et 2', () => {
  for (const niveau of FACILES) {
    for (const p of CATALOGUE) {
      const [l, k] = placeDe(p)
      const dessin = trouPour(p.id, l, k)
      const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: [], nombre: 3 })
      assert.ok(r, `${p.id}, niveau ${niveau}`)
      assert.ok(r.main.includes(p.id), `${p.id}, niveau ${niveau} : ${r.main}`)
      assert.deepEqual(r.imposees.map((x) => [x.id, x.l, x.k]), [[p.id, l, k]], `${p.id}, niveau ${niveau}`)
    }
  }
})

test('grosCoups : une main qui finit déjà le tableau ne change pas', () => {
  for (const niveau of FACILES) {
    assert.equal(grosCoups({ grille: grilleDeTexte(LIGNE_A_FINIR), niveau, main: ['barre2.0', 'carre3.0', 'barre5.0'] }), null, `niveau ${niveau}`)
    assert.equal(grosCoups({ grille: grilleDeTexte(LIGNE_A_FINIR), niveau, main: ['bloc.0', 'carre3.0', 'barre3.0'] })?.main.includes('barre2.0'), true, `niveau ${niveau}`)
    // Deux blocs finissent aussi la ligne (en deux coups) : la main qui les a n'a rien à changer.
    assert.equal(grosCoups({ grille: grilleDeTexte(LIGNE_A_FINIR), niveau, main: ['bloc.0', 'bloc.0', 'carre3.0'] }), null, `niveau ${niveau}`)
  }
})

test('niveau 3 et plus : rien ne cherche à finir le tableau (rien ne change aux autres niveaux)', () => {
  for (let niveau = 3; niveau <= NIVEAU_MAX; niveau++) {
    assert.deepEqual(piecesUtiles({ grille: grilleDeTexte(LIGNE_A_FINIR), niveau }).filter((x) => x.raison === 'finir'), [], `niveau ${niveau}`)
  }
})

test('le bonus changer donne, dès le premier changement, la pièce qui finit le tableau dans son sens, pour chaque pièce du catalogue', () => {
  for (const niveau of FACILES) {
    for (const p of CATALOGUE) {
      const [l, k] = placeDe(p)
      const dessin = trouPour(p.id, l, k)
      for (const graine of [1, 2]) {
        const e = depuisTexte({ rangees: dessin, enCours: BLOCS, suivantes: BLOCS, niveau, graine, reserve: reserve(), reglages: REGLAGES_EN_JEU })
        const c = changerPieces(e)
        const main = ids(c.enCours)
        assert.ok(main.includes(p.id), `${p.id}, niveau ${niveau}, graine ${graine} : ${main}`)
        // La pièce de l'oracle est celle-là, et la main avec l'aperçu se pose en entier.
        assert.ok(videAvec(dessin, [p.id]), `${p.id} vide bien le tableau`)
        assert.ok(solveur(grilleDe(c), [main, ids(c.suivantes)]), `${p.id}, niveau ${niveau}, graine ${graine} : la main puis l'aperçu se posent`)
      }
    }
  }
})

test('le petit domino : le premier « changer » le donne, et dix changements de suite ne tournent jamais sans lui', () => {
  for (const niveau of FACILES) {
    for (const graine of [1, 2, 3]) {
      let e = depuisTexte({ rangees: LIGNE_A_FINIR, enCours: BLOCS, suivantes: BLOCS, niveau, graine, reserve: reserve(), reglages: REGLAGES_EN_JEU })
      let avecDomino = 0
      for (let i = 0; i < 10; i++) {
        e = changerPieces(e)
        const main = ids(e.enCours)
        if (i === 0) assert.ok(main.includes('barre2.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
        if (main.includes('barre2.0') || ids(e.suivantes).includes('barre2.0')) avecDomino++
        assert.ok(solveur(grilleDe(e), [main, ids(e.suivantes)]), `niveau ${niveau}, graine ${graine}, changement ${i + 1} : la main puis l'aperçu se posent`)
        assert.equal(videApres(versMasques(e.grille), e.scenario.suite, DIM), true)
      }
      // La liste parcourue, elle reprend au début : le domino revient.
      assert.ok(avecDomino >= 2, `niveau ${niveau}, graine ${graine} : le domino ${avecDomino} fois sur 10`)
    }
  }
})

// La capture du 28/11 : lignes 3 à 10 pleines sauf la dernière colonne.
const CAPTURE = ['..........', '..........', ...Array(8).fill('#########.')]

test('les changements qui se suivent sur la même grille parcourent la liste des pièces utiles, de la meilleure à la moins bonne', () => {
  for (const niveau of FACILES) {
    const grille = grilleDeTexte(CAPTURE)
    const liste = piecesUtiles({ grille, niveau, nombre: 3 }).map((x) => x.id)
    assert.ok(new Set(liste).size >= 12, `niveau ${niveau} : ${new Set(liste).size} pièces utiles`)
    let e = depuisTexte({ rangees: CAPTURE, enCours: BLOCS, suivantes: BLOCS, niveau, graine: 5, reserve: reserve(), reglages: REGLAGES_EN_JEU })
    const donnees = []
    for (let i = 0; i < 2; i++) {
      e = changerPieces(e)
      donnees.push([...ids(e.enCours), ...ids(e.suivantes)])
    }
    // La meilleure pièce vient la première fois ; la seconde fois, aucune de celles déjà données (tant que la liste en a d'autres).
    assert.ok(donnees[0].includes(liste[0]), `niveau ${niveau} : ${donnees[0]} sans ${liste[0]}`)
    for (const id of donnees[1]) assert.ok(!donnees[0].includes(id), `niveau ${niveau} : ${id} redonnée`)
    const rang = (id) => liste.indexOf(id)
    assert.ok(Math.min(...donnees[1].map(rang)) > Math.min(...donnees[0].map(rang)), `niveau ${niveau} : la liste avance`)
    for (const id of donnees[1]) assert.ok(liste.includes(id), `niveau ${niveau} : ${id} est utile`)
  }
})

test('les changements repartent du début de la liste quand la grille change', () => {
  for (const niveau of FACILES) {
    let e = depuisTexte({ rangees: LIGNE_A_FINIR, enCours: BLOCS, suivantes: BLOCS, niveau, graine: 1, reserve: reserve(), reglages: REGLAGES_EN_JEU })
    e = changerPieces(e)
    assert.ok(e.proposees.ids.length >= 3, 'ce qui a été donné est retenu')
    // Un bloc posé dans le trou change la grille : il manque une case, le bloc la finit, au premier changement.
    const apres = poser(depuisTexte({ rangees: LIGNE_A_FINIR, enCours: BLOCS, suivantes: BLOCS, niveau, graine: 1, reserve: reserve(), reglages: REGLAGES_EN_JEU }), 0, 4, 3)
    const encore = changerPieces(apres)
    assert.ok(ids(encore.enCours).includes('bloc.0'), `niveau ${niveau} : ${ids(encore.enCours)}`)
    // Une grille vide n'a pas de pièce utile : le scénario donne la main, comme avant.
    const neuve = changerPieces(depuisTexte({ rangees: Array(H).fill(vide), enCours: BLOCS, suivantes: BLOCS, niveau, graine: 2, reserve: reserve(), reglages: REGLAGES_EN_JEU }))
    assert.equal(ids(neuve.enCours).length, 3)
  }
})

test('choisirUtiles : les pièces rendues se posent toutes, n\'écartent que les pièces dites, et reprennent au début une fois la liste parcourue', () => {
  const grille = grilleDeTexte(LIGNE_A_FINIR)
  const premier = choisirUtiles({ grille, niveau: 1, nombre: 6, nMain: 3 })
  assert.equal(premier.ids.length, 6)
  assert.equal(premier.ids[0] === 'barre2.0' || premier.ids.slice(0, 3).includes('barre2.0'), true)
  assert.equal(premier.recommence, false)
  const suivant = choisirUtiles({ grille, niveau: 1, nombre: 6, nMain: 3, deja: premier.ids })
  for (const id of suivant.ids) assert.ok(!premier.ids.includes(id), `${id} redonnée`)
  // Tout est déjà proposé : la liste reprend au début.
  const toutes = piecesUtiles({ grille, niveau: 1 }).map((x) => x.id)
  const reprise = choisirUtiles({ grille, niveau: 1, nombre: 6, nMain: 3, deja: toutes })
  assert.equal(reprise.recommence, true)
  assert.equal(reprise.ids.length, 6)
  assert.ok(reprise.ids.includes('barre2.0'))
  // exclus : une pièce écartée n'est jamais donnée.
  const sans = choisirUtiles({ grille, niveau: 1, nombre: 6, nMain: 3, exclus: ['barre2.0'] })
  assert.ok(!sans.ids.includes('barre2.0'))
})

test('une future main neuve donne ce que la grille réclame : la pièce qui finit le tableau après la main, à chaque niveau où elle se joue', () => {
  // Il manque trois cases à la rangée : le domino se pose dedans, il en manque une, que le bloc finit. La main qui arrive est l'aperçu annoncé,
  // la nouvelle future main a le bloc.
  const dessin = Array.from({ length: H }, (_, i) => (i === 4 ? '###...####' : vide))
  for (const niveau of FACILES) {
    for (const graine of [1, 2, 3, 4]) {
      const e = depuisTexte({ rangees: dessin, enCours: ['barre2.0', null, null], suivantes: ['carre2.0', 'barre3.0', 'carre2.0'], niveau, graine, reglages: REGLAGES_EN_JEU })
      const apres = poser(e, 0, 4, 3)
      assert.equal(apres.dernierCoup.nouveauTour, true)
      assert.deepEqual(ids(apres.enCours), ['carre2.0', 'barre3.0', 'carre2.0'], 'la main annoncée arrive telle quelle')
      assert.ok(ids(apres.suivantes).includes('bloc.0'), `niveau ${niveau}, graine ${graine} : ${ids(apres.suivantes)}`)
    }
  }
})

test('« supprimer » les six pièces : la main neuve donne la pièce qui finit le tableau', () => {
  const GROS = ['carre3.0', 'carre3.0', 'carre3.0']
  for (const niveau of FACILES) {
    for (const graine of [1, 2, 3]) {
      let e = depuisTexte({ rangees: LIGNE_A_FINIR, enCours: GROS, suivantes: GROS, niveau, graine, reserve: reserve(), reglages: REGLAGES_EN_JEU })
      // La future main vidée est remplie aussitôt sur la grille du moment : le domino y est, avec la main de trois carrés en main.
      for (const i of [3, 4, 5]) e = supprimerPiece(e, i)
      assert.ok(ids(e.suivantes).includes('barre2.0'), `niveau ${niveau}, graine ${graine} : ${ids(e.suivantes)}`)
      for (const i of [0, 1, 2]) e = supprimerPiece(e, i)
      assert.equal(e.dernierBonus.nouveauTour, true)
      assert.ok(ids(e.enCours).includes('barre2.0'), `niveau ${niveau}, graine ${graine} : ${ids(e.enCours)}`)
      assert.ok(solveur(grilleDe(e), [ids(e.enCours), ids(e.suivantes)]), `niveau ${niveau}, graine ${graine} : se pose`)
    }
  }
})

// --- Les points : les pièces du plus gros coup -------------------------------------------------------

test('les pièces utiles pour les points : le plus gros coup de la grille est dans les premières, d\'après l\'oracle', () => {
  // Les colonnes 3 à 9 partent d'un coup par la rangée du haut (la capture du 29/11) : le coup le plus gros est une barre de 5 couchée.
  const dessin = ['#.........', '#.########', '#..#######', '...#######', '..########', '..########', '..########', '.#########', '.#########', '.#########']
  const grille = grilleDeTexte(dessin)
  for (const niveau of FACILES) {
    const liste = piecesUtiles({ grille, niveau })
    const meilleur = meilleursCoups(dessin, liste.map((x) => x.id))
    assert.ok(meilleur.points > 0)
    // La pièce du meilleur coup (parmi celles de la liste) est parmi les cinq premières.
    assert.ok(liste.slice(0, 5).some((x) => x.id === meilleur.id), `niveau ${niveau} : ${meilleur.id} dans ${liste.slice(0, 5).map((x) => x.id)}`)
  }
})

test('la barre de 6 est donnée quand elle seule finit le tableau (niveaux 1 et 2), jamais plus haut', () => {
  const dessin = trouPour('barre6.0', 3, 3)
  for (const niveau of FACILES) {
    const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: BLOCS })
    assert.ok(r.main.includes('barre6.0'), `niveau ${niveau} : ${r.main}`)
  }
  for (const niveau of [3, 4, 10]) {
    const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: BLOCS })
    for (const id of r ? r.main : []) assert.ok(!id.startsWith('barre6'), `niveau ${niveau} : ${r.main}`)
  }
})
