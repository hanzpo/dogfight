import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SCENARIOS } from "../src/sim/scenarios";
import { loadScenario } from "../src/sim/scenarios/runner";
import { createFreeFlight } from "../src/sim/sortie";
import { ScenarioList, ScenarioOffer, ScenarioPanel, ScenarioResultNotice } from "../src/ui/components/Scenarios";
import { recordResult } from "../src/ui/scenarioRecords";

const result = (id: string, success: boolean, score?: number) => ({ id, success, reason: "", elapsed: 0, at: 0, ...(score !== undefined ? { score } : {}) });

describe("scenario records", () => {
  it("keep a success with the best time or the best landing, and ignore failures", () => {
    let records = recordResult({}, result("redwall-run", false, 50));
    expect(records).toEqual({});
    records = recordResult(records, result("redwall-run", true, 120));
    records = recordResult(records, result("redwall-run", true, 140));
    expect(records["redwall-run"]).toEqual({ done: true, best: 120 });
    records = recordResult(records, result("tarn-short-field", true, 60));
    records = recordResult(records, result("tarn-short-field", true, 80));
    expect(records["tarn-short-field"]).toEqual({ done: true, best: 80 });
  });
});

describe("scenario panels", () => {
  it("lists every scenario nearest first, with a check and best time for a completed one", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "gull");
    const html = render(<ScenarioList jet={state.aircraft[0]} records={{ "redwall-run": { done: true, best: 96 } }}
      start={() => {}} abandon={() => {}} back={() => {}}/>);
    for (const scenario of SCENARIOS) expect(html).toContain(scenario.name);
    expect(html.indexOf("Gull Point scramble")).toBeLessThan(html.indexOf("Calder duel"));
    expect(html).toContain("Completed, best 1:36");
    expect(html).not.toContain("Abandon");
  });

  it("shows the objective with progress and the clock while a scenario runs", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "kell");
    loadScenario(state, SCENARIOS.find(s => s.id === "kell-column")!);
    const html = render(<ScenarioPanel state={state}/>);
    expect(html).toContain("Kell Road column");
    expect(html).toContain("Stop the column");
    expect(html).toContain("0 / 6");
  });

  it("offers the base's scenario and reports how one ended", () => {
    const state = createFreeFlight("f16c", [], { preset: "clean" }, "runway", "gull");
    state.sortie.offer = { id: "gull-scramble" };
    const offer = (scheme: "desktop" | "gamepad" | "touch") => render(<ScenarioOffer sortie={state.sortie} scheme={scheme} accept={() => {}}/>);
    expect(offer("desktop")).toContain("<kbd>Enter</kbd>");
    expect(offer("desktop")).not.toContain("<button");
    expect(offer("gamepad")).toMatch(/<kbd[^>]*>A<\/kbd>/);
    expect(offer("touch")).toContain("<button");
    state.sortie.scenarioResult = { ...result("gull-scramble", false), reason: "Out of time." };
    const html = render(<ScenarioResultNotice sortie={state.sortie} time={1} records={{}}/>);
    expect(html).toContain("Gull Point scramble failed");
    expect(html).toContain("Out of time.");
    expect(render(<ScenarioResultNotice sortie={state.sortie} time={20} records={{}}/>)).toBe("");
  });
});
