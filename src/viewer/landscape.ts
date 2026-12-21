import * as THREE from "three";
import type { RunwayMaps } from "./runway-paint";
import { SEA_LEVEL_M, TERRAIN_CHUNKS, TERRAIN_CHUNK_SEGMENTS, TERRAIN_EXTENT_M } from "../sim/terrain";
import { roadTexture } from "./road-paint";
import { carrierTrail } from "./carrier-wake";
import { KIND, PAVED_KIND } from "./wgsl/index";

// A small, repeatable noise tile. Mipmaps filter out subpixel relief at altitude.
// An image, read with plain trilinear filtering: the land reads it ten times a pixel.
function grain(): THREE.DataTexture {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 0x729aae3;
  for (let i = 0; i < pixels.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223;
    pixels[i] = seed >>> 24;
  }
  return new THREE.DataTexture(pixels, size, size);
}

const ground = (kind: number) => {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
  material.userData["rho"] = { kind };
  return material;
};

export function landscape(paint?: RunwayMaps) {
  const tile = grain();
  // Signed vertex depths below the sea, at 1/32 m from -1000 m, in two bytes.
  const side = TERRAIN_CHUNKS * TERRAIN_CHUNK_SEGMENTS + 1;
  const depths = new Uint8Array(side * side * 4);
  for (let i = 0; i < side * side; i++) depths.set([32000 & 255, 32000 >> 8], i * 4);
  const seabed = new THREE.DataTexture(depths, side, side);
  const terrain = ground(KIND.land);
  const beach = ground(KIND.beach);
  const paved = PAVED_KIND.map(kind => ground(paint ? kind : KIND.land));
  beach.alphaTest = .5;
  const textures: THREE.Texture[] = [];
  if (paint) textures.push(paint.markings.value, paint.designators.value, paint.holdLetters.value, paint.digits.value);
  const network = paint ? roadTexture() : undefined;
  const roads = network ? new Float32Array(network.image.data as Float32Array) : undefined;
  network?.dispose();
  const wake = paint ? carrierTrail() : undefined;
  return {
    terrain, beach, paved, seabed, grain: tile, textures, roads, wake,
    recordDepth(x: number, z: number, elevation: number) {
      const column = Math.round((x / TERRAIN_EXTENT_M + .5) * (side - 1));
      const row = Math.round((z / TERRAIN_EXTENT_M + .5) * (side - 1));
      const value = Math.min(65535, Math.max(0, Math.round((SEA_LEVEL_M - elevation + 1000) * 32)));
      depths.set([value & 255, value >> 8], (column + row * side) * 4);
    },
    dispose() {
      terrain.dispose();
      beach.dispose();
      for (const material of paved) material.dispose();
      for (const map of textures) map.dispose();
    },
  };
}
