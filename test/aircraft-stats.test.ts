import { expect, test } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { aircraftCard } from "../src/ui/aircraftStats";

const number = (text: string) => Number(text.replace(/[^0-9.]/g, ""));

test("each aircraft shows eight measured numbers", () => {
  for (const id of AIRFRAME_IDS) {
    const { stats } = aircraftCard(id);
    expect(stats).toHaveLength(8);
    for (const stat of stats) expect(number(stat.value), `${id} ${stat.label}`).toBeGreaterThan(0);
  }
});

test("the numbers sit in the range of the real aircraft", () => {
  const value = (id: (typeof AIRFRAME_IDS)[number], label: string) => number(aircraftCard(id).stats.find((stat) => stat.label === label)!.value);
  expect(value("f16c", "Top speed")).toBeGreaterThan(1.8);
  expect(value("f16c", "Top speed")).toBeLessThan(2.1);
  expect(value("f5e", "Top speed")).toBeLessThan(value("f15c", "Top speed"));
  expect(value("f15c", "Climb rate")).toBeGreaterThan(value("f5e", "Climb rate"));
  expect(value("f16c", "Peak turn")).toBeGreaterThan(value("f16c", "Sustained turn"));
});
