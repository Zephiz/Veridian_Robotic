// X5 motion sensor data from the trailer of an original .insv file (read only).
// Trailer (end of file): ... [record data][u8 format][u8 id][u32 size] ... (zero padding between some records)
//                        [32 pad][u32 extra_size][u32 version][32-byte magic]
// Record 0x3 = IMU, 20-byte samples: u64 time (us), 3x accel, 3x gyro (offset-binary u16), about 1 kHz.
// Record 0x4 = frame exposure times, 16 bytes per frame; the first u64 is frame 0 (same clock as the IMU).
import { openSync, readSync, fstatSync, closeSync } from 'node:fs';

const MAGIC = '8db42d694ccc418790edff439fe026bf';

export function readTrailer(file, wanted = [3, 4]) {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size;
    const rd = (pos, len) => { const b = Buffer.alloc(len); readSync(fd, b, 0, len, pos); return b; };
    const h = rd(size - 72, 72);
    if (h.subarray(40).toString('latin1') !== MAGIC) throw new Error(`${file} has no Insta360 metadata trailer - use the original VID_..._00_....insv from the camera.`);
    const extra = h.readUInt32LE(32), out = new Map();
    let off = 72;
    while (off < extra) {
      const f = rd(size - off - 6, 6), id = f[1], len = f.readUInt32LE(2);
      if (len === 0 && id === 0 && f[0] === 0) { off += 6; continue; }
      if (len > extra) break;
      if (wanted.includes(id) && !out.has(id)) out.set(id, rd(size - off - 6 - len, len));
      off += len + 6;
    }
    return out;
  } finally { closeSync(fd); }
}

export function readImu(file) {
  const rec = readTrailer(file, [3, 4]);
  const g = rec.get(3), e = rec.get(4);
  if (!g || !e) throw new Error(`${file}: no gyro data found in the trailer.`);
  const t0 = Number(e.readBigUInt64LE(0)), n = Math.floor(g.length / 20);
  const T = new Float64Array(n), A = new Float32Array(3 * n), G = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const o = i * 20; T[i] = (Number(g.readBigUInt64LE(o)) - t0) / 1e6;
    for (let k = 0; k < 3; k++) { A[3 * i + k] = g.readUInt16LE(o + 8 + 2 * k) - 0x8000; G[3 * i + k] = g.readUInt16LE(o + 14 + 2 * k) - 0x8000; }
  }
  return { n, T, A, G, rate: (n - 1) / (T[n - 1] - T[0]) };
}

// Accel-magnitude spread per 0.5 s: about 0-10 while the robot stands, well above 15 while it walks.
export function activity(imu) {
  const bins = new Map();
  for (let i = 0; i < imu.n; i++) {
    const m = Math.hypot(imu.A[3 * i], imu.A[3 * i + 1], imu.A[3 * i + 2]), b = Math.floor(imu.T[i] * 2);
    let e = bins.get(b); if (!e) bins.set(b, e = { s: 0, ss: 0, c: 0 }); e.s += m; e.ss += m * m; e.c++;
  }
  return [...bins].sort((a, b) => a[0] - b[0]).map(([b, e]) => ({ t: b / 2, sd: Math.sqrt(Math.max(0, e.ss / e.c - (e.s / e.c) ** 2)) }));
}
export const WALK_SD = 15;

// Gyro bias from the still stretch at the start (the robot stands before the sync turn).
export function gyroBias(imu, act) {
  let i = act.findIndex(a => a.t >= 0 && a.t < 30 && a.sd < WALK_SD), j = i;
  while (j >= 0 && j + 1 < act.length && act[j + 1].sd < WALK_SD) j++;
  let t0 = 0, t1 = 5, from = 'first 5 s (no still start found)';
  if (i >= 0 && act[j].t + 0.5 - act[i].t >= 2) { t0 = act[i].t; t1 = act[j].t + 0.5; from = `still start ${t0.toFixed(1)}-${t1.toFixed(1)} s`; }
  const b = [0, 0, 0]; let c = 0;
  for (let k = 0; k < imu.n; k++) if (imu.T[k] >= t0 && imu.T[k] < t1) { for (let q = 0; q < 3; q++) b[q] += imu.G[3 * k + q]; c++; }
  return { bias: b.map(v => v / Math.max(1, c)), from, still: [t0, t1] };
}

// Yaw rate about gravity (raw gyro units): gyro . (-g_hat), g_hat from 1 s low-passed accel.
export function yawRate(imu, bias) {
  const W = new Float64Array(imu.n), lp = [imu.A[0], imu.A[1], imu.A[2]];
  for (let i = 0; i < imu.n; i++) {
    for (let k = 0; k < 3; k++) lp[k] += (imu.A[3 * i + k] - lp[k]) * 0.001;
    const nn = Math.hypot(lp[0], lp[1], lp[2]); let w = 0;
    for (let k = 0; k < 3; k++) w += (imu.G[3 * i + k] - bias[k]) * (-lp[k] / nn);
    W[i] = w;
  }
  return W;
}
