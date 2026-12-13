import { airframe, type AirframeId } from "../../sim/airframes";
import type { Loadout } from "../../sim/types";
import { carriesMissiles } from "../../sim/loadout";
import { STORES } from "../../sim/weapons/catalog";
import { duelLoad } from "../../sim/weapons/loadouts";
import { keyLabel, type FlightAction } from "../input/bindings";
import type { ControlScheme, PilotInputSettings } from "../input/pilot-input";
import { coastalBriefing } from "../setup";
import { Dialog, KeyList } from "./Dialog";

export interface Briefing {
  aircraft?: AirframeId;
  sortie?: boolean;
  freeFlight?: boolean;
  /** Solo free flight, where the pilot can leave a stopped jet and drive. */
  drive?: boolean;
  scheme: ControlScheme;
  weapons: Loadout;
  settings: PilotInputSettings;
}

export function flightBindings({ aircraft, sortie, freeFlight, drive, scheme, weapons, settings }: Briefing) {
  const touch = scheme === "touch";
  const flaps = aircraft === "fa18c" ? "Flaps · AUTO / HALF / FULL"
    : aircraft === "f16c" ? "ALT FLAPS · extend / normal"
    : aircraft === "mig29a" || aircraft === "f15c" ? "Flaps · down / up"
    : aircraft === "su27s" ? "Flaperons · down / up"
    : aircraft === "f5e" ? "Flaps · UP / FXD / AUTO / FULL" : "Extend / retract flaps";
  const pad = scheme === "gamepad";
  const trim = aircraft === "fa18c" ? "Approach trim"
    : aircraft === "f16c" || aircraft === "su27s" ? "Gear-down trim"
    : aircraft === "mig29a" || aircraft === "f15c" ? "Pitch trim" : undefined;
  const key = (action: FlightAction) => keyLabel(settings.bindings[action]);
  const rows: Array<{ keys: string[]; action: string; essential: boolean }> = [];
  const add = (action: string, ...keys: string[]) => rows.push({ action, keys, essential:false });
  const essential = (action: string, ...keys: string[]) => rows.push({ action, keys, essential:true });
  if (touch || pad) {
    const climb = touch ? (settings.invertTouchPitch ? "Drag up" : "Drag down") : "Pull back";
    const stick = touch && settings.touchStickSide === "left" ? "Left stick" : "Right stick";
    essential(climb + " to climb · roll to turn", stick);
    essential("Throttle", touch ? "Slider" : "RT / LT");
    add("Rudder", touch ? "‹ / ›" : "Left stick");
    if (pad && (!aircraft || airframe(aircraft).aero.highLift)) {
      add(flaps, "Flick left stick ↓ / ↑");
    }
    if (pad && trim) add(trim + ", nose down / up", "LB + D-pad ↑", "LB + D-pad ↓");
  } else {
    essential(settings.invertMousePitch ? "Centre is neutral · move up to climb" : "Centre is neutral · move down to climb", "Mouse");
    essential("Hold to look around", "RMB", key("look"));
    essential("Centre stick", "MMB", key("centre"));
    add("Pitch forward / back", key("noseDown"), key("noseUp"));
    add("Roll left / right", key("left"), key("right"));
    essential("Yaw left / right", key("yawLeft"), key("yawRight"));
    essential("Throttle up / down", key("powerUp"), key("powerDown"));
    if (!aircraft || airframe(aircraft).aero.highLift) {
      add(flaps, key("flapDown"), key("flapUp"));
    }
    if (trim) add(trim + ", nose down / up", key("trimDown"), key("trimUp"));
    add("Fine stick and rudder", "Shift");
    add("Zoom", "Wheel");
  }

  if (sortie) {
    essential(freeFlight ? "Flight map · place targets" : "Mission map", touch ? "Map" : pad ? "D-pad ←" : key("map"));
    essential("Landing gear", touch ? "Gear" : pad ? "Y" : key("gear"));
    if (aircraft === "fa18c") {
      if (touch) add(flaps, "Flaps");
      essential("Tailhook · release wire at idle", touch ? "Hook" : pad ? "L3" : key("hook"));
      essential("Catapult · connect or launch", touch ? "Connect / Launch" : pad ? "View" : key("catapult"));
    }
  } else if (carriesMissiles(weapons)) {
    add(touch ? "Missile" : "Next weapon", touch ? "Missile" : pad ? "D-pad →" : key("cycle"));
  }
  if (sortie || carriesMissiles(weapons)) {
    add("Flares", touch ? "Flares" : pad ? "B" : key("flare"));
    add("Chaff", touch ? "Chaff" : pad ? "LB" : key("chaff"));
    add("Radar mode", touch ? "Radar" : pad ? "RS" : key("radar"));
  }
  const droppable = Object.values(duelLoad(aircraft ?? "f16c", weapons)).some(entry => STORES[entry.store].kind !== "missile");
  if (touch ? sortie : sortie || droppable) add("Jettison tanks, then bombs", touch ? "Jettison" : pad ? "D-pad ↓" : key("jettison"));
  add(sortie ? "Hold air / wheel brake" : "Hold airbrake", touch ? "Brake" : pad ? "X" : key("brake"));
  if (sortie || (carriesMissiles(weapons) && !touch)) {
    essential("Next weapon", touch ? "↻" : pad ? "D-pad →" : key("cycle"));
    if (!touch && !pad) {
      if (sortie) essential("Gun / left / right", key("gun"), key("first"), key("second"));
      else add("Gun / missile", key("gun"), key("first"));
      add("Weapons safe", key("safe"));
    }
  }
  essential(touch && !sortie ? "Gun" : "Fire selected weapon", ...(touch ? ["Fire"] : pad ? ["RB"] : ["LMB", key("primary")]));
  if (drive) {
    add("Drive from a stopped jet, or back to it", touch ? "Drive" : pad ? "LB + D-pad →" : key("drive"));
    if (!touch) add("Driving: gas / brake, steer", ...pad ? ["RT / LT", "Right stick"]
      : [key("powerUp"), key("powerDown"), key("yawLeft"), key("yawRight")]);
  }
  add("Change camera", touch ? "Camera" : pad ? "D-pad ↑" : "V");
  if (touch) {
    add("Look around", "Drag sky");
    add("Zoom", "Pinch");
    add("Reset view", "Double-tap sky");
  }
  if (!touch && !pad) {
    add("Cockpit / chase", "F1", "F2");
    add("Show / hide HUD", key("hud"));
    add("Sound", "M");
    essential("Menu", "Esc", "P");
  }
  if (pad) essential("Menu", "Start");
  return rows;
}

export function IntroModal({ open, onClose, ...briefing }: Briefing & {
  open: boolean;
  onClose: () => void;
}) {
  const {sortie, freeFlight, scheme} = briefing;
  const rows = flightBindings(briefing);
  const essentials = rows.filter(row => row.essential);
  return (
    <Dialog open={open} onClose={onClose} title={freeFlight ? "Free flight" : sortie ? "Coastal run" : "Flight controls"}
      description={freeFlight ? "Use the map to place practice markers or find a landing site. Save a checkpoint in the pause menu to fly a section again." :
        sortie ? coastalBriefing(briefing.aircraft) : undefined} className="intro">
      <KeyList bindings={essentials} />
      <details className="brief-keys">
        <summary>All controls</summary>
        <KeyList bindings={rows.filter(row => !row.essential)} />
      </details>
      <div className="dialog-actions">
        <button className="primary large" onClick={onClose} data-initial-focus>
          {scheme === "desktop" ? "Start flying" : "Start"}
        </button>
      </div>
    </Dialog>
  );
}
