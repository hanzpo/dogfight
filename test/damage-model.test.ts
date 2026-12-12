import { expect, it } from "vitest";
import { BoxGeometry, Data3DTexture, Euler, Group, Mesh, PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CameraDirector } from "../src/viewer/cameras";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { AirframeSections } from "../src/viewer/fracture";
import { createSortie } from "../src/sim/sortie";
import { airframe, AIRFRAME_IDS } from "../src/sim/airframes";
import { condition, damageEffects, progressDamage, readCondition } from "../src/sim/damage";
import { sectionAt } from "../src/sim/structure";
import { hullContact } from "../src/sim/landing-gear";
import { bodyAxes, stepAircraft } from "../src/sim/flight-model";
import { createNeutralMerge, neutralMerge } from "../src/sim/scenario";
import { DogfightSimulation } from "../src/sim/simulation";
import { ReplayRecorder } from "../src/sim/replay";
import { sampleAt } from "../src/ui/hooks/useReplayPlayback";
import { audiblePower } from "../src/ui/hooks/useCockpitAudio";
import { damageMessage, endView } from "../src/ui/components/FlightEnd";
import { DamageTrail, leakSource } from "../src/viewer/damage-trail";
import { AirframeDamage } from "../src/viewer/airframe-damage";
import { buildPlaceholder } from "../src/viewer/placeholder";
import { aboutCentreOfGravity, snapshotFromMatch, type ViewerAircraft } from "../src/viewer";
import { cloneAircraft } from "./helpers/envelope";

const dt = neutralMerge.fixedDt;
it("matching wing damage produces opposite roll and yaw and less lift", () => {
  const clean = createNeutralMerge().aircraft[0]!;
  const left = cloneAircraft(clean);
  const right = cloneAircraft(clean);
  left.damage.subsystems["left-wing"] = .35;
  right.damage.subsystems["right-wing"] = .35;
  for (const jet of [left,right,clean]) stepAircraft(jet,dt);
  expect(left.angularVelocity.x).toBeLessThan(0);
  expect(right.angularVelocity.x).toBeGreaterThan(0);
  expect(left.angularVelocity.x).toBeCloseTo(-right.angularVelocity.x,12);
  expect(left.angularVelocity.z).toBeCloseTo(-right.angularVelocity.z,12);
  expect(left.loadFactor).toBeLessThan(clean.loadFactor);
  expect(left.velocity.length()).toBeLessThan(clean.velocity.length());
  expect(left.loadFactor).toBeCloseTo(right.loadFactor,12);
});

it("only weakened structure can fail under sustained load", () => {
  const damaged = createNeutralMerge().aircraft[0]!;
  damaged.damage.subsystems["left-wing"] = .44;
  damaged.damage.hitsTaken++;
  const low = cloneAircraft(damaged);
  const limit = airframe(damaged.airframe).flcs.maxLoadFactor;
  damaged.loadFactor = limit;
  for (let i=0; i<6/dt; i++) {
    progressDamage(damaged,dt,limit);
    progressDamage(low,dt,limit);
  }
  expect(damaged.damage.subsystems["left-wing"]).toBe(0);
  expect(damaged.damage.subsystems["right-wing"]).toBe(1);
  expect(low.damage.subsystems["left-wing"]).toBeCloseTo(.44);
  expect(damageMessage(damaged)).toContain("Left wing lost");
  expect(damageEffects(damaged.damage).roll).toBeLessThan(damageEffects(low.damage).roll);
});

it("engine heat builds over time and cools after fuel exhaustion without repairing damage", () => {
  const jet = createNeutralMerge().aircraft[0]!;
  Object.assign(jet.damage,{fuelLeakKgS:.6, hitsTaken:1});
  jet.damage.subsystems.engine = .2;
  jet.controls.throttle = 1;
  const initial = jet.damage.integrity;
  for (let i=0; i<8/dt; i++) progressDamage(jet,dt,9);
  expect(jet.damage.fire).toBeGreaterThan(.9);
  expect(damageMessage(jet)).toContain("Engine fire");
  expect(jet.damage.integrity).toBeLessThan(initial);
  const after = jet.damage.subsystems.engine;
  jet.engine.fuelKg = 0;
  for (let i=0; i<18/dt; i++) progressDamage(jet,dt,9);
  expect(jet.damage.fire).toBeLessThan(.01);
  expect(jet.damage.subsystems.engine).toBeLessThanOrEqual(after);
});

it("persists local damage across network restoration and replay, including the final frame", () => {
  const sim = new DogfightSimulation(neutralMerge);
  const jet = sim.state.aircraft[0]!;
  const recorder = new ReplayRecorder(neutralMerge,{});
  recorder.captureNow(sim.state);
  jet.damage.subsystems["left-wing"] = .44;
  jet.damage.hitsTaken++;
  sim.step();
  recorder.captureNow(sim.state);
  const view = snapshotFromMatch(sim.state);
  const expected = condition(jet.damage);
  const other = new DogfightSimulation(neutralMerge);
  other.restore(JSON.parse(JSON.stringify(sim.snapshot())),sim.state.events);
  const received = condition(other.state.aircraft[0]!.damage)!;
  expected!.forEach((value,i) => expect(received[i]).toBeCloseTo(value,8));
  const replay = JSON.parse(JSON.stringify(recorder.replay));
  expect(sampleAt(replay,0)?.aircraft[0]?.condition).toBeUndefined();
  expect(sampleAt(replay,replay.frames.at(-1).t)?.aircraft[0]?.condition).toEqual(expected);
  expect(readCondition(expected,jet.damage.integrity).subsystems).toEqual(jet.damage.subsystems);
  jet.damage.subsystems["left-wing"] = 0;
  expect(view.aircraft[0]!.condition).toEqual(expected);
});

it("a local physical loss never shows results without an explicit reveal", () => {
  for (const id of ["blue-1","red-1"]) for (const confirmed of [false,true]) {
    for (const reason of ["terrain impact","airframe destroyed","pilot incapacitated","left the arena","hard deck violation"]) {
      const state = createNeutralMerge();
      const own = state.aircraft.find(j => j.id === id)!;
      own.alive = false;
      own.destroyedReason = reason;
      state.finished = confirmed;
      const physical = !["left the arena","hard deck violation"].includes(reason);
      expect(endView(state,id,false)).toBe(!confirmed ? "flying" : physical ? "aftermath" : "results");
      expect(endView(state,id,true)).toBe(confirmed ? "results" : "flying");
      const other = state.aircraft.find(j => j.id !== id)!;
      expect(endView(state,other.id,false)).toBe(confirmed ? "results" : "flying");
    }
  }
});

function wreck(loss: ViewerAircraft["loss"], height: number, speed: number) {
  const mesh = new Group(), world = new Group();
  const frame = airframe("f16c");
  const pristine = aboutCentreOfGravity(frame,buildPlaceholder(frame));
  mesh.add(pristine);
  mesh.position.set(0,height,0);
  const aircraft: ViewerAircraft = {
    id:"blue-1", team:"blue", airframe:"f16c", alive:false, loss, integrity:0,
    position:[0,height,0], velocity:[0,-1,speed], orientation:[0,0,0,1],
  };
  const renderer = new AirframeDamage(mesh,world,aircraft,0,() => 0);
  const update = (t: number) => renderer.update(aircraft,t,true);
  update(0);
  return {mesh,world,pristine,aircraft,renderer,update};
}

it("a disabled aircraft carries momentum intact to impact, then sheds parts and settles", () => {
  const {renderer,world,pristine,mesh,aircraft,update} = wreck("disabled",60,130);
  const scored = structuredClone(aircraft);
  expect(renderer.separated.size).toBe(0);
  update(.2);
  expect(mesh.position.z).toBeGreaterThan(20);
  expect(mesh.position.y).toBeLessThan(60);
  for (let frame=13; frame<=60*35; frame++) update(frame/60);
  expect(renderer.impactTime).toBeDefined();
  expect(renderer.separated.size).toBeGreaterThan(1);
  expect(renderer.wreck!.velocity.length()).toBeLessThan(.2);
  expect(aircraft).toEqual(scored);
  expect(renderer.stale(aircraft,mesh,1,true)).toBe(true);
  renderer.dispose();
  expect(world.children.length).toBe(0);
  expect(pristine.visible).toBe(true);
  expect(mesh.children).toEqual([pristine]);
});

it("damage shown in flight can be reversed by a corrected network snapshot", () => {
  const {renderer,mesh,pristine} = wreck(undefined,300,100);
  const view = snapshotFromMatch(createNeutralMerge()).aircraft[0]!;
  view.condition = [0,1,1,1,1,1,.6,0];
  renderer.update(view,.1,false);
  expect(renderer.separated.has("left")).toBe(true);
  view.condition[0] = .9;
  expect(renderer.stale(view,mesh,.12,false)).toBe(true);
  renderer.dispose();
  expect(pristine.visible).toBe(true);
});

it("slow gear collapses leave a hull, and a fast breakup is independent of frame rate", () => {
  const slow = wreck("impact",2,4);
  expect(slow.renderer.separated.size).toBe(0);
  expect(slow.renderer.impactSeverity).toBeLessThan(.01);
  const runs = [30,60,144].map(fps => {
    const shot = wreck("breakup",1000,190);
    for (let i=1; i<=fps*2; ++i) shot.update(i/fps);
    const wing = shot.renderer.separated.get("right")!;
    expect(wing.position.distanceTo(shot.mesh.position)).toBeGreaterThan(5);
    const poses = [wing.position.clone(), shot.mesh.position.clone()];
    shot.renderer.dispose();
    return poses;
  });
  for (const poses of runs) {
    poses.forEach((p,i) => expect(p.distanceTo(runs[0]![i] as Vector3)).toBeLessThan(1e-8));
  }
  slow.renderer.dispose();
});

it("attributes a delayed structural loss once and freezes both score and replay", () => {
  const sim = new DogfightSimulation(neutralMerge);
  const jet = sim.state.aircraft[0]!;
  const enemy = sim.state.aircraft[1]!;
  const tape = new ReplayRecorder(neutralMerge,{});
  jet.lastHit = {kind:"gun", by:enemy.id, time:0, name:"test"};
  Object.assign(jet.damage,{integrity:.005, fire:1, hitsTaken:1, fuelLeakKgS:.35});
  jet.damage.subsystems.engine = 0;
  tape.captureNow(sim.state);
  for (let i=0; i<120 && !sim.state.finished; i++) tape.capture(sim.step());
  expect(sim.state.finished).toBe(true);
  expect(sim.state.tick).toBeGreaterThan(1);
  expect(sim.state.winnerId).toBe(enemy.id);
  expect(jet.destroyedBy).toBe(enemy.id);
  expect(endView(sim.state,jet.id,false)).toBe("aftermath");
  const final = sim.snapshot();
  const length = tape.replay.frames.length;
  for (let i=0; i<100; i++) tape.capture(sim.step());
  expect(sim.snapshot()).toEqual(final);
  expect(tape.replay.frames).toHaveLength(length);
  expect(tape.replay.events.filter(event => event.type === "kill")).toEqual([
    expect.objectContaining({actorId:enemy.id, targetId:jet.id}),
  ]);
  const end = tape.replay.frames.at(-1)!.t;
  expect(sampleAt(tape.replay,end)?.aircraft[0]?.loss).toBe("breakup");
  expect(sampleAt(tape.replay,end+1)?.aircraft[0]?.alive).toBe(false);
  expect(sampleAt(tape.replay,0)?.aircraft[0]?.alive).toBe(true);
});

it.each(AIRFRAME_IDS)("%s continues an intact disabled aircraft under the same flight dynamics", id => {
  const sim = new DogfightSimulation({...neutralMerge,airframes:{"blue-1":id}});
  const jet = sim.state.aircraft[0]!;
  Object.assign(jet.damage,{hitsTaken:1,pilotIncapacitated:true,integrity:.8});
  jet.damage.subsystems.cockpit = .5;
  jet.controls.roll = .45;
  sim.step();
  expect(sim.state.finished).toBe(true);
  const scored = sim.snapshot();
  const view = snapshotFromMatch(sim.state).aircraft[0]!;
  expect(view.loss).toBe("disabled");
  const frame = airframe(id);
  const mesh = new Group();
  mesh.add(aboutCentreOfGravity(frame,buildPlaceholder(frame)));
  mesh.position.copy(jet.position);
  mesh.quaternion.copy(jet.orientation);
  const renderer = new AirframeDamage(mesh,new Group(),view,0,()=>0);
  const reference = cloneAircraft(jet);
  reference.alive = true;
  reference.commandedControls = {pitch:0,roll:0,yaw:0,fire:false,throttle:jet.controls.throttle};
  renderer.update(view,0,true);
  expect(renderer.disabled?.damage.subsystems).not.toBe(jet.damage.subsystems);
  for (let tick=1; tick<=240; tick++) {
    stepAircraft(reference,dt,{groundHeightM:0,weightOnWheels:false,dragAreaM2:0});
    renderer.update(view,tick*dt,true);
  }
  expect(mesh.position.toArray()).toEqual(reference.position.toArray());
  expect(mesh.quaternion.toArray()).toEqual(reference.orientation.toArray());
  expect(renderer.disabled?.engine).toEqual(reference.engine);
  expect(sim.snapshot()).toEqual(scored);
  expect(renderer.stale(view,mesh,3,false)).toBe(true);
  renderer.dispose();
});

it("keeps the Gripen fin's forward projection on its fragment and the aerials on the spine", () => {
  const frame = airframe("jas39c");
  for (const x of [-.01, 0, .01]) {
    expect(sectionAt(frame, {x, y:1.87, z:-1.072})).toBe("fin");
    expect(sectionAt(frame, {x, y:1.225, z:-.411})).toBe("body");
  }
});

it.each(AIRFRAME_IDS)("%s detached surfaces cannot make phantom runway contact", id => {
  const state = createNeutralMerge({...neutralMerge,airframes:{"blue-1":id}});
  const frame = airframe(id);
  const floor = () => 0;
  for (const side of ["left-wing","right-wing","tail"] as const) {
    const jet = cloneAircraft(state.aircraft[0]!);
    const angle = side === "tail" ? Math.PI : (side === "left-wing" ? -1 : 1)*Math.PI/2;
    jet.orientation.setFromEuler(new Euler(0,0,angle));
    jet.position.y = side === "tail" ? frame.geometry.lengthM*.125 : frame.geometry.wingSpanM*.45;
    const axes = bodyAxes(jet.orientation);
    expect(hullContact(jet,axes,floor),side).toBeDefined();
    jet.damage.hitsTaken = 1;
    jet.damage.subsystems[side] = 0;
    expect(hullContact(jet,axes,floor),side).toBeUndefined();
    jet.position.y = 0;
    expect(hullContact(jet,axes,floor),side).toBeDefined();
  }
});

it("a break preserves the position and linear momentum of the combined mass", () => {
  const {renderer,aircraft} = wreck("breakup",900,231);
  const pieces = [...renderer.separated.values(),renderer.wreck!];
  const total = pieces.reduce((sum,piece) => sum+piece.mass,0);
  const average = (key: "position" | "velocity") =>
    pieces.reduce((sum,piece) => sum.addScaledVector(piece[key],piece.mass/total),new Vector3());
  expect(total).toBeCloseTo(airframe(aircraft.airframe).mass.emptyKg,9);
  expect(average("position").distanceTo(new Vector3(...aircraft.position))).toBeLessThan(1e-9);
  expect(average("velocity").distanceTo(new Vector3(...aircraft.velocity!))).toBeLessThan(1e-9);
  renderer.dispose();
});

it("winds a failed engine down and charges the leak only", () => {
  const jet = createNeutralMerge().aircraft[0]!;
  const initial = jet.engine.fuelKg;
  jet.controls.throttle = jet.commandedControls.throttle = 1;
  jet.engine.afterburner = true;
  jet.engine.power = 2;
  jet.damage.subsystems.engine = 0;
  jet.damage.fuelLeakKgS = .7;
  jet.damage.hitsTaken++;
  for (let i=0; i<120; i++) stepAircraft(jet,dt);
  expect(jet.engine.thrustN).toBe(0);
  expect(jet.engine.fuelFlowKgS).toBe(0);
  expect(jet.engine.power).toBeLessThan(2);
  expect(jet.engine.afterburner).toBe(false);
  expect(jet.engine.fuelKg).toBeCloseTo(initial-.7,8);
  expect(jet.alive).toBe(true);
});

it("positions a leak at the affected section and moves it to the exposed edge on separation", () => {
  const {renderer,mesh,aircraft} = wreck(undefined,300,100);
  expect(leakSource([1,1,1,.68,1,1,.4,0])).toBe("aft");
  expect(leakSource([.52,1,1,1,1,1,.6,0])).toBe("left");
  expect(leakSource([1,.1,1,1,1,1,.6,0])).toBe("right");
  expect(leakSource([1,1,1,1,.5,1,.8,0])).toBe("body");
  const part = renderer.sections.parts.get("left")!;
  const outboard = renderer.sections.emitter("left");
  renderer.update({...aircraft,alive:true,condition:[0,1,1,1,1,1,.6,0]},.1,false);
  part.position.x += 500;
  mesh.position.z += 160;
  const root = renderer.sections.emitter("left");
  expect(root.x).toBeGreaterThan(mesh.position.x);
  expect(root.x).toBeLessThan(outboard.x);
  expect(root.z).toBeCloseTo(mesh.position.z, -1);
  renderer.dispose();
});

it("batches a continuous trail, skips paused ticks and breaks it across teleports", () => {
  const trail = new DamageTrail(new Data3DTexture());
  const point = new Vector3(0,2,0);
  const geometry = trail.geometry;
  const origins = geometry.getAttribute("originTime");
  const emit = (t: number) => {
    trail.update(t);
    trail.emit("blue-1",point,t,0,.2,false);
  };
  emit(0);
  for (let i=0; i<60; i++) emit(0);
  expect(geometry.instanceCount).toBe(1);
  for (let i=1; i<=20; i++) {
    point.z += 12;
    emit(i/30);
  }
  for (let i=1; i<geometry.instanceCount; i++) {
    expect(origins.getZ(i)-origins.getZ(i-1)).toBeLessThan(.72);
    expect(origins.getW(i)).toBeGreaterThan(origins.getW(i-1));
  }
  const count = geometry.instanceCount;
  point.z += 1500;
  emit(.7);
  expect(geometry.instanceCount).toBe(count+1);
  for (let i=22; i<=320; i++) {
    point.z += 12;
    emit(i/30);
  }
  expect(geometry.instanceCount).toBe(origins.count);
  trail.update(20);
  expect(trail.visible).toBe(false);
  expect(geometry.instanceCount).toBe(0);
  emit(0);
  expect(geometry.instanceCount).toBe(1);
  trail.reset();
  expect(trail.visible).toBe(false);
  trail.dispose();
});

it("keeps the front face and shading normal in agreement after cutting a mirrored mesh", () => {
  const box = new Mesh(new BoxGeometry(10,1,1));
  box.scale.x = -1;
  const sections = new AirframeSections(box,airframe("f16c"));
  expect(sections.parts.size).toBeGreaterThan(1);
  for (const part of sections.parts.values()) for (const child of part.children) {
    if (!(child instanceof Mesh) || !child.visible) continue;
    const pos = child.geometry.getAttribute("position"), n = child.geometry.getAttribute("normal");
    for (let i=0; i<pos.count; i+=3) {
      const a = new Vector3().fromBufferAttribute(pos,i);
      const ab = new Vector3().fromBufferAttribute(pos,i+1).sub(a);
      const ac = new Vector3().fromBufferAttribute(pos,i+2).sub(a);
      expect(ab.cross(ac).dot(new Vector3().fromBufferAttribute(n,i))).toBeGreaterThan(0);
    }
  }
  sections.dispose();
});

it("leaves runway impact effects to the impact energy calculation", () => {
  const state = createSortie("f16c");
  const jet = state.aircraft[0]!;
  jet.alive = false;
  jet.destroyedReason = "terrain impact";
  state.events.push({type:"ground-impact",time:0,actorId:jet.id});
  const snapshot = snapshotFromMatch(state,0);
  expect(snapshot.impacts).toEqual([]);
  expect(snapshot.aircraft[0]!.loss).toBe("impact");
});

// Run the camera mathematics with no DOM element or renderer.
it.each(AIRFRAME_IDS)("%s keeps a tumbling airframe framed in portrait and landscape", id => {
  const frame = airframe(id);
  for (const aspect of [9/19,1,16/9]) {
    const camera = new PerspectiveCamera(55,aspect,.3,400000);
    const controls = new OrbitControls(camera);
    controls.minDistance = 12;
    controls.maxDistance = 240;
    controls.enableZoom = false;
    const director = new CameraDirector(camera,controls);
    director.setView("cockpit");
    director.setMouseSteering(true);
    director.zoomBy(.5);
    const subject: ViewerAircraft = {
      id:"blue-1",team:"blue",airframe:id,alive:false,loss:"breakup",
      position:[0,900,0],velocity:[0,-11,152],orientation:[0,0,0,1],
    };
    const anchor = new Vector3(...subject.position);
    const ground = () => 120;
    director.inspectWreck(subject,anchor,ground);
    expect(controls.enabled && controls.enableZoom).toBe(true);
    expect(camera.fov).toBe(55);
    const offset = camera.position.clone().sub(anchor);
    // Even a sphere enclosing the complete jet fits the narrow axis.
    const halfAngle = Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(aspect,1));
    expect(offset.length()*Math.sin(halfAngle)).toBeGreaterThan(.7*frame.geometry.lengthM);
    anchor.set(12,660,389);
    subject.orientation = [0,0,1,0];
    director.inspectWreck(subject,anchor,ground);
    expect(camera.position.clone().sub(anchor).distanceTo(offset)).toBeLessThan(1e-9);
    director.orbitBy(145,-24);
    director.zoomBy(.88);
    director.inspectWreck(subject,anchor,ground);
    expect(camera.position.distanceTo(anchor)).toBeCloseTo(.88*offset.length(),9);
    expect(camera.position.clone().sub(anchor).angleTo(offset)).toBeGreaterThan(.2);
    expect(camera.fov).toBe(55);
    director.orbitBy(0,-900);
    anchor.y = 121;
    director.inspectWreck(subject,anchor,ground);
    expect(camera.position.y).toBeGreaterThanOrEqual(121.5);
    expect(camera.getWorldDirection(new Vector3()).dot(anchor.clone().sub(camera.position).normalize())).toBeCloseTo(1,10);
    director.stopInspecting();
    expect(controls.enabled || controls.enableZoom).toBe(false);
    director.zoomBy(.5);
    expect(camera.fov).toBe(27.5);
  }
});

it("inspection keys do not change aircraft input or leak into the next flight", () => {
  const pilot = new PilotInput(DEFAULT_SETTINGS);
  pilot.setFlightActive(false);
  const before = pilot.sample(0);
  for (const key of ["ArrowRight","ArrowUp","Equal"]) pilot.setKey(key,true);
  expect(pilot.inspectionControls()).toEqual({horizontal:1,vertical:-1,zoom:-1,start:false});
  expect(pilot.sample(0)).toEqual(before);
  pilot.reset();
  expect(pilot.inspectionControls()).toEqual({horizontal:0,vertical:0,zoom:0,start:false});
});

it("distinguishes an idling engine from failure or fuel exhaustion in the audio graph", () => {
  const jet = createSortie("f16c").aircraft[0]!;
  expect(audiblePower(jet)).toBe(0);
  jet.engine.power = 2;
  jet.damage.subsystems.engine = .36;
  expect(audiblePower(jet)).toBe(.36);
  jet.damage.subsystems.engine = 0;
  expect(audiblePower(jet)).toBeUndefined();
  jet.damage.subsystems.engine = 1;
  jet.engine.fuelKg = 0;
  expect(audiblePower(jet)).toBeUndefined();
});
