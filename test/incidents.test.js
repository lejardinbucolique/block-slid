import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CLE_INCIDENTS,
  CLE_SESSION,
  INCIDENTS_MAX,
  BATTEMENT_MS,
  lireIncidents,
  noterIncident,
  viderIncidents,
  installerGarde,
  suivreSession,
  dire,
  resumeIncidents,
  detailIncidents,
  noterGeste,
  calculer,
  resumeFaits,
  heureLocale,
  oublierFaits,
  CALCUL_LENT_MS,
} from '../src/ui/incidents.js'
import { taillePoints, TAILLE_POINTS_MAX } from '../src/pose/index.js'

const stockageFaux = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }
}
const ecoutesFaux = () => {
  const e = {}
  return { addEventListener: (t, f) => (e[t] ??= []).push(f), emettre: (t, x = {}) => (e[t] || []).forEach((f) => f(x)), e }
}
const horloge = (...heures) => { let i = 0; return () => new Date(heures[Math.min(i++, heures.length - 1)]) }
const sansConsole = (f) => { const w = console.warn; console.warn = () => {}; try { return f() } finally { console.warn = w } }

test('un incident noté garde son heure, son type et son détail', () => {
  const s = stockageFaux()
  sansConsole(() => noterIncident(s, 'erreur', 'boum', () => new Date('2026-12-04T10:00:00Z')))
  assert.deepEqual(lireIncidents(s), [{ heure: '2026-12-04T10:00:00.000Z', type: 'erreur', detail: 'boum' }])
})

test('seuls les derniers incidents restent, et un détail trop long est coupé', () => {
  const s = stockageFaux()
  sansConsole(() => {
    for (let i = 0; i < INCIDENTS_MAX + 5; i++) noterIncident(s, 'erreur', `n${i}`)
    noterIncident(s, 'erreur', 'x'.repeat(5000))
  })
  const liste = lireIncidents(s)
  assert.equal(liste.length, INCIDENTS_MAX)
  assert.equal(liste.at(-1).detail.length, 600)
  assert.equal(liste[0].detail, 'n6')
})

test('un stockage illisible ou qui refuse ne fait rien lever', () => {
  const casse = { getItem: () => { throw new Error('non') }, setItem: () => { throw new Error('non') }, removeItem: () => { throw new Error('non') } }
  assert.deepEqual(lireIncidents(casse), [])
  sansConsole(() => noterIncident(casse, 'erreur', 'x'))
  viderIncidents(casse)
  const abime = stockageFaux()
  abime.setItem(CLE_INCIDENTS, '{pas du json')
  assert.deepEqual(lireIncidents(abime), [])
  abime.setItem(CLE_INCIDENTS, JSON.stringify([{ heure: 1 }, null, { heure: 'h', type: 't' }]))
  assert.deepEqual(lireIncidents(abime), [{ heure: 'h', type: 't', detail: '' }])
})

test('les erreurs et les promesses non rattrapées sont notées', () => {
  const s = stockageFaux(); const f = ecoutesFaux()
  installerGarde({ fenetre: f, stockage: s })
  sansConsole(() => {
    f.emettre('error', { message: 'Uncaught Boum', filename: 'http://x/src/pose/ecran.js', lineno: 12, colno: 3 })
    f.emettre('unhandledrejection', { reason: new Error('refus') })
    f.emettre('unhandledrejection', { reason: 'texte' })
  })
  const liste = lireIncidents(s)
  assert.deepEqual(liste.map((x) => x.type), ['erreur', 'promesse', 'promesse'])
  assert.equal(liste[0].detail, 'Uncaught Boum (ecran.js:12:3)')
  assert.match(liste[1].detail, /refus/)
  assert.equal(liste[2].detail, 'texte')
})

function demarrer({ stockage, etat = 'visible', heures = ['2026-12-04T10:00:00Z'], verrous = null, lancement = null, identifiant = 'p' + Math.random() } = {}) {
  const doc = { visibilityState: etat, ...ecoutesFaux() }
  const fenetre = { ...ecoutesFaux(), performance: { memory: { usedJSHeapSize: 42e6 } } }
  const minuteurs = new Map(); let n = 0
  const suivi = suivreSession({ fenetre, doc, stockage, verrous, lancement, identifiant, maintenant: horloge(...heures), minuteur: (f, d) => { minuteurs.set(++n, { f, d }); return n }, arreter: (id) => minuteurs.delete(id) })
  return { doc, fenetre, minuteurs, suivi, identifiant }
}
const pages = (s) => JSON.parse(s.getItem(CLE_SESSION) ?? '{}')

test('une page qui démarre propre ne signale rien, et bat toutes les 10 s tant que la page est visible', async () => {
  const stockage = stockageFaux()
  dire(() => 'niveau 1, série 3')
  const { doc, minuteurs, suivi, identifiant } = demarrer({ stockage })
  await suivi.verifie
  assert.deepEqual(lireIncidents(stockage), [])
  const vie = pages(stockage)[identifiant]
  assert.equal(vie.etat, 'visible')
  assert.equal(vie.memoire, 42)
  assert.equal(vie.partie, 'niveau 1, série 3')
  assert.deepEqual([...minuteurs.values()].map((m) => m.d), [BATTEMENT_MS])
  doc.visibilityState = 'hidden'; doc.emettre('visibilitychange')
  assert.equal(minuteurs.size, 0)
  assert.equal(pages(stockage)[identifiant].etat, 'cache')
  assert.equal(pages(stockage)[identifiant].cacheDepuis, '2026-12-04T10:00:00.000Z')
  dire(null)
})

test('une page précédente restée « visible » dont le verrou a disparu est une fin brutale, avec sa mémoire et sa partie', async () => {
  const stockage = stockageFaux()
  stockage.setItem(CLE_SESSION, JSON.stringify({ morte: { debut: 'D', battement: 'B', etat: 'visible', memoire: 120.5, partie: 'niveau 2, série 40' } }))
  const verrous = { request: () => new Promise(() => {}), query: async () => ({ held: [] }) }
  const { suivi, identifiant } = demarrer({ stockage, verrous })
  await sansConsole(() => suivi.verifie)
  const [incident] = lireIncidents(stockage)
  assert.equal(incident.type, 'fin brutale')
  assert.match(incident.detail, /dernier battement B/)
  assert.match(incident.detail, /mémoire JS 120.5 Mo/)
  assert.match(incident.detail, /niveau 2, série 40/)
  assert.deepEqual(Object.keys(pages(stockage)), [identifiant])
})

test('un autre onglet qui tient encore son verrou ne fait pas un plantage', async () => {
  const stockage = stockageFaux()
  stockage.setItem(CLE_SESSION, JSON.stringify({ voisin: { debut: 'D', battement: 'B', etat: 'visible' } }))
  const verrous = { request: () => new Promise(() => {}), query: async () => ({ held: [{ name: 'appli.page.voisin' }] }) }
  const { suivi } = demarrer({ stockage, verrous })
  await suivi.verifie
  assert.deepEqual(lireIncidents(stockage), [])
  assert.ok(pages(stockage).voisin)
})

test('sans verrous, seul un battement trop vieux compte comme une fin brutale', async () => {
  const stockage = stockageFaux()
  stockage.setItem(CLE_SESSION, JSON.stringify({
    vieux: { debut: 'D', battement: '2026-12-04T09:00:00Z', etat: 'visible' },
    frais: { debut: 'D', battement: '2026-12-04T09:59:55Z', etat: 'visible' },
    cache: { debut: 'D', battement: '2026-12-04T08:00:00Z', etat: 'cache' },
  }))
  const { suivi } = demarrer({ stockage, heures: ['2026-12-04T10:00:00Z'] })
  await sansConsole(() => suivi.verifie)
  assert.equal(lireIncidents(stockage).length, 1)
  assert.ok(pages(stockage).frais)
  assert.equal(pages(stockage).vieux, undefined)
})

test('une page cachée puis morte aussitôt est une fin suspecte, longtemps après elle ne dit rien (BS88)', async () => {
  for (const [relance, attendu] of [['2026-12-04T10:00:05Z', ['fin suspecte', 'lancement']], ['2026-12-04T11:00:00Z', ['lancement']]]) {
    const stockage = stockageFaux()
    const { doc } = demarrer({ stockage, identifiant: 'morte' })
    doc.visibilityState = 'hidden'; doc.emettre('visibilitychange')
    const verrous = { request: () => new Promise(() => {}), query: async () => ({ held: [] }) }
    const { suivi } = demarrer({ stockage, verrous, heures: [relance], lancement: { navigation: 'navigate', jete: false } })
    await sansConsole(() => suivi.verifie)
    const liste = lireIncidents(stockage)
    assert.deepEqual(liste.map((x) => x.type), attendu, relance)
    assert.match(liste.at(-1).detail, /navigation navigate, page jetée non, page d'avant : état cache/)
  }
})

test('la ligne lancement dit quand aucune page ne reste', async () => {
  const stockage = stockageFaux()
  const { suivi } = demarrer({ stockage, lancement: { navigation: 'reload' } })
  await sansConsole(() => suivi.verifie)
  assert.deepEqual(lireIncidents(stockage).map((x) => x.detail), ["navigation reload, aucune page d'avant restée ouverte"])
})

test('une page fermée ne laisse aucune fin, même cachée après pagehide comme le fait Chrome (BS88)', async () => {
  const stockage = stockageFaux()
  const { doc, fenetre, identifiant } = demarrer({ stockage })
  fenetre.emettre('pagehide')
  doc.visibilityState = 'hidden'; doc.emettre('visibilitychange')
  assert.equal(pages(stockage)[identifiant], undefined)
  const { suivi } = demarrer({ stockage, heures: ['2026-12-04T10:00:03Z'] })
  await suivi.verifie
  assert.deepEqual(lireIncidents(stockage), [])
})

test('un retour au premier plan (pageshow) reprend les battements', () => {
  const stockage = stockageFaux()
  const { fenetre, minuteurs, identifiant } = demarrer({ stockage })
  fenetre.emettre('pagehide')
  assert.equal(minuteurs.size, 0)
  assert.equal(pages(stockage)[identifiant], undefined)
  fenetre.emettre('pageshow')
  assert.equal(minuteurs.size, 1)
  assert.equal(pages(stockage)[identifiant].etat, 'visible')
})

test('le résumé et le détail se lisent dans les réglages', () => {
  assert.equal(resumeIncidents([]), '')
  const liste = [{ heure: 'h1', type: 'erreur', detail: 'a' }, { heure: 'h2', type: 'fin brutale', detail: 'b' }]
  const f = (h) => `<${h}>`
  assert.equal(resumeIncidents(liste.slice(1), f), '1 incident noté, le dernier le <h2> : fin brutale')
  assert.equal(resumeIncidents(liste, f), '2 incidents notés, le dernier le <h2> : fin brutale')
  assert.equal(detailIncidents(liste, f), '<h2> fin brutale : b\n<h1> erreur : a')
})

test('les points qui montent grossissent avec la série, mais plus au-delà du plafond', () => {
  assert.equal(taillePoints(1, 1), 0.95)
  assert.ok(taillePoints(1, 5) > taillePoints(1, 2))
  assert.equal(taillePoints(2, 1000), TAILLE_POINTS_MAX)
  assert.equal(taillePoints(5, 6000), taillePoints(1, 100))
  assert.ok(taillePoints(5, Number.MAX_SAFE_INTEGER) <= TAILLE_POINTS_MAX)
  // Une série qui ne compte pas (0 ou moins) ne rétrécit pas le texte.
  assert.equal(taillePoints(1, 0), taillePoints(1, 1))
})

// --- Le dernier geste et le dernier calcul (BS85) ---

test('le geste et le calcul en cours sont gardés tout de suite, le calcul « pas fini » tant qu’il dure', () => {
  oublierFaits()
  const stockage = stockageFaux()
  const { identifiant } = demarrer({ stockage })
  noterGeste('prise de la pièce 2 (barre4.0)')
  assert.equal(pages(stockage)[identifiant].geste.texte, 'prise de la pièce 2 (barre4.0)')
  let pendant = null
  const rendu = calculer('poser 2 barre4.0 en 3,4', () => { pendant = pages(stockage)[identifiant].calcul; return 'état' })
  assert.equal(rendu, 'état')
  assert.deepEqual([pendant.nom, pendant.fini], ['poser 2 barre4.0 en 3,4', false])
  const apres = pages(stockage)[identifiant].calcul
  assert.equal(apres.fini, true)
  assert.equal(typeof apres.duree, 'number')
  assert.deepEqual(lireIncidents(stockage), [])
  oublierFaits()
})

test('un calcul qui lève est fini quand même, et son erreur remonte', () => {
  oublierFaits()
  const stockage = stockageFaux()
  const { identifiant } = demarrer({ stockage })
  assert.throws(() => calculer('boum', () => { throw new Error('non') }), /non/)
  assert.equal(pages(stockage)[identifiant].calcul.fini, true)
  oublierFaits()
})

test('un calcul plus long que le seuil est noté en incident « lenteur », un calcul court non', () => {
  oublierFaits()
  const stockage = stockageFaux()
  demarrer({ stockage })
  const horloge = (...t) => { let i = 0; return () => t[Math.min(i++, t.length - 1)] }
  const heure = () => new Date('2026-12-04T10:00:00Z')
  sansConsole(() => {
    calculer('poser vite', () => 1, heure, horloge(0, 20))
    calculer('poser lent', () => 1, heure, horloge(0, CALCUL_LENT_MS + 1))
  })
  const liste = lireIncidents(stockage)
  assert.equal(liste.length, 1)
  assert.deepEqual([liste[0].type, liste[0].detail], ['lenteur', `poser lent : ${CALCUL_LENT_MS + 1} ms`])
  oublierFaits()
})

test('une fin brutale dit le dernier geste et le calcul commencé jamais fini', async () => {
  const stockage = stockageFaux()
  stockage.setItem(CLE_SESSION, JSON.stringify({
    morte: {
      debut: 'D', battement: 'B', etat: 'visible',
      geste: { texte: 'dépôt de la pièce 1 (t.0) en 4,4', heure: '2026-12-04T14:02:11.123Z' },
      calcul: { nom: 'poser 1 t.0 en 4,4', heure: '2026-12-04T14:02:11.130Z', fini: false },
    },
  }))
  const verrous = { request: () => new Promise(() => {}), query: async () => ({ held: [] }) }
  const { suivi } = demarrer({ stockage, verrous })
  await sansConsole(() => suivi.verifie)
  const [incident] = lireIncidents(stockage)
  assert.ok(incident.detail.includes(`dernier geste « dépôt de la pièce 1 (t.0) en 4,4 » à ${heureLocale('2026-12-04T14:02:11.123Z')}`))
  assert.ok(incident.detail.includes(`dernier calcul « poser 1 t.0 en 4,4 » commencé à ${heureLocale('2026-12-04T14:02:11.130Z')}, jamais fini`))
})

test('le résumé du dernier geste et du dernier calcul : fini avec sa durée, ou vide', () => {
  assert.equal(resumeFaits({}), '')
  assert.equal(resumeFaits(undefined), '')
  assert.equal(
    resumeFaits({ calcul: { nom: 'changer', heure: '2026-12-04T14:02:11.130Z', fini: true, duree: 850 } }),
    `dernier calcul « changer » commencé à ${heureLocale('2026-12-04T14:02:11.130Z')}, fini en 850 ms`,
  )
})

test("BS89 : un trou d'affichage, un gel et sa reprise laissent chacun leur ligne ; un jeu fluide n'en laisse aucune", async () => {
  const { surveillerAffichage, TROU_AFFICHAGE_MS } = await import('../src/ui/incidents.js')
  const s = stockageFaux()
  const doc = { ...ecoutesFaux(), visibilityState: 'visible', getAnimations: () => [1, 2] }
  const fenetre = ecoutesFaux()
  let t = 0
  let rappel = null
  sansConsole(() => surveillerAffichage({ fenetre, doc, stockage: s, horloge: () => t, maintenant: () => new Date(Date.UTC(2026, 11, 5) + t), image: (f) => { rappel = f }, Observateur: null, memoire: () => 12e6 }))
  const images = (n, pas) => { for (let i = 0; i < n; i++) { t += pas; rappel() } }
  sansConsole(() => images(100, 16))
  assert.equal(lireIncidents(s).length, 0)
  sansConsole(() => images(1, 2000))
  const [trou] = lireIncidents(s)
  assert.equal(trou.type, "trou d'affichage")
  assert.match(trou.detail, /2000 ms sans image, mémoire JS 12 Mo, 2 animations en cours/)
  sansConsole(() => { doc.emettre('freeze'); t += 5000; doc.emettre('resume') })
  assert.deepEqual(lireIncidents(s).slice(1).map((x) => x.type), ['gel', 'reprise'])
  assert.match(lireIncidents(s)[2].detail, /gelée 5 s/)
  sansConsole(() => images(1, 16))
  assert.equal(lireIncidents(s).length, 3)
  assert.ok(TROU_AFFICHAGE_MS === 500)
})

test("BS90 : le trou d'affichage dit le plus long écart d'un minuteur, pour séparer la page figée de l'affichage qui cale", async () => {
  const { surveillerAffichage } = await import('../src/ui/incidents.js')
  for (const [nom, tics] of [['minuteur à l’heure', 20], ['minuteur figé avec la page', 0]]) {
    const s = stockageFaux()
    const doc = { ...ecoutesFaux(), visibilityState: 'visible', getAnimations: () => [] }
    let t = 0
    let rappel = null
    let tic = null
    sansConsole(() => surveillerAffichage({ fenetre: ecoutesFaux(), doc, stockage: s, horloge: () => t, maintenant: () => new Date(Date.UTC(2026, 11, 5) + t), image: (f) => { rappel = f }, minuteur: (f) => { tic = f }, Observateur: null, memoire: () => 12e6 }))
    // Une seconde de vie fluide : images toutes les 16 ms, tics toutes les 100 ms.
    for (let i = 0; i < 70; i++) { t += 16; rappel(); if (i % 6 === 5) tic() }
    // Le trou : 2 s sans image ; le minuteur tourne pendant (tics à l'heure) ou pas (écart de 2 s au prochain tic).
    for (let i = 0; i < tics; i++) { t += 100; tic() }
    if (tics === 0) { t += 2000; tic() }
    sansConsole(() => rappel())
    const [trou] = lireIncidents(s)
    assert.equal(trou.type, "trou d'affichage", nom)
    assert.match(trou.detail, /minuteur de 100 ms : plus long écart \d+ ms/, nom)
    const ecart = Number(/plus long écart (\d+) ms/.exec(trou.detail)[1])
    if (tics > 0) assert.ok(ecart <= 170, `${nom} : ${ecart}`)
    else assert.ok(ecart >= 2000, `${nom} : ${ecart}`)
  }
})

test('BS91 : une page cachée moins de 10 s puis revenue est notée « cachée brièvement », avec le focus ; au-delà, rien de plus', async () => {
  const { surveillerAffichage } = await import('../src/ui/incidents.js')
  const s = stockageFaux()
  let focus = false
  const doc = { ...ecoutesFaux(), visibilityState: 'visible', hasFocus: () => focus }
  let t = 0
  sansConsole(() => surveillerAffichage({ fenetre: ecoutesFaux(), doc, stockage: s, horloge: () => t, maintenant: () => new Date(Date.UTC(2026, 11, 5) + t), image: () => {}, minuteur: () => {}, Observateur: null }))
  const basculer = (etat, ms) => { t += ms; doc.visibilityState = etat; sansConsole(() => doc.emettre('visibilitychange')) }
  basculer('hidden', 1000); focus = true; basculer('visible', 2300)
  const l = lireIncidents(s)
  assert.equal(l.length, 3)
  assert.equal(l[2].type, 'cachée brièvement')
  assert.match(l[2].detail, /^2,3 s.*focus oui$/)
  assert.match(l[0].detail, /^cachée, focus non$/)
  basculer('hidden', 1000); basculer('visible', 15000)
  assert.equal(lireIncidents(s).length, 5)
})
