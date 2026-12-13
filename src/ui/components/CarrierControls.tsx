import { launchAction, wireRelease } from "../../sim/carrier-gear";
import { CarrierDeck, shipTrack } from "../../sim/carrier-motion";
import { deckApproach } from "../../sim/carrier-start";
import type { MatchState } from "../../sim/types";
import { keyLabel } from "../input/bindings";
import type { PilotInput } from "../input/pilot-input";
import { TouchButton } from "./TouchButton";

/** At most one extra touch button. Keyboard and pad hints are inert,
 * including right after a landing, so the mouse stick keeps working. */
export function CarrierControls({state,input}:{state?:MatchState; input:PilotInput}) {
  const s = state?.sortie, jet = state?.aircraft[0], op = s?.carrier;
  if (!op || !jet || jet.airframe !== "fa18c" || !jet.alive) return null;
  const touch = input.scheme === "touch", pad = input.scheme === "gamepad";
  const throttle = jet.controls.throttle;
  const key = (action:"catapult"|"hook"|"powerUp"|"powerDown") =>
    pad ? ({catapult:"View",hook:"L3",powerUp:"RT",powerDown:"LT"})[action] : keyLabel(input.settings.bindings[action]);
  const hint = (action:Parameters<typeof key>[0], text:string) =>
    <span className="deck-hint"><kbd>{key(action)}</kbd>{text}</span>;

  if (op.shuttle || op.track !== undefined) {
    if (op.shuttle?.release !== undefined) return null;
    const action = launchAction(op,throttle);
    if (op.shuttle && op.bar < 1 && !action) return null;
    if (touch) return action
      ? <TouchButton className="touch-deck" action={()=>input.queueCatapult()}>{action}</TouchButton>
      : null;
    return <div className="deck-keys">
      {op.shuttle && op.bar === 1 && throttle < .8 && hint("powerUp","Throttle up")}
      {action && hint("catapult",action)}
    </div>;
  }

  if (op.cable) {
    const wire = "Wire "+(op.cable.wire+1);
    const action = wireRelease(jet,new CarrierDeck(op.time));
    if (!action) return null;
    if (action === "Idle") return touch ? null :
      <div className="deck-keys">{hint("powerDown",wire+" · Idle")}</div>;
    return touch ? <TouchButton className="touch-deck" action={()=>input.queueHook()}>Release</TouchButton> :
      <div className="deck-keys">{hint("hook","Release wire "+(op.cable.wire+1))}</div>;
  }

  const track = shipTrack(op.time);
  const near = Math.hypot(jet.position.x-track.x,jet.position.z-track.z) < 4500;
  if (touch && (near || op.hookDown)) {
    return <TouchButton className="touch-deck" pressed={op.hookDown} action={()=>input.queueHook()}>Hook</TouchButton>;
  }
  if (!near || op.hookDown || op.onDeck || !s.gearDown) return null;
  const {remaining,right} = deckApproach(new CarrierDeck(op.time,track).local(jet.position));
  return remaining > 60 && Math.abs(right) < .28*remaining ?
    <div className="deck-keys">{hint("hook","Lower hook")}</div> : null;
}
