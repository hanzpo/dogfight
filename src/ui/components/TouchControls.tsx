import { ArrowsClockwise, Camera, CaretDown, CaretLeft, CaretRight, CaretUp } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { CarrierControls } from "./CarrierControls";
import type { MatchState } from "../../sim/types";
import { TouchButton, useFinger, useTouchCancellation, type Finger } from "./TouchButton";
import type { PilotInput, TouchAction } from "../input/pilot-input";
import { observeThumbZones, stickGrip, stickPosition, throttlePosition } from "../input/touch";
import { nextView } from "../hooks/useFlightView";
import { pitchTrim } from "../flightInstruments";
import { CameraTouches } from "../input/cameraTouches";
import type { DogfightViewer, ViewMode } from "../../viewer";

function Pad({label, className, move, release, children}: {
  label: string;
  className: string;
  move: (event: Finger) => void;
  release: () => void;
  children: ReactNode;
}) {
  const finger = useFinger(move,release);
  return <button {...finger} type="button" className={className} aria-label={label}>{children}</button>;
}

export function TouchControls({ input, extra, view, setView, viewer, sortie, selected, canCycle, canJettison, gearDown, state, drive }: {
  state?: MatchState;
  /** Shown while the jet is stopped on the ground or a vehicle is in use; the vehicle's name while driving. */
  drive?: { vehicle?: string };
  gearDown?: boolean;
  canJettison?: boolean;
  selected?: string;
  canCycle?: boolean;
  sortie?: boolean;
  input: PilotInput;
  extra: boolean;
  view: ViewMode;
  viewer?: RefObject<DogfightViewer | undefined>;
  setView: (view: ViewMode) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const side = input.settings.touchStickSide;
  useLayoutEffect(() => observeThumbZones(surface.current!), [side]);
  const knob = useRef<HTMLSpanElement>(null);
  const throttle = useRef<HTMLSpanElement>(null);
  const grip = useRef({x: 0, y: 0, diameter: 0});
  const slider = useRef({bottom: 0, height: 0, offset: 0});
  const [gesture] = useState(() => new CameraTouches());
  const cycle = () => setView(nextView(view));
  useTouchCancellation(() => { gesture.cancel(); input.setLooking(false); });
  const finishLook = (event: Finger) => {
    const result = gesture.end(event.pointerId, event.timeStamp, event.type === "pointerup");
    if (!result) return;
    input.setLooking(false);
    if (result === "cycle") cycle();
    if (result === "reset") viewer?.current?.resetView();
  };
  const viewGesture = {
    onPointerDown(event: Finger) {
      const camera = event.currentTarget.classList.contains("touch-view");
      const point = {x: event.clientX, y: event.clientY};
      if (event.button !== 0 || !gesture.start(event.pointerId, point, event.timeStamp, camera)) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: Finger) {
      const motion = gesture.move(event.pointerId, {x: event.clientX, y: event.clientY});
      if (!motion) return;
      if (motion.zoom !== undefined) viewer?.current?.zoomBy(motion.zoom);
      else {
        input.setLooking(true);
        input.moveView(motion.dx * 2, motion.dy * 2);
      }
    },
    onPointerUp: finishLook, onPointerCancel: finishLook, onLostPointerCapture: finishLook,
  };
  const steer = (event: Finger) => {
    if (event.type === "pointerdown") {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const offset = stickGrip(event.clientX - x, event.clientY - y, rect.width);
      grip.current = { x: x + offset.x, y: y + offset.y, diameter: rect.width };
    }
    const {x, y, diameter} = grip.current;
    const point = stickPosition(event.clientX - x, event.clientY - y, diameter);
    if (knob.current) knob.current.style.transform = `translate(${point.left}px, ${point.top}px)`;
    input.setTouchStick(point.x, point.y);
  };
  const centre = () => {
    input.setTouchStick(0, 0);
    if (knob.current) knob.current.style.transform = "";
  };
  const power = (event: Finger) => {
    const start = event.type === "pointerdown";
    const {bottom, height} = start ? event.currentTarget.getBoundingClientRect() : slider.current;
    const result = throttlePosition(bottom - event.clientY, height, input.touchThrottle,
      start ? undefined : slider.current.offset);
    if (start) slider.current = {bottom, height, offset: result.offset};
    input.touchThrottle = result.value;
    if (throttle.current) throttle.current.style.height = `${input.touchThrottle * 100}%`;
  };
  const driving = !!drive?.vehicle;
  const jet = sortie && !driving;
  const hold = (action: TouchAction, label: string, icon?: ReactNode) => (
    <Pad label={label} className={`touch-${action}`} move={() => input.setTouchAction(action, true)}
      release={() => input.setTouchAction(action, false)}>
      {icon ?? label}
    </Pad>
  );
  return (
    <div ref={surface} className="touch-flight" data-stick={side}
      data-naval={state?.sortie?.carrier && state.aircraft[0]?.airframe==="fa18c" ? "" : undefined} role="group" aria-label="Touch flight controls"
      onContextMenu={event => event.preventDefault()}>
      <div {...viewGesture} className="touch-look" aria-hidden/>
      <button {...viewGesture} type="button" className="touch-view" aria-label="Change camera or drag to look"
        onClick={event => { if (event.detail === 0) cycle(); }}>
        <Camera size={23} />
      </button>
      {jet && <TouchButton className="touch-gear" pressed={gearDown} action={() => input.queueGear()}>Gear</TouchButton>}
      {jet && state?.aircraft[0]?.airframe === "fa18c" &&
        <TouchButton className="touch-flaps" label="Cycle flaps" action={() => input.cycleFlaps()}>Flaps</TouchButton>}
      {jet && state?.aircraft[0] && pitchTrim(state.aircraft[0].airframe,state.aircraft[0].flcs) && <div className="touch-trim">
        {hold("trimUp", "Trim nose up", <CaretUp size={19} />)}
        {hold("trimDown", "Trim nose down", <CaretDown size={19} />)}
      </div>}
      {jet && <CarrierControls state={state} input={input}/>}
      {jet && canJettison &&
        <TouchButton className="touch-jettison" action={() => input.queueJettison()}>Jettison</TouchButton>}
      <div className="touch-steering">
        <div className="touch-rudder">
          {hold("left", "Rudder left", <CaretLeft size={21} />)}
          {hold("right", "Rudder right", <CaretRight size={21} />)}
        </div>
        <Pad label="Flight stick" className="touch-stick" move={steer} release={centre}>
          <span ref={knob} />
        </Pad>
      </div>
      <div className="touch-actions">
        <div className="touch-buttons">
          {drive && <TouchButton className="touch-drive" action={() => input.queueDrive()}>
            {driving ? "Back to jet" : "Drive"}
          </TouchButton>}
          {driving ? <TouchButton className="touch-next" label={"Change vehicle, now " + drive.vehicle}
            action={() => input.queueStore("next")}>
            <ArrowsClockwise size={16} aria-hidden/>{drive.vehicle}
          </TouchButton> : <>
          {extra && hold("flare", "Flares")}
          {extra && hold("chaff", "Chaff")}
          {extra && <TouchButton className="touch-radar" action={() => input.queueRadarMode()}>Radar</TouchButton>}
          {extra && hold("missile", "Missile")}
          {hold("fire", "Fire")}
          </>}
          {jet && canCycle &&
            <TouchButton className="touch-next" label={"Next weapon, selected " + (selected ?? "GUN")}
              action={() => input.queueStore("next")}>
              <ArrowsClockwise size={16} aria-hidden/>{selected ?? "GUN"}
            </TouchButton>}
          {hold("brake", "Brake")}
        </div>
        {!driving && <Pad label="Throttle" className="touch-power" move={power} release={() => {}}>
          <span><span ref={throttle} style={{ height: `${input.touchThrottle * 100}%` }} /></span>
        </Pad>}
      </div>
    </div>
  );
}
