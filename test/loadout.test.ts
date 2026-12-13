import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { OnlineClient } from "../src/net/client";
import { MatchRoom, type Connection } from "../src/net/room";
import { COUNTDOWN_MS } from "../src/net/protocol";
import { AIRFRAME_IDS, COMBAT_AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { decodeLoad, DEFAULT_MISSION, encodeLoad, equip, missionLoad, readMissionLoadout, remaining, selectStore } from "../src/sim/loadout";
import { hardpoints } from "../src/sim/weapons/hardpoints";
import { STORES } from "../src/sim/weapons/catalog";
import { describeLoad, duelLoad, presets } from "../src/sim/weapons/loadouts";
import { ReplayRecorder } from "../src/sim/replay";
import { createNeutralMerge, duelScenario } from "../src/sim/scenario";
import { createSortie, refreshObjectives, stepSortie, type SortieState } from "../src/sim/sortie";
import { loadoutLabels } from "../src/ui/loadoutSummary";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { LOADOUTS, readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";
import { snapshotFromMatch } from "../src/viewer";
import { PilotInput } from "../src/ui/input/pilot-input";

const neutral = { pitch:0, roll:0, yaw:0, throttle:.6, fire:false };
const switches = { gear:false, brake:false };

describe("preflight inventory", () => {
  it.each(AIRFRAME_IDS)("%s keeps every ground preset, fuel and independent restart inventory", id => {
    for (const choice of presets(id,"ground")) {
      const mission = { preset:choice.id, fuel:35 };
      const setup = readSetup({mode:"sortie", jet:id, mission});
      const fromLink = toMatchSetup(setupFromSearch(setupToSearch(setup)));
      expect(fromLink.mission).toEqual(mission);
      const a = createSortie(id,fromLink.mission);
      const jet = a.aircraft[0]!;
      expect(jet.engine.fuelKg).toBeCloseTo(airframe(id).mass.internalFuelKg*.35,9);
      expect(jet.massKg).toBeCloseTo(airframe(id).mass.emptyKg+jet.engine.fuelKg,9);
      const snap = snapshotFromMatch(a);
      const full = a.sortie.stores.inventory.map(entry => entry.remaining);
      for (const entry of a.sortie.stores.inventory) entry.remaining = 0;
      const b = createSortie(id,mission);
      expect(b.sortie.stores.inventory.map(entry => entry.remaining)).toEqual(full);
      expect(snap.sortie!.stores.inventory.map(entry => entry.remaining)).toEqual(full);
      for (const entry of b.sortie.stores.inventory) {
        const item = STORES[entry.store];
        expect(entry.remaining).toBe(item.kind === "rockets" ? item.rounds * entry.count : entry.count);
      }
      expect(loadoutLabels(setup)).toEqual([describeLoad(choice.load) || "Gun only"]);
    }
  });
  it("treats out-of-bounds fuel and malformed preset names as untrusted", () => {
    for (const fuel of ["1000","Infinity",14.5,19,101,NaN,{},[],null]) {
      expect(readMissionLoadout({fuel,preset:"__proto__"})).toEqual(DEFAULT_MISSION);
    }
    expect(readMissionLoadout({fuel:"20",preset:"cas"})).toEqual({fuel:20,preset:"cas"});
    expect(setupFromSearch("?mode=sortie&preset=heavy&fuel=100").mission).toEqual({preset:"heavy",fuel:100});
    expect(createSortie("f15c",{preset:"strike"}).sortie.stores.groups).toEqual([]);
  });

  it("carries a station by station load through storage and the address bar", () => {
    const load = { l3:{store:"mk84",count:1}, r7:{store:"mk84",count:1}, l1:{store:"aim9m",count:1} } as const;
    const mission = readMissionLoadout({preset:"strike", loads:{f16c:load}});
    expect(mission.loads?.f16c).toEqual(load);
    expect(missionLoad("f16c",mission)).toEqual(load);
    expect(missionLoad("fa18c",mission)).toEqual(missionLoad("fa18c",{preset:"strike"}));
    const setup = readSetup({mode:"free", jet:"f16c", mission});
    expect(setupFromSearch(setupToSearch(setup)).mission.loads?.f16c).toEqual(load);
    expect(equip("f16c",mission).inventory.map(entry => entry.store).sort()).toEqual(["aim9m","mk84","mk84"]);
    expect(equip("f16c",mission).groups).toEqual(["mk84"]);
    expect(loadoutLabels(setup)).toEqual(["2× Mk 84 · 1× AIM-9M"]);
    expect(decodeLoad("f16c",encodeLoad({}))).toEqual({});
    expect(missionLoad("f16c",readMissionLoadout({preset:"strike",loads:{f16c:{}}}))).toEqual({});
  });

  it("drops stations, stores and counts a jet cannot carry", () => {
    const mission = readMissionLoadout({preset:"strike", loads:{
      f16c:{ c5:{store:"mk82",count:3}, l3:{store:"mk82",count:9}, x1:{store:"aim9m",count:1}, l2:{store:"nope",count:1}, l1:{store:"aim9m",count:"1"} },
      __proto__:{ l1:{store:"aim9m",count:1} },
    }});
    expect(mission.loads?.f16c).toEqual({ l3:{store:"mk82",count:3} });
    expect(decodeLoad("f16c","c5-mk82-3.l3-mk82-9.r7-r73-1.l4-tank370-1")).toEqual({ l3:{store:"mk82",count:3}, l4:{store:"tank370",count:1} });
    for (const id of AIRFRAME_IDS) for (const station of hardpoints(id)) {
      for (const [store, most] of Object.entries(station.accepts)) {
        const one = {[station.id]:{store,count:most}};
        expect(decodeLoad(id, encodeLoad(one as never))).toEqual(one);
      }
    }
  });

  it("cycles over exactly the weapons still loaded from every selection", () => {
    for (const id of AIRFRAME_IDS) for (const choice of presets(id,"ground")) {
      const stores = equip(id,{preset:choice.id});
      const groups = stores.groups.length;
      for (let empty = 0; empty <= groups; empty++) {
        for (const entry of stores.inventory) entry.remaining = empty && stores.groups.indexOf(entry.store) === empty - 1 ? 0 : entry.count;
        const air = stores.air.map((_, i) => groups + i + 1);
        const expected = [0, ...stores.groups.map((_, i) => i + 1).filter(i => i !== empty), ...air];
        stores.selected = 0;
        const seen = new Set<number>();
        let safe = 0;
        for (let step=0; step<=expected.length; step++) {
          selectStore(stores,"next");
          if (stores.safe) safe++;
          else seen.add(stores.selected);
        }
        expect(safe).toBe(1);
        expect([...seen].sort((a,b)=>a-b)).toEqual(expected);
        expect(stores.selected).toBe(0);
        if (empty) expect(selectStore(stores,empty)).toBe(false);
      }
    }
  });

  it.each(COMBAT_AIRFRAME_IDS)("%s uses the chosen air inventory in the simulation and replay", id => {
    for (const loadout of LOADOUTS.map(choice => choice.value)) {
      const scenario = {...duelScenario(loadout),airframes:{"blue-1":id,"red-1":id}};
      expect(scenario.weapons ?? "guns").toBe(loadout);
      const n = Object.values(duelLoad(id,loadout)).filter(entry => STORES[entry.store].kind === "missile").length;
      expect(n).toBe(loadout === "guns" ? 0 : loadout === "single" ? 1 : loadout === "fox2" ? 2 : n);
      expect(n > 0).toBe(loadout !== "guns");
      const state = createNeutralMerge(scenario);
      const recorder = new ReplayRecorder(scenario,{});
      for (let remaining=n; remaining>=0; remaining--) {
        state.tick += 12;
        state.time = state.tick*scenario.fixedDt;
        for (const jet of state.aircraft) {
          expect(jet.stores.missileStations).toBe(n);
          jet.stores.missiles=remaining;
        }
        recorder.captureNow(state);
        const expected = snapshotFromMatch(state).aircraft.map(jet => jet.rails);
        expect(sampleAt(recorder.replay,state.time)?.aircraft.map(jet => jet.rails)).toEqual(expected);
        expect(expected[0]?.filter(Boolean)).toHaveLength(remaining);
      }
    }
  });
});

// Use abstract markers on a featureless patch of sky. No pilot assistance can
// change the aircraft's state or its attitude.
function icons(): SortieState {
  const state = createSortie("f16c");
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  jet.position.set(0,2000,0);
  jet.velocity.set(0,0,180);
  jet.orientation.identity();
  Object.assign(s,{phase:"flight",weightOnWheels:false,gearDown:false,gearTicks:0});
  s.vehicles = [[0,-50],[0,300],[100,550],[310,20],[0,2400]].map(([x,z]) =>
    ({x:x!, y:2000,z:z!,startZ:z!,kind:"AAA"}));
  return state;
}

describe("mission game markers", () => {
  it("prefers a centred marker over a closer one behind and keeps a stable selection through small crossings", () => {
    const state=icons(),s=state.sortie,jet=state.aircraft[0]!;
    refreshObjectives(s,jet);
    expect(s.focus).toBe(1);
    s.vehicles[1]!.x=42;
    s.vehicles[2]!.x=0;
    refreshObjectives(s,jet);
    expect(s.focus).toBe(1);
    s.vehicles[1]!.x=300;
    refreshObjectives(s,jet);
    expect(s.focus).toBe(2);
    expect(jet.position.equals(new Vector3(0,2000,0))).toBe(true);
    expect(jet.orientation.toArray()).toEqual([0,0,0,1]);
  });

  it("releases a bomb on an empty map, behind a marker or on a return leg", () => {
    for (const marker of [-1,0,3,4]) {
      const state = icons(),s=state.sortie;
      s.vehicles=marker < 0 ? [] : [s.vehicles[marker]!];
      if (marker===3) s.freeFlight = {home:true,rings:0,hits:0};
      stepSortie(state,{...neutral,fire:true},{...switches,selection:1});
      expect(s.vehicles.every(v=>v.cleared===undefined)).toBe(true);
      expect(s.items).toHaveLength(1);
      expect(s.items[0]).toMatchObject({kind:"bomb",store:"mk82"});
      expect(remaining(s.stores,1)).toBe(5);
    }
  });

  it("releases one bomb for each distinct press in CCIP", () => {
    const state=icons(),s=state.sortie;
    stepSortie(state,{...neutral,fire:true},{...switches,selection:1});
    expect(remaining(s.stores,1)).toBe(5);
    for (let i=0;i<62;i++) stepSortie(state,{...neutral,fire:true},switches);
    expect(remaining(s.stores,1)).toBe(5);
    stepSortie(state,neutral,switches);
    stepSortie(state,{...neutral,fire:true},switches);
    expect(remaining(s.stores,1)).toBe(4);
  });

  it("keeps a held trigger on its weapon after the last one goes", () => {
    const state=icons(),s=state.sortie;
    for (const entry of s.stores.inventory) if (entry.store === "mk82") entry.remaining = entry.station === "l3" ? 1 : 0;
    stepSortie(state,neutral,{...switches,selection:1});
    const ammo=state.aircraft[0]!.ammo;
    for (let i=0;i<152;i++) stepSortie(state,{...neutral,fire:true},switches);
    expect(remaining(s.stores,1)).toBe(0);
    expect(s.stores.selected).toBe(1);
    expect(state.aircraft[0]!.ammo).toBe(ammo);
    selectStore(s.stores,"next");
    expect(s.stores.air).toEqual(["aim120c","aim9m"]);
    expect(s.stores.selected).toBe(s.stores.groups.length + 1);
  });
});

describe("network authority", () => {
  it("shares the host loadout in private flights but keeps quick match fixed", () => {
    for (const quick of [false,true]) {
      const room = new MatchRoom("ABC23",{quick});
      const player = (): Connection => ({send:()=>{},close:()=>{}});
      const a=player(),b=player();
      room.join(a,"one","f16c");
      room.receive(a,{type:"weapons",weapons:"single"});
      room.join(b,"two","mig29a");
      room.receive(b,{type:"weapons",weapons:"fox2"});
      room.receive(a,{type:"ready",ready:true});
      room.receive(b,{type:"ready",ready:true});
      room.advance(1);
      room.advance(1+COUNTDOWN_MS);
      expect(room.simulation?.state.aircraft.map(a=>a.stores.missiles)).toEqual(quick ? [0,0] : [1,1]);
    }
  });

  it("consumes taps only on a frame that publishes controls", () => {
    const sent:boolean[]=[];
    const client = new OnlineClient(msg=>{if(msg.type==="input")sent.push(msg.controls.fire)});
    client.receive({type:"start",scenario:duelScenario("guns"),you:"blue-1"},0);
    client.heartbeat(0);
    client.receive({type:"pong",id:1,tick:0},100);
    const pilot=new PilotInput();
    const sample=(dt:number)=>pilot.sample(dt,0);
    client.frame(100,sample);
    pilot.setKey("Space",true);
    pilot.setKey("Space",false);
    client.frame(100,sample);
    client.frame(120,sample);
    client.frame(140,sample);
    expect(sent).toEqual([false,true,false]);
  });
});
