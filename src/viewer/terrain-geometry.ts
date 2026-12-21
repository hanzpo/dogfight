import { BufferAttribute, BufferGeometry, type PlaneGeometry, type RingGeometry } from "three";
import { elevationNormal, SEA_LEVEL_M } from "../sim/terrain";

// Keep a margin around the fragment shader's waterline for interpolation
// and rounding. Heights here are the same Float32 values the GPU receives.
export const SUBMERGED_MARGIN_M = .25;
export const BEACH_OVERLAP_M = .01;

/** Consume a fresh grid, sample the entire seabed and keep just the land mesh: dry land in group 0, the beach that dips under the sea in group 1, and dry land that paint can reach in group 2 and on, as `paved` numbers it. */
export function landGeometry(
  grid: PlaneGeometry | RingGeometry,
  elevation: (x: number, z: number) => number,
  recordDepth?: (x: number, z: number, height: number) => void,
  paved?: (x0: number, z0: number, x1: number, z1: number) => number,
): BufferGeometry | undefined {
  const points = grid.getAttribute("position");
  for (let i = 0; i < points.count; ++i) {
    const x = points.getX(i), z = points.getZ(i);
    const height = elevation(x, z);
    points.setY(i, height);
    recordDepth?.(x, z, height);
  }

  // The grid is temporary. Pack the retained positions, normals and
  // indices into the front of its typed arrays before the first upload.
  const normals = grid.getAttribute("normal");
  const remap = new Int32Array(points.count).fill(-1);
  let count = 0;
  // An interpolated height cannot exceed its highest corner. Keep the
  // original diagonal and winding of every face that could reach the beach.
  const faces = grid.index!.array;
  const shore: number[] = [];
  const pavedFaces: number[][] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i]!, b = faces[i + 1]!, c = faces[i + 2]!;
    const high = Math.max(points.getY(a), points.getY(b), points.getY(c));
    if (high < SEA_LEVEL_M - SUBMERGED_MARGIN_M) continue;
    remap[a] = remap[b] = remap[c] = 0;
    if (Math.min(points.getY(a), points.getY(b), points.getY(c)) < SEA_LEVEL_M - BEACH_OVERLAP_M) {
      shore.push(a, b, c);
      continue;
    }
    const paint = paved?.(
      Math.min(points.getX(a), points.getX(b), points.getX(c)), Math.min(points.getZ(a), points.getZ(b), points.getZ(c)),
      Math.max(points.getX(a), points.getX(b), points.getX(c)), Math.max(points.getZ(a), points.getZ(b), points.getZ(c)),
    ) ?? -1;
    if (paint >= 0) {
      (pavedFaces[paint] ??= []).push(a, b, c);
      continue;
    }
    faces[count++] = a;
    faces[count++] = b;
    faces[count++] = c;
  }
  const plain = count;
  const pavedGroups: [number, number][] = [];
  pavedFaces.forEach((group, paint) => {
    pavedGroups.push([count, paint]);
    for (const i of group) faces[count++] = i;
  });
  const dry = count;
  for (const i of shore) faces[count++] = i;
  if (!count) return;
  let next = 0;
  for (let i = 0; i < points.count; ++i) {
    if (remap[i] === -1) continue;
    const x = points.getX(i), z = points.getZ(i);
    points.setXYZ(next, x, points.getY(i), z);
    normals.setXYZ(next, ...elevationNormal(x, z, 25, elevation));
    remap[i] = next++;
  }
  for (let i = 0; i < count; ++i) faces[i] = remap[faces[i]!]!;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(points.array.slice(0, next * 3), 3));
  geometry.setAttribute("normal", new BufferAttribute(normals.array.slice(0, next * 3), 3));
  geometry.setIndex(new BufferAttribute(faces.slice(0, count), 1));
  if (plain) geometry.addGroup(0, plain, 0);
  if (count > dry) geometry.addGroup(dry, count - dry, 1);
  pavedGroups.forEach(([start, paint], i) => geometry.addGroup(start, (pavedGroups[i + 1]?.[0] ?? dry) - start, 2 + paint));
  return geometry;
}
