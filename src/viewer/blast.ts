import * as THREE from "three";

export interface BlastPart {
  kind: "glow" | "smoke" | "cloud";
  turn?: number;
  offset: [number, number, number];
  life: number;
  grow: number;
  size: number;
  peak: number;
  rise?: number;
  hold?: number;
  fadeIn?: number;
  aspect?: number;
  color?: number;
  to?: number;
  cool?: number;
  velocity?: [number, number, number];
  gravity?: number;
  drag?: number;
}

const FLASH = 0xfff3d0;
const FIRE = 0xff8a2a;
const EMBER = 0xff5a14;
const HOT_SMOKE = 0xd9742a;
const SOOT = 0x2b2623;
const DUST = 0x9a8668;
const EARTH = 0x5c4a36;
const ASH = 0x57504a;

function random(seed: number) {
  let state = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function blastSeed(x: number, y: number, z: number) {
  return Math.round(x * 7.3 + y * 3.1 + z * 11.7);
}

export function groundBlastParts(r: number, seed: number): BlastPart[] {
  const next = random(seed);
  const around = () => next() * Math.PI * 2;
  const parts: BlastPart[] = [
    { kind: "glow", offset: [0, r * .4, 0], life: .16, grow: .5, size: r * 6, peak: 1, color: FLASH },
    { kind: "glow", offset: [0, r * .5, 0], life: .5 + r * .01, grow: .9, size: r * 2.6, peak: 1, color: FIRE },
  ];
  for (let skirt = 0; skirt < 6; skirt += 1) {
    const angle = skirt / 6 * Math.PI * 2 + next();
    const speed = r * (1.1 + .5 * next());
    parts.push({
      kind: "smoke", offset: [Math.cos(angle) * r * .4, r * .25, Math.sin(angle) * r * .4],
      life: 5 + r * .12 + 2 * next(), grow: 2.2, size: r * (1.3 + .5 * next()), aspect: .55, peak: .7, hold: .35, fadeIn: .08,
      color: DUST, velocity: [Math.cos(angle) * speed, 0, Math.sin(angle) * speed], drag: 1.3,
    });
  }
  for (let puff = 0; puff < 16; puff += 1) {
    const angle = around();
    const level = puff / 15;
    const out = r * (.75 - .45 * level) * next();
    const size = r * (1.05 + .6 * next());
    parts.push({
      kind: "cloud", turn: around(), offset: [Math.cos(angle) * out, size * .3 + r * 1.1 * level, Math.sin(angle) * out],
      life: 10 + r * .25 + 5 * next(), grow: 1.1 + .8 * next(), size, peak: .96,
      rise: r * .09 * level, hold: .45, fadeIn: .03 + .1 * level,
      color: puff % 3 ? HOT_SMOKE : FIRE, to: puff % 4 ? SOOT : ASH, cool: .35 + .7 * next() + .5 * level,
      velocity: [Math.cos(angle) * r * .3, r * (.05 + 1.3 * level * level), Math.sin(angle) * r * .3], drag: 1.2,
    });
  }
  for (let lobe = 0; lobe < 5; lobe += 1) {
    const angle = around();
    const out = r * .5 * next();
    parts.push({
      kind: "glow", offset: [Math.cos(angle) * out, r * (.3 + .7 * next()), Math.sin(angle) * out],
      life: .5 + .5 * next() + r * .01, grow: .8 + next(), size: r * (.8 + .6 * next()), peak: .8, color: lobe % 2 ? FIRE : EMBER,
      velocity: [Math.cos(angle) * r * .4, r * (.8 + .8 * next()), Math.sin(angle) * r * .4], drag: 2,
    });
  }
  for (let clod = 0; clod < 14; clod += 1) {
    const angle = around();
    const lift = .8 + 1.4 * next();
    const out = .2 + .9 * next();
    const speed = Math.sqrt(r) * 8;
    parts.push({
      kind: "cloud", turn: around(), offset: [Math.cos(angle) * r * .2, r * .15, Math.sin(angle) * r * .2],
      life: 2.4 + 1.8 * next(), grow: 1.6, size: r * (.12 + .16 * next()), aspect: 1.8, peak: .9, hold: .5,
      color: clod % 3 ? EARTH : SOOT, velocity: [Math.cos(angle) * speed * out, speed * lift, Math.sin(angle) * speed * out],
      gravity: 9.8, drag: .3,
    });
  }
  for (let spark = 0; spark < 12; spark += 1) {
    const angle = around();
    const speed = Math.sqrt(r) * (10 + 10 * next());
    const lift = .4 + next();
    parts.push({
      kind: "glow", offset: [0, r * .3, 0], life: .8 + next(), grow: -.6, size: r * .14, peak: 1, color: FLASH,
      velocity: [Math.cos(angle) * speed, speed * lift, Math.sin(angle) * speed], gravity: 9.8, drag: .4,
    });
  }
  return parts;
}

export function airBurstParts(r: number, seed: number): BlastPart[] {
  const next = random(seed);
  const parts: BlastPart[] = [
    { kind: "glow", offset: [0, 0, 0], life: .12, grow: .5, size: r * 3.2, peak: 1, color: FLASH },
    { kind: "glow", offset: [0, 0, 0], life: .4, grow: 1.6, size: r, peak: 1, color: FIRE },
  ];
  const direction = () => {
    const y = 2 * next() - 1;
    const angle = next() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    return [Math.cos(angle) * flat, y, Math.sin(angle) * flat] as const;
  };
  for (let lobe = 0; lobe < 5; lobe += 1) {
    const [x, y, z] = direction();
    const speed = r * (1.2 + next());
    parts.push({
      kind: "glow", offset: [x * r * .3, y * r * .3, z * r * .3], life: .35 + .35 * next(), grow: 1.2, size: r * (.6 + .4 * next()),
      peak: .95, color: lobe % 2 ? FIRE : EMBER, velocity: [x * speed, y * speed, z * speed], drag: 3,
    });
  }
  for (let puff = 0; puff < 6; puff += 1) {
    const [x, y, z] = direction();
    const speed = r * (.8 + next());
    parts.push({
      kind: "cloud", turn: next() * Math.PI * 2, offset: [x * r * .35, y * r * .35, z * r * .35], life: 6 + 4 * next(), grow: 2 + next(),
      size: r * (.8 + .5 * next()), peak: .88, hold: .3, fadeIn: .08, color: HOT_SMOKE, to: SOOT, cool: .35,
      velocity: [x * speed, y * speed, z * speed], drag: 2.4,
    });
  }
  for (let spark = 0; spark < 9; spark += 1) {
    const [x, y, z] = direction();
    const speed = r * (5 + 5 * next());
    parts.push({
      kind: "glow", offset: [0, 0, 0], life: .5 + .6 * next(), grow: -.6, size: r * .12, peak: 1, color: FLASH,
      velocity: [x * speed, y * speed, z * speed], gravity: 9.8, drag: .6,
    });
  }
  return parts;
}

export function cloudTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const next = random(7);
  const blob = (x: number, y: number, radius: number, light: number, alpha: number) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    const tone = Math.round(255 * light);
    gradient.addColorStop(0, `rgba(${tone},${tone},${tone},${alpha})`);
    gradient.addColorStop(.6, `rgba(${tone},${tone},${tone},${alpha * .7})`);
    gradient.addColorStop(1, `rgba(${tone},${tone},${tone},0)`);
    context.fillStyle = gradient;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  };
  blob(size / 2, size / 2, size * .46, .7, .95);
  for (let index = 0; index < 26; index += 1) {
    const angle = next() * Math.PI * 2;
    const out = size * .3 * Math.sqrt(next());
    const x = size / 2 + Math.cos(angle) * out;
    const y = size / 2 + Math.sin(angle) * out;
    const radius = size * (.1 + .1 * next());
    blob(x, y + radius * .35, radius, .45, .5);
    blob(x, y - radius * .15, radius * .85, 1, .8);
  }
  return new THREE.CanvasTexture(canvas);
}

function craterTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(size, size);
  const next = random(41);
  const rays = Array.from({ length: 56 }, () => .45 + .55 * next() ** 2);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const dx = (x + .5) / size * 2 - 1;
    const dy = (y + .5) / size * 2 - 1;
    const d = Math.hypot(dx, dy);
    const turn = (Math.atan2(dy, dx) / (Math.PI * 2) + .5) * rays.length;
    const low = Math.floor(turn) % rays.length;
    const mix = turn - Math.floor(turn);
    const reach = rays[low]! * (1 - mix) + rays[(low + 1) % rays.length]! * mix;
    const pit = Math.max(0, 1 - d / .26);
    const rim = Math.exp(-(((d - .3) / .06) ** 2));
    const scorch = Math.max(0, 1 - d / reach) ** .8;
    const grain = .8 + .4 * next();
    const lit = .5 - .5 * dy / Math.max(d, .01);
    const shade = (.1 + .05 * (1 - pit) + rim * (.1 + .3 * lit)) * grain;
    const alpha = Math.min(1, pit * 2 + rim * .9 + scorch * 1.1) * Math.min(1, (1 - d) * 8);
    const i = 4 * (x + y * size);
    image.data[i] = 255 * shade * 1.1;
    image.data[i + 1] = 255 * shade * .95;
    image.data[i + 2] = 255 * shade * .8;
    image.data[i + 3] = 255 * Math.max(0, alpha);
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const MAX_CRATERS = 160;
const FADE_START_M = 5_000;
const FADE_END_M = 9_000;
const RINGS = 5;
const SPOKES = 20;

export class Craters extends THREE.Group {
  private texture?: THREE.Texture;
  private readonly marks: Array<{ mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; born: number }> = [];

  get count() {
    return this.marks.length;
  }

  mark(x: number, z: number, radius: number, time: number, floor: (x: number, z: number) => number) {
    for (const mark of this.marks) {
      const dx = mark.mesh.position.x - x;
      const dz = mark.mesh.position.z - z;
      if (Math.abs(mark.born - time) < 1e-3 && dx * dx + dz * dz < 1) return;
    }
    if (this.marks.length >= MAX_CRATERS) {
      const oldest = this.marks.shift()!;
      this.remove(oldest.mesh);
      oldest.mesh.geometry.dispose();
      oldest.mesh.material.dispose();
    }
    const turn = random(blastSeed(x, 0, z))() * Math.PI * 2;
    const base = floor(x, z);
    const positions: number[] = [0, .25, 0];
    const uvs: number[] = [.5, .5];
    const indices: number[] = [];
    for (let ring = 1; ring <= RINGS; ring += 1) for (let spoke = 0; spoke < SPOKES; spoke += 1) {
      const angle = spoke / SPOKES * Math.PI * 2;
      const reach = ring / RINGS;
      const px = Math.cos(angle) * radius * reach;
      const pz = Math.sin(angle) * radius * reach;
      positions.push(px, floor(x + px, z + pz) - base + .25, pz);
      uvs.push(.5 + .5 * reach * Math.cos(angle + turn), .5 + .5 * reach * Math.sin(angle + turn));
    }
    for (let spoke = 0; spoke < SPOKES; spoke += 1) {
      const next = (spoke + 1) % SPOKES;
      indices.push(0, 1 + next, 1 + spoke);
      for (let ring = 1; ring < RINGS; ring += 1) {
        const inner = 1 + (ring - 1) * SPOKES;
        const outer = inner + SPOKES;
        indices.push(inner + spoke, inner + next, outer + spoke, inner + next, outer + next, outer + spoke);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const material = new THREE.MeshBasicMaterial({
      map: this.texture ??= craterTexture(), transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, base, z);
    this.add(mesh);
    this.marks.push({ mesh, born: time });
  }

  prune(time: number) {
    for (let index = this.marks.length - 1; index >= 0; index -= 1) {
      const { mesh, born } = this.marks[index]!;
      if (time > 0 && born <= time) continue;
      this.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      this.marks.splice(index, 1);
    }
  }

  update(time: number, eye: THREE.Vector3) {
    for (const { mesh, born } of this.marks) {
      const distance = mesh.position.distanceTo(eye);
      const fade = THREE.MathUtils.clamp((FADE_END_M - distance) / (FADE_END_M - FADE_START_M), 0, 1);
      mesh.visible = time >= born && fade > 0;
      mesh.material.opacity = fade * Math.min(1, .35 + (time - born) * 1.3);
    }
  }

  dispose() {
    this.prune(0);
    this.texture?.dispose();
  }
}
