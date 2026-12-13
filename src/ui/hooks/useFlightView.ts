import { useEffect, useState, type RefObject } from "react";
import type { Choice } from "../setup";
import type { PilotInput } from "../input/pilot-input";
import type { DogfightViewer, ViewMode } from "../../viewer";

export const VIEWS: ReadonlyArray<Choice<ViewMode>> = [
  { value: "chase", label: "Chase" },
  { value: "cockpit", label: "Cockpit" },
  { value: "track", label: "Target track" },
  { value: "arena", label: "Arena" },
  { value: "free", label: "Free look" },
];

export function nextView(current: ViewMode) {
  return VIEWS[(VIEWS.findIndex(entry => entry.value === current) + 1) % VIEWS.length]!.value;
}

const ZOOM_PER_WHEEL_PIXEL = 0.0012;
const VIEW_KEY = "dogfight.forward-view";

export function preferredView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === "cockpit" ? "cockpit" : "chase";
  } catch {
    return "chase";
  }
}

/** Keys the page answers itself, so they are not read while typing into a field. */
export function typingInto(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName));
}

/** Camera and panel shortcuts shared by solo and online flights. */
export function useFlightView({
  viewerRef,
  inputRef,
  enabled,
  menu,
  onMenu,
  onMap,
}: {
  viewerRef: RefObject<DogfightViewer | undefined>;
  inputRef: RefObject<PilotInput>;
  /** Off while something else has the screen, such as an instant replay. */
  enabled: boolean;
  /** Whether Esc should ask for the menu: not once the fight is over. */
  menu: boolean;
  onMenu: () => void;
  onMap?: () => void;
}) {
  const [view, setView] = useState<ViewMode>(preferredView);
  const [instruments, setInstruments] = useState(true);

  useEffect(() => {
    viewerRef.current?.setView(view);
    if (view === "chase" || view === "cockpit") {
      try { localStorage.setItem(VIEW_KEY, view); } catch { /* Session only. */ }
    }
  }, [view, viewerRef]);

  // Escape inside an open dialog is the dialog's own, which closes it.
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
          typingInto(event.target) || document.querySelector("dialog[open]")) return;
      if (event.code === "Escape" || event.code === "KeyP") {
        // Otherwise the browser reads this same Escape as a request to close
        // the dialog it has just opened, and the menu flashes shut.
        event.preventDefault();
        if (menu) onMenu();
      } else if (event.code === "KeyV") {
        setView(nextView);
      } else if (event.code === "F1" || event.code === "F2") {
        event.preventDefault();
        setView(event.code === "F1" ? "cockpit" : "chase");
      } else if (event.code === inputRef.current.settings.bindings.hud &&
          !(event.target instanceof HTMLElement && event.target.closest("button"))) {
        event.preventDefault();
        setInstruments(visible => !visible);
      } else if (onMap && event.code === inputRef.current.settings.bindings.map &&
          !(event.target instanceof HTMLElement && event.target.closest("button"))) {
        event.preventDefault();
        onMap();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [enabled, menu, onMenu, onMap, inputRef]);

  // Changing Esc from pause to debrief must not release a stick held through a win.
  useEffect(() => {
    if (!enabled) return;
    const input = inputRef.current;
    input.setFlightActive(true);
    return () => input.setFlightActive(false);
  }, [enabled, inputRef]);

  useEffect(() => {
    if (!enabled) return;
    const input = inputRef.current;
    let held = input.inspectionControls().start;
    let frame = 0;
    const orbit = () => {
      const instance = viewerRef.current;
      if (instance) {
        if (menu && input.scheme === "gamepad") {
          const start = input.inspectionControls().start;
          if (start && !held) onMenu();
          held = start;
        }
        if (input.cameraButton()) setView(nextView);
        if (onMap && input.mapButton()) onMap();
        const delta = input.consumeViewDelta();
        instance.holdLook(input.isOrbiting, delta.orbitX, delta.orbitY);
        if (delta.zoom) instance.zoomBy(Math.exp(delta.zoom * ZOOM_PER_WHEEL_PIXEL));
      }
      frame = requestAnimationFrame(orbit);
    };
    frame = requestAnimationFrame(orbit);
    return () => {
      cancelAnimationFrame(frame);
      viewerRef.current?.holdLook(false, 0, 0);
    };
  }, [enabled, viewerRef, inputRef, menu, onMenu, onMap]);

  return { view, setView, instruments, setInstruments };
}
