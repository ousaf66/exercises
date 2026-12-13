// Your own clips: one video or photo per exercise, chosen from the phone or filmed on the spot.
// They are kept only on this device (IndexedDB), never uploaded, and play offline.
// Stored as bytes plus type rather than a Blob, which older iOS versions could not keep.
const clipStore = (() => {
  let ready = null;
  const open = () => ready ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("movewell-clips", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("clips");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = (mode, action) => open().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction("clips", mode);
    const request = action(tx.objectStore("clips"));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }));
  return {
    available: () => typeof indexedDB !== "undefined",
    get: (id) => run("readonly", (store) => store.get(id)),
    put: (id, clip) => run("readwrite", (store) => store.put(clip, id)),
    remove: (id) => run("readwrite", (store) => store.delete(id)),
  };
})();

const maxClipBytes = 300 * 1024 * 1024;

// The checked YouTube reference video for each exercise: its thumbnail opens it in YouTube.
// The service worker keeps thumbnails once seen, so they still show offline.
function referenceCard(id) {
  const video = typeof videos !== "undefined" && videos[id];
  if (!video) return "";
  const [key, title, channel] = video.map(esc);
  return `<a class="reference-card" href="https://www.youtube.com/watch?v=${key}" target="_blank" rel="noopener">
    <img src="https://i.ytimg.com/vi/${key}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180" onerror="this.remove()">
    <span><b>Reference video ↗</b><small>${title}</small><small>${channel} · opens YouTube</small></span>
  </a>`;
}
let clipUrl = null;

function clipCard(id) {
  if (!clipStore.available()) return "";
  return `<section class="clip-card" aria-label="Your clip">
    <div class="clip-frame" id="clip-frame" hidden></div>
    <div class="clip-actions">
      <label class="clip-add"><span id="clip-add-label">＋ Add your clip or photo</span>
        <input type="file" accept="video/*,image/*" onchange="addClip(this)"></label>
      <button id="clip-remove" hidden onclick="removeClip()">Remove</button>
    </div>
    <p class="clip-meta" id="clip-meta">Your own video or photo, saved only on this phone. Plays offline. Best: ask your physio to film you doing it right.</p>
  </section>`;
}

function clearClipUrl() {
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = null;
}

async function showClip(id) {
  const frame = $("clip-frame");
  if (!frame || !clipStore.available()) return;
  let clip = null;
  try {
    clip = await clipStore.get(id);
  } catch (error) {
    console.warn("Could not read saved clip", error);
  }
  // The person may have moved to another exercise while the clip was loading.
  if (id !== focusId || frame !== $("clip-frame")) return;
  clearClipUrl();
  $("clip-remove").hidden = !clip;
  $("clip-add-label").textContent = clip ? "↺ Replace clip" : "＋ Add your clip or photo";
  frame.hidden = !clip;
  if (!clip) return void (frame.innerHTML = "");
  clipUrl = URL.createObjectURL(new Blob([clip.bytes], { type: clip.type }));
  frame.innerHTML = clip.type.startsWith("video/")
    ? `<video src="${clipUrl}" autoplay muted loop playsinline controls preload="auto"></video>`
    : `<img src="${clipUrl}" alt="Your saved position photo for ${esc(moves[id].name)}">`;
}

async function addClip(input) {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const meta = $("clip-meta");
  if (!/^(video|image)\//.test(file.type)) return void (meta.textContent = "Choose a video or a photo.");
  if (file.size > maxClipBytes) {
    meta.textContent = "That clip is over 300 MB. Trim it in Photos (Edit → drag the ends) and add it again.";
    return;
  }
  const id = focusId;
  meta.textContent = "Saving to this phone…";
  try {
    await clipStore.put(id, { bytes: await file.arrayBuffer(), type: file.type, name: file.name, added: Date.now() });
    // Ask the browser not to clear saved clips when space runs low.
    navigator.storage?.persist?.().catch(() => {});
    meta.textContent = "Saved on this phone. It plays offline. It is not included in journal backups.";
  } catch (error) {
    console.warn("Could not save clip", error);
    meta.textContent = "Could not save. The phone may be low on space; try a shorter clip.";
  }
  showClip(id);
}

async function removeClip() {
  const id = focusId;
  try {
    await clipStore.remove(id);
  } catch (error) {
    console.warn("Could not remove clip", error);
  }
  showClip(id);
}
