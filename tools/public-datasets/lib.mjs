// Small readers for public-dataset converters: stored zip members, OpenEXR (scanline, NONE / ZIPS / ZIP, FLOAT or HALF).
// No dependencies (Node 18+ zlib).
import { openSync, readSync, closeSync, fstatSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync, inflateRawSync } from 'node:zlib';

// All members of one or more stored (uncompressed) zips, or of a folder tree: { name -> () => Buffer }.
export function openArchive(paths) {
  const out = new Map();
  for (const p of paths) {
    if (statSync(p).isDirectory()) {
      const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) {
        const r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) walk(join(d, e.name), r); else out.set(r, () => readFileSync(join(d, e.name))); } };
      walk(p, ''); continue;
    }
    const fd = openSync(p, 'r'), size = fstatSync(fd).size, rd = (pos, n) => { const b = Buffer.alloc(n); readSync(fd, b, 0, n, pos); return b; };
    const tail = rd(Math.max(0, size - 65536), Math.min(size, 65536)), e = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (e < 0) throw new Error(`${p}: not a zip`);
    let cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
    const z = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x06]), e);
    if (z >= 0) { cdSize = Number(tail.readBigUInt64LE(z + 40)); cdOff = Number(tail.readBigUInt64LE(z + 48)); }
    const cd = rd(cdOff, cdSize);
    for (let q = 0; q < cd.length && cd.readUInt32LE(q) === 0x02014b50;) {
      const meth = cd.readUInt16LE(q + 10), nl = cd.readUInt16LE(q + 28), xl = cd.readUInt16LE(q + 30), cl = cd.readUInt16LE(q + 32);
      let cs = cd.readUInt32LE(q + 20), lo = cd.readUInt32LE(q + 42); const us0 = cd.readUInt32LE(q + 24);
      const name = cd.toString('utf8', q + 46, q + 46 + nl);
      for (let r = q + 46 + nl, end = r + xl; r < end;) {
        const id = cd.readUInt16LE(r), sz = cd.readUInt16LE(r + 2);
        if (id === 1) { let s = r + 4; if (us0 === 0xffffffff) s += 8; if (cs === 0xffffffff) { cs = Number(cd.readBigUInt64LE(s)); s += 8; } if (lo === 0xffffffff) lo = Number(cd.readBigUInt64LE(s)); }
        r += 4 + sz;
      }
      q += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      out.set(name, () => {
        const h = rd(lo, 30), start = lo + 30 + h.readUInt16LE(26) + h.readUInt16LE(28), data = rd(start, cs);
        if (meth === 0) return data; if (meth === 8) return inflateRawSync(data);
        throw new Error(`${name}: zip method ${meth} not supported`);
      });
    }
    process.on('exit', () => { try { closeSync(fd); } catch { } });
  }
  return out;
}

const half = h => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
  return e === 0 ? s * 2 ** -14 * (f / 1024) : e === 31 ? (f ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + f / 1024); };

// OpenEXR scanline image -> { w, h, channels: { name: Float32Array(w*h) } } (row 0 = top)
export function readExr(buf) {
  if (buf.readUInt32LE(0) !== 20000630) throw new Error('not an OpenEXR file');
  if (buf[5] & 0x02) throw new Error('tiled EXR not supported');
  let p = 8; const str = () => { const e = buf.indexOf(0, p); const s = buf.toString('latin1', p, e); p = e + 1; return s; };
  const att = {};
  while (buf[p]) { const n = str(), t = str(), sz = buf.readUInt32LE(p); p += 4; att[n] = { t, v: buf.subarray(p, p + sz) }; p += sz; }
  p++;
  const chans = []; for (let q = 0, v = att.channels.v; v[q];) { const e = v.indexOf(0, q); const name = v.toString('latin1', q, e); q = e + 1; chans.push({ name, type: v.readInt32LE(q) }); q += 16; }
  const dw = att.dataWindow.v, x0 = dw.readInt32LE(0), y0 = dw.readInt32LE(4), w = dw.readInt32LE(8) - x0 + 1, h = dw.readInt32LE(12) - y0 + 1;
  const comp = att.compression.v[0], lines = { 0: 1, 2: 1, 3: 16 }[comp];
  if (!lines) throw new Error(`EXR compression ${comp} not supported (only none, ZIPS, ZIP)`);
  const nChunks = Math.ceil(h / lines), out = {}; for (const c of chans) out[c.name] = new Float32Array(w * h);
  const bpp = chans.map(c => (c.type === 1 ? 2 : 4));
  for (let k = 0; k < nChunks; k++) {
    const off = Number(buf.readBigUInt64LE(p + 8 * k)), y = buf.readInt32LE(off) - y0, size = buf.readInt32LE(off + 4);
    const n = Math.min(lines, h - y), raw = n * w * bpp.reduce((a, b) => a + b, 0);
    let d = buf.subarray(off + 8, off + 8 + size);
    if (size < raw) {
      const t = inflateSync(d); for (let i = 1; i < t.length; i++) t[i] = (t[i - 1] + t[i] - 128) & 255;
      const o = Buffer.alloc(t.length), hl = (t.length + 1) >> 1; for (let i = 0, a = 0, b = hl; i < t.length; i += 2) { o[i] = t[a++]; if (i + 1 < t.length) o[i + 1] = t[b++]; }
      d = o;
    }
    let q = 0;
    for (let l = 0; l < n; l++) for (let c = 0; c < chans.length; c++) {
      const dst = out[chans[c].name], row = (y + l) * w;
      if (chans[c].type === 2) for (let x = 0; x < w; x++, q += 4) dst[row + x] = d.readFloatLE(q);
      else if (chans[c].type === 1) for (let x = 0; x < w; x++, q += 2) dst[row + x] = half(d.readUInt16LE(q));
      else for (let x = 0; x < w; x++, q += 4) dst[row + x] = d.readUInt32LE(q);
    }
  }
  return { w, h, channels: out };
}
