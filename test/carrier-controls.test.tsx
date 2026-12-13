import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { CARRIER_ID, landingX } from "../src/sim/carrier-layout";
import { CarrierDeck } from "../src/sim/carrier-motion";
import { AIM_Z } from "../src/sim/carrier-start";
import { createFreeFlight, createSortie, destination, chooseDestination, stepSortie } from "../src/sim/sortie";
import { deckGeometry } from "../src/viewer/carrier-deck";
import { CarrierControls } from "../src/ui/components/CarrierControls";
import { FlightMap } from "../src/ui/components/FlightMap";
import { progress } from "../src/ui/flightSession";
import { LandingLog } from "../src/ui/components/FlightMenu";
import { plotCarrier, hitsCarrier } from "../src/ui/components/CarrierSymbol";
import { frameChart } from "../src/ui/flightChart";
import { deckNotice, deckReadout, navCaption } from "../src/ui/flightInstruments";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { forAircraft, readSetup, setupFromSearch, setupToSearch, startChoices, withBase } from "../src/ui/setup";

it("selects and restores a naval jet for every deck start and frees shore choices", () => {
  for (const {value:start} of startChoices(CARRIER_ID)) {
    const setup = withBase(readSetup({mode:"free",start}),CARRIER_ID);
    expect(setupFromSearch(setupToSearch(setup))).toMatchObject({aircraft:"fa18c",start,base:CARRIER_ID});
    expect(forAircraft({...setup,aircraft:"f15c"}).base).not.toBe(CARRIER_ID);
    expect(createFreeFlight("fa18c",[],undefined,start,CARRIER_ID).sortie.carrier?.onDeck)
      .toBe(start === "runway" || start === "ramp");
  }
  expect(setupFromSearch("?base=kestrel")).toMatchObject({mode:"free",aircraft:"fa18c"});
  expect(createFreeFlight("f15c",[],undefined,"runway",CARRIER_ID).sortie.homeBase).not.toBe(CARRIER_ID);
});

it("tracks the chosen carrier through a turn, then hands steering back to the flight", () => {
  const state = createFreeFlight("fa18c",[],undefined,"airborne");
  const s = state.sortie, jet = state.aircraft[0]!;
  const shore = destination(s,jet.position);
  chooseDestination(s,CARRIER_ID);
  for (const t of [0,980,1600]) {
    s.carrier!.time = t;
    const deck = new CarrierDeck(t);
    expect(destination(s,jet.position)).toEqual(deck.world(landingX(AIM_Z),0,AIM_Z));
    expect(navCaption(s,jet)).toMatch(/^KESTREL /);
    const plot = plotCarrier(frameChart(deck.origin,500),{width:800,height:600},t);
    expect(hitsCarrier(plot,{x:plot.x,y:plot.y},10)).toBe(true);
  }
  chooseDestination(s,undefined);
  expect(destination(s,jet.position)).toEqual(shore);
});

it("briefs the Hornet on deck recovery and follows a diversion after Coastal run", () => {
  const state = createSortie("fa18c",undefined,"runway",CARRIER_ID);
  const s = state.sortie;
  const chart = () => render(<FlightMap flight={s} jet={state.aircraft[0]} save={()=>{}} cancel={()=>{}}/>);
  expect(chart()).toContain("Kestrel or a runway");
  for (const point of s.vehicles) point.cleared = 1;
  s.focus = -1;
  expect(progress(s)).toBe("Land and stop on Kestrel");
  expect(chart()).toContain(progress(s));
  chooseDestination(s,"corran");
  expect(progress(s)).toBe("Land and stop on a runway");
  expect(chart()).toContain(progress(s));
});

it("separates airspeed from taxi speed and cues the actual bar pickup", () => {
  const state = createFreeFlight("fa18c",[],undefined,"runway",CARRIER_ID);
  const s = state.sortie, jet = state.aircraft[0]!, op = s.carrier!;
  const knots = 3600/1852;
  expect(jet.velocity.length()*knots).toBeGreaterThan(24);
  expect(deckReadout(s,jet,knots)).toBe("DECK 0");
  op.shuttle = undefined;
  jet.velocity.z += 4;
  expect(deckReadout(s,jet,knots)).toBe("DECK 8");
  expect(deckNotice(s,jet)).toMatch(/CAT 1 +SLOW/);
  jet.velocity.z -= 4;
  jet.position.x += 1.8;
  expect(deckNotice(s,jet)).toMatch(/CAT 1 +ALIGN/);
  jet.position.x -= 1.8;
  stepSortie(state,{...jet.controls},{gear:false,brake:true});
  expect(deckNotice(s,jet)).toBe("CAT 1");
  op.onDeck = false;
  expect(deckReadout(s,jet,knots)).toBe("");
});

it("sends each pilot action once and forgets pending inputs when a menu opens", () => {
  const pilot = new PilotInput(DEFAULT_SETTINGS);
  pilot.setKey("KeyK",true);
  pilot.setKey("KeyI",true);
  expect(pilot.groundControls()).toMatchObject({hook:true,catapult:true});
  const released = {gear:false,brake:false};
  expect(pilot.groundControls()).toEqual(released);
  pilot.queueCatapult();
  pilot.setFlightActive(false);
  expect(pilot.groundControls()).toEqual(released);
  const buttons = Array.from({length:16},()=>({pressed:false}));
  vi.stubGlobal("navigator",{getGamepads:()=>[{index:0,connected:true,axes:[0,0,0,0],buttons}]});
  try {
    pilot.scheme = "gamepad";
    buttons[10]!.pressed = true;
    pilot.setFlightActive(true);
    expect(pilot.groundControls()).toEqual(released);
    buttons[10]!.pressed = false;
    buttons[8]!.pressed = true;
    expect(pilot.groundControls()).toEqual({...released,catapult:true});
    buttons[10]!.pressed = true;
    expect(pilot.groundControls()).toEqual({...released,hook:true});
    expect(pilot.groundControls()).toEqual(released);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps key prompts non-interactive and shows the eligible touch action", () => {
  const state = createFreeFlight("fa18c",[],undefined,"runway",CARRIER_ID);
  const pilot = new PilotInput(DEFAULT_SETTINGS);
  const draw = () => render(<CarrierControls state={state} input={pilot}/>);
  pilot.scheme = "desktop";
  expect(draw()).toContain("Throttle up");
  expect(draw()).not.toContain("<button");
  pilot.scheme = "touch";
  expect(draw()).toContain("Disconnect");
  state.aircraft[0]!.controls.throttle = 1;
  expect(draw()).toContain("Launch");
  expect(draw()).not.toContain("Disconnect");
  const summary = render(<LandingLog log={{airborne:false,landings:1,last:{
    time:30,base:CARRIER_ID,wire:2,sinkMps:3.5,speedMps:52,fromThresholdM:60,rightOfCentreM:0,
  }}}/>);
  expect(summary).toContain("Wire 2");
  expect(summary).toContain("Kestrel");
  expect(summary).not.toContain("Off strip");
});

it("lets touch release a snagged wire at idle even without a logged landing", () => {
  const state = createFreeFlight("fa18c",[],undefined,"ramp",CARRIER_ID);
  const op = state.sortie.carrier!;
  op.hookDown = true;
  op.cable = {wire:2,payout:0};
  const pilot = new PilotInput(DEFAULT_SETTINGS);
  pilot.scheme = "touch";
  const draw = () => render(<CarrierControls state={state} input={pilot}/>);
  expect(draw()).toContain("Release");
  pilot.queueHook();
  stepSortie(state,{...state.aircraft[0]!.controls},pilot.groundControls());
  expect(op.cable).toBeUndefined();
  expect(draw()).toContain("Hook");
});

it("faces the deck upward and maps every deck vertex into the painted plan", () => {
  const geometry = deckGeometry();
  const uv = geometry.getAttribute("uv"), normal = geometry.getAttribute("normal");
  for (let i=0; i<normal.count; ++i) {
    expect(normal.getY(i)).toBe(1);
    expect(Math.max(Math.abs(uv.getX(i)-.5),Math.abs(uv.getY(i)-.5))).toBeLessThanOrEqual(.5);
  }
  geometry.dispose();
});
