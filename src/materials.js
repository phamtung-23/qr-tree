import * as THREE from 'three';

// Uniforms shared by every patched material: wind sway, the "grow" clock,
// uQr, which goes 0 → 1 as the camera settles into the top-down QR view, and
// uSize, the QR size in modules (the tree scales with it).
export const sharedUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uGrow: { value: 100 },
  uQr: { value: 0 },
  uSize: { value: 25 },
};

const GROW_DURATION = 0.55;

// Gusts rise and fall slowly; every wind effect follows the same gusts so
// the tree, its leaves and the grass move together.
const WIND = {
  // The whole tree bends from the ground: the tip sways most.
  tree: `float qrH = max(qrWorld.y, 0.0) / uSize;
float qrBend = uWind * qrGust() * qrH * qrH * uSize * 0.035;
qrWorld.x += (0.3 + sin(uTime * 1.1 + qrWorld.y * 0.04) + 0.25 * sin(uTime * 2.6 + qrWorld.z * 0.2)) * qrBend;
qrWorld.z += sin(uTime * 0.9 + qrWorld.x * 0.08) * qrBend * 0.45;`,
  // Blades bend from their base, in waves rolling across the lawn.
  grass: `float qrH = max(qrWorld.y - 0.3, 0.0);
float qrBend = uWind * (0.35 + 0.65 * qrGust()) * qrH * qrH * 0.18;
qrWorld.x += (0.3 + 0.7 * sin(uTime * 2.3 - qrWorld.x * 0.55 + qrWorld.z * 0.35)) * qrBend;
qrWorld.z += sin(uTime * 1.9 + qrWorld.z * 0.5 + qrWorld.x * 0.2) * qrBend * 0.45;`,
};

/**
 * Adds to a built-in material:
 *  - grow: each instance scales up (ease-out-back) once uGrow passes its aDelay attribute
 *  - wind: 'tree' or 'grass' sway (see WIND), faded out by uWind in the QR view
 *  - flutter: each leaf flaps about its own axis by up to this many radians
 *  - snap: in the QR view, squeeze each instance inside its own module so modules
 *          read as crisp squares from above (cell = rounded instance position)
 *  - thin: in the QR view, shrink the cross-section to nothing (branches)
 *  - melt: in the QR view, shrink to nothing altogether (white snow would
 *          otherwise turn dark modules light)
 *  - even: in the QR view, bend normals toward the sky so tilted leaves are lit
 *          alike; less speckle inside dark modules makes scanning more reliable
 *  - shade: in the QR view, darken the colour to this factor, so the airy
 *          pastel garden still gives a high-contrast code from above
 */
export function patchMaterial(
  material,
  { wind = 0, flutter = 0, grow = true, snap = false, thin = false, melt = false, even = false, shade = 0 } = {},
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWind = sharedUniforms.uWind;
    shader.uniforms.uGrow = sharedUniforms.uGrow;
    shader.uniforms.uQr = sharedUniforms.uQr;
    shader.uniforms.uSize = sharedUniforms.uSize;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uWind;
uniform float uGrow;
uniform float uQr;
uniform float uSize;
${grow ? 'attribute float aDelay;' : ''}
float qrEaseOutBack(float t) {
  float k = t - 1.0;
  return 1.0 + 2.70158 * k * k * k + 1.70158 * k * k;
}
float qrGust() {
  return 0.6 + 0.4 * sin(uTime * 0.47) * sin(uTime * 0.19 + 1.7);
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
${thin ? 'transformed.xz *= 1.0 - uQr;' : ''}
${melt ? 'transformed *= 1.0 - uQr;' : ''}
${
  flutter
    ? `#ifdef USE_INSTANCING
float qrPhase = dot(instanceMatrix[3].xyz, vec3(1.7, 2.3, 1.1));
transformed.y += transformed.z * sin(uTime * 4.2 + qrPhase) * uWind * ${flutter.toFixed(3)} * (0.5 + 0.5 * qrGust());
#endif`
    : ''
}
${
  grow
    ? `float growT = clamp((uGrow - aDelay) / ${GROW_DURATION.toFixed(2)}, 0.0, 1.0);
transformed *= growT <= 0.0 ? 0.0 : qrEaseOutBack(growT);`
    : ''
}`,
      )
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
${even ? 'transformedNormal = normalize(mix(transformedNormal, mat3(viewMatrix) * vec3(0.0, 1.0, 0.0), uQr * 0.8));' : ''}`,
      )
      // Chunks are still `#include` lines at this point, so project_vertex is
      // replaced as a whole (same as three's, plus a world-space step).
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_BATCHING
mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
#endif
vec4 qrWorld = modelMatrix * mvPosition;
${wind ? WIND[wind] : ''}
${
  snap
    ? `#ifdef USE_INSTANCING
vec2 qrCell = floor(vec2(instanceMatrix[3][0], instanceMatrix[3][2]) + 0.5);
qrWorld.xz = mix(qrWorld.xz, clamp(qrWorld.xz, qrCell - 0.5, qrCell + 0.5), uQr);
#endif`
    : ''
}
mvPosition = viewMatrix * qrWorld;
gl_Position = projectionMatrix * mvPosition;`,
      );

    if (shade) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uQr;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0, ${shade.toFixed(3)}, uQr);`,
        );
    }
  };
  material.customProgramCacheKey = () => `qr-tree-${wind}-${flutter}-${grow}-${snap}-${thin}-${melt}-${even}-${shade}`;
  return material;
}
