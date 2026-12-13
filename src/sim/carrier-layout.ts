import { radians } from "../math";

/** Kestrel is a fictional ship. Deck coordinates are metres in the ship's
 * Three.js frame, +x to port, +z toward the bow, y = 0 on the deck. */
export const CARRIER_ID = "kestrel";
export const CARRIER_NAME = "Kestrel";
export const DECK_HEIGHT = 19;
export const DECK_BOUNDS = { port: 41, starboard: -41, bow: 164, stern: -161 } as const;
export const DECK_OUTLINE: readonly (readonly [number, number])[] = [
  [-22,-161], [16,-161], [20,-154], [21,-132],
  [39,-122], [39,-79], [35.5,-74], [35.5,-49],
  [40,-45], [40,5], [38.5,10], [38.5,43],
  [16,72], [16,126], [15,164], [-15,164],
  [-19,130], [-20,80], [-34,60], [-34,21],
  [-31,19], [-31,-1], [-34,-3], [-34,-102],
  [-30,-106], [-30,-128], [-25,-149],
];
export const ISLAND = { minX:-33, maxX:-21, minZ:-75, maxZ:-37 } as const;
export const LAUNCH_TRACKS = [-9, 8] as const;
export const SHUTTLE_START = 46;
export const SHUTTLE_END = 146;
export const LANDING_ANGLE = radians(8.5);
export const LANDING_WIDTH = 26;
export const WIRE_Z = [-121, -109, -97, -85] as const;
export const WIRE_HALF_SPAN = 16.5;

/** Centre of the angled landing area at a fore/aft station. */
export function landingX(z: number) {
  return -6 + (z - DECK_BOUNDS.stern) * Math.tan(LANDING_ANGLE);
}

export function wireEnds(z: number) {
  const x = landingX(z);
  const dx = WIRE_HALF_SPAN * Math.cos(LANDING_ANGLE);
  const dz = WIRE_HALF_SPAN * Math.sin(LANDING_ANGLE);
  return [{ x:x - dx, z:z + dz }, { x:x + dx, z:z - dz }] as const;
}

/** Hornet visual and contact points, measured from the mesh's origin.
 * Positive angle swings the hook down from the aft horizontal. */
export const HOOK = { y:-.50, z:-4.78, length:1.96, up:radians(-3), down:radians(56) } as const;
export const BAR_REACH = .75;
/** Pivot offsets from the nose axle and the top of the shuttle bed. */
export const BAR = { forward:.164, height:.31, pinRadius:.024, bed:.074 } as const;
export function barDimensions(radius:number) {
  const reach = BAR_REACH - BAR.forward;
  const drop = BAR.height + radius - BAR.bed - BAR.pinRadius;
  return { length:Math.hypot(reach,drop), angle:Math.atan2(drop,reach) };
}
export function hookTip(angle: number) {
  return {y:HOOK.y - HOOK.length*Math.sin(angle), z:HOOK.z - HOOK.length*Math.cos(angle)};
}
