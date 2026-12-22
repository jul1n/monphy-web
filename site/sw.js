// L'ancienne version du site installait un cache permanent. Ce fichier le retire chez les
// visiteurs concernés, sinon ils resteraient sur l'ancienne version. À conserver aux prochains exports.
// Noms exacts : les autres sites de jul1n.github.io ont leurs propres caches.
const OLD = ["apis", "cross-origin", "google-fonts-stylesheets", "google-fonts-webfonts", "next-data", "next-image", "next-static-js-assets", "pages", "pages-rsc", "pages-rsc-prefetch", "start-url", "static-audio-assets", "static-data-assets", "static-font-assets", "static-image-assets", "static-js-assets", "static-style-assets", "static-video-assets"];
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (OLD.includes(key) || key.includes("/monphy-web/")) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url);
  })());
});
