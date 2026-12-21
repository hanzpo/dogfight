import { useEffect, useRef } from "react";
import type { PilotInput } from "../input/pilot-input";

// Small, screen-fixed readout in the same coordinates as the physical stick.
// The HUD shows the aircraft response, this shows the input being sent.
export function StickIndicator({input}: {input: PilotInput}) {
  const root = useRef<HTMLDivElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const rudder = useRef<SVGPathElement>(null);
  const label = useRef<HTMLElement>(null);
  useEffect(() => {
    let frame = 0;
    let last = "";
    const update = () => {
      frame = requestAnimationFrame(update);
      const {stick, rudder: yaw, mouseSteering} = input.status;
      const looking = input.isOrbiting;
      const mode = looking ? "LOOK" : mouseSteering ? "STICK" : "KEYS";
      const active = looking || Math.max(Math.abs(stick.x), Math.abs(stick.y), Math.abs(yaw)) > .005;
      const key = [stick.x, stick.y, yaw, mode].join("/");
      if (key === last) return;
      last = key;
      if (root.current) {
        root.current.dataset.mode = mode;
        root.current.dataset.active = String(active);
      }
      if (label.current) label.current.textContent = mode;
      const travel = 20 / Math.max(1, Math.hypot(stick.x, stick.y));
      dot.current?.setAttribute("cx", String(stick.x * travel));
      dot.current?.setAttribute("cy", String(stick.y * (input.settings.invertMousePitch ? -travel : travel)));
      rudder.current?.setAttribute("transform", "translate(" + yaw * 21 + " 0)");
    };
    update();
    return () => cancelAnimationFrame(frame);
  }, [input]);
  return <div className="stick-readout" ref={root} data-hints={input.settings.showHints}>
    <i className="stick-centre" aria-hidden="true" />
    <span aria-hidden="true">
      <svg viewBox="-25 -25 50 56">
        <circle r="24" />
        <circle r="3.4" ref={dot} />
        <path ref={rudder} d="M-3 27H3" strokeWidth={3} />
      </svg>
      <b ref={label}>STICK</b>
    </span>
  </div>;
}
