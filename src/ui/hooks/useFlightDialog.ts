import { useEffect, useEffectEvent } from "react";
import type { PilotInput } from "../input/pilot-input";

export type Panel = "intro" | "pause" | "controls" | "map" | "pause-map" | "loadout" | "results" | "review" | "scenarios";
type Menu = Panel | "hangar" | "preflight";
type Pad = ReturnType<PilotInput["menuControls"]>;

export function padCommand(now:Pad, last:Pad) {
  for (const key of ["back","start","accept","up","down","left","right"] as const) {
    if (now[key] && !last[key]) return key;
  }
}

export function wrapChoice(index:number, delta:number, count:number) {
  return (index + delta + count) % count;
}

type Move = "accept" | "up" | "down" | "left" | "right";
const radio = (el:HTMLElement): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "radio";

// One stop per radio group, like Tab. Left/right changes the value, up/down
// moves to another control. Use actual form controls and their change handlers.
function moveFocus(root:HTMLElement, action: Move) {
  root.dataset["controller"] = "true";
  const visible = [...root.querySelectorAll<HTMLElement>(
    ":is(button,select,summary,input):not(:disabled)",
  )].filter(item=>item.getClientRects().length && item.tabIndex >= 0 && !item.closest("dialog:not([open])"));
  const controls = visible.filter(el=>!radio(el) || el.checked);
  if (!controls.length) return;
  const index = controls.findIndex(item => item === document.activeElement);
  const focused = controls[index];
  const focus = (el:HTMLElement) => {
    el.focus({preventScroll:true});
    el.scrollIntoView({block:"nearest",inline:"nearest"});
  };
  const preferred = root.querySelector<HTMLElement>("[data-initial-focus]:not(:disabled)") ?? controls[0]!;
  if (action === "accept") return (focused ?? preferred).click();
  const delta = action === "up" || action === "left" ? -1 : 1;
  if (action === "left" || action === "right") {
    if (focused && radio(focused)) {
      const group = visible.filter(el=>radio(el) && el.name === focused.name);
      const next = group[wrapChoice(group.indexOf(focused),delta,group.length)]!;
      focus(next);
      next.click();
      return;
    }
    if (focused instanceof HTMLSelectElement && focused.length) {
      focused.selectedIndex = wrapChoice(focused.selectedIndex, delta, focused.length);
      focused.dispatchEvent(new Event("change", {bubbles:true}));
      return;
    }
    if (focused instanceof HTMLInputElement && focused.type === "range") {
      focused.stepUp(delta * 5);
      focused.dispatchEvent(new Event("input", {bubbles:true}));
      return;
    }
  }
  focus(focused ? controls[wrapChoice(index,delta,controls.length)]! : preferred);
}

export function hangarShortcut(code:string, mapKey:string, target:"page"|"choice"|"other") {
  if (target === "other") return;
  if (code === "Enter" || code === "NumpadEnter") return "primary";
  if (target === "choice") return; // Native radio keys move within that group.
  if (code === "ArrowLeft") return "previous";
  if (code === "ArrowRight") return "next";
  if (code === mapKey && mapKey.startsWith("Key")) return "map";
}

/** Edge-triggered menu input. Each new dialog samples the button that opened
 * it before listening, so holding Start cannot dismiss the next screen. */
export function useFlightDialog(panel:Menu | undefined, pilot:PilotInput, primary:()=>void, back:()=>void,
  map?:()=>void, cycle?:(step:number)=>void) {
  const execute = useEffectEvent((action:"primary"|"back"|"map"|"previous"|"next")=>{
    if (action === "primary") primary();
    if (action === "back") back();
    if (action === "map") map?.();
    if (action === "previous" || action === "next") cycle?.(action === "next" ? 1 : -1);
  });
  const pad = pilot.scheme === "gamepad";
  const hasMap = !!map;
  useEffect(()=>{
    if (!panel || panel === "map" || panel === "pause-map") return;
    const keyboard = (event:KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const key = pilot.settings.bindings.map;
      if (panel === "hangar") {
        if (document.querySelector("dialog[open]")) return;
        const target = event.target;
        const kind = target === document.body || target === document.getElementById("main") ? "page" :
          target instanceof HTMLElement && radio(target) && target.closest(".home") ? "choice" : "other";
        const action = hangarShortcut(event.code,key,kind);
        if (action && (action !== "map" || hasMap)) {
          event.preventDefault();
          execute(action);
        }
        return;
      }
      if (panel !== "pause") return;
      if (event.code === "KeyP") {
        event.preventDefault();
        execute("primary");
      } else if (/^(Key[A-Z]|Digit[0-9])$/.test(event.code) && !(event.target instanceof HTMLSelectElement)) {
        // Keep arrows and Space for native menu navigation when rebound.
        if (hasMap && event.code === key) {
          event.preventDefault();
          execute("map");
          return;
        }
        const control = document.querySelector<HTMLElement>(`dialog[open] [data-menu-key="${event.code}"]`);
        if (control) {
          event.preventDefault();
          control.click();
        }
      }
    };
    let previous = pilot.menuControls();
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      const current = pilot.menuControls();
      const action = padCommand(current, previous);
      previous = current;
      if (!action || !document.hasFocus() || document.hidden) return;
      const modal = document.querySelector<HTMLElement>("dialog[open]");
      if (panel === "hangar" && modal) return;
      if (action === "start" || action === "back") return execute(action === "start" ? "primary" : "back");
      const root = panel === "hangar" ? document.querySelector<HTMLElement>(".home") : modal;
      if (!root) return;
      if (panel === "hangar" && !root.contains(document.activeElement)) {
        const start = action === "left" || action === "right"
          ? ".aircraft-strip input:checked, .plane-select" : ".plan-modes input:checked, .plan-compact-mode";
        [...root.querySelectorAll<HTMLElement>(start)].find(el => el.getClientRects().length)?.focus();
        if (action !== "left" && action !== "right") return;
      }
      moveFocus(root,action);
    };
    if (pad) frame = requestAnimationFrame(step);
    addEventListener("keydown", keyboard);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("keydown", keyboard);
    };
  },[panel, pilot, pad, hasMap]);
}
