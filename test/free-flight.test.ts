import { WORLD } from "../src/sim/world";
import { describe, expect, it } from "vitest";
import { InstancedMesh, Matrix4, Vector3 } from "three";
import { BASE, groundAt } from "../src/sim/airfield";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { equip, remaining } from "../src/sim/loadout";
import {
  crossedRing, FLIGHT_RADIUS, MAX_MARKERS, placeObjects, PRACTICE_KINDS, RING_RADIUS,
  type Placement,
} from "../src/sim/practice";
import {
  createFreeFlight, createSortie, editFreeFlight, mapChanged, placedObjects, refreshObjectives, stepSortie,
} from "../src/sim/sortie";
import { outcomeOf } from "../src/ui/outcome";
import { readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";
import { snapshotFromMatch } from "../src/viewer";
import { PracticeField } from "../src/viewer/practice";
import { loadoutLabels } from "../src/ui/loadoutSummary";
import { missionCue } from "../src/ui/cueLayout";
import { SORTIE_HZ } from "../src/sim/runway";

const armed = <T extends { sortie: { stores: { safe?: boolean } } }>(state: T) => { state.sortie.stores.safe = false; return state; };

const idle = {pitch:0,roll:0,yaw:0,throttle:0,fire:false};
const released = {gear:false,brake:false};
const layout: Placement[] = [
  {id:1,x:BASE.x,z:-4500,kind:"Bullseye",height:0},
  {id:2,x:BASE.x+500,z:-6500,kind:"Balloon",height:800},
  {id:3,x:BASE.x,z:-7500,kind:"Ring",height:300},
];

describe("free flight", () => {
  it.each(AIRFRAME_IDS)("%s keeps a single jet, an empty map and the chosen fuel and slots", id => {
    const mission={preset:"clean",fuel:70} as const;
    const setup = readSetup({mode:"free",jet:id,mission,controls:"touch",weapons:"single"});
    const parsed = setupFromSearch(setupToSearch(setup));
    expect(parsed).toEqual(setup);
    expect(loadoutLabels(parsed)).toEqual(["Gun only"]);
    const match=toMatchSetup(parsed);
    expect(match).toMatchObject({sortie:true,freeFlight:true,mission,weapons:"guns",scheme:"touch"});
    const state=createFreeFlight(id,[],match.mission);
    expect(state.aircraft).toHaveLength(1);
    const jet=state.aircraft[0]!;
    expect(jet).toEqual(createSortie(id,mission).aircraft[0]);
    expect(jet.engine.fuelKg).toBeCloseTo(.7*airframe(id).mass.internalFuelKg,9);
    expect(state.sortie.stores).toEqual({...equip(id,mission),safe:true});
    expect(createFreeFlight(id,[],match.mission,"airborne").sortie.stores.safe).toBeFalsy();
    expect(state.sortie).toMatchObject({focus:-1,vehicles:[],phase:"departure",gearDown:true});
    state.tick=2*3600*SORTIE_HZ;
    for (let i=0;i<120;i++) stepSortie(state,idle,{gear:false,brake:true});
    expect(state.time).toBe(7201);
    expect(state.finished).toBe(false);
    expect(state.sortie.particles).toHaveLength(0);
    expect(state.events).toEqual([]);
  });

  it("preserves feedback and object identity when the map was only consulted", () => {
    const state = createFreeFlight("su27s",layout);
    const s = state.sortie;
    const markers = s.vehicles;
    s.lastClear = {time:2, count:1};
    markers[0]!.cleared = 2;
    const draft = layout.map(p=>({...p}));
    const before = JSON.stringify(state);
    expect(mapChanged(s,draft,false,false)).toBe(false);
    expect(editFreeFlight(state,draft,false,false)).toBe(false);
    expect(s.vehicles).toBe(markers);
    expect(JSON.stringify(state)).toBe(before);
    expect(mapChanged(s,draft,false,true)).toBe(true);
    expect(mapChanged(s,draft,true,false)).toBe(true);
    expect(mapChanged(s,draft.reverse(),false,false)).toBe(true);
  });

  it("rebuilds only the target layout and keeps the flight on its current tick", () => {
    const state=createFreeFlight("su27s",layout);
    const jet=state.aircraft[0]!;
    const s=state.sortie;
    for (let i=0;i<100;i++) stepSortie(state,{...idle,throttle:.45},released);
    const tick=state.tick;
    const before=JSON.stringify(jet);
    const wheels=structuredClone([s.compression,s.rimSpeed,s.wheelAngle]);
    s.vehicles[1]!.cleared=.2;
    s.freeFlight!.hits=1;
    const snap=snapshotFromMatch(state);
    expect(editFreeFlight(state,layout.slice(1),false,false)).toBe(true);
    expect(s.vehicles[0]!.cleared).toBe(.2);
    expect(s.focus).toBe(1);
    expect(editFreeFlight(state,layout,false,true)).toBe(true);
    expect(s.focus).toBe(-1);
    expect(s.vehicles[1]!.cleared).toBe(.2);
    expect(editFreeFlight(state,layout.map(p=>({...p,x:p.x+2})),false,false)).toBe(true);
    expect(s.vehicles[1]!.cleared).toBeUndefined();
    expect(state.tick).toBe(tick);
    expect(JSON.stringify(jet)).toBe(before);
    expect([s.compression,s.rimSpeed,s.wheelAngle]).toEqual(wheels);
    s.freeFlight!.hits++;
    expect(snap.sortie!.freeFlight!.hits).toBe(1);
    expect(snap.sortie!.vehicles[1]!.cleared).toBe(.2);
    expect(snap.sortie!.vehicles[1]!.x).toBe(layout[1]!.x);
    expect(editFreeFlight(state,[],false,false)).toBe(true);
    expect(s).toMatchObject({focus:-1,items:[],vehicles:[]});
    expect(s.particles).toHaveLength(0);
    expect(s.lastClear).toBeUndefined();
  });

  it("has no hostile events and keeps flying after all markers are cleared", () => {
    const state=createFreeFlight("f16c",[layout[1]!],{preset:"cas"});
    const s=state.sortie, jet=state.aircraft[0]!;
    const marker=s.vehicles[0]!;
    jet.position.set(marker.x,marker.y,marker.z-300);
    jet.orientation.identity();
    jet.velocity.set(0,0,160);
    s.phase="flight";
    s.weightOnWheels=false;
    s.gearDown=false;
    s.gearTicks=0;
    stepSortie(state,{...idle,fire:true},{...released,selection:1});
    expect(s.freeFlight!.hits).toBe(0);
    expect(remaining(s.stores,1)).toBe(13);
    expect(s.items).toHaveLength(1);
    for (let i=0;i<2*SORTIE_HZ && !s.freeFlight!.hits;i++) stepSortie(state,idle,released);
    expect(s.freeFlight!.hits).toBe(1);
    expect(s.items).toHaveLength(0);
    expect(s.focus).toBe(-1);
    expect(s.vehicles[0]!.cleared).toBe(state.time);
    expect(s.particles).toHaveLength(0);
    for (let i=0;i<SORTIE_HZ;i++) stepSortie(state,idle,released);
    expect(state.finished).toBe(false);
    expect(state.winnerId).toBeUndefined();
    expect(state.events.map(e=>e.type)).toEqual(["item-released","detonation","hit"]);
    const blast=snapshotFromMatch(state,0).impacts!.find(impact => impact[3] !== undefined)!;
    expect(blast[3]).toBeGreaterThan(5);
    expect(editFreeFlight(state,[layout[1]!],true,false)).toBe(true);
    expect(s.vehicles[0]!.cleared).toBeUndefined();
    expect(remaining(s.stores,1)).toBe(14);
    expect(s.items).toHaveLength(0);
    expect(s.freeFlight!.hits).toBe(1);
    expect(jet.alive).toBe(true);
  });

  it("protects Coastal Run and finished flights from editing", () => {
    const mission=createSortie("f16c");
    const snapshot=structuredClone(mission.sortie);
    expect(editFreeFlight(mission,layout,true,true)).toBe(false);
    expect(mission.sortie).toEqual(snapshot);
    const state=createFreeFlight("mig29a",layout);
    const own=state.aircraft[0]!;
    own.position.set(WORLD.x+FLIGHT_RADIUS+200,5000,WORLD.z);
    stepSortie(state,idle,released);
    expect(state.finished).toBe(true);
    expect(editFreeFlight(state,[],true,true)).toBe(false);
    expect(state.sortie.vehicles).toHaveLength(3);
    expect(outcomeOf(state,own.id)).toMatchObject({headline:"Free flight ended",verdict:"draw"});
  });
});

describe("practice objects", () => {
  it("uses the same hoop plane in both directions and ignores tangents and the rim", () => {
    const ring=placeObjects([layout[2]!])[0]!;
    const origin=new Vector3(ring.x,ring.y,ring.z);
    for (let angle=0;angle<360;angle++) {
      ring.yaw=angle*Math.PI/180;
      const n=new Vector3(Math.sin(ring.yaw),0,Math.cos(ring.yaw));
      const a=origin.clone().addScaledVector(n,-2);
      const b=origin.clone().addScaledVector(n,3);
      expect(crossedRing(a,b,ring)).toBe(true);
      expect(crossedRing(b,a,ring)).toBe(true);
      expect(crossedRing(a,origin,ring)).toBe(true);
      expect(crossedRing(origin,b,ring)).toBe(false);
      expect(crossedRing(a,a,ring)).toBe(false);
      a.y+=RING_RADIUS;
      b.y+=RING_RADIUS;
      expect(crossedRing(a,b,ring)).toBe(false);
      a.y-=.01;
      b.y-=.01;
      expect(crossedRing(a,b,ring)).toBe(true);
    }
  });

  it("counts passage on the crossing tick independently of a trigger tap", () => {
    const state=armed(createFreeFlight("f15c",[layout[2]!]));
    const jet=state.aircraft[0]!;
    const s=state.sortie;
    const ring=placedObjects(s)[0]!;
    jet.position.set(ring.x,ring.y,ring.z-2);
    jet.orientation.identity();
    jet.velocity.set(0,0,155);
    s.phase="flight";
    s.weightOnWheels=false;
    s.gearTicks=0;
    s.gearDown=false;
    refreshObjectives(s,jet);
    expect(missionCue(s)).toBe("waypoint");
    stepSortie(state,{...idle,fire:true},released);
    expect(ring.cleared).toBeUndefined();
    stepSortie(state,idle,released);
    expect(ring.cleared).toBe(2/SORTIE_HZ);
    for (let i=0;i<6;i++) stepSortie(state,idle,released);
    expect(s.freeFlight).toMatchObject({rings:1,hits:0});
    expect(s.lastClear?.ring).toBe(true);
    expect(jet.ammo).toBe(airframe(jet.airframe).gun.ammunition - 1);
    expect(s.focus).toBe(-1);
    expect(state.finished).toBe(false);
  });

  it("batches 32 objects in three draws and keeps transforms and bounds valid after an edit", () => {
    const items:Placement[]=Array.from({length:MAX_MARKERS},(_,i)=>({
      kind:PRACTICE_KINDS[i%3]!, id:i+1, x:BASE.x+200*i, z:BASE.z-i*500, height:500,
    }));
    const field=new PracticeField();
    const markers=placeObjects(items);
    field.update(markers);
    expect(field.children).toHaveLength(3);
    const batches=field.children as InstancedMesh[];
    const check=(objects:typeof markers) => {
      for (const mesh of batches) {
        const list=objects.filter(p=>p.kind===mesh.name && p.cleared===undefined);
        expect(mesh.count).toBe(list.length);
        expect(mesh.visible).toBe(!!mesh.count);
        const pos=mesh.geometry.getAttribute("position");
        const normals=mesh.geometry.getAttribute("normal");
        expect(pos.count).toBe(normals.count);
        expect(pos.count/3).toBeLessThan(1800);
        for (let i=0;i<pos.count;i++) {
          const normal=new Vector3().fromBufferAttribute(normals,i);
          expect(normal.length()).toBeCloseTo(1,5);
          if (mesh.name === "Ring") {
            expect(Math.hypot(pos.getX(i),pos.getY(i))).toBeGreaterThanOrEqual(RING_RADIUS-.00001);
          }
        }
        for (const [i,p] of list.entries()) {
          const transform=new Matrix4();
          mesh.getMatrixAt(i,transform);
          expect(transform.determinant()).toBeCloseTo(1,5);
          const loc=new Vector3().setFromMatrixPosition(transform);
          expect(mesh.boundingSphere!.containsPoint(loc)).toBe(true);
          expect(loc.x).toBeCloseTo(p.x,3);
          expect(loc.z).toBeCloseTo(p.z,3);
          expect(loc.y).toBeCloseTo(groundAt(p.x,p.z)+p.height,3);
          if (p.kind==="Ring") {
            const axis=new Vector3(0,0,1).transformDirection(transform);
            expect(crossedRing(loc.clone().sub(axis),loc.clone().add(axis),p)).toBe(true);
          }
        }
      }
    };
    check(markers);
    const versions=batches.map(m=>m.instanceMatrix.version);
    field.update(structuredClone(markers));
    expect(batches.map(m=>m.instanceMatrix.version)).toEqual(versions);
    const edited=placeObjects(items.slice(4).map(p=>({...p,x:p.x+12000})));
    edited[1]!.cleared=1;
    field.update(edited);
    check(edited);
    field.update([]);
    expect(batches.every(b=>!b.visible && b.count===0)).toBe(true);
  });
});
