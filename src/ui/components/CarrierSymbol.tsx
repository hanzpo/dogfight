import { useId } from "react";
import {
  CARRIER_ID, CARRIER_NAME, DECK_BOUNDS, DECK_OUTLINE, ISLAND, LANDING_WIDTH, LAUNCH_TRACKS, SHUTTLE_END, SHUTTLE_START,
  WIRE_Z, landingX, wireEnds,
} from "../../sim/carrier-layout";
import { onDeck, shipTrack } from "../../sim/carrier-motion";
import { onChart, scale, type ChartView, type MapSize, type Pixel } from "../flightChart";

const { port, bow, stern } = DECK_BOUNDS;
const outline = "M"+DECK_OUTLINE.map(([x,z])=>x+" "+z).join("L")+"Z";
const landing = "M"+landingX(stern)+" "+stern+"L"+landingX(bow)+" "+bow;
const wires = WIRE_Z.map(z=>"M"+wireEnds(z).map(p=>p.x+" "+p.z).join("L")).join("");
const labelWidth = CARRIER_NAME.length*7+6;

/** Ship +z points south when yaw is zero. The map is east-right, south-down,
 * so ship yaw maps to a negative SVG rotation. Use the same scale for taps. */
export function plotCarrier(view:ChartView, size:MapSize, time:number) {
  const ship = {id:CARRIER_ID,name:CARRIER_NAME,...shipTrack(time)};
  const centre = onChart(view,size,ship);
  const k = Math.max(scale(view,size),36/(bow-stern));
  const c = Math.cos(ship.yaw), s = Math.sin(ship.yaw);
  const dx = k*(port*Math.abs(c)+bow*Math.abs(s)), dy = k*(port*Math.abs(s)+bow*Math.abs(c));
  const visible = centre.x+dx>=0 && centre.y+dy>=0 && centre.x-dx<=size.width && centre.y-dy<=size.height;
  // Keep the name horizontal beside the deck, even when a jet covers the symbol.
  const gap = Math.max(20,port*k+8) + Math.abs(c)*labelWidth/2 + Math.abs(s)*8;
  const inset = labelWidth/2+4;
  const column = Math.max(centre.y<60 ? 71 : inset,Math.min(centre.x,size.width-inset));
  const place = visible && [
    {x:centre.x+gap*c,y:centre.y-gap*s}, {x:centre.x-gap*c,y:centre.y+gap*s},
    {x:column,y:centre.y-dy-17}, {x:column,y:centre.y+dy+17},
  ].find(({x,y})=>x>=inset && x<=size.width-inset && y>12 && y<size.height-12 &&
    !(x<70 && y<60) && !(x>size.width-88 && y>size.height-196) && !(x<154 && y>size.height-50));
  const label = place ? {x:place.x-labelWidth/2, y:place.y-8, width:labelWidth, height:16} : undefined;
  return {...centre, ship, visible, k, c, s, turn:-ship.yaw*180/Math.PI, label};
}

type Plot = ReturnType<typeof plotCarrier>;

export function hitsCarrier({x,y,visible,c,s,k,label}:Plot, pixel:Pixel, reach:number) {
  if (!visible) return false;
  const dx=pixel.x-x, dy=pixel.y-y;
  return Math.hypot(dx,dy)<reach || onDeck((c*dx-s*dy)/k,(s*dx+c*dy)/k) ||
    !!label && Math.abs(pixel.x-label.x-label.width/2)<label.width/2+4 && Math.abs(pixel.y-label.y-8)<reach;
}

export function CarrierSymbol({plot}: {plot:Plot}) {
  const clip = useId();
  const {x,y,k,turn,label} = plot;
  const detail = k>.25;
  return <g data-chart="carrier">
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${k})`} strokeLinejoin="round">
      <clipPath id={clip}><path d={outline}/></clipPath>
      <path d={outline} fill="#52696f" stroke="#081519" strokeWidth={4/k}/>
      <g clipPath={"url(#"+clip+")"} fill="none">
        {detail && <>
          <path d={landing} stroke="#c6d8d2" strokeWidth={LANDING_WIDTH+2/k}/>
          <path d={landing} stroke="#17282f" strokeWidth={LANDING_WIDTH}/>
          <rect x={ISLAND.minX} y={ISLAND.minZ} width={ISLAND.maxX-ISLAND.minX} height={ISLAND.maxZ-ISLAND.minZ}
            fill="#152e38" stroke="#c2d3d3" strokeWidth={1/k}/>
          {LAUNCH_TRACKS.map(x=><path key={x} d={`M${x} ${SHUTTLE_START}V${SHUTTLE_END}`} stroke="#dbe7e6" strokeWidth={Math.max(1.6,1.3/k)}/>)}
          {k>.75 && <path d={wires} stroke="#a4b7be" strokeWidth={1/k}/>}
        </>}
        <path d={landing} stroke="#ffe196" strokeWidth={Math.max(1.1,1.5/k)}/>
      </g>
      <path d={outline} fill="none" stroke="#9df6d3" strokeWidth={(detail ? 1.35 : 1.8)/k}/>
    </g>
    {label && <text x={label.x+label.width/2} y={label.y+12} textAnchor="middle" fill="#c3f7df">{CARRIER_NAME}</text>}
  </g>;
}
