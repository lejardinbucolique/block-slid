// Le journal des incidents (BS83) : ce qui a cassé sur l'appareil, gardé sur l'appareil avec l'heure, pour qu'on le lise la prochaine
// fois (un téléphone n'a pas de console). Trois sortes de lignes :
//   - « erreur », « promesse » : une erreur JavaScript que personne n'a rattrapée ;
//   - « fin brutale » : la page d'avant s'est arrêtée alors qu'elle était à l'écran, sans fermeture ni rechargement voulus
//     (le navigateur a tué l'onglet : plantage, manque de mémoire). Le dernier battement donne l'heure, la mémoire et la
//     partie (niveau, série, score) à ce moment-là ;
//   - « rechargement » : la page s'est rechargée d'elle-même (mise à jour, changement de jeu).
// Le stockage peut manquer ou refuser : alors rien n'est gardé, la console reste.

export const CLE_INCIDENTS = 'appli.incidents'
export const CLE_SESSION = 'appli.session' // dans le stockage de l'onglet (sessionStorage) : il survit au rechargement de l'onglet, jamais à un autre onglet
export const INCIDENTS_MAX = 30
export const BATTEMENT_MS = 10_000
const DETAIL_MAX = 300

function lireJson(stockage, cle) {
  try {
    const texte = stockage.getItem(cle)
    return texte ? JSON.parse(texte) : null
  } catch {
    return null
  }
}

function ecrireJson(stockage, cle, valeur) {
  try { stockage.setItem(cle, JSON.stringify(valeur)) } catch { /* rien à faire */ }
}

// Les incidents gardés, du plus ancien au plus récent : [{ heure, type, detail }].
export function lireIncidents(stockage) {
  const liste = lireJson(stockage, CLE_INCIDENTS)
  if (!Array.isArray(liste)) return []
  return liste.filter((x) => x && typeof x.heure === 'string' && typeof x.type === 'string').map((x) => ({ heure: x.heure, type: x.type, detail: String(x.detail ?? '') }))
}

// Note un incident (console et stockage), les INCIDENTS_MAX derniers seulement. Ne lève jamais : le journal ne doit pas ajouter une
// erreur à celle qu'il note.
export function noterIncident(stockage, type, detail, maintenant = () => new Date()) {
  try {
    const texte = String(detail ?? '').slice(0, DETAIL_MAX)
    console.warn(`Incident (${type}) : ${texte}`)
    const liste = lireIncidents(stockage)
    liste.push({ heure: maintenant().toISOString(), type, detail: texte })
    ecrireJson(stockage, CLE_INCIDENTS, liste.slice(-INCIDENTS_MAX))
  } catch { /* rien à faire */ }
}

export function viderIncidents(stockage) {
  try { stockage.removeItem(CLE_INCIDENTS) } catch { /* rien à faire */ }
}

// Les erreurs que personne n'a rattrapées sur la page : notées, jamais cachées (la console les montre toujours).
export function installerGarde({ fenetre, stockage, maintenant }) {
  fenetre.addEventListener('error', (e) => {
    const lieu = e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno ?? 0}:${e.colno ?? 0})` : ''
    noterIncident(stockage, 'erreur', `${e.message ?? e.error?.message ?? 'erreur inconnue'}${lieu}`, maintenant)
  })
  fenetre.addEventListener('unhandledrejection', (e) => {
    const raison = e.reason
    noterIncident(stockage, 'promesse', raison?.stack?.split('\n').slice(0, 2).join(' ') || raison?.message || String(raison), maintenant)
  })
}

let contexte = () => ''
// Le jeu dit où en est la partie (niveau, série, score) : le dernier battement le garde, pour savoir ce qui se passait quand la page est morte.
export function dire(fournisseur) {
  contexte = typeof fournisseur === 'function' ? fournisseur : () => ''
}

const megaoctets = (octets) => (Number.isFinite(octets) ? Math.round(octets / 1e5) / 10 : null)

// Suit la vie de la page, dans `session` (le stockage de l'onglet : un rechargement ou une reprise après plantage le retrouve, un autre
// onglet ouvert à côté ne le voit pas, et ne passe donc pas pour un plantage). Au démarrage, lit ce que la page d'avant a laissé : si elle était encore à l'écran (état « visible »), sans
// avoir été fermée (pagehide) ni cachée (visibilitychange), elle est morte de l'extérieur : « fin brutale ». Puis écrit l'état de celle-ci
// et le remet à jour toutes les BATTEMENT_MS tant qu'elle est visible. Rend { noter, arreter }.
export function suivreSession({ fenetre, doc, stockage, session, maintenant = () => new Date(), minuteur = setInterval, arreter = clearInterval, memoire = () => fenetre.performance?.memory?.usedJSHeapSize }) {
  const avant = lireJson(session, CLE_SESSION)
  if (avant && avant.etat === 'visible') {
    const m = avant.memoire == null ? '' : `, mémoire JS ${avant.memoire} Mo`
    noterIncident(stockage, 'fin brutale', `dernier battement ${avant.battement ?? '?'}, ouverte depuis ${avant.debut ?? '?'}${m}${avant.partie ? `, ${avant.partie}` : ''}`, maintenant)
  }
  const debut = maintenant().toISOString()
  let etat = doc.visibilityState === 'visible' ? 'visible' : 'cache'
  const ecrire = () => ecrireJson(session, CLE_SESSION, { debut, battement: maintenant().toISOString(), etat, memoire: megaoctets(memoire()), partie: contexte() })
  let id = null
  const regler = () => {
    etat = doc.visibilityState === 'visible' ? 'visible' : 'cache'
    ecrire()
    if (etat === 'visible' && id === null) id = minuteur(ecrire, BATTEMENT_MS)
    else if (etat !== 'visible' && id !== null) { arreter(id); id = null }
  }
  doc.addEventListener('visibilitychange', regler)
  fenetre.addEventListener('pageshow', regler)
  // Fermée ou rechargée par la page elle-même : rien d'anormal à signaler au prochain démarrage.
  fenetre.addEventListener('pagehide', () => {
    etat = 'ferme'
    ecrire()
    if (id !== null) { arreter(id); id = null }
  })
  regler()
  return { noter: (type, detail) => noterIncident(stockage, type, detail, maintenant) }
}

// Le résumé affiché dans les réglages : « 3 incidents notés, le dernier le 04/12/2026 14:02 : fin brutale », ou '' s'il n'y en a pas.
export function resumeIncidents(liste, formater = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })) {
  if (liste.length === 0) return ''
  const dernier = liste[liste.length - 1]
  return `${liste.length} incident${liste.length > 1 ? 's' : ''} noté${liste.length > 1 ? 's' : ''}, le dernier le ${formater(dernier.heure)} : ${dernier.type}`
}

export function detailIncidents(liste, formater = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' })) {
  return liste.slice().reverse().map((x) => `${formater(x.heure)} ${x.type} : ${x.detail}`).join('\n')
}
