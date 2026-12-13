// Bind physical keys so the stick keeps its shape across keyboard layouts.
// Camera, audio and menu shortcuts belong to the viewport, outside this map.
export const DEFAULT_KEYS = {
  powerUp: "KeyW", powerDown: "KeyS", yawLeft: "KeyA", yawRight: "KeyD",
  flapDown: "KeyF", flapUp: "KeyR", trimDown: "KeyQ", trimUp: "KeyE", hook: "KeyK", catapult: "KeyI",
  noseDown: "ArrowUp", noseUp: "ArrowDown", left: "ArrowLeft", right: "ArrowRight",
  centre: "KeyZ", look: "KeyL", gear: "KeyG", brake: "KeyB",
  primary: "Space", flare: "KeyC", chaff: "KeyX", cycle: "KeyT",
  safe: "Digit0", gun: "Digit1", first: "Digit2", second: "Digit3", map: "KeyN", hud: "KeyH",
  aim: "KeyY", radar: "KeyU", jettison: "KeyJ", drive: "KeyO",
};

export type FlightAction = keyof typeof DEFAULT_KEYS;
export type KeyMap = Record<FlightAction, string>;
export const ACTIONS = Object.keys(DEFAULT_KEYS) as FlightAction[];

export const ACTION_LABEL: Record<FlightAction, string> = {
  noseDown: "Nose down", noseUp: "Nose up", left: "Roll left", right: "Roll right",
  yawLeft: "Rudder left", yawRight: "Rudder right", powerUp: "Throttle up", powerDown: "Throttle down",
  flapDown: "Extend flaps", flapUp: "Retract flaps", trimDown: "Trim nose down", trimUp: "Trim nose up",
  hook: "Tailhook", catapult: "Catapult",
  centre: "Centre stick", look: "Hold to look", gear: "Landing gear", brake: "Wheel / air brake",
  primary: "Fire selected weapon", flare: "Flares", chaff: "Chaff", cycle: "Next weapon",
  safe: "Weapons safe", gun: "Gun", first: "Store 1", second: "Store 2", map: "Flight map", hud: "Show / hide HUD",
  aim: "Bombing mode", radar: "Radar mode", jettison: "Jettison stores", drive: "Drive / back to jet",
};

export function keyLabel(code: string) {
  return code.replace(/^(Key|Digit)/, "").replace(/^Arrow/, "Arrow ");
}

export function bindable(code: string) {
  return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space)$/.test(code)
    && !["KeyM", "KeyV", "KeyP"].includes(code);
}

// A collision swaps two functions. There is no intermediate unbound action.
export function rebind(map: KeyMap, action: FlightAction, code: string): KeyMap {
  if (!bindable(code)) return map;
  const other = ACTIONS.find(key => map[key] === code);
  const next = { ...map };
  if (other) next[other] = map[action];
  next[action] = code;
  return next;
}

export function readBindings(saved: unknown): KeyMap {
  let keys = { ...DEFAULT_KEYS };
  if (saved && typeof saved === "object") {
    const map = saved as Partial<KeyMap>;
    // All maps saved before the mouse-first layout used different axes.
    if (!("flapDown" in map && "flapUp" in map)) return keys;
    for (const action of ACTIONS) {
      const code = map[action];
      if (typeof code === "string") keys = rebind(keys, action, code);
    }
  }
  return keys;
}
