import { describe, expect, it } from "vitest";
import { AdaptiveResolution } from "../src/viewer/resolution";

function clock(dpi = 1, pinned = false) {
  const view = new AdaptiveResolution();
  let now = 0;
  const advance = (n: number, ms: number) => {
    let changes = 0;
    for (let i = 0; i < n; i++) {
      if (view.sample(now += ms, dpi, pinned)) changes++;
    }
    return changes;
  };
  return { view, advance };
}

describe("adaptive drawing resolution", () => {
  it.each([60, 100, 499, 500, 970, 1300])("lowers quality on sustained %i ms frames", ms => {
    const { view, advance } = clock();
    expect(advance(10, ms)).toBe(2);
    expect(view.scale).toBe(.5);
    expect(advance(25, ms)).toBe(0);
  });

  it("stays steady through a single stall or a long pause", () => {
    const { view, advance } = clock();
    advance(60, 1000 / 60);
    expect(advance(1, 1700)).toBe(0);
    expect(advance(25, 1000 / 60)).toBe(0);
    view.pause();
    expect(advance(1, 90_000)).toBe(0);
    expect(advance(40, 1000 / 60)).toBe(0);
    expect(view.scale).toBe(1);
  });

  it("waits after a slowdown before recovering and respects the display limit", () => {
    for (const dpi of [1, 1.25, 1.5, 2, 3]) {
      const { view, advance } = clock(dpi);
      expect(advance(60, 34)).toBe(2);
      expect(advance(350, 1000 / 60)).toBe(0);
      expect(view.scale).toBe(.5);
      advance(900, 1000 / 60);
      expect(view.scale).toBe(dpi < 1.5 ? 1.5 : 1);
    }
  });

  it("never overrides a pinned render scale", () => {
    const { view, advance } = clock(1, true);
    for (const ms of [15, 200, 1000, 8]) expect(advance(600, ms)).toBe(0);
    expect(view.scale).toBe(1);
  });
});

describe("flight resolution", () => {
  it("limits the second pass and preserves the native path at full density", () => {
    const view = new AdaptiveResolution();
    for (const width of [320, 390, 568, 768, 844, 1024, 1280, 2560, 3840]) {
      for (const height of [320, 390, 768, 844, 915, 1080, 1440, 2160]) {
        for (const ratio of [.5, .625, .75, .8, 1, 1.5, 2]) {
          const { scenery, output } = view.flightPixels(width, height, ratio);
          expect(scenery).toBe(ratio);
          expect(output).toBeGreaterThanOrEqual(ratio);
          if (output === ratio) continue;
          expect(output).toBeLessThanOrEqual(1);
          expect(output).toBeGreaterThan(scenery * 1.15);
          expect(Math.floor(width * output) * Math.floor(height * output)).toBeLessThanOrEqual(450_000);
        }
      }
    }
    for (const [width, height] of [[844,390], [390,844]] as const) {
      expect(view.flightPixels(width, height, .5)).toEqual({ scenery: .5, output: 1 });
    }
  });

  it.each([1, 1.25, 1.5, 2, 3])("under sustained load at DPR %s, sheds detail last and recovers it first", dpi => {
    const view = new AdaptiveResolution();
    let now = 0;
    const density = () => view.flightPixels(844, 390, Math.min(2, Math.max(.5, Math.min(dpi, 2) * view.scale)));
    const step = (frames: number, ms: number, pinned = false) => {
      const changes = [];
      for (let i = 0; i < frames; ++i) {
        if (view.sample(now += ms, dpi, pinned, density())) changes.push(density());
      }
      return changes;
    };
    expect(step(120, 120, true)).toHaveLength(0);
    const initial = step(120, 30);
    expect(view.scale).toBe(.5);
    expect(initial.at(-1)!.output).toBe(1);
    const low = step(180, 52);
    expect(low.at(-1)).toEqual({ scenery: .5, output: .5 });
    for (const pixels of low.slice(0, -1)) {
      expect(pixels.output).toBe(1);
      expect(pixels.scenery).toBeGreaterThanOrEqual(.5);
      expect(pixels.scenery).toBeLessThan(1);
    }
    expect(step(150, 35)).toHaveLength(0);
    const high = step(1400, 1000 / 60);
    expect(high[0]).toEqual({ scenery: .5, output: 1 });
    expect(view.scale).toBe(dpi >= 1.5 ? 1 : 1.5);
    expect(density().output).toBe(density().scenery);
  });
});
