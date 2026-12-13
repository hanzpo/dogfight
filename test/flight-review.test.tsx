import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BASE } from "../src/sim/airfield";
import { FINAL_SLOPE } from "../src/sim/flight-start";
import { cloneFlight } from "../src/sim/flight-log";
import { inspectTrack, MAX_LANDINGS, MAX_SAMPLES, recordStep, startTrack, trackPoints, type TrackPoint } from "../src/sim/flight-track";
import { SORTIE_HZ } from "../src/sim/runway";
import { createFreeFlight, stepSortie } from "../src/sim/sortie";
import { FlightReview, altitudeProfile } from "../src/ui/components/FlightReview";
import { APPROACH_LIGHTS, fieldLights } from "../src/viewer/field-lights";
import { NUMBER_CENTRE_M, NUMBER_TILE_M, runwayNumbers, runwayPaint } from "../src/viewer/runway-paint";

describe("flight log",()=>{
  it("keeps the whole two-hour path bounded without thinning the measurements",()=>{
    const state=createFreeFlight("f16c");
    const jet=state.aircraft[0]!;
    const track=startTrack(state);
    // A straight trace has a known length. A single high point deliberately
    // falls between samples. It must survive in the summary after decimation.
    const end=2*3600*SORTIE_HZ+37;
    let max=0;
    for (let k=1;k<=end;k++) {
      state.tick=k;
      state.time=k/SORTIE_HZ;
      state.sortie.weightOnWheels=k<=100;
      jet.position.x+=.003;
      jet.position.z+=.004;
      jet.position.y=k===67007?2700:180;
      jet.loadFactor=k===33?4.7:1;
      recordStep(track,state);
      max=Math.max(max,track.samples.length);
    }
    expect(max).toBe(MAX_SAMPLES);
    expect(track.interval).toBe(8*SORTIE_HZ);
    expect(track.distance).toBeCloseTo(.005*end,5);
    expect(track.maxAltitude).toBe(2700);
    expect(track.maxLoad).toBe(4.7);
    expect(track.airborneTicks).toBe(end-100);
    const points=trackPoints(track,state);
    expect(points.at(0)!.time).toBe(0);
    expect(points.at(-1)!.time).toBe(state.time);
    expect(points.at(-1)!.x).toBe(jet.position.x);
    expect(track.samples.at(-1)!.time).toBeLessThan(state.time);
    for (let i=1;i<points.length;i++) expect(points[i]!.time).toBeGreaterThan(points[i-1]!.time);
    for (let t=0;t<=state.time;t+=7.97) {
      const p=inspectTrack(points,t);
      expect(p.x).toBeCloseTo(BASE.x+.003*t*SORTIE_HZ,5);
      expect(p.z).toBeCloseTo(points[0]!.z+.004*t*SORTIE_HZ,5);
    }
  });

  it("rewinds the trail along with a checkpoint and never changes flight dynamics",()=>{
    const f=createFreeFlight("su27s",[],undefined,"final");
    const trace=startTrack(f);
    const twin=cloneFlight(f);
    const input={...f.aircraft[0]!.controls};
    for (let i=0;i<1307;i++) {
      stepSortie(twin,input,{gear:false,brake:false});
      stepSortie(f,input,{gear:false,brake:false});
      recordStep(trace,f);
    }
    expect(f).toStrictEqual(twin);
    const saved=structuredClone(trace);
    const branch=cloneFlight(f);
    const before=trackPoints(saved,branch);
    for (let i=0;i<2400;i++) {
      stepSortie(f,{...input,roll:.05},{gear:false,brake:false});
      recordStep(trace,f);
    }
    expect(trackPoints(saved,branch)).toStrictEqual(before);
    expect(trackPoints(trace,f).length).toBeGreaterThan(before.length);
  });

  it("handles the exact ends, the last partial sample and a single-sample flight",()=>{
    const a={x:10,z:30,altitude:222,time:0}, b={x:20,z:70,altitude:262,time:1};
    const c={x:28,z:70,altitude:256,time:1.125};
    const samples=[a,b,c];
    expect(inspectTrack(samples,-1)).toEqual(a);
    expect(inspectTrack(samples,2)).toEqual(c);
    expect(inspectTrack(samples,1.0625)).toEqual({x:24,z:70,altitude:259,time:1.0625});
    expect(inspectTrack([a],0)).toEqual(a);
    for (const points of [[a],samples] as TrackPoint[][]) {
      const path=altitudeProfile(points);
      expect(path.flight+path.ground).not.toMatch(/NaN|Infinity/);
    }
    expect(altitudeProfile(samples).flight).toContain("888.89,");
  });

  it("uses the appropriate return path during flight and after the debrief",()=>{
    const state=createFreeFlight("f5e");
    const track=startTrack(state);
    const noop=()=>{};
    const log=(live:boolean)=>render(<FlightReview state={state} track={track}
      back={noop} returnToFlight={live?noop:undefined}/>);
    expect(log(true)).toContain("Resume flight");
    expect(log(false)).toContain("Debrief");
    expect(log(false)).not.toContain("Jump to landing");
    for (const label of ["Flight track","Inspect flight","Fuel used","Max altitude","Distance","Landings"]) {
      expect(log(true)).toContain(label);
    }
  });

  it("locates each recent landing on its exact tick even after thinning the track",()=>{
    const f=createFreeFlight("f16c");
    const trace=startTrack(f);
    const count=MAX_LANDINGS+3;
    const contactTick=(n:number)=>n*151*SORTIE_HZ+n%2*41;
    let n=0;
    for (let i=1;i<=contactTick(count);i++) {
      f.time=i/SORTIE_HZ;
      f.tick=i;
      f.aircraft[0]!.position.x=BASE.x+Math.sin(f.time);
      if (i===contactTick(n+1)) {
        f.sortie.log={landings:++n,airborne:false,last:{time:f.time,runway:"18",rightOfCentreM:1,
          fromThresholdM:100,sinkMps:n*.1,speedMps:80}};
      }
      recordStep(trace,f);
    }
    const path=trackPoints(trace,f);
    expect(trace.interval).toBeGreaterThan(SORTIE_HZ);
    expect(trace.landings.length).toBe(MAX_LANDINGS);
    expect(trace.landings.at(-1)!.point.time).toBe(f.time);
    expect(path.every((point,i)=>!i||point.time>path[i-1]!.time)).toBe(true);
    for (const {point,contact,number} of trace.landings) {
      expect(contact.time).toBe(contactTick(number)/SORTIE_HZ);
      expect(inspectTrack(path,contact.time)).toEqual(point);
      expect(point.x).toBe(BASE.x+Math.sin(contact.time));
    }
    const log=render(<FlightReview state={f} track={trace} back={()=>{}}/>);
    expect(log).toContain("Jump to landing");
    expect(log).toContain("Landing "+count);
    expect(log).not.toMatch(/NaN|Infinity|Hangar/);
  });
});

describe("visual runway references",()=>{
  it("keeps both sets of bars and numbers on the pavement, facing their inbound pilot",()=>{
    const paint=runwayPaint();
    const numbers=runwayNumbers();
    const {data,width,height} = paint.image;
    const atlas = numbers.image;
    expect(data.byteLength + atlas.data.byteLength).toBeLessThanOrEqual(1024**2);
    expect(paint.generateMipmaps && numbers.generateMipmaps).toBe(true);
    for (const direction of [1,-1]) {
      const marked=(right:number,inward:number)=>{
        const x=Math.floor(((BASE.halfWidth-direction*right)/(2*BASE.halfWidth))*width);
        const y=Math.floor(inward/BASE.halfLength*height);
        if (data[y*width+x]!>127) return true;
        const u=right/NUMBER_TILE_M;
        const v=(inward-NUMBER_CENTRE_M)/NUMBER_TILE_M;
        if (Math.max(Math.abs(u),Math.abs(v))>=.5) return false;
        const column=Math.floor((u+.5)*atlas.width);
        const row=Math.floor((v*.5+(direction===1?.75:.25))*atlas.height);
        return atlas.data[row*atlas.width+column]!>127;
      };
      // The 1 has no bottom bar. A 6 has a sloped open top. Both
      // counters of the 8 and the bottom counter of the 6 are hollow.
      expect(marked(-7.6,85.5)).toBe(direction===-1);
      expect(marked(-5,85.5)).toBe(true);
      expect(marked(6.3,99)).toBe(direction===1);
      expect(marked(4.7,89)).toBe(false);
      expect(marked(direction===1 ? 1.4 : 3.25,89)).toBe(true);
      expect(marked(0,97)).toBe(false);
      expect(marked(0,120)).toBe(false);
      expect(marked(0,150)).toBe(true);
      expect(marked(16,280)).toBe(true);
      expect(marked(-16,280)).toBe(true);
      let stripes=0, prev=false;
      for (let x=-35;x<=35;x+=.125) {
        const on=marked(x,40);
        if (!prev && on) stripes++;
        prev=on;
      }
      expect(stripes).toBe(16);
    }
    paint.dispose();
    numbers.dispose();
  });
  it("centres both designators and retains antialiased diagonal edges",()=>{
    const numbers=runwayNumbers();
    const { data, width }=numbers.image;
    for(const row of [0,width]) {
      let min=width,max=0,partial=0,first=width,last=0;
      for(let j=0;j<width;j++) for(let i=0;i<width;i++) {
        const ink=data[(j+row)*width+i]!;
        if(ink>0 && ink<255) partial++;
        if(ink>127) {
          min=Math.min(min,i);
          max=Math.max(max,i);
          first=Math.min(first,j);
          last=Math.max(last,j);
        }
      }
      expect(min+max).toBe(width-1);
      const ft=NUMBER_TILE_M/width/.3048;
      expect(Math.abs((max-min+1)*ft - (row ? 43 : 55))).toBeLessThan(.2);
      expect(Math.abs((last-first+1)*ft - (row ? 60 : 63))).toBeLessThan(.35);
      expect(partial).toBeGreaterThan(500);
    }
    numbers.dispose();
  });
  it("batches the lights and keeps all four approach lamps on the left as seen from the coast",()=>{
    const lights=fieldLights();
    const positions=lights.geometry.getAttribute("position");
    const ids=lights.geometry.getAttribute("lamp");
    const main=Array.from({length:positions.count},(_,i)=>positions.getY(i)).filter(y=>y===BASE.height+.75);
    expect(main).toHaveLength(132);
    expect(positions.count).toBeGreaterThan(132);
    expect(ids.count).toBe(positions.count);
    expect(lights.geometry.getAttribute("axis").count).toBe(positions.count);
    expect(lights.material.depthWrite).toBe(false);
    expect(lights.material.depthTest).toBe(true);
    const indicators=APPROACH_LIGHTS;
    expect(indicators).toHaveLength(4);
    for (const lamp of indicators) expect(lamp.x).toBeGreaterThan(BASE.x+BASE.halfWidth);
    expect(indicators.map(l=>l.slope<FINAL_SLOPE)).toEqual([true,true,false,false]);
    expect(indicators.every((p,i)=>!i || p.x<indicators[i-1]!.x)).toBe(true);
    lights.geometry.dispose();
    lights.material.dispose();
  });
});
