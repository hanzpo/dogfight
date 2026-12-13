export interface PilotBody {
  feltG: number;
  reserve: number;
  outS: number;
  red: number;
}

export interface PilotVision {
  grey: number;
  red: number;
  out: boolean;
  effort: number;
}

const FELT_LAG_S = .6;
const STRAIN_G = 5;
const DRAIN = .011;
const REST_G = 4.5;
const RECOVER_PER_S = .09;
const OUT_S = 5;
const WAKE_RESERVE = .12;
const GREY_FROM = .6;
const RED_FROM_G = -1.2;
const RED_FULL_G = -3;

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

export function restedPilot(): PilotBody {
  return { feltG: 1, reserve: 1, outS: 0, red: 0 };
}

export function stepPilot(body: PilotBody, loadFactor: number, dt: number): PilotBody {
  if (!(dt > 0)) return body;
  const feltG = body.feltG + (loadFactor - body.feltG) * (1 - Math.exp(-dt / FELT_LAG_S));
  const drain = feltG > STRAIN_G ? DRAIN * (feltG - STRAIN_G) ** 1.5 : 0;
  const rest = feltG < REST_G ? RECOVER_PER_S * clamp((REST_G - feltG) / 3.5) : 0;
  let reserve = clamp(body.reserve + (rest - drain) * dt);
  let outS = Math.max(0, body.outS - dt);
  if (body.outS > 0 && outS === 0) reserve = Math.max(reserve, WAKE_RESERVE);
  if (body.outS === 0 && reserve === 0) outS = OUT_S;
  const target = clamp((RED_FROM_G - feltG) / (RED_FROM_G - RED_FULL_G));
  const red = body.red + (target - body.red) * (1 - Math.exp(-dt / (target > body.red ? 1.2 : 2.5)));
  return { feltG, reserve, outS, red };
}

export function pilotVision(body: PilotBody): PilotVision {
  const out = body.outS > 0;
  return {
    grey: out ? 1 : clamp((GREY_FROM - body.reserve) / (GREY_FROM - .08)),
    red: body.red,
    out,
    effort: out ? 0 : clamp((body.feltG - 3.5) / 4),
  };
}
