import * as THREE from "three";
import type { GameRenderer } from "./rho";
import { SUN_DIRECTION, WIND, weatherTexture } from "./weather";

// Kept on the scenery so that the hangar view can leave the world out.
export const SCENERY = 1;

const SIZE = 48;
let noiseVolume: Uint8Array<ArrayBuffer> | undefined;

/** A repeating 3D density field, stored once and shared by every camera. */
function cloudNoise(): Uint8Array<ArrayBuffer> {
  if (noiseVolume) return noiseVolume;
  const data = new Uint8Array(SIZE ** 3);

  for (const frequency of [4, 8, 16, 24]) {
    const lattice = new Float32Array(frequency ** 3);
    for (let index = 0; index < lattice.length; index++) {
      let hash = Math.imul(index + 97 * frequency, 0x9e3779b1);
      hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
      lattice[index] = ((hash ^ (hash >>> 15)) >>> 0) / 2 ** 32;
    }

    const axis = Array.from({ length: SIZE }, (_, index) => {
      const position = (index / SIZE) * frequency;
      const low = Math.floor(position);
      const fraction = position - low;
      return { low, high: (low + 1) % frequency, weight: fraction ** 2 * (3 - 2 * fraction) };
    });
    const sample = (x: number, y: number, z: number) => lattice[x + frequency * (y + frequency * z)]!;
    const weight = 255 * (frequency === 24 ? 0.07 : 2 / frequency);
    for (let z = 0; z < SIZE; z++) {
      const az = axis[z]!;
      for (let y = 0; y < SIZE; y++) {
        const ay = axis[y]!;
        for (let x = 0; x < SIZE; x++) {
          const ax = axis[x]!;
          const row = (slice: number, column: number) =>
            THREE.MathUtils.lerp(sample(ax.low, column, slice), sample(ax.high, column, slice), ax.weight);
          const near = THREE.MathUtils.lerp(row(az.low, ay.low), row(az.low, ay.high), ay.weight);
          const far = THREE.MathUtils.lerp(row(az.high, ay.low), row(az.high, ay.high), ay.weight);
          data[x + SIZE * (y + SIZE * z)]! += Math.round(THREE.MathUtils.lerp(near, far, az.weight) * weight);
        }
      }
    }
  }

  noiseVolume = data;
  return data;
}

export { SUN_DIRECTION };

/** The weather and noise that the engine's cloud, land and jet shading read. */
export class CloudRenderer {
  readonly windOffset = new THREE.Vector2();
  readonly weather = weatherTexture();
  readonly noise = new THREE.Data3DTexture(cloudNoise(), SIZE, SIZE, SIZE);

  constructor(private readonly renderer: GameRenderer) {
    this.noise.format = THREE.RedFormat;
    this.noise.minFilter = this.noise.magFilter = THREE.LinearFilter;
    this.noise.wrapS = this.noise.wrapT = this.noise.wrapR = THREE.RepeatWrapping;
    renderer.volumes = [this.weather, this.noise];
  }

  warm(_object: THREE.Object3D, _camera: THREE.Camera, _scene: THREE.Scene): void {}

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number): void {
    this.windOffset.set(time * WIND.x, time * WIND.y);
    this.renderer.frame.wind.copy(this.windOffset);
    this.renderer.frame.seconds = time;
    this.renderer.render(scene, camera);
  }

  dispose(): void {
    this.noise.dispose();
    this.weather.dispose();
  }
}
