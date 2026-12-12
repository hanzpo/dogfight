import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSortie, refreshObjectives, stepSortie } from "../src/sim/sortie";
import { equip, type Payload } from "../src/sim/loadout";
import { forwardView, leadLayout, leader, missionCue, visibleMark } from "../src/ui/cueLayout";
import { applyHudStyle, HUD_STYLES } from "../src/ui/hudStyles";
import { AIRFRAME_IDS } from "../src/sim/airframes";

describe("screen-space cue layout", () => {
  it("clips the entire ring for every display size and rejects invalid projections", () => {
    for (const [width,height] of [[320,568],[568,320],[844,390],[390,844],[1200,780],[2560,1080]] as const) {
      for (const margin of [2,15,17,24]) {
        const centre = visibleMark({x:.5,y:.5,behind:false},width,height,margin);
        expect(centre).toEqual({x:width/2,y:height/2});
        for (const x of [NaN,Infinity,-Infinity,-1,0,1,2,(margin-.1)/width,1-(margin-.1)/width]) {
          expect(visibleMark({x,y:.5,behind:false},width,height,margin)).toBeUndefined();
        }
        expect(visibleMark({x:.5,y:.5,behind:true},width,height,margin)).toBeUndefined();
      }
    }
    expect(["chase","cockpit","arena","track","free"].filter(v => forwardView(v as Parameters<typeof forwardView>[0]))).toEqual(["chase","cockpit"]);
  });

  it("never draws the connector over either symbol or emits a degenerate segment", () => {
    const a={x:500,y:500};
    expect(leadLayout(a,a,12)).toBeUndefined();
    expect(leader(a,a,8,17)).toBe("");
    for (let i=0;i<360;i++) {
      const b={x:a.x+200*Math.cos(i*Math.PI/180),y:a.y+200*Math.sin(i*Math.PI/180)};
      const layout=leadLayout(a,b,25)!;
      const [x,y,xx,yy]=layout.path.slice(1).split(/[ L]/).map(Number) as [number,number,number,number];
      expect(Math.max(Math.abs(x-a.x),Math.abs(y-a.y))).toBeGreaterThan(25);
      expect(Math.hypot(xx-b.x,yy-b.y)).toBeCloseTo(12,0);
      expect(layout.centre).not.toContain("NaN");
    }
  });

  it("keeps one green across aircraft, altitude, climb rate and mode", () => {
    const css = ["style","flight","hangar"].map(sheet => readFileSync("src/"+sheet+".css","utf8")).join("\n");
    expect(css.match(/--hud\s*:[^;]+/g)).toEqual(["--hud: #008828"]);
    expect(css).not.toMatch(/data-(?:down|low)\]|--hud-dim/);
    // Apply all profiles twice to a reused layer. Only the glyphs and
    // layout should change, with no inline colour override on any switch.
    const overrides: string[] = [];
    const layer = {
      dataset: {},
      style: { setProperty(name: string) { overrides.push(name); } },
      querySelector: () => null,
    } as unknown as SVGSVGElement;
    for (const id of [...AIRFRAME_IDS,...AIRFRAME_IDS]) {
      expect(applyHudStyle(layer,id)).toBe(HUD_STYLES[id]);
      expect(layer.dataset.jet).toBe(id);
      expect(layer.dataset.readout).toBe(HUD_STYLES[id].readout);
    }
    expect(overrides).toEqual([]);
  });
});

describe("mission symbols", () => {
  it("shows the same waypoint on every selection and never implies a hit", () => {
    const state=createSortie("su27s");
    const {sortie:s, aircraft} = state;
    const jet = aircraft[0]!;
    jet.position.set(0,2000,0);
    jet.orientation.identity();
    jet.velocity.set(0,0,170);
    Object.assign(s,{phase:"flight",weightOnWheels:false,gearDown:false,gearTicks:0});
    s.vehicles = [
      {kind:"AAA",x:0,y:2000,z:-50,startZ:-50},
      {kind:"AAA",x:0,y:2000,z:3000,startZ:3000},
    ];
    for (const item of ["bomb","rockets","beacon","empty"] as Payload[]) {
      s.stores=equip({left:item,right:"empty"});
      s.stores.selected=item==="empty" ? 0 : 1;
      refreshObjectives(s,jet);
      expect(s.focus).toBe(1);
      expect(missionCue(s)).toBe("waypoint");
      stepSortie(state,{pitch:0,roll:0,yaw:0,throttle:0,fire:true},{gear:false,brake:false});
      expect(s.vehicles.some(v => v.cleared !== undefined)).toBe(false);
    }
    s.freeFlight = {home:true,rings:0,hits:0};
    refreshObjectives(s,jet);
    expect(missionCue(s)).toBe("runway");
  });
});
