import { BASE, HANGAR, links, RAMP, SERVICE_LANE, TOWER, TOWER_PAD, TOUCHDOWN } from "../../sim/airfield";
import { AIRBASES, MAIN_BASE, sideOf, type Airbase, type BaseSides, type Side } from "../../sim/world";
import type { Pixel } from "../flightChart";

// North up. Airfield coordinates are in metres east and south of midfield.
// The same drawing appears in the planning, pause and flight log maps.
const bays = [-3,-2,-1,0,1,2,3];
const merge = RAMP.z+RAMP.straight;
const lead = "M"+RAMP.x+" "+(RAMP.z-11)+"V"+merge+"C"+RAMP.x+" "+(merge+RAMP.turn/3)+
  " 162 "+(merge+2*RAMP.turn/3)+" 162 "+(merge+RAMP.turn);

export function AirportDiagram({base,k}: {base:Pixel,k:number}) {
  const {halfLength:l, halfWidth:w}=BASE;
  const runway = "M0 "+(-l)+"V"+l;
  const position = "translate("+base.x+" "+base.y+") scale("+k+")";
  if (k<.04) return null;
  // Separate the dark runway from the lighter taxiways and aprons.
  // FAA Chart Users' Guide, Airport Diagram / Airport Sketch, p.131.
  const fine=k>.21;
  const ink=Math.max(.68,1.35/k);
  return <g transform={position} fill="none" data-chart="airfield">
    <g fill="#849293">
      {[SERVICE_LANE,TOWER_PAD].map(({x,z,w,d})=>
        <rect key={z} x={x-w/2} y={z-d/2} width={w} height={d} />)}
      <rect x="115" y="-520" width="145" height="1040"/>
      <rect x={162-Math.max(13,1.5/k)} y="-1480" width={Math.max(26,3/k)} height="2960"/>
      {[-1,1].map(s=><path key={s} transform={"scale(1 "+s+")"}
        d="M44 1271A16 16 0 0 0 60 1287H133A16 16 0 0 0 149 1271H162V1329H149A16 16 0 0 0 133 1313H60A16 16 0 0 0 44 1329Z"/>)}
    </g>
    <path d={runway} stroke="#637478" strokeWidth={2*w+12}/>
    <path d={runway} stroke="#a4d8c6" strokeWidth={2*w+2/k}/>
    <path d={runway} stroke="#17282f" strokeWidth={2*w}/>
    <path d="M0 -1318V1318" stroke="#dbe7e6" strokeWidth={Math.max(1,1.15/k)} strokeDasharray="36 29"/>
    <g fill="#26373e" stroke="#c2d3d3" strokeWidth={Math.min(4,1/k)}>
      {bays.map(i=><rect key={i} x={HANGAR.x-26} y={i*HANGAR.pitch-38} width="52" height="76"/>)}
      <rect x={TOWER.x-6} y={TOWER.z-8} width="26" height="23"/>
      <circle cx={TOWER.x} cy={TOWER.z} r={Math.max(8,2.4/k)} fill="#dbe5df" stroke="#1e3034"/>
    </g>
    <path d="M162 -1480V1480" stroke="#ffe196" strokeWidth={ink}/>
    {[-1,1].map(s=><g key={s} transform={"scale(1 "+s+")"}>
      <path stroke="#ffe196" strokeWidth={ink}
        d="M162 1329A29 29 0 0 0 133 1300M162 1271A29 29 0 0 1 133 1300H39.7A38 38 0 0 1 1.7 1262V1220"/>
      <path d={lead} stroke="#ffe196" strokeWidth={ink}/>
      {fine && <>
        <path d="M94 1287V1313" stroke="#2a3134" strokeWidth={ink*3}/>
        <path d="M94 1287V1313" stroke="#ffd273" strokeWidth={ink}/>
        <path transform={"translate("+RAMP.x+" "+RAMP.z+")"} d="M-10 13V-13H10V13"
          stroke="#e4ebec" strokeWidth={ink*.72}/>
        <path d={"M-16 "+(TOUCHDOWN-23)+"v46M16 "+(TOUCHDOWN-23)+"v46"}
          stroke="#dbe7e6" strokeWidth="6.5"/>
      </>}
      {fine ? <path d={"M-34 "+(l-40)+"h31.5M34 "+(l-40)+"h-31.5"} stroke="#dbe7e6"
        strokeWidth="46" strokeDasharray="2.55 1.65"/> :
        <path d={"M-35 "+(l-40)+"h70"} stroke="#dbe7e6" strokeWidth={Math.max(19,1.8/k)}/>}
    </g>)}
  </g>;
}

export const SYMBOL_SCALE = .04;

function Symbol({side}: {side:Side}) {
  const shape = side === "blue" ? <rect x="-7" y="-7" width="14" height="14"/>
    : side === "red" ? <path d="M0 -9.5L9.5 0 0 9.5-9.5 0Z"/> : <circle r="8"/>;
  return <g fill="none">
    <g stroke="#081519" strokeWidth="4.5">{shape}</g>
    <g stroke="#9df6d3" strokeWidth="2">{shape}</g>
  </g>;
}

function Outstation({base, k}: {base:Airbase; k:number}) {
  const {halfLength:l, halfWidth:w, apron, taxiway} = base;
  const runway = "M0 "+(-l)+"V"+l;
  const reach = taxiway || apron.u0;
  return <g fill="none">
    {base.kind === "lakebed" && <ellipse rx={base.pad.left} ry={base.pad.length} fill="#c9c0a838"/>}
    <g fill="#849293">
      <rect x={apron.u0} y={apron.v0} width={apron.u1-apron.u0} height={apron.v1-apron.v0}/>
      {taxiway > 0 && <rect x={taxiway-11.5} y={-l+33.5} width="23" height={2*l-67}/>}
      {links(base).map(v=><rect key={v} x="0" y={v-11.5} width={reach+1} height="23"/>)}
      {base.road && <rect x="-6.5" y={-l-base.road} width="13" height={2*(l+base.road)}/>}
    </g>
    <path d={runway} stroke="#a4d8c6" strokeWidth={2*w+2/k}/>
    <path d={runway} stroke="#17282f" strokeWidth={2*w}/>
    <g fill="#26373e" stroke="#c2d3d3" strokeWidth={Math.min(4,1/k)}>
      {Array.from({length:base.hangars},(_,i)=>{
        const first = base.kind === "civil" ? apron.v1+70 : (apron.v0+apron.v1)/2-(base.hangars-1)*45;
        return <rect key={i} x={apron.u1+3} y={first+i*90-38} width="54" height="76"/>;
      })}
      {base.kind === "civil" && <rect x={apron.u1+11} y={apron.v0+60} width="48" height={apron.v1-apron.v0-120}/>}
      {base.tower && <circle cx={apron.u1+25} cy={apron.v0-45} r={Math.max(8,2.4/k)} fill="#dbe5df" stroke="#1e3034"/>}
    </g>
  </g>;
}

/** Every base: a symbol with its runway at overview scales, a diagram closer in. */
export function BaseMarks({base, k, sides}: {base:Pixel; k:number; sides?:BaseSides}) {
  return <g data-chart="bases">
    {AIRBASES.map(b => {
      const x = base.x+(b.x-BASE.x)*k, y = base.y+(b.z-BASE.z)*k;
      const turn = -b.yaw*180/Math.PI;
      if (k >= SYMBOL_SCALE) return b === MAIN_BASE ? null :
        <g key={b.id} transform={"translate("+x+" "+y+") scale("+k+") rotate("+turn+")"}><Outstation base={b} k={k}/></g>;
      const reach = Math.max(b.halfLength*k,11), runway = "M0 "+(-reach)+"V"+reach;
      return <g key={b.id} transform={"translate("+x+" "+y+")"}>
        <Symbol side={sideOf(sides,b)}/>
        <g transform={"rotate("+turn+")"}>
          <path d={runway} stroke="#081519" strokeWidth="5" />
          <path d={runway} stroke="#9df6d3" strokeWidth="2.5" />
        </g>
      </g>;
    })}
  </g>;
}
