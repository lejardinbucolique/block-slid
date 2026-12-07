// Service worker : précache du socle, puis la page s'ouvre sans réseau.
// Changer VERSION à chaque modification des fichiers listés ci-dessous.
const VERSION = "block-slid-v86";
const FICHIERS = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "src/jeux.js",
  "src/ui/jeu.js",
  "src/ui/jeu-pose.js",
  "src/ui/stockage.js",
  "src/ui/styles.js",
  "src/ui/signalement.js",
  "src/ui/mise-a-jour.js",
  "src/ui/confirmer.js",
  "src/ui/incidents.js",
  "src/pose/index.js",
  "src/pose/reglages.js",
  "src/pose/pieces.js",
  "src/pose/niveaux.js",
  "src/pose/tirage.js",
  "src/pose/tirage-garanti.js",
  "src/pose/masques.js",
  "src/pose/scenario.js",
  "src/pose/emboitement.js",
  "src/pose/fond.js",
  "src/pose/planificateur-fond.js",
  "src/pose/couleurs.js",
  "src/pose/bonus.js",
  "src/pose/gains.js",
  "src/pose/moteur.js",
  "src/pose/geste.js",
  "src/pose/ecran.js",
  "src/pose/grille-dessinee.js",
  "src/pose/vitesse-effacement.js",
  "src/pose/canvas-geo.js",
  "src/pose/sprites.js",
  "src/pose/effets.js",
  "src/pose/effets-commun.js",
  "src/pose/effet-generique.js",
  "src/pose/effet-marbre.js",
  "src/pose/effet-metal.js",
  "src/pose/effet-beton.js",
  "src/pose/effet-laine.js",
  "src/pose/effet-bois.js",
  "src/pose/effet-bonbon.js",
  "src/pose/effet-papier.js",
  "src/pose/effet-verre.js",
  "src/pose/effet-neon.js",
  "src/pose/effet-gemme.js",
  "src/pose/effet-uni.js",
  "src/pose/pose.css",
  "src/moteur/index.js",
  "src/moteur/figures.js",
  "src/moteur/moteur.js",
  "src/moteur/reglages.js",
  "src/moteur/tirage.js",
  "textures/marbre-veines.svg",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((cache) => {
      if (cache) return cache;
      return fetch(e.request).catch(() => {
        if (e.request.mode === "navigate") return caches.match("index.html");
        return Response.error();
      });
    })
  );
});
