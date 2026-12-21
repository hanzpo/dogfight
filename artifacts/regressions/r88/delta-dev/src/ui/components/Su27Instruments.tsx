import { useImperativeHandle, useRef, type Ref } from "react";
import { alphaLabel, tenths } from "../flightInstruments";
import { clamp, degrees } from "../../math";
import type { BodyAxes } from "../../sim/flight-model";
import type { AircraftState } from "../../sim/types";

interface Placement {
  width: number;
  height: number;
  top: number;
  bottom: number;
  chase?: boolean;
  leftInset?: number;
}

export interface Su27Display {
  update: (aircraft: AircraftState, axes: BodyAxes, heading: number, indicated: number,
           mach: number, box: Placement) => void;
}

// The three numeric stations and their half ticks travel together across north.
export function compassMarks(heading: number) {
  const centre = Math.round(heading / 10);
  return {
    shift: (centre * 10 - heading) * 4,
    labels: [-1, 0, 1].map(i => String((centre + i + 36) % 36).padStart(2, "0")),
  };
}

// Draw the instruments in a common coordinate system with the attitude symbol at (0, 0).
// Short screens compress the spacing between rows without squashing the lettering.
export function su27Placement({width, height, top, bottom, chase, leftInset = 0}: Placement) {
  const room = Math.max(1, bottom - top);
  // Allow 40 units for the upper figures, 82 between the compass and
  // attitude datum, and 76 for the lower end of the shortest rail.
  const scale = Math.min(1.45, width / 390, room / 198, Math.max(.74, room / 415));
  const preferred = height * (chase ? .40 : .5);
  const y = clamp(preferred, top + 122 * scale, bottom - 76 * scale);
  const rise = Math.min(145, (y - top) / scale - 40);
  const rail = Math.min(118, rise - 26, (bottom - y) / scale - 20);
  const showAux = width / 2 - 194 * scale >= leftInset;
  return {scale, rise, rail, y, showAux};
}

export function Su27Instruments({ref}: {ref: Ref<Su27Display>}) {
  const panel = useRef<SVGGElement>(null);
  const upper = useRef<SVGGElement>(null);
  const compass = useRef<SVGGElement>(null);
  const rail = useRef<SVGGElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const auxiliary = useRef<SVGGElement>(null);
  const attitude = useRef<SVGGElement>(null);
  const labels = useRef<Record<string, SVGTextElement | null>>({});
  const bind = (name: string) => (node: SVGTextElement | null) => { labels.current[name] = node; };

  useImperativeHandle(ref, () => {
    let lastBox = "";
    let lastHeading = -1;
    let span = 118;
    const write = (name: string, value: string) => {
      const node = labels.current[name];
      if (node && node.textContent !== value) node.textContent = value;
    };
    return {
      update(aircraft, axes, heading, indicated, mach, box) {
        const signature = [box.width, box.height, box.top, box.bottom, box.chase, box.leftInset].join("/");
        if (signature !== lastBox) {
          const {scale, rise, rail: half, y, showAux} = su27Placement(box);
          span = half;
          panel.current?.setAttribute("transform", `translate(${box.width / 2} ${y}) scale(${scale})`);
          upper.current?.setAttribute("transform", `translate(0 ${-rise})`);
          rail.current?.setAttribute("transform", `scale(1 ${span / 118})`);
          auxiliary.current?.setAttribute("transform", "translate(0 " + (span - 118) + ")");
          auxiliary.current?.setAttribute("display", showAux ? "inline" : "none");
          panel.current?.classList.toggle("short", span < 92);
          lastBox = signature;
        }

        const bearing = Math.round(heading * 10) / 10;
        if (bearing !== lastHeading) {
          const {shift, labels} = compassMarks(bearing);
          compass.current?.setAttribute("transform", `translate(${shift} 0)`);
          labels.forEach((label, i) => write("bearing" + i, label));
          lastHeading = bearing;
        }

        write("indicated", String(Math.round(indicated)));
        write("true", Math.round(aircraft.velocity.length() * 3.6) + "T");
        write("height", String(Math.round(aircraft.heightAboveGroundM)));
        write("altitude", String(Math.round(aircraft.position.y)));
        write("mach", "M " + mach.toFixed(2));
        write("load", "G " + tenths(aircraft.loadFactor));
        write("alpha", alphaLabel(aircraft,"A"));

        // The left graphic is a game vertical speed gauge, in metres per second.
        const rate = Math.round(aircraft.velocity.y);
        write("rate", (rate > 0 ? "+" : "") + rate);
        pointer.current?.setAttribute("transform", `translate(-118 ${-span * clamp(rate / 50, -1, 1)})`);

        const pitch = degrees(Math.asin(clamp(axes.nose.y, -1, 1)));
        const bank = degrees(Math.atan2(axes.right.y, axes.up.y));
        const distance = clamp(pitch * 2.4, -55, 55);
        attitude.current?.setAttribute("transform", `rotate(${bank.toFixed(1)}) translate(0 ${distance.toFixed(1)})`);
        write("pitch", String(Math.round(pitch)));
      },
    };
  }, []);

  return (
    <g ref={panel} className="su-instruments">
      <g ref={upper} className="su-top">
        <g textAnchor="end">
          <text x="-88" y="-23" ref={bind("indicated")} />
          <text x="-88" y="2" className="su-primary" ref={bind("true")} />
          <path d="M-154 6H-94L-103 19H-85L-94 6" />
        </g>
        <g textAnchor="start">
          <text x="89" y="-23" ref={bind("height")} />
          <text x="89" y="2" className="su-primary" ref={bind("altitude")} />
        </g>
        <path d="M-64 6H64M0 7L-9 19H9Z" />
        <g ref={compass} textAnchor="middle" className="su-compass">
          <path d="M-40 6V-5M-20 6V-1M0 6V-5M20 6V-1M40 6V-5" />
          {[-40, 0, 40].map((x, i) => <text key={i} ref={bind("bearing" + i)} x={x} y="-8" />)}
        </g>
      </g>

      <g transform="translate(-118 0)">
        <g ref={rail} className="su-rail">
          <path d="M-10 -118H0V118M-8 -72H0M-8 -24H0M-8 24H0M-8 72H0M-8 118H0" />
          <path className="su-solid" d="M-5 118H5L0 135ZM0 -77H11V-68H0ZM0 68H11V77H0Z" />
        </g>
        <g textAnchor="end">
          <text x="-12" y="-111" className="su-limit">50</text>
          <text x="-14" y="-82" className="su-rate-key">VS</text>
          <text x="-14" y="-61" className="su-rate" ref={bind("rate")} />
          <g className="su-aux" ref={auxiliary}>
            <text x="-12" y="78" ref={bind("alpha")} />
            <text x="-12" y="98" ref={bind("load")} />
            <text x="-12" y="118" ref={bind("mach")} />
          </g>
        </g>
      </g>
      <g ref={pointer}><path d="M19 -3H4M19 3H4M9 -8L1 0 9 8" /></g>

      <g className="su-attitude">
        <path d="M-82 0H-66M-62 0H-22M-30 0V9M-18 0H-8M8 0H18M22 0H62M30 0V9M66 0H82M0 -55V-24M0 -18V-8" />
        <path className="su-solid" d="M0 6L4 14H-4Z" />
        <g ref={attitude}>
          <path d="M-85 20H-10M10 20H85" />
          <text x="88" y="22" ref={bind("pitch")} />
        </g>
      </g>
    </g>
  );
}
