// Service worker : un script que le navigateur garde en mémoire et qui intercepte les requêtes.
// Ici, il met tous les fichiers de l'appli en cache pour qu'elle s'ouvre même sans réseau.
//
// IMPORTANT : à chaque modification d'un fichier, augmenter le numéro de version ci-dessous,
// sinon les téléphones continueront d'afficher l'ancienne version gardée en cache.
const CACHE = 'afc-v19';

const FICHIERS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './config.js',
  './categories.js',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/apple-touch-icon.png',
  './assets/favicon.png',
  './assets/logo-capellobulles.png',
];

// Installation : on télécharge et on range tous les fichiers dans le cache.
self.addEventListener('install', (e) => {
  // { cache: 'reload' } : on va chercher chaque fichier sur le serveur, sans passer par la mémoire du navigateur.
  // Sans ça, GitHub Pages autorisant 10 minutes de mémoire (max-age=600), la nouvelle version pouvait
  // enregistrer d'anciens fichiers, et le téléphone restait bloqué sur l'ancienne appli.
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

// Activation : on supprime les caches des anciennes versions.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((cles) => Promise.all(cles.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
  );
  self.clients.claim();
});

// Chaque requête : on répond depuis le cache ("cache d'abord"), sinon on va sur le réseau.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Les appels au Google Sheet (autre site) ne passent pas par le cache : la carte doit être fraîche.
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((rep) => rep || fetch(e.request)));
});
