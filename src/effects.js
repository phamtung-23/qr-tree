import * as THREE from 'three';
import { createRandom } from './random.js';
import { getTexture } from './textures.js';

// Ambient life around the tree: rain, snow, falling leaves/petals, butterflies.
// Hidden while looking at the QR code so nothing covers a light module.

export class SeasonEffects {
  constructor(scene) {
    this.group = new THREE.Group();
    this.items = [];
    scene.add(this.group);
  }

  setup(look, info, seed) {
    this.clear();
    const rand = createRandom(seed ^ 0x5bd1e995);
    if (look.rain) this.items.push(createRain(info, rand));
    if (look.snowfall) {
      // Two layers of flakes, big and small, for a little depth.
      this.items.push(createSnowfall(info, rand, { count: 200, size: 8.5, speed: 1 }));
      this.items.push(createSnowfall(info, rand, { count: 300, size: 4, speed: 0.75 }));
    }
    if (look.falling) this.items.push(createFalling(look, info, rand));
    if (look.butterflies) this.items.push(createButterflies(look.butterflies, info, rand));
    for (const item of this.items) this.group.add(item.object);
  }

  update(dt, time) {
    if (!this.group.visible) return;
    for (const item of this.items) item.update(dt, time);
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  clear() {
    for (const item of this.items) {
      this.group.remove(item.object);
      item.object.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    this.items = [];
  }
}

function createRain({ N, Htop, groundY }, rand) {
  const scale = N / 25;
  const count = Math.round(Math.min(900, 380 * scale * scale));
  const len = 0.9 * scale;
  const half = N / 2;
  const ceiling = Htop * 1.3;
  const drops = Array.from({ length: count }, () => ({
    x: rand.range(-half, half),
    z: rand.range(-half, half),
    y: rand.range(groundY, ceiling),
    v: rand.range(24, 32) * scale,
  }));
  const positions = new Float32Array(count * 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({ color: '#8c949b', transparent: true, opacity: 0.38, depthWrite: false });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;

  const update = (dt) => {
    drops.forEach((d, i) => {
      d.y -= d.v * dt;
      if (d.y < groundY) {
        d.y += ceiling - groundY;
        d.x = rand.range(-half, half);
        d.z = rand.range(-half, half);
      }
      positions.set([d.x, d.y + len, d.z, d.x, d.y, d.z], i * 6);
    });
    geometry.attributes.position.needsUpdate = true;
  };
  update(0);
  return { object: lines, update };
}

// Flakes drift down slowly, swaying, and rest on the platform; those outside
// it keep falling past the edge.
function createSnowfall({ N, Htop, groundY }, rand, { count, size, speed }) {
  const scale = N / 25;
  const span = N * 0.75;
  const half = N / 2;
  const ceiling = Htop * 1.35;
  const flakes = Array.from({ length: Math.round(count * Math.min(2, scale)) }, () => ({
    x: rand.range(-span, span),
    z: rand.range(-span, span),
    y: rand.range(groundY, ceiling),
    v: rand.range(1.6, 2.8) * speed * scale,
    phase: rand.range(0, Math.PI * 2),
    sway: rand.range(0.3, 0.8) * scale,
  }));
  const positions = new Float32Array(flakes.length * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    size,
    map: getTexture('flake'),
    transparent: true,
    depthWrite: false,
    sizeAttenuation: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const update = (dt, t) => {
    flakes.forEach((f, i) => {
      f.y -= f.v * dt;
      f.x += (Math.sin(t * 0.7 + f.phase) * f.sway + 0.3 * scale) * dt;
      f.z += Math.cos(t * 0.5 + f.phase) * f.sway * 0.5 * dt;
      if (f.x > span) f.x -= span * 2;
      const onPlatform = Math.abs(f.x) < half && Math.abs(f.z) < half;
      if (f.y < (onPlatform ? groundY : -N * 0.5)) {
        f.y = ceiling;
        f.x = rand.range(-span, span);
        f.z = rand.range(-span, span);
      }
      positions[i * 3] = f.x;
      positions[i * 3 + 1] = f.y;
      positions[i * 3 + 2] = f.z;
    });
    geometry.attributes.position.needsUpdate = true;
  };
  update(0, 0);
  return { object: points, update };
}

function createFalling(look, info, rand) {
  const kind = look.kinds[look.falling.kind];
  const count = look.falling.count;
  const { N, groundY, spawn } = info;
  const scale = Math.sqrt(N / 25);
  const half = N / 2 - 0.3;
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ map: getTexture(kind.texture), alphaTest: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  const reset = (leaf, initial) => {
    const from = rand.pick(spawn);
    leaf.x = from.x + rand.range(-0.5, 0.5);
    leaf.z = from.z + rand.range(-0.5, 0.5);
    leaf.y = initial ? rand.range(groundY + 0.5, from.y) : from.y;
    leaf.vy = rand.range(1, 1.8) * scale;
    leaf.phase = rand.range(0, Math.PI * 2);
    leaf.sway = rand.range(0.4, 0.9) * scale;
    leaf.spin = [rand.range(1.5, 3), rand.range(-2, 2), rand.range(1.5, 3)];
    leaf.size = kind.size * rand.range(0.55, 0.8);
    leaf.rest = 0;
  };

  const leaves = Array.from({ length: count }, (_, i) => {
    const leaf = {};
    reset(leaf, true);
    mesh.setColorAt(i, new THREE.Color(rand.pick(kind.colors)));
    return leaf;
  });

  const update = (dt, t) => {
    leaves.forEach((leaf, i) => {
      if (leaf.rest > 0) {
        leaf.rest -= dt;
        if (leaf.rest <= 0) reset(leaf, false);
        e.set(0, leaf.phase, 0);
      } else {
        leaf.y -= leaf.vy * dt;
        leaf.x += (Math.sin(t * 1.4 + leaf.phase) * leaf.sway + 0.35) * dt;
        leaf.z += Math.cos(t * 1.1 + leaf.phase) * leaf.sway * 0.6 * dt;
        if (leaf.y <= groundY + 0.04) {
          leaf.y = groundY + 0.04;
          leaf.rest = Math.abs(leaf.x) > half || Math.abs(leaf.z) > half ? 0.01 : rand.range(1.5, 4);
        }
        e.set(
          Math.sin(t * leaf.spin[0] + leaf.phase) * 1.1,
          t * leaf.spin[1] + leaf.phase,
          Math.cos(t * leaf.spin[2] + leaf.phase) * 0.8,
        );
      }
      q.setFromEuler(e);
      mesh.setMatrixAt(i, m.compose(p.set(leaf.x, leaf.y, leaf.z), q, s.setScalar(leaf.size)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0, 0);
  return { object: mesh, update };
}

function createButterflies(n, { N, Rc, Htop, groundY }, rand) {
  const group = new THREE.Group();
  const scale = Math.sqrt(N / 25);
  const wingGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2);
  const bodyGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.8, 6).rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshLambertMaterial({ color: '#3b2f25' });
  const colors = ['#a8d8f0', '#ffffff', '#f6dc6e', '#f4b6d0', '#9fc8f5'];

  const flies = Array.from({ length: n }, () => {
    const material = new THREE.MeshLambertMaterial({
      map: getTexture('wing'),
      color: rand.pick(colors),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    const right = new THREE.Mesh(wingGeo, material);
    const left = new THREE.Mesh(wingGeo, material);
    left.scale.x = -1;
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const fly = new THREE.Group();
    fly.add(right, left, body);
    fly.scale.setScalar(0.5 * scale);
    group.add(fly);
    return {
      fly,
      right,
      left,
      radius: Rc * rand.range(0.55, 1.15),
      height: groundY + Htop * rand.range(0.05, 0.35),
      speed: rand.range(0.22, 0.34) / scale,
      phase: rand.range(0, Math.PI * 2),
      dir: rand.chance(0.5) ? 1 : -1,
    };
  });

  const update = (dt, t) => {
    for (const f of flies) {
      const a = t * f.speed * f.dir + f.phase;
      const x = Math.cos(a) * f.radius;
      const z = Math.sin(a * 1.3) * f.radius * 0.8;
      const y = Math.max(groundY + 0.8, f.height + Math.sin(a * 2.1) * 1.6 * scale) + Math.sin(t * 9 + f.phase) * 0.08;
      const dx = -Math.sin(a) * f.dir;
      const dz = Math.cos(a * 1.3) * 1.3 * 0.8 * f.dir;
      f.fly.position.set(x, y, z);
      f.fly.rotation.set(0, Math.atan2(dx, dz), 0);
      const flap = Math.sin(t * 14 + f.phase) * 0.9 + 0.25;
      f.right.rotation.z = flap;
      f.left.rotation.z = -flap;
    }
  };
  update(0, 0);
  return { object: group, update };
}
