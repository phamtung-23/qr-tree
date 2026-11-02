import * as THREE from 'three';

// All textures are drawn in white/grey so instance colors can tint them.

const cache = new Map();

export function getTexture(name) {
  if (!cache.has(name)) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    DRAW[name](ctx, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    cache.set(name, tex);
  }
  return cache.get(name);
}

const DRAW = {
  // Five-lobed maple-ish leaf, darker on one half of the midrib.
  leaf(ctx, s) {
    const cx = s / 2;
    const cy = s / 2 + s * 0.02;
    const R = s * 0.47;
    const path = new Path2D();
    const steps = 240;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const lobe = Math.pow(Math.abs(Math.cos(t * 2.5)), 1.6);
      let r = R * (0.52 + 0.48 * lobe);
      r *= 1 - 0.45 * Math.pow(Math.max(0, -Math.cos(t)), 4);
      r *= 1 + 0.04 * Math.sin(t * 46);
      const x = cx + Math.sin(t) * r;
      const y = cy - Math.cos(t) * r;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill(path);

    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(0, 0, cx, s);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = s * 0.018;
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + R * 0.2);
      ctx.lineTo(cx + Math.sin(a) * R * 0.85, cy - Math.cos(a) * R * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  },

  // Five-petal blossom with notched petals and a darker centre.
  blossom(ctx, s) {
    const cx = s / 2;
    const cy = s / 2;
    const R = s * 0.48;
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * R * 0.5, cy + Math.sin(a) * R * 0.5);
      ctx.rotate(a + Math.PI / 2);
      const g = ctx.createLinearGradient(0, R * 0.5, 0, -R * 0.5);
      g.addColorStop(0, '#cfcfcf');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 0.36, R * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 5; k++) {
      const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * R * 1.0, cy + Math.sin(a) * R * 1.0, R * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#8c8c8c';
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2f2f2';
    for (let k = 0; k < 7; k++) {
      const a = (k * Math.PI * 2) / 7;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * R * 0.27, cy + Math.sin(a) * R * 0.27, R * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // One butterfly wing; the body sits on the left edge, forewing at the bottom
  // (which faces forward once the plane is laid flat).
  wing(ctx, s) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(s * 0.46, s * 0.66, s * 0.42, s * 0.3, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(s * 0.34, s * 0.3, s * 0.3, s * 0.22, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(40,30,20,0.75)';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.ellipse(s * 0.46, s * 0.66, s * 0.42, s * 0.3, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 0.34, s * 0.3, s * 0.3, s * 0.22, -0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(s * 0.62, s * 0.7, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  },

  // An evergreen sprig: a stem with needles getting shorter toward the tip,
  // darker on one side like the leaves.
  sprig(ctx, s) {
    const cx = s / 2;
    ctx.lineCap = 'round';
    const rows = 11;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const y = s * (0.9 - t * 0.8);
      const len = s * (0.38 - t * 0.26);
      for (const side of [-1, 1]) {
        ctx.strokeStyle = side < 0 ? '#dcdcdc' : i % 2 ? '#ffffff' : '#f0f0f0';
        ctx.lineWidth = s * 0.055;
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + side * len, y - len * 0.55);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#b8b8b8';
    ctx.lineWidth = s * 0.035;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.95);
    ctx.quadraticCurveTo(cx + s * 0.03, s * 0.5, cx, s * 0.06);
    ctx.stroke();
  },

  // A soft snowflake: white centre with a faint blue-grey rim, so it still
  // shows against the pale winter background.
  flake(ctx, s) {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, 'rgba(176,192,210,0.5)');
    g.addColorStop(1, 'rgba(176,192,210,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  },
};

// A curved, pointed grass blade (height 1, width 1). Vertex colours give it a
// darker, slightly mauve base and a sunlit yellow-green tip.
export function createBladeGeometry() {
  const g = new THREE.BufferGeometry();
  const positions = [
    -0.5, 0, 0, 0.5, 0, 0,
    -0.36, 0.45, 0.07, 0.36, 0.45, 0.07,
    -0.18, 0.8, 0.2, 0.18, 0.8, 0.2,
    0, 1, 0.34,
  ];
  const colors = [
    0.62, 0.56, 0.56, 0.62, 0.56, 0.56,
    0.86, 0.84, 0.8, 0.86, 0.84, 0.8,
    1, 1, 0.9, 1, 1, 0.9,
    1.05, 1.05, 0.8,
  ];
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
  g.computeVertexNormals();
  return g;
}
