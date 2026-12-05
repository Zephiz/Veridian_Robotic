// Downloads a small part of one Holo360D scene (https://huggingface.co/datasets/ouou123/Holo360D, CC BY-NC 4.0:
// internal testing only, never in client material) without downloading the whole 8-60 GB zip: it reads the zip's
// table of contents with HTTP range requests and fetches only the members we need:
//   rgb/*.jpg (all 360 frames), poses/*.txt (all), depth/pointcloud_depth/*.exr (every Nth frame, for the point cloud)
// They are written as plain (stored) zip files of at most --part-mb each, so they can be copied around in a few files.
//   node tools/public-datasets/holo360d-fetch.mjs [--scene test/Indoor_016] [--out <folder>] [--depth-every 8] [--part-mb 380]
// Node 18+, no dependencies. Every member is CRC-checked against the source zip. Re-running skips finished parts.
import { mkdirSync, openSync, writeSync, closeSync, renameSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const SCENE = opt('--scene', 'test/Indoor_016'), NAME = SCENE.split('/').pop();
const OUT = resolve(opt('--out', join('holo360d', NAME))), DEPTH_EVERY = +opt('--depth-every', 8), PART = +opt('--part-mb', 380) * 1e6;
const URL_ = opt('--url', `https://huggingface.co/datasets/ouou123/Holo360D/resolve/main/${SCENE}.zip`);

const CRC_T = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

async function range(a, b, tries = 5) {
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(URL_, { headers: { Range: `bytes=${a}-${b}` }, redirect: 'follow' });
      if (r.status !== 206) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer()); if (buf.length !== b - a + 1) throw new Error(`short read ${buf.length}/${b - a + 1}`);
      return buf;
    } catch (e) { if (k >= tries) throw e; await new Promise(r => setTimeout(r, 1000 * 2 ** k)); }
  }
}

// ---- table of contents (zip64 aware)
const head = await fetch(URL_, { method: 'HEAD', redirect: 'follow' }); const size = +head.headers.get('content-length');
if (!size) throw new Error(`no size for ${URL_} (HTTP ${head.status})`);
const tail = await range(Math.max(0, size - 65536), size - 1);
let e = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); if (e < 0) throw new Error('not a zip (no end record)');
let n = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
const z = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x06]), e);
if (z >= 0) { n = Number(tail.readBigUInt64LE(z + 32)); cdSize = Number(tail.readBigUInt64LE(z + 40)); cdOff = Number(tail.readBigUInt64LE(z + 48)); }
const cd = await range(cdOff, cdOff + cdSize - 1), members = [];
for (let p = 0; p < cd.length && cd.readUInt32LE(p) === 0x02014b50;) {
  const meth = cd.readUInt16LE(p + 10), crc = cd.readUInt32LE(p + 16), nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32);
  let cs = cd.readUInt32LE(p + 20), us = cd.readUInt32LE(p + 24), lo = cd.readUInt32LE(p + 42);
  const name = cd.toString('utf8', p + 46, p + 46 + nl);
  for (let q = p + 46 + nl, end = q + xl; q < end;) {
    const id = cd.readUInt16LE(q), sz = cd.readUInt16LE(q + 2);
    if (id === 1) { let r = q + 4; if (us === 0xffffffff) { us = Number(cd.readBigUInt64LE(r)); r += 8; } if (cs === 0xffffffff) { cs = Number(cd.readBigUInt64LE(r)); r += 8; } if (lo === 0xffffffff) lo = Number(cd.readBigUInt64LE(r)); }
    q += 4 + sz;
  }
  members.push({ name, meth, crc, cs, us, lo }); p += 46 + nl + xl + cl;
}
console.log(`${URL_}\n  ${(size / 1e9).toFixed(2)} GB, ${members.length} of ${n} members listed`);

const by = re => members.filter(m => re.test(m.name)).sort((a, b) => (a.name < b.name ? -1 : 1));
const depth = by(/\/depth\/pointcloud_depth\/[^/]+\.exr$/).filter((_, i) => i % DEPTH_EVERY === 0);
const want = [...by(/\/poses\/[^/]+\.txt$/), ...by(/\/rgb\/[^/]+\.jpg$/), ...depth];
for (const m of want) if (m.meth !== 0) throw new Error(`${m.name} is compressed (method ${m.meth}); only stored members are supported`);
const total = want.reduce((s, m) => s + m.cs, 0);
console.log(`  taking ${want.length} members (${depth.length} depth maps, every ${DEPTH_EVERY}th), ${(total / 1e6).toFixed(0)} MB`);

// ---- split into parts, write each as a stored zip (no zip64 needed: parts stay < 4 GB)
const parts = []; let cur = null;
for (const m of want) { if (!cur || cur.bytes + m.cs > PART) parts.push(cur = { files: [], bytes: 0 }); cur.files.push(m); cur.bytes += m.cs + 30 + m.name.length; }
mkdirSync(OUT, { recursive: true });
const manifest = { source: URL_, licence: 'CC BY-NC 4.0 (Holo360D): internal testing only', scene: NAME, depthEvery: DEPTH_EVERY, parts: [] };
let done = 0; const t0 = Date.now();
for (const [k, part] of parts.entries()) {
  const file = join(OUT, `${NAME}_part${k + 1}.zip`); manifest.parts.push({ file: `${NAME}_part${k + 1}.zip`, members: part.files.length });
  if (existsSync(file)) { console.log(`  ${file} already there`); done += part.bytes; continue; }
  const tmp = file + '.partial', fd = openSync(tmp, 'w'); let off = 0; const central = [];
  const queue = part.files.slice(), out = new Map(); let next = 0;
  const worker = async () => { while (queue.length) { const m = queue.shift(); const lh = await range(m.lo, m.lo + 29);
    const s = m.lo + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28); const data = await range(s, s + m.cs - 1);
    if (crc32(data) !== m.crc) throw new Error(`${m.name}: CRC mismatch`); out.set(m.name, data); } };
  const workers = Array.from({ length: 6 }, worker);
  const flush = () => { while (next < part.files.length && out.has(part.files[next].name)) {
    const m = part.files[next++], data = out.get(m.name); out.delete(m.name); const nm = Buffer.from(m.name);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(10, 4); h.writeUInt32LE(m.crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    writeSync(fd, h); writeSync(fd, nm); writeSync(fd, data); central.push({ m, nm, off, len: data.length }); off += 30 + nm.length + data.length;
    done += data.length + 30 + nm.length; } };
  const timer = setInterval(() => { flush(); process.stdout.write(`\r  part ${k + 1}/${parts.length}: ${(done / 1e6).toFixed(0)} of ${(total / 1e6).toFixed(0)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s   `); }, 1000);
  try { await Promise.all(workers); } finally { clearInterval(timer); }
  flush();
  const cdStart = off; for (const c of central) {
    const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(10, 6); h.writeUInt32LE(c.m.crc, 16);
    h.writeUInt32LE(c.len, 20); h.writeUInt32LE(c.len, 24); h.writeUInt16LE(c.nm.length, 28); h.writeUInt32LE(c.off, 42);
    writeSync(fd, h); writeSync(fd, c.nm); off += 46 + c.nm.length;
  }
  const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(central.length, 8); eocd.writeUInt16LE(central.length, 10);
  eocd.writeUInt32LE(off - cdStart, 12); eocd.writeUInt32LE(cdStart, 16); writeSync(fd, eocd); closeSync(fd); renameSync(tmp, file);
  console.log(`\n  wrote ${file} (${central.length} members, ${((off + 22) / 1e6).toFixed(0)} MB)`);
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`done: ${OUT}`);
