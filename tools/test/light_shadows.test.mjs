import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// CPU twin of the block light shadow volume: the flood fill levels, the compute pass and ls_shadow. The constants come
// from the shader; the flow below must be kept equal to it by hand.
const shaders = path.resolve(import.meta.dirname, '..', '..', 'shaders');
const read = rel => fs.readFileSync(path.join(shaders, rel), 'utf8');
const header = read('include/lighting/lightshadow.glsl');
const pass = read('program/shadowcomp_lightshadow.glsl');
const define = name => Number(header.match(new RegExp(`^#define ${name} ([\\d.]+)`, 'm'))[1]);
const DEPTH = define('LS_SHADOW_DEPTH');
const GAP_LO = define('LS_GAP_LO');
const GAP_HI = define('LS_GAP_HI');
const FADE_START = define('LS_FADE_START');
const FADE_END = define('LS_FADE_END');
const EMBEDDED = define('LS_EMBEDDED');

const AIR = 0;
const OPAQUE = 255;
const TORCH = 1;
const LAMP = 14;
// lf_emitter: level plus boost, capped at 15.
const LEVEL = { [TORCH]: 15, [LAMP]: 15 };
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// A closed box: the cells 0 and size - 1 of every axis are solid, the air is inside.
function world(sx, sy, sz) {
  const size = [sx, sy, sz];
  const n = sx * sy * sz;
  const w = {
    size, code: new Uint8Array(n), level: new Int8Array(n), source: new Array(n).fill(null), factor: new Float64Array(n),
    reads: null,
  };
  w.index = c => c[0] + sx * (c[1] + sy * c[2]);
  w.outside = c => c.some((v, i) => v < 0 || v >= size[i]);
  w.set = (c, code) => { w.code[w.index(c)] = code; };
  each(w, c => { if (c.some((v, i) => v === 0 || v === size[i] - 1)) w.set(c, OPAQUE); });
  return w;
}

function each(w, fn) {
  for (let z = 0; z < w.size[2]; z++) {
    for (let y = 0; y < w.size[1]; y++) {
      for (let x = 0; x < w.size[0]; x++) fn([x, y, z]);
    }
  }
}

function flood(w) {
  w.level.fill(0);
  for (let step = 0; step < 16; step++) {
    const next = Int8Array.from(w.level);
    each(w, c => {
      const i = w.index(c);
      if (w.code[i] === OPAQUE) return;
      let level = LEVEL[w.code[i]] ?? 0;
      for (const d of DIRS) {
        const nc = add(c, d);
        if (!w.outside(nc)) level = Math.max(level, w.level[w.index(nc)] - 1);
      }
      next[i] = level;
    });
    w.level = next;
  }
}

function code(w, c) {
  w.reads.voxel++;
  return w.code[w.index(c)];
}

function blocked(w, a, b) {
  const n = [0, 1, 2].map(j => Math.abs(b[j] - a[j]));
  const dir = [0, 1, 2].map(j => Math.sign(b[j] - a[j]));
  const k = [0, 0, 0];
  const c = [...a];
  for (let i = 1; i < n[0] + n[1] + n[2]; i++) {
    let ax = -1;
    for (let j = 0; j < 3; j++) {
      if (k[j] < n[j] && (ax < 0 || (2 * k[j] + 1) * n[ax] < (2 * k[ax] + 1) * n[j])) ax = j;
    }
    k[ax]++;
    c[ax] += dir[ax];
    if (code(w, c) === OPAQUE) return true;
  }
  return false;
}

function visible(w, cell, src) {
  if (!blocked(w, cell, src)) return true;
  let solid = 0;
  for (const d of DIRS) {
    const c = add(src, d);
    if (!w.outside(c) && code(w, c) !== AIR) solid++;
  }
  if (solid < EMBEDDED) return false;
  for (let j = 0; j < 3; j++) {
    const toward = Math.sign(cell[j] - src[j]);
    const c = [...src];
    c[j] += toward;
    if (toward !== 0 && code(w, c) !== OPAQUE && !blocked(w, cell, c)) return true;
  }
  return false;
}

// One voxel of the compute pass.
function update(w, cell) {
  const i = w.index(cell);
  const own = code(w, cell);
  if (own === OPAQUE) {
    w.source[i] = null;
    w.factor[i] = 0;
    return;
  }
  w.reads.field++;
  if (w.level[i] <= 0) {
    w.source[i] = null;
    w.factor[i] = 1;
    return;
  }
  const cand = [];
  const push = s => {
    const same = cand.find(o => o.off.join() === s.off.join());
    if (same) same.path = Math.min(same.path, s.path);
    else cand.push(s);
  };
  if (own !== AIR) push({ off: [0, 0, 0], path: 0 });
  for (const d of DIRS) {
    const nc = add(cell, d);
    if (w.outside(nc)) continue;
    w.reads.vis++;
    const s = w.source[w.index(nc)];
    if (s && s.path < 15) push({ off: add(s.off, d), path: s.path + 1 });
  }
  let seen = -100;
  let hidden = -100;
  let hiddenPath = 0;
  let best = -100;
  let keep = null;
  for (const s of cand) {
    const src = add(cell, s.off);
    if (w.outside(src)) continue;
    const sc = code(w, src);
    if (sc === AIR || sc === OPAQUE) continue;
    const l = LEVEL[sc] - s.path;
    if (l <= 0) continue;
    const vis = s.path >= FADE_END || visible(w, cell, src);
    if (vis) seen = Math.max(seen, l);
    else if (l > hidden) {
      hidden = l;
      hiddenPath = s.path;
    }
    const score = vis ? l + GAP_HI : l;
    if (score > best) {
      best = score;
      keep = s;
    }
  }
  const gap = Math.min(1, Math.max(0, (hidden - seen - GAP_LO) / (GAP_HI - GAP_LO)));
  const near = Math.min(1, Math.max(0, (FADE_END - hiddenPath) / (FADE_END - FADE_START)));
  w.source[i] = keep;
  w.factor[i] = 1 - DEPTH * gap * near;
}

// The red-black dispatches: one parity per frame.
function run(w, frames = 48) {
  flood(w);
  w.reads = { voxel: 0, field: 0, vis: 0 };
  for (let f = 0; f < frames; f++) {
    each(w, c => { if (((c[0] + c[1] + c[2] + f) & 1) === 0) update(w, c); });
  }
}

// ls_shadow without the window fade: 8 trilinear fetches, opaque voxels have no weight.
function shadow(w, pos, normal) {
  const g = pos.map((v, j) => v + normal[j] * 0.55 - 0.5);
  const i0 = g.map(Math.floor);
  const f = g.map((v, j) => v - i0[j]);
  let sum = 0;
  let weight = 0;
  for (let k = 0; k < 8; k++) {
    const o = [k & 1, (k >> 1) & 1, (k >> 2) & 1];
    const c = add(i0, o);
    if (w.outside(c)) continue;
    const i = w.index(c);
    if (w.code[i] === OPAQUE) continue;
    const wt = o.reduce((m, bit, j) => m * (bit ? f[j] : 1 - f[j]), 1);
    sum += w.factor[i] * wt;
    weight += wt;
  }
  return weight <= 0.0001 ? 1 : sum / weight;
}

// Sample points on every face of a solid or lamp block that touches air, edges and corners included.
function surfacePoints(w, keep = () => true) {
  const points = [];
  const steps = [0.02, 0.25, 0.5, 0.75, 0.98];
  each(w, c => {
    const own = w.code[w.index(c)];
    if (own === AIR || own === TORCH) return;
    for (const d of DIRS) {
      const nc = add(c, d);
      if (w.outside(nc) || w.code[w.index(nc)] !== AIR) continue;
      const a = d.findIndex(v => v !== 0);
      const [u, v] = [0, 1, 2].filter(j => j !== a);
      for (const s of steps) {
        for (const t of steps) {
          const pos = [...c];
          pos[a] += d[a] > 0 ? 1 : 0;
          pos[u] += s;
          pos[v] += t;
          if (keep(pos, d)) points.push({ pos, normal: d });
        }
      }
    }
  });
  return points;
}

function darkest(w, points) {
  let low = { m: 2 };
  for (const p of points) {
    const m = shadow(w, p.pos, p.normal);
    if (m < low.m) low = { m, ...p };
  }
  assert.ok(points.length > 0);
  return low;
}

const atLeast = (w, points, min) => {
  const low = darkest(w, points);
  assert.ok(low.m >= min, `${low.m.toFixed(3)} at ${low.pos} normal ${low.normal}`);
};

// Lit redstone lamps 3 apart in x and 4 apart in z in a smooth stone room. air is the gap between lamps and ceiling.
function lampRoom(air) {
  const w = world(16, 8, 19);
  const y = w.size[1] - 2 - air;
  for (let x = 2; x < w.size[0] - 1; x += 3) {
    for (let z = 2; z < w.size[2] - 1; z += 4) w.set([x, y, z], LAMP);
  }
  return w;
}

for (const air of [0, 1]) {
  test(`a lamp lit room stays even with ${air} blocks of air above the lamps`, () => {
    const w = lampRoom(air);
    run(w);
    atLeast(w, surfacePoints(w), 0.9);
  });
}

test('a pillar in the lamp room casts no shadow, because other lamps light its far side', () => {
  const w = lampRoom(1);
  for (let y = 1; y < w.size[1] - 1; y++) w.set([6, y, 8], OPAQUE);
  run(w);
  atLeast(w, surfacePoints(w), 0.9);
});

// One torch on the floor at x = 6 and a pillar two blocks toward +x.
function pillarRoom() {
  const w = world(20, 9, 15);
  w.set([6, 1, 7], TORCH);
  for (let y = 1; y <= 3; y++) w.set([8, y, 7], OPAQUE);
  return w;
}
const floorAt = (w, x, z) => shadow(w, [x, 1, z], [0, 1, 0]);

test('a pillar beside a single torch darkens its far side and leaves the lit side', () => {
  const w = pillarRoom();
  run(w);
  for (const x of [9.5, 10.5, 11.5]) assert.ok(floorAt(w, x, 7.5) < 0.6, `floor behind the pillar at ${x}: ${floorAt(w, x, 7.5)}`);
  assert.ok(shadow(w, [9, 2.5, 7.5], [1, 0, 0]) < 0.6, 'the back face of the pillar');
  atLeast(w, surfacePoints(w, pos => pos[0] <= 8), 0.9);
});

test('the pillar shadow has a soft edge', () => {
  const w = pillarRoom();
  run(w);
  const across = [];
  for (let z = 7.5; z <= 10.5; z += 0.125) across.push(floorAt(w, 10.5, z));
  assert.ok(across[0] < 0.6 && across.at(-1) >= 0.9, `${across[0]} to ${across.at(-1)}`);
  for (let i = 1; i < across.length; i++) assert.ok(Math.abs(across[i] - across[i - 1]) <= 0.15, `jump at sample ${i}: ${across}`);
});

test('a second torch behind the pillar lifts the shadow', () => {
  const w = pillarRoom();
  w.set([11, 1, 7], TORCH);
  run(w);
  atLeast(w, surfacePoints(w), 0.9);
});

test('the shadow goes away when the pillar or the torch goes away', () => {
  for (const cells of [[[8, 1, 7], [8, 2, 7], [8, 3, 7]], [[6, 1, 7]]]) {
    const w = pillarRoom();
    run(w);
    for (const c of cells) w.set(c, AIR);
    run(w);
    atLeast(w, surfacePoints(w), 0.9);
  }
});

test('a lamp set flush into the floor, a wall or the ceiling does not shadow its own surface', () => {
  for (const cell of [[7, 0, 7], [0, 3, 7], [7, 6, 7]]) {
    const w = world(15, 7, 15);
    w.set(cell, LAMP);
    run(w);
    atLeast(w, surfacePoints(w), 0.9);
  }
});

test('the source packing in the shader round trips every offset and path length', () => {
  assert.match(pass, /\(s\.x \+ 16\) \| \(\(s\.w & 7\) << 5\), \(s\.y \+ 16\) \| \(\(s\.w >> 3\) << 5\), s\.z \+ 16/);
  assert.match(pass, /\(b\.x >> 5\) \| \(\(b\.y >> 5\) << 3\)/);
  for (let v = -15; v <= 15; v++) {
    for (let path = 0; path < 16; path++) {
      const b = [(v + 16) | ((path & 7) << 5), (v + 16) | ((path >> 3) << 5), v + 16];
      assert.ok(b.every(x => x >= 0 && x <= 255));
      assert.deepEqual([(b[0] & 31) - 16, (b[1] & 31) - 16, b[2] - 16, (b[0] >> 5) | ((b[1] >> 5) << 3)], [v, v, v, path]);
    }
  }
});

test('the multiplier does not depend on the angle between a surface and its light', () => {
  const body = header.slice(header.indexOf('float ls_shadow('));
  assert.deepEqual(body.match(/\bn\b/g), ['n', 'n'], 'the normal may only offset the sample position');
});
