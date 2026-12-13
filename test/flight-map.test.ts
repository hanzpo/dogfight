import { WORLD } from "../src/sim/world";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BASE, HANGAR, RAMP, fieldElevation } from "../src/sim/airfield";
import { MAX_MARKERS, PLACEMENT_RADIUS, readLayout, type Placement } from "../src/sim/practice";
import { sampledElevation, TERRAIN_GRID_STEP_M } from "../src/sim/terrain";
import { createFreeFlight } from "../src/sim/sortie";
import {
  AIRPORT_VIEW, centreOnPlane, chartElevation, chartLabels, chartStep, drawRelief, FIELD_VIEW, frameAll, frameChart, MAX_SPAN, MIN_SPAN, pinchChart,
  onChart, scale, scaleBar, worldPoint, zoomChart,
} from "../src/ui/flightChart";
import { mapEdit, startDraft } from "../src/ui/mapDraft";
import { loadPracticeLayout, savePracticeLayout } from "../src/ui/practiceLayout";
import { FlightMap } from "../src/ui/components/FlightMap";
import { flightBindings } from "../src/ui/components/IntroModal";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { rebind } from "../src/ui/input/bindings";

const balloon:Placement={id:1,kind:"Balloon",x:BASE.x,z:BASE.z-4500,height:400};
const sizes=[[320,568],[568,320],[375,812],[844,390],[1300,880],[2560,1080]] as const;

describe("flight chart",()=>{
  it("agrees with both triangles in every cell that intersects the placement area",()=>{
    let largest=0, checked=0;
    const delta=TERRAIN_GRID_STEP_M;
    for (let i=-152;i<152;i++) for (let j=-152;j<152;j++) {
      for (const fraction of [.23,.76]) {
        const x=(i+fraction)*delta, z=(j+fraction)*delta;
        if (Math.hypot(x-BASE.x,z-BASE.z)>PLACEMENT_RADIUS+2*delta) continue;
        largest=Math.max(largest,Math.abs(chartElevation({x,z})-sampledElevation(x,z,fieldElevation)));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(90000);
    expect(largest).toBeLessThan(1e-8);
  });

  it("maps a click to the same world position after zoom, on both sides of the runway",()=>{
    for (const [width,height] of sizes) {
      const size={width,height};
      for (const span of [MIN_SPAN,4500,12700,MAX_SPAN]) {
        const view=frameChart(BASE,span);
        const k=scale(view,size);
        expect(chartStep(k)*k).toBeGreaterThanOrEqual(79.99);
        for (const u of [.35,.5,.69]) for (const v of [.41,.51,.63]) {
          const click={x:width*u,y:height*v};
          const world=worldPoint(view,size,click);
          for (const factor of [.8,1,1.15]) {
            const next=zoomChart(view,size,factor,click);
            const screen=onChart(next,size,world);
            expect(screen.x).toBeCloseTo(click.x,8);
            expect(screen.y).toBeCloseTo(click.y,8);
            expect(next.span).toBeGreaterThanOrEqual(MIN_SPAN);
            expect(next.span).toBeLessThanOrEqual(MAX_SPAN);
          }
        }
      }
    }
  });

  it("fits the field and extreme placements in every aspect ratio",()=>{
    const edges=Array.from({length:360},(_,i)=>({
      x:BASE.x+PLACEMENT_RADIUS*Math.cos(i*Math.PI/180),
      z:BASE.z+PLACEMENT_RADIUS*Math.sin(i*Math.PI/180),
    }));
    const view=frameAll(edges);
    for (const [width,height] of sizes) for (const point of [BASE,...edges]) {
      const p=onChart(view,{width,height},point);
      expect(p.x>0 && p.x<width && p.y>0 && p.y<height).toBe(true);
    }
  });

  it("keeps both runway ends readable at the ramp and the scale clear of the tools",()=>{
    const start={x:BASE.x+RAMP.x,z:BASE.z+RAMP.z};
    for (const [width,height] of [[184,205],[236,260],[366,582],[552,326],[740,624],...sizes] as const) {
      const size={width,height};
      const view=AIRPORT_VIEW;
      const k=scale(view,size), base=onChart(view,size,BASE), own=onChart(view,size,start);
      const {airport}=chartLabels(size,[],own,base,k);
      expect(airport.map(a=>a.text),width+"x"+height).toEqual(expect.arrayContaining(["18","36"]));
      for (const a of airport) {
        expect(a.y>base.y).toBe(a.text==="36" || Number(a.text)>4 && Number(a.text)<8);
        expect(a.x>=own.x+16 || a.x+a.width<=own.x-16 || a.y>=own.y+16 || a.y+a.height<=own.y-16).toBe(true);
      }
      for(let span=MIN_SPAN;span<=MAX_SPAN;span*=1.02) {
        const px=scale({...view,span},size),bar=scaleBar(px,width);
        if (bar*px>width-124+1e-8 || bar*px<=0) throw Error("Scale bar overlaps controls");
      }
    }
  });

  it("centres precisely on the stand, zooms to apron detail and can go closer",()=>{
    const start={x:BASE.x+RAMP.x,z:BASE.z+RAMP.z};
    const apron=centreOnPlane(start,FIELD_VIEW.span,true);
    const size={width:740,height:624};
    const k=scale(apron,size);
    const own=onChart(apron,size,start);
    expect(own).toEqual({x:370,y:312});
    const {airport}=chartLabels(size,[],own,onChart(apron,size,BASE),k);
    const sixth=airport.find(a=>a.text==="6")!;
    expect(sixth.x+sixth.width/2).toBeCloseTo(own.x+(HANGAR.x-RAMP.x)*k);
    expect(sixth.y+sixth.height/2).toBeCloseTo(own.y);
    expect(centreOnPlane(start,MIN_SPAN,true).span).toBe(MIN_SPAN);
    expect(centreOnPlane(start,FIELD_VIEW.span,false).span).toBe(FIELD_VIEW.span);
    const marker={x:sixth.x+sixth.width/2,y:own.y,id:1,index:0,selected:true};
    expect(chartLabels(size,[marker],own,onChart(apron,size,BASE),k).airport.some(a=>a.text==="6")).toBe(false);
  });

  it("pans and zooms around the midpoint between two fingers",()=>{
    for (const [width,height] of sizes) {
      const size={width,height};
      const before={x:width/2,y:height/2};
      const after={x:before.x-34,y:before.y+42};
      const pinch=pinchChart(FIELD_VIEW,size,
        {...before,x:before.x-35},{...before,x:before.x+35},
        {...after,y:after.y-70},{...after,y:after.y+70});
      expect(pinch.span).toBe(FIELD_VIEW.span/2);
      const point=onChart(pinch,size,worldPoint(FIELD_VIEW,size,before));
      expect(point.x).toBeCloseTo(after.x,9);
      expect(point.y).toBeCloseTo(after.y,9);
      expect(pinchChart(FIELD_VIEW,size,before,before,before,before)).toEqual(FIELD_VIEW);
    }
  });

  it("never overlaps a numbered label with another label or pin on a crowded map",()=>{
    for (const [width,height] of sizes) {
      const size={width,height};
      const marks=Array.from({length:MAX_MARKERS},(_,i)=>({
        id:i+1,index:i,selected:i===0,x:width/2+(i%8-4)*27,y:height/2+(Math.floor(i/8)-2)*34,
      }));
      const labels=Array.from(chartLabels(size,marks,undefined,{x:0,y:0},.01).numbers.values());
      expect(labels.length).toBeGreaterThan(0);
      labels.forEach((a,i)=>{
        for (const b of labels.slice(i+1)) {
          expect(a.x>=b.x+b.width || b.x>=a.x+a.width || a.y>=b.y+b.height || b.y>=a.y+a.height).toBe(true);
        }
        for(const b of marks) {
          const r=b.selected ? 18 : 11;
          expect(a.x>=b.x+r || b.x-r>=a.x+a.width || a.y>=b.y+r || b.y-r>=a.y+a.height).toBe(true);
        }
      });
    }
  });

  it("paints full opaque relief with a distinct land and water ramp",()=>{
    const pixels=new Uint8ClampedArray(320*200*4);
    drawRelief(pixels,320,200,FIELD_VIEW);
    let land=0, water=0;
    for(let i=0;i<pixels.length;i+=4) {
      if(pixels[i+3]!==255) throw new Error("Empty texel");
      if(pixels[i+2]!>pixels[i+1]!) water++;
      else land++;
    }
    expect(Math.min(land,water)).toBeGreaterThan(2000);
  });
});

describe("map editor",()=>{
  it("consumes the gamepad map press once and keeps map gestures separate from the aircraft",()=>{
    const pad={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
    vi.stubGlobal("navigator",{getGamepads:()=>[pad]});
    try {
      const input=new PilotInput(DEFAULT_SETTINGS);
      input.scheme="gamepad";
      input.setFlightActive(true);
      const before=input.sample(0);
      pad.buttons[14]!.pressed=true;
      expect(input.mapButton()).toBe(true);
      expect(input.mapButton()).toBe(false);
      input.setFlightActive(false);
      pad.axes[0]=1;
      pad.axes[1]=-1;
      pad.buttons[14]!.pressed=false;
      pad.buttons[7]!.value=.5;
      for (const i of [0,2,3]) pad.buttons[i]!.pressed=true;
      expect(input.mapControls()).toMatchObject({x:1,z:-1,zoom:-.5,place:true,undo:true,cycle:true,apply:false});
      pad.axes.fill(0);
      for (const b of pad.buttons) { b.value=0; b.pressed=false; }
      pad.buttons[14]!.pressed=true;
      expect(input.mapControls().apply).toBe(true);
      input.setFlightActive(true);
      expect(input.mapButton()).toBe(false);
      expect(input.sample(0)).toEqual(before);
      expect(input.groundControls()).toEqual({gear:false,brake:false});
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("can move, resize, clear and undo without mutating a loaded plan",()=>{
    const original=Object.freeze({...balloon});
    const start=startDraft([original]);
    const added=mapEdit(start,{type:"add",kind:"Ring",height:600,point:BASE});
    expect(added.selected).toBe(2);
    const resized=mapEdit(added,{type:"height",height:850});
    const moved=mapEdit(resized,{type:"move",id:2,point:{x:0,z:-2000}});
    expect(moved.points[1]).toEqual({id:2,kind:"Ring",height:850,x:0,z:-2000});
    const removed=mapEdit(moved,{type:"remove"});
    expect(removed.points).toEqual([original]);
    let redo=mapEdit(removed,{type:"clear"});
    expect(redo.points).toEqual([]);
    for(const prior of [removed,moved,resized,added,start]) {
      redo=mapEdit(redo,{type:"undo"});
      expect(redo.points).toEqual(prior.points);
      expect(redo.selected).toEqual(prior.selected);
    }
    expect(redo.nextId).toBe(3);
    expect(mapEdit(redo,{type:"undo"})).toBe(redo);
    expect(original).toEqual(balloon);
  });

  it("treats a continuous height drag as one edit and ignores a return to its origin",()=>{
    const start=mapEdit(startDraft([balloon]),{type:"select",id:balloon.id});
    const drag=Symbol();
    let changed=start;
    for(let height=450;height<=3800;height+=50) {
      changed=mapEdit(changed,{type:"height",height,drag});
      expect(changed.points[0]?.height).toBe(height);
      expect(changed.history.length).toBe(1);
    }
    const next=mapEdit(changed,{type:"height",height:2300,drag:Symbol()});
    const key=mapEdit(next,{type:"height",height:2350});
    expect(key.history.length).toBe(3);
    expect(mapEdit(key,{type:"undo"}).points).toEqual(next.points);
    expect(mapEdit(next,{type:"undo"}).points).toEqual(changed.points);
    expect(mapEdit(changed,{type:"undo"}).points).toEqual(start.points);
    const back=mapEdit(changed,{type:"height",height:balloon.height,drag});
    expect(back.history.length).toBe(0);
    expect(back.points).toEqual(start.points);
  });

  it("rejects oversize, hostile or out-of-map save data and never restores hit times",()=>{
    const corrupt=[null,{},NaN,false,"a",...[
      {kind:"Tank"},{kind:"__proto__"},{height:-1},{height:4001},{x:null},{z:Infinity},{id:0},
      {id:1e23},{x:WORLD.x+PLACEMENT_RADIUS+1},
    ].map(update=>({...balloon,...update}))];
    expect(readLayout(corrupt)).toEqual([]);
    expect(readLayout([{...balloon,cleared:4,untrusted:"ignored"},balloon])).toEqual([balloon]);
    let d=startDraft([]);
    for(let i=0;i<MAX_MARKERS;i++) {
      d=mapEdit(d,{type:"add",kind:"Bullseye",point:{x:BASE.x+i*100,z:BASE.z},height:400});
      expect(d.points[i]!.height).toBe(0);
    }
    expect(d.points.length).toBe(MAX_MARKERS);
    const full=mapEdit(d,{type:"add",kind:"Balloon",point:BASE,height:400});
    expect(full.message).toContain("full");
    expect(full.points).toBe(d.points);
    const outside=mapEdit(d,{type:"move",id:1,point:{x:WORLD.x,z:WORLD.z+PLACEMENT_RADIUS+5}});
    expect(outside.message).toContain("boundary");
    expect(outside.points).toBe(d.points);
    const unbounded=mapEdit(d,{type:"move",id:1,point:{x:NaN,z:0}});
    expect(unbounded.points).toBe(d.points);
  });

  it("persists a clean layout and keeps an isolated copy when storage is unavailable",()=>{
    const entries=new Map<string,string>();
    const storage={setItem:(k:string,v:string)=>entries.set(k,v),getItem:(k:string)=>entries.get(k)};
    try {
      vi.stubGlobal("localStorage",storage);
      savePracticeLayout([balloon]);
      expect(entries.size).toBe(1);
      expect(loadPracticeLayout()).toEqual([balloon]);
      entries.set(Array.from(entries.keys())[0]!,"{");
      expect(loadPracticeLayout()).toEqual([]);
      vi.stubGlobal("localStorage",undefined);
      savePracticeLayout([balloon]);
      loadPracticeLayout()[0]!.x=12;
      expect(loadPracticeLayout()).toEqual([balloon]);
    } finally {
      vi.stubGlobal("localStorage",storage);
      savePracticeLayout([]);
      vi.unstubAllGlobals();
    }
  });

  it("exposes separate preflight and live actions with no browser",()=>{
    const save=()=>{},cancel=()=>{};
    const hangar=renderToStaticMarkup(createElement(FlightMap,{save,cancel}));
    for(const label of ["Bullseye","Ring","Balloon","Save layout","Clear all","Undo"]) expect(hangar).toContain(label);
    expect(hangar).not.toContain("Guide to runway");
    const session=createFreeFlight("jas39c",[balloon]);
    const paused=renderToStaticMarkup(createElement(FlightMap,{save,cancel,flight:session.sortie,jet:session.aircraft[0]}));
    for(const label of ["Guide to runway","Reset targets","Resume flight","Centre on aircraft","01 · Balloon"]) expect(paused).toContain(label);
    expect(paused).not.toContain("Apply &amp; resume");
    const settings={...DEFAULT_SETTINGS,bindings:rebind(DEFAULT_SETTINGS.bindings,"map","KeyH")};
    for (const scheme of ["desktop","touch","gamepad"] as const) {
      const rows=flightBindings({settings,scheme,weapons:"guns",sortie:true,freeFlight:true});
      expect(rows.find(r=>r.action.includes("place targets"))?.keys).toEqual([
        scheme==="desktop" ? "H" : scheme==="touch" ? "Map" : "D-pad ←",
      ]);
    }
  });
});
