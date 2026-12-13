import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { AirplaneTilt, CornersOut, Minus, Plus, X } from "@phosphor-icons/react";
import { BASE } from "../../sim/airfield";
import { CARRIER_ID } from "../../sim/carrier-layout";
import { shipTrack } from "../../sim/carrier-motion";
import { MISSION_RADIUS } from "../../sim/sortie";
import { FLIGHT_RADIUS, PLACEMENT_RADIUS, ringYaw, type MapPoint, type Placement } from "../../sim/practice";
import {
  centreOnPlane, chartLabels, chartStep, drawRelief, frameAll, frameChart, onChart, pinchChart, ROADS, scale, scaleBar, worldPoint, zoomChart,
  type ChartView, type MapSize, type Pixel,
} from "../flightChart";

import { AIRBASES, baseById, WORLD, type BaseSides } from "../../sim/world";
import { AirportDiagram, BaseMarks } from "./AirportDiagram";
import { CarrierSymbol, hitsCarrier, plotCarrier } from "./CarrierSymbol";

export type PlaneMark = MapPoint & { heading:number; onGround?:boolean };
export type RoutePoint = MapPoint & { cleared?: number };
export type OtherMark = MapPoint & { heading: number; name: string };

interface Props {
  view: ChartView;
  changeView: (next:ChartView) => void;
  plane?: PlaneMark;
  /** Simulated seconds, including zero for planning. Absent in flights without a ship. */
  carrierTime?: number;
  route?: readonly RoutePoint[];
  /** Where scenarios are offered. */
  offers?: readonly (MapPoint & {done?: boolean})[];
  track?: readonly MapPoint[];
  cursor?: MapPoint;
  points: Placement[];
  selected?: number;
  gamepad?: boolean;
  spent: ReadonlySet<number>;
  add?: (point:MapPoint) => void;
  move?: (id:number,point:MapPoint) => void;
  select?: (id:number) => void;
  remove?: () => void;
  sides?: BaseSides;
  others?: readonly OtherMark[];
  /** In flight: a tapped base and the base the pilot steers to. */
  bases?: {
    open?: string;
    chosen?: string;
    pick: (id: string | undefined) => void;
    choose: (id: string | undefined) => void;
  };
}

function Relief({size,view}: {size:MapSize; view:ChartView}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const node=canvas.current, ctx=node?.getContext("2d",{alpha:false});
    if (!node || !ctx || !size.width || !size.height) return;
    const pixels = ctx.createImageData(node.width,node.height);
    drawRelief(pixels.data,node.width,node.height,view);
    ctx.putImageData(pixels,0,0);
  },[view,size]);
  return <canvas ref={canvas} width={size.width} height={size.height} aria-hidden />;
}

function grid(start:number, end:number, interval:number) {
  const first = Math.ceil(start/interval)*interval;
  return Array.from({length:Math.max(0,Math.floor((end-first)/interval)+1)},(_,i)=>first+i*interval);
}

export function ChartInk({size,view,points,selected,spent,plane,route,track,cursor,reticle,sides,offers,chosen,carrierTime,others}:
  Pick<Props,"view"|"points"|"selected"|"spent"|"plane"|"route"|"track"|"cursor"|"sides"|"offers"|"carrierTime"|"others"> & {size:MapSize; reticle?:boolean; chosen?:string}) {
  const {width:w,height:h} = size;
  const k = scale(view,size);
  const origin = onChart(view,size,{x:0,z:0});
  const base = onChart(view,size,BASE);
  const centre = onChart(view,size,WORLD);
  const spacing = chartStep(k);
  const bar = scaleBar(k,w);
  const lines = (total:number,mid:number) => grid(-mid/k,(total-mid)/k,spacing).map(d=>mid+k*d);
  const project = (point:MapPoint) => onChart(view,size,point);
  const rings = points.filter(p=>p.kind === "Ring");
  const own = plane && project(plane);
  const mark = cursor && project(cursor);
  const path = track?.length && track.length > 1 ?
    track.map(p=>{const {x,y}=project(p); return x.toFixed(1)+","+y.toFixed(1);}).join(" ") : "";
  const marks = points.map((p,index)=>({...project(p), id:p.id,index,selected:p.id===selected}));
  const carrier = carrierTime === undefined ? undefined : plotCarrier(view,size,carrierTime);
  const {airport,numbers,places} = chartLabels(size,marks,own ?? mark,base,k,carrier?.label);
  const centred = own && Math.hypot(own.x-w/2,own.y-h/2)<22;
  const iconSize = plane?.onGround && k>=.04 ? Math.min(1,Math.max(.66,k*.72)) : 1;
  const pinSize = Math.min(1,Math.max(.55,k*50));
  const radius=(route ? MISSION_RADIUS : FLIGHT_RADIUS)*k;
  const goal = chosen === CARRIER_ID ? carrier : chosen ? project(baseById(chosen)) : undefined;
  return <svg viewBox={"0 0 "+w+" "+h} aria-hidden>
    <g fill="none" stroke="#e6f5fc24">
      {lines(w,base.x).map(x=><path key={"e"+x} d={"M"+x+" 0V"+h} />)}
      {lines(h,base.y).map(y=><path key={"s"+y} d={"M0 "+y+"H"+w} />)}
    </g>
    <g transform={"translate("+origin.x+" "+origin.y+") scale("+k+")"} fill="none">
      {ROADS.map((route,i)=><path key={i} d={route.d} stroke="#efdeb88a" strokeLinejoin="round" strokeWidth={Math.max(route.width,1/k)} />)}
    </g>
    <AirportDiagram base={base} k={k}/>
    <BaseMarks base={base} k={k} sides={sides}/>
    <path fill="#081b2a" fillRule="evenodd"
      d={"M0 0H"+w+"V"+h+"H0Z M"+(centre.x-radius)+" "+centre.y+"a"+radius+" "+radius+" 0 1 0 "+2*radius+" 0a"+radius+" "+radius+" 0 1 0 "+(-2*radius)+" 0"} />
    {!route && !cursor && <circle cx={centre.x} cy={centre.y} r={PLACEMENT_RADIUS*k} stroke="#ffce84" strokeDasharray="6 4" fill="none" />}
    {carrier?.visible && <CarrierSymbol plot={carrier}/>}
    {goal && <g fill="none" data-chart="destination">
      {own && <path d={"M"+own.x+" "+own.y+"L"+goal.x+" "+goal.y} stroke="#ffffffb8" strokeWidth="1.5" strokeDasharray="5 5"/>}
      <circle cx={goal.x} cy={goal.y} r="15" stroke="#081519" strokeWidth="4.5"/>
      <circle cx={goal.x} cy={goal.y} r="15" stroke="#fff" strokeWidth="2"/>
    </g>}
    {path && <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <polyline points={path} stroke="#06202cc2" strokeWidth="4.5"/>
      <polyline points={path} stroke="#a0eaff" strokeWidth="1.7"/>
    </g>}
    <g className="chart-places" textAnchor="middle" data-chart="places">
      {places.map(({text,key,x,y,width})=><text key={key} x={x+width/2} y={y+12}>{text}</text>)}
    </g>
    <g fill="#c3f7df" textAnchor="middle">
      {airport.map(({text,key,x,y,width})=><text key={key} x={x+width/2} y={y+12}>{text}</text>)}
    </g>
    {route?.map((v,i) => {
      const {x,y}=project(v);
      const done = v.cleared !== undefined;
      return <g transform={"translate("+x+" "+y+")"} key={i}>
        <circle r={done ? 4 : 6} fill={done ? "#9df6d3" : "#ff8753"} stroke="#0b1b22" strokeWidth="2" />
        {!done && k > .027 && <text x="10" y="4" fill="white">{i+1}</text>}
      </g>;
    })}
    {offers?.map((offer,i) => {
      const {x,y}=project(offer);
      return <g key={"o"+i} transform={"translate("+x+" "+y+")"} data-chart="offer">
        <path d="M-4 9V-9M-4 -9H8L5 -4.5 8 0H-4" fill={offer.done ? "#9df6d3" : "#ffce84"} stroke="#0b1b22" strokeWidth="1.6" strokeLinejoin="round"/>
      </g>;
    })}
    {rings.length > 0 && <polyline points={[BASE,...rings].map(p=>{ const {x,y}=project(p); return x+","+y; }).join(" ")}
      fill="none" strokeWidth="1.5" stroke="#b4ecffd1" strokeDasharray="4 5" />}
    {marks.sort((a,b)=>Number(a.selected)-Number(b.selected)).map(({index,x,y}) => {
      const p=points[index]!;
      const number = numbers.get(p.id);
      const angle = p.kind === "Ring" ? -ringYaw(rings[rings.indexOf(p)-1] ?? BASE,p)*180/Math.PI : 0;
      return <g key={p.id} transform={"translate("+x+" "+y+")"}>
        {selected === p.id && <path stroke="white" strokeWidth="2" fill="none" d="M-15 -8v-7h7M8 -15h7v7M15 8v7h-7M-8 15h-7v-7"/>}
        <g opacity={spent.has(p.id) ? .5 : 1} transform={"scale("+(selected===p.id ? 1 : pinSize)+")"}>
          {p.kind === "Bullseye" ? <>
            <circle r="9" fill="#ff6938" stroke="#182933" strokeWidth="2"/>
            <circle r="4" fill="#182933" stroke="#fff8d8" strokeWidth="2.5"/>
          </> : p.kind === "Balloon" ? <>
            <path d="M0 12C-4 7-9 4-9-2a9 9 0 0 1 18 0C9 4 4 7 0 12Z" fill="#ffd580" stroke="#182933" strokeWidth="2"/>
            <circle r="3.5" cy="-2" fill="#182933" />
          </> : p.kind === "Opponent" ? <>
            <path d="M0-12L2.4-3.2 10.4 3.2 2.4 2.4 1.6 7.2 4 10.4 0 8.8-4 10.4-1.6 7.2-2.4 2.4-10.4 3.2-2.4-3.2Z"
              fill="#ff8a8a" stroke="#182933" strokeWidth="2" strokeLinejoin="round"/>
          </> : <g transform={"rotate("+angle+")"}>
            <path d="M-13 0H13" stroke="#b4ecff" strokeWidth="3" />
            <circle r="7.5" fill="#182933" stroke="#b4ecff" strokeWidth="3" />
          </g>}
        </g>
        {number && <text x={number.x-x+3} y={number.y-y+12} fill="#fff">{String(index+1).padStart(2,"0")}</text>}
        {spent.has(p.id) && <path d="M-6 0L-1 5 7-5" fill="none" stroke="#fff" strokeWidth="2.5" />}
      </g>;
    })}
    {others?.map((other,i) => {
      const {x,y} = project(other);
      return <g key={"p"+i} transform={"translate("+x+" "+y+")"} data-chart="pilot">
        <path transform={"rotate("+other.heading+") scale(.8)"} d="M0-15L3-4 13 4 3 3 2 9 5 13 0 11-5 13-2 9-3 3-13 4-3-4Z"
          fill="#9fd3ff" stroke="#0b1b22" strokeWidth="1.6"/>
        <text x="13" y="4" fill="#d9eeff" className="chart-pilot">{other.name}</text>
      </g>;
    })}
    {own && plane && <path transform={"translate("+own.x+" "+own.y+") rotate("+plane.heading+") scale("+iconSize+")"}
      d="M0-15L3-4 13 4 3 3 2 9 5 13 0 11-5 13-2 9-3 3-13 4-3-4Z" fill="white" stroke="#0b1b22" strokeWidth="1.6" />}
    {mark ? <g transform={"translate("+mark.x+" "+mark.y+")"}>
      <circle r="11" stroke="#061f30" strokeWidth="2" fill="#ff7832" />
      <circle r="5" fill="#ffffff"/>
    </g> : reticle && !route && !centred && <path className="chart-reticle" transform={"translate("+w/2+" "+h/2+")"} d="M-10 0h6M4 0h6M0-10v6M0 4v6" stroke="#fff" strokeWidth="1.5"/>}
    <g transform={"translate(16 "+(h-15)+")"}>
      <path d={"M0 -4V0H"+bar*k+"v-4"} fill="none" stroke="white" strokeWidth="1.5"/>
      <text fill="white" y="-8">{bar < 1000 ? bar+" m" : bar/1000+" km"}</text>
    </g>
    <g transform={carrier?.visible && carrier.x<50 && carrier.y<65 ? "translate("+(w-24)+" 28)" : "translate(24 28)"}>
      <text fill="white" y="-4" textAnchor="middle">N</text>
      <path d="M0 0L6 15 0 12-6 15Z" fill="white"/>
    </g>
  </svg>;
}

type Gesture = {pointer:number; start:Pixel; view:ChartView; point?:Placement; base?:string; moved:boolean};

/** A tap near midfield, on a runway, or on the moving deck and its label. */
export function baseAt(view:ChartView, size:MapSize, pixel:Pixel, reach:number, carrierTime?:number) {
  if (carrierTime !== undefined && hitsCarrier(plotCarrier(view,size,carrierTime),pixel,reach)) return CARRIER_ID;
  const k = scale(view,size);
  let best: string | undefined, nearest = reach;
  for (const b of AIRBASES) {
    const c = onChart(view,size,b);
    const half = b.halfLength*k, dx = b.sin, dy = b.cos;
    const along = Math.max(-half, Math.min(half, (pixel.x-c.x)*dx + (pixel.y-c.y)*dy));
    const d = Math.min(Math.hypot(pixel.x-c.x,pixel.y-c.y), Math.hypot(pixel.x-c.x-along*dx, pixel.y-c.y-along*dy) + 6);
    if (d < nearest) { nearest = d; best = b.id; }
  }
  return best;
}

function BaseCard({view,size,plane,bases,carrierTime}: Pick<Props,"view"|"plane"|"carrierTime"> &
    {size:MapSize; bases:NonNullable<Props["bases"]>}) {
  if (!bases.open || !size.width) return null;
  const carrier = bases.open === CARRIER_ID && carrierTime !== undefined ? plotCarrier(view,size,carrierTime) : undefined;
  const base = bases.open === CARRIER_ID ? carrier?.ship : baseById(bases.open);
  if (!base) return null;
  const at = carrier ?? onChart(view,size,base);
  if (carrier ? !carrier.visible : at.x < 0 || at.y < 0 || at.x > size.width || at.y > size.height) return null;
  const chosen = bases.chosen === base.id;
  const far = plane && Math.hypot(plane.x-base.x,plane.z-base.z);
  const left = Math.max(8, Math.min(size.width-218, at.x-105));
  const top = Math.max(6,Math.min(size.height-106, at.y < 122 ? at.y+22 : at.y-122));
  return <div className="base-card" role="group" aria-label={base.name} style={{left, top}}>
    <div className="base-card-title">
      <strong>{base.name}</strong>
      {far !== undefined && <span>{far < 1000 ? Math.round(far)+" m" :
        (far < 9500 ? (far/1000).toFixed(1) : Math.round(far/1000))+" km"}</span>}
      <button type="button" className="quiet" aria-label="Close" onClick={()=>bases.pick(undefined)}><X/></button>
    </div>
    <button type="button" className={chosen ? undefined : "primary"} onClick={()=>{
      bases.choose(chosen ? undefined : base.id);
      bases.pick(undefined);
    }}>{chosen ? "Clear destination" : "Set as destination"}</button>
  </div>;
}
type Pinch = {view:ChartView; ids:number[]; start:Pixel[]; fingers:Pixel[]};

export function FlightChart(props:Props) {
  const {view,changeView,points,plane,selected} = props;
  const surface = useRef<HTMLDivElement>(null);
  const [size,setSize] = useState({width:0,height:0});
  const [keyboard,setKeyboard] = useState(false);
  const [preview,setPreview] = useState<Placement>();
  const gesture = useRef<Gesture>(undefined);
  const pinch = useRef<Pinch>(undefined);
  const lastPointer = useRef<Pixel>({x:0,y:0});
  const mid = {x:size.width/2,y:size.height/2};
  useLayoutEffect(() => {
    const node=surface.current!;
    const measure = () => setSize({width:node.clientWidth,height:node.clientHeight});
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  },[]);
  useEffect(() => {
    const node=surface.current!;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      if (gesture.current || pinch.current) return;
      const bounds=node.getBoundingClientRect();
      const anchor={x:event.clientX-bounds.left,y:event.clientY-bounds.top};
      changeView(zoomChart(view,size,event.deltaY>0 ? 1.2 : 1/1.2,anchor));
    };
    node.addEventListener("wheel",wheel,{passive:false});
    return ()=>node.removeEventListener("wheel",wheel);
  },[view,size,changeView]);

  const pixel = (event:PointerEvent<HTMLDivElement>) => {
    const rect=event.currentTarget.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  };
  const start = (event:PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || pinch.current) return;
    event.preventDefault();
    setKeyboard(false);
    event.currentTarget.focus({preventScroll:true});
    event.currentTarget.setPointerCapture(event.pointerId);
    const start=pixel(event);
    if (gesture.current) {
      const original=gesture.current.pointer;
      if (original === event.pointerId) return;
      const fingers = [lastPointer.current,start];
      pinch.current={view,ids:[original,event.pointerId],start:fingers.slice(),fingers};
      gesture.current=undefined;
      setPreview(undefined);
      return;
    }
    lastPointer.current=start;
    let distance=event.pointerType==="touch" ? 21 : 14, point:Placement | undefined;
    for (const marker of points) {
      const pos=onChart(view,size,marker);
      const d=Math.hypot(start.x-pos.x,start.y-pos.y);
      if (d<=distance) { distance=d; point=marker; }
    }
    const base = !point && props.bases ? baseAt(view,size,start,event.pointerType==="touch" ? 24 : 16,props.carrierTime) : undefined;
    gesture.current={pointer:event.pointerId,start,view,point,base,moved:false};
  };
  const drag = (event:PointerEvent<HTMLDivElement>,complete=false) => {
    if (pinch.current) {
      const p=pinch.current;
      const index=p.ids.indexOf(event.pointerId);
      if (index===-1) return;
      if (complete) { cancel(event); return; }
      p.fingers[index]=pixel(event);
      changeView(pinchChart(p.view,size,p.start[0]!,p.start[1]!,p.fingers[0]!,p.fingers[1]!));
      return;
    }
    const g=gesture.current;
    if (!g || g.pointer!==event.pointerId) return;
    const now=pixel(event);
    lastPointer.current=now;
    const dx=now.x-g.start.x, dy=now.y-g.start.y;
    const k=scale(g.view,size);
    if (Math.hypot(dx,dy)>5) g.moved=true;
    if (g.moved && g.point) {
      const moving={...g.point,x:Math.round(g.point.x+dx/k),z:Math.round(g.point.z+dy/k)};
      if (complete) props.move?.(g.point.id,moving);
      else setPreview(moving);
    } else if (g.moved) {
      changeView(frameChart({x:g.view.x-dx/k,z:g.view.z-dy/k},g.view.span));
    } else if (complete) {
      if (g.base) props.bases?.pick(g.base === props.bases.open ? undefined : g.base);
      else {
        props.bases?.pick(undefined);
        if (g.point) props.select?.(g.point.id);
        else props.add?.(worldPoint(g.view,size,now));
      }
    }
    if (complete) cancel(event);
  };
  const cancel = (event:PointerEvent<HTMLDivElement>) => {
    // Lifting either finger ends the pinch. The other finger cannot commit a tap.
    if (pinch.current?.ids.includes(event.pointerId)) pinch.current=undefined;
    if (gesture.current?.pointer !== event.pointerId) return;
    gesture.current=undefined;
    setPreview(undefined);
  };
  const keys = (event:KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    setKeyboard(true);
    if (event.key.startsWith("Arrow")) {
      const step=(event.shiftKey ? 6 : 26)/scale(view,size);
      const point=points.find(p=>p.id===selected);
      const next = {
        x:(point ?? view).x+step*(Number(event.key==="ArrowRight")-Number(event.key==="ArrowLeft")),
        z:(point ?? view).z+step*(Number(event.key==="ArrowDown")-Number(event.key==="ArrowUp")),
      };
      if (point) props.move?.(point.id,next);
      else changeView(frameChart(next,view.span));
    } else if (event.key==="Enter" && !event.repeat) props.add?.(view);
    else if (event.key==="Delete" || event.key==="Backspace") props.remove?.();
    else if (event.key==="+" || event.key==="=" || event.key==="-") changeView(zoomChart(view,size,event.key==="-"?1.5:1/1.5,mid));
    else return;
    event.preventDefault();
  };
  const fit = () => changeView(frameAll([
    ...(props.route ?? points), ...(props.track ?? []), ...(plane ? [plane] : []),
    ...(props.carrierTime === undefined ? [] : [shipTrack(props.carrierTime)]),
  ]));
  return <div className="flight-chart">
    <div className="chart-surface" onBlur={()=>setKeyboard(false)} ref={surface} tabIndex={0} role="application"
      aria-label={props.cursor ? "Flight track. Arrows pan. Plus and minus zoom." :
        props.route ? "Mission map. Arrows pan. Plus and minus zoom." :
        "Flight map. Arrows pan or move selection. Enter places a marker. Delete removes it. Plus and minus zoom."}
      onPointerDown={start} onPointerMove={event=>drag(event)} onPointerUp={event=>drag(event,true)}
      onLostPointerCapture={cancel} onPointerCancel={cancel} onContextMenu={event=>event.preventDefault()} onKeyDown={keys}>
      <Relief view={view} size={size} />
      {size.width>0 && size.height>0 && <ChartInk size={size} view={view} reticle={keyboard || props.gamepad}
        points={preview ? points.map(p=>p.id===preview.id ? preview:p) : points}
        selected={preview?.id ?? selected} plane={plane} route={props.route} track={props.track}
        cursor={props.cursor} spent={props.spent} sides={props.sides} offers={props.offers} chosen={props.bases?.chosen} carrierTime={props.carrierTime} others={props.others} />}
    </div>
    {props.bases && <BaseCard view={view} size={size} plane={plane} bases={props.bases} carrierTime={props.carrierTime}/>}
    <div className="chart-tools">
      <button type="button" aria-label="Zoom in" title="Zoom in" onClick={()=>changeView(zoomChart(view,size,.55,mid))}><Plus/></button>
      <button type="button" aria-label="Zoom out" title="Zoom out" onClick={()=>changeView(zoomChart(view,size,1.8,mid))}><Minus/></button>
      <button type="button" aria-label="Fit all" title="Fit all" onClick={fit}><CornersOut/></button>
      {plane && <button type="button" aria-label="Centre on aircraft" title="Centre on aircraft" onClick={()=>changeView(centreOnPlane(plane,view.span,!!plane.onGround))}><AirplaneTilt/></button>}
    </div>
  </div>;
}
