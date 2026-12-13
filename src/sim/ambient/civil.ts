import { touchdownDistance } from "../airfield";
import { LANDMARKS, baseById, toWorld, type Airbase } from "../world";
import { Course, type Pose, type Track } from "./track";

export type CivilKind = "airliner" | "light" | "helicopter";

export interface Civil {
  name: string;
  kind: CivilKind;
  base: Airbase;
  track: Track;
  /** Seconds added to the schedule. */
  offset: number;
  /** Where it waits for a clear runway before lining up. */
  hold?: number;
  /** Points on final where it goes around if the runway is blocked, each with its own missed approach. */
  decide?: readonly number[];
  arounds?: readonly Track[];
  /** The schedule time a missed approach leads back to. */
  join?: number;
  /** A circuit flies a low pass over a blocked runway instead of touching down. */
  pass?: { from: number; to: number };
}

/** The part of the traffic that depends on the pilot: holds, missed approaches and low passes. */
export interface AmbientState {
  delay: number[];
  around: number[];
  branch: number[];
  low: number[];
  /** Seconds each apron vehicle has waited. */
  service: number[];
}

const AIRLINER = { rotate: 76, approach: 70, climb: 95, cruise: 130 } as const;
const LIGHT = { circuit: 42, approach: 34, touchdown: 29 } as const;

/** Local runway coordinates: `u` toward the apron side, `v` in the landing direction. */
function local(base: Airbase) {
  return (course: Course, u: number, v: number, height: number, speed: number, radius = 0, ground = false) => {
    const p = toWorld(base, u, v);
    return course.to(p.x, p.z, base.height + height, speed, radius, ground);
  };
}

function world(course: Course, x: number, z: number, y: number, speed: number, radius: number) {
  return course.to(x, z, y, speed, radius);
}

function start(base: Airbase, u: number, v: number, height: number, speed: number) {
  const p = toWorld(base, u, v);
  return new Course(p.x, p.z, base.height + height, speed);
}

const glide = Math.tan(3 * Math.PI / 180);
const AIR = { bank: true, incidence: [.07, AIRLINER.approach] as [number, number], smooth: 2.5 };

/** The approach from far out to touchdown, shared by every arrival and every missed approach that rejoins it. */
function final(at: ReturnType<typeof local>, course: Course, base: Airbase, from: number) {
  const touch = touchdownDistance(base) - base.halfLength;
  at(course, 0, -from, (from + touch) * glide, AIRLINER.approach + 8, 3000);
  return touch;
}

/** Gate, taxi, take-off, a long departure over the sea, the approach, landing and taxi back. */
function airliner(base: Airbase, gate: number, side: 1 | -1, dwell: number) {
  const at = local(base);
  const { halfLength: l } = base;
  const park = 359, lane = 300, taxi = base.taxiway, link = l - 45;
  const course = start(base, park, gate, 0, 0).wait(dwell).mark("push");
  const back = (u: number, v: number, speed: number, radius: number) => {
    const p = toWorld(base, u, v);
    course.back(p.x, p.z, base.height, speed, radius);
  };
  back(lane + 24, gate, 2.5, 22);
  back(lane, gate + 30 * side, 0, 22);
  course.mark("pushed").wait(25);
  const out = side > 0 ? 330 : -440;
  at(course, lane, out, 0, 7, 30, true);
  at(course, taxi, out, 0, 8, 40, true);
  at(course, taxi, -link, 0, 9, 45, true);
  at(course, 64, -link, 0, 0, 30, true).mark("hold").wait(4);
  at(course, 0, -link, 0, 4, 30, true);
  at(course, 0, -link + 60, 0, 6, 0, true);
  at(course, 0, -80, 0, AIRLINER.rotate, 0, true).mark("rotate");
  at(course, 0, 600, 35, 84);
  at(course, 0, 2500, 210, AIRLINER.climb);
  world(course, 21000, 12000, 800, 110, 2000);
  world(course, 29000, 14500, 1500, 125, 3000);
  world(course, 34500, 22000, 2100, AIRLINER.cruise, 4000);
  world(course, 39000, 9000, 2800, 140, 5000);
  world(course, 42000, -6000, 3200, 150, 6000);
  world(course, 85000, -14000, 3300, 150, 8000);
  world(course, 100000, 20000, 3300, 150, 8000);
  world(course, 70000, 52000, 3000, 150, 8000);
  world(course, 38000, 52000, 2200, 140, 6000);
  at(course, 0, -24000, 1300, 100, 4000);
  const touch = final(at, course, base, 15000);
  course.mark("join");
  at(course, 0, -5200, (5200 + touch) * glide, AIRLINER.approach).mark("decide-far");
  at(course, 0, -2600, (2600 + touch) * glide, AIRLINER.approach).mark("decide-near");
  at(course, 0, -l, 15, AIRLINER.approach - 2);
  at(course, 0, touch, 0, AIRLINER.approach - 4, 0, true).mark("touchdown");
  at(course, 0, -380, 0, 22, 0, true);
  at(course, 0, -70, 0, 11, 0, true);
  at(course, 0, 0, 0, 9, 50, true);
  at(course, taxi, 0, 0, 9, 50, true);
  at(course, taxi, gate, 0, 8, 45, true);
  at(course, lane, gate, 0, 5, 0, true);
  at(course, park, gate, 0, 0, 0, true).mark("parked");
  const track = course.build(.5, true, AIR);
  const decide = [track.mark("decide-far"), track.mark("decide-near")];
  const arounds = decide.map(t => missed(base, track, t));
  return { track, decide, arounds, join: track.mark("join"), hold: track.mark("hold") };
}

/** Climb out over the runway, fly a wide circuit to the right and rejoin the approach far out. */
function missed(base: Airbase, track: Track, at: number) {
  const p = track.at(at, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 });
  const course = new Course(p.x, p.z, p.y, p.speed);
  const go = local(base);
  go(course, 0, base.halfLength, Math.max(p.y - base.height, 80), 78);
  go(course, 0, 4500, 650, 95, 2200);
  go(course, -4500, 4500, 900, 105, 2600);
  go(course, -11000, -6000, 1000, 110, 3500);
  go(course, -5000, -20000, 1000, 105, 3500);
  go(course, 0, -22000, 900, 90, 3000);
  const join = track.at(track.mark("join"), { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0 });
  course.to(join.x, join.z, join.y, join.speed, 0);
  return course.build(.5, false, AIR);
}

/** Touch-and-go circuits flown to the right of the runway, out over the sea.
 * A lap starts on short final, where the pilot decides to land or pass low. */
function circuit(base: Airbase) {
  const at = local(base);
  const touch = touchdownDistance(base) - base.halfLength;
  const wide = -1250, top = 290, l = base.halfLength;
  const course = start(base, 0, touch - 900, 60, LIGHT.approach);
  at(course, 0, -l, 10, LIGHT.approach - 2);
  at(course, 0, touch, 0, LIGHT.touchdown, 0, true);
  at(course, 0, touch + 260, 0, 31, 0, true);
  at(course, 0, touch + 460, 12, 34);
  at(course, 0, touch + 1150, 70, 38).mark("clear");
  at(course, 0, l + 600, 150, LIGHT.circuit);
  at(course, 0, l + 1300, 230, LIGHT.circuit, 380);
  at(course, wide, l + 1300, top, LIGHT.circuit, 380);
  at(course, wide, -l - 1300, top, LIGHT.circuit, 380);
  at(course, 0, -l - 1300, 190, LIGHT.approach + 4, 380);
  at(course, 0, touch - 900, 60, LIGHT.approach);
  const track = course.build(.5, true, { bank: true, incidence: [.08, LIGHT.approach], smooth: 2 });
  return { track, pass: { from: 0, to: track.mark("clear") } };
}

/** Out to the platform helideck and back, with a crew change at each end. */
function helicopter(base: Airbase) {
  const platform = LANDMARKS.find(mark => mark.kind === "platform")!;
  const deck = { x: platform.x + 18, y: 43.5, z: platform.z - 18 };
  const pad = toWorld(base, 132, 150);
  const at = local(base);
  const cruise = 62, height = 150;
  const course = new Course(pad.x, pad.z, base.height, 0).wait(420).mark("lift");
  course.to(pad.x, pad.z, base.height + 25, 1.5);
  at(course, 170, 420, 70, 18);
  at(course, 170, 1700, height, cruise, 500);
  at(course, 170, 2900, height, cruise, 500);
  at(course, -900, 3500, height, cruise, 600);
  const out = { x: deck.x + 900, z: deck.z - 700 };
  course.to(out.x, out.z, height, cruise, 600);
  course.to(deck.x + 140, deck.z - 110, deck.y + 40, 14, 120);
  course.to(deck.x, deck.z, deck.y + 6, 1.2);
  course.to(deck.x, deck.z, deck.y, 0).mark("deck").wait(360);
  course.to(deck.x, deck.z, deck.y + 25, 1.5);
  course.to(deck.x + 160, deck.z - 120, deck.y + 70, 22);
  course.to(out.x, out.z, height, cruise, 600);
  at(course, -900, 3500, height, cruise, 600);
  at(course, 170, 2900, height, cruise, 500);
  at(course, 170, 1700, height, cruise, 500);
  at(course, 170, 420, 70, 16, 200);
  course.to(pad.x, pad.z, base.height + 25, 1.5);
  course.to(pad.x, pad.z, base.height, 0);
  return course.build(.5, true, { bank: true, hover: 62, smooth: 3 });
}

function traffic(): Civil[] {
  const ellis = baseById("ellis"), skerry = baseById("skerry");
  const a = airliner(ellis, -356, -1, 300);
  const first = airliner(ellis, 244, 1, 300);
  const b = airliner(ellis, 244, 1, 300 + a.track.duration - first.track.duration);
  const lap = circuit(skerry);
  return [
    { name: "airliner-1", kind: "airliner", base: ellis, offset: 40, ...a },
    { name: "airliner-2", kind: "airliner", base: ellis, offset: 40 + a.track.duration / 2, ...b },
    { name: "circuit", kind: "light", base: skerry, offset: 80, track: lap.track, pass: lap.pass },
    { name: "helicopter", kind: "helicopter", base: skerry, offset: 0, track: helicopter(skerry) },
  ];
}

let built: Civil[] | undefined;
export function civilTraffic() {
  return built ??= traffic();
}

/** Schedule time of one aircraft: sim time, less its holds, plus its offset. */
export function scheduled(civil: Civil, i: number, time: number, state: AmbientState) {
  return time - state.delay[i]! + civil.offset;
}

export function civilPose(civil: Civil, i: number, time: number, state: AmbientState, out: Pose) {
  const around = state.around[i]!;
  if (around >= 0 && civil.arounds) return civil.arounds[state.branch[i]!]!.at(time - around, out);
  const t = scheduled(civil, i, time, state);
  civil.track.at(t, out);
  const pass = civil.pass;
  if (pass && state.low[i] === Math.floor(t / civil.track.duration)) {
    const tau = t - Math.floor(t / civil.track.duration) * civil.track.duration;
    const floor = civil.base.height + 55;
    if (tau >= pass.from && tau <= pass.to && out.y < floor) {
      out.y = floor;
      out.pitch = .05;
      out.roll = 0;
    }
  }
  return out;
}
