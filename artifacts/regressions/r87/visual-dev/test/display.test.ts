import { compassMarks, su27Placement } from "../src/ui/components/Su27Instruments";
import { describe, expect, it } from "vitest";
import { Data3DTexture } from "three";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { HUD_STYLES } from "../src/ui/hudStyles";
import { Exhaust } from "../src/viewer/exhaust";

describe("aircraft presentation", () => {
  it("has distinct flight and combat artwork for every selectable aircraft", () => {
    const styles = AIRFRAME_IDS.map(id => HUD_STYLES[id]);
    for (const symbol of ["marker", "arrow", "badge", "cueFrame"] as const) {
      expect(new Set(styles.map(style => style[symbol])).size).toBe(AIRFRAME_IDS.length);
    }
    expect(AIRFRAME_IDS.filter(id => HUD_STYLES[id].metric)).toEqual(["mig29a", "su27s"]);
  });

  it("does not carry a stale flame or heat haze into a new flight after shutdown", () => {
    const jet = new Exhaust(.4, new Data3DTexture(), .37, "mig29a");
    jet.update(3, true);
    jet.update(3.1, true, false);
    expect(jet.visible).toBe(false);
    expect(jet.material.uniforms["power"]!.value).toBe(0);
    jet.update(3.01, false);
    expect(jet.visible).toBe(true);
    expect(jet.material.uniforms["power"]!.value).toBe(0);
    jet.update(3.01, false, false);
    jet.update(3, true);
    expect(jet.material.uniforms["power"]!.value).toBe(1);
    expect(jet.material.uniforms["seconds"]!.value).toBeCloseTo(3.37);
    jet.dispose();
  });

  it("keeps exhaust transitions independent of frame rate and resets on a replay seek", () => {
    const jet = new Exhaust(.4, new Data3DTexture(), 0);
    const power = () => jet.material.uniforms["power"]!.value as number;
    jet.update(0, false);
    expect(power()).toBe(0);
    jet.update(.1, true);
    const first = power();
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(1);
    jet.update(.1, true);
    expect(power()).toBe(first);
    jet.update(0, false);
    expect(power()).toBe(0);
    for (let i = 1; i <= 6; i++) jet.update(i / 60, true);
    expect(power()).toBeCloseTo(first);
    jet.update(.2, false);
    expect(power()).toBeLessThan(first);
    jet.update(10, true);
    expect(power()).toBe(1);
    jet.dispose();
  });
});

it("wraps the Flanker compass at north and keeps the upper row on screen", () => {
  expect(compassMarks(359).labels).toEqual(["35", "00", "01"]);
  expect(compassMarks(1).shift).toBe(-4);
  for (const [width, height] of [[320, 568], [844, 390], [1200, 780]] as const) {
    const { y, rise, scale } = su27Placement({width, height, top: 60, bottom: height - 38});
    expect(y - (rise + 36) * scale).toBeGreaterThanOrEqual(59);
    expect(scale * 380).toBeLessThanOrEqual(width);
  }
});

it("separates the Flanker compass, attitude symbol and lower readouts across aspect ratios", () => {
  for (const [width, height, top, bottom] of [
    [480,320,14,238], [568,320,14,235], [667,375,14,286], [844,390,14,297],
    [932,430,14,334], [1024,768,14,674], [320,568,138,374], [390,844,200,590],
    [768,1024,280,815], [1280,720,76,562],
  ] as const) {
    for (const chase of [true,false]) {
      const {y,scale,rise,rail} = su27Placement({width,height,top,bottom,chase});
      expect(y - (rise + 40)*scale).toBeGreaterThanOrEqual(top - .01);
      expect(y + (rail + 20)*scale).toBeLessThanOrEqual(bottom + .01);
      expect(rise - 19).toBeGreaterThan(55);
      expect(rise - rail).toBeGreaterThanOrEqual(25.99);
      expect(rail).toBeGreaterThanOrEqual(55.99);
      if (chase) expect(y + 26 * scale).toBeLessThan(height * .5);
      else expect(Math.abs(y - height / 2)).toBeLessThan(2);
    }
  }
});
