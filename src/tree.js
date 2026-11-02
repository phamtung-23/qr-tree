import * as THREE from 'three';
import { createRandom } from './random.js';
import { patchMaterial } from './materials.js';
import { getTexture, createBladeGeometry } from './textures.js';

// How the trick works: every QR module is one ground tile. Dark modules get
// something dark directly above them (leaves inside the crown, grass outside),
// light modules stay open to the sky. Seen straight from above, the garden is
// the QR code; seen from the side, it is a tree.

export const TILE_H = 0.32;
const STEP = 1.25; // vertical spacing between leaf clumps in a column

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _dir = new THREE.Vector3();

const NEIGHBORS = [
  [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
  [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2],
];

/**
 * @param matrix  QR matrix from createQrMatrix
 * @param look    season look from getLook
 * @param seed    hash of the text (same text → same tree)
 * @param regrow  'all' grows everything from the ground, 'season' keeps the
 *                trunk and only re-sprouts leaves and grass quickly
 */
export function buildGarden(matrix, look, { seed, regrow = 'all' }) {
  const N = matrix.size;
  const half = (N - 1) / 2;
  const shape = createRandom(seed);
  const rand = createRandom(seed ^ 0x9e3779b9);
  const quick = regrow === 'season';
  const growScale = quick ? 0.45 : 1;
  const groundY = TILE_H;

  // ---- crown: a rounded cone — broad near the bottom, tapering to a tip, so
  // tree + platform read as a calm triangle. Gentle lumps keep it organic.
  const crownBase = groundY + N * 0.34;
  const crownTop = groundY + N * 1.3;
  const crownRadius = N * 0.44;
  const ph = Array.from({ length: 3 }, () => shape.range(0, Math.PI * 2));
  const radiusAt = (y, a) => {
    const t = (y - crownBase) / (crownTop - crownBase);
    if (t <= 0 || t >= 1) return 0;
    const taper = Math.pow(1 - t, 0.7) * Math.min(1, Math.sqrt(t / 0.12));
    const lumps = 1 + 0.08 * Math.sin(5 * a + ph[0] + t * 4) + 0.04 * Math.sin(3 * a + ph[1]) + 0.05 * Math.sin(t * 16 + ph[2]);
    return crownRadius * taper * lumps;
  };
  // Below 1 means inside the crown; the smaller, the deeper inside.
  const crownField = (x, y, z) => {
    const r = radiusAt(y, Math.atan2(z, x));
    return r <= 0 ? Infinity : (x * x + z * z) / (r * r);
  };
  const Htop = crownTop - groundY;
  const columnRange = (x, z) => {
    let lo = null;
    let hi = null;
    for (let y = crownBase; y <= crownTop; y += STEP / 2) {
      if (crownField(x, y, z) < 1) {
        lo ??= y;
        hi = y;
      }
    }
    return lo === null ? null : { lo, hi };
  };

  // Grass grows on dark modules in a band around the edge and on the finder
  // patterns (which become rings of grass); under the heart of the tree the
  // ground is bare stone. A grassy module can still have leaves high above it.
  const finderZone = (r, c) => (r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8);
  const grassFrom = N * 0.36;

  // ---- cells ---------------------------------------------------------------
  const cells = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = c - half;
      const z = r - half;
      const range = columnRange(x, z);
      const dark = matrix.isDark(r, c);
      const canopy = range !== null;
      const grass = dark && (finderZone(r, c) || !canopy || Math.hypot(x, z) > grassFrom);
      cells.push({ r, c, x, z, range, dark, canopy, grass });
    }
  }
  const at = (r, c) => (r >= 0 && c >= 0 && r < N && c < N ? cells[r * N + c] : null);

  // Trunk: a dark module under the crown near the centre, preferably
  // surrounded by dark ones.
  let trunk = null;
  let best = Infinity;
  for (const cell of cells) {
    if (!cell.dark || !cell.canopy || cell.grass) continue;
    let light = 0;
    for (const [dr, dc] of NEIGHBORS.slice(0, 4)) if (!at(cell.r + dr, cell.c + dc)?.dark) light++;
    const score = Math.hypot(cell.x, cell.z) + light * 0.7;
    if (score < best) {
      best = score;
      trunk = cell;
    }
  }

  // ---- twig skeleton: cheapest paths from the trunk, preferring dark modules
  const dist = new Float32Array(N * N).fill(Infinity);
  const parent = new Int32Array(N * N).fill(-1);
  const trunkIdx = trunk.r * N + trunk.c;
  dist[trunkIdx] = 0;
  const heap = new MinHeap();
  heap.push(0, trunkIdx);
  while (heap.size) {
    const [d, idx] = heap.pop();
    if (d > dist[idx]) continue;
    const cell = cells[idx];
    for (const [dr, dc, step] of NEIGHBORS) {
      const next = at(cell.r + dr, cell.c + dc);
      if (!next || !next.canopy) continue;
      const nIdx = next.r * N + next.c;
      const nd = d + step * (next.dark ? 1 : 2.5);
      if (nd < dist[nIdx]) {
        dist[nIdx] = nd;
        parent[nIdx] = idx;
        heap.push(nd, nIdx);
      }
    }
  }

  const canopyDark = cells.filter((cell) => cell.dark && cell.canopy);
  let maxDist = 1;
  for (const cell of canopyDark) {
    const d = dist[cell.r * N + cell.c];
    if (Number.isFinite(d)) maxDist = Math.max(maxDist, d);
  }
  const depthOf = (cell) => {
    const d = dist[cell.r * N + cell.c];
    return Number.isFinite(d) ? d / maxDist : 1;
  };
  const nodeY = (cell) => cell.range.lo + (cell.range.hi - cell.range.lo) * 0.3;

  // ---- leaves ----------------------------------------------------------------
  const kinds = look.kinds;
  const totalWeight = kinds.reduce((sum, k) => sum + k.weight, 0);
  const pickKind = () => {
    let roll = rand.next() * totalWeight;
    for (let i = 0; i < kinds.length; i++) {
      roll -= kinds[i].weight;
      if (roll <= 0) return i;
    }
    return kinds.length - 1;
  };
  const leafBuckets = kinds.map(() => []);
  const spawn = [];

  const addLeaf = (kindIdx, item) => leafBuckets[kindIdx].push(item);
  const tint = (hex, shade) => new THREE.Color(hex).multiplyScalar(shade * rand.range(0.92, 1.06));

  const addClump = (x, y, z, { cap = false, shade = 1, delay }) => {
    for (let i = 0; i < (cap ? 5 : 4); i++) {
      const kindIdx = pickKind();
      const kind = kinds[kindIdx];
      const capLeaf = cap && i === 0;
      const jitter = capLeaf ? 0.05 : 0.26;
      addLeaf(kindIdx, {
        x: x + rand.range(-jitter, jitter),
        y: capLeaf ? y + 0.12 : y + (cap ? rand.range(-0.55, 0.05) : rand.range(-0.4, 0.4)),
        z: z + rand.range(-jitter, jitter),
        yaw: rand.range(0, Math.PI * 2),
        tilt: capLeaf ? rand.range(0, 0.25) : cap ? rand.range(0.1, 0.8) : rand.range(0.3, 1.4),
        roll: rand.range(-0.35, 0.35),
        size: kind.size * rand.range(0.85, 1.15) * (capLeaf ? 1.12 : 1),
        color: tint(rand.pick(kind.colors), shade),
        delay: delay + rand.range(0, 0.25),
      });
    }
  };

  const interiorChance = Math.min(0.15, (0.15 * 25) / N);

  // Winter: flattened puffs of snow resting on clumps and in the grass.
  const snowItems = [];
  const addSnow = (x, y, z, size, delay) =>
    snowItems.push({
      x: x + rand.range(-0.12, 0.12),
      y,
      z: z + rand.range(-0.12, 0.12),
      yaw: rand.range(0, Math.PI * 2),
      sx: size * rand.range(0.85, 1.15),
      sy: size * rand.range(0.16, 0.24),
      color: new THREE.Color(rand.pick(look.snow.colors)),
      delay,
    });

  for (const cell of canopyDark) {
    const { x, z, range } = cell;
    const top = range.hi + rand.range(0, 0.35);
    const baseDelay = (quick ? 0.05 : 0.35) + depthOf(cell) * 1.1 * growScale;
    const delayAt = (y) => baseDelay + ((y - groundY) / Htop) * 0.3 * growScale;

    addClump(x, top, z, { cap: true, delay: delayAt(top) });
    spawn.push(new THREE.Vector3(x, top - 0.5, z));
    // Snow nestles into the top clump, so needles poke through its edges.
    if (look.snow && rand.chance(look.snow.caps)) addSnow(x, top + 0.02, z, 1.05, delayAt(top) + 0.4);
    const ny = nodeY(cell);
    addClump(x, ny, z, { shade: 0.82, delay: delayAt(ny) });

    for (let y = top - STEP; y >= range.lo - 0.01; y -= STEP) {
      const f = crownField(x, y, z);
      const surface = f > 0.5 || y - range.lo < STEP;
      if (!rand.chance(surface ? 0.65 : interiorChance)) continue;
      const shade = 0.76 + 0.24 * Math.min(1, f);
      const cy = y + rand.range(-0.25, 0.25);
      addClump(x, cy, z, { shade, delay: delayAt(cy) });
      if (surface && cy < top - 2) spawn.push(new THREE.Vector3(x, cy, z));
      if (look.snow && surface && rand.chance(look.snow.sides)) addSnow(x, cy + 0.1, z, 0.85, delayAt(cy) + 0.4);
    }
  }

  // ---- ground tiles ----------------------------------------------------------
  // Dark-module tiles are pale in the garden view and darken in the QR view.
  const lightTiles = [];
  const darkTiles = [];
  for (const cell of cells) {
    const palette = !cell.dark ? look.tiles.light : cell.grass ? look.tiles.grass : look.tiles.dark;
    (cell.dark ? darkTiles : lightTiles).push({
      x: cell.x,
      z: cell.z,
      h: rand.range(-0.02, 0.02),
      color: new THREE.Color(rand.pick(palette)).multiplyScalar(rand.range(0.98, 1.02)),
    });
  }

  // ---- dense grass ---------------------------------------------------------
  const grassItems = [];
  for (const cell of cells) {
    if (!cell.grass) continue;
    if (look.snow && rand.chance(look.snow.ground)) {
      addSnow(cell.x, groundY + 0.05, cell.z, rand.range(0.6, 0.9), (quick ? 0.3 : 0.9) + rand.range(0, 0.6));
    }
    for (let i = 0; i < (look.grass.count ?? 20); i++) {
      const accent = look.grass.accents && rand.chance(0.14);
      grassItems.push({
        x: cell.x + rand.range(-0.45, 0.45),
        z: cell.z + rand.range(-0.45, 0.45),
        yaw: rand.range(0, Math.PI * 2),
        lean: rand.range(-0.4, 0.4),
        height: rand.range(0.7, 1.6) * look.grass.height,
        width: rand.range(0.12, 0.2),
        color: new THREE.Color(rand.pick(accent ? look.grass.accents : look.grass.colors)).multiplyScalar(
          rand.range(0.92, 1.08),
        ),
        delay: (quick ? 0 : 0.15) + rand.range(0, 0.5) * growScale,
      });
    }
    if (look.grassFlowers != null && rand.chance(0.4)) {
      const kind = kinds[look.grassFlowers];
      const count = rand.chance(0.5) ? 2 : 1;
      for (let i = 0; i < count; i++) {
        addLeaf(look.grassFlowers, {
          x: cell.x + rand.range(-0.3, 0.3),
          y: groundY + rand.range(0.8, 1.4),
          z: cell.z + rand.range(-0.3, 0.3),
          yaw: rand.range(0, Math.PI * 2),
          tilt: rand.range(0, 0.4),
          roll: 0,
          size: 0.42,
          color: tint(rand.pick(kind.colors), 1),
          delay: (quick ? 0.2 : 0.6) + rand.range(0, 0.6),
        });
      }
    }
  }

  // ---- fallen leaves / petals (dark modules only, so the QR stays clean) ----
  if (look.fallen) {
    const kind = kinds[look.fallen.kind];
    for (const cell of cells) {
      if (!cell.dark || cell.grass || cell === trunk || !rand.chance(look.fallen.chance)) continue;
      const count = rand.chance(0.4) ? 2 : 1;
      for (let i = 0; i < count; i++) {
        addLeaf(look.fallen.kind, {
          x: cell.x + rand.range(-0.28, 0.28),
          y: groundY + 0.035 + i * 0.006,
          z: cell.z + rand.range(-0.28, 0.28),
          yaw: rand.range(0, Math.PI * 2),
          tilt: rand.range(0, 0.08),
          roll: 0,
          size: kind.size * rand.range(0.4, 0.55),
          color: tint(rand.pick(kind.colors), 0.92),
          delay: (quick ? 0.5 : 1.6) + rand.range(0, 0.8),
        });
      }
    }
  }

  // ---- trunk, limbs and twigs ----------------------------------------------
  const branchItems = [];
  const barkColor = () => new THREE.Color(rand.pick(look.bark)).multiplyScalar(rand.range(0.9, 1.08));
  const addBranch = (start, end, radius, delay) =>
    branchItems.push({ start, end, radius, color: barkColor(), delay: quick ? -10 : delay });

  // The trunk runs up the middle of the cone as a central leader.
  const trunkTopY = groundY + N * 1.02;
  const trunkSegments = 9;
  const trunkRadius = (y) => THREE.MathUtils.lerp(0.34, 0.08, (y - groundY) / (trunkTopY - groundY));
  let prev = new THREE.Vector3(trunk.x, groundY - 0.05, trunk.z);
  for (let i = 1; i <= trunkSegments; i++) {
    const y = THREE.MathUtils.lerp(groundY, trunkTopY, i / trunkSegments);
    const next = new THREE.Vector3(
      trunk.x + (i < trunkSegments ? shape.range(-0.06, 0.06) : 0),
      y,
      trunk.z + (i < trunkSegments ? shape.range(-0.06, 0.06) : 0),
    );
    addBranch(prev, next, trunkRadius(prev.y) * (i === 1 ? 1.2 : 1), (i - 1) * 0.05);
    prev = next;
  }

  // Main limbs spiral evenly around the trunk and climb outwards — these are
  // the stems you glimpse through gaps in the crown.
  const limbs = 7;
  const a0 = shape.range(0, Math.PI * 2);
  for (let i = 0; i < limbs; i++) {
    const a = a0 + i * 2.4 + shape.range(-0.2, 0.2); // golden-angle spiral
    const startY = groundY + N * (0.36 + (0.38 * i) / (limbs - 1));
    const endY = startY + N * shape.range(0.1, 0.16);
    const reach = radiusAt(endY, a) * 0.6;
    const start = new THREE.Vector3(trunk.x, startY, trunk.z);
    const end = new THREE.Vector3(trunk.x + Math.cos(a) * reach, endY, trunk.z + Math.sin(a) * reach);
    const mid = start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, N * 0.03, 0));
    const r = THREE.MathUtils.lerp(0.2, 0.12, i / (limbs - 1));
    addBranch(start, mid, r, 0.2 + i * 0.05);
    addBranch(mid, end, r * 0.7, 0.4 + i * 0.05);
  }

  // Thin twigs follow the cheapest paths from the trunk. Crossing a light
  // module is fine: branches thin out to nothing in the QR view.
  const used = new Map(); // cell index → number of dark descendants
  for (const cell of canopyDark) {
    let idx = cell.r * N + cell.c;
    if (!Number.isFinite(dist[idx])) continue;
    while (idx !== -1 && idx !== trunkIdx) {
      used.set(idx, (used.get(idx) ?? 0) + 1);
      idx = parent[idx];
    }
  }
  const nodePos = new Map();
  const posOf = (idx) => {
    if (!nodePos.has(idx)) {
      const cell = cells[idx];
      nodePos.set(idx, new THREE.Vector3(cell.x, nodeY(cell), cell.z));
    }
    return nodePos.get(idx);
  };
  for (const [idx, size] of used) {
    const end = posOf(idx);
    const p = parent[idx];
    const start =
      p === trunkIdx
        ? new THREE.Vector3(trunk.x, THREE.MathUtils.clamp(end.y - 1, groundY + N * 0.28, trunkTopY - 0.5), trunk.z)
        : posOf(p).clone();
    addBranch(start, end, Math.min(0.12, 0.03 + 0.018 * Math.sqrt(size)), 0.15 + (dist[p] / maxDist) * 0.9);
  }

  // ---- meshes ----------------------------------------------------------------
  const group = new THREE.Group();

  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(N + 0.3, 0.75, N + 0.3),
    new THREE.MeshLambertMaterial({ color: '#d3cfc8' }),
  );
  slab.position.y = 0.02 - 0.375;
  group.add(slab);

  const tileGeo = new THREE.BoxGeometry(1, TILE_H, 1);
  const tileAt = (it) => _m.makeTranslation(it.x, TILE_H / 2 + it.h, it.z);
  group.add(instanced(tileGeo, new THREE.MeshLambertMaterial(), lightTiles, tileAt, false));
  group.add(
    instanced(tileGeo.clone(), patchMaterial(new THREE.MeshLambertMaterial(), { grow: false, shade: 0.4 }), darkTiles, tileAt, false),
  );

  const branchGeo = new THREE.CylinderGeometry(0.72, 1, 1, 7, 1).translate(0, 0.5, 0);
  group.add(
    instanced(branchGeo, patchMaterial(new THREE.MeshLambertMaterial(), { wind: 'tree', thin: true }), branchItems, (it) => {
      _dir.subVectors(it.end, it.start);
      const len = _dir.length();
      _q.setFromUnitVectors(UP, _dir.normalize());
      return _m.compose(it.start, _q, _s.set(it.radius, len, it.radius));
    }),
  );

  const leafGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  kinds.forEach((kind, i) => {
    if (!leafBuckets[i].length) return;
    const material = patchMaterial(
      new THREE.MeshLambertMaterial({
        map: getTexture(kind.texture),
        color: new THREE.Color(1.08, 1.08, 1.08),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      }),
      { wind: 'tree', flutter: 0.35, snap: true, even: true, shade: 0.66 },
    );
    group.add(
      instanced(leafGeo.clone(), material, leafBuckets[i], (it) => {
        _e.set(it.tilt, it.yaw, it.roll, 'YXZ');
        _q.setFromEuler(_e);
        return _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.size, it.size, it.size));
      }),
    );
  });

  if (grassItems.length) {
    const grassMat = patchMaterial(
      // Colour above 1 brightens the blades: being upright, they catch less light.
      new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.3, 1.3), side: THREE.DoubleSide }),
      { wind: 'grass', snap: true, even: true, shade: 0.55 },
    );
    group.add(
      instanced(createBladeGeometry(), grassMat, grassItems, (it) => {
        _e.set(it.lean, it.yaw, 0, 'YXZ');
        _q.setFromEuler(_e);
        return _m.compose(_p.set(it.x, groundY - 0.02, it.z), _q, _s.set(it.width, it.height, 1));
      }),
    );
  }

  if (snowItems.length) {
    const snowMat = patchMaterial(new THREE.MeshLambertMaterial(), { wind: 'tree', melt: true });
    group.add(
      instanced(new THREE.IcosahedronGeometry(0.5, 1), snowMat, snowItems, (it) => {
        _q.setFromAxisAngle(UP, it.yaw);
        return _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sx, it.sy, it.sx));
      }),
    );
  }

  // ---- framing helpers for the camera ------------------------------------
  const edge = N / 2 + 0.15;
  const fitTree = [];
  for (const y of [-0.75, groundY + 1.9]) {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) fitTree.push(new THREE.Vector3(sx * edge, y, sz * edge));
  }
  for (let y = crownBase; y < crownTop; y += N * 0.05) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = radiusAt(y, a) + 1;
      fitTree.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
  }
  fitTree.push(new THREE.Vector3(0, crownTop + 1.2, 0));

  const quiet = N / 2 + 2.5;
  const fitQr = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => new THREE.Vector3(sx * quiet, groundY, sz * quiet));

  return {
    group,
    info: { N, Rc: N * 0.44, Htop, groundY, spawn, fitTree, fitQr },
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
    },
  };
}

function instanced(geometry, material, items, write, withDelay = true) {
  const count = Math.max(1, items.length);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.count = items.length;
  const delays = new Float32Array(count);
  items.forEach((it, i) => {
    mesh.setMatrixAt(i, write(it));
    mesh.setColorAt(i, it.color);
    delays[i] = it.delay ?? 0;
  });
  if (withDelay) geometry.setAttribute('aDelay', new THREE.InstancedBufferAttribute(delays, 1));
  mesh.frustumCulled = false;
  return mesh;
}

class MinHeap {
  constructor() {
    this.keys = [];
    this.values = [];
  }
  get size() {
    return this.keys.length;
  }
  push(key, value) {
    const { keys, values } = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= keys[i]) break;
      [keys[p], keys[i]] = [keys[i], keys[p]];
      [values[p], values[i]] = [values[i], values[p]];
      i = p;
    }
  }
  pop() {
    const { keys, values } = this;
    const top = [keys[0], values[0]];
    const lastKey = keys.pop();
    const lastValue = values.pop();
    if (keys.length) {
      keys[0] = lastKey;
      values[0] = lastValue;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < keys.length && keys[l] < keys[m]) m = l;
        if (r < keys.length && keys[r] < keys[m]) m = r;
        if (m === i) break;
        [keys[m], keys[i]] = [keys[i], keys[m]];
        [values[m], values[i]] = [values[i], values[m]];
        i = m;
      }
    }
    return top;
  }
}
