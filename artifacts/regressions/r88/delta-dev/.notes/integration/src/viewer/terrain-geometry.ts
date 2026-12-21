import { BufferAttribute, BufferGeometry, type PlaneGeometry, type RingGeometry } from "three";
import { elevationNormal, SEA_LEVEL_M } from "../sim/terrain";

// Keep a margin around the fragment shader's waterline for interpolation
// and rounding. Heights here are the same Float32 values the GPU receives.
export const SUBMERGED_MARGIN_M = .25;
export const BEACH_OVERLAP_M = .01;

/** Consume a fresh grid, sample the entire seabed and keep just the land mesh. */
export function landGeometry(
  grid: PlaneGeometry | RingGeometry,
  elevation: (x: number, z: number) => number,
  recordDepth?: (x: number, z: number, height: number) => void,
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
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i]!, b = faces[i + 1]!, c = faces[i + 2]!;
    const high = Math.max(points.getY(a), points.getY(b), points.getY(c));
    if (high < SEA_LEVEL_M - SUBMERGED_MARGIN_M) continue;
    faces[count++] = a;
    faces[count++] = b;
    faces[count++] = c;
    remap[a] = remap[b] = remap[c] = 0;
  }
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
  return geometry.setIndex(new BufferAttribute(faces.slice(0, count), 1));
}
