import type { AirframeId } from "../sim/airframes";

// Visual themes for the game's SVG layers. Both layers follow the viewed aircraft.
export interface HudStyle {
  metric: boolean;
  readout: "tape" | "rail" | "number" | "box" | "split" | "post" | "stack";
  highHeading: boolean;
  lift: number;
  ladder: { angle: number; gap: number; step: number; hook: number };
  marker: string;
  arrow: string;
  badge: string;
  cueFrame: string;
  ring: string;
  corners: string;
  radius: number;
}

const circle = "M-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0";
const diamond = "M0 -13 13 0 0 13 -13 0Z";
export const HUD_STYLES: Record<AirframeId, HudStyle> = {
  j10a: {
    metric: true, readout: "number", highHeading: true, lift: .42,
    ladder: { angle: .14, gap: .35, step: 5, hook: 5 },
    marker: circle + " M-19 0H-6M6 0H19M0 -6V-15",
    arrow: "M-11 -7 0 0 -11 7ZM-15 0H-9", badge: "",
    cueFrame: "", ring: "none", corners: "none", radius: 0,
  },
  f16c: {
    metric: false, readout: "tape", highHeading: false, lift: 0,
    ladder: { angle: .13, gap: .34, step: 5, hook: 6 },
    marker: circle + " M-17 0H-6M6 0H17M0 -6V-14",
    arrow: "M-10 -8 0 0 -10 8", badge: diamond,
    cueFrame: "M-27 -11H-33V1H-27M27 -11H33V1H27",
    ring: "none", corners: "none", radius: 0,
  },
  mig29a: {
    metric: true, readout: "number", highHeading: true, lift: .92,
    ladder: { angle: .17, gap: .42, step: 10, hook: 0 },
    marker: "M-24 -5V0H-9L0 6 9 0H24V-5M0 -10V-3",
    arrow: "M-15 -7 0 0 -15 7ZM-18 0H-5", badge: "M-12 -8V-12H12V-8M12 8V12H-12V8M-5 0H5M0 -5V5",
    cueFrame: "M-35 -11 -29 -5 -35 1M35 -11 29 -5 35 1",
    ring: "10 5 10 0", corners: "7 11 7 0", radius: 0,
  },
  fa18c: {
    metric: false, readout: "box", highHeading: true, lift: .18,
    ladder: { angle: .15, gap: .28, step: 5, hook: 9 },
    marker: circle + " M-22 0H-6M6 0H22M0 -6V-12",
    arrow: "M-16 -6 -9 0 -16 6M-7 -6 0 0 -7 6", badge: diamond + " M-18 0H-10M10 0H18",
    cueFrame: "M-34 -15H34V5H-34Z",
    ring: "21 4", corners: "none", radius: 4,
  },
  f15c: {
    metric: false, readout: "rail", highHeading: true, lift: 0,
    ladder: { angle: .12, gap: .4, step: 5, hook: -5 },
    marker: circle + " M-21 -3 -16 0H-6M6 0H16L21 -3M0 -6V-16",
    arrow: "M-12 -9 0 0 -12 9M-22 0H-1", badge: "M-14 -6V-14H-6M6 -14H14V-6M14 6V14H6M-6 14H-14V6",
    cueFrame: "M-30 -14H30M-30 4H30",
    ring: "8 2", corners: "9 7 9 0", radius: 0,
  },
  su27s: {
    metric: true, readout: "stack", highHeading: true, lift: .58,
    ladder: { angle: .19, gap: .5, step: 10, hook: -8 },
    marker: "M-28 0H-13L-6 6H6L13 0H28M0 -13V-3M-4 0H4",
    arrow: "M-20 -3H-10V-9L0 0 -10 9V3H-20", badge: "M-13 0a13 13 0 1 0 26 0a13 13 0 1 0 -26 0M0 -18V-8M0 8V18",
    cueFrame: "M-39 -5H-29M29 -5H39M-34 -10V0M34 -10V0",
    ring: "45 5", corners: "20 5", radius: 100,
  },
  m2000c: {
    metric: false, readout: "split", highHeading: true, lift: .96,
    ladder: { angle: .14, gap: .28, step: 5, hook: -4 },
    marker: "M-20 0H-6L0 -6 6 0H20M-6 0 0 6 6 0M0 -6V-12",
    arrow: "M-13 -8 0 0 -13 8 -9 0Z", badge: "M0 -14 14 10H-14ZM0 -5V4",
    cueFrame: "M-28 -13 -36 -5 -28 3M28 -13 36 -5 28 3",
    ring: "30 3.333", corners: "5 15 5 0", radius: 3,
  },
  f5e: {
    metric: false, readout: "number", highHeading: false, lift: 0,
    ladder: { angle: .095, gap: .52, step: 10, hook: 0 },
    marker: "M-16 0H-4M4 0H16M0 -5V5",
    arrow: "M-12 -6 0 0 -12 6Z", badge: circle + " M-16 0H-8M8 0H16",
    cueFrame: "M-23 3H23",
    ring: "3 2", corners: "none", radius: 100,
  },
  jas39c: {
    metric: false, readout: "post", highHeading: true, lift: .62,
    ladder: { angle: .16, gap: .45, step: 5, hook: 4 },
    marker: "M-22 0H-7L-3 -5H3L7 0H22M-7 0 -3 5H3L7 0",
    arrow: "M-21 -5 -15 0 -21 5M-12 -8 0 0 -12 8Z", badge: "M-14 0 -7 -12H7L14 0 7 12H-7Z",
    cueFrame: "M-30 -15H30L37 -5 30 5H-30L-37 -5Z",
    ring: "17 8", corners: "8 9 8 0", radius: 6,
  },
};

export function applyHudStyle(svg: SVGSVGElement, id: AirframeId): HudStyle {
  const style = HUD_STYLES[id];
  if (svg.dataset.jet !== id) {
    svg.dataset.jet = id;
    svg.dataset.readout = style.readout;
    svg.querySelector(".flight-marker")?.setAttribute("d", style.marker);
    svg.querySelector(".bandit-arrow path")?.setAttribute("d", style.arrow);
    svg.querySelector(".lock-diamond path")?.setAttribute("d", style.badge);
    svg.querySelector(".cue-frame")?.setAttribute("d", style.cueFrame);
    svg.querySelector(".reticle-ring")?.setAttribute("stroke-dasharray", style.ring);
    svg.querySelector(".lead-ring")?.setAttribute("stroke-dasharray", style.ring);
    const box = svg.querySelector(".target-box rect");
    box?.setAttribute("stroke-dasharray", style.corners);
    box?.setAttribute("rx", String(style.radius));
  }
  return style;
}
