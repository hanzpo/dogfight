// Bind physical keys so the stick keeps its shape across keyboard layouts.
// Camera, audio and menu shortcuts belong to the viewport, outside this map.
export const DEFAULT_KEYS = {
  noseDown: "KeyW", noseUp: "KeyS", left: "KeyA", right: "KeyD",
  yawLeft: "KeyQ", yawRight: "KeyE", powerUp: "KeyR", powerDown: "KeyF",
  centre: "KeyZ", look: "KeyL", gear: "KeyG", brake: "KeyB",
  primary: "Space", secondary: "KeyX", flare: "KeyC", cycle: "KeyT",
  gun: "Digit1", first: "Digit2", second: "Digit3", map: "KeyN", hud: "KeyH",
  aim: "KeyY",
};

export type FlightAction = keyof typeof DEFAULT_KEYS;
export type KeyMap = Record<FlightAction, string>;
export const ACTIONS = Object.keys(DEFAULT_KEYS) as FlightAction[];

export const ACTION_LABEL: Record<FlightAction, string> = {
  noseDown: "Nose down", noseUp: "Nose up", left: "Roll left", right: "Roll right",
  yawLeft: "Rudder left", yawRight: "Rudder right", powerUp: "Throttle up", powerDown: "Throttle down",
  centre: "Centre stick", look: "Hold to look", gear: "Landing gear", brake: "Wheel / air brake",
  primary: "Primary", secondary: "Quick missile (duel)", flare: "Flares", cycle: "Next weapon",
  gun: "Gun", first: "Store 1", second: "Store 2", map: "Flight map", hud: "Show / hide HUD",
  aim: "Bombing mode",
};

export function keyLabel(code: string) {
  return code.replace(/^(Key|Digit|Arrow)/, "");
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
    for (const action of ACTIONS) {
      const code = (saved as Partial<KeyMap>)[action];
      if (typeof code === "string") keys = rebind(keys, action, code);
    }
  }
  return keys;
}
