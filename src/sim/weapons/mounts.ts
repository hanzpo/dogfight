import type { AirframeId, BodyPoint } from "../airframes";
import { STORES, type StoreId } from "./catalog";
import { carriage, hardpoint, hardpointPosition, type Carriage } from "./hardpoints";
import { LAUNCHERS, PYLONS, RACKS, type Slot } from "./mount-geometry";

export const LUG_HEIGHT_M = 0.02;
const TIP_RISE_M = 0.08;

const add = (a: BodyPoint, b: BodyPoint): BodyPoint => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export interface Placed {
  /** Store centre on the model: right, up, nose. */
  centre: BodyPoint;
  rollDeg: number;
}

export interface MountStack {
  carriage: Carriage;
  /** Where the pylon hangs from. */
  top: BodyPoint;
  /** Where the launcher or rack hangs from: the pylon's foot, or the station itself. */
  foot: BodyPoint;
  slots: readonly Slot[];
  /** The launcher is turned by this much about the nose axis. Positive turns its underside to the right. */
  rollDeg: number;
}

export function mountStack(airframe: AirframeId, station: string, storeId: StoreId, count: number): MountStack {
  const fit = carriage(airframe, station, storeId, count);
  const top = hardpointPosition(airframe, station);
  const foot = fit.pylon ? add(top, PYLONS[fit.pylon].bottom) : top;
  const slots = fit.launcher ? [LAUNCHERS[fit.launcher].slot] : fit.rack ? RACKS[fit.rack].slots.slice(0, count) : [{ at: [0, 0, 0] as BodyPoint, rollDeg: 0 }];
  const point = hardpoint(airframe, station);
  const turn = point?.outboard ? 90 : point?.cantDeg ?? 0;
  if (!turn) return { carriage: fit, top, foot, slots, rollDeg: 0 };
  const rollDeg = top[0] < 0 ? -turn : turn;
  const angle = (rollDeg * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  // The measured point is under the tip. The rail moves up to the wing's own level.
  const at: BodyPoint = point?.outboard ? [foot[0], foot[1] + TIP_RISE_M, foot[2]] : foot;
  return {
    carriage: fit, top: point?.outboard ? at : top, foot: at, rollDeg,
    slots: slots.map((slot) => ({
      at: [slot.at[0] * cos - slot.at[1] * sin, slot.at[0] * sin + slot.at[1] * cos, slot.at[2]] as BodyPoint,
      rollDeg: slot.rollDeg + rollDeg,
    })),
  };
}

/** Where store `index` of the load on this station sits, hung from its lug line. */
export function placeStore(stack: MountStack, storeId: StoreId, index: number): Placed {
  const slot = stack.slots[Math.min(index, stack.slots.length - 1)]!;
  const hang = STORES[storeId].diameterM / 2 + LUG_HEIGHT_M;
  const roll = (slot.rollDeg * Math.PI) / 180;
  const at = add(stack.foot, slot.at);
  return { centre: [at[0] + Math.sin(roll) * hang, at[1] - Math.cos(roll) * hang, at[2]], rollDeg: slot.rollDeg };
}

export function storeCentre(airframe: AirframeId, station: string, storeId: StoreId, count: number, index: number): BodyPoint {
  return placeStore(mountStack(airframe, station, storeId, count), storeId, index).centre;
}
