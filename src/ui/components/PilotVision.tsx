import { useEffect, useRef, type RefObject } from "react";
import type { MatchState } from "../../sim/types";
import { pilotVision, restedPilot, stepPilot } from "../../sim/physiology";
import type { PilotInput } from "../input/pilot-input";
import { clearStrain, pilotStrain } from "../strain";

export function PilotVision({ stateRef, followId, pilot }: {
  stateRef: RefObject<MatchState | undefined>;
  followId: string;
  pilot?: PilotInput;
}) {
  const tunnel = useRef<HTMLDivElement>(null);
  const tint = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    let body = restedPilot();
    let last: number | undefined;
    let shown = "";
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const state = stateRef.current;
      const own = state?.aircraft.find(aircraft => aircraft.id === followId);
      const flying = !!state && !!own && own.alive && !state.finished;
      const dt = flying && last !== undefined ? state.time - last : 0;
      if (!flying || dt < 0 || dt > 1) body = restedPilot();
      else body = stepPilot(body, own.loadFactor, dt);
      last = flying ? state.time : undefined;
      const vision = pilotVision(body);
      Object.assign(pilotStrain, vision);
      if (pilot) pilot.blackedOut = vision.out;
      const key = vision.grey.toFixed(3) + vision.red.toFixed(3);
      if (key === shown) return;
      shown = key;
      const veil = tunnel.current;
      if (veil) {
        const { grey } = vision;
        veil.style.display = grey > .004 ? "" : "none";
        const clear = Math.max(0, 78 - 95 * grey);
        const edge = Math.min(1, grey * 1.7);
        const centre = Math.max(0, (grey - .55) / .45) ** 1.5;
        veil.style.background =
          `radial-gradient(ellipse at 50% 46%, rgba(0,0,0,${centre.toFixed(3)}) ${clear.toFixed(1)}%, rgba(0,0,0,${edge.toFixed(3)}) ${(clear + 45).toFixed(1)}%)`;
        veil.style.backdropFilter = `grayscale(${Math.min(1, grey * 1.5).toFixed(2)})`;
      }
      const wash = tint.current;
      if (wash) {
        wash.style.display = vision.red > .004 ? "" : "none";
        wash.style.opacity = (vision.red * .8).toFixed(3);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      clearStrain();
      if (pilot) pilot.blackedOut = false;
    };
  }, [stateRef, followId, pilot]);

  return (
    <>
      <div ref={tunnel} className="pilot-vision" style={{ display: "none" }} aria-hidden />
      <div ref={tint} className="pilot-vision pilot-redout" style={{ display: "none" }} aria-hidden />
    </>
  );
}
