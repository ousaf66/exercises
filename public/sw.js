const prefix = "movewell-v",
  cacheName = prefix + "5";
const files = [
  "./",
  "./index.html",
  "./app.webmanifest",
  "./icon.png",
  "./icon-192.png",
  "./src/style.css",
  "./src/moves.js",
  "./src/poses.js",
  "./src/storage.js",
  "./src/progress.js",
  "./src/planning.js",
  "./src/journal.js",
  "./src/app.js",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files))),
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
  event.respondWith(
    caches
      .open(cacheName)
      .then((cache) => cache.match(event.request))
      .then((hit) => hit || fetch(event.request)),
  );
});
