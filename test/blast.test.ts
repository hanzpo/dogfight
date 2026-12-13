import { expect, it } from "vitest";
import { airBurstParts, blastSeed, groundBlastParts } from "../src/viewer/blast";

it("draws the same blast for the same place so replays and remote views agree", () => {
  const seed = blastSeed(1200, 40, -3300);
  expect(groundBlastParts(15, seed)).toEqual(groundBlastParts(15, seed));
  expect(groundBlastParts(15, seed)).not.toEqual(groundBlastParts(15, seed + 1));
});

it("keeps a ground blast on the ground and within the sprite budget", () => {
  for (const radius of [5, 15, 30]) {
    const parts = groundBlastParts(radius, 3);
    expect(parts.length).toBeLessThanOrEqual(60);
    for (const part of parts) {
      expect(part.offset[1]).toBeGreaterThanOrEqual(0);
      expect(part.life).toBeGreaterThan(0);
      expect(part.size * (1 + part.grow)).toBeGreaterThan(0);
    }
    const smoke = parts.filter(part => part.kind === "cloud" && !part.gravity);
    expect(Math.min(...smoke.map(part => part.offset[1] - part.size / 2))).toBeLessThan(radius * .2);
    expect(Math.max(...smoke.map(part => part.life))).toBeGreaterThan(8);
  }
});

it("throws an air burst outward in all directions", () => {
  const parts = airBurstParts(14, 9).filter(part => part.velocity);
  expect(parts.some(part => part.velocity![1] > 0)).toBe(true);
  expect(parts.some(part => part.velocity![1] < 0)).toBe(true);
});
