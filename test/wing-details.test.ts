import { Group } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { mountWingDetails } from "../src/viewer";

describe("wing detail visibility", () => {
  it.each(AIRFRAME_IDS)("%s handles clean wings, replay seeks and switching back to the hangar", id => {
    const frame = airframe(id);
    const jet = new Group();
    const template = new Group();
    const paint = mountWingDetails(jet, frame, template);
    const mounts = jet.children.filter(child => child.name === "carrier");
    const details = frame.rails.map((_, i) => jet.getObjectByName(`rail-${i}`)!);
    expect(mounts).toHaveLength(frame.pylonHeightM ? frame.rails.length : 0);
    expect(jet.children.every(child => !child.visible)).toBe(true);

    for (const state of [[], [true], [false], [true, true], [false, true], [false, false], undefined, []]) {
      for (const detached of [new Set(["left"]), new Set(["right"]), new Set<string>()]) {
        paint(state, detached);
        for (const [i, [x]] of frame.rails.entries()) {
          const present = !detached.has(x < 0 ? "left" : "right");
          if (mounts.length) expect(mounts[i]!.visible).toBe(present && i < (state?.length ?? 0));
          expect(details[i]!.visible).toBe(present && state?.[i] === true);
        }
      }
    }
    expect(template.visible).toBe(true);
    expect(jet.children.every(child => !child.visible)).toBe(true);
  });
});
