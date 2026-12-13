import { describe, expect, it } from "vitest";
import { BASE } from "../src/sim/airfield";
import { DAM } from "../src/sim/landforms";
import { WORLD } from "../src/sim/world";
import { chartLabels, frameChart, MAX_SPAN, onChart, PLACES, scale } from "../src/ui/flightChart";

const size = { width: 900, height: 700 };
const names = (view: ReturnType<typeof frameChart>) =>
  chartLabels(size, [], undefined, onChart(view, size, BASE), scale(view, size)).places.map(p => p.text);

describe("place names on the flight map", () => {
  it("names the landforms and landmarks", () => {
    expect(PLACES.map(p => p.name)).toEqual(expect.arrayContaining([
      "Mount Calder", "Redwall Canyon", "Ashwater Dam", "Ellis", "Hollin Fjord", "Skarn Fjord",
      "Tablelands", "The Teeth", "Ashwater bridge", "Redwall bridge",
    ]));
  });

  it("shows the broad names on the overview and the small ones closer in", () => {
    const overview = names(frameChart(WORLD, MAX_SPAN * .95));
    expect(overview).toEqual(expect.arrayContaining(["Mount Calder", "Hollin Fjord", "Skarn Fjord", "Tablelands", "Redwall Canyon"]));
    expect(overview).not.toContain("Ashwater Dam");
    expect(names(frameChart({ x: DAM.x, z: -9000 }, 20_000))).toEqual(expect.arrayContaining(["Ashwater Dam", "Ashwater bridge"]));
    expect(names(frameChart({ x: 28_400, z: -12_000 }, 20_000))).toContain("The Teeth");
    expect(names(frameChart({ x: 13_600, z: 29_600 }, 20_000))).toEqual(expect.arrayContaining(["Redwall bridge", "Redwall Canyon"]));
  });

  it("keeps place names off each other and off the base names", () => {
    const view = frameChart({ x: DAM.x, z: -9000 }, 30_000);
    const labels = chartLabels(size, [], undefined, onChart(view, size, BASE), scale(view, size));
    const boxes = [...labels.places, ...labels.airport];
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      expect(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y).toBe(false);
    }
  });
});
