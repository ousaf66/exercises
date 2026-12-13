const prefix = "movewell-v",
  cacheName = prefix + "29",
  thumbs = "movewell-thumbs";
const files = [
  "./",
  "./index.html",
  "./app.webmanifest",
  "./icon.png",
  "./icon-192.png",
  "./src/style.css",
  ...Array.from({ length: 35 }, (_, i) => `./src/demo-${19 + i}.webp`),
  ...Array.from({ length: 54 }, (_, i) => ["start", "finish", "finish-alt"].map((shot) => `./src/positions/${i}-${shot}.webp`)).flat(),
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
  // Reference-video thumbnails: keep each one once seen, so it still shows offline.
  if (event.request.method === "GET" && new URL(event.request.url).hostname === "i.ytimg.com") {
    event.respondWith(caches.open(thumbs).then((cache) => cache.match(event.request).then((hit) =>
      hit || fetch(event.request).then((response) => {
        cache.put(event.request, response.clone());
        return response;
      }))));
    return;
  }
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
