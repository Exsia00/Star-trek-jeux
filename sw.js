// Appli hors ligne : on cherche toujours la version la plus récente sur Internet d'abord,
// et on utilise la copie gardée sur l'appareil seulement sans connexion.
const CACHE = "star-trek-jeu";
const FILES = ["./", "index.html", "data.js", "board.webp", "manifest.webmanifest",
  "img/pion_a.png", "img/pion_b.png", "img/pion_c.png", "img/pion_d.png", "img/pion_dis.png", "img/pion_voy.png",
  "ships3d.js", "dice3d.js", "lib/three.module.min.js", "pions/a.js", "pions/b.js", "pions/c.js", "pions/d.js", "pions/dis.js", "pions/voy.js",
  "img/carte_a.jpg", "img/carte_b.jpg", "img/carte_c.jpg", "img/carte_d.jpg", "img/carte_dis.jpg", "img/carte_voy.jpg",
  "img/qback.jpg", "img/qdos.jpg", "img/scback.jpg", "img/scdos.jpg",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: "no-cache" });
      if (res.ok || res.type === "opaque") cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      if (e.request.mode === "navigate") return cache.match("./");
      throw err;
    }
  })());
});
