import { airPrimary, hudNotice, leaking, missionStation } from "../flightCues";
import { airStore } from "../../sim/loadout";
import { failedOf, missileStore } from "../../sim/weapons/inventory";
import { thumbZones } from "../input/touch";
import { alphaLabel, configuration, deckReadout, fieldAlert, flapLabel, instrumentColumns, tenths, touchReadouts, trimLabel } from "../flightInstruments";
import type { PilotInput } from "../input/pilot-input";
import { Su27Instruments, type Su27Display } from "./Su27Instruments";
import { applyHudStyle, type HudStyle } from "../hudStyles";
import { useEffect, useRef, type RefObject } from "react";
import { Vector3 } from "three";
import { atmosphere, calibratedAirspeedFromMach } from "../../sim/atmosphere";
import { bodyAxes } from "../../sim/flight-model";
import { rwrContacts, type RwrContact } from "../../sim/rwr";
import { airframe, missileSpec } from "../../sim/airframes";
import { guidanceOf, selectedMissile } from "../../sim/missile";
import { helmetSight } from "../../sim/weapons/radar";
import { totalFuelKg } from "../../sim/external-stores";
import { weaponCueMarkup } from "../weaponCues";
import { hudView } from "../cueLayout";
import type { AircraftState, MatchState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import { clamp, radians } from "../../math";
import { vehicleSpeed, VEHICLES, type GroundVehicle } from "../../sim/ground-vehicle";

const FEET = 3.28084;
const KNOTS = 1.94384;
const HUD_RANGE = 1_000;
const HUD_FIELD_DEG = { horizontal: 34, vertical: 32 };

const CONTROL_BOX_HALF = 22;
const RWR_RADIUS = 32;
const BINGO_KG = 450;

/** Shared projection and readouts for the lab, live flight and replays. */
export function FlightDisplay({
  stateRef,
  viewerRef,
  followId,
  detailsOpen,
  pilot,
  showControls = false,
}: {
  stateRef: RefObject<MatchState | undefined>;
  viewerRef: RefObject<DogfightViewer | undefined>;
  followId: string;
  detailsOpen: boolean;
  pilot?: PilotInput;
  showControls?: boolean;
}) {
  const su27 = useRef<Su27Display>(null);
  const root = useRef<SVGSVGElement>(null);
  const conformal = useRef<SVGGElement>(null);
  const ladder = useRef<SVGGElement>(null);
  const flightPath = useRef<SVGGElement>(null);
  const speedTicks = useRef<SVGGElement>(null);
  const altTicks = useRef<SVGGElement>(null);
  const headingTicks = useRef<SVGGElement>(null);
  const text = useRef<Record<string, SVGTextElement | null>>({});
  const throttleFill = useRef<SVGRectElement>(null);
  const stickDot = useRef<SVGCircleElement>(null);
  const rudderBar = useRef<SVGRectElement>(null);
  const aoaBracket = useRef<SVGGElement>(null);
  const hudField = useRef<SVGEllipseElement>(null);
  const rwrContactsGroup = useRef<SVGGElement>(null);
  const missileWarning = useRef<SVGGElement>(null);
  const weaponCues = useRef<SVGGElement>(null);
  const summaryPlate = useRef<SVGRectElement>(null);
  const groups = useRef<Record<string, SVGGElement | null>>({});
  const rendered = useRef<Record<string, string>>({});
  const details = useRef(detailsOpen);
  details.current = detailsOpen;

  useEffect(() => {
    let frame = 0;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      const state = stateRef.current;
      const viewer = viewerRef.current;
      const svg = root.current;
      if (!state || !viewer || !svg) return;
      const own = state.aircraft.find((aircraft) => aircraft.id === followId);
      const width = svg.clientWidth;
      const height = svg.clientHeight;
      if (!own || !width || !height) return;

      const frameSpec = airframe(own.airframe);
      const style = applyHudStyle(svg, frameSpec.id);
      const drive = state.sortie?.drive;
      const cockpit = !drive && hudView(viewer.viewMode);
      const view = cockpit ? "cockpit" : "outside";
      if (svg.dataset.view !== view) svg.dataset.view = view;
      const box = layout(groups.current, width, height, details.current, style, cockpit);

      const axes = bodyAxes(own.orientation);
      const speed = own.velocity.length();
      const air = atmosphere(own.position.y);
      const trueAirspeedMps = own.mach * air.speedOfSoundMps;
      const cas = calibratedAirspeedFromMach(own.mach, air.pressurePa);
      const heading = compass(axes.nose);

      let summaryChanged = false;
      const set = (key: string, value: string) => {
        const node = text.current[key];
        if (!node || node.textContent === value) return;
        node.textContent = value;
        if (key.startsWith("sum")) summaryChanged = true;
      };

      const speedScale = style.metric ? 3.6 : KNOTS;
      const indicated = cas * speedScale;
      const deck = deckReadout(state.sortie,own,speedScale);
      const altitudeScale = style.metric ? 1 : FEET;
      const speedUnit = style.metric ? "KM/H" : "KT";
      const altUnit = style.metric ? "M" : "FT";
      const airspeed = String(Math.round(indicated));
      set("speedUnit", speedUnit);
      set("altUnit", altUnit);
      set("cas", airspeed);
      set("mach", deck || `M ${own.mach.toFixed(2)}`);
      set("g", `G ${tenths(own.loadFactor)}`);
      set("aoa", alphaLabel(own,"AOA"));
      const altitude = String(Math.round(own.position.y * altitudeScale));
      set("alt", style.readout === "split" ? altitude.padStart(3, "0").slice(0, -2) : altitude);
      set("fine", style.readout === "split" ? altitude.padStart(3, "0").slice(-2) : "");
      set("agl", `R ${Math.round(own.heightAboveGroundM * altitudeScale)}`);
      const rate = Math.round(own.velocity.y * (style.metric ? 1 : FEET * 60));
      set("vs", `${rate >= 0 ? "+" : ""}${rate}`);
      set("heading", String(Math.round(heading) % 360).padStart(3, "0"));
      const throttle = throttleLabel(own.engine.afterburner, own.controls.throttle);
      set("throttleLabel", throttle);
      const fuel = Math.round(totalFuelKg(state, own));
      const leak = leaking(own, fuel);
      const fuelLabel = leak ? `LEAK ${fuel}` : fuel < BINGO_KG ? `BINGO ${fuel}` : `FUEL ${fuel}`;
      const fuelClass = leak || fuel < BINGO_KG ? "hud-sub hud-caution" : "hud-sub";
      set("fuel", fuelLabel);
      text.current["fuel"]?.setAttribute("class", fuelClass);

      const mission = state.sortie;
      const stores = mission?.stores;
      const armed = mission ? mission.opponents.length > 0 || mission.stores.air.length > 0 : own.stores.missileStations > 0;
      const showStations = !!stores && (stores.groups.length > 0 || stores.air.length > 0);
      const safe = stores ? !!stores.safe : airPrimary(own, pilot) === "safe";
      const selected = stores?.selected ?? (airPrimary(own, pilot) === "missile" ? 1 : 0);
      const missionAir = !!stores && stores.air.length > 0;
      const caret = missionAir ? Math.min(selected, 1) : selected;
      text.current["ammo"]?.setAttribute("data-selection", safe ? "safe" : String(selected));
      groups.current["active"]?.setAttribute("transform", "translate(0 " + caret * 15 + ")");
      groups.current["active"]?.setAttribute("display", !safe && (showStations || armed) ? "inline" : "none");
      groups.current["srm"]?.setAttribute("display", (armed || showStations) ? "inline" : "none");
      groups.current["rwr"]?.setAttribute("display", armed ? "inline" : "none");
      const config = configuration(mission,own.airbrakeTicks);
      const cleanAuto = own.flcs.flapMode === "AUTO" && !own.flcs.flapSetting && !mission?.gearDown;
      const flap = cleanAuto ? "" : [flapLabel(own.flcs,frameSpec.aero.highLift?.travelRad),trimLabel(own.flcs)].filter(Boolean).join(" ");
      const gearAndFlaps = config.gear && flap ? config.gear + " " + flap : config.gear || flap;
      set("gear", gearAndFlaps);
      set("brake", config.brake);
      const alert = mission ? fieldAlert(mission, own) : "";
      set("fieldAlert", alert);
      const gun = "GUN " + own.ammo;
      set("ammo", safe ? "SAFE" : gun);
      const missile = own.stores.missileStations > 0 ? missileLine(own) : "";
      const station = (index: number) => stores && airStore(stores) && index === selected ? missile : stores ? missionStation(stores, index) : "";
      if (stores && showStations) {
        set("missiles", station(missionAir ? Math.max(selected, 1) : 1));
        set("flares", missionAir ? "FLR " + own.stores.flares : station(2));
        set("chaff", "CHF " + own.stores.chaff);
      }
      let inbound: RwrContact | undefined;
      if (armed) {
        if (!mission) {
          set("missiles", missile);
          set("flares", "FLR " + own.stores.flares);
          set("chaff", "CHF " + own.stores.chaff);
        }
        const contacts = rwrContacts(state, own.id);
        drawRwr(rwrContactsGroup.current, rendered.current, contacts);
        inbound = contacts
          .filter((contact) => contact.kind === "missile")
          .sort((a, b) => (a.timeToGoS ?? Infinity) - (b.timeToGoS ?? Infinity))[0];
      }
      missileWarning.current?.setAttribute("visibility", inbound ? "visible" : "hidden");
      if (inbound) {
        const range = cockpit ? `  ${(inbound.rangeM / 1_000).toFixed(1)} KM` : "";
        set("warning", `MISSILE ${clock(inbound.bearingDeg)} O'CLOCK${range}`);
      }
      const stalled = own.alive && own.heightAboveGroundM > 3 && trueAirspeedMps > 1 &&
        Math.abs(own.aoaRad) > frameSpec.aero.clMaxAlphaRad;
      text.current["stall"]?.setAttribute("visibility", stalled ? "inherit" : "hidden");
      const degraded = hudNotice(own, state.time);
      text.current["hudNotice"]?.setAttribute("visibility", degraded ? "inherit" : "hidden");
      let row = 0;
      for (const [key, shown] of [["fieldAlert", !!alert], ["stall", stalled], ["hudNotice", degraded], ["missileWarning", !!inbound]] as const) {
        const node = key === "missileWarning" ? missileWarning.current : text.current[key];
        if (shown) node?.setAttribute("transform", `translate(0 ${row++ * 15})`);
      }
      if (box.summary) {
        const rise = box.summary.up ? -15 * row - 8 : SUMMARY_HEIGHT + 6;
        groups.current["warning"]?.setAttribute("transform", `translate(${box.summary.x.toFixed(1)} ${(box.summary.y + rise).toFixed(1)})`);
      }

      groups.current["warning"]?.setAttribute("display", drive ? "none" : "inline");
      if (drive) {
        for (const [key, value] of Object.entries(driveSummary(drive))) set(key, value);
        text.current["sumConfig"]?.setAttribute("y", "30");
      } else if (!cockpit) {
        set("sumSpeed", airspeed + " " + speedUnit);
        set("sumAlt", deck ? deck + " " + speedUnit : altitude + " " + altUnit);
        set("sumHeading", "HDG " + String(Math.round(heading) % 360).padStart(3, "0"));
        set("sumG", `G ${tenths(own.loadFactor)}`);
        set("sumThrottle", throttle);
        set("sumFuel", fuelLabel);
        text.current["sumFuel"]?.setAttribute("class", fuelClass);
        const selection = safe ? "SAFE" : stores && showStations
          ? selected > 0 ? station(selected) : gun
          : airPrimary(own, pilot) === "missile" ? missile : gun;
        set("sumWeapon", selection);
        set("sumConfig", (gearAndFlaps + " " + config.brake).trim());
        text.current["sumConfig"]?.setAttribute("y", selection ? "60" : "45");
      }
      if (!cockpit) {
        const plate = summaryPlate.current;
        const lines = groups.current["summaryLines"];
        if (plate && lines && (summaryChanged || !plate.getAttribute("width"))) {
          const b = lines.getBBox();
          plate.setAttribute("x", (b.x - 9).toFixed(1));
          plate.setAttribute("y", (b.y - 7).toFixed(1));
          plate.setAttribute("width", (b.width + 18).toFixed(1));
          plate.setAttribute("height", (b.height + 14).toFixed(1));
        }
      }

      if (showControls) {
        const filled = clamp(own.controls.throttle, 0, 1) * CONTROL_BOX_HALF * 2;
        throttleFill.current?.setAttribute("y", (CONTROL_BOX_HALF - filled).toFixed(1));
        throttleFill.current?.setAttribute("height", filled.toFixed(1));
        const travel = CONTROL_BOX_HALF / Math.max(1, Math.hypot(own.controls.roll, own.controls.pitch));
        stickDot.current?.setAttribute("cx", (own.controls.roll * travel).toFixed(1));
        stickDot.current?.setAttribute("cy", (-own.controls.pitch * travel).toFixed(1));
        const rudder = clamp(own.controls.yaw, -1, 1) * CONTROL_BOX_HALF;
        rudderBar.current?.setAttribute("x", Math.min(0, rudder).toFixed(1));
        rudderBar.current?.setAttribute("width", Math.abs(rudder).toFixed(1));
      }

      if (!cockpit) return;


      const scales = style.readout === "rail" || style.readout === "tape";
      const showTapes = scales && width >= 620 && box.scales;
      speedTicks.current?.setAttribute("visibility", showTapes ? "inherit" : "hidden");
      altTicks.current?.setAttribute("visibility", showTapes ? "inherit" : "hidden");
      if (showTapes) {
        renderTape(speedTicks.current, rendered.current, "speed", indicated, 10, 100, box.halfHeight * 0.8, -1, style.readout === "rail");
        renderTape(altTicks.current, rendered.current, "alt", own.position.y * altitudeScale, 100, 1_000, box.halfHeight * 0.8, 1, style.readout === "rail");
      }
      const field = sizeHudField(hudField.current, viewer, width, height);
      const cues = own.damage.hudFailedAt === undefined
        ? weaponCueMarkup({ state, own, project: (point) => viewer.project(point), width, height, field })
        : { markup: "", readout: "" };
      if (weaponCues.current) setMarkup(weaponCues.current, rendered.current, "weapon-cues", cues.markup);
      set("weaponMode", cues.readout);
      if (style.readout === "stack") {
        su27.current?.update(own, axes, heading, indicated, trueAirspeedMps, box.field);
        conformal.current?.setAttribute("visibility", "visible");
        return;
      }
      renderHeadingTape(headingTicks.current, rendered.current, heading, box.halfWidth, style);

      conformal.current?.setAttribute("visibility", "visible");
      drawLadder(ladder.current, rendered.current, own.position, axes.nose, viewer, width, height, style.ladder, field);

      if (speed > 1) {
        const marker = viewer.project(own.position.clone().addScaledVector(own.velocity.clone().normalize(), HUD_RANGE));
        // "inherit", never "visible": in SVG a child marked visible shows
        // through a hidden parent.
        if (!marker.behind) {
          flightPath.current?.setAttribute("visibility", "inherit");
          flightPath.current?.setAttribute(
            "transform",
            `translate(${(marker.x * width).toFixed(1)} ${(marker.y * height).toFixed(1)})`,
          );
          aoaBracket.current?.setAttribute("visibility", own.flcs.limiterActive ? "inherit" : "hidden");
        } else {
          flightPath.current?.setAttribute("visibility", "hidden");
          aoaBracket.current?.setAttribute("visibility", "hidden");
        }
      } else {
        flightPath.current?.setAttribute("visibility", "hidden");
        aoaBracket.current?.setAttribute("visibility", "hidden");
      }
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [stateRef, viewerRef, followId, showControls, pilot]);

  const label = (key: string) => (node: SVGTextElement | null) => {
    text.current[key] = node;
  };

  const group = (key: string) => (node: SVGGElement | null) => {
    groups.current[key] = node;
  };

  return (
    <svg ref={root} className={`flight-display${detailsOpen ? " with-details" : ""}`} aria-hidden>
      <defs>
        <clipPath id="hud-field">
          <ellipse ref={hudField} rx="240" ry="150" />
        </clipPath>
      </defs>
      <Su27Instruments ref={su27} />
      <g ref={conformal} className="conformal" clipPath="url(#hud-field)" visibility="hidden">
        <g ref={ladder} className="pitch-ladder" />
        <g ref={flightPath} className="fpm" visibility="hidden">
          <path className="flight-marker" />
          <g ref={aoaBracket} className="aoa-bracket" visibility="hidden">
            <path d="M -26 -8 L -31 -8 L -31 8 L -26 8" />
          </g>
        </g>
      </g>

      <g ref={weaponCues} className="weapon-cues" clipPath="url(#hud-field)" />

      <g ref={group("speed")} className="tape-group speed-group">
        <g ref={speedTicks} className="tape-ticks" />
        <text ref={label("speedUnit")} className="hud-unit" x="-25.5" y="-16" textAnchor="middle" />
        <g className="tape-box">
          <rect x="-51" y="-10" width="51" height="20" />
          <path className="hud-post" d="M0 -18V15H-5M-63 0H-47" />
          <path className="hud-rail" d="M0 -5L9 0 0 5Z" />
          <text ref={label("cas")} x="-25.5" y="5.5" textAnchor="middle">
            0
          </text>
        </g>
        <text ref={label("mach")} className="hud-sub" x="0" y="30" textAnchor="end">
          M 0.00
        </text>
        <text ref={label("g")} className="hud-sub" x="0" y="45" textAnchor="end">
          G 1.0
        </text>
        <text ref={label("aoa")} className="hud-sub" x="0" y="60" textAnchor="end">
          0.0
        </text>
      </g>

      <g ref={group("alt")} className="tape-group alt-group">
        <g ref={altTicks} className="tape-ticks" />
        <text ref={label("altUnit")} className="hud-unit" x="30.5" y="-16" textAnchor="middle" />
        <g className="tape-box">
          <rect x="0" y="-10" width="61" height="20" />
          <path className="hud-post" d="M0 -18V15H5M58 0H72" />
          <path className="hud-rail" d="M0 -5L-9 0 0 5Z" />
          <text ref={label("alt")} x="30.5" y="5.5" textAnchor="middle">
            0
          </text>
        </g>
        <text ref={label("fine")} x="47" y="5.5" className="hud-unit" />
        <text ref={label("agl")} className="hud-sub" x="0" y="30">
          R 0
        </text>
        <text ref={label("vs")} className="hud-sub" x="0" y="45">
          +0
        </text>
      </g>

      <g ref={group("heading")} className="heading-group">
        <g ref={headingTicks} className="tape-ticks" />
        <path className="heading-caret" d="M -4 9 L 0 3 L 4 9" />
        <g className="tape-box">
          <rect x="-22" y="12" width="44" height="20" />
          <text ref={label("heading")} y="27" textAnchor="middle">
            000
          </text>
        </g>
      </g>

      <g ref={group("stores")} className="stores-group">
        <g ref={group("active")} display="none"><path d="M-11 -10L-4 -5 -11 0" /></g>
        <text ref={label("ammo")} className="hud-sub" data-hud="ammo" />
        <g ref={group("srm")} display="none">
          <text ref={label("missiles")} className="hud-sub" y="15" />
          <text ref={label("flares")} className="hud-sub" y="30" />
          <text ref={label("chaff")} className="hud-sub" y="45" />
        </g>
        <text ref={label("weaponMode")} className="hud-sub" y="60" />
      </g>

      <g ref={group("engine")} className="engine-group">
        <text ref={label("throttleLabel")} className="hud-sub" textAnchor="end" />
        <text ref={label("fuel")} className="hud-sub" y="15" textAnchor="end" />
        <text ref={label("gear")} className="hud-sub" y="30" textAnchor="end" />
        <text ref={label("brake")} className="hud-sub" y="45" textAnchor="end" />
      </g>

      {showControls ? (
        <g ref={group("controls")} className="control-indicator">
          <rect className="throttle-track" x="-60" y={-CONTROL_BOX_HALF} width="8" height={CONTROL_BOX_HALF * 2} />
          <rect ref={throttleFill} className="throttle-fill" x="-60" y={CONTROL_BOX_HALF} width="8" height="0" />
          <circle className="control-box" r={CONTROL_BOX_HALF + 3} />
          <circle ref={stickDot} className="control-dot" cx="0" cy="0" r="3" />
          <rect ref={rudderBar} className="control-rudder" x="0" y={CONTROL_BOX_HALF + 5} width="0" height="3" />
        </g>
      ) : null}

      <g ref={group("rwr")} className="rwr" display="none">
        <circle className="rwr-scope" r={RWR_RADIUS} />
        <circle className="rwr-ring" r={RWR_RADIUS / 2} />
        <path className="rwr-ownship" d="M 0 -4 L 0 4 M -4 1 L 4 1" />
        <g ref={rwrContactsGroup} />
      </g>

      <g ref={group("summary")} className="hud-summary">
        <rect ref={summaryPlate} className="summary-plate" rx="8" />
        <g ref={group("summaryLines")}>
          <text ref={label("sumSpeed")} className="hud-sub" />
          <text ref={label("sumAlt")} className="hud-sub" x={SUMMARY_COLUMN} />
          <text ref={label("sumHeading")} className="hud-sub" y="15" />
          <text ref={label("sumG")} className="hud-sub" x={SUMMARY_COLUMN} y="15" />
          <text ref={label("sumThrottle")} className="hud-sub" y="30" />
          <text ref={label("sumFuel")} className="hud-sub" x={SUMMARY_COLUMN} y="30" />
          <text ref={label("sumWeapon")} className="hud-sub" y="45" />
          <text ref={label("sumConfig")} className="hud-sub" y="60" />
        </g>
      </g>

      <g ref={group("warning")} className="warning-group">
        <text ref={label("fieldAlert")} className="hud-sub hud-caution" textAnchor="middle" />
        <text ref={label("stall")} className="hud-sub hud-caution" textAnchor="middle" visibility="hidden">
          STALL
        </text>
        <text ref={label("hudNotice")} className="hud-sub hud-caution" textAnchor="middle" visibility="hidden">
          HUD DEGRADED
        </text>
        <g ref={missileWarning} className="missile-warning" visibility="hidden">
          <text ref={label("warning")} className="missile-warning-title" textAnchor="middle">
            MISSILE
          </text>
        </g>
      </g>
    </svg>
  );
}

const UP = new Vector3(0, 1, 0);

/** While driving the plate carries the vehicle, in km/h, and nothing of the jet. */
export function driveSummary(drive: GroundVehicle) {
  const speed = vehicleSpeed(drive);
  const heading = ((180 - drive.heading * 180 / Math.PI) % 360 + 360) % 360;
  return {
    sumSpeed: Math.round(Math.abs(speed) * 3.6) + " KM/H",
    sumAlt: VEHICLES[drive.kind].name.toUpperCase(),
    sumHeading: "HDG " + String(Math.round(heading) % 360).padStart(3, "0"),
    sumG: "", sumThrottle: "", sumFuel: "", sumWeapon: "",
    sumConfig: drive.handbrake ? "HANDBRAKE" : speed < -.3 ? "REVERSE" : "",
  };
}

const SEEKER_LABEL = { off: "", search: "", growl: "TONE", lock: "LOCK" } as const;
const SUMMARY_COLUMN = 92;
const SUMMARY_HEIGHT = 75;

function missileLine(own: AircraftState): string {
  const stores = own.stores;
  const guidance = guidanceOf(selectedMissile(own));
  const radar = guidance !== "ir" && own.damage.radar <= 0;
  const failed = !stores.missiles && !!stores.selected && failedOf(stores.inventory ?? [], stores.selected) > 0;
  const tone = failed ? "FAIL" : !stores.missiles ? "EMPTY" : radar ? "RDR OUT" : stores.launchCooldownS > 0 ? "WAIT"
    : SEEKER_LABEL[own.seeker.tone];
  const mode = guidance === "ir" ? helmetSight(own) ? " HMS" : "" : own.radar?.mode === "combat" ? " ACM" : " WIDE";
  return (missileStore(stores.selected)?.name ?? missileSpec(selectedMissile(own)).name).toUpperCase() + " " + stores.missiles + (tone ? " " + tone : "") + mode;
}

function clock(bearingDeg: number): number {
  const hour = Math.round((((bearingDeg % 360) + 360) % 360) / 30) % 12;
  return hour === 0 ? 12 : hour;
}

/**
 * The threat scope: our nose at the top, each emitter at its bearing. A radar
 * sits on the outer ring and moves in when it goes from search to track; a
 * missile sits inside, where the eye goes first.
 */
function drawRwr(group: SVGGElement | null, cache: Record<string, string>, contacts: RwrContact[]): void {
  if (!group) return;
  const marks = contacts.map((contact) => {
    const radius =
      contact.kind === "missile" ? RWR_RADIUS * 0.36 : contact.level === "track" ? RWR_RADIUS * 0.64 : RWR_RADIUS * 0.86;
    const angle = (contact.bearingDeg * Math.PI) / 180;
    const x = (Math.sin(angle) * radius).toFixed(1);
    const y = (-Math.cos(angle) * radius).toFixed(1);
    if (contact.kind === "missile") {
      return `<g class="rwr-missile" transform="translate(${x} ${y})"><text y="3.5" text-anchor="middle">M</text></g>`;
    }
    const box = contact.level === "track" ? `<path class="rwr-track" d="M 0 -8 L 8 0 L 0 8 L -8 0 Z" />` : "";
    return `<g class="rwr-radar" transform="translate(${x} ${y})">${box}<text y="3.5" text-anchor="middle">16</text></g>`;
  });
  setMarkup(group, cache, "rwr", marks.join(""));
}

function throttleLabel(afterburner: boolean, throttle: number): string {
  if (afterburner) return "AB";
  if (throttle <= 0.02) return "IDLE";
  return `THR ${Math.round(throttle * 100)}`;
}

/**
 * Where everything goes, as one head-up box around the middle of the window.
 * Returns the box's half-width and half-height for the tapes to size to.
 */
function layout(
  groups: Record<string, SVGGElement | null>,
  width: number,
  height: number,
  detailsOpen: boolean,
  style: HudStyle,
  cockpit: boolean,
) {
  // The details panel takes the right edge; the box moves over for it.
  const usable = detailsOpen && width >= 620 ? width - 300 : width;
  // Above the lab or replay control bar where there is one; it wraps, so it is measured.
  const bar = document.querySelector(".controls, .replay-bar")?.getBoundingClientRect().top;
  const floor = bar !== undefined && bar > height * 0.5 ? bar : height;
  const cx = usable / 2;
  let cy = height / 2;
  const touch = thumbZones();
  const wideTouch = !!touch && width > height;
  const halfWidth = wideTouch
    ? clamp(usable * .17, 68, 300)
    : Math.min(clamp(usable * .2, 190, 320), Math.max(60, usable / 2 - 77));
  // The weapons and engine lines hang 40 px below the box's bottom edge:
  // shrink the box to keep them clear of the floor, and move it up if that
  // is not enough.
  const room = floor - 44 - cy;
  const halfHeight = clamp(Math.min(height * 0.3, room), 110, 250);
  if (cy + halfHeight + 44 > floor) cy = floor - 44 - halfHeight;
  const place = (key: string, x: number, y: number, scale = 1) =>
    groups[key]?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})` + (scale === 1 ? "" : ` scale(${scale})`));

  const readoutY = cy - halfHeight * (touch ? Math.min(.32, style.lift) : style.lift);
  const offset = style.readout === "post" && halfWidth > 100 ? Math.max(100, halfWidth * .71) : halfWidth;
  const fit = touch && wideTouch ? touchReadouts(usable, offset, touch) : undefined;
  place("speed", fit?.speed ?? cx - offset, readoutY, fit?.scale);
  place("alt", fit?.alt ?? cx + offset, readoutY, fit?.scale);

  const heading = touch && !wideTouch ? Math.min(cy + halfHeight, touch.bottom - 40) : cy + halfHeight;
  const top = style.highHeading && (touch ? height >= 640 : width >= 620 && height >= 520);
  const upperY = Math.max(cy - halfHeight, touch ? touch.top + 137 : 102);
  place("heading", cx, top ? upperY : heading);
  // The Flanker already carries speed, heading and altitude across the
  // top. Use the space between the thumbs for the two remaining columns.
  const lower = style.readout === "stack" && wideTouch;
  const instrumentsY = lower ? touch.baseline - 50 : touch ? Math.max(touch.top + (wideTouch ? 22 : 74), cy - halfHeight - 26) : cy + halfHeight - 6;
  const columns = instrumentColumns(usable,halfWidth,wideTouch);
  if (lower) {
    columns.stores = Math.max(cx - halfWidth - 24, touch.left + 16);
    columns.engine = Math.min(cx + halfWidth + 24, touch.right - 8);
  } else if (touch && wideTouch) {
    columns.stores = Math.max(columns.stores, 128 + touch.insetLeft);
    columns.engine = Math.min(columns.engine, usable - 72 - touch.insetRight);
  }
  place("stores", columns.stores, instrumentsY);
  place("engine", columns.engine, instrumentsY);
  const warning = Math.max(cy - halfHeight + 4, touch && !wideTouch ? touch.top + 106 : 0);
  place("warning", cx, lower ? instrumentsY - 22 : top ? upperY + 60 : warning);
  const margin = clamp(width * 0.03, 20, 40);
  if (touch && !wideTouch && touch.stackedMapRight === undefined) place("rwr", touch.insetLeft + 12 + RWR_RADIUS, touch.top + 52 + RWR_RADIUS);
  else if (touch && wideTouch) {
    const gear = document.querySelector(".touch-gear")?.getBoundingClientRect();
    place("rwr", gear ? gear.left - 10 - RWR_RADIUS : width - touch.insetRight - 40, touch.top + 38);
  } else if (touch) place("rwr", cx, touch.top + 38);
  else if (width < 2 * halfWidth + 4 * RWR_RADIUS + 2 * margin) place("rwr", width - margin - RWR_RADIUS, margin + RWR_RADIUS + 56);
  else place("rwr", margin + RWR_RADIUS, floor - margin - RWR_RADIUS);
  place("controls", margin + (cockpit ? 2 * RWR_RADIUS + 90 : 2 * SUMMARY_COLUMN + 100), floor - margin - 30);
  // Fit beside the stacked landscape buttons or under a single toolbar row.
  const summary = cockpit ? undefined : !touch
    ? { x: margin, y: floor - margin - SUMMARY_HEIGHT + 15, up: true }
    : touch.stackedMapRight === undefined
      ? { x: touch.insetLeft + 20, y: touch.top + 70, up: false }
      : { x: touch.stackedMapRight + 16, y: touch.top + 16, up: false };
  if (summary) place("summary", summary.x, summary.y);
  const field = {
    width: usable,
    height,
    leftInset: lower ? touch.left + 3 : 0,
    top: lower ? touch.top + 4 : touch ? instrumentsY + 54 : Math.max(35, cy - halfHeight - 68),
    bottom: lower ? instrumentsY - 18 : touch ? heading + 39 : instrumentsY - 8,
  };
  return { halfWidth: offset, halfHeight, field, summary, scales: fit?.scales ?? true };
}

function sizeHudField(
  ellipse: SVGEllipseElement | null,
  viewer: DogfightViewer,
  width: number,
  height: number,
): { rx: number; ry: number } {
  const verticalHalf = (viewer.camera.fov * Math.PI) / 360;
  const rx =
    (Math.tan((HUD_FIELD_DEG.horizontal * Math.PI) / 360) /
      (Math.tan(verticalHalf) * viewer.camera.aspect)) *
    (width / 2);
  const ry = (Math.tan((HUD_FIELD_DEG.vertical * Math.PI) / 360) / Math.tan(verticalHalf)) * (height / 2);
  ellipse?.setAttribute("cx", (width / 2).toFixed(1));
  ellipse?.setAttribute("cy", (height / 2).toFixed(1));
  ellipse?.setAttribute("rx", rx.toFixed(1));
  ellipse?.setAttribute("ry", ry.toFixed(1));
  return { rx, ry };
}

function compass(direction: Vector3): number {
  return (((Math.atan2(direction.x, -direction.z) * 180) / Math.PI) + 360) % 360;
}

function setMarkup(group: SVGGElement, cache: Record<string, string>, key: string, markup: string): void {
  const slot = `${key}:markup`;
  if (cache[slot] === markup) return;
  cache[slot] = markup;
  group.innerHTML = markup;
}

/**
 * A vertical scale beside a readout box, centred on the current value.
 * `side` is -1 to hang it off the left of the box, 1 off the right.
 */
function renderTape(
  group: SVGGElement | null,
  cache: Record<string, string>,
  key: string,
  value: number,
  step: number,
  span: number,
  halfHeight: number,
  side: -1 | 1,
  rail: boolean,
): void {
  if (!group) return;
  const signature = `${rail}|${Math.round(value)}|${Math.round(halfHeight)}`;
  if (cache[key] === signature) return;
  cache[key] = signature;
  const pixelsPerUnit = halfHeight / (span / 2);
  // Leave six pixels between the vertical scale and its readout.
  const edge = rail ? -side * 11 : side < 0 ? -57 : 67;
  const first = Math.max(key === "speed" ? 0 : -Infinity, Math.ceil((value - span / 2) / step) * step);
  const marks: string[] = [
    `<path stroke="var(--hud)" d="M${edge} ${-halfHeight}V${halfHeight}"/>`,
  ];
  for (let tick = first; tick <= value + span / 2; tick += step) {
    const y = -(tick - value) * pixelsPerUnit;
    if (rail && y > -24 && y < 68) continue;
    const major = tick % (step * 5) === 0;
    const length = major ? 9 : 5;
    marks.push(`<line x1="${edge}" y1="${y.toFixed(1)}" x2="${edge + side * length}" y2="${y.toFixed(1)}" />`);
    // Labels stay clear of the box they would otherwise be written across.
    if (major && Math.abs(y) > 18) {
      marks.push(
        `<text x="${edge + side * 13}" y="${(y + 4).toFixed(1)}" text-anchor="${side < 0 ? "end" : "start"}">${Math.round(tick)}</text>`,
      );
    }
  }
  setMarkup(group, cache, key, marks.join(""));
}

/** Horizontal heading scale shared by both heading positions. */
function renderHeadingTape(
  group: SVGGElement | null,
  cache: Record<string, string>,
  heading: number,
  halfWidth: number,
  style: HudStyle,
): void {
  if (!group) return;
  const posts = style.readout === "post";
  const extent = posts ? Math.min(84, halfWidth * .51) : Math.max(52, halfWidth * .6);
  const span = style.readout === "tape" ? 30 : 15;
  const signature = `${style.readout}|${heading.toFixed(1)}|${Math.round(extent)}`;
  if (cache["heading"] === signature) return;
  cache["heading"] = signature;
  const pixelsPerDegree = extent / span;
  const marks: string[] = posts
    ? [`<line x1="${-extent}" x2="${-extent}" y1="-24" y2="24"/><line x1="${extent}" x2="${extent}" y1="-24" y2="24"/>`]
    : style.readout === "rail" || style.readout === "number" ? [`<line x1="${-extent}" x2="${extent}"/>`] : [];
  for (let offset = -35; offset <= 35; offset += 5) {
    const bearing = (Math.round(heading / 5) * 5 + offset + 360) % 360;
    const delta = ((bearing - heading + 540) % 360) - 180;
    if (Math.abs(delta) > span) continue;
    const x = delta * pixelsPerDegree;
    const major = bearing % 10 === 0;
    if (posts && Math.abs(x) > extent - (major ? 10 : 2)) continue;
    marks.push(`<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${posts ? (major ? -5 : -2) : (major ? -8 : -4)}" />`);
    if (major) {
      marks.push(`<text x="${x.toFixed(1)}" y="-12" text-anchor="middle">${style.readout === "box" ? String(bearing).padStart(3, "0") : String(bearing / 10).padStart(2, "0")}</text>`);
    }
  }
  setMarkup(group, cache, "heading", marks.join(""));
}

function drawLadder(
  group: SVGGElement | null,
  cache: Record<string, string>,
  position: Vector3,
  nose: Vector3,
  viewer: DogfightViewer,
  width: number,
  height: number,
  ladder: HudStyle["ladder"],
  field: { rx: number; ry: number },
): void {
  if (!group) return;
  const level = new Vector3(nose.x, 0, nose.z);
  if (level.lengthSq() < 1e-6) return;
  level.normalize();
  const right = level.clone().cross(UP).normalize();
  const half = Math.tan(ladder.angle) * HUD_RANGE;
  const marks: string[] = [];

  for (let pitch = -60; pitch <= 60; pitch += ladder.step) {
    const angle = radians(pitch);
    const centre = position
      .clone()
      .addScaledVector(level, Math.cos(angle) * HUD_RANGE)
      .addScaledVector(UP, Math.sin(angle) * HUD_RANGE);
    const scale = pitch === 0 ? 1.8 : 1;

    const offsets: Array<[number, number]> = [
      [-half * scale, -half * scale * ladder.gap],
      [half * scale * ladder.gap, half * scale],
    ];
    const ends = offsets.map(
      ([from, to]) =>
        [
          viewer.project(centre.clone().addScaledVector(right, from)),
          viewer.project(centre.clone().addScaledVector(right, to)),
        ] as const,
    );
    if (ends.some((segment) => segment[0].behind || segment[1].behind)) continue;

    const dashed = pitch < 0 ? ' stroke-dasharray="9 7"' : "";
    for (const [i, segment] of ends.entries()) {
      const x1 = segment[0].x * width;
      const y1 = segment[0].y * height;
      const x2 = segment[1].x * width;
      const y2 = segment[1].y * height;
      if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
      marks.push(
        `<line class="${pitch === 0 ? "horizon" : "rung"}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"${dashed} />`,
      );
      if (pitch && ladder.hook) {
        const length = Math.hypot(x2 - x1, y2 - y1) || 1;
        const hook = Math.sign(pitch) * Math.abs(ladder.hook) / length;
        const left = (i === 0) === (ladder.hook > 0);
        marks.push(
          `<path d="M${left ? x1 : x2} ${left ? y1 : y2}l${(y1 - y2) * hook} ${(x2 - x1) * hook}" />`,
        );
      }
    }

    if (pitch !== 0 && pitch % 10 === 0) {
      const outer = ends[1]![1];
      const inner = ends[1]![0];
      const x = outer.x * width;
      const y = outer.y * height;
      let angle = (Math.atan2(y - inner.y * height, x - inner.x * width) * 180) / Math.PI;
      let anchor = "start";
      let dx = 6;
      if (angle > 90 || angle < -90) {
        angle -= Math.sign(angle) * 180;
        anchor = "end";
        dx = -6;
      }
      // Let a rung cross the edge, but keep each numeral whole as it scrolls.
      const nx = (Math.abs(x - width / 2) + 22) / field.rx;
      const ny = (Math.abs(y - height / 2) + 8) / field.ry;
      if (nx * nx + ny * ny < 1) {
        marks.push(
          `<text class="rung-label" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" transform="rotate(${angle.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" dy="4" dx="${dx}">${Math.abs(pitch)}</text>`,
        );
      }
    }
  }
  setMarkup(group, cache, "ladder", marks.join(""));
}
