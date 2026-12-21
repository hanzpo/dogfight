import { PlaneGeometry, RingGeometry } from "three";
import { describe, expect, it } from "vitest";
import { fieldElevation } from "../src/sim/airfield";
import { elevationNormal, SEA_LEVEL_M, TERRAIN_CHUNKS, TERRAIN_CHUNK_SEGMENTS, TERRAIN_EXTENT_M } from "../src/sim/terrain";
import { landGeometry, SUBMERGED_MARGIN_M, BEACH_OVERLAP_M } from "../src/viewer/terrain-geometry";

describe("terrain mesh simplification", () => {
  it("keeps the original diagonal and winding for every arrangement of four coastal samples", () => {
    const limit = SEA_LEVEL_M - SUBMERGED_MARGIN_M;
    for (let mask = 0; mask < 16; ++mask) {
      const grid = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
      const corner = (x: number, z: number) => (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0);
      const elevation = (x: number, z: number) => mask & (1 << corner(x, z)) ? limit : limit - 1;
      const readings: number[] = [];
      const land = landGeometry(grid, elevation, (x, z, h) => { readings[corner(x,z)] = h; });
      expect(readings).toEqual([0,1,2,3].map(k => mask & (1 << k) ? limit : limit - 1));
      const expected = [[0,2,1], [2,3,1]].filter(face => face.some(k => mask & (1 << k))).flat();
      if (!expected.length) {
        expect(land).toBeUndefined();
        continue;
      }
      const p = land!.getAttribute("position");
      expect(p.count).toBe(new Set(expected).size);
      expect(Array.from(land!.index!.array, k => corner(p.getX(k), p.getZ(k)))).toEqual(expected);
    }
  });

  it("checks the shipped airfield, distant ring and every retained vertex against the original field", () => {
    let faces = 0, kept = 0, recorded = 0, changes = 0;
    const verify = (grid: PlaneGeometry | RingGeometry) => {
      const samples = grid.getAttribute("position");
      const ref = samples.array.slice();
      const indices = grid.index!.array.slice();
      const count = (x: number, z: number, h: number) => {
        ++recorded;
        if (h !== fieldElevation(x, z)) ++changes;
      };
      const land = landGeometry(grid, fieldElevation, grid instanceof PlaneGeometry ? count : undefined);
      const pos = land?.getAttribute("position");
      const normal = land?.getAttribute("normal");
      const output = land?.index!.array;
      const heights = Array.from({ length: samples.count }, (_, n) =>
        Math.fround(fieldElevation(ref[3*n]!, ref[3*n+2]!)));
      let cursor = 0;
      const dry: number[] = [], shore: number[] = [];
      for (let i = 0; i < indices.length; i += 3) {
        faces++;
        const corners = [heights[indices[i]!]!, heights[indices[i+1]!]!, heights[indices[i+2]!]!];
        if (Math.max(...corners) < SEA_LEVEL_M - SUBMERGED_MARGIN_M) continue;
        kept++;
        (Math.min(...corners) < SEA_LEVEL_M - BEACH_OVERLAP_M ? shore : dry).push(i);
      }
      if (land) expect(land.groups.map(g => g.start)).toEqual([0, dry.length * 3].slice(0, land.groups.length));
      for (const i of [...dry, ...shore]) {
        for (let j = i; j < i + 3; ++j) {
          const old = indices[j]!, k = output![cursor++]!;
          if (pos!.getX(k) !== ref[old*3] || pos!.getZ(k) !== ref[old*3+2] || pos!.getY(k) !== heights[old]) ++changes;
        }
      }
      expect(output?.length ?? 0).toBe(cursor);
      if (!pos || !normal) return;
      expect(normal.count).toBe(pos.count);
      for (let i = 0; i < pos.count; ++i) {
        const [nx, ny, nz] = elevationNormal(pos.getX(i), pos.getZ(i), 25, fieldElevation);
        if (normal.getX(i) !== Math.fround(nx) || normal.getY(i) !== Math.fround(ny) || normal.getZ(i) !== Math.fround(nz)) ++changes;
      }
    };
    const side = TERRAIN_EXTENT_M / TERRAIN_CHUNKS;
    for (let i = 0; i < TERRAIN_CHUNKS; ++i) {
      for (let j = 0; j < TERRAIN_CHUNKS; ++j) {
        verify(new PlaneGeometry(side, side, TERRAIN_CHUNK_SEGMENTS, TERRAIN_CHUNK_SEGMENTS)
          .rotateX(-Math.PI / 2)
          .translate((i + .5) * side - TERRAIN_EXTENT_M / 2, 0, (j + .5) * side - TERRAIN_EXTENT_M / 2));
      }
    }
    verify(new RingGeometry(TERRAIN_EXTENT_M * .48, 260_000, 96, 28).rotateX(-Math.PI / 2));
    expect(changes).toBe(0);
    expect(recorded).toBe((TERRAIN_CHUNKS * (TERRAIN_CHUNK_SEGMENTS + 1)) ** 2);
    expect(kept / faces).toBeLessThan(.7);
  });
});
