// Getting things out of ScoreAtlas and back in: a backup of everything (library, lessons, markings, practice history,
// setlists, settings) as one file; a PDF with the Pencil markings drawn in (for a teacher); a recording as a WAV file.
// Files are handed to the iPad's share sheet (AirDrop, Mail, Save to Files, iCloud Drive) or downloaded.

import { Zip, ZipPassThrough, ZipDeflate, unzipSync, strToU8, strFromU8 } from "./vendor/fflate/fflate.js";
import { keysIn, entry, putEntries } from "./store.js";

// ---------- Handing a file to the person ----------
export async function shareFile(bytes, name, type) {
  const file = new File([bytes], name, { type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return "shared";
    }
  } catch (err) {
    if (err && err.name === "AbortError") return "cancelled";
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "downloaded";
}

// ---------- Backup ----------
const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
const SETTINGS_KEYS = ["pt-settings", "pt-view", "pt-welcomed", "pt-partner"];

// Everything as a zip: scoreatlas.json (the structure) and bin/<n> (the binary parts: PDFs, the learned sound).
// only: { keys, setlist } for sharing a setlist: just those pieces (their PDFs, sheet music and markings, not practice
// history) and that one setlist, without settings. The same file opens with Library → Add or Settings → Restore.
// One piece in memory at a time: a big library took four times its size, too much for an iPad (2026-12-24).
export async function makeBackup(only = null) {
  const parts = [];
  let bins = 0;
  const zip = new Zip((err, bytes) => { if (err) throw err; parts.push(new Blob([bytes])); });
  const put = (file, bytes) => { zip.add(file); file.push(bytes, true); };
  const encode = (v) => {
    if (v instanceof ArrayBuffer) v = new Uint8Array(v);
    if (ArrayBuffer.isView(v)) {
      put(new ZipPassThrough(`bin/${bins}`), new Uint8Array(v.buffer, v.byteOffset, v.byteLength)); // PDFs and sound features hardly compress
      return { __bin: bins++, t: v.constructor.name };
    }
    if (Array.isArray(v)) return v.map(encode);
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = encode(v[k]); return o; }
    return v;
  };
  const data = { app: "ScoreAtlas", version: 1, made: new Date().toISOString(), stores: {}, settings: {} };
  const keys = only ? new Set(only.keys) : null;
  const wanted = (store, k) => {
    if (/^(tester|scan)\b/.test(String(k))) return false; // test sessions waiting to be sent (tester builds), and a scan not saved yet: not part of a backup
    if (!keys) return true;
    k = String(k);
    if (store === "files") return k.startsWith("piece|") || k.startsWith("meta|") ? keys.has(k.slice(k.indexOf("|") + 1)) : false;
    return keys.has(k) || (k.endsWith("|marks") && keys.has(k.slice(0, -6)));
  };
  for (const name of ["lessons", "files"]) {
    data.stores[name] = [];
    for (const k of await keysIn(name)) {
      if (!wanted(name, k)) continue;
      const v = await entry(name, k);
      if (v !== undefined) data.stores[name].push([k, encode(v)]);
    }
  }
  if (only && only.setlist) data.stores.files.push(["setlists", [only.setlist]]);
  if (only) data.shared = only.setlist ? only.setlist.name : true;
  else for (const k of SETTINGS_KEYS) { try { const v = localStorage.getItem(k); if (v !== null) data.settings[k] = v; } catch {} }
  put(new ZipDeflate("scoreatlas.json", { level: 6 }), strToU8(JSON.stringify(data)));
  zip.end();
  const pieces = data.stores.files.filter(([k]) => String(k).startsWith("meta|")).length;
  return { file: new Blob(parts), pieces };
}

// The pianist's markings and the sender's on one page, each stroke once
function bothMarks(mine, theirs) {
  const pages = { ...((mine && mine.pages) || {}) };
  for (const [p, list] of Object.entries((theirs && theirs.pages) || {})) {
    const have = new Set((pages[p] || []).map((m) => JSON.stringify(m)));
    pages[p] = [...(pages[p] || []), ...list.filter((m) => !have.has(JSON.stringify(m)))];
  }
  return { v: 1, ...mine, pages };
}

// Puts a backup back (what's on the iPad is kept; pieces in both are replaced by the backup's). Music shared by somebody
// else replaces nothing: a piece the pianist has already keeps its sheet music and gets the sender's markings added to
// its own (their own were lost before 2026-12-24), and it changes no settings.
export async function restoreBackup(bytes) {
  const part = (name) => unzipSync(bytes, { filter: (f) => f.name === name })[name];
  let json, data;
  try { json = part("scoreatlas.json"); } catch {}
  if (!json) throw new Error("This isn’t a ScoreAtlas backup file.");
  try { data = JSON.parse(strFromU8(json)); } catch { throw new Error("This backup is damaged."); }
  if (!data || data.app !== "ScoreAtlas" || !data.stores) throw new Error("This isn’t a ScoreAtlas backup file.");
  const decode = (v) => {
    if (v && typeof v === "object" && !Array.isArray(v) && "__bin" in v) {
      const T = TYPED[v.t] || Uint8Array;
      let raw;
      try { raw = part(`bin/${v.__bin}`); } catch {}
      if (!raw) throw new Error("This backup is damaged.");
      return new T(raw.buffer, raw.byteOffset, raw.byteLength / T.BYTES_PER_ELEMENT);
    }
    if (Array.isArray(v)) return v.map(decode);
    if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = decode(v[k]); return o; }
    return v;
  };
  const put = {}; // (all written in one go, each piece unpacked when its turn comes: a damaged file changes nothing)
  const lists = ["lessons", "files"].map((name) => [name, (data.stores[name] || []).map(([k, v]) => [String(k), () => decode(v)])]);
  for (const [name, all] of lists) {
    let list = all;
    if (data.shared) {
      list = [];
      for (const [k, v] of all) {
        const mine = k === "setlists" ? undefined : await entry(name, k);
        if (mine === undefined) list.push([k, v]);
        else if (k.endsWith("|marks")) list.push([k, () => bothMarks(mine, v())]);
      }
    }
    // setlists are merged, not replaced
    if (name === "files") {
      const mine = await entry("files", "setlists");
      const theirs = list.find(([k]) => k === "setlists");
      if (mine && theirs) {
        const lists = theirs[1](), ids = new Set(lists.map((s) => s.id));
        theirs[1] = () => [...lists, ...mine.filter((s) => !ids.has(s.id))];
      }
    }
    put[name] = list;
  }
  await putEntries(put);
  // only the settings a backup writes: a file made by somebody else could otherwise send the pianist's PDFs to another reader
  if (!data.shared) for (const k of SETTINGS_KEYS) { const v = (data.settings || {})[k]; try { if (typeof v === "string") localStorage.setItem(k, k === "pt-partner" ? JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...JSON.parse(v) }) : v); } catch {} } // (with a partner or alone: a choice for each piece)
  const keys = (data.stores.files || []).map(([k]) => String(k)).filter((k) => k.startsWith("meta|")).map((k) => k.slice(5));
  return { pieces: keys.length, keys, made: data.made, shared: data.shared || null };
}

// ---------- A recording as a WAV file ----------
export function wavFile(samples, rate) {
  const n = samples.length, out = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at, s) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); text(8, "WAVE");
  text(12, "fmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, rate, true); out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  text(36, "data"); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), true);
  return new Uint8Array(out.buffer);
}

// ---------- A PDF of the pages with the markings drawn in ----------
// pdf: the open PDF.js document; drawMarks(ctx, page, w, h): paints that page's markings
export async function markedPdf(pdf, drawMarks, onProgress = () => {}) {
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    onProgress(n, pdf.numPages);
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2.2, 2400 / Math.max(base.width, base.height)); // about 160 dots per inch
    const vp = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    drawMarks(ctx, n, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height, wPt: base.width, hPt: base.height });
    c.width = c.height = 0;
    page.cleanup();
  }
  return buildPdf(pages);
}

// A plain PDF with one JPEG picture per page
export function buildPdf(pages) {
  const parts = [], offsets = [];
  let size = 0;
  const add = (x) => { const b = typeof x === "string" ? strToU8(x, true) : x; parts.push(b); size += b.length; };
  const obj = (n, body) => { offsets[n] = size; add(`${n} 0 obj\n`); for (const b of [].concat(body)) add(b); add("\nendobj\n"); };
  add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const count = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${count} >>`);
  pages.forEach((p, i) => {
    const pg = 3 + i * 3, img = pg + 1, content = pg + 2;
    const draw = `q ${p.wPt.toFixed(2)} 0 0 ${p.hPt.toFixed(2)} 0 0 cm /Im0 Do Q`;
    obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.wPt.toFixed(2)} ${p.hPt.toFixed(2)}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>`);
    obj(img, [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, "\nendstream"]);
    obj(content, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const total = 3 + count * 3;
  const xref = size;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) table += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  add(table);
  add(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const b of parts) { out.set(b, at); at += b.length; }
  return out;
}
