import { describe, expect, it } from "vitest";
import { groundLight, LEVELS, SIDE, weatherTexture } from "../src/viewer/weather";

describe("volumetric clouds", () => {
  it("shares the voxel field between viewers but owns each GPU resource independently", () => {
    const a = weatherTexture(), b = weatherTexture();
    expect(a.uuid).not.toBe(b.uuid);
    expect(a.image.data === b.image.data).toBe(true);
    expect(a.image.data.byteLength).toBeLessThan(3 * 1024 * 1024);
    a.dispose();
    b.dispose();
  });

  it("keeps clear deck boundaries and projects the integrated light for every column", () => {
    const weather = weatherTexture();
    const light = groundLight(weather);
    const volume = weather.image.data;
    const columns = SIDE * SIDE;
    for (const channel of [0, 2]) {
      let error = 0, covered = 0, boundary = 0;
      for (let i = 0; i < columns; i++) {
        const base = i * 4 + channel;
        const top = base + (LEVELS - 1) * columns * 4;
        boundary += volume[base]! + volume[top]! + (255 - volume[top + 1]!);
        const flux = light.image.data[i * 2 + channel / 2]!;
        error += Math.abs(flux - volume[base + 1]!);
        if (flux < 180) covered++;
      }
      expect(boundary).toBe(0);
      expect(error).toBe(0);
      expect(covered / columns).toBeGreaterThan(.01);
      expect(covered / columns).toBeLessThan(.20);
    }
    weather.dispose();
    light.dispose();
  });
});
