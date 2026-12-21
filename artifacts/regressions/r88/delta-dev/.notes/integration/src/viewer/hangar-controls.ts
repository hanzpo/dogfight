import { clamp } from "../math";
import { CameraTouches } from "../ui/input/cameraTouches";

interface Point { x: number; y: number }
export const FIT = { zoom: 1, x: 0, y: 0 } as const;
export interface Inspection extends Point { zoom: number }

/** Offsets are fractions of the visible stage, measured from its centre. */
export function inspect(view: Inspection, factor: number, from: Point, to = from): Inspection {
  const zoom = clamp(view.zoom * factor, 1, 3.5);
  if (zoom === 1) return FIT;
  const k = zoom / view.zoom;
  const limit = (zoom - 1) / 2;
  return {
    zoom,
    x: clamp(to.x + (view.x - from.x) * k, -limit, limit),
    y: clamp(to.y + (view.y - from.y) * k, -limit, limit),
  };
}

/** Only the clear area over the model handles these events. */
export function hangarControls(stage: HTMLElement, signal: AbortSignal, orbit: (dx: number, dy: number) => void,
  change: (view: Inspection, reset?: boolean) => void) {
  let view: Inspection = FIT;
  let pinch: { start: Inspection; from: Point; factor: number } | undefined;
  const gesture = new CameraTouches();
  const options = { signal };
  const update = (next: Inspection, reset = false) => {
    if (!reset && view.zoom === next.zoom && view.x === next.x && view.y === next.y) return;
    view = next;
    change(view, reset);
  };
  const scale = (factor: number, from: Point, to = from, start = view) => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const local = (p: Point) => ({ x: (p.x - rect.left) / rect.width - .5, y: (p.y - rect.top) / rect.height - .5 });
    update(inspect(start, factor, local(from), local(to)));
  };
  stage.addEventListener("keydown", event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    if (dx || dy) {
      if (event.shiftKey && view.zoom > 1) update(inspect(view, 1, {x: 0, y: 0}, {x: dx * .08, y: dy * .08}));
      else orbit(dx * 20 / view.zoom, dy * 30 / view.zoom);
    } else if (["+", "=", "-"].includes(event.key)) {
      update(inspect(view, event.key === "-" ? .8 : 1.25, {x: 0, y: 0}));
    } else if (event.key === "Home" || event.key === "0") update(FIT, true);
    else return;
    event.preventDefault();
  }, options);
  stage.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !gesture.start(event.pointerId, {x: event.clientX, y: event.clientY}, event.timeStamp)) return;
    pinch = undefined;
    stage.setPointerCapture(event.pointerId);
  }, options);
  stage.addEventListener("pointermove", event => {
    const point = {x: event.clientX, y: event.clientY};
    const motion = gesture.move(event.pointerId, point);
    if (!motion) return;
    if (motion.zoom !== undefined) {
      // Measure the whole gesture from its original separation. Clamping
      // each finger separately would drain zoom during a two-finger pan.
      pinch ??= { start: view, from: motion.from, factor: 1 };
      pinch.factor /= motion.zoom;
      scale(pinch.factor, pinch.from, motion.to, pinch.start);
    } else if (event.shiftKey && view.zoom > 1) scale(1, {x: point.x - motion.dx, y: point.y - motion.dy}, point);
    else orbit(motion.dx / view.zoom, motion.dy / view.zoom);
  }, options);
  function finish(event: PointerEvent) {
    const action = gesture.end(event.pointerId, event.timeStamp, event.type === "pointerup");
    if (action === "reset") update(FIT, true);
  }
  stage.addEventListener("pointerup", finish, options);
  stage.addEventListener("pointercancel", finish, options);
  stage.addEventListener("lostpointercapture", finish, options);
  stage.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1;
    const pixels = clamp(event.deltaY * unit, -320, 320);
    if (pixels >= 0 && view.zoom === 1) return;
    event.preventDefault();
    scale(Math.exp(-.0025 * pixels), { x: event.clientX, y: event.clientY });
  }, { signal, passive: false });
  window.addEventListener("blur", () => gesture.cancel(), options);
  return () => {
    gesture.cancel();
    update(FIT);
  };
}
