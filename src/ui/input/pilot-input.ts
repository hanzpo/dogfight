import type { StoreChoice } from "../../sim/loadout";
import type { ControlInput } from "../../sim/types";
import { clamp } from "../../math";
import { DEFAULT_KEYS, readBindings, type KeyMap } from "./bindings";

export const CONTROL_SCHEMES = ["desktop", "gamepad", "touch"] as const;
export type ControlScheme = (typeof CONTROL_SCHEMES)[number];
export type TouchAction = "left" | "right" | "fire" | "missile" | "flare" | "chaff" | "brake" | "trimUp" | "trimDown";

export function defaultScheme(): ControlScheme {
  return typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches ? "touch" : "desktop";
}

const SWALLOWED_KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export interface PilotInputSettings {
  bindings: KeyMap;
  showHints: boolean;
  showLead: boolean;
  mousePixelsForFullDeflection: number;
  invertMousePitch: boolean;
  touchStickSide: "left" | "right";
  invertTouchPitch: boolean;
  gamepadDeadzone: number;
}

export const DEFAULT_SETTINGS: PilotInputSettings = {
  bindings: DEFAULT_KEYS,
  showHints: true,
  showLead: true,
  mousePixelsForFullDeflection: 280,
  invertMousePitch: false,
  touchStickSide: "left",
  invertTouchPitch: false,
  gamepadDeadzone: 0.12,
};

const SETTINGS_KEY = "dogfight.input";

/** Bounds each setting, so a stored value can be wrong but never unusable. */
const SETTING_RANGE = {
  mousePixelsForFullDeflection: [80, 1_000],
  gamepadDeadzone: [0, 0.5],
} as const;

/**
 * Whatever is in storage was written by some build of this page, not
 * necessarily this one. A stored setting of the wrong type or a silly
 * magnitude would otherwise survive a release and quietly break the controls,
 * with nothing to do about it but know to clear the site's data.
 */
export function loadSettings(): PilotInputSettings {
  let stored: Partial<PilotInputSettings> = {};
  try {
    stored = (JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<PilotInputSettings>) ?? {};
  } catch {
    return { ...DEFAULT_SETTINGS };
  }

  const settings = { ...DEFAULT_SETTINGS, bindings: readBindings(stored.bindings) };
  if (typeof stored.showHints === "boolean") settings.showHints = stored.showHints;
  if (typeof stored.showLead === "boolean") settings.showLead = stored.showLead;
  if (stored.touchStickSide === "right") settings.touchStickSide = "right";
  if (typeof stored.invertTouchPitch === "boolean") settings.invertTouchPitch = stored.invertTouchPitch;
  if (typeof stored.invertMousePitch === "boolean") settings.invertMousePitch = stored.invertMousePitch;
  for (const [name, [low, high]] of Object.entries(SETTING_RANGE) as Array<
    [keyof typeof SETTING_RANGE, readonly [number, number]]
  >) {
    const value = stored[name];
    if (typeof value === "number" && Number.isFinite(value)) settings[name] = clamp(value, low, high);
  }
  return settings;
}

export function saveSettings(settings: PilotInputSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private browsing and blocked storage are not errors worth surfacing.
  }
}

function padCurve(value: number, deadzone: number): number {
  const magnitude = Math.abs(value);
  if (magnitude <= deadzone) return 0;
  const scaled = (magnitude - deadzone) / (1 - deadzone);
  return Math.sign(value) * scaled * scaled;
}

export interface PilotInputStatus {
  scheme: ControlScheme;
  stick: { x: number; y: number };
  rudder: number;
  mouseSteering: boolean;
  gamepadName: string | undefined;
}

export class PilotInput {
  settings: PilotInputSettings;
  scheme: ControlScheme = "desktop";

  private readonly keys = new Set<string>();
  private readonly stick = { x: 0, y: 0 };
  private readonly held = new Set<TouchAction>();
  private mouseFiring = false;
  private throttle = 0.85;
  private mouseSteering = false;
  private active = true;
  private host?: HTMLElement;
  private get target() {
    // A lobby or replay can replace the original viewport.
    if (!this.host) return;
    if (this.host === document.body || !this.host.isConnected) {
      this.host = document.getElementById("viewport") ?? document.body;
    }
    return this.host === document.body ? undefined : this.host;
  }
  private padIndex: number | undefined;
  private readonly viewDelta = { orbitX: 0, orbitY: 0, zoom: 0 };
  private orbiting = false;
  private readonly lastClient = { x: Number.NaN, y: Number.NaN };
  private flapStep?: ControlInput["flapStep"];
  private trimTap: 1 | -1 | 0 = 0;
  private flapPadReady = false;
  private pendingFire = false;
  private primaryHeld = false;
  private waitForRelease = false;
  private pendingSecondary = false;
  private pendingFlare = false;
  private pendingChaff = false;
  private pendingJettison = false;
  private jettisonPadHeld = false;
  private chaffPadHeld = false;
  private chaffArmed = false;
  private radarModeQueued = false;
  private radarPadHeld = false;
  private readonly command = { x: 0, y: 0, rudder: 0 };
  private selection?: StoreChoice;
  private cyclePressed = false;
  private cameraPressed = false;
  private mapPressed = false;
  private acceptHeld = false;
  private offering = false;
  private offerPressed = false;
  private backHeld = false;
  private brakeHeld = false;
  private driveQueued = false;
  private drivePadHeld = false;
  private pedal = 0;
  /** While driving, the throttle keys and triggers work the pedals and leave the jet's throttle alone. */
  driving = false;
  airPrimary: "gun" | "missile" | "safe" = "gun";

  constructor(settings: PilotInputSettings = loadSettings()) {
    this.settings = settings;
  }

  get status(): PilotInputStatus {
    const pad = this.scheme === "gamepad" ? this.gamepad() : undefined;
    return {
      scheme: this.scheme,
      stick: { x: this.command.x, y: this.command.y },
      rudder: this.command.rudder,
      mouseSteering: this.mouseSteering,
      gamepadName: pad?.id,
    };
  }

  setFlightActive(active: boolean) {
    // Inspection uses the same arrows as the backup stick. Clear just
    // those inputs on resume, keeping any saved analogue stick position.
    if (active && !this.active) this.keys.clear();
    this.active = active;
    if (!active) {
      this.releaseControls();
    } else if (this.scheme === "gamepad") {
      // A button used to close a menu isn't a new in-flight press.
      const buttons = this.gamepad()?.buttons;
      this.cameraPressed = !!buttons?.[12]?.pressed;
      this.mapPressed = !!buttons?.[14]?.pressed;
      this.cyclePressed = !!buttons?.[15]?.pressed;
      this.gearPressed = !!buttons?.[3]?.pressed;
      this.hookPressed = !!buttons?.[10]?.pressed;
      this.catapultPressed = !!buttons?.[8]?.pressed;
      this.acceptHeld = !!buttons?.[0]?.pressed;
      this.backHeld = !!buttons?.[1]?.pressed;
      this.brakeHeld = !!buttons?.[2]?.pressed;
      this.jettisonPadHeld = !!buttons?.[13]?.pressed;
      this.chaffPadHeld = !!buttons?.[4]?.pressed;
      this.chaffArmed = false;
      this.radarPadHeld = !!buttons?.[11]?.pressed;
      this.drivePadHeld = !!buttons?.[4]?.pressed && !!buttons?.[15]?.pressed;
    }
  }

  private stopMouse() {
    this.mouseFiring = this.orbiting = false;
    this.lastClient.x = this.lastClient.y = Number.NaN;
    if (this.scheme === "desktop") this.centreStick();
  }

  // Map editing pauses time. Save only the analogue stick, independent
  // of held keys. A key or button released over the map must stay up.
  saveMapStick() {
    return this.scheme === "desktop" ? { ...this.stick } : undefined;
  }

  restoreMapStick(stick?: { x:number; y:number }) {
    if (this.scheme === "desktop" && stick) {
      Object.assign(this.stick,stick);
      this.mouseSteering = !!(stick.x || stick.y);
    }
  }

  centreStick() {
    this.mouseSteering = false;
    this.stick.x = this.stick.y = 0;
  }

  setLooking(held: boolean) {
    this.orbiting = held;
  }

  // Mouse travel is measured from the centre in CSS pixels. Clipping at
  // full travel never moves the origin. An odd viewport has two equally
  // close centre pixels and the last addressable pixel is width - 1.
  setMousePosition(x: number, y: number, width: number, height: number) {
    if (this.scheme !== "desktop" || this.isOrbiting || !(width > 0 && height > 0) ||
        !Number.isFinite(x) || !Number.isFinite(y)) return;
    const travel = this.settings.mousePixelsForFullDeflection;
    const axis = (offset: number, span: number) => Math.abs(offset) <= .5 ? 0 :
      clamp(offset / Math.max(1, Math.min(travel, span / 2 - 1)), -1, 1);
    this.stick.x = axis(x - width / 2, width);
    this.stick.y = axis(y - height / 2, height) * (this.settings.invertMousePitch ? -1 : 1);
    this.mouseSteering = true;
  }

  moveView(dx: number, dy: number) {
    if (!this.isOrbiting || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.viewDelta.orbitX += dx;
    this.viewDelta.orbitY += dy;
  }

  setKey(code: string, pressed: boolean) {
    if (!pressed) {
      this.keys.delete(code);
      return;
    }
    if (this.keys.has(code)) return;
    if (!this.active) {
      if (code.startsWith("Arrow") || code === "Minus" || code === "Equal") this.keys.add(code);
      return;
    }
    const key = this.settings.bindings;
    if (code === key.flapDown) this.flapStep = 1;
    if (code === key.flapUp) this.flapStep = -1;
    if (code === key.trimUp) this.trimTap = 1;
    if (code === key.trimDown) this.trimTap = -1;
    if (code === key.gear) this.queueGear();
    if (code === key.hook) this.queueHook();
    if (code === key.catapult) this.queueCatapult();
    if (code === key.aim) this.aimQueued = true;
    if (code === key.radar) this.radarModeQueued = true;
    if (code === key.centre) this.centreStick();
    if (code === key.primary) this.pendingFire = true;
    if (code === key.flare) this.pendingFlare = true;
    if (code === key.chaff) this.pendingChaff = true;
    if (code === key.jettison) this.pendingJettison = true;
    if (code === key.drive) this.driveQueued = true;
    if (code === key.cycle) this.queueStore("next");
    if (code === key.safe) this.queueStore("safe");
    if (code === key.gun) this.queueStore(0);
    if (code === key.first) this.queueStore(1);
    if (code === key.second) this.queueStore(2);
    this.keys.add(code);
  }

  attach(target: HTMLElement): () => void {
    this.host = target;

    const down = (event: KeyboardEvent) => {
      // Space and the arrows scroll the page, so they are kept from it -- but
      // not from a focused control, where Space is how a keyboard presses it.
      const control = event.target instanceof HTMLElement && event.target.closest("button, input, select, textarea, dialog");
      if (control || event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!this.active && !event.code.startsWith("Arrow") && !["Minus","Equal"].includes(event.code)) return;
      if (SWALLOWED_KEYS.has(event.code)) event.preventDefault();
      this.setKey(event.code, true);
    };
    const up = (event: KeyboardEvent) => this.setKey(event.code, false);
    const blur = () => this.releaseControls();

    const onSurface = (event: MouseEvent) => this.active &&
      event.target instanceof Node && this.target?.contains(event.target);
    const steer = (x: number, y: number) => {
      const bounds = this.target?.getBoundingClientRect();
      if (!bounds || x < bounds.left || y < bounds.top || x >= bounds.right || y >= bounds.bottom) {
        this.stopMouse();
        return;
      }
      this.setMousePosition(x - bounds.left, y - bounds.top, bounds.width, bounds.height);
    };
    const move = (event: MouseEvent) => {
      if (!this.active || this.scheme !== "desktop") return;
      if (!onSurface(event)) {
        if (!this.isOrbiting) this.stopMouse();
        return;
      }
      const { clientX: x, clientY: y } = event;
      if (x === this.lastClient.x && y === this.lastClient.y) return;
      if (this.isOrbiting) {
        this.moveView(x - this.lastClient.x, y - this.lastClient.y);
      } else {
        steer(x,y);
      }
      this.lastClient.x = x;
      this.lastClient.y = y;
    };
    const resize = () => {
      if (this.active && this.mouseSteering && !this.isOrbiting) steer(this.lastClient.x, this.lastClient.y);
    };
    const mouseDown = (event: MouseEvent) => {
      if (!onSurface(event) || this.scheme !== "desktop") return;
      event.preventDefault();
      this.lastClient.x = event.clientX;
      this.lastClient.y = event.clientY;
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (event.button === 2) this.setLooking(true);
      if (event.button === 1) this.centreStick();
      if (event.button === 0) this.pendingFire = this.mouseFiring = true;
    };
    const mouseUp = (event: MouseEvent) => {
      if (event.button === 0) this.mouseFiring = false;
      if (event.button === 2 && this.scheme === "desktop") this.setLooking(false);
    };
    const leave = (event: MouseEvent) => {
      if (!event.relatedTarget && this.scheme === "desktop") this.stopMouse();
    };
    const contextMenu = (event: MouseEvent) => {
      if (this.scheme === "desktop" && onSurface(event)) event.preventDefault();
    };
    const wheel = (event: WheelEvent) => {
      if (!onSurface(event) || event.ctrlKey) return;
      event.preventDefault();
      this.viewDelta.zoom += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 300 : 1);
    };

    const padConnected = (event: GamepadEvent) => {
      this.padIndex = event.gamepad.index;
    };
    const padDisconnected = (event: GamepadEvent) => {
      if (this.padIndex === event.gamepad.index) this.padIndex = undefined;
    };

    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    addEventListener("mousemove", move);
    addEventListener("resize", resize);
    addEventListener("mousedown", mouseDown);
    addEventListener("mouseup", mouseUp);
    addEventListener("mouseout", leave);
    addEventListener("contextmenu", contextMenu);
    addEventListener("wheel", wheel, { passive: false });
    addEventListener("gamepadconnected", padConnected);
    addEventListener("gamepaddisconnected", padDisconnected);

    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
      removeEventListener("mousemove", move);
      removeEventListener("resize", resize);
      removeEventListener("mousedown", mouseDown);
      removeEventListener("mouseup", mouseUp);
      removeEventListener("mouseout", leave);
      removeEventListener("contextmenu", contextMenu);
      removeEventListener("wheel", wheel);
      removeEventListener("gamepadconnected", padConnected);
      removeEventListener("gamepaddisconnected", padDisconnected);
      this.setFlightActive(false);
      this.host = undefined;
    };
  }

  setTouchStick(x: number, y: number): void {
    const radius = Math.max(1, Math.hypot(x, y));
    this.stick.x = x / radius;
    this.stick.y = y / radius;
  }

  setTouchAction(action: TouchAction, pressed: boolean): void {
    if (pressed && !this.held.has(action)) {
      if (action === "fire") this.pendingFire = true;
      if (action === "missile") this.pendingSecondary = true;
      if (action === "flare") this.pendingFlare = true;
      if (action === "chaff") this.pendingChaff = true;
      if (action === "trimUp") this.trimTap = 1;
      if (action === "trimDown") this.trimTap = -1;
    }
    if (pressed) this.held.add(action);
    else this.held.delete(action);
  }

  get touchThrottle() { return this.throttle; }
  set touchThrottle(value: number) { this.throttle = clamp(value, 0, 1); }

  releaseTouch(): void {
    this.held.clear();
    this.setTouchStick(0, 0);
  }

  private gearPressed = false;
  private gearQueued = false;
  private hookPressed = false;
  private hookQueued = false;
  private catapultPressed = false;
  private catapultQueued = false;
  private aimQueued = false;

  cycleFlaps() { this.flapStep = "cycle"; }
  queueGear() { this.gearQueued = !this.gearQueued; }
  queueHook() { this.hookQueued = !this.hookQueued; }
  queueCatapult() { this.catapultQueued = true; }

  queueJettison() { this.pendingJettison = true; }

  queueDrive() { this.driveQueued = true; }

  queueRadarMode() { this.radarModeQueued = true; }

  /** While a scenario is on offer, A starts it instead of firing. True once per press. */
  offerButton(showing: boolean): boolean {
    const offering = showing && this.scheme === "gamepad";
    const pressed = offering && !!this.gamepad()?.buttons[0]?.pressed;
    const start = this.offering && pressed && !this.offerPressed;
    this.offering = offering;
    this.offerPressed = pressed;
    if (start) this.acceptHeld = true;
    return start;
  }

  queueStore(store: StoreChoice) { this.selection = store; }

  cameraButton(): boolean {
    if (this.scheme !== "gamepad") return false;
    const buttons = this.gamepad()?.buttons;
    const pressed = !!buttons?.[12]?.pressed;
    const change = pressed && !this.cameraPressed && !buttons?.[4]?.pressed;
    this.cameraPressed = pressed;
    return change;
  }

  mapButton(): boolean {
    if (this.scheme !== "gamepad") return false;
    const pressed = !!this.gamepad()?.buttons[14]?.pressed;
    const change = pressed && !this.mapPressed;
    this.mapPressed = pressed;
    return change;
  }

  menuControls() {
    const buttons = this.scheme === "gamepad" ? this.gamepad()?.buttons : undefined;
    const pressed = (index:number) => !!buttons?.[index]?.pressed;
    return {
      accept:pressed(0), back:pressed(1), start:pressed(9),
      up:pressed(12), down:pressed(13), left:pressed(14), right:pressed(15),
    };
  }

  // The editor reads the pad while normal flight input is suspended.
  // Both sticks and triggers remain independent of saved flight controls.
  mapControls() {
    const pad = this.scheme === "gamepad" ? this.gamepad() : undefined;
    const axis = (i: number) => padCurve(pad?.axes[i] ?? 0,this.settings.gamepadDeadzone);
    const button = (i: number) => !!pad?.buttons[i]?.pressed;
    return {
      x:axis(0), z:axis(1), zoom:(pad?.buttons[6]?.value ?? 0)-(pad?.buttons[7]?.value ?? 0),
      place:button(0), cancel:button(1), undo:button(2), cycle:button(3),
      apply:button(9) || button(14),
    };
  }

  private takeSelection(pad: Gamepad | undefined) {
    const right = !!pad?.buttons[15]?.pressed;
    const next = right && !pad?.buttons[4]?.pressed;
    const choice = this.selection ?? (next && !this.cyclePressed ? "next" : undefined);
    this.cyclePressed = right;
    this.selection = undefined;
    return choice;
  }

  private takeRadarMode(pad?: Gamepad) {
    const down = !!pad?.buttons[11]?.pressed;
    const queued = this.radarModeQueued || down && !this.radarPadHeld;
    this.radarPadHeld = down;
    this.radarModeQueued = false;
    return queued;
  }

  private brakePressed(pad?: Gamepad) {
    const down = !!pad?.buttons[2]?.pressed;
    if (!down) this.brakeHeld = false;
    return this.keys.has(this.settings.bindings.brake) || this.held.has("brake") || (down && !this.brakeHeld);
  }

  groundControls() {
    const pad = this.scheme === "gamepad" ? this.gamepad() : undefined;
    const pressed = !!pad?.buttons[3]?.pressed;
    const down = !!pad?.buttons[10]?.pressed;
    const launch = !!pad?.buttons[8]?.pressed;
    const gear = this.gearQueued || (pressed && !this.gearPressed);
    const hook = this.hookQueued || (down && !this.hookPressed);
    const catapult = this.catapultQueued || (launch && !this.catapultPressed);
    this.hookPressed = down;
    this.catapultPressed = launch;
    this.gearPressed = pressed;
    this.gearQueued = this.hookQueued = this.catapultQueued = false;
    const selection = this.takeSelection(pad);
    const brake = this.brakePressed(pad);
    const aimMode = this.aimQueued;
    this.aimQueued = false;
    const radarMode = this.takeRadarMode(pad);
    const drive = this.driveQueued;
    this.driveQueued = false;
    const pedal = this.driving ? this.pedal : 0;
    return { gear, brake, ...(drive ? {drive} : {}), ...(pedal ? {pedal} : {}), ...(hook ? {hook} : {}), ...(catapult ? {catapult} : {}),
      ...(selection === undefined ? {} : { selection }), ...(aimMode ? { aimMode } : {}), ...(radarMode ? { radarMode } : {}) };
  }

  // Camera-only input after a loss. Sampling here cannot move the
  // virtual stick, throttle, gear or any flight controls.
  inspectionControls() {
    const pad = this.scheme === "gamepad" ? this.gamepad() : undefined;
    const axis = (i: number) => padCurve(pad?.axes[i] ?? 0,this.settings.gamepadDeadzone);
    const button = (i: number) => pad?.buttons[i]?.value ?? 0;
    return {
      horizontal: clamp(this.keyAxis(["ArrowRight","ArrowLeft"]) + axis(2),-1,1),
      vertical: clamp(this.keyAxis(["ArrowDown","ArrowUp"]) + axis(3),-1,1),
      zoom: clamp(this.keyAxis(["Minus","Equal"]) + button(6) - button(7),-1,1),
      start: !!pad?.buttons[9]?.pressed,
    };
  }

  reset(throttle = .85): void {
    this.releaseControls();
    this.throttle = throttle;
    this.airPrimary = "gun";
    this.missileType = 0;
  }

  releaseControls(): void {
    this.keys.clear();
    this.flapPadReady = false;
    this.flapStep = undefined;
    this.gearQueued = this.hookQueued = this.catapultQueued = false;
    this.pendingFire = this.pendingSecondary = this.pendingFlare = this.pendingChaff = this.pendingJettison = false;
    this.primaryHeld = this.waitForRelease = this.chaffArmed = false;
    this.selection = undefined;
    this.radarModeQueued = false;
    this.driveQueued = false;
    this.pedal = 0;
    this.command.x = this.command.y = this.command.rudder = 0;
    this.releaseTouch();
    this.stopMouse();
    this.viewDelta.orbitX = 0;
    this.viewDelta.orbitY = 0;
    this.viewDelta.zoom = 0;
  }

  consumeViewDelta(): { orbitX: number; orbitY: number; zoom: number } {
    const delta = { ...this.viewDelta };
    this.viewDelta.orbitX = 0;
    this.viewDelta.orbitY = 0;
    this.viewDelta.zoom = 0;
    return delta;
  }

  get isOrbiting(): boolean {
    return this.orbiting || this.keys.has(this.settings.bindings.look);
  }

  private gamepad(): Gamepad | undefined {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return undefined;
    const pads = navigator.getGamepads();
    if (this.padIndex !== undefined) {
      const known = pads[this.padIndex];
      if (known?.connected) return known;
      this.padIndex = undefined;
    }
    for (const pad of pads) {
      if (pad?.connected) {
        this.padIndex = pad.index;
        return pad;
      }
    }
    return undefined;
  }

  private keyAxis(pair: readonly [string, string]): number {
    return (this.keys.has(pair[0]) ? 1 : 0) - (this.keys.has(pair[1]) ? 1 : 0);
  }

  /** Which missile type the pickle fires, in load order, while missiles are the primary. */
  missileType = 0;

  blackedOut = false;

  sample(dt: number, missiles?: number, missileTypes = 1): ControlInput {
    // Online rooms keep ticking behind the menu. Never forward inputs
    // from menu navigation to the aircraft.
    if (!this.active || this.blackedOut) {
      return { pitch:0, roll:0, yaw:0, throttle:this.throttle, fire:false, missile:false, flare:false, chaff:false };
    }
    const pad = this.scheme === "gamepad" ? this.gamepad() : undefined;
    const deadzone = this.settings.gamepadDeadzone;
    const key = this.settings.bindings;

    // A key overrides its own axis, without cancelling or adding to the
    // mouse. Releasing it restores exactly the same analogue deflection.
    const keyTravel = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? .25 : 1;
    let pitch = keyTravel * this.keyAxis([key.noseUp, key.noseDown]);
    let roll = keyTravel * this.keyAxis([key.right, key.left]);
    let yaw = keyTravel * this.keyAxis([key.yawRight, key.yawLeft]);
    let throttleRate = this.keyAxis([key.powerUp, key.powerDown]);
    let fire = this.pendingFire || this.keys.has(key.primary);
    let missile = this.pendingSecondary;
    let flare = this.pendingFlare || this.keys.has(key.flare);
    let chaff = this.pendingChaff || this.keys.has(key.chaff);
    let jettison = this.pendingJettison || this.keys.has(key.jettison);
    let padTrim = 0;
    this.pendingFire = this.pendingSecondary = this.pendingFlare = this.pendingChaff = this.pendingJettison = false;

    if (this.scheme === "desktop") {
      if (!this.keys.has(key.noseUp) && !this.keys.has(key.noseDown)) pitch = this.stick.y;
      if (!this.keys.has(key.left) && !this.keys.has(key.right)) roll = this.stick.x;
      fire ||= this.mouseFiring;
    }

    if (this.scheme === "touch") {
      pitch += this.settings.invertTouchPitch ? -this.stick.y : this.stick.y;
      roll += this.stick.x;
      yaw += Number(this.held.has("right")) - Number(this.held.has("left"));
      fire ||= this.held.has("fire");
      missile ||= this.held.has("missile");
      flare ||= this.held.has("flare");
      chaff ||= this.held.has("chaff");
    }

    if (pad) {
      const axis = (index: number) => padCurve(pad.axes[index] ?? 0, deadzone);
      roll += axis(2);
      pitch += axis(3);
      yaw += axis(0);
      // Require a deliberate vertical flick from centre. Rolling around
      // the gate during a rudder input must never move the flap switch.
      const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
      if (Math.hypot(x,y) < .22) this.flapPadReady = true;
      else if (Math.abs(x) > .27) this.flapPadReady = false;
      else if (this.flapPadReady && Math.abs(y) > .85) {
        this.flapStep = y > 0 ? 1 : -1;
        this.flapPadReady = false;
      }
      const trigger = (index: number) => pad.buttons[index]?.value ?? 0;
      throttleRate += trigger(7) - trigger(6);
      if (!pad.buttons[0]?.pressed) this.acceptHeld = false;
      if (!pad.buttons[1]?.pressed) this.backHeld = false;
      fire ||= !!pad.buttons[5]?.pressed || (!this.acceptHeld && !this.offering && !!pad.buttons[0]?.pressed);
      flare ||= !this.backHeld && !!pad.buttons[1]?.pressed;
      const shift = !!pad.buttons[4]?.pressed;
      const hatUp = !!pad.buttons[12]?.pressed, hatDown = !!pad.buttons[13]?.pressed;
      if (shift && !this.chaffPadHeld) this.chaffArmed = true;
      if (shift && (hatUp || hatDown)) {
        padTrim = Number(hatDown) - Number(hatUp);
        this.chaffArmed = false;
      }
      const drive = shift && !!pad.buttons[15]?.pressed;
      if (drive) {
        if (!this.drivePadHeld) this.driveQueued = true;
        this.chaffArmed = false;
      }
      this.drivePadHeld = drive;
      chaff ||= !shift && this.chaffArmed;
      if (!shift) this.chaffArmed = false;
      this.chaffPadHeld = shift;
      if (!hatDown) this.jettisonPadHeld = false;
      else if (shift) this.jettisonPadHeld = true;
      jettison ||= !this.jettisonPadHeld && hatDown;
      this.stick.x = clamp(axis(2), -1, 1);
      this.stick.y = clamp(axis(3), -1, 1);
    }

    if (missiles !== undefined) {
      const previous = this.airPrimary;
      const select = this.takeSelection(pad);
      if (select === "safe") this.airPrimary = "safe";
      else if (select === 0) this.airPrimary = "gun";
      else if (!missiles) {
        if (select === "next") this.airPrimary = this.airPrimary === "safe" ? "gun" : "safe";
        else if (this.airPrimary === "missile") this.airPrimary = "gun";
      } else if (typeof select === "number") {
        this.airPrimary = "missile";
        this.missileType = Math.min(select, missileTypes) - 1;
      } else if (select === "next") {
        if (this.airPrimary === "safe") {
          this.airPrimary = "gun";
        } else if (this.airPrimary === "gun") {
          this.airPrimary = "missile";
          this.missileType = 0;
        } else if (this.missileType + 1 < missileTypes) {
          this.missileType++;
        } else {
          this.airPrimary = "safe";
          this.missileType = 0;
        }
      }
      if (!fire) this.waitForRelease = false;
      else if (this.primaryHeld && this.airPrimary !== previous) this.waitForRelease = true;
      this.primaryHeld = fire;
      if (this.waitForRelease) fire = false;
      if (this.airPrimary === "missile") {
        missile ||= fire;
        fire = false;
      } else if (this.airPrimary === "safe") {
        fire = missile = false;
      }
    }
    this.pedal = clamp(throttleRate, -1, 1);
    if (!this.driving) this.throttle = clamp(this.throttle + throttleRate * dt * 0.4, 0, 1);

    const radarMode = missiles !== undefined ? this.takeRadarMode(pad) : false;
    const trim = this.keyAxis([key.trimUp, key.trimDown])
      + Number(this.held.has("trimUp")) - Number(this.held.has("trimDown")) + padTrim || this.trimTap;
    this.trimTap = 0;
    const controls: ControlInput = {
      pitch: clamp(pitch, -1, 1),
      roll: clamp(roll, -1, 1),
      yaw: clamp(yaw, -1, 1),
      throttle: this.throttle,
      airbrake: this.brakePressed(pad),
      ...(this.flapStep ? {flapStep:this.flapStep} : {}),
      ...(trim ? {pitchTrim:trim > 0 ? 1 as const : -1 as const} : {}),
      fire,
      missile,
      flare,
      chaff,
      ...(radarMode ? { radarMode } : {}),
      ...(missiles !== undefined && missileTypes > 1 ? { missileType: this.missileType } : {}),
      ...(jettison ? { jettison } : {}),
    };
    this.flapStep = undefined;
    this.command.x = controls.roll;
    this.command.y = controls.pitch;
    this.command.rudder = controls.yaw;
    return controls;
  }
}
