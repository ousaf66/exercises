const prefix = "movewell-v",
  cacheName = prefix + "28";
const files = [
  "./",
  "./index.html",
  "./app.webmanifest",
  "./icon.png",
  "./icon-192.png",
  "./src/style.css",
  ...Array.from({ length: 35 }, (_, i) => `./src/demo-${19 + i}.webp`),
  "./src/moves.js",
  "./src/videos.js",
  "./src/poses.js",
  "./src/storage.js",
  "./src/progress.js",
  "./src/planning.js",
  "./src/journal.js",
  "./src/app.js",
  "./src/clips.js",
  "./src/figure3d.js",
  "./src/three.module.js",
  "./src/three.core.js",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)).then(() => self.skipWaiting())),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.method !== "GET" ||
    !files.some(
      (f) => new URL(f, self.registration.scope).href === event.request.url,
    )
  )
    return;
  // Network first so updates show up straight away; the cached copy keeps the app working offline.
  event.respondWith(
    caches.open(cacheName).then((cache) =>
      fetch(event.request)
        .then((response) => {
          if (response.ok) cache.put(event.request, response.clone());
          return response;
        })
        .catch(() => cache.match(event.request).then((hit) => hit || Response.error())),
    ),
  );
});
