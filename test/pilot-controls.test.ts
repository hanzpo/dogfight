import { describe, it, expect, vi } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CameraDirector } from "../src/viewer/cameras";
import type { ViewerAircraft } from "../src/viewer/types";
import { ACTIONS, DEFAULT_KEYS, readBindings, rebind } from "../src/ui/input/bindings";
import { DEFAULT_SETTINGS, loadSettings, PilotInput } from "../src/ui/input/pilot-input";
import { flightBindings } from "../src/ui/components/IntroModal";
import { readSetup, SCHEMES, setupFromSearch, setupToSearch } from "../src/ui/setup";

function desktop() {
  return new PilotInput({ ...DEFAULT_SETTINGS, mousePixelsForFullDeflection: 200 });
}
const dt = 1/120;

describe("touch preferences", () => {
  it("migrates older settings and checks saved types before enabling a new direction", () => {
    const read = (data: unknown) => {
      vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(data) });
      return loadSettings();
    };
    try {
      for (const stored of [{}, null, { touchStickSide: "starboard", invertTouchPitch: "false" }]) {
        expect(read(stored)).toMatchObject({ touchStickSide: "left", invertTouchPitch: false });
      }
      const settings = { touchStickSide: "right", invertTouchPitch: true, mousePixelsForFullDeflection: 160 };
      expect(read(settings)).toMatchObject(settings);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("mirrors the controls without swapping rudder or roll, and inverts only touch pitch", () => {
    for (const touchStickSide of ["left", "right"] as const) {
      for (const invertTouchPitch of [true, false]) {
        const settings = { ...DEFAULT_SETTINGS, touchStickSide, invertTouchPitch, invertMousePitch: !invertTouchPitch };
        const input = new PilotInput(settings);
        input.scheme = "touch";
        input.setTouchAction("right", true);
        for (const x of [-.6, 0, .6]) for (const y of [-.8, 0, .8]) {
          input.setTouchStick(x, y);
          const value = input.sample(dt);
          expect(value.pitch).toBeCloseTo(invertTouchPitch ? -y : y);
          expect(value.roll).toBeCloseTo(x);
          expect(value.yaw).toBe(1);
        }
        const [hint] = flightBindings({ scheme: "touch", weapons: "guns", settings });
        expect(hint!.keys).toEqual([touchStickSide === "right" ? "Right stick" : "Left stick"]);
        expect(hint!.action).toContain(invertTouchPitch ? "Drag up" : "Drag down");
        const desktopInput = new PilotInput(settings);
        desktopInput.setMousePosition(500, 500 + settings.mousePixelsForFullDeflection, 1000, 1000);
        expect(desktopInput.sample(dt).pitch).toBe(settings.invertMousePitch ? -1 : 1);
      }
    }
  });
});

describe("combined desktop controls", () => {
  it("uses W/S for power and A/D for yaw without disturbing the mouse stick", () => {
    const input = desktop();
    input.setMousePosition(440,240,800,600);
    input.setKey("KeyW",true);
    input.setKey("KeyA",true);
    expect(input.sample(.25)).toMatchObject({throttle:.95,yaw:-1,pitch:-.3,roll:.2});
    input.setKey("KeyW",false);
    input.setKey("KeyA",false);
    input.setKey("KeyS",true);
    input.setKey("KeyD",true);
    expect(input.sample(.25)).toMatchObject({throttle:.85,yaw:1,pitch:-.3,roll:.2});
    input.setKey("ArrowDown",true);
    input.setKey("ArrowLeft",true);
    expect(input.sample(0)).toMatchObject({pitch:1,roll:-1,yaw:1});
  });

  it("keeps a short F/R press through one sample, ignoring repeats and released controls", () => {
    const input = desktop();
    input.setKey("KeyF",true);
    input.setKey("KeyF",false);
    expect(input.sample(dt)).toMatchObject({flapStep:1,throttle:.85});
    expect(input.sample(dt).flapStep).toBeUndefined();
    input.setKey("KeyR",true);
    expect(input.sample(dt)).toMatchObject({flapStep:-1,throttle:.85});
    input.setKey("KeyR",true);
    expect(input.sample(dt).flapStep).toBeUndefined();
    input.setKey("KeyF",true);
    input.releaseControls();
    expect(input.sample(dt).flapStep).toBeUndefined();
  });

  it("steps flaps once per vertical flick without moving them during rudder sweeps", () => {
    const input = desktop();
    input.scheme = "gamepad";
    const axes = [0,0,0,0];
    vi.stubGlobal("navigator",{getGamepads:()=>[{axes,buttons:[],connected:true,index:0}]});
    const flick = (x:number,y:number) => {
      axes[0]=x;
      axes[1]=y;
      return input.sample(dt).flapStep;
    };
    try {
      expect(flick(0,1)).toBeUndefined();
      flick(0,0);
      expect(flick(0,1)).toBe(1);
      expect(flick(0,1)).toBeUndefined();
      flick(0,0);
      flick(1,0);
      expect(flick(.08,-.98)).toBeUndefined();
      flick(0,0);
      expect(flick(.08,-.98)).toBe(-1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("resets pre-flap keyboard layouts once, then retains new bindings", () => {
    const {flapDown,flapUp,...old} = DEFAULT_KEYS;
    expect(readBindings({...old,noseDown:"KeyW",powerUp:"KeyR",gear:"KeyJ"})).toEqual(DEFAULT_KEYS);
    const next = rebind(DEFAULT_KEYS,"flapDown",flapUp);
    expect(next.flapUp).toBe(flapDown);
    expect(readBindings(next)).toEqual(next);
  });

  it("offers one desktop choice and accepts existing saved setups and URLs", () => {
    expect(SCHEMES.map(item => item.value)).toEqual(["desktop", "gamepad", "touch"]);
    for (const scheme of ["keyboard","mouse","desktop"]) {
      expect(readSetup({scheme}).scheme).toBe("desktop");
      expect(setupFromSearch("?controls=" + scheme).scheme).toBe("desktop");
      expect(setupToSearch(readSetup({scheme}))).toContain("controls=desktop");
    }
  });

  it("replaces just the keyed axis, even with the mouse fully opposite", () => {
    const input = desktop();
    input.setMousePosition(100, 370, 800, 600);
    input.setKey(DEFAULT_KEYS.right, true);
    input.setKey(DEFAULT_KEYS.powerUp, true);
    input.setKey(DEFAULT_KEYS.yawLeft, true);
    input.setKey("ShiftLeft", true);
    const sample = input.sample(.25);
    expect(sample).toMatchObject({roll:.25, yaw:-.25, throttle:.95});
    expect(sample.pitch).toBeCloseTo(.35);
    input.setKey(DEFAULT_KEYS.left, true);
    expect(input.sample(0).roll).toBe(0);
    input.setKey(DEFAULT_KEYS.right, false);
    input.setKey(DEFAULT_KEYS.left, false);
    expect(input.sample(0).roll).toBe(-1);
    input.setKey("KeyZ", true);
    expect(input.sample(0)).toMatchObject({roll:0, pitch:0, throttle:.95});
  });

  it("restores the analogue stick after a map edit without replaying buttons or keys", () => {
    const input = desktop();
    input.setMousePosition(300, 350, 800, 600);
    const before = input.sample(0);
    input.setKey(DEFAULT_KEYS.right,true);
    input.setKey("Space",true);
    input.setKey("KeyG",true);
    const saved = input.saveMapStick();
    input.setFlightActive(false);
    input.restoreMapStick(saved);
    input.setFlightActive(true);
    expect(input.sample(0)).toEqual(before);
    expect(input.groundControls().gear).toBe(false);
    input.scheme="touch";
    input.setTouchStick(.1,.3);
    input.restoreMapStick(saved);
    expect(input.sample(0)).toMatchObject({pitch:.3,roll:.1});
    expect(input.saveMapStick()).toBeUndefined();
  });

  it("keeps stick and camera independent through combinations of look buttons", () => {
    const input = desktop();
    input.setMousePosition(500, 250, 800, 600);
    const original = input.sample(0);
    input.setLooking(true);
    input.moveView(145, 33);
    input.setKey("KeyL", true);
    input.setLooking(false);
    input.moveView(22, -86);
    input.setMousePosition(777, 545, 800, 600);
    expect(input.sample(1)).toEqual(original);
    expect(input.consumeViewDelta()).toEqual({orbitX:167, orbitY:-53, zoom:0});
    expect(input.consumeViewDelta()).toEqual({orbitX:0, orbitY:0, zoom:0});
    input.setKey(DEFAULT_KEYS.noseDown, true);
    expect(input.sample(1)).toMatchObject({pitch:-1, roll:original.roll});
    input.setKey(DEFAULT_KEYS.noseDown, false);
    input.setKey("KeyL", false);
    expect(input.sample(0)).toEqual(original);
    input.setMousePosition(450, 300, 800, 600);
    expect(input.sample(0)).toMatchObject({pitch:0, roll:.25});
    input.setLooking(true);
    input.releaseControls();
    expect(input.isOrbiting).toBe(false);
    expect(input.sample(dt)).toMatchObject({roll:0,pitch:0});
  });

  it("holds the same absolute deflection at every frame rate, ignoring non-finite events", () => {
    const results = [30,60,120,240].map(hz => {
      const p = desktop();
      p.settings.invertMousePitch = true;
      p.setMousePosition(450, 400, 800, 600);
      p.setMousePosition(NaN, Infinity, 800, 600);
      expect(p.sample(0)).toMatchObject({pitch:-.5, roll:.25});
      for (let i=0; i<hz; i++) p.sample(1/hz);
      return p.sample(0);
    });
    for (const controls of results) {
      expect(controls.pitch).toBe(-.5);
      expect(controls.roll).toBe(.25);
    }
  });

  it("uses screen centre as an invariant origin after clipping, resizing and centring", () => {
    const input = desktop();
    for (const [w,h] of [[1920,1080], [375,235], [301,721], [800,600]] as const) {
      const point = (x: number, y: number) => {
        input.setMousePosition(x,y,w,h);
        return input.sample(dt);
      };
      for (const round of [Math.floor, Math.ceil]) {
        expect(point(0,0)).toMatchObject({pitch:-1,roll:-1});
        expect(point(w-1,h-1)).toMatchObject({pitch:1,roll:1});
        expect(point(round(w/2),round(h/2))).toMatchObject({pitch:0,roll:0});
      }
      const a = point(w/2+40,h/2-30);
      point(0,h-1);
      input.centreStick();
      expect(input.sample(dt)).toMatchObject({roll:0,pitch:0});
      expect(point(w/2+40,h/2-30)).toEqual(a);
      expect(point(w/2+40,h/2-30)).toEqual(a);
    }
  });

  it("keeps short presses for one tick and releases everything when interrupted", () => {
    const input = desktop();
    for (const code of ["KeyG","KeyX","KeyC","Space","Digit3"]) {
      input.setKey(code,true);
      input.setKey(code,false);
    }
    expect(input.sample(dt)).toMatchObject({fire:true, missile:false, flare:true});
    expect(input.groundControls()).toMatchObject({gear:true, selection:2});
    expect(input.sample(dt)).toMatchObject({fire:false, missile:false, flare:false});
    expect(input.groundControls()).toEqual({gear:false,brake:false});
    input.setKey("KeyG", true);
    input.setKey("Space", true);
    input.setFlightActive(false);
    expect(input.sample(dt).fire).toBe(false);
    expect(input.groundControls().gear).toBe(false);
  });

  it("preserves the selected primary and never transfers a held trigger on depletion", () => {
    const input = desktop();
    input.setKey("KeyT",true);
    input.setKey("Space",true);
    expect(input.sample(dt,1)).toMatchObject({missile:true, fire:false});
    expect(input.airPrimary).toBe("missile");
    expect(input.sample(dt,0)).toMatchObject({missile:false,fire:false});
    expect(input.airPrimary).toBe("gun");
    input.setKey("Space",false);
    input.sample(dt,0);
    input.setKey("Space",true);
    expect(input.sample(dt,0).fire).toBe(true);
  });

  it("supports every pairwise key swap, including persistence, without losing an action", () => {
    for (const a of ACTIONS) for (const b of ACTIONS) {
      const next = rebind(DEFAULT_KEYS, a, DEFAULT_KEYS[b]);
      expect(next[a]).toBe(DEFAULT_KEYS[b]);
      expect(next[b]).toBe(DEFAULT_KEYS[a]);
      expect(new Set(Object.values(next)).size).toBe(ACTIONS.length);
      expect(readBindings(next)).toEqual(next);
    }
    expect(readBindings({noseUp:"Escape",noseDown:"KeyM",gear:100,look:"KeyV",centRE:"KeyS"})).toEqual(DEFAULT_KEYS);
    const input = desktop();
    input.settings.bindings = rebind(DEFAULT_KEYS,"gear","KeyU");
    input.setKey("KeyG",true);
    expect(input.groundControls().gear).toBe(false);
    input.setKey("KeyU",true);
    expect(input.groundControls().gear).toBe(true);
    const help = flightBindings({scheme:"desktop", settings:input.settings, weapons:"guns", sortie:true});
    expect(help.find(row => row.action === "Landing gear")?.keys).toEqual(["U"]);
  });
});

describe("flight help", () => {
  it("offers jettison in a duel only when the load carries something to drop", () => {
    const settings = desktop().settings;
    const jettison = (aircraft: "f16c" | "su27s", weapons: "fox2" | "full") =>
      flightBindings({ scheme: "desktop", settings, aircraft, weapons }).some(row => row.keys.includes("J"));
    expect(jettison("f16c", "full")).toBe(true);
    expect(jettison("su27s", "full")).toBe(false);
    expect(jettison("f16c", "fox2")).toBe(false);
  });
});

describe("temporary camera offsets", () => {
  const subject: ViewerAircraft = {
    id:"blue-1",team:"blue",airframe:"f16c",alive:true,
    position:[0,6000,0],orientation:[0,0,0,1],
  };
  for (const view of ["cockpit","chase","arena","track"] as const) {
    it(view + " returns to its exact framing after looking around", () => {
      const camera = new PerspectiveCamera(55, 16/9, .3, 400000);
      const controls = new OrbitControls(camera);
      const director = new CameraDirector(camera, controls, () => 0);
      director.setView(view);
      director.setMouseSteering(true);
      director.zoomBy(.7);
      const centre = new Vector3(...subject.position);
      const other = new Vector3(110,6100,1500);
      director.update(subject, centre, other);
      const home = camera.position.clone();
      const straight = camera.quaternion.clone();
      const fov = camera.fov;
      for (const [x, y] of [[100,0],[-90,45],[628,0],[-4000,-6000],[10,4000]] as const) {
        director.holdLook(true, x, y);
        director.update(subject, centre, other);
        expect(camera.quaternion.angleTo(straight)).toBeGreaterThan(.01);
        expect(camera.quaternion.length()).toBeCloseTo(1,12);
        if (view === "cockpit") expect(camera.position.equals(home)).toBe(true);
        else expect(camera.position.distanceTo(centre)).toBeCloseTo(home.distanceTo(centre),8);
        director.holdLook(false);
        director.update(subject, centre, other);
        expect(camera.position.distanceTo(home)).toBeLessThan(1e-8);
        expect(camera.quaternion.angleTo(straight)).toBeLessThan(1e-6);
        expect(camera.fov).toBe(fov);
        expect(director.mode).toBe(view);
      }
      expect(subject.orientation).toEqual([0,0,0,1]);
    });
  }
});
