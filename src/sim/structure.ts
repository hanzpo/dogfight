import type { Airframe, AirframeId } from "./airframes";
import type { Condition } from "./damage";

export const SECTIONS = ["left", "right", "fin", "nose", "aft", "body"] as const;
export type Section = typeof SECTIONS[number] | "finRight";

export function sectionHealth(section: Section, values?: Condition) {
  if (!values) return 1;
  switch (section) {
    case "left": return values[0];
    case "right": return values[1];
    case "fin": case "finRight": return values[2];
    case "aft": return values[3];
    case "nose": return Math.min(values[4], values[5]);
    case "body": return values[4];
  }
}

export function detached(section: Section, values?: Condition) {
  return (section === "left" || section === "right" || section === "fin" || section === "finRight") && sectionHealth(section, values) === 0;
}

// CG-local model coordinates in metres (+X left, +Z forward).
// The wing cuts stop at the stabilizers, and the forward break runs
// behind each canopy. These dimensions are fitted to the game's GLBs.
interface Point { x: number; y: number; z: number }
export type Cut = (p: Point) => number;
const layout: Record<AirframeId, {
  root: number; wingRear: number; finBase: number; finSetback?: number; nose: number; aft: number;
}> = {
  f16c:   { root: 2.22, wingRear: -2.81, finBase: .91, nose: 2.38, aft: -3.08 },
  mig29a: { root: 2.45, wingRear: -3.55, finBase: .54, nose: 3.06, aft: -3.39 },
  fa18c:  { root: 2.81, wingRear: -3.34, finBase: .82, nose: 2.66, aft: -3.31 },
  f15c:   { root: 3.04, wingRear: -4.04, finBase: .46, nose: 3.49, aft: -4.12 },
  su27s:  { root: 3.38, wingRear: -4.77, finBase: .79, nose: 4.18, aft: -4.73 },
  m2000c: { root: 2.03, wingRear: -4.38, finBase: 1.16, nose: 2.21, aft: -4.26 },
  f5e:    { root: 1.83, wingRear: -2.95, finBase: .97, nose: 1.76, aft: -3.27 },
  // The J-10A foreplanes end inboard of the wing break.
  j10a:   { root: 2.4, wingRear: -4.35, finBase: 1.0, finSetback: 2.8, nose: 3.6, aft: -4.38 },
  // Its fin root starts 0.63 m aft of CG. Keep the forward projection
  // of the fin on the same fragment and the spine aerials on the body.
  jas39c: { root: 1.91, wingRear: -3.08, finBase: 1.17, finSetback: .60, nose: 3.31, aft: -3.17 },
};

const prepared = new WeakMap<Airframe, Cut[]>();
export function cuts(frame: Airframe): readonly Cut[] {
  const known = prepared.get(frame);
  if (known) return known;
  const {root,wingRear,finBase,finSetback = .09*frame.geometry.lengthM,nose,aft} = layout[frame.id];
  const seam = (a: number, b: number) => .105 * Math.sin(12*a + 7*b) + .045 * Math.sin(19*b - 4*a);
  const wing = (p: Point, distance: number) =>
    Math.min(distance, p.z - wingRear, frame.id === "jas39c" ? 1.6 - p.z : Infinity);
  const planes: Cut[] = [
    p => wing(p,p.x - root + seam(p.z,p.y)),
    p => wing(p,-p.x - root + seam(p.z,p.y)),
    p => Math.min(p.y - finBase + .45*seam(p.x,p.z), -p.z - finSetback),
    p => p.z - nose + seam(p.y,p.x),
    p => aft - p.z + seam(p.x,p.y),
  ];
  prepared.set(frame,planes);
  return planes;
}

export function sectionAt(frame: Airframe, point: Point): Section {
  const planes = cuts(frame);
  for (let i=0; i<planes.length; i++) {
    if (planes[i]!(point) < 0) continue;
    const part = SECTIONS[i]!;
    return part === "fin" && frame.placeholder.fins === 2 && point.x < 0 ? "finRight" : part;
  }
  return "body";
}
