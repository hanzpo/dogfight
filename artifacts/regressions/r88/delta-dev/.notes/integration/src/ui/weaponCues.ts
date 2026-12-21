import { Vector3 } from "three";
import { bodyAxes } from "../sim/rigid-body";
import { currentStore } from "../sim/loadout";
import { ROCKET_EXIT_MPS } from "../sim/flight-items";
import { STORES } from "../sim/weapons/catalog";
import { predictImpact, solveRelease, type Falling } from "../sim/weapons/ballistics";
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
}

const HORIZON_M = 5_000;
const RELEASE_CUE_PX_PER_S = 9;
const RELEASE_CUE_MAX_S = 20;

const fixed = (value: number) => value.toFixed(1);

function px(point: Screen, width: number, height: number) {
  return { x: point.x * width, y: point.y * height };
}

function pipper(x: number, y: number, radius: number) {
  return `<circle class="ccip-pipper" cx="${fixed(x)}" cy="${fixed(y)}" r="${radius}"/>` +
    `<circle class="ccip-dot" cx="${fixed(x)}" cy="${fixed(y)}" r="1.2"/>`;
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

/** CCIP and CCRP for ground attack, and the target box for a radar lock, as SVG markup in screen pixels. */
export function weaponCueMarkup({ state, own, project, width, height }: WeaponCueInput): { markup: string; readout: string } {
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
      const range = radarTarget.position.distanceTo(own.position) / 1_000;
      parts.push(`<text class="lock-range" x="${fixed(p.x + 13)}" y="${fixed(p.y + 4)}">${range.toFixed(1)}</text>`);
    }
  }

  const stores = state.sortie?.stores;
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
  const p = px(at, width, height);
  if (fall.kind === "bomb" && !fpmScreen.behind) {
    parts.push(`<line class="fall-line" x1="${fixed(fpm.x)}" y1="${fixed(fpm.y)}" x2="${fixed(p.x)}" y2="${fixed(p.y)}"/>`);
  }
  parts.push(pipper(p.x, p.y, fall.kind === "bomb" ? 9 : 6));
  readout = `CCIP ${(impact.point.distanceTo(own.position) / 1_000).toFixed(1)}`;
  return { markup: parts.join(""), readout };
}
