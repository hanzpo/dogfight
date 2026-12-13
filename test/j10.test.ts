import { expect, it } from "vitest";
import { degrees } from "../src/math";
import { airframe } from "../src/sim/airframes";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { SORTIE_HZ } from "../src/sim/runway";
import { flightBindings } from "../src/ui/components/IntroModal";
import { flapLabel } from "../src/ui/flightInstruments";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { FULL_STICK_POINTS, fullAftStick } from "./helpers/full-stick";

const j10 = airframe("j10a");

it("bounds full aft stick near the published +9 g over the envelope", () => {
  // Vayu IV/2020, p. 37: +9/−3 g.
  expect(j10.flcs.maxLoadFactor).toBe(9);
  expect(j10.flcs.minLoadFactor).toBe(-3);
  const peaks:string[] = [];
  for (const [speed,altitude] of FULL_STICK_POINTS) {
    const {peak,alpha} = fullAftStick("j10a",speed,altitude);
    peaks.push(`${speed}@${altitude} ${peak.toFixed(2)}`);
    expect(peak,`${speed} m/s at ${altitude} m`).toBeLessThan(9.6);
    expect(degrees(alpha)).toBeLessThan(degrees(j10.flcs.alphaLimitRad)+.6);
    if (speed >= 250 && altitude <= 3000) expect(peak).toBeGreaterThan(8.5);
  }
  console.log("J-10A full aft stick: " + peaks.join(", "));
});

it("has no flap selector and no leading-edge devices", () => {
  expect(j10.aero.highLift).toBeUndefined();
  expect(j10.aero.leadingEdge).toBeUndefined();
  const f = createFreeFlight("j10a",[],undefined,"final");
  const jet = f.aircraft[0]!;
  const input = new PilotInput();
  input.reset(0);
  for (const key of ["KeyF","KeyR"]) {
    input.setKey(key,true);
    input.setKey(key,false);
    stepSortie(f,{...input.sample(1/SORTIE_HZ),throttle:jet.controls.throttle},input.groundControls());
  }
  expect(jet.flcs.flapSetting).toBeUndefined();
  expect(jet.flcs.leadingEdgeRad).toBeUndefined();
  expect(flapLabel(jet.flcs,j10.aero.highLift?.travelRad)).toBe("");
  const rows = flightBindings({aircraft:"j10a",sortie:true,scheme:"desktop",weapons:"guns",settings:DEFAULT_SETTINGS});
  expect(rows.some(row => /flap/i.test(row.action))).toBe(false);
});
