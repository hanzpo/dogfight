import { clamp } from "../../math";

// The 32% handle and its travel together span one radius. Holding the handle
// anywhere inside it starts at zero. Farther out, blend smoothly into a direct
// press on the rim. Keep this offset until release, including across the centre.
export const HANDLE_RADIUS = .16;
export const STICK_TRAVEL = .34;

export function stickGrip(dx: number, dy: number, diameter: number) {
  const distance = Math.hypot(dx, dy);
  const radius = diameter * HANDLE_RADIUS;
  const travel = diameter * STICK_TRAVEL;
  if (distance <= radius) return {x: dx, y: dy};
  if (distance >= travel) return {x: 0, y: 0};
  const weight = (travel - distance) / (travel - radius);
  return {x: dx / distance * radius * weight, y: dy / distance * radius * weight};
}

// Match the dot's outer edge to the stick rim. Output stays radial, with
// a quiet centre for small fingers and full deflection at the rim.
export function stickPosition(dx: number, dy: number, diameter: number) {
  const distance = Math.hypot(dx, dy);
  const travel = diameter * STICK_TRAVEL;
  if (travel <= 0 || !distance) return { x: 0, y: 0, left: 0, top: 0 };
  const offset = Math.min(distance, travel);
  const amount = Math.max(0, (offset / travel - .08) / .92);
  const gain = amount * (.55 + .45 * amount);
  const x = dx / distance, y = dy / distance;
  return { x: gain * x, y: gain * y, left: offset * x, top: offset * y };
}

// Grabbing the handle off-centre shouldn't change the power setting.
// Pressing the track away from it jumps straight to the selected point.
export function throttlePosition(fromBottom: number, height: number, power: number, offset?: number) {
  const travel = height - 32;
  if (travel <= 0) return { value: power, offset: 0 };
  const y = fromBottom - 16;
  const dy = y - power * travel;
  const grab = offset ?? (Math.abs(dy) <= 16 ? dy : 0);
  return { value: clamp((y - grab) / travel, 0, 1), offset: grab };
}

// Inner edges of the two thumb zones in viewport pixels.
export interface ThumbZones {
  left: number;
  right: number;
  top: number;
  bottom: number;
  baseline: number;
  insetLeft: number;
  insetRight: number;
  /** Right edge of the toolbar when Map is stacked under the camera. */
  stackedMapRight?: number;
}

const surfaces = new WeakMap<Element, ThumbZones>();

/** Read CSS and safe areas on resize, never force layout during a stick drag. */
export function observeThumbZones(surface: HTMLElement) {
  const steering = surface.querySelector<HTMLElement>(".touch-steering")!;
  const actions = surface.querySelector<HTMLElement>(".touch-actions")!;
  const camera = surface.querySelector<HTMLElement>(".touch-view")!;
  const map = surface.parentElement?.querySelector<HTMLElement>(".quick-map");
  const measure = () => {
    const stick = steering.getBoundingClientRect();
    const buttons = actions.getBoundingClientRect();
    const view = camera.getBoundingClientRect();
    const tool = map?.getBoundingClientRect();
    surfaces.set(surface, {
      left: Math.min(stick.right, buttons.right),
      right: Math.max(stick.left, buttons.left),
      top: view.top,
      stackedMapRight: tool && tool.top >= view.bottom ? Math.max(view.right, tool.right) : undefined,
      baseline: buttons.bottom,
      // Five 44px actions separated by 6px, even with the shorter stack.
      bottom: Math.min(stick.top, buttons.bottom - 244),
      insetLeft: Math.max(0, view.left - 64),
      insetRight: Math.max(0, surface.clientWidth - Math.max(stick.right, buttons.right)),
    });
  };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(surface);
  observer.observe(steering);
  observer.observe(actions);
  if (map) observer.observe(map);
  return () => {
    observer.disconnect();
    surfaces.delete(surface);
  };
}

export function thumbZones() {
  const element = document.querySelector(".touch-flight");
  return element ? surfaces.get(element) : undefined;
}
