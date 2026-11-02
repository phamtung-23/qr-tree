// Palettes and per-season behaviour. The garden view is airy and pastel; the
// materials darken leaves, grass and dark-module tiles in the QR view (see
// `shade` in materials.js), which keeps the code high-contrast from above.

export const BLOSSOMS = {
  dao: { label: 'Hoa đào', swatch: '#e98aab', colors: ['#f09ab6', '#e57fa3', '#f4b3c8', '#d96a92', '#ec8fb0'] },
  mai: { label: 'Hoa mai', swatch: '#e9a51f', colors: ['#efb02a', '#e39d17', '#f5c449', '#d68a0e', '#f0b937'] },
  banglang: { label: 'Bằng lăng', swatch: '#9b7fd4', colors: ['#a68ad9', '#9374cf', '#b9a1e4', '#8263c2', '#9f80d6'] },
  phuong: { label: 'Phượng', swatch: '#d9473f', colors: ['#e0524a', '#cf3d3d', '#ea6d5f', '#bd3035', '#d9483f'] },
  tucau: { label: 'Tú cầu', swatch: '#5f8fe0', colors: ['#6f9ee8', '#5a8be0', '#8ab2f0', '#4a78d0', '#7aa6ec'] },
};

export const SEASONS = {
  xuan: { label: 'Xuân' },
  ha: { label: 'Hạ' },
  thu: { label: 'Thu' },
  dong: { label: 'Đông' },
};

const TILES = {
  light: ['#eeebe4', '#e7e3db', '#f2f0eb', '#e3dfd6', '#ebe8e1'],
  dark: ['#d6d1c7', '#cfc9be', '#dbd6cd', '#c9c3b8'],
};

const BARK = ['#7a5236', '#6c4830', '#856043', '#5e3f2b'];

// Pinkish-mauve blades mixed into the lime grass, like dry tips.
const GRASS_ACCENTS = ['#c99a8f', '#b98a86', '#d6a99a'];

export function getLook(season, blossom) {
  if (season === 'dong') {
    // A snowy evergreen. Snow is white, so every bit of it melts away in the
    // QR view (see `melt` in materials.js) — dark modules must stay dark.
    return {
      kinds: [
        { texture: 'sprig', weight: 0.8, size: 1.4, colors: ['#4f8068', '#5d8f74', '#44735d', '#6b9b80', '#3b6a55'] },
        { texture: 'sprig', weight: 0.2, size: 1.4, colors: ['#9cbfb0', '#b2cfc3'] },
      ],
      grass: { colors: ['#b9c4a8', '#a9b89a', '#c8d0bb'], accents: ['#d9dfd2', '#c7b9a4'], height: 0.75, count: 12 },
      grassFlowers: null,
      fallen: null,
      falling: null,
      snow: { caps: 0.7, sides: 0.12, ground: 0.6, colors: ['#ffffff', '#f3f7fb', '#e8f0f6'] },
      snowfall: true,
      rain: false,
      butterflies: 0,
      tiles: {
        light: ['#f7f9fb', '#eff3f6', '#fafcfd', '#eaeff3'],
        dark: ['#dde4ea', '#d5dde4', '#e3e9ee'],
        grass: ['#c3cdbd', '#bac5b4', '#cbd4c6'],
      },
      bark: ['#5b4636', '#4f3c2e', '#6a5242'],
      sound: { wind: 0.12, birds: 0, cicada: 0, rain: 0 },
    };
  }
  if (season === 'xuan') {
    return {
      kinds: [
        { texture: 'blossom', weight: 0.7, size: 1.05, colors: BLOSSOMS[blossom].colors },
        { texture: 'leaf', weight: 0.3, size: 1.2, colors: ['#9ccf4c', '#b0da62', '#8cc63f', '#a6d656'] },
      ],
      grass: { colors: ['#93cb4a', '#a3d55a', '#86c13f', '#b0dc68'], accents: ['#e3a3bd', '#d68fae', '#c99a8f'], height: 0.95 },
      grassFlowers: 0,
      fallen: { kind: 0, chance: 0.3 },
      falling: { kind: 0, count: 40 },
      rain: false,
      butterflies: 4,
      tiles: { ...TILES, grass: ['#8dbf4b', '#86b845', '#93c452'] },
      bark: BARK,
      sound: { wind: 0.04, birds: 1.4, cicada: 0, rain: 0 },
    };
  }
  if (season === 'thu') {
    return {
      kinds: [
        { texture: 'leaf', weight: 0.9, size: 1.35, colors: ['#f0a830', '#e8913a', '#f2bd45', '#dd7a2e', '#eab040', '#d4652a'] },
        { texture: 'leaf', weight: 0.1, size: 1.35, colors: ['#c9b94a', '#b6b241'] },
      ],
      grass: { colors: ['#d9b04a', '#c99c3c', '#e3c062', '#b88a33'], accents: ['#c0703a', '#a85f35'], height: 0.9 },
      grassFlowers: null,
      fallen: { kind: 0, chance: 0.45 },
      falling: { kind: 0, count: 55 },
      rain: true,
      butterflies: 0,
      tiles: { ...TILES, grass: ['#c4a14f', '#b89646', '#cfac58'] },
      bark: BARK,
      sound: { wind: 0.09, birds: 0, cicada: 0, rain: 1 },
    };
  }
  return {
    kinds: [
      {
        texture: 'leaf',
        weight: 1,
        size: 1.35,
        colors: ['#8cc63f', '#9ccf4c', '#7dba38', '#a7d75f', '#93c947', '#b2dc6b', '#74b032'],
      },
    ],
    grass: { colors: ['#8dc63f', '#9bd14b', '#7fbf3a', '#a6d856', '#76b335'], accents: GRASS_ACCENTS, height: 1 },
    grassFlowers: null,
    fallen: { kind: 0, chance: 0.06 },
    falling: { kind: 0, count: 10 },
    rain: false,
    butterflies: 5,
    tiles: { ...TILES, grass: ['#86b845', '#7fb03f', '#8dbf4b'] },
    bark: BARK,
    sound: { wind: 0.05, birds: 1, cicada: 1, rain: 0 },
  };
}
