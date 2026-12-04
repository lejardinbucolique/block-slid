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
  assert.equal(liste.at(-1).detail.length, 300)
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

function demarrer({ stockage, session, etat = 'visible', heures = ['2026-12-04T10:00:00Z'] } = {}) {
  const doc = { visibilityState: etat, ...ecoutesFaux() }
  const fenetre = { ...ecoutesFaux(), performance: { memory: { usedJSHeapSize: 42e6 } } }
  const minuteurs = new Map(); let n = 0
  const suivi = suivreSession({ fenetre, doc, stockage, session, maintenant: horloge(...heures), minuteur: (f, d) => { minuteurs.set(++n, { f, d }); return n }, arreter: (id) => minuteurs.delete(id) })
  return { doc, fenetre, minuteurs, suivi }
}

test('une page qui démarre propre ne signale rien, et bat toutes les 10 s tant qu\'elle est visible', () => {
  const stockage = stockageFaux(); const session = stockageFaux()
  dire(() => 'niveau 1, série 3')
  const { doc, minuteurs } = demarrer({ stockage, session })
  assert.deepEqual(lireIncidents(stockage), [])
  const vie = JSON.parse(session.getItem(CLE_SESSION))
  assert.equal(vie.etat, 'visible')
  assert.equal(vie.memoire, 42)
  assert.equal(vie.partie, 'niveau 1, série 3')
  assert.deepEqual([...minuteurs.values()].map((m) => m.d), [BATTEMENT_MS])
  doc.visibilityState = 'hidden'; doc.emettre('visibilitychange')
  assert.equal(minuteurs.size, 0)
  assert.equal(JSON.parse(session.getItem(CLE_SESSION)).etat, 'cache')
  dire(null)
})

test('une page d\'avant restée « visible », sans fermeture, est une fin brutale, avec sa mémoire et sa partie', () => {
  const stockage = stockageFaux(); const session = stockageFaux()
  session.setItem(CLE_SESSION, JSON.stringify({ debut: 'D', battement: 'B', etat: 'visible', memoire: 120.5, partie: 'niveau 2, série 40' }))
  sansConsole(() => demarrer({ stockage, session }))
  const [incident] = lireIncidents(stockage)
  assert.equal(incident.type, 'fin brutale')
  assert.match(incident.detail, /dernier battement B/)
  assert.match(incident.detail, /mémoire JS 120.5 Mo/)
  assert.match(incident.detail, /niveau 2, série 40/)
})

test('une page fermée, rechargée ou cachée ne laisse aucune fin brutale', () => {
  for (const [moment, signaler] of [['pagehide', true], ['visibilitychange', false]]) {
    const stockage = stockageFaux(); const session = stockageFaux()
    const { doc, fenetre } = demarrer({ stockage, session })
    if (signaler) fenetre.emettre('pagehide')
    else { doc.visibilityState = 'hidden'; doc.emettre('visibilitychange') }
    sansConsole(() => demarrer({ stockage, session }))
    assert.deepEqual(lireIncidents(stockage), [], moment)
  }
})

test('un retour au premier plan (pageshow) reprend les battements', () => {
  const stockage = stockageFaux(); const session = stockageFaux()
  const { fenetre, minuteurs } = demarrer({ stockage, session })
  fenetre.emettre('pagehide')
  assert.equal(minuteurs.size, 0)
  assert.equal(JSON.parse(session.getItem(CLE_SESSION)).etat, 'ferme')
  fenetre.emettre('pageshow')
  assert.equal(minuteurs.size, 1)
  assert.equal(JSON.parse(session.getItem(CLE_SESSION)).etat, 'visible')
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
