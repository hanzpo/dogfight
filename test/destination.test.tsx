import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { touchdownPoint } from "../src/sim/airfield";
import { chooseDestination, createFreeFlight, destination, stepSortie, steeringBase } from "../src/sim/sortie";
import { baseById } from "../src/sim/world";
import type { Sortie } from "../src/sim/sortie";
import { navigating, missionCue } from "../src/ui/cueLayout";
import { navCaption } from "../src/ui/flightInstruments";
import { baseAt, ChartInk } from "../src/ui/components/FlightChart";
import { frameChart, onChart } from "../src/ui/flightChart";

const idle = { pitch: 0, roll: 0, yaw: 0, throttle: 0, fire: false };
const ring = { id: 1, kind: "Ring" as const, x: 0, z: -6000, height: 400 };

describe("destination base", () => {
  it("falls back to the nearest base and steers to a chosen one instead", () => {
    const f = createFreeFlight("f16c", [], undefined, "airborne");
    const s = f.sortie, jet = f.aircraft[0]!;
    expect(navigating(s)).toBe(false);
    expect(steeringBase(s, jet.position)?.id).toBe("corran");
    chooseDestination(s, "gull");
    expect(navigating(s)).toBe(true);
    expect(missionCue(s)).toBe("runway");
    expect(steeringBase(s, jet.position)?.id).toBe("gull");
    expect(destination(s, jet.position)).toEqual(touchdownPoint(baseById("gull"), jet.position));
    expect(navCaption(s, jet)).toMatch(/^GULL POINT (17|35) {2}[\d.]+ KM$/);
    chooseDestination(s, "nowhere");
    expect(s.destination).toBeUndefined();
    expect(steeringBase(s, jet.position)?.id).toBe("corran");
  });

  it("outranks the pilot's markers but not a running scenario", () => {
    const f = createFreeFlight("f16c", [ring], undefined, "airborne");
    const s = f.sortie, jet = f.aircraft[0]!;
    expect(missionCue(s)).toBe("waypoint");
    chooseDestination(s, "ellis");
    expect(missionCue(s)).toBe("runway");
    expect(navCaption(s, jet)).toMatch(/^PORT ELLIS /);
    const cue = { x: 1000, z: 2000, y: 300, label: "Gate" };
    s.scenario = { cue } as unknown as Sortie["scenario"];
    expect(destination(s, jet.position)).toBe(cue);
    expect(steeringBase(s, jet.position)).toBeUndefined();
    expect(navCaption(s, jet)).toMatch(/^GATE /);
    s.scenario = { cue: undefined } as unknown as Sortie["scenario"];
    expect(steeringBase(s, jet.position)?.id).not.toBe("ellis");
  });

  it("clears on landing at the chosen base and keeps it elsewhere", () => {
    const there = createFreeFlight("f16c", [], undefined, "runway", "gull");
    chooseDestination(there.sortie, "gull");
    stepSortie(there, idle, { gear: true, brake: true });
    expect(there.sortie.destination).toBeUndefined();
    const elsewhere = createFreeFlight("f16c", [], undefined, "runway", "corran");
    chooseDestination(elsewhere.sortie, "gull");
    stepSortie(elsewhere, idle, { gear: true, brake: true });
    expect(elsewhere.sortie.destination).toBe("gull");
  });

  it("picks a base from a tap on the chart and marks the chosen one", () => {
    const size = { width: 900, height: 700 };
    const view = frameChart({ x: 20000, z: -5000 }, 40000);
    const gull = onChart(view, size, baseById("gull"));
    expect(baseAt(view, size, gull, 16)).toBe("gull");
    expect(baseAt(view, size, { x: gull.x + 10, y: gull.y - 8 }, 16)).toBe("gull");
    expect(baseAt(view, size, { x: gull.x + 90, y: gull.y + 90 }, 16)).toBeUndefined();
    const plain = renderToStaticMarkup(<svg><ChartInk size={size} view={view} points={[]} spent={new Set()} /></svg>);
    expect(plain).not.toContain('data-chart="destination"');
    const marked = renderToStaticMarkup(<svg><ChartInk size={size} view={view} points={[]} spent={new Set()} chosen="gull" /></svg>);
    expect(marked).toContain('data-chart="destination"');
    expect(marked).toContain(`cx="${gull.x}" cy="${gull.y}"`);
  });
});
