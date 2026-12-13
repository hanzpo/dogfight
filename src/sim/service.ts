import { airframe } from "./airframes";
import { apronAt } from "./airfield";
import { equip, selectStore } from "./loadout";
import type { SortieState } from "./sortie";
import { sideOf } from "./world";

export const SERVICE_SECONDS = 6;

/** A jet held still on an apron is refuelled and rearmed once per stop, except at a base of the other side. */
export function serviceOnApron(state: SortieState, dt: number) {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const apron = s.weightOnWheels && jet.velocity.lengthSq() < .25 ? apronAt(jet.position.x, jet.position.z) : undefined;
  const side = apron && sideOf(s.sides, apron);
  const base = side === "neutral" || side === s.side ? apron : undefined;
  if (!base) {
    s.parked = 0;
    return;
  }
  const before = s.parked ?? 0;
  s.parked = before + dt;
  if (before >= SERVICE_SECONDS || s.parked < SERVICE_SECONDS) return;
  const frame = airframe(jet.airframe);
  const fraction = s.loadout.fuel === undefined ? frame.mass.startFuelFraction : s.loadout.fuel / 100;
  jet.engine.fuelKg = Math.max(jet.engine.fuelKg, frame.mass.internalFuelKg * fraction);
  const { selected, mode } = s.stores;
  s.stores = { ...equip(jet.airframe, s.loadout), mode };
  selectStore(s.stores, selected);
  jet.ammo = frame.gun.ammunition;
  s.service = { base: base.id, time: state.time };
}
