import { WORLD } from "../src/sim/world";
import { selectionLabel } from "../src/sim/loadout";
import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BASE } from "../src/sim/airfield";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { DogfightSimulation } from "../src/sim/simulation";
import { ReplayRecorder } from "../src/sim/replay";
import { FLIGHT_RADIUS } from "../src/sim/practice";
import { GEAR_TICKS } from "../src/sim/runway";
import { createNeutralMerge } from "../src/sim/scenario";
import { createFreeFlight, createSortie, editFreeFlight, stepSortie, MISSION_RADIUS } from "../src/sim/sortie";
import { alphaLabel, configuration, fieldAlert, instrumentColumns, navCaption, runwayCueOpacity, tenths } from "../src/ui/flightInstruments";
import { airfieldAudio } from "../src/ui/hooks/useCockpitAudio";
import { clockTime, EMPTY_SERIES, emptyPractice, includeResult, localDuel, progress } from "../src/ui/flightSession";
import { activity, FlightPlan } from "../src/ui/components/FlightPlan";
import { LoadoutEditor } from "../src/ui/components/LoadoutEditor";
import { FlightMenu, LandingLog } from "../src/ui/components/FlightMenu";
import { FlightMap } from "../src/ui/components/FlightMap";
import { FlightDisplay } from "../src/ui/components/FlightDisplay";
import { EndFlight } from "../src/ui/components/FlightEnd";
import { FlightTools } from "../src/ui/components/FlightTools";
import { SortiePanel } from "../src/ui/components/SortiePanel";
import { TouchControls } from "../src/ui/components/TouchControls";
import { flightBindings } from "../src/ui/components/IntroModal";
import { hangarShortcut, padCommand, wrapChoice } from "../src/ui/hooks/useFlightDialog";
import { preferredView } from "../src/ui/hooks/useFlightView";
import type { LiveMatch } from "../src/ui/hooks/useLiveMatch";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { DEFAULT_KEYS, readBindings, rebind } from "../src/ui/input/bindings";
import { MODES, readSetup, setupFromSearch, setupToSearch, toMatchSetup } from "../src/ui/setup";

const armed = <T extends { sortie: { stores: { safe?: boolean } } }>(state: T) => { state.sortie.stores.safe = false; return state; };

const noop = () => {};
const viewer = {current:undefined};
const ring = {id:1,kind:"Ring",height:600,x:BASE.x,z:BASE.z-4500} as const;
const balloon = {...ring,id:2,kind:"Balloon"} as const;

describe("hangar",()=>{
  it("leaves form fields and radio navigation alone while allowing a direct keyboard launch",()=>{
    for (const code of ["Enter","NumpadEnter","ArrowLeft","ArrowRight","KeyJ"]) {
      expect(hangarShortcut(code,"KeyJ","other")).toBeUndefined();
      expect(hangarShortcut(code,"KeyJ","choice")).toBe(code.endsWith("Enter") ? "primary" : undefined);
    }
    expect(hangarShortcut("Enter","KeyN","page")).toBe("primary");
    expect(hangarShortcut("ArrowLeft","KeyN","page")).toBe("previous");
    expect(hangarShortcut("ArrowRight","KeyN","page")).toBe("next");
    expect(hangarShortcut("KeyJ","KeyJ","page")).toBe("map");
    expect(hangarShortcut("KeyN","KeyJ","page")).toBeUndefined();
  });

  it("gamepad navigation visits every choice once per lap and both directions are inverses",()=>{
    for (let count=1;count<=40;count++) for (const delta of [-1,1]) {
      const visited=new Set<number>();
      let index=0;
      for (let i=0;i<count;i++) {
        visited.add(index);
        const next=wrapChoice(index,delta,count);
        expect(wrapChoice(next,-delta,count)).toBe(index);
        index=next;
      }
      expect(index).toBe(0);
      expect(visited.size).toBe(count);
    }
  });
  it.each(MODES)("selects just the options for $value", ({value})=>{
    const setup=readSetup({mode:value});
    const html=render(<FlightPlan setup={setup} update={noop} open={noop} go={noop} />);
    expect(html.match(/name="mode"/g)).toHaveLength(4);
    expect(html.match(/id="fly"/g)).toHaveLength(1);
    expect(html).toMatch(/class="plan-actions"[\s\S]*>Loadout[\s\S]*id="fly"/);
    expect(html).toContain('data-activity="'+activity(value)+'"');
    expect(html.includes("Join room")).toBe(value==="quick" || value==="friend" || value==="together");
    expect(html.includes("Opponent aircraft")).toBe(value==="airquake" || value==="training");
    expect(html.includes("Flight map")).toBe(value==="free" || value==="together");
    expect(html.includes("Briefing")).toBe(value==="sortie");
    expect(html.includes("On final")).toBe(value==="free" || value==="sortie" || value==="together");
    expect(html.includes("Home base")).toBe(value==="free" || value==="sortie" || value==="together");
    expect(html.includes("Take off")).toBe(value==="free");
  });

  it("keeps short rounds out of standard training, online flights and solo missions",()=>{
    for (const mode of ["airquake","training","sortie","free"] as const) {
      const setup=readSetup({mode,controls:"touch",jet:"f15c",enemy:"random",opponent:"basic"});
      const fromLink=setupFromSearch(setupToSearch(setup));
      expect(fromLink).toEqual(setup);
      expect(toMatchSetup(fromLink).airQuake).toBe(mode==="airquake");
    }
    expect(setupFromSearch("?jet=f16c").mode).toBe("training");
    expect(setupFromSearch("?mode=free&start=final").start).toBe("final");
  });

  it("preserves both ends of a series and ignores abandons and non-duels",()=>{
    const f=createNeutralMerge();
    const g=createFreeFlight("mig29a");
    g.finished=true;
    expect(includeResult(EMPTY_SERIES,g)).toBe(EMPTY_SERIES);
    expect(includeResult(EMPTY_SERIES,f)).toBe(EMPTY_SERIES);
    f.finished=true;
    let series = EMPTY_SERIES;
    for (const winnerId of ["blue-1","red-1","blue-1",undefined]) {
      series=includeResult(series,{...f,winnerId});
    }
    expect(series).toEqual({won:2,lost:1,drawn:1});
    expect(EMPTY_SERIES).toEqual({won:0,lost:0,drawn:0});
    expect(clockTime(3659.99)).toBe("60:59");
  });

  it("shortens only the approach for every Air Quake pairing and records a replayable round",()=>{
    for (const a of AIRFRAME_IDS) for (const b of AIRFRAME_IDS) {
      const scenario=localDuel("guns",a,b,true);
      const training=localDuel("guns",a,b,false);
      expect(training.startSeparationM).toBe(8000);
      expect(scenario).toEqual({...training,id:"air-quake",startSeparationM:4000});
      const sim=new DogfightSimulation(scenario);
      const [blue,red]=sim.state.aircraft;
      expect(blue!.position.distanceTo(red!.position)).toBe(4000);
      expect([blue!.airframe,red!.airframe]).toEqual([a,b]);
      const recorder=new ReplayRecorder(scenario,{});
      recorder.captureNow(sim.state);
      for (let tick=0;tick<30;tick++) sim.step();
      recorder.captureNow(sim.state);
      expect(recorder.replay.frames.map(frame=>frame.tick)).toEqual([0,30]);
      expect(sim.state.time).toBeCloseTo(.25,12);
      expect(sim.state.finished).toBe(false);
    }
  });
});

describe("quiet cockpit",()=>{
  it("suppresses undefined airflow directions on the runway and preserves signed angles in flight",()=>{
    for (const id of AIRFRAME_IDS) {
      const jet=createFreeFlight(id).aircraft[0]!;
      const name=id==="su27s"?"A":"AOA";
      for (const speed of [-1,-1e-5,0,1e-5,1]) {
        jet.velocity.set(0,0,speed);
        jet.aoaRad=Math.PI;
        expect(alphaLabel(jet,name)).toBe("");
      }
      jet.velocity.set(0,0,120);
      for(const angle of [-179,-10,0,14,179]) {
        jet.aoaRad=angle*Math.PI/180;
        expect(alphaLabel(jet,name)).toBe(name+" "+angle+".0");
      }
    }
    expect(tenths(-.0499)).toBe("0.0");
    expect(tenths(-.05)).toBe("-0.1");
  });
  it("reserves the landscape touch buttons and side cutouts at phone and tablet widths",()=>{
    for (let width=480;width<=1536;width++) {
      const {stores,engine}=instrumentColumns(width,width*.17,true);
      const inset=width>=740 ? 59 : width>=640 ? 20 : 0;
      const toolbarRight=(width>1100 ? 222 : 108)+inset;
      expect(stores-11-toolbarRight).toBeGreaterThanOrEqual(6);
      expect(width-Math.max(12,inset)-62-engine).toBeGreaterThanOrEqual(6);
      expect(engine-stores).toBeGreaterThanOrEqual(240);
    }
  });
  it("keeps runway paint unobscured through touchdown and a low pass in both directions",()=>{
    const jet=createFreeFlight("f16c",[],undefined,"final").aircraft[0]!;
    expect(runwayCueOpacity(jet)).toBe(1);
    for (const direction of [1,-1]) {
      let last = 1;
      for (let before=1400;before>=-2*BASE.halfLength;before-=10) {
        jet.position.set(BASE.x,BASE.height+Math.max(2,(before+280)*.053),
          BASE.z + direction*(BASE.halfLength+before));
        const opacity = runwayCueOpacity(jet);
        expect(opacity).toBeLessThanOrEqual(last);
        expect(opacity).toBeGreaterThanOrEqual(Math.max(0,last-.02));
        if (before <= 250) expect(opacity).toBe(0);
        last = opacity;
      }
    }
    jet.position.y+=450;
    expect(runwayCueOpacity(jet)).toBe(1);
  });
  it("plays contact, gear and ring events once, without replaying them after a checkpoint",()=>{
    const s=createFreeFlight("f16c",[ring],undefined,"airborne").sortie;
    let sample=airfieldAudio(s,0);
    expect(sample).toMatchObject({gearStopped:false,touchdown:false,passed:undefined});
    s.gearTicks=GEAR_TICKS/2;
    sample=airfieldAudio(s,1,sample);
    expect(sample.gearStopped).toBe(false);
    s.gearTicks=GEAR_TICKS;
    s.vehicles[0]!.cleared=1.6;
    sample=airfieldAudio(s,2,sample);
    expect(sample).toMatchObject({gearStopped:true,touchdown:false,passed:"Ring"});
    s.phase="rollout";
    sample=airfieldAudio(s,3,sample);
    expect(sample).toMatchObject({gearStopped:false,touchdown:true,passed:undefined});
    for (const next of [airfieldAudio(s,4,sample),airfieldAudio(s,2,sample),
      airfieldAudio({...s,gearTicks:0},12,sample)]) {
      expect(next).toMatchObject({gearStopped:false,touchdown:false,passed:undefined});
    }
  });
  it("renders no status panel or waypoint on the ground, in either runway mode",()=>{
    for (const flight of [createFreeFlight("f16c",[ring,balloon]),createSortie("su27s")]) {
      for (const phase of ["departure","rollout"] as const) {
        flight.sortie.phase=phase;
        expect(render(<SortiePanel state={flight} viewer={viewer}/>)).toBe("");
        expect(configuration(flight.sortie)).toEqual({gear:"",brake:""});
        expect(fieldAlert(flight.sortie,flight.aircraft[0]!)).toBe("");
        const svg=render(<FlightDisplay stateRef={{current:flight}} viewerRef={viewer} followId="blue-1" detailsOpen={false}/>);
        expect(svg).not.toMatch(/On runway|On course|Gear down|Rollout|GUN 511|THR 85/);
      }
    }
  });
  it("leaves open sky clear and supplies a single cue for a chosen destination",()=>{
    const f=createFreeFlight("f5e",[],undefined,"airborne");
    expect(render(<SortiePanel state={f} viewer={viewer}/>)).toBe("");
    expect(progress(f.sortie)).toBe("");
    f.sortie.freeFlight!.home=true;
    const html=render(<SortiePanel state={f} viewer={viewer}/>);
    expect(html).toContain("ground-cues");
    expect(html).not.toMatch(/sortie-guide|sortie-map|<button/);
    const final=createFreeFlight("f5e",[ring],undefined,"final");
    expect(navCaption(final.sortie,final.aircraft[0]!)).toBe("RWY 18  6.0 KM");
    const circuit=createFreeFlight("f5e",[ring],undefined,"airborne");
    expect(navCaption(circuit.sortie,circuit.aircraft[0]!)).toMatch(/^RING 1/);
  });
  it("annunciates each gear direction and brake deployment until the underlying state clears",()=>{
    const f=createFreeFlight("m2000c");
    const s=f.sortie;
    s.brake=true;
    expect(configuration(s)).toEqual({gear:"",brake:"BRK"});
    s.phase="flight";
    s.brake=false;
    expect(configuration(s,20)).toEqual({gear:"GEAR",brake:"SPD BRK"});
    expect(configuration(undefined,20)).toEqual({gear:"",brake:"SPD BRK"});
    for (let i=1;i<GEAR_TICKS;i++) {
      s.gearTicks=i;
      for (const gearDown of [true,false]) {
        s.gearDown=gearDown;
        expect(configuration(s).gear).toBe(gearDown ? "GEAR EXT" : "GEAR RET");
      }
    }
    s.gearTicks=0;
    expect(configuration(s)).toEqual({gear:"",brake:""});
  });
  it("warns on a low inbound gear-up pass and suppresses it on departure",()=>{
    const f=createFreeFlight("f16c",[],undefined,"final"), jet=f.aircraft[0]!;
    const s=f.sortie;
    jet.position.set(BASE.x,BASE.height+80,BASE.z-2500);
    expect(fieldAlert(s,jet)).toBe("");
    s.gearDown=false;
    s.gearTicks=0;
    expect(fieldAlert(s,jet)).toBe("CHECK GEAR");
    jet.velocity.y=2;
    expect(fieldAlert(s,jet)).toBe("");
    jet.velocity.y=-3;
    jet.velocity.z*=-1;
    expect(fieldAlert(s,jet)).toBe("");
    jet.velocity.z*=-1;
    jet.position.x+=250;
    expect(fieldAlert(s,jet)).toBe("");
  });
  it("uses each map's real boundary and only warns while heading out",()=>{
    for (const f of [createFreeFlight("f16c"),createSortie("jas39c")]) {
      const s=f.sortie, jet=f.aircraft[0]!;
      const radius=s.freeFlight?FLIGHT_RADIUS:MISSION_RADIUS;
      for (let i=0;i<72;i++) {
        const a=2*Math.PI*i/72;
        jet.position.set(WORLD.x+(radius-2300)*Math.cos(a),1300,WORLD.z+(radius-2300)*Math.sin(a));
        jet.velocity.set(120*Math.cos(a),0,120*Math.sin(a));
        expect(fieldAlert(s,jet)).toBe("LIMIT 2.3 KM");
        jet.velocity.negate();
        expect(fieldAlert(s,jet)).toBe("");
      }
    }
  });
  it("makes Fire and selection available immediately, with or without a map layout",()=>{
    const input=new PilotInput(DEFAULT_SETTINGS);
    input.scheme="touch";
    for (const points of [[],[ring],[balloon],[ring,balloon]]) {
      const f=armed(createFreeFlight("su27s",points));
      const controls=()=>render(<TouchControls input={input} extra={false} view="chase" setView={noop}
        sortie gearDown canCycle selected={selectionLabel(f.sortie.stores)}/>);
      const markup=controls();
      for (const name of ["Gear","Throttle","Brake","Flight stick","Rudder left","Change camera","Fire","Next weapon, selected GUN"]) {
        expect(markup).toContain(name);
      }
      expect(markup).not.toMatch(/touch-mode|Weapons|touch-add/);
      input.queueStore("next");
      stepSortie(f, f.aircraft[0]!.commandedControls, input.groundControls());
      expect(controls()).toContain("Next weapon, selected FAB-500 M-62");
      expect(controls()).toContain("Fire");
      expect(emptyPractice(f.sortie)).toBe(!points.some(point => point.kind === "Balloon"));
    }
  });
  it("arms the J-10A in every mode like the other jets", () => {
    const setup = setupFromSearch("?jet=j10a&livery=bayi&fuel=41&start=final&mode=free");
    expect(setup).toMatchObject({mode:"free", aircraft:"j10a", start:"final", liveries:{j10a:"bayi"}});
    expect(setupFromSearch(setupToSearch(setup))).toEqual(setup);
    expect(setupFromSearch("?jet=j10a").mode).toBe("training");
    const editor = render(<LoadoutEditor initial={setup} apply={noop} cancel={noop}/>);
    expect(editor).toContain("Start from");
    expect(editor).toContain("Gun · 200");
    expect(editor).toContain("Apply loadout");
    const controls = render(<TouchControls input={new PilotInput()} view="chase" setView={noop} sortie extra={false}/>);
    expect(controls).toContain("Fire");
    const jet = createFreeFlight(setup.aircraft, [], setup.mission, setup.start);
    expect(jet.aircraft[0]!.ammo).toBe(200);
    expect(jet.aircraft[0]!.engine.fuelKg).toBeCloseTo(.41 * 3200, 6);
    for (const {value:mode} of MODES) {
      const duel = readSetup({mode, jet:"j10a", enemy:"j10a"});
      expect(duel).toMatchObject({mode, aircraft:"j10a", enemyAircraft:"j10a"});
    }
  });

  it("names the modes a quick-match loadout points to as the mode menu does", () => {
    const html = render(<LoadoutEditor initial={readSetup({mode:"quick"})} apply={noop} cancel={noop}/>);
    for (const mode of ["airquake","sortie","free"] as const) {
      expect(html).toContain(">" + MODES.find(m => m.value === mode)!.label + "</button>");
    }
  });

  it("offers the correct stations and starting fuel before launch",()=>{
    for (const mode of ["free","sortie"] as const) {
      const setup=readSetup({mode,jet:"f16c",mission:{preset:"cas",fuel:41}});
      const html=render(<LoadoutEditor initial={setup} apply={noop} cancel={noop}/>);
      expect(html).toContain("Close support");
      expect(html).toContain('aria-label="Station 3, LAU-68"');
      expect(html).toContain('aria-label="Station 7, LAU-68"');
      expect(html).toContain('aria-label="Station 4, Mk 82 Snakeye"');
      expect(html).toContain('value="41"');
      expect(html).toContain("Apply loadout");
      const plan=render(<FlightPlan setup={setup} update={noop} open={noop} go={noop}/>);
      expect(plan).toContain("Close support · 41% fuel");
      const restored=toMatchSetup(setupFromSearch(setupToSearch(setup)));
      expect(restored.mission).toEqual(setup.mission);
      const state=mode==="free"?createFreeFlight(setup.aircraft,[],restored.mission):createSortie(setup.aircraft,restored.mission);
      expect(state.sortie.stores.groups).toEqual(["lau68","mk82se"]);
    }
  });
});

describe("flight menus and bindings",()=>{
  it("only gives touch pilots clickable end-of-flight controls",()=>{
    for (const scheme of ["desktop", "gamepad"] as const) {
      const html=render(<EndFlight scheme={scheme} onEnd={noop} next={noop}/>);
      expect(html).not.toMatch(/<button|tabindex|role="button"/i);
      expect(html).toContain(scheme === "desktop" ? "<kbd>Esc</kbd>" : "<kbd>Start</kbd>");
      expect(html).toContain("<kbd>Enter</kbd> Next round");
    }
    const touch=render(<EndFlight scheme="touch" onEnd={noop} next={noop}/>);
    expect(touch.match(/<button/g)).toHaveLength(2);
    expect(touch).not.toContain("<kbd>");
    expect(render(<EndFlight scheme="desktop" onEnd={noop}/>)).toContain("<kbd>Esc</kbd> End flight");
  });

  it("provides checkpoint and restart actions only in free flight, with controls tucked away",()=>{
    for (const mode of ["free","sortie","airquake","training"] as const) {
      const state=mode==="free"?createFreeFlight("f16c"):mode==="sortie"?createSortie("f16c"):createNeutralMerge();
      const match={state,scheme:"desktop",inputSettings:DEFAULT_SETTINGS,checkpointTime:mode==="free"?12:undefined} as LiveMatch;
      const html=render(<FlightMenu match={match} setup={readSetup({mode})}
        audio={{volume:40,setVolume:noop}} display={{view:"chase",setView:noop,instruments:true,setInstruments:noop}}
        aircraft="F-16C" series={EMPTY_SERIES} resume={noop} openMap={noop} controls={noop}
        loadout={noop} replay={noop} review={noop} restart={noop} save={noop} restore={noop} leave={noop}/>);
      for (const label of ["Resume","Restart","Camera","HUD","Sound","Controls","Hangar"]) expect(html).toContain(label);
      expect(html).not.toContain("Stick travel");
      expect(html.includes("Flight map")).toBe(mode==="free"||mode==="sortie");
      expect(html).not.toContain("Weapons");
      expect(html).not.toContain('data-menu-key="KeyX"');
      expect(html.includes("Instant replay")).toBe(mode==="airquake"||mode==="training");
      expect(html.includes("Restore 0:12")).toBe(mode==="free");
      expect(html.includes("Restart from")).toBe(mode==="free" || mode==="sortie");
      expect(html.includes("series-line")).toBe(mode==="airquake");
    }
  });

  it("keeps landing data off the pause screen until the first actual touchdown",()=>{
    const log={landings:0,airborne:true};
    expect(render(<LandingLog log={log}/>)).toBe("");
    const last={time:26,runway:"36" as const, rightOfCentreM:-7.2,fromThresholdM:120.4,sinkMps:1.91,speedMps:65};
    const html=render(<LandingLog log={{landings:1,airborne:false,last}}/>);
    for (const label of ["Landing 1","RWY 36","120 m","1.9 m/s","7 m L"]) expect(html).toContain(label);
    const off=render(<LandingLog log={{landings:2,airborne:false,last:{...last,runway:undefined}}}/>);
    expect(off).toContain("Off strip");
    expect(off).not.toContain("threshold");
  });

  it("shows the launch aircraft in all free flight maps and keeps planning editable",()=>{
    for (const start of ["runway","airborne","final"]) {
      const planned = render(<FlightMap brief={readSetup({mode:"free",start})} save={noop} cancel={noop}/>);
      expect(planned).toContain("Centre on aircraft");
      expect(planned).toContain("Save layout");
      expect(planned).not.toMatch(/Guide to runway|Reset targets|Resume flight/);
    }
  });
  it("presents the mission chart as read-only during planning and flight",()=>{
    const f=createSortie("fa18c");
    f.sortie.vehicles[1]!.cleared=1;
    const saved=render(<FlightMap brief={readSetup({mode:"sortie"})} save={noop} cancel={noop}/>);
    const paused=render(<FlightMap flight={f.sortie} jet={f.aircraft[0]} save={noop} cancel={noop}/>);
    expect(saved).toContain("Back to hangar");
    expect(paused).toContain("Resume flight");
    expect(paused).toContain("1 / 5 cleared");
    for (const html of [saved,paused]) {
      expect(html).toContain("Mission map");
      expect(html).not.toMatch(/Place on map|Save layout|Reset targets|Clear all|Enter places|height above ground/i);
    }
  });

  it("keeps existing H bindings, live help and map shortcuts in sync",()=>{
    const legacy={...DEFAULT_KEYS,gear:"KeyH"} as Record<string,string>;
    delete legacy["hud"];
    const bindings=readBindings(legacy);
    expect(bindings.gear).toBe("KeyH");
    expect(bindings.hud).toBe("KeyG");
    const pilot=new PilotInput({...DEFAULT_SETTINGS,bindings:rebind(bindings,"map","KeyJ")});
    pilot.scheme="desktop";
    const rows=flightBindings({scheme:pilot.scheme,settings:pilot.settings,sortie:true,weapons:"guns"});
    expect(rows.find(row=>row.action==="Next weapon")).toMatchObject({essential:true,keys:["T"]});
    expect(rows.find(row=>row.action==="Mission map")?.keys).toEqual(["J"]);
    expect(rows.find(row=>row.action==="Show / hide HUD")?.keys).toEqual(["G"]);
    expect(render(<FlightTools input={pilot} open={noop} map={noop}/>)).toContain("Flight map · J");
    expect(render(<FlightTools input={pilot} open={noop}/>)).not.toContain("Flight map");
    expect(rows.find(row=>row.action==="Cockpit / chase")?.keys).toEqual(["F1","F2"]);
  });

  it("never starts a flight in an unintended track or inspection camera",()=>{
    try {
      for (const value of ["cockpit","chase","track","arena","free",undefined,"unknown"]) {
        vi.stubGlobal("localStorage",{getItem:()=>value});
        expect(preferredView()).toBe(value==="cockpit"?"cockpit":"chase");
      }
      vi.stubGlobal("localStorage",{getItem(){throw Error("blocked");}});
      expect(preferredView()).toBe("chase");
    } finally { vi.unstubAllGlobals(); }
  });

  it("ignores pad presses held over menu boundaries and re-arms them on release",()=>{
    const pad={index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},()=>({value:0,pressed:false}))};
    vi.stubGlobal("navigator",{getGamepads:()=>[pad]});
    try {
      const pilot=new PilotInput(DEFAULT_SETTINGS);
      pilot.scheme="gamepad";
      const off=pilot.menuControls();
      for (const [button,command] of [[0,"accept"],[1,"back"],[9,"start"],[12,"up"],[13,"down"],[14,"left"],[15,"right"]] as const) {
        pad.buttons[button]!.pressed=true;
        const on=pilot.menuControls();
        expect(padCommand(on,off)).toBe(command);
        expect(padCommand(on,on)).toBeUndefined();
        expect(padCommand(off,on)).toBeUndefined();
        pad.buttons[button]!.pressed=false;
      }
      for (const id of [0,1,2,3,12,14]) pad.buttons[id]!.pressed=true;
      pilot.setFlightActive(true);
      for (let i=0;i<5;i++) {
        expect(pilot.sample(.01)).toMatchObject({fire:false,flare:false});
        expect(pilot.groundControls()).toMatchObject({brake:false,gear:false});
        expect(pilot.cameraButton()).toBe(false);
        expect(pilot.mapButton()).toBe(false);
      }
      pad.buttons.forEach(b=>b.pressed=false);
      pilot.sample(.01);
      pilot.groundControls();
      for (const id of [0,1,2]) pad.buttons[id]!.pressed=true;
      expect(pilot.sample(.01)).toMatchObject({fire:true,flare:true});
      expect(pilot.groundControls().brake).toBe(true);
    } finally {vi.unstubAllGlobals();}
  });
});
