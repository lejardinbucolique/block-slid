import { JEUX, JEU_PAR_DEFAUT, jeuxDisponibles, choixDeJeuVisible } from './src/jeux.js'
import { jeuChoisi, retenirJeu } from './src/ui/stockage.js'
import { suivreGestes, animationEnCours, rechargerApresGeste, verifierRegulierement } from './src/ui/mise-a-jour.js'
import { installerGarde, suivreSession, surveillerAffichage, lireIncidents, viderIncidents, resumeIncidents, detailIncidents } from './src/ui/incidents.js'

// Le journal des incidents (BS83) : les erreurs que personne n'a rattrapées, les fins brutales de la page d'avant (onglet tué par le
// navigateur) et les rechargements que la page fait d'elle-même, gardés avec l'heure et lisibles dans les réglages.
const stockageIncidents = (() => { try { return window.localStorage } catch { return null } })()
const vide = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
// Ce que dit le navigateur de ce démarrage (BS88), noté brut à chaque lancement.
const lancement = (() => { try { return { navigation: performance.getEntriesByType("navigation")[0]?.type, jete: document.wasDiscarded } } catch { return {} } })();
const incidents = suivreSession({ fenetre: window, doc: document, stockage: stockageIncidents ?? vide, lancement, verrous: (() => { try { return navigator.locks ?? null } catch { return null } })() })
installerGarde({ fenetre: window, stockage: stockageIncidents ?? vide })
surveillerAffichage({ fenetre: window, doc: document, stockage: stockageIncidents ?? vide })

// Le résumé des incidents, dans les réglages (le téléphone n'a pas de console) : touché, il montre la liste ; « Vider » l'efface.
const incidentsEl = document.getElementById("incidents");
if (incidentsEl && stockageIncidents) {
  const resume = incidentsEl.querySelector("summary");
  const detail = incidentsEl.querySelector("pre");
  const [vider, copier] = incidentsEl.querySelectorAll("button");
  const afficherIncidents = () => {
    const liste = lireIncidents(stockageIncidents);
    incidentsEl.hidden = liste.length === 0;
    resume.textContent = resumeIncidents(liste);
    detail.textContent = detailIncidents(liste);
  };
  vider.addEventListener("click", () => { viderIncidents(stockageIncidents); afficherIncidents(); });
  // Copier le journal pour l'envoyer (BS84) : le presse-papiers si le navigateur le permet, sinon le texte reste sélectionné.
  copier?.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(detail.textContent); copier.textContent = "Copié"; }
    catch { const r = document.createRange(); r.selectNodeContents(detail); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); copier.textContent = "Texte sélectionné, à copier"; }
    setTimeout(() => { copier.textContent = "Copier le journal"; }, 3000);
  });
  afficherIncidents();
  // La fin brutale de la page d'avant n'est notée qu'après l'interrogation des verrous (BS88) : réafficher alors, et à chaque ouverture des réglages.
  incidents.verifie.then(afficherIncidents, afficherIncidents);
  document.addEventListener("visibilitychange", afficherIncidents);
  document.getElementById("reglages-ouvrir")?.addEventListener("click", afficherIncidents);
}

// Un point d'entrée par jeu, chargé seulement quand le jeu est choisi (BS39).
const POINTS_ENTREE = {
  'block-slid': () => import('./src/ui/jeu.js'),
  'block-pose': () => import('./src/ui/jeu-pose.js'),
}

// Le choix du jeu, dans les réglages : caché tant qu'un seul jeu est disponible.
// Changer de jeu retient le choix puis recharge la page : la partie de chaque jeu est
// déjà gardée à part, et rien du jeu en cours n'est à démonter.
const jeu = jeuChoisi()
document.documentElement.dataset.jeu = jeu // pour que la page de l'autre jeu ne se montre pas (style.css)
if (choixDeJeuVisible()) {
  const choix = document.getElementById("jeu");
  for (const j of jeuxDisponibles()) {
    const option = document.createElement("option");
    option.value = j.id;
    option.textContent = j.nom;
    choix.append(option);
  }
  choix.value = jeu;
  choix.addEventListener("change", () => {
    if (!JEUX.some((j) => j.id === choix.value)) return;
    retenirJeu(choix.value);
    incidents.noter("rechargement", `changement de jeu : ${choix.value}`);
    location.reload();
  });
  document.getElementById("reglage-jeu").hidden = false;
}


// Installation : proposée dans la fenêtre des réglages, tant que l'application
// n'est pas installée.
const bloc = document.getElementById("installation");
const bouton = document.getElementById("installer");
const aide = document.getElementById("aide-installation");

const modeInstalle = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)");
const dejaInstallee = () => modeInstalle.matches || navigator.standalone === true;

let invite = null;

function afficher() {
  if (dejaInstallee()) { bloc.hidden = true; return; }
  bloc.hidden = false;
  bouton.hidden = !invite;
  aide.hidden = !!invite;
  if (!invite) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    aide.textContent = ios
      ? "Pour l'installer : touchez Partager, puis « Sur l'écran d'accueil »."
      : "Pour l'installer : ouvrez le menu du navigateur, puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».";
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  invite = e;
  afficher();
});

bouton.addEventListener("click", async () => {
  if (!invite) return;
  invite.prompt();
  await invite.userChoice;
  invite = null;
  afficher();
});

window.addEventListener("appinstalled", () => { invite = null; afficher(); });
modeInstalle.addEventListener?.("change", afficher);

afficher();
POINTS_ENTREE[jeu]()
  .then((module) => module.demarrerJeu())
  .catch((err) => {
    console.error("Démarrage du jeu :", err);
    incidents.noter("démarrage", err?.message || String(err));
    // Un jeu qui ne démarre pas ne laisse pas l'appli vide : on retombe sur block-slid.
    if (jeu !== JEU_PAR_DEFAUT) {
      retenirJeu(JEU_PAR_DEFAUT);
      incidents.noter("rechargement", `le jeu ${jeu} ne démarre pas : retour à ${JEU_PAR_DEFAUT}`);
      location.reload();
    }
  });

// Mise à jour : sw.js prend la main dès qu'une nouvelle version est installée
// (skipWaiting, clients.claim) ; la page se recharge alors une seule fois pour
// l'afficher, après le geste en cours : la partie est gardée et se retrouve (BS9, BS56).
if ("serviceWorker" in navigator) {
  const occupe = (() => {
    const gesteEnCours = suivreGestes(document);
    return () => gesteEnCours() || animationEnCours(document);
  })();
  const sw = navigator.serviceWorker;
  const avaitControleur = !!sw.controller; // première installation : pas de rechargement
  let recharge = false;
  const recharger = () => {
    if (recharge) return;
    recharge = true;
    rechargerApresGeste({ occupe, recharger: () => { incidents.noter("rechargement", "nouvelle version"); location.reload() } });
  };
  sw.addEventListener("controllerchange", () => {
    if (!avaitControleur || recharge) return;
    recharger();
  });

  const versionEl = document.getElementById("version");
  const afficherVersion = async () => {
    const cles = await caches.keys().catch(() => []);
    const v = cles.find((c) => c.startsWith("block-slid-"));
    if (v) versionEl.textContent = `Version ${v.slice("block-slid-".length)}`;
  };
  sw.addEventListener("controllerchange", afficherVersion);

  window.addEventListener("load", () => {
    sw.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
        verifierRegulierement({ doc: document, verifier: () => reg.update().catch(() => {}) });
        return sw.ready;
      })
      .then(afficherVersion)
      .catch((err) => console.warn("Service worker :", err));
  });
}
