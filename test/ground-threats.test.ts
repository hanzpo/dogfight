import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { groundAt } from "../src/sim/airfield";
import { stepGroundThreats } from "../src/sim/ground-threats";
import { missileName } from "../src/sim/missile";
import { rwrContacts } from "../src/sim/rwr";
import { ossaStrike } from "../src/sim/scenarios/ossa-strike";
import { loadScenario } from "../src/sim/scenarios/runner";
import { createFreeFlight } from "../src/sim/sortie";
import type { RoadVehicle } from "../src/sim/sortie";
import type { Scenario } from "../src/sim/scenarios/types";

function threatState(kind: RoadVehicle["kind"], side: "blue" | "red" = "red") {
  const state = createFreeFlight("f16c",[],{ preset:"guided" },"airborne");
  const scenario: Scenario = {
    ...ossaStrike,
    id:"test-threats",
    ground:[{ id:"threats", side, units:[{ kind, x:0, z:0 }] }],
    patrols:[],
    objectives:[{ kind:"destroy", label:"Destroy the threat", units:["threats"] }],
  };
  loadScenario(state,scenario);
  const jet = state.aircraft[0]!;
  jet.position.set(0,1000,3000);
  jet.velocity.set(100,0,0);
  jet.orientation.identity();
  jet.heightAboveGroundM = 1000 - groundAt(0,3000);
  state.sortie.phase = "flight";
  return { state, jet };
}

describe("ground threats", () => {
  it("leads a crossing aircraft with anti-aircraft guns", () => {
    const { state, jet } = threatState("AAA");
    stepGroundThreats(state,1/120);
    expect(state.projectiles).toHaveLength(1);
    const shot = state.projectiles[0]!;
    expect(shot.velocity.x).toBeGreaterThan(50);
    expect(shot.velocity.y).toBeGreaterThan(0);
    expect(shot.ownerId).toBe("ground-red-threats-0");
    expect(jet.damage.hitsTaken).toBe(0);
  });

  it("launches an infrared missile when the target is visible to its seeker", () => {
    const { state, jet } = threatState("MANPADS");
    jet.velocity.set(0,0,250);
    stepGroundThreats(state,1/120);
    expect(state.missiles).toHaveLength(1);
    expect(state.missiles[0]).toMatchObject({ kind:"aim9p", name:"9K31 Strela-1" });
    expect(state.missiles[0]!.track).toEqual({ kind:"aircraft", id:jet.id });
    expect(rwrContacts(state,jet.id).some(contact => contact.kind === "missile")).toBe(true);
  });

  it("tracks with a radar SAM and warns of the launch", () => {
    const { state, jet } = threatState("SAM");
    const tracking = rwrContacts(state,jet.id).find(contact => contact.label === "SA-6");
    expect(tracking).toMatchObject({ kind:"radar", level:"track" });
    expect(Math.abs(tracking!.bearingDeg)).toBeGreaterThan(170);
    stepGroundThreats(state,1/120);
    expect(state.missiles).toHaveLength(1);
    expect(missileName(state.missiles[0]!)).toBe("2K12 Kub");
    expect(state.events.some(event => event.type === "missile-launch" && event.targetId === jet.id)).toBe(true);
    expect(rwrContacts(state,jet.id).some(contact => contact.kind === "missile")).toBe(true);
  });

  it("does nothing outside a scenario or for a friendly side", () => {
    const peaceful = createFreeFlight("f16c",[],{ preset:"guided" },"airborne");
    peaceful.sortie.phase = "flight";
    peaceful.sortie.vehicles = [{ kind:"SAM", x:0, z:0, y:groundAt(0,0), startZ:0 }];
    stepGroundThreats(peaceful,1);
    expect(peaceful.missiles).toHaveLength(0);
    expect(rwrContacts(peaceful,peaceful.aircraft[0]!.id)).toHaveLength(0);

    const friendly = threatState("SAM","blue");
    stepGroundThreats(friendly.state,1);
    expect(friendly.state.missiles).toHaveLength(0);
    expect(rwrContacts(friendly.state,friendly.jet.id)).toHaveLength(0);
  });

  it("stops firing when the threat is destroyed", () => {
    const { state } = threatState("SAM");
    state.sortie.vehicles[0]!.cleared = state.time;
    stepGroundThreats(state,1);
    expect(state.missiles).toHaveLength(0);
  });
});
