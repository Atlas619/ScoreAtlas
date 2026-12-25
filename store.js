// Keeps taught pieces ("lessons") and the last opened PDF on this device, in the browser's own database.
// Nothing leaves the iPad.

const DB_NAME = "page-turner";
let opening = null;

function database() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      setTimeout(() => reject(new Error("the storage doesn’t answer")), 6000); // (Safari sometimes never answers: the app starts without it, and asks again at the next save)
      req.onupgradeneeded = () => {
        req.result.createObjectStore("lessons");
        req.result.createObjectStore("files");
      };
      req.onsuccess = () => { req.result.onclose = () => { opening = null; }; resolve(req.result); };
      req.onerror = () => reject(req.error);
    });
    opening.catch(() => { opening = null; });
  }
  return opening;
}

// The iPad can cut the connection while the app is in the background ("Connection to Indexed Database server lost"): from
// then on nothing was saved until the app was started again (2026-12-24). So: connect again and do it once more.
async function connected(work) {
  try { return await work(await database()); }
  catch (err) {
    if (err && !["InvalidStateError", "UnknownError", "AbortError"].includes(err.name)) throw err;
    opening = null;
    return work(await database());
  }
}

const run = (storeName, mode, action) => connected((db) => new Promise((resolve, reject) => {
  const tx = db.transaction(storeName, mode);
  const req = action(tx.objectStore(storeName));
  tx.oncomplete = () => resolve(req.result);
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
}));

export const loadLesson = (key) => run("lessons", "readonly", (s) => s.get(key)).catch(() => null);
export const saveLesson = (key, lesson) => run("lessons", "readwrite", (s) => s.put(lesson, key));
export const forgetLesson = (key) => run("lessons", "readwrite", (s) => s.delete(key));
export const loadLastFile = () => run("files", "readonly", (s) => s.get("last")).catch(() => null);
export const saveLastFile = (name, bytes) => run("files", "readwrite", (s) => s.put({ name, bytes }, "last"));

// Ask the browser not to clear our data when space runs low
export function keepData() {
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch {}
}

// The library: every PDF opened is kept (its bytes under "piece|<key>", a small description under "meta|<key>":
// { key, name, pages, added, opened, thumb }), and the setlists (a list of { id, name, items: [key, ...] })
export const savePiece = (key, name, bytes, meta) => run("files", "readwrite", (s) => { s.put({ name, bytes }, `piece|${key}`); return s.put(meta, `meta|${key}`); });
export const loadPiece = (key) => run("files", "readonly", (s) => s.get(`piece|${key}`)).catch(() => null);
export const loadMeta = (key) => run("files", "readonly", (s) => s.get(`meta|${key}`)).catch(() => null);
export const putMeta = (meta) => run("files", "readwrite", (s) => s.put(meta, `meta|${meta.key}`));
export const listMeta = () => run("files", "readonly", (s) => s.getAll(IDBKeyRange.bound("meta|", "meta|￿"))).catch(() => []);
export async function removePiece(key) {
  await run("files", "readwrite", (s) => { s.delete(`piece|${key}`); return s.delete(`meta|${key}`); });
  // and what the app learned about it: the lesson, Pencil markings, practice history
  await run("lessons", "readwrite", (s) => {
    s.delete(key); s.delete(`${key}|marks`); s.delete(`${key}|bookmarks`); s.delete(`${key}|ignore`); s.delete(`${key}|takes`); s.delete(`${key}|read`); s.delete(`${key}|bars`); s.delete(`${key}|pending`); s.delete(`${key}|own`); s.delete(`${key}|last`); s.delete(`${key}|evidence`); s.delete(`${key}|clefs`); s.delete(`${key}|tempo`); s.delete(`${key}|reread`); s.delete(`${key}|clean`);
    s.delete(IDBKeyRange.bound(`${key}|take|`, `${key}|take|\uffff`)); // kept recordings
    return s.delete(`${key}|practice`);
  }).catch(() => {});
}
export const loadSetlists = () => run("files", "readonly", (s) => s.get("setlists")).then((x) => x || []).catch(() => []);
export const saveSetlists = (lists) => run("files", "readwrite", (s) => s.put(lists, "setlists"));

export const entry = (storeName, key) => run(storeName, "readonly", (s) => s.get(key));
// Everything in a store as [key, value] pairs (the tests look at it)
export const entries = (storeName) => connected((db) => new Promise((resolve, reject) => {
  const tx = db.transaction(storeName, "readonly");
  const st = tx.objectStore(storeName);
  const keys = st.getAllKeys(), values = st.getAll();
  tx.oncomplete = () => resolve(keys.result.map((k, i) => [k, values.result[i]]));
  tx.onerror = () => reject(tx.error);
}));
export const keysIn = (storeName) => run(storeName, "readonly", (s) => s.getAllKeys());
// Puts a backup back: { store: [[key, a function that gives the value], ...] }. One value in memory at a time; all of
// them are kept or, when one can't be, none
export const putEntries = (all) => connected((db) => new Promise((resolve, reject) => {
  const tx = db.transaction(Object.keys(all), "readwrite");
  const list = Object.entries(all).flatMap(([name, pairs]) => pairs.map(([k, v]) => [tx.objectStore(name), k, v]));
  const next = (i) => {
    if (i === list.length) return;
    const [st, k, v] = list[i];
    try { st.put(v(), k).onsuccess = () => next(i + 1); } catch (err) { reject(err); tx.abort(); }
  };
  next(0);
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
}));

// A scan that isn't saved yet (scanner.js): "scan" lists its pages, "scan|..." holds their photos and pictures, written once each
const bytesOf = async (blob) => ({ type: blob.type, bytes: await blob.arrayBuffer() }), blobOf = (x) => new Blob([x.bytes], { type: x.type }); // (Safari has lost blobs kept as they are)
let scanTurn = Promise.resolve(); // one after the other: a draft still being written when the scan was saved came back as "not saved yet"
const inTurn = (work) => (scanTurn = scanTurn.then(work, work));
export const saveScan = (scan) => inTurn(() => writeScan(scan));
async function writeScan({ name, items, fresh }) {
  const have = new Set((await run("files", "readonly", (s) => s.getAllKeys(IDBKeyRange.bound("scan|", "scan|\uffff")))).map(String)), put = new Map(), list = [];
  for (const { photo, out, ...it } of items) {
    const p = `scan|photo|${photo.id}`, o = `scan|page|${it.id}`; if (!have.has(p) && !put.has(p)) put.set(p, await bytesOf(photo.blob)); if (out && (!have.has(o) || fresh.includes(it.id))) put.set(o, await bytesOf(out.blob)); have.delete(p); have.delete(o); list.push({ ...it, photo: photo.id, out: out && { w: out.w, h: out.h } });
  }
  const used = new Set(list.map((x) => `scan|photo|${x.photo}`)); return run("files", "readwrite", (s) => { for (const [k, v] of put) s.put(v, k); for (const k of have) if (!used.has(k)) s.delete(k); return s.put({ name, items: list }, "scan"); });
}
export const loadScan = () => inTurn(readScan);
async function readScan() {
  try {
    const scan = await run("files", "readonly", (s) => s.get("scan")), photos = new Map(), items = []; if (!scan) return null;
    for (const it of scan.items) { if (!photos.has(it.photo)) { const p = await entry("files", `scan|photo|${it.photo}`); if (p) photos.set(it.photo, { id: it.photo, blob: blobOf(p) }); } const o = it.out && (await entry("files", `scan|page|${it.id}`)); if (photos.has(it.photo) && (o || !it.out)) items.push({ ...it, photo: photos.get(it.photo), out: o ? { ...it.out, blob: blobOf(o) } : null }); }
    return { name: scan.name, items };
  } catch { return null; }
}
export const clearScan = () => inTurn(() => run("files", "readwrite", (s) => { s.delete("scan"); return s.delete(IDBKeyRange.bound("scan|", "scan|\uffff")); }));
