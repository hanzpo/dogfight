import { expect, it } from "vitest";
import { CARRIER_ID } from "../src/sim/carrier-layout";
import { createFreeFlight } from "../src/sim/sortie";
import { airfieldAudio } from "../src/ui/hooks/useCockpitAudio";

it("follows the live shuttle without sounding the hold or replaying a launch on restore", () => {
  const s = createFreeFlight("fa18c",[],undefined,"runway",CARRIER_ID).sortie;
  const shuttle = s.carrier!.shuttle!;
  let sample = airfieldAudio(s,0);
  expect(sample.deck).toBeUndefined();
  shuttle.release = .1;
  sample = airfieldAudio(s,.1,sample);
  expect(sample.hardware).toBe("rail");
  shuttle.travel = 3;
  sample = airfieldAudio(s,.2,sample);
  expect(sample.deck?.speed).toBeCloseTo(30);
  const repeated = airfieldAudio(s,.2,sample);
  expect(repeated.hardware).toBeUndefined();
  expect(repeated.deck).toEqual(sample.deck);
  for (const restored of [airfieldAudio(s,.1,sample),airfieldAudio({...s},1,sample)]) {
    expect(restored.hardware).toBeUndefined();
    expect(restored.deck?.speed).toBe(0);
  }
  s.carrier!.shuttle = undefined;
  expect(airfieldAudio(s,.3,sample).hardware).toBe("release");
});

it("uses mean cable payout per side and quiets at a stop even while attached", () => {
  const s = createFreeFlight("fa18c",[],undefined,"final",CARRIER_ID).sortie;
  const deck = s.carrier!;
  let sample = airfieldAudio(s,1);
  deck.cable = {wire:2,payout:0};
  sample = airfieldAudio(s,1.1,sample);
  expect(sample.hardware).toBe("wire");
  deck.cable.payout = 12;
  sample = airfieldAudio(s,1.2,sample);
  expect(sample.deck?.speed).toBeCloseTo(60);
  sample = airfieldAudio(s,1.3,sample);
  expect(sample.deck?.speed).toBe(0);
  expect(sample.hardware).toBeUndefined();
  deck.cable = undefined;
  sample = airfieldAudio(s,1.4,sample);
  expect(sample.hardware).toBe("release");
  expect(airfieldAudio(s,1.5,sample).hardware).toBeUndefined();
});
