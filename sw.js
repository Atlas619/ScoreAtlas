// Keeps the app on the iPad so it works without Wi-Fi (at a venue, say). The PDFs, lessons and markings are already
// on the iPad (store.js); this keeps the app's own files. The app always starts from the kept files, all of one version.
// A new version is fetched beside them and takes over only when every file has arrived whole (SUMS, their fingerprints):
// at once if nothing was touched since the app opened (index.html), else when it's opened next. Until 2026-12-24 every file
// came from the network by itself: on bad Wi-Fi an update left old and new files together, and the app didn't start.
const CACHE = "page-turner-v102";
const FILES = [
  "./", "index.html", "styles.css", "app.js", "listen.js", "store.js", "marks.js", "library.js", "motion.js", "share.js", "journal.js", "metronome.js", "pitch.js", "engine/notecheck.js", "pages.js", "importer.js", "reader.js", "pager.js", "notelisten.js", "tempoworker.js", "partnerworker.js", "tester.js", "engine/trouble.js",
  "audio/capture-worklet.js",
  "engine/features.js", "engine/fft.js", "engine/follower.js", "engine/belief.js", "engine/notematch.js", "engine/notebelief.js", "engine/notepace.js", "engine/hearing.js", "engine/keys.js", "engine/layout.js", "engine/barnumbers.js", "engine/hindsight.js", "engine/tempo.js", "engine/reread.js", "engine/testsession.js", "engine/partnerwatch.js", "engine/voters.js", "engine/notes.js", "engine/autocorrect.js", "engine/clefs.js", "engine/learnbars.js", "engine/learntrills.js", "engine/marker.js",
  "scanner.js", "scanworker.js", "engine/pagefinder.js", "engine/pagenet.js", "engine/pagenet.bin", "engine/photocheck.js", "engine/scanlive.js", "engine/scansheet.js", "engine/scanpage.js", "engine/upright.js",
  "engine/practice.js", "engine/recorder.js", "engine/score.js", "engine/scorelesson.js", "engine/search.js",
  "engine/synth.js", "engine/xml.js", "engine/lref.js",
  "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs", "vendor/fflate/fflate.js", "vendor/fonts/fonts.css", "vendor/fonts/atkinson-hyperlegible-latin-700-normal.woff2", "vendor/pdf-lib/pdf-lib.esm.min.js", "vendor/tfjs/tf.min.js", "vendor/basic-pitch/inference.js", "vendor/basic-pitch/toMidi.js", "vendor/basic-pitch/model.json", "vendor/basic-pitch/group1-shard1of1.bin",
  "samples/warm-ups.pdf", "samples/warm-ups.musicxml", "privacy.html", "support.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];

const SUMS = "795d51bc61 795d51bc61 8bfdb2b757 0a90180f9a e116418c3a b65e048d76 483d237bcd 5aae8fde61 82af54f100 87c4e83cb0 07d3f12909 f9574f6c30 67f33f2f6e 4c7254b1d7 232d7390fc a33d1ef137 c3972c818d 0ff2c87308 01216ae661 475f597551 fa8f2655b4 a352bdac4c d925504750 816645b854 24d764363d f4fd820f84 95eee19186 03517c9287 be16c110c9 b51aa8f692 332c7ff690 911a43951e b7399b1bf4 2cf524150b 51e9f86d65 442e428566 f2cca34eb0 de0198f2f8 fdf529fb3f 923901758f de80afdc76 6cf0f03767 9a8c1cfe37 5d98898353 5e1e8c203b 3d52656af7 0254bafe4a 3f81fcfb14 996a754878 507e452e43 b553ead487 a1c20292aa 2e602b5080 3653dda3b7 2d6d911457 8ef7d8796a b0e74d30a5 f64fe39df3 c556200231 3fc45f3178 a392ac58ca 70f4c10685 60509f7cba 5452dd78f5 4f05e1007c 44ec6f0110 bd88805178 8cc1f687e0 3812726cca d8e8b1e0e9 e58dd9b797 a184b4eb76 7e51311b70 eb5bd69250 1ed1aaee34 b142a95737 00d9cdb1b3 3fb953aff6 62e93e7de2 c2d0efdbad 74122a5ceb d8294512d5 2b0463cef1 a94f5e6277"; // written by `cd native && npm run build`

const WHOLE = "every-file-is-here"; // (kept beside the files, written last)
const numberOf = (cache) => +cache.split("-v")[1];
// every file that isn't kept yet; one that isn't this version's (the website changes just now, a page of a hotel's Wi-Fi) is refused
async function fill() {
  const cache = await caches.open(CACHE), sums = SUMS.split(" ");
  const right = async (res, i) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await res.clone().arrayBuffer())).slice(0, 5)].map((b) => b.toString(16).padStart(2, "0")).join("") === sums[i];
  try {
    await Promise.all(FILES.map(async (f, i) => {
      const kept = await cache.match(f);
      if (kept && await right(kept, i)) return;
      const res = await fetch(f, { cache: "no-cache" }); // ("no-cache": the website lets files be reused for 10 minutes)
      if (!res.ok || !await right(res, i)) throw new Error(`${f} isn't this version's`);
      await cache.put(f, res);
    }));
    await cache.put(WHOLE, new Response("yes"));
  } catch (err) {
    if (err.name === "QuotaExceededError") await caches.delete(CACHE); // no room: half a version helps nobody
    throw err;
  }
}
let filling = null;
const refill = () => (filling ||= fill().catch(() => {}).finally(() => { filling = null; }));

self.addEventListener("install", (e) => {
  e.waitUntil(fill().then(async () => {
    if ((await caches.keys()).some((k) => numberOf(k) < 74)) self.skipWaiting(); // versions before 74 mixed files: they go as soon as this one is complete
  }));
});

self.addEventListener("activate", (e) => { // (a newer version may be arriving already: only older ones go)
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => numberOf(k) < numberOf(CACHE)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { // index.html: nothing is touched there; but another window may be in use
  if (e.data === "now") e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((all) => { if (all.length < 2) return self.skipWaiting(); }));
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  const file = url.href.startsWith(self.registration.scope) ? url.pathname.slice(new URL(self.registration.scope).pathname.length) || "./" : "";
  const own = FILES.includes(file), fonts = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!own && !fonts) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE).catch(() => null); // (a damaged storage: the network)
    const hit = await cache?.match(own ? file : req).catch(() => null);
    if (hit && (!own || await cache.match(WHOLE).catch(() => null))) return hit;
    if (own) { // the iPad has thrown files away: all from the website, never some from here and some from there
      e.waitUntil(refill());
      return fetch(url.href, { cache: "no-cache" }).catch((err) => { if (hit) return hit; throw err; });
    }
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") cache?.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
