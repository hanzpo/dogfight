import { Vector3 } from "three";
import { bodyAxes } from "../sim/rigid-body";
import { currentStore } from "../sim/loadout";
import { ROCKET_EXIT_MPS } from "../sim/flight-items";
import { STORES, type GuidedStore } from "../sim/weapons/catalog";
import { predictImpact, solveRelease, surfaceHeight, type Falling } from "../sim/weapons/ballistics";
import { projectileDeceleration } from "../sim/ballistics";
import { atmosphere, GRAVITY_MPS2 } from "../sim/atmosphere";
import { airframe } from "../sim/airframes";
import type { AirframeId } from "../sim/airframes";
import type { AircraftState, MatchState } from "../sim/types";

export interface Screen {
  x: number;
  y: number;
  behind: boolean;
}

export type Project = (point: Vector3) => Screen;

export interface WeaponCueInput {
  state: MatchState;
  own: AircraftState;
  project: Project;
  width: number;
  height: number;
  /** Half-axes of the HUD glass in pixels, centred on the screen. */
  field?: { rx: number; ry: number };
}

const HORIZON_M = 5_000;
const RELEASE_CUE_PX_PER_S = 9;
const RELEASE_CUE_MAX_S = 20;

const fixed = (value: number) => value.toFixed(1);

function px(point: Screen, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

type Sight = "ring" | "cross" | "winged" | "reticle";
/**
 * Impact symbol for free-fall bombs and whether a fall line joins it to the velocity vector.
 * F-16: pipper circle with a centre dot on the bomb fall line. F/A-18: impact cross on the
 * displayed impact line. The others are estimates: the Soviet sights and the F-5E's
 * depressible reticle show a ring and dot with no fall line.
 */
const BOMB_SIGHT: Record<AirframeId, { sight: Sight; line: boolean }> = {
  f16c: { sight: "ring", line: true },
  fa18c: { sight: "cross", line: true },
  f15c: { sight: "ring", line: true },
  jas39c: { sight: "ring", line: true },
  j10a: { sight: "ring", line: true },
  m2000c: { sight: "winged", line: true },
  mig29a: { sight: "reticle", line: false },
  su27s: { sight: "reticle", line: false },
  f5e: { sight: "reticle", line: false },
};

function pipper(x: number, y: number, sight: Sight = "ring") {
  const dot = `<circle class="ccip-dot" cx="${fixed(x)}" cy="${fixed(y)}" r="1.2"/>`;
  if (sight === "cross") {
    return `<path class="ccip-pipper" d="M${fixed(x - 8)} ${fixed(y)}h16M${fixed(x)} ${fixed(y - 8)}v16"/>`;
  }
  if (sight === "winged") {
    return `<path class="ccip-pipper" d="M${fixed(x - 5)} ${fixed(y)}h10M${fixed(x)} ${fixed(y - 5)}v10` +
      `M${fixed(x - 20)} ${fixed(y)}h9M${fixed(x + 11)} ${fixed(y)}h9"/>`;
  }
  if (sight === "reticle") {
    return `<circle class="ccip-pipper" cx="${fixed(x)}" cy="${fixed(y)}" r="12"/>` +
      `<path d="M${fixed(x - 17)} ${fixed(y)}h5M${fixed(x + 12)} ${fixed(y)}h5M${fixed(x)} ${fixed(y - 17)}v5M${fixed(x)} ${fixed(y + 12)}v5"/>` + dot;
  }
  return `<circle class="ccip-pipper" cx="${fixed(x)}" cy="${fixed(y)}" r="5.5"/>` + dot;
}

/** Where the flight path marker sits on screen, a long way down the velocity. */
export function flightPathPoint(own: AircraftState) {
  const direction = own.velocity.lengthSq() > 1 ? own.velocity.clone().normalize() : bodyAxes(own.orientation).nose;
  return own.position.clone().addScaledVector(direction, 1_000);
}

function launchVelocity(own: AircraftState, falling: Falling) {
  const velocity = own.velocity.clone();
  if (falling.kind === "rocket") velocity.addScaledVector(bodyAxes(own.orientation).nose, ROCKET_EXIT_MPS);
  return velocity;
}

/** Screen direction of "up" off the horizon: the azimuth steering line runs along it. */
function screenUp(own: AircraftState, project: Project, width: number, height: number) {
  const nose = bodyAxes(own.orientation).nose;
  const level = new Vector3(nose.x, 0, nose.z);
  if (level.lengthSq() < 1e-6) return { x: 0, y: -1 };
  level.normalize();
  const side = new Vector3(-level.z, 0, level.x).multiplyScalar(1_000);
  const ahead = own.position.clone().addScaledVector(level, HORIZON_M);
  const a = px(project(ahead.clone().add(side)), width, height);
  const b = px(project(ahead.clone().sub(side)), width, height);
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const across = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
  const up = { x: across.y, y: -across.x };
  return up.y > 0 ? { x: -up.x, y: -up.y } : up;
}

function falling(id: ReturnType<typeof currentStore>): Falling | undefined {
  if (id === "gun") return undefined;
  const entry = STORES[id];
  if (entry.kind === "bomb") return { kind: "bomb", store: entry };
  if (entry.kind === "rockets") return { kind: "rocket", rocket: entry.rocket };
  return undefined;
}

const GUN_STEP_S = 0.02;
const GUN_MIN_HEIGHT_M = 15;
export const GUN_STRAFE_RANGE_M = 1_800;

/** Where a round fired now meets the ground, when it gets there while it can still do damage. */
export function gunImpact(own: AircraftState): Vector3 | undefined {
  if (own.heightAboveGroundM < GUN_MIN_HEIGHT_M) return undefined;
  const gun = airframe(own.airframe).gun;
  const position = own.position.clone();
  const velocity = own.velocity.clone().addScaledVector(bodyAxes(own.orientation).nose, gun.muzzleVelocityMps);
  const previous = new Vector3();
  for (let age = 0; age < gun.maxLifeSeconds; age += GUN_STEP_S) {
    previous.copy(position);
    const speed = velocity.length();
    const air = atmosphere(position.y);
    velocity.multiplyScalar(1 - projectileDeceleration(speed, air.densityKgM3, air.speedOfSoundMps, gun) * GUN_STEP_S / speed);
    velocity.y -= GRAVITY_MPS2 * GUN_STEP_S;
    position.addScaledVector(velocity, GUN_STEP_S);
    const ground = surfaceHeight(position.x, position.z);
    if (position.y > ground) continue;
    const above = previous.y - surfaceHeight(previous.x, previous.z);
    const below = ground - position.y;
    return previous.lerp(position, above / Math.max(above + below, 1e-6));
  }
  return undefined;
}

/** CCIP and CCRP for ground attack, and the target box for a radar lock, as SVG markup in screen pixels. */
export function weaponCueMarkup({ state, own, project, width, height, field }: WeaponCueInput): { markup: string; readout: string } {
  const parts: string[] = [];
  let readout = "";
  const fpmScreen = project(flightPathPoint(own));
  const fpm = px(fpmScreen, width, height);

  const radarTarget = own.radar?.targetId && state.aircraft.find((jet) => jet.id === own.radar!.targetId);
  if (radarTarget && radarTarget.alive) {
    const at = project(radarTarget.position);
    if (!at.behind) {
      const p = px(at, width, height);
      parts.push(`<rect class="lock-box" x="${fixed(p.x - 9)}" y="${fixed(p.y - 9)}" width="18" height="18"/>`);
    }
  }

  const stores = state.sortie?.stores;
  if (stores?.safe) return { markup: parts.join(""), readout: "" };
  if (stores && currentStore(stores) === "gun") {
    const impact = gunImpact(own);
    const at = impact && project(impact);
    if (impact && at && !at.behind) {
      const p = px(at, width, height);
      const range = impact.distanceTo(own.position);
      parts.push(pipper(p.x, p.y));
      if (range <= GUN_STRAFE_RANGE_M) {
        parts.push(`<line class="release-cue" x1="${fixed(p.x - 9)}" y1="${fixed(p.y - 9)}" x2="${fixed(p.x + 9)}" y2="${fixed(p.y - 9)}"/>`);
      }
      readout = `GUN ${(range / 1_000).toFixed(1)}`;
    }
    return { markup: parts.join(""), readout };
  }
  const selected = stores && currentStore(stores);
  const selectedEntry = selected && selected !== "gun" ? STORES[selected] : undefined;
  if (stores && selectedEntry?.kind === "guided") {
    const guided = selectedEntry as GuidedStore;
    const mode = guided.guidance === "laser" ? "LASE" : guided.guidance.toUpperCase();
    if (!stores.designation) return { markup:parts.join(""), readout:`${mode} DESIG` };
    const target = new Vector3(...stores.designation);
    const marked = project(target);
    if (!marked.behind) {
      const p = px(marked,width,height);
      parts.push(`<path class="target-diamond" d="M${fixed(p.x)} ${fixed(p.y - 7)}l7 7-7 7-7-7z"/>`);
      parts.push(`<text class="lock-range" x="${fixed(p.x + 11)}" y="${fixed(p.y + 4)}">${mode}</text>`);
    }
    const range = (target.distanceTo(own.position) / 1000).toFixed(1);
    const lock = stores.designationVehicle !== undefined ? " LOCK" : "";
    return { markup:parts.join(""), readout:`${mode} ${range}${lock}` };
  }
  const fall = stores && falling(currentStore(stores));
  if (!stores || !fall) return { markup: parts.join(""), readout };

  if (fall.kind === "bomb" && stores.mode === "ccrp") {
    if (!stores.designation) {
      readout = "CCRP DESIG";
      return { markup: parts.join(""), readout };
    }
    const target = new Vector3(...stores.designation);
    const solution = solveRelease(own.position, own.velocity, fall, target);
    const marked = project(target);
    const up = screenUp(own, project, width, height);
    if (!marked.behind) {
      const t = px(marked, width, height);
      parts.push(`<path class="target-diamond" d="M${fixed(t.x)} ${fixed(t.y - 7)}l7 7-7 7-7-7z"/>`);
      const reach = Math.max(width, height);
      parts.push(`<line class="steering-line" x1="${fixed(t.x - up.x * reach)}" y1="${fixed(t.y - up.y * reach)}" x2="${fixed(t.x + up.x * reach)}" y2="${fixed(t.y + up.y * reach)}"/>`);
    }
    if (solution) {
      const seconds = Math.max(0, solution.timeToReleaseS);
      if (!fpmScreen.behind && seconds < RELEASE_CUE_MAX_S) {
        const lift = seconds * RELEASE_CUE_PX_PER_S;
        const cx = fpm.x + up.x * lift;
        const cy = fpm.y + up.y * lift;
        parts.push(`<line class="release-cue" x1="${fixed(cx - up.y * 14)}" y1="${fixed(cy + up.x * 14)}" x2="${fixed(cx + up.y * 14)}" y2="${fixed(cy - up.x * 14)}"/>`);
      }
      readout = solution.timeToReleaseS > 0 ? `REL ${Math.ceil(solution.timeToReleaseS)}` : "REL";
    }
    return { markup: parts.join(""), readout };
  }

  const impact = predictImpact(own.position, launchVelocity(own, fall), fall, { dt: fall.kind === "rocket" ? 0.02 : 0.05 });
  if (!impact) return { markup: parts.join(""), readout };
  const at = project(impact.point);
  if (at.behind) return { markup: parts.join(""), readout };
  let p = px(at, width, height);
  const bombSight = BOMB_SIGHT[own.airframe];
  // An impact point below the glass is held at its edge. The bar on the fall line sits
  // halfway to it, so the true point is as far below the symbol as the bar is above.
  const inside = (q: { x: number; y: number }, margin: number) =>
    !field || Math.hypot((q.x - width / 2) / (field.rx - margin), (q.y - height / 2) / (field.ry - margin)) <= 1;
  const from = !fpmScreen.behind && inside(fpm, 14) ? fpm : { x: width / 2, y: height / 2 };
  const delayed = fall.kind === "bomb" && field !== undefined && !inside(p, 14);
  if (delayed) {
    let low = 0, high = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      if (inside({ x: from.x + (p.x - from.x) * mid, y: from.y + (p.y - from.y) * mid }, 14)) low = mid;
      else high = mid;
    }
    const held = { x: from.x + (p.x - from.x) * low, y: from.y + (p.y - from.y) * low };
    const length = Math.hypot(held.x - from.x, held.y - from.y) || 1;
    const nx = (held.y - from.y) / length, ny = -(held.x - from.x) / length;
    const fraction = Math.max(0, 1 - Math.hypot(p.x - held.x, p.y - held.y) / length);
    const cue = { x: from.x + (held.x - from.x) * fraction, y: from.y + (held.y - from.y) * fraction };
    parts.push(`<line class="release-cue delay-cue" x1="${fixed(cue.x - nx * 10)}" y1="${fixed(cue.y - ny * 10)}" x2="${fixed(cue.x + nx * 10)}" y2="${fixed(cue.y + ny * 10)}"/>`);
    p = held;
  }
  if (fall.kind === "bomb" && bombSight.line && !fpmScreen.behind) {
    parts.push(`<line class="fall-line" x1="${fixed(fpm.x)}" y1="${fixed(fpm.y)}" x2="${fixed(p.x)}" y2="${fixed(p.y)}"/>`);
  }
  const symbol = pipper(p.x, p.y, fall.kind === "bomb" ? bombSight.sight : bombSight.sight === "reticle" ? "reticle" : "ring");
  parts.push(delayed ? `<g class="ccip-held">${symbol}</g>` : symbol);
  readout = `CCIP ${(impact.point.distanceTo(own.position) / 1_000).toFixed(1)}`;
  return { markup: parts.join(""), readout };
}
