import { clamp, radians, smooth } from "../math";

// ICAS 2000 paper 3113, §3.2: automatically actuated leading-edge flaps
// for turn performance and less buffet. FOI-R--1624--SE (ADMIRE), table
// 2.2: −10° to 30° at 20°/s on the generic Saab canard delta. The incidence
// slope, the 27° stop and the transonic fade are estimates.
// https://icas.org/ICAS_ARCHIVE/ICAS2000/PAPERS/ICA3113.PDF#page=2
// https://www.foi.se/rapportsammanfattning?reportNo=FOI-R--1624--SE
export const LEADING_EDGE_FLAP = { travelRad: radians(27), rateRadS: radians(20), perAlpha: 1.5 } as const;

export function gripenFlaps(alphaRad: number, mach: number) {
  const angle = LEADING_EDGE_FLAP.perAlpha * (alphaRad - radians(2));
  return clamp(angle/LEADING_EDGE_FLAP.travelRad,0,1) * (1 - smooth((mach-.85)/.25));
}

// Saab: the canards and elevons give downforce on the runway to help the
// wheel brakes. ADMIRE table 2.2 puts the generic canard stop at 55° nose
// down and 50°/s. The planform of each foreplane is 1.44 m² on the game
// mesh, its pivot 3.56 m ahead of and 0.69 m above the centre of gravity.
// Deploying on both main legs and the nose leg at idle is an estimate.
// https://www.saab.com/markets/india/gripen-for-india/technology/gripens-stol-capabilities-originate-from-a-unique-air-basing-system
export const CANARD_BRAKE = {
  angleRad: radians(55), rateRadS: radians(50), areaM2: 2*1.44, armM: [3.56,.69],
} as const;
