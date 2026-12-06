// Le journal des incidents (BS83) : ce qui a cassé sur l'appareil, gardé sur l'appareil avec l'heure, pour qu'on le lise la prochaine
// fois (un téléphone n'a pas de console). Trois sortes de lignes :
//   - « erreur », « promesse » : une erreur JavaScript que personne n'a rattrapée ;
//   - « fin brutale » : la page d'avant s'est arrêtée alors qu'elle était à l'écran, sans fermeture ni rechargement voulus
//     (le navigateur a tué l'onglet : plantage, manque de mémoire). Le dernier battement donne l'heure, la mémoire et la
//     partie (niveau, série, score) à ce moment-là ;
//   - « rechargement » : la page s'est rechargée d'elle-même (mise à jour, changement de jeu) ;
//   - « lenteur » : un calcul du jeu a gardé la page figée plus de CALCUL_LENT_MS (BS85), avec son nom et sa durée.
// Le dernier geste du joueur et le dernier calcul commencé sont gardés avec chaque battement, et à l'instant même où ils changent : une
// fin brutale dit alors ce que la page faisait quand elle s'est figée (un calcul commencé et jamais fini, BS85).
// Le stockage peut manquer ou refuser : alors rien n'est gardé, la console reste.

export const CLE_INCIDENTS = 'appli.incidents'
export const CLE_SESSION = 'appli.pages' // dans localStorage : une entrée par page vivante
export const INCIDENTS_MAX = 30
export const BATTEMENT_MS = 10_000
const DETAIL_MAX = 600
export const CALCUL_LENT_MS = 400
export const FIN_SUSPECTE_MS = 30_000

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
// Ce que fait la page, pour le dire quand elle meurt (BS85) : le dernier geste et le dernier calcul (fini ou non), gardés avec l'entrée de la page.
const faits = { geste: null, calcul: null }
let enregistrer = () => {} // posé par suivreSession : réécrit l'entrée de la page tout de suite
let stockageSuivi = null
const horlogeMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())

// Le joueur a fait un geste (prise d'une pièce, pose, tape sur un bonus...) : gardé tout de suite, avant ce que le geste déclenche.
export function noterGeste(texte, maintenant = () => new Date()) {
  try {
    faits.geste = { texte: String(texte).slice(0, 80), heure: maintenant().toISOString() }
    enregistrer()
  } catch { /* le journal ne doit rien casser */ }
}

// Joue `calcul()` en gardant son nom avant de le commencer et sa durée après : s'il fige la page, l'entrée dit « commencé, pas fini ».
// Un calcul de plus de CALCUL_LENT_MS est noté en incident (« lenteur »), même quand la page survit. Rend ce que rend `calcul`.
export function calculer(nom, calcul, maintenant = () => new Date(), horloge = horlogeMs) {
  const debut = horloge()
  try {
    faits.calcul = { nom: String(nom).slice(0, 80), heure: maintenant().toISOString(), fini: false }
    enregistrer()
  } catch { /* le journal ne doit rien casser */ }
  try {
    return calcul()
  } finally {
    try {
      const duree = Math.round(horloge() - debut)
      faits.calcul = { ...faits.calcul, fini: true, duree }
      if (duree >= CALCUL_LENT_MS && stockageSuivi) noterIncident(stockageSuivi, 'lenteur', `${faits.calcul.nom} : ${duree} ms`, maintenant)
      enregistrer()
    } catch { /* le journal ne doit rien casser */ }
  }
}

// L'heure locale (hh:mm:ss) d'un instant ISO, comme le reste du journal : l'ISO est en UTC, et la lire telle quelle décalait l'heure (BS90).
export function heureLocale(iso) {
  const date = typeof iso === 'string' ? new Date(iso) : null
  if (!date || Number.isNaN(date.getTime())) return '?'
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
}

// Le dernier geste et le dernier calcul d'une page morte, en une phrase (vide si rien n'a été noté).
export function resumeFaits(vie, heure = heureLocale) {
  const morceaux = []
  if (vie?.geste?.texte) morceaux.push(`dernier geste « ${vie.geste.texte} » à ${heure(vie.geste.heure)}`)
  const c = vie?.calcul
  if (c?.nom) morceaux.push(`dernier calcul « ${c.nom} » commencé à ${heure(c.heure)}, ${c.fini ? `fini en ${c.duree ?? '?'} ms` : 'jamais fini'}`)
  return morceaux.join(', ')
}
// Le jeu dit où en est la partie (niveau, série, score) : le dernier battement le garde, pour savoir ce qui se passait quand la page est morte.
export function dire(fournisseur) {
  contexte = typeof fournisseur === 'function' ? fournisseur : () => ''
}

// Remet à zéro ce que la page a fait (pour les essais).
export function oublierFaits() {
  faits.geste = null
  faits.calcul = null
}

const megaoctets = (octets) => (Number.isFinite(octets) ? Math.round(octets / 1e5) / 10 : null)

// Suit la vie de la page (BS84). Chaque page écrit son état dans le stockage commun (localStorage), sous un identifiant qui lui est propre :
// le stockage de l'onglet se perdait quand le navigateur tuait tout le processus, et la fin brutale n'était jamais vue. Au démarrage, une
// entrée d'une autre page restée « visible » est une fin brutale si cette page est morte : elle ne tient plus son verrou (Web Locks, que le
// système libère à la mort du processus), ou, faute de verrous, son dernier battement est trop vieux. Un autre onglet encore vivant n'est
// donc pas pris pour un plantage. Une page fermée (pagehide) efface son entrée : rien à signaler. Une page cachée garde son entrée, à l'état
// « cache » avec l'heure où elle l'est devenue (BS88) : Android cache la page juste avant de la tuer quand elle plante, et une page morte moins
// de FIN_SUSPECTE_MS après être passée en caché, relancée aussitôt, est notée « fin suspecte » (sauf sur un rechargement, où la page d'avant
// vient de se cacher sans que son pagehide soit encore lu). Chrome n'écrit le localStorage sur disque qu'après quelques secondes : ce qu'une
// page écrit juste avant d'être tuée peut se perdre, et une page cachée tuée aussitôt reste alors « visible », donc notée en fin brutale. Toutes les BATTEMENT_MS tant qu'elle est
// visible, la page remet son entrée à jour. Avec `lancement` ({ navigation, jete }), une ligne « lancement » brute est notée à chaque
// démarrage, sans rien déduire : type de navigation, page jetée, et ce que la page d'avant a laissé. Rend { noter, verifie }.
export function suivreSession({ fenetre, doc, stockage, maintenant = () => new Date(), minuteur = setInterval, arreter = clearInterval, memoire = () => fenetre.performance?.memory?.usedJSHeapSize, verrous = null, lancement = null, identifiant = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` }) {
  const lireTout = () => { const v = lireJson(stockage, CLE_SESSION); return v && typeof v === 'object' && !Array.isArray(v) ? v : {} }
  const debut = maintenant().toISOString()
  let etat = doc.visibilityState === 'visible' ? 'visible' : 'cache'
  let cacheDepuis = etat === 'cache' ? debut : null
  const ecrire = () => {
    const tout = lireTout()
    if (etat === 'ferme') delete tout[identifiant]
    else tout[identifiant] = { debut, battement: maintenant().toISOString(), etat, memoire: megaoctets(memoire()), partie: contexte(), geste: faits.geste, calcul: faits.calcul, ...(cacheDepuis ? { cacheDepuis } : {}) }
    ecrireJson(stockage, CLE_SESSION, tout)
  }
  stockageSuivi = stockage
  enregistrer = () => { if (etat === 'visible') ecrire() }
  // Le verrou de cette page, tenu jusqu'à sa mort.
  try { verrous?.request?.(`appli.page.${identifiant}`, () => new Promise(() => {}))?.catch?.(() => {}) } catch { /* rien à faire */ }
  const nettoyer = (tenus) => {
    const tout = lireTout()
    const instant = maintenant()
    const limite = instant.getTime() - 3 * BATTEMENT_MS
    const mortes = []
    for (const [id, vie] of Object.entries(tout)) {
      if (id === identifiant) continue
      const vivante = tenus ? tenus.has(`appli.page.${id}`) : (vie?.etat === 'cache' ? false : Date.parse(vie?.battement) > limite)
      if (vivante) continue
      delete tout[id]
      mortes.push(vie)
      const m = vie?.memoire == null ? '' : `, mémoire JS ${vie.memoire} Mo`
      const suite = `${m}${vie?.partie ? `, ${vie.partie}` : ''}${resumeFaits(vie) ? `, ${resumeFaits(vie)}` : ''}`
      if (vie?.etat === 'visible') {
        noterIncident(stockage, 'fin brutale', `dernier battement ${vie.battement ?? '?'}, ouverte depuis ${vie.debut ?? '?'}${suite}`, maintenant)
      } else if (vie?.etat === 'cache' && lancement?.navigation !== 'reload' && instant.getTime() - Date.parse(vie.cacheDepuis ?? vie.battement) < FIN_SUSPECTE_MS) {
        noterIncident(stockage, 'fin suspecte', `cachée à ${vie.cacheDepuis ?? vie.battement ?? '?'} puis morte, relancée ${Math.round((instant.getTime() - Date.parse(vie.cacheDepuis ?? vie.battement)) / 1000)} s après, ouverte depuis ${vie.debut ?? '?'}${suite}`, maintenant)
      }
    }
    ecrireJson(stockage, CLE_SESSION, tout)
    if (lancement) noterIncident(stockage, 'lancement', decrireLancement(lancement, mortes, instant), maintenant)
  }
  const interroger = verrous?.query ? Promise.resolve().then(() => verrous.query()).then((r) => new Set((r?.held ?? []).map((x) => x.name))).catch(() => null) : Promise.resolve(null)
  let id = null
  const regler = () => {
    const avant = etat
    etat = doc.visibilityState === 'visible' ? 'visible' : 'cache'
    if (etat === 'cache' && avant !== 'cache') cacheDepuis = maintenant().toISOString()
    if (etat === 'visible') cacheDepuis = null
    ecrire()
    if (etat === 'visible' && id === null) id = minuteur(ecrire, BATTEMENT_MS)
    else if (etat !== 'visible' && id !== null) { arreter(id); id = null }
  }
  // Chrome envoie le passage en caché après pagehide quand on quitte la page : une page fermée ne se réécrit plus (sauf pageshow, retour du cache).
  doc.addEventListener('visibilitychange', () => { if (etat !== 'ferme') regler() })
  fenetre.addEventListener('pageshow', regler)
  fenetre.addEventListener('pagehide', () => {
    etat = 'ferme'
    ecrire()
    if (id !== null) { arreter(id); id = null }
  })
  regler()
  const verifie = interroger.then(nettoyer)
  return { noter: (type, detail) => noterIncident(stockage, type, detail, maintenant), verifie }
}

// La ligne « lancement » (BS88) : ce que dit le navigateur de ce démarrage, puis, pour la page d'avant la plus récente qui n'est plus là, son
// état, son dernier battement, ce qu'elle faisait et l'écart jusqu'à ce démarrage. Rien n'y est déduit.
export function decrireLancement({ navigation, jete } = {}, mortes = [], instant = new Date()) {
  const morceaux = [`navigation ${navigation ?? '?'}`]
  if (jete != null) morceaux.push(`page jetée ${jete ? 'oui' : 'non'}`)
  const derniere = mortes.slice().sort((a, b) => String(b?.battement).localeCompare(String(a?.battement)))[0]
  if (!derniere) morceaux.push("aucune page d'avant restée ouverte")
  else {
    const ecart = Math.round((instant.getTime() - Date.parse(derniere.battement)) / 1000)
    morceaux.push(`page d'avant : état ${derniere.etat ?? '?'}${derniere.cacheDepuis ? ` depuis ${derniere.cacheDepuis}` : ''}, dernier battement ${derniere.battement ?? '?'} (${Number.isFinite(ecart) ? ecart : '?'} s avant)`)
    if (resumeFaits(derniere)) morceaux.push(resumeFaits(derniere))
    if (derniere.partie) morceaux.push(derniere.partie)
  }
  return morceaux.join(', ')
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

// Ce que vit l'affichage de la page (BS89), relevé sans rien déduire, une ligne par événement :
//   - « trou d'affichage » : tant que la page est visible, deux images (requestAnimationFrame) séparées de plus de TROU_AFFICHAGE_MS, avec
//     la durée, l'écart de l'horloge murale sur performance.now() (un gel complet de la page les fait diverger), la mémoire JS, le nombre
//     d'animations en cours, le dernier geste et le dernier calcul, et le plus long écart entre deux tics d'un minuteur de 100 ms (BS90) :
//     un minuteur qui tarde autant que les images, c'est la page entière qui ne tourne pas ; un minuteur à l'heure, c'est l'affichage seul
//     (composition, GPU) qui cale ;
//   - « longue tâche » : une tâche du fil principal de plus de LONGUE_TACHE_MS (PerformanceObserver longtask, si le navigateur le permet) ;
//   - « gel », « reprise » (Page Lifecycle, la reprise avec la durée du gel), « retour du cache » (pageshow persisted), « visibilité »
//     (avec document.hasFocus()), « cachée brièvement » (BS91).
export const TROU_AFFICHAGE_MS = 500
export const LONGUE_TACHE_MS = 200
export const TIC_MS = 100
// Une page cachée puis revenue en moins de CACHEE_BREVE_MS sans que la personne ne sorte de l'appli : signature probable du plantage
// visible (perte de la surface de Chrome, redémarrage du GPU), notée « cachée brièvement » avec le dernier geste et le dernier calcul (BS91).
export const CACHEE_BREVE_MS = 10000
const f1s = (x) => String(Math.round(x * 10) / 10).replace('.', ',')
export function surveillerAffichage({ fenetre, doc, stockage, maintenant = () => new Date(), horloge = horlogeMs, image = (f) => fenetre.requestAnimationFrame(f), Observateur = fenetre.PerformanceObserver, memoire = () => fenetre.performance?.memory?.usedJSHeapSize, minuteur = (f) => fenetre.setInterval(f, TIC_MS) }) {
  const noter = (type, detail) => noterIncident(stockage, type, detail, maintenant)
  const visible = () => doc.visibilityState === 'visible'
  let derniere = null // { t, mur } : la dernière image vue, page visible
  let dernierTic = null // l'heure du dernier tic du minuteur, et le plus long écart entre deux tics depuis la dernière image
  let ecartTic = 0
  const animations = () => { try { return typeof doc.getAnimations === 'function' ? doc.getAnimations().length : null } catch { return null } }
  const boucle = () => {
    try {
      const t = horloge()
      const mur = maintenant().getTime()
      if (derniere && visible()) {
        const duree = Math.round(t - derniere.t)
        if (duree > TROU_AFFICHAGE_MS) {
          const morceaux = [`${duree} ms sans image`]
          const ecart = Math.round(mur - derniere.mur - (t - derniere.t))
          if (Math.abs(ecart) > TROU_AFFICHAGE_MS) morceaux.push(`horloge murale ${ecart > 0 ? '+' : ''}${ecart} ms`)
          const m = megaoctets(memoire())
          if (m != null) morceaux.push(`mémoire JS ${m} Mo`)
          const a = animations()
          if (a != null) morceaux.push(`${a} animation${a > 1 ? 's' : ''} en cours`)
          if (dernierTic != null) morceaux.push(`minuteur de ${TIC_MS} ms : plus long écart ${ecartTic} ms`)
          if (contexte()) morceaux.push(contexte())
          if (resumeFaits(faits)) morceaux.push(resumeFaits(faits))
          noter("trou d'affichage", morceaux.join(', '))
        }
      }
      ecartTic = 0
      derniere = visible() ? { t, mur } : null
    } catch { /* le journal ne doit rien casser */ }
    try { image(boucle) } catch { /* rien à faire */ }
  }
  try { image(boucle) } catch { /* rien à faire */ }
  try {
    minuteur(() => {
      const t = horloge()
      if (dernierTic != null && visible()) ecartTic = Math.max(ecartTic, Math.round(t - dernierTic))
      dernierTic = visible() ? t : null
    })
  } catch { /* rien à faire */ }
  try {
    if (Observateur && (Observateur.supportedEntryTypes ?? []).includes('longtask')) {
      new Observateur((liste) => {
        for (const e of liste.getEntries()) if (e.duration > LONGUE_TACHE_MS) noter('longue tâche', `${Math.round(e.duration)} ms${contexte() ? `, ${contexte()}` : ''}${resumeFaits(faits) ? `, ${resumeFaits(faits)}` : ''}`)
      }).observe({ type: 'longtask' })
    }
  } catch { /* rien à faire */ }
  let gel = null // { t, mur } au gel
  doc.addEventListener('freeze', () => { gel = { t: horloge(), mur: maintenant().getTime() }; derniere = null; noter('gel', 'page figée par le navigateur') })
  doc.addEventListener('resume', () => {
    let detail = 'page reprise'
    if (gel) detail += `, gelée ${Math.round((maintenant().getTime() - gel.mur) / 1000)} s (horloge de la page : ${Math.round((horloge() - gel.t) / 1000)} s)`
    gel = null
    derniere = null
    noter('reprise', detail)
  })
  fenetre.addEventListener('pageshow', (e) => { if (e?.persisted) { derniere = null; noter('retour du cache', 'page rendue depuis le cache de navigation') } })
  let cacheeA = null // l'heure murale du passage en « cachée »
  doc.addEventListener('visibilitychange', () => {
    derniere = null
    const focus = () => { try { return typeof doc.hasFocus === 'function' ? `, focus ${doc.hasFocus() ? 'oui' : 'non'}` : '' } catch { return '' } }
    noter('visibilité', (visible() ? 'visible' : 'cachée') + focus())
    try {
      const mur = maintenant().getTime()
      if (!visible()) { cacheeA = mur; return }
      if (cacheeA != null && mur - cacheeA < CACHEE_BREVE_MS) {
        const morceaux = [`${f1s((mur - cacheeA) / 1000)} s`]
        if (resumeFaits(faits)) morceaux.push(resumeFaits(faits))
        noter('cachée brièvement', morceaux.join(', ') + focus())
      }
      cacheeA = null
    } catch { /* le journal ne doit rien casser */ }
  })
}
