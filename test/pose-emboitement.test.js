// Ce qui manque à la grille, et les pièces qui le remplissent (BS71) : aux niveaux faciles la main qui arrive (et la main neuve du
// bonus changer) contient les pièces qui finissent la grille, dans le sens que la grille demande : la barre qui comble ce qu'il
// manque à une ligne, les pièces d'un plan qui efface plusieurs lignes d'un coup, la pièce qui épouse un creux (barre debout dans
// un puits, T ou Z dans une poche de leur forme).
//
// Les quatre cas viennent des captures du joueur du 29/11 (score de 144 797 à 155 667) : voir BS71. Les vérifications sont
// indépendantes du tirage : `effaceSuite` rejoue les poses sur des booléens (pose-verificateur.js : poserV), le solveur dit si la main se pose.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  REGLAGES,
  NIVEAU_MIN,
  NIVEAU_MAX,
  NIVEAU_DIFFICILE,
  GROS_COUPS,
  PLANS,
  EMBOITEMENTS,
  planDuNiveau,
  emboitementDuNiveau,
  grosCoupDuNiveau,
  CATALOGUE,
  depuisTexte,
  poser,
  changerPieces,
  reserveInitiale,
  videApres,
  plans,
  coupsSimples,
  emboitements,
} from '../src/pose/index.js'
import { grosCoups } from '../src/pose/scenario.js'
import { NIVEAU_APERCU_JOUABLE, finirDuNiveau } from '../src/pose/niveaux.js'
import { PLANS_PAR_BANDE } from '../src/pose/emboitement.js'
import { versMasques } from '../src/pose/masques.js'
import { suite as solveur, grilleDe, poserV } from './pose-verificateur.js'
import { videAvec } from './pose-oracle.js'

const H = REGLAGES.lignes
const L = REGLAGES.colonnes
const DIM = { hauteur: H, largeur: L, plein: (1 << L) - 1 }
const NIVEAUX = Array.from({ length: NIVEAU_MAX - NIVEAU_MIN + 1 }, (_, i) => NIVEAU_MIN + i)
const FACILES = NIVEAUX.filter((n) => n < NIVEAU_DIFFICILE)
// Les niveaux où une seule ligne presque pleine est déjà un coup qu'on offre.
const UNE_LIGNE = NIVEAUX.filter((n) => grosCoupDuNiveau(n) <= 1)

const grilleDeTexte = (dessin) => dessin.map((r) => [...r].map((v) => (v === '#' ? 'x' : null)))
const booleens = (dessin) => dessin.map((r) => [...r].map((v) => v === '#'))
const ids = (liste) => liste.filter(Boolean).map((x) => x.id)
const masques = (dessin) => versMasques(grilleDeTexte(dessin))

// Une grille de texte à partir de rectangles [ligne1, ligne2, col1, col2] (de 1 à 10) : pleine sauf eux, ou vide sauf eux.
function pleineSauf(...creux) {
  const g = Array.from({ length: H }, () => Array(L).fill('#'))
  for (const [l1, l2, c1, c2] of creux) for (let l = l1; l <= l2; l++) for (let c = c1; c <= c2; c++) g[l - 1][c - 1] = '.'
  return g.map((r) => r.join(''))
}
const videSauf = (...pleins) => {
  const g = Array.from({ length: H }, () => Array(L).fill('.'))
  for (const [l1, l2, c1, c2] of pleins) for (let l = l1; l <= l2; l++) for (let c = c1; c <= c2; c++) g[l - 1][c - 1] = '#'
  return g.map((r) => r.join(''))
}

// Les lignes et colonnes effacées en posant ces pièces dans cet ordre, aux places dites, sur des booléens ; null si l'une ne tient pas.
function effaceSuite(dessin, poses) {
  let g = booleens(dessin)
  let total = 0
  for (const { id, l, k } of poses) {
    const apres = poserV(g, id, l, k)
    if (!apres) return null
    const avant = g.map((r) => [...r])
    for (const c of CATALOGUE.find((p) => p.id === id).cases) avant[l + c.ligne][k + c.col] = true
    total += avant.filter((r) => r.every(Boolean)).length + avant[0].filter((_, j) => avant.every((r) => r[j])).length
    g = apres
  }
  return total
}

// --- Les quatre cas du joueur ----------------------------------------------------------------

// 18 h 08 : seule la 4e rangée porte 5 cases (colonnes 1 à 4 et 10) ; il manque exactement une barre de 5 couchée.
const CAS1 = videSauf([4, 4, 1, 4], [4, 4, 10, 10])
// 18 h 12 : grille pleine à gauche, trou en escalier à droite.
const CAS2 = pleineSauf([1, 1, 9, 10], [2, 4, 8, 10], [5, 6, 7, 10], [7, 9, 9, 10], [10, 10, 1, 10])
// 18 h 15 : une bande de 2 de large sur 7 de haut, un rectangle de 4 sur 2, la rangée du bas à moitié.
const CAS3 = pleineSauf([1, 7, 9, 10], [8, 9, 7, 10], [10, 10, 1, 6])
// 18 h 17 : deux puits d'une case de large sur 8 de haut, des cases isolées dans la colonne 4.
const CAS4 = pleineSauf([1, 2, 1, 10], [3, 10, 1, 1], [3, 10, 3, 3], [3, 3, 2, 2], [3, 5, 4, 4], [8, 8, 4, 4])

const PAUVRE = ['bloc.0', 'carre2.0', 'barre2.0']
// Les bandes de lignes (ou de colonnes) consécutives d'une grille : un plan de 2 ou 3 pièces en garde au plus PLANS_PAR_BANDE chacune.
const BANDES = (H * (H + 1)) / 2 + (L * (L + 1)) / 2
const BLOCS = ['bloc.0', 'bloc.0', 'bloc.0']

test('les quatre captures sont bien celles décrites (les grilles du test)', () => {
  assert.equal(CAS1[3], '####.....#')
  assert.equal(CAS1.filter((r) => r.includes('#')).length, 1)
  assert.equal(CAS2[9], '..........')
  assert.equal(CAS3[0], '########..')
  assert.equal(CAS3[9], '......####')
  assert.equal(CAS4[0], '..........')
  assert.equal(CAS4[2], '....######')
})

test('cas 1 : il manque cinq cases à une ligne, la main reçoit la barre de 5 couchée, aux niveaux où une ligne compte', () => {
  const g = grilleDeTexte(CAS1)
  assert.ok(UNE_LIGNE.includes(1))
  for (const niveau of UNE_LIGNE) {
    const r = grosCoups({ grille: g, niveau, main: PAUVRE })
    assert.ok(r, `niveau ${niveau}`)
    assert.ok(r.main.includes('barre5.0'), `niveau ${niveau} : ${r.main}`)
    assert.equal(r.imposees[0].id, 'barre5.0')
    assert.equal(effaceSuite(CAS1, r.imposees), 1)
  }
  // Plus haut, une ligne n'est plus un coup qu'on offre (BS67).
  for (const niveau of NIVEAUX.filter((n) => !UNE_LIGNE.includes(n))) assert.equal(grosCoups({ grille: g, niveau, main: PAUVRE }), null, `niveau ${niveau}`)
})

test('cas 1, dans le moteur : le bonus changer, répété, donne la barre de 5 couchée à chaque fois', () => {
  const reserve = { ...reserveInitiale(), changer: 5 }
  for (const niveau of UNE_LIGNE) {
    for (let graine = 1; graine <= 12; graine++) {
      const e = depuisTexte({ rangees: CAS1, enCours: BLOCS, suivantes: BLOCS, niveau, graine, reserve })
      const c = changerPieces(e)
      const main = ids(c.enCours)
      assert.ok(main.includes('barre5.0'), `niveau ${niveau}, graine ${graine} : ${main}`)
      assert.ok(solveur(grilleDe(c), [main, ids(c.suivantes)]), `niveau ${niveau}, graine ${graine} : la main puis l'aperçu se posent`)
      assert.equal(videApres(versMasques(c.grille), c.scenario.suite, DIM), true)
    }
  }
})

// Aux niveaux 1 et 2 (BS79), l'aperçu annoncé arrive tel quel.
test('cas 1, dans le moteur : à la fin du tour, la main qui arrive est celle qui finit la ligne, pas l\'aperçu annoncé (niveaux 3 et plus)', () => {
  for (const niveau of UNE_LIGNE.filter((n) => n > NIVEAU_APERCU_JOUABLE)) {
    const e = depuisTexte({ rangees: CAS1, enCours: ['bloc.0', null, null], suivantes: PAUVRE, niveau, graine: 3 })
    const apres = poser(e, 0, 0, 0)
    assert.equal(apres.dernierCoup.nouveauTour, true)
    assert.ok(ids(apres.enCours).includes('barre5.0'), `niveau ${niveau} : ${ids(apres.enCours)}`)
  }
})

// Pour les trois autres cas : la main imposée, rejouée dans l'ordre sur des booléens, efface plusieurs lignes ; elle se pose en
// entier (le sens de chaque pièce est celui que la grille demande : elle a sa place dans le plan).
const AUTRES = [
  { nom: 'cas 2 (l\'escalier)', dessin: CAS2, minimum: 5 },
  { nom: 'cas 3 (la bande de 7 de haut)', dessin: CAS3, minimum: 7 },
  { nom: 'cas 4 (les puits)', dessin: CAS4, minimum: 5 },
]

for (const { nom, dessin, minimum } of AUTRES) {
  test(`${nom} : la main efface au moins ${minimum} lignes et colonnes en suivant le plan, et se pose en entier, aux niveaux 1 à 3`, () => {
    const g = grilleDeTexte(dessin)
    for (const niveau of [1, 2, 3]) {
      const r = grosCoups({ grille: g, niveau, main: [], nombre: 3 })
      assert.ok(r, `niveau ${niveau}`)
      assert.ok(r.main.length >= 2 && r.main.length <= 3, `niveau ${niveau} : ${r.main}`)
      const effaces = effaceSuite(dessin, r.imposees.filter((x) => !x.emboitement))
      assert.ok(effaces !== null && effaces >= minimum, `niveau ${niveau} : ${r.main} efface ${effaces}`)
      assert.ok(solveur(booleens(dessin), [r.main]), `niveau ${niveau} : ${r.main} se pose`)
    }
  })

  test(`${nom}, dans le moteur : le bonus changer donne, à chaque essai, les pièces du plan, et la main se pose en entier`, () => {
    const reserve = { ...reserveInitiale(), changer: 5 }
    for (const niveau of [1, 2]) {
      const plan = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: [], nombre: 3 }).imposees.map((x) => x.id)
      for (let graine = 1; graine <= 10; graine++) {
        const e = depuisTexte({ rangees: dessin, enCours: BLOCS, suivantes: BLOCS, niveau, graine, reserve })
        const c = changerPieces(e)
        const main = ids(c.enCours)
        assert.ok(solveur(grilleDe(c), [main, ids(c.suivantes)]), `niveau ${niveau}, graine ${graine}`)
        // Chaque pièce du plan est dans la main (le scénario place la main à sa façon, le joueur suit le plan s'il le voit).
        const reste = [...main]
        for (const id of plan) {
          const i = reste.indexOf(id)
          assert.ok(i >= 0, `niveau ${niveau}, graine ${graine} : ${id} manque à ${main}`)
          reste.splice(i, 1)
        }
        assert.equal(videApres(versMasques(c.grille), c.scenario.suite, DIM), true)
      }
    }
  })
}

test('cas 3 simplifié : cinq lignes à qui il manque deux colonnes, deux barres de 5 debout les effacent d\'un coup', () => {
  // Cinq lignes pleines sauf les deux dernières colonnes, au-dessous une grille vide.
  const dessin = [...Array(5).fill('########..'), ...Array(5).fill('..........')]
  // Aux niveaux 1 et 2 (BS81) la main finit le tableau : le rectangle debout (trois lignes) puis le carré de 2 de la main (les deux autres)
  // le vident en deux coups avec une seule pièce de plus, ce que deux barres de 5 ne font pas (elles demandent deux pièces).
  for (const niveau of FACILES.filter((n) => finirDuNiveau(n) > 0)) {
    const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: PAUVRE })
    assert.ok(r, `niveau ${niveau}`)
    assert.deepEqual(r.imposees.map((x) => x.id), ['rectangle.1'], `niveau ${niveau}`)
    assert.ok(videAvec(dessin, r.main), `niveau ${niveau} : la main vide la grille`)
  }
  for (const niveau of FACILES.filter((n) => planDuNiveau(n) >= 2 && finirDuNiveau(n) === 0)) {
    const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: PAUVRE })
    assert.ok(r, `niveau ${niveau}`)
    assert.deepEqual(r.imposees.slice(0, 2).map((x) => x.id), ['barre5.1', 'barre5.1'], `niveau ${niveau}`)
    assert.equal(r.imposees[0].effaces, 0)
    assert.equal(r.imposees[1].effaces, 5, 'la seconde barre efface les cinq lignes d\'un coup')
    assert.equal(effaceSuite(dessin, r.imposees.slice(0, 2)), 5)
  }
})

test('un puits : la barre debout y entre, jamais couchée ; le sens de la pièce suit la grille', () => {
  // Un puits de 8 de haut dans la colonne 1 : le haut de la grille est vide, le reste plein sauf la colonne 1.
  const dessin = [...Array(2).fill('..........'), ...Array(8).fill('.#########')]
  const liste = emboitements(masques(dessin), DIM)
  const fond = liste.find((e) => e.id === 'barre5.1')
  assert.deepEqual([fond.l, fond.k, fond.ouverts], [5, 0, 1], 'la barre de 5 debout au fond du puits, le haut seul ouvert')
  for (const e of liste) {
    assert.ok(e.ouverts <= 1)
    if (e.id.startsWith('barre')) assert.ok(e.id.endsWith('.1'), `${e.id} couchée dans un puits`)
  }
})

// --- Les emboîtements : la pièce qui épouse un creux ---------------------------------------------

// Un creux enclos dans le coin haut gauche d'une grille vide : le rectangle qui entoure la pièce, une rangée et une colonne de plus,
// est plein, sauf les cases de la pièce. Aucune ligne ni colonne n'est presque pleine : rien à effacer, seul le creux reste.
function poche(id) {
  const p = CATALOGUE.find((x) => x.id === id)
  const g = Array.from({ length: H }, () => Array(L).fill('.'))
  for (let i = 0; i <= p.hauteur; i++) for (let j = 0; j <= p.largeur; j++) g[i][j] = '#'
  for (const c of p.cases) g[c.ligne][c.col] = '.'
  return g.map((r) => r.join(''))
}

test('une pièce de trois cases ou plus qui bouche exactement une poche est un emboîtement, dans son sens', () => {
  const ESSAIS = CATALOGUE.filter((p) => p.cases.length >= 3 && p.cases.length <= 5 && p.hauteur <= 3 && p.largeur <= 3)
  assert.ok(ESSAIS.some((p) => p.forme === 't') && ESSAIS.some((p) => p.forme === 'z') && ESSAIS.some((p) => p.forme === 's'))
  for (const p of ESSAIS) {
    const trouvee = emboitements(masques(poche(p.id)), DIM).find((e) => e.id === p.id)
    assert.ok(trouvee, `${p.id} dans sa poche`)
    assert.equal(trouvee.ouverts, 0)
    assert.deepEqual([trouvee.l, trouvee.k], [0, 0])
  }
})

test('la main reçoit la pièce qui épouse la poche (T, Z, S, L...) aux niveaux faciles, et rien aux niveaux difficiles', () => {
  for (const forme of ['t', 'z', 's', 'l', 'j', 'coin']) {
    for (const p of CATALOGUE.filter((x) => x.forme === forme)) {
      const dessin = poche(p.id)
      for (const niveau of NIVEAUX) {
        const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: PAUVRE })
        if (emboitementDuNiveau(niveau) > 0) {
          assert.ok(r, `${p.id}, niveau ${niveau}`)
          assert.ok(r.main.includes(p.id), `${p.id}, niveau ${niveau} : ${r.main}`)
          assert.ok(solveur(booleens(dessin), [r.main]), `${p.id}, niveau ${niveau}`)
        } else {
          assert.equal(r, null, `${p.id}, niveau ${niveau}`)
        }
      }
    }
  }
})

test('une main qui a déjà la pièce de la poche ne change pas', () => {
  const t = CATALOGUE.find((p) => p.forme === 't')
  const dessin = poche(t.id)
  for (const niveau of FACILES.filter((n) => finirDuNiveau(n) === 0)) assert.equal(grosCoups({ grille: grilleDeTexte(dessin), niveau, main: [t.id, 'bloc.0', 'carre2.0'] }), null, `niveau ${niveau}`)
  // Aux niveaux 1 et 2 (BS81) la poche et les trois lignes du haut se finissent en trois coups avec la pièce de la poche : la main la garde
  // et reçoit les deux carrés de 3 qui vident le tableau.
  for (const niveau of FACILES.filter((n) => finirDuNiveau(n) > 0)) {
    const r = grosCoups({ grille: grilleDeTexte(dessin), niveau, main: [t.id, 'bloc.0', 'carre2.0'] })
    assert.ok(r.main.includes(t.id), `niveau ${niveau} : ${r.main}`)
    assert.ok(videAvec(dessin, r.main), `niveau ${niveau} : ${r.main} vide la grille`)
  }
})

test('les trous d\'une ou deux cases ne sont pas des emboîtements : la main ne se remplit pas de petites pièces', () => {
  const un = poche('bloc.0')
  assert.deepEqual(emboitements(masques(un), DIM), [])
  const deux = poche('barre2.0')
  assert.deepEqual(emboitements(masques(deux), DIM), [])
  for (const niveau of NIVEAUX) assert.equal(grosCoups({ grille: grilleDeTexte(un), niveau, main: PAUVRE }), null, `niveau ${niveau}`)
})

// --- Les plans -----------------------------------------------------------------------------

test('un plan comble exactement ce qui manque à une bande presque pleine et l\'efface ; chaque plan se joue en entier', () => {
  for (const [nom, dessin] of [['cas 2', CAS2], ['cas 3', CAS3], ['cas 4', CAS4], ['cas 1', CAS1]]) {
    const liste = plans(masques(dessin), DIM, 3, 1)
    for (const plan of liste) {
      assert.ok(plan.poses.length >= 2 && plan.poses.length <= 3, nom)
      const effaces = effaceSuite(dessin, plan.poses)
      assert.equal(effaces, plan.effaces, `${nom} : ${plan.poses.map((x) => x.id)}`)
      assert.ok(plan.effaces >= 1)
    }
    assert.ok(liste.length <= BANDES * (REGLAGES.piecesParTour - 1) * PLANS_PAR_BANDE, `${nom} : un nombre borné de plans`)
  }
})

test('une grille presque vide n\'a ni plan ni coup : rien ne manque encore', () => {
  assert.deepEqual(plans(masques(Array(H).fill('.'.repeat(L))), DIM, 3, 1), [])
  assert.deepEqual(coupsSimples(masques(Array(H).fill('.'.repeat(L))), DIM, 1), [])
  assert.deepEqual(plans(masques(videSauf([5, 5, 1, 2])), DIM, 3, 1), [])
})

test('un plan d\'une pièce seule n\'est pas un plan : c\'est le gros coup (coupsSimples)', () => {
  assert.deepEqual(plans(masques(CAS3), DIM, 1, 1), [])
  assert.ok(coupsSimples(masques(CAS3), DIM, 1).length > 0)
})

// --- Les niveaux ---------------------------------------------------------------------------

test('les aides baissent d\'un niveau au suivant, et dès le niveau 6 la main redevient celle de BS67', () => {
  assert.equal(PLANS.length, NIVEAU_MAX - NIVEAU_MIN + 1)
  assert.equal(EMBOITEMENTS.length, NIVEAU_MAX - NIVEAU_MIN + 1)
  for (let i = 1; i < PLANS.length; i++) {
    assert.ok(PLANS[i] <= PLANS[i - 1], `plans, niveau ${i + 1}`)
    assert.ok(EMBOITEMENTS[i] <= EMBOITEMENTS[i - 1], `emboîtements, niveau ${i + 1}`)
    assert.ok(GROS_COUPS[i] >= GROS_COUPS[i - 1], `seuil, niveau ${i + 1}`)
  }
  assert.ok(PLANS[0] >= 2 && PLANS[0] <= REGLAGES.piecesParTour)
  assert.ok(EMBOITEMENTS[0] >= 1)
  for (const niveau of NIVEAUX.filter((n) => n >= NIVEAU_DIFFICILE)) {
    assert.equal(planDuNiveau(niveau), 1, `niveau ${niveau}`)
    assert.equal(emboitementDuNiveau(niveau), 0, `niveau ${niveau}`)
    assert.ok(grosCoupDuNiveau(niveau) >= 3, `niveau ${niveau}`)
  }
})
