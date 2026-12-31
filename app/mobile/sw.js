// Guarda o aplicativo inteiro no aparelho. Mudou algum arquivo: aumente a versao.
const VERSAO = "orbita-v4";
const ARQUIVOS = ["./", "index.html", "estilo.css", "app.js", "logica.js", "manifest.webmanifest", "icone.png"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((l) => Promise.all(l.filter((k) => k.startsWith("orbita-") && k !== VERSAO).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => r ?? fetch(e.request)));
});
