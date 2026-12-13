import type { ViewMode } from "../viewer";
import { steeringToChoice, type Sortie } from "../sim/sortie";

export interface ScreenMark {
  x: number;
  y: number;
}

type Projection = ScreenMark & { behind: boolean };

export function visibleMark(p: Projection, width: number, height: number, margin: number): ScreenMark | undefined {
  const x = p.x * width, y = p.y * height;
  if (p.behind || !Number.isFinite(x) || !Number.isFinite(y) ||
      x < margin || x > width - margin || y < margin || y > height - margin) return;
  return { x, y };
}

export function markTransform(p: ScreenMark) {
  return "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ")";
}

// Trim both ends of the leader to the ink of the two symbols. Suppress
// subpixel stubs when they converge, including coincident projections.
export function leader(a: ScreenMark, b: ScreenMark, from: number, to: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length < from + to + 3) return "";
  const start = (v: number, d: number) => (v + d * from / length).toFixed(1);
  const end = (v: number, d: number) => (v - d * to / length).toFixed(1);
  return "M" + start(a.x,dx) + " " + start(a.y,dy) + "L" + end(b.x,dx) + " " + end(b.y,dy);
}

export function hudView(view: ViewMode) {
  return view === "cockpit";
}

export function leadLayout(target: ScreenMark, point: ScreenMark, half: number) {
  const dx = point.x - target.x, dy = point.y - target.y;
  const span = Math.max(Math.abs(dx),Math.abs(dy));
  const distance = Math.hypot(dx,dy);
  if (distance < 10) return;
  return {
    path: leader(target, point, half * distance / span + 3, 12),
    labelLeft: dx > 0 && Math.abs(dy - half) < 20,
    centre: markTransform(point),
  };
}

/** Navigation never predicts that an item will score a hit. */
export function missionCue(s: Sortie) {
  const cue = s.scenario?.cue;
  if (cue) return cue.runway ? "runway" : "waypoint";
  return s.focus < 0 || steeringToChoice(s) ? "runway" : "waypoint";
}

/** Whether the flight shows a steering cue at all: free flight roams without one
 * until there is a marker, a return, a scenario point or a chosen base. */
export function navigating(s: Sortie) {
  return s.phase === "flight" &&
    (!s.freeFlight || s.focus >= 0 || s.freeFlight.home || !!s.scenario?.cue || steeringToChoice(s));
}
