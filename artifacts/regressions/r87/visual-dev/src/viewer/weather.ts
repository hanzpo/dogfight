import * as THREE from "three";

export const SUN_DIRECTION = new THREE.Vector3(-9, 11, 6).normalize();
export const LOW = { bottom: 1350, top: 2450, period: 35840 };
export const HIGH = { bottom: 3700, top: 5550, period: 47360 };
export const SIDE = 192;
export const LEVELS = 16;
export const WIND = { x: 11, y: 5 };
const slab = SIDE * SIDE;
type Deck = typeof LOW;

let field: Uint8Array<ArrayBuffer> | undefined;

// A tile of cumulus banks. Each cell shares a condensation level with its
// neighbours, then rises into a cluster of progressively smaller lobes.
function build(data: Uint8Array, deck: Deck, channel: number, count: number, seed: number) {
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const wrap = (x: number) => (x + SIDE) % SIDE;
  const step = deck.period / SIDE;
  const dz = (deck.top - deck.bottom) / LEVELS;

  function lobe(cx: number, cy: number, base: number, rx: number, ry: number, height: number) {
    for (let k = Math.floor(base); k < Math.min(LEVELS, base + height); k++) {
      const t = (k + .5 - base) / height;
      if (t <= 0 || t >= 1) continue;
      const cap = t < .22 ? (t - .22) / .22 : (t - .22) / .78;
      const cross = 1 - cap * cap;
      // More shear near the tops. Repeat horizontally across the tile edges.
      const x0 = cx + t * height * .14;
      const y0 = cy + t * height * .06;
      for (let y = Math.floor(y0 - ry); y < y0 + ry; y++) {
        const z = (y + .5 - y0) / ry;
        const row = cross - z * z;
        if (row <= 0) continue;
        const offset = k * slab + wrap(y) * SIDE;
        for (let x = Math.floor(x0 - rx); x < x0 + rx; x++) {
          const r = (x + .5 - x0) / rx;
          const value = row - r * r;
          if (value <= 0) continue;
          const index = 4 * (offset + wrap(x)) + channel;
          data[index] = Math.max(data[index]!, Math.round(255 * Math.min(1, value * 1.07)));
        }
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const x = random() * SIDE, y = random() * SIDE;
    const radius = 1.3 + 4.05 * random() ** 1.7;
    const height = (3 + radius * (.88 + random() * .91)) * (channel === 0 ? 1 : .74);
    const floor = 1 + random() * 1.4;
    const angle = random() * Math.PI;
    const spread = .88 + random() * 1.3;
    for (let j = 0; j < 11; j++) {
      const phase = random() * Math.PI * 2;
      const offset = j === 0 ? 0 : Math.sqrt(random()) * radius;
      const u = offset * spread * Math.cos(phase), v = offset * .74 * Math.sin(phase);
      const size = j === 0 ? .85 : .3 + .51 * random();
      const rise = height * size * (1.15 - .38 * offset / radius);
      lobe(x + u * Math.cos(angle) - v * Math.sin(angle),
        y + u * Math.sin(angle) + v * Math.cos(angle),
        floor + random() * 1.36, radius * size * 1.12, radius * size, rise);
    }
  }

  // Integrate one slice at a time towards the ground, following the sun
  // through the previous slice. The bottom slice is also the shadow map.
  const dx = SUN_DIRECTION.x / SUN_DIRECTION.y * dz / step;
  const dy = SUN_DIRECTION.z / SUN_DIRECTION.y * dz / step;
  const fx = dx - Math.floor(dx), fy = dy - Math.floor(dy);
  const opticalStep = dz / SUN_DIRECTION.y * (channel === 0 ? .0045 : .0031);
  for (let k = LEVELS - 1; k >= 0; k--) {
    for (let y = 0; y < SIDE; y++) {
      const row = k * slab + y * SIDE;
      const y0 = (k + 1) * slab + wrap(y + Math.floor(dy)) * SIDE;
      const y1 = (k + 1) * slab + wrap(y + Math.floor(dy) + 1) * SIDE;
      for (let x = 0; x < SIDE; x++) {
        let light = 255;
        if (k < LEVELS - 1) {
          const x0 = wrap(x + Math.floor(dx)), x1 = wrap(x + Math.floor(dx) + 1);
          const c = channel + 1;
          const a = data[(y0 + x0) * 4 + c]! * (1 - fx) + data[(y0 + x1) * 4 + c]! * fx;
          const b = data[(y1 + x0) * 4 + c]! * (1 - fx) + data[(y1 + x1) * 4 + c]! * fx;
          light = a * (1 - fy) + b * fy;
        }
        const at = 4 * (row + x) + channel;
        data[at + 1] = Math.round(light * Math.exp(-opticalStep * data[at]! / 255));
      }
    }
  }
}

/** RG and BA carry density and sunlight for the low and high decks. */
export function weatherTexture() {
  if (!field) {
    field = new Uint8Array(slab * LEVELS * 4);
    build(field, LOW, 0, 73, 0x986db64);
    build(field, HIGH, 2, 37, 0xc06ac2d);
  }
  const texture = new THREE.Data3DTexture(field, SIDE, SIDE, LEVELS);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Most visible terrain lies below both decks. Cache the sunlight at the
// base of each deck in a small filtered RG texture for those pixels.
export function groundLight(weather: THREE.Data3DTexture) {
  const light = new Uint8Array(2 * slab);
  const volume = weather.image.data;
  for (let i = 0; i < slab; i++) {
    light[i * 2] = volume[i * 4 + 1]!;
    light[i * 2 + 1] = volume[i * 4 + 3]!;
  }
  const texture = new THREE.DataTexture(light, SIDE, SIDE, THREE.RGFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const params = (deck: Deck) => `vec3(${deck.bottom}., ${deck.top}., ${deck.period}.)`;

export const weatherLayers = `
  const vec3 low = ${params(LOW)};
  const vec3 high = ${params(HIGH)};
  uniform highp sampler3D weather;
  vec2 weatherAt(vec3 uv, bool upper, float lod) {
    vec4 field = textureLod(weather, uv, lod);
    return upper ? field.ba : field.rg;
  }
`;
