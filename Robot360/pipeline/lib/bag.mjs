// The robot's own recording of a run (ros2 bag on the NOS, started from the capture wizard): robot\<session>\*.db3
// in a session. Read only. Gives the same samples as a laptop pose log (lib/poselog.mjs), so the rest of the pipeline
// works unchanged.
//   /ODOM (nav_msgs/Odometry) is the localised pose in the map frame: frame_id "map", and it equals /tf map->base_link
//   (checked on 2026-12-07_office_l3_route). If /ODOM is empty, /tf map->base_link is used instead.
//   Times are the message header stamps (robot clock, seconds). The robot reports no localisation flag we can read
//   (drdds/msg/LocationStatus has no published layout), so samples carry loc = undefined ("not reported").
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const R2D = 180 / Math.PI;

export function findBags(dir) {
  if (!dir || !existsSync(dir)) return [];
  const out = [];
  const walk = (q, depth) => { for (const e of readdirSync(q, { withFileTypes: true })) {
    const p = join(q, e.name);
    if (e.isDirectory() && depth < 1) walk(p, depth + 1); else if (e.isFile() && /\.db3$/i.test(e.name) && statSync(p).size > 0) out.push(p);
  } };
  walk(dir, 0); return out.sort();
}

// CDR reader (little endian; alignment counted from after the 4-byte encapsulation header).
class Cdr {
  constructor(b) { this.b = b; this.o = 4; }
  al(n) { const r = (this.o - 4) % n; if (r) this.o += n - r; }
  u32() { this.al(4); const v = this.b.readUInt32LE(this.o); this.o += 4; return v; }
  i32() { this.al(4); const v = this.b.readInt32LE(this.o); this.o += 4; return v; }
  f64() { this.al(8); const v = this.b.readDoubleLE(this.o); this.o += 8; return v; }
  str() { const n = this.u32(), s = this.b.toString('utf8', this.o, this.o + Math.max(0, n - 1)); this.o += n; return s; }
  header() { const sec = this.i32(), ns = this.u32(); return { t: sec + ns / 1e9, frame: this.str() }; }
  pose() { const p = [this.f64(), this.f64(), this.f64()], [x, y, z, w] = [this.f64(), this.f64(), this.f64(), this.f64()];
    return { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)) * R2D }; }
}

async function openDb(file) {
  let sqlite;
  try { sqlite = await import('node:sqlite'); } catch { throw new Error(`Reading the on-board recording needs Node.js 22.13 or newer (this is ${process.version}): winget upgrade OpenJS.NodeJS.LTS`); }
  return new sqlite.DatabaseSync(file, { readOnly: true });
}

// { files, samples: [{ t, x, y, z, yaw (deg), loc: undefined }], nav: [], headers, footers, bad, source }
export async function readBagPoses(file) {
  const db = await openDb(file);
  try {
    const topic = name => db.prepare('SELECT id FROM topics WHERE name = ?').get(name)?.id;
    const rows = id => id === undefined ? [] : db.prepare('SELECT data FROM messages WHERE topic_id = ? ORDER BY timestamp').all(id);
    const samples = []; let bad = 0, source = '/ODOM';
    for (const r of rows(topic('/ODOM'))) {
      try { const d = new Cdr(Buffer.from(r.data)), h = d.header(); d.str();
        if (h.frame !== 'map') { bad++; continue; }
        samples.push({ t: h.t, ...d.pose(), loc: undefined });
      } catch { bad++; }
    }
    if (!samples.length) {
      source = '/tf map->base_link';
      for (const r of rows(topic('/tf'))) {
        try { const d = new Cdr(Buffer.from(r.data)), n = d.u32();
          for (let k = 0; k < n; k++) { const h = d.header(), child = d.str(), p = d.pose(); if (h.frame === 'map' && child === 'base_link') samples.push({ t: h.t, ...p, loc: undefined }); }
        } catch { bad++; }
      }
    }
    samples.sort((a, b) => a.t - b.t);
    return { files: [file], samples, nav: [], headers: [], footers: [], bad, source };
  } finally { db.close(); }
}
