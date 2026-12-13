import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { STORES, type StoreId } from "../src/sim/weapons/catalog";
import { carriage, hardpointPosition, hardpoints } from "../src/sim/weapons/hardpoints";
import { PRESETS, presets, validLoad } from "../src/sim/weapons/loadouts";

const manifest = JSON.parse(readFileSync("public/stores/manifest.json", "utf8")) as { stores: Record<string, unknown> };
const modelled = (id: StoreId) => id in manifest.stores && existsSync(`public/stores/${id}.glb`);

describe("stations", () => {
  it("has a model file and a manifest entry for every store", () => {
    for (const id of Object.keys(STORES) as StoreId[]) expect(modelled(id), id).toBe(true);
  });

  it.each(AIRFRAME_IDS)("%s takes only modelled stores, with a launcher for each missile and a model for each part", (id) => {
    for (const point of hardpoints(id)) {
      if (point.pylon) expect(existsSync(`public/stores/mounts/${point.pylon}.glb`), point.pylon).toBe(true);
      for (const store of Object.keys(point.accepts) as StoreId[]) {
        expect(modelled(store), `${point.id} ${store}`).toBe(true);
        const fit = carriage(id, point.id, store, point.accepts[store]!);
        if (STORES[store].kind === "missile") expect(fit.launcher, `${point.id} ${store}`).toBeDefined();
        for (const part of [fit.launcher, fit.rack]) {
          if (part) expect(existsSync(`public/stores/mounts/${part}.glb`), part).toBe(true);
        }
      }
    }
  });

  it("mirrors each paired J-10A station across the centreline", () => {
    for (const point of hardpoints("j10a")) {
      if (!point.mirror) continue;
      const other = hardpoints("j10a").find((entry) => entry.id === point.mirror)!;
      expect(other.mirror).toBe(point.id);
      expect({ ...other, id: point.id, label: point.label, mirror: point.mirror }).toEqual(point);
      const [x, y, z] = hardpointPosition("j10a", point.id);
      const [ox, oy, oz] = hardpointPosition("j10a", other.id);
      expect(ox).toBeCloseTo(-x, 2);
      expect(oy).toBeCloseTo(y, 2);
      expect(oz).toBeCloseTo(z, 2);
    }
  });

  it("lists only presets that every station accepts, with one id per role", () => {
    for (const id of Object.keys(PRESETS) as Array<keyof typeof PRESETS>) {
      for (const role of ["air", "ground"] as const) {
        const list = presets(id, role);
        expect(new Set(list.map((preset) => preset.id)).size, id + " " + role).toBe(list.length);
        for (const preset of list) expect(validLoad(id, preset.load), id + " " + preset.id).toEqual(preset.load);
      }
      const names = PRESETS[id].map((preset) => preset.role + preset.name);
      expect(new Set(names).size, id).toBe(names.length);
    }
  });

  it("gives the J-10A its eleven stations and presets for air and ground", () => {
    const points = hardpoints("j10a");
    expect(points.map((point) => point.label).sort((a, b) => Number(a) - Number(b))).toEqual(
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"],
    );
    expect(points.filter((point) => !point.mirror).map((point) => point.id)).toEqual(["c6"]);
    for (const role of ["air", "ground"] as const) {
      const list = presets("j10a", role);
      expect(list.length, role).toBeGreaterThan(0);
      for (const preset of list) expect(validLoad("j10a", preset.load), preset.id).toEqual(preset.load);
    }
    expect(Object.values(presets("j10a", "air").find((preset) => preset.id === "fox2")!.load)).toEqual([
      { store: "pl8", count: 1 },
      { store: "pl8", count: 1 },
    ]);
  });
});
