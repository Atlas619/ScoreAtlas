// Keeps the app on the iPad so it works without Wi-Fi (at a venue, say). The PDFs, lessons and markings are already
// on the iPad (store.js); this keeps the app's own files. The app always starts from the kept files, all of one version.
// A new version is fetched beside them and takes over only when every file has arrived whole (SUMS, their fingerprints):
// at once if nothing was touched since the app opened (app.js), else when it's opened next. Until 2026-12-24 every file
// came from the network by itself: on bad Wi-Fi an update left old and new files together, and the app didn't start.
const CACHE = "page-turner-v74";
const FILES = [
  "./", "index.html", "styles.css", "app.js", "listen.js", "store.js", "marks.js", "library.js", "share.js", "journal.js", "metronome.js", "pitch.js", "engine/notecheck.js", "pages.js", "importer.js", "reader.js", "pager.js", "notelisten.js", "tempoworker.js", "partnerworker.js", "tester.js", "engine/trouble.js",
  "audio/capture-worklet.js",
  "engine/features.js", "engine/fft.js", "engine/follower.js", "engine/belief.js", "engine/notematch.js", "engine/notebelief.js", "engine/notepace.js", "engine/hearing.js", "engine/keys.js", "engine/layout.js", "engine/barnumbers.js", "engine/hindsight.js", "engine/tempo.js", "engine/reread.js", "engine/testsession.js", "engine/partnerwatch.js", "engine/voters.js", "engine/notes.js", "engine/autocorrect.js", "engine/clefs.js", "engine/learnbars.js", "engine/learntrills.js", "engine/marker.js",
  "engine/practice.js", "engine/recorder.js", "engine/score.js", "engine/scorelesson.js", "engine/search.js",
  "engine/synth.js", "engine/xml.js", "engine/lref.js",
  "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs", "vendor/fflate/fflate.js", "vendor/fonts/fonts.css", "vendor/fonts/atkinson-hyperlegible-latin-700-normal.woff2", "vendor/pdf-lib/pdf-lib.esm.min.js", "vendor/tfjs/tf.min.js", "vendor/basic-pitch/inference.js", "vendor/basic-pitch/toMidi.js", "vendor/basic-pitch/model.json", "vendor/basic-pitch/group1-shard1of1.bin",
  "samples/warm-ups.pdf", "samples/warm-ups.musicxml", "privacy.html", "support.html", "doc.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];

const SUMS = "be34118c12 be34118c12 998c2d6d64 8baab8098b 58abdd4557 71e476ecbb 87cd547832 d052bb8c8b 12b2e580a8 585ed5c26e f9574f6c30 67f33f2f6e 4c7254b1d7 142ffdea2f c32e5382e1 f2a0641705 0ff2c87308 b1908c858d 475f597551 fa8f2655b4 a352bdac4c d925504750 816645b854 6dace09d2c f4fd820f84 d1edd1506b 03517c9287 be16c110c9 16edbee340 332c7ff690 88d94817c2 b7399b1bf4 6b37d83401 51e9f86d65 442e428566 f2cca34eb0 de0198f2f8 e192a62c6d 923901758f 95aa39c26c 6cf0f03767 9a8c1cfe37 5d98898353 5e1e8c203b 3d52656af7 0254bafe4a 27afe37a83 b1f4c51040 3fc45f3178 a392ac58ca 70f4c10685 60509f7cba 5452dd78f5 4f05e1007c 44ec6f0110 bd88805178 8cc1f687e0 3812726cca d8e8b1e0e9 e58dd9b797 a184b4eb76 7e51311b70 eb5bd69250 1ed1aaee34 b142a95737 00d9cdb1b3 3fb953aff6 89ad5a0aa6 c35490019a 9933306fbd 74122a5ceb d8294512d5 2b0463cef1 a94f5e6277"; // written by `cd native && npm run build`

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), sums = SUMS.split(" ");
    await Promise.all(FILES.map(async (f, i) => {
      const res = await fetch(f, { cache: "no-cache" }); // ("no-cache": the website lets files be reused for 10 minutes)
      const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", await res.clone().arrayBuffer())).slice(0, 5);
      if (!res.ok || [...sum].map((b) => b.toString(16).padStart(2, "0")).join("") !== sums[i]) throw new Error(`${f} isn't this version's`);
      await cache.put(f, res);
    }));
    if ((await caches.keys()).some((k) => +k.split("-v")[1] < 74)) self.skipWaiting(); // versions before 74 mixed files: they go as soon as this one is complete
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "now") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !fonts) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  })());
});
