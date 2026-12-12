import { readFileSync } from "node:fs";
import { Mesh, MeshStandardMaterial, Texture } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { LIVERIES } from "../src/sim/liveries";
import { ReplayRecorder } from "../src/sim/replay";
import { createNeutralMerge } from "../src/sim/scenario";
import { localDuel } from "../src/ui/flightSession";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";
import { applyPaint } from "../src/viewer/paint";
import { aircraftModel } from "./aircraftModel";

describe("aircraft paint", () => {
  it("only keeps registered choices for their own jet through links and replay", () => {
    const setup = readSetup({ jet: "fa18c", liveries: { fa18c: "cf18", f15c: "cf18", x: "../bad" } });
    expect(setup.liveries).toEqual({ fa18c: "cf18" });
    const { livery } = toMatchSetup(setupFromSearch(setupToSearch(setup)));
    expect(livery).toBe("cf18");
    expect(setupFromSearch("?jet=fa18c&livery=../bad").liveries).toBeUndefined();
    const scenario = localDuel("guns", "fa18c", "fa18c", false, livery);
    const recorder = new ReplayRecorder(scenario, {});
    recorder.capture(createNeutralMerge(scenario));
    expect(sampleAt(recorder.replay, 0)?.aircraft.map(plane => plane.livery)).toEqual(["cf18", undefined]);
  });

  it.each(AIRFRAME_IDS)("%s shares the clean mesh and repaints only the painted material", async jet => {
    const model = await aircraftModel(jet);
    const choices = LIVERIES[jet];
    expect(choices[0].id).toBe("");
    expect(new Set(choices.map(c => c.id)).size).toBe(choices.length);
    for (const { id } of choices.slice(1)) {
      const data = readFileSync("public/liveries/" + jet + "/" + id + ".webp");
      expect(data.toString("ascii", 8, 12)).toBe("WEBP");
    }
    const copy = model.clone(true);
    const texture = new Texture();
    const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
    applyPaint(copy, { texture, materials });
    expect(materials.size).toBeGreaterThan(0);
    expect(texture.flipY).toBe(false);
    for (const [source, painted] of materials) {
      expect(source.map).not.toBe(texture);
      expect(painted.map).toBe(texture);
      expect(painted.onBeforeCompile).toBe(source.onBeforeCompile);
      expect(painted.customProgramCacheKey).toBe(source.customProgramCacheKey);
    }
    const originals: Mesh[] = [];
    model.traverse(part => { if (part instanceof Mesh) originals.push(part); });
    let index = 0;
    copy.traverse(part => {
      if (!(part instanceof Mesh)) return;
      const original = originals[index++]!;
      expect(part.geometry).toBe(original.geometry);
      const { material } = original;
      // Some airbrake linings have a solid paint finish without a UV map.
      const painted = material instanceof MeshStandardMaterial && material.map && /airframe paint/i.test(material.name);
      expect(part.material).toBe(painted ? materials.get(material) : material);
    });
  });
});
