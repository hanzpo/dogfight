import { fractal, noise } from "./noise";

export const TERRAIN_EXTENT_M = 80_000;

export const TERRAIN_CHUNKS = 8;
export const TERRAIN_CHUNK_SEGMENTS = 38;
export const TERRAIN_GRID_STEP_M = TERRAIN_EXTENT_M / (TERRAIN_CHUNKS * TERRAIN_CHUNK_SEGMENTS);

export const SEA_LEVEL_M = 0;

function ridged(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amplitude = 1;
  let total = 0;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    const folded = 1 - Math.abs(noise(x * frequency, y * frequency) * 2 - 1);
    sum += folded * folded * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return sum / total;
}

export function terrainElevation(x: number, z: number): number {
  const continent = fractal(x / 26_000 + 12.3, z / 26_000 - 4.7, 4);
  const centreBias = Math.exp(-(x * x + z * z) / (2 * 14_000 * 14_000)) * 0.13;
  const land = continent + centreBias - 0.53;

  if (land <= 0) return land * 3_200;

  const shore = Math.min(1, land / 0.12);
  const massif = Math.min(1, land / 0.22);
  const range = ridged(x / 7_400 - 31.2, z / 7_400 + 8.9, 5);
  const relief = fractal(x / 2_300 + 5.1, z / 2_300 + 17.4, 4) - 0.5;

  return land * 1_500 * shore + range * range * 1_900 * massif + relief * 210 * shore;
}

export interface GroundSlope { dx: number; dz: number }

/**
 * The elevation the drawn mesh actually has at this point.
 *
 * Not `terrainElevation`, which is the smooth field the mesh's vertices are
 * sampled from: between those vertices the mesh is flat triangles, and the gap
 * between the two reached a hundred and eighty metres -- aircraft colliding
 * with ground that was not where it was drawn. THREE.PlaneGeometry splits each
 * quad along the anti-diagonal, so the halves are chosen at fx + fz = 1 and
 * each is the plane through its three corners.
 */
export function sampledElevation(
  x: number, z: number, elevation = terrainElevation, slope?: GroundSlope,
): number {
  const half = TERRAIN_EXTENT_M / 2;
  if (x < -half || x >= half || z < -half || z >= half) {
    if (slope) {
      slope.dx = (elevation(x + 1, z) - elevation(x - 1, z)) / 2;
      slope.dz = (elevation(x, z + 1) - elevation(x, z - 1)) / 2;
    }
    return elevation(x, z);
  }

  const step = TERRAIN_GRID_STEP_M;
  const gridX = Math.floor((x + half) / step) * step - half;
  const gridZ = Math.floor((z + half) / step) * step - half;
  const fx = (x - gridX) / step;
  const fz = (z - gridZ) / step;

  // Return the exact gradient of the selected face with the height, so
  // tyre loads and friction use the surface that supports each wheel.
  const near = fx + fz <= 1;
  const corner = near ? elevation(gridX, gridZ) : elevation(gridX + step, gridZ + step);
  const xEdge = (near ? elevation(gridX + step, gridZ) : elevation(gridX, gridZ + step)) - corner;
  const zEdge = (near ? elevation(gridX, gridZ + step) : elevation(gridX + step, gridZ)) - corner;
  if (slope) {
    slope.dx = (near ? xEdge : -xEdge) / step;
    slope.dz = (near ? zEdge : -zEdge) / step;
  }
  return corner + xEdge * (near ? fx : 1 - fx) + zEdge * (near ? fz : 1 - fz);
}

export function terrainHeight(x: number, z: number): number {
  return Math.max(sampledElevation(x, z), SEA_LEVEL_M);
}

export function isWater(x: number, z: number): boolean {
  return sampledElevation(x, z) < SEA_LEVEL_M;
}

export function elevationNormal(x: number, z: number, epsilon = 25, elevation = terrainElevation): [number, number, number] {
  const dx = (elevation(x + epsilon, z) - elevation(x - epsilon, z)) / (2 * epsilon);
  const dz = (elevation(x, z + epsilon) - elevation(x, z - epsilon)) / (2 * epsilon);
  const length = Math.hypot(dx, 1, dz);
  return [-dx / length, 1 / length, -dz / length];
}

export function heightAboveGround(x: number, y: number, z: number): number {
  return y - terrainHeight(x, z);
}
