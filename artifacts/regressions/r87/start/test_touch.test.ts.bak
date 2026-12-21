import { CameraTouches } from "../src/ui/input/cameraTouches";

import { describe, expect, it } from "vitest";
import { HANDLE_RADIUS, STICK_TRAVEL, stickGrip, stickPosition, throttlePosition } from "../src/ui/input/touch";

describe("touch flight controls", () => {
  it("keeps the stick quiet near centre and reaches full travel in every direction", () => {
    for (const diameter of [108, 120, 132.6, 156]) {
      expect(stickPosition(0, 0, diameter)).toEqual({ x: 0, y: 0, left: 0, top: 0 });
      const travel = diameter * .34;
      for (let degree = 0; degree < 360; degree++) {
        const dx = Math.cos(degree * Math.PI / 180), dy = Math.sin(degree * Math.PI / 180);
        let last = 0;
        for (let i = 0; i <= 125; i++) {
          const r = travel * i / 100;
          const { x, y, left, top } = stickPosition(r * dx, r * dy, diameter);
          const magnitude = Math.hypot(x, y);
          if (Math.abs(Math.hypot(left, top) - Math.min(travel, r)) > 1e-11 ||
            magnitude + 1e-12 < last || magnitude > 1 + 1e-12 || Math.abs(y*dx-x*dy) > 1e-12 ||
            (i <= 8 && magnitude > 1e-12) || (i >= 100 && magnitude < 1-1e-12)) {
            throw new Error(JSON.stringify({diameter,degree,r,magnitude,last}));
          }
          last = magnitude;
        }
      }
    }
  });

  it("picks up the whole knob without a jump and keeps direct presses monotone to the rim", () => {
    for (const diameter of [108, 132.6, 156]) {
      const radius = diameter * HANDLE_RADIUS, travel = diameter * STICK_TRAVEL;
      for (let angle=0; angle<360; angle++) {
        const dx = Math.cos(angle*Math.PI/180), dy = Math.sin(angle*Math.PI/180);
        let previous = 0;
        for (let k=0; k<=100; k++) {
          const d=diameter*k/200;
          const grip = stickGrip(dx*d, dy*d, diameter);
          const first = stickPosition(dx*d-grip.x, dy*d-grip.y, diameter);
          const amount = Math.hypot(first.x, first.y);
          const far = stickPosition(dx*diameter/2-grip.x, dy*diameter/2-grip.y, diameter);
          if (Math.hypot(grip.x,grip.y)>radius+1e-10 || amount+1e-10<previous ||
            (d<=radius && amount>1e-10) || (d>=travel && amount<1-1e-10) ||
            Math.hypot(far.x, far.y)<1-1e-10) {
            throw new Error(JSON.stringify({diameter,angle,d,grip,first,far}));
          }
          previous=amount;
        }
      }
    }
  });

  it("keeps one anchor through repeated fine adjustments and a full reversal", () => {
    const diameter=140;
    for (const [x,y] of [[0,17],[18,0],[-12,15],[14,-13]] as const) {
      const grip=stickGrip(x,y,diameter);
      for (const delta of [0,1,-3,5,17,38,80,12,-1,-26,-75,0]) {
        const motion=stickPosition(x-grip.x, y+delta-grip.y, diameter);
        expect(motion).toEqual(stickPosition(0,delta,diameter));
      }
    }
  });

  it("preserves throttle on grab, tracks the drag and saturates at both ends", () => {
    for (const height of [108, 132.6, 156]) {
      for (let percent = 0; percent <= 100; percent++) {
        const power = percent / 100;
        const y = 16 + (height - 32) * power;
        for (const offset of [-15, -3, 0, 7, 15]) {
          const touch = throttlePosition(y + offset, height, power);
          expect(touch.value).toBeCloseTo(power, 12);
          const move = (v: number) => throttlePosition(v + offset, height, power, touch.offset).value;
          expect(move(height / 2)).toBeCloseTo(.5, 12);
          expect(move(height + 60)).toBe(1);
          expect(move(-60)).toBe(0);
        }
      }
      expect(throttlePosition(16, height, 1).value).toBe(0);
      expect(throttlePosition(height-16, height, 0).value).toBe(1);
    }
  });
});

describe("camera touches", () => {
  it("tracks a pinch regardless of contact order and releases without a camera jump", () => {
    for (const reverse of [true, false]) for (const lift of [3,4]) {
      const gesture = new CameraTouches();
      const points = new Map([[3, {x: -50, y: 20}], [4, {x: 50, y: 20}]]);
      for (const [id,p] of points) expect(gesture.start(id,p,0)).toBe(true);
      expect(gesture.start(5,{x:8,y:0},60)).toBe(false);
      let product = 1;
      for (let i = 1; i <= 200; i++) {
        const x = Math.cos(i/30)*70, y = Math.sin(i/30)*70;
        points.set(3,{x,y});
        points.set(4,{x:-x,y:-y});
        for (const id of reverse ? [4,3] : [3,4]) {
          const {zoom} = gesture.move(id,points.get(id)!)!;
          product *= zoom!;
          expect(Number.isFinite(product)).toBe(true);
        }
        expect(product).toBeCloseTo(100/140,10);
      }
      expect(gesture.end(lift,500,true)).toBeUndefined();
      expect(gesture.move(7-lift,{x:0,y:0})).toBeUndefined();
      expect(gesture.end(7-lift,520,true)).toBe("release");
      expect(gesture.end(7-lift,521,false)).toBeUndefined();
    }
  });

  it("accepts taps, drags and cancellations without stealing an unrelated finger", () => {
    const gesture = new CameraTouches();
    const origin = {x:25,y:75};
    gesture.start(3,origin,0,true);
    expect(gesture.end(1,1,true)).toBeUndefined();
    expect(gesture.move(3,{x:27,y:73})).toBeUndefined();
    expect(gesture.end(3,90,true)).toBe("cycle");
    gesture.start(4,origin,95,true);
    expect(gesture.move(4,{x:50,y:85})).toEqual({dx:25,dy:10});
    expect(gesture.move(4,{x:52,y:83})).toEqual({dx:2,dy:-2});
    expect(gesture.end(4,100,true)).toBe("release");
    gesture.start(7,origin,120,true);
    gesture.cancel();
    expect(gesture.end(7,135,true)).toBeUndefined();
    const tap = (ms: number, p=origin, duration=40) => {
      gesture.start(1,p,ms);
      return gesture.end(1,ms+duration,true);
    };
    expect(tap(200)).toBe("release");
    expect(tap(340)).toBe("reset");
    expect(tap(450)).toBe("release");
    expect(tap(900)).toBe("release");
    expect(tap(1000,{x:125,y:75})).toBe("release");
    expect(tap(1100,{x:125,y:75},360)).toBe("release");
    expect(tap(1500,{x:125,y:75})).toBe("release");
  });
});
