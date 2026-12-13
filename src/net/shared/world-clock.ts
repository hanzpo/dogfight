import { CarrierDeck } from "../../sim/carrier-motion";
import { CARRIER_ID } from "../../sim/carrier-layout";
import { FLIGHT_HZ } from "../../sim/config";
import type { SortieState } from "../../sim/sortie";

/**
 * Sets a flight's clock to the room's, the one place a shared flight takes
 * its time from. Everything in the world that moves with the clock -- the
 * carrier, the clouds, and whatever else runs on simulated time -- then
 * stands where it stands for every pilot in the room.
 *
 * A jet that starts on or near the carrier starts where it was put relative
 * to the deck, at the deck's new place.
 */
export function joinRoomClock(state: SortieState, roomMs: number): void {
  const s = state.sortie;
  const jet = state.aircraft[0]!;
  const was = s.carrier ? new CarrierDeck(state.time) : undefined;
  state.tick = Math.max(0, Math.round((roomMs / 1000) * FLIGHT_HZ));
  state.time = state.tick / FLIGHT_HZ;
  if (!s.carrier || !was) return;
  s.carrier.time = state.time;
  if (s.homeBase !== CARRIER_ID && !s.carrier.onDeck) return;
  const now = new CarrierDeck(state.time);
  const local = was.local(jet.position);
  const relative = jet.velocity.clone().sub(was.velocityAt(jet.position)).applyQuaternion(was.inverse);
  jet.position.copy(now.world(local.x, local.y, local.z));
  jet.velocity.copy(relative.applyQuaternion(now.orientation)).add(now.velocityAt(jet.position));
  jet.orientation.premultiply(was.inverse).premultiply(now.orientation).normalize();
  if (s.carrier.onDeck) {
    const rate = now.omega.clone().applyQuaternion(now.inverse);
    jet.angularVelocity.set(rate.z, -rate.x, -rate.y);
  }
}

/** Moves a running flight's clock to the room's without moving anything in it; not while on the deck. */
export function followRoomClock(state: SortieState, roomMs: number): boolean {
  if (state.sortie.carrier?.onDeck) return false;
  state.tick = Math.max(0, Math.round((roomMs / 1000) * FLIGHT_HZ));
  state.time = state.tick / FLIGHT_HZ;
  return true;
}
