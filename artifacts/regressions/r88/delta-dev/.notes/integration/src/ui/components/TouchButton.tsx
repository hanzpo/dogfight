import { useEffect, useEffectEvent, useRef, type PointerEvent, type ReactNode } from "react";

export type Finger = PointerEvent<HTMLElement>;

// A rotation moves the pads to new screen coordinates. Release the old
// contacts before another movement can be read against the new layout.
export function useTouchCancellation(release: () => void) {
  const cancel = useEffectEvent(release);
  useEffect(() => {
    const orientation = matchMedia("(orientation: portrait)");
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", cancel);
    orientation.addEventListener("change", cancel);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", cancel);
      orientation.removeEventListener("change", cancel);
      cancel();
    };
  }, []);
}

// Pointer capture is per surface, including non-primary touches. Switching
// camera, changing modes or lifting the other thumb never owns this pointer.
export function useFinger(move: (event: Finger) => void, release: (completed: boolean, event?: Finger) => void,
  nativeClick = false) {
  const owner = useRef<{id: number; element: HTMLElement} | null>(null);
  const end = (event?: Finger) => {
    const finger = owner.current;
    if (!finger || (event && event.pointerId !== finger.id)) return;
    owner.current = null;
    finger.element.removeAttribute("data-held");
    if (!event && finger.element.hasPointerCapture(finger.id)) {
      finger.element.releasePointerCapture(finger.id);
    }
    release(event?.type === "pointerup", event);
  };
  useTouchCancellation(() => end());
  return {
    onPointerDown(event: Finger) {
      if (owner.current || event.button !== 0) return;
      if (!nativeClick || !event.isPrimary) event.preventDefault();
      const element = event.currentTarget;
      element.setPointerCapture(event.pointerId);
      owner.current = {id: event.pointerId, element};
      element.dataset.held = "true";
      move(event);
    },
    onPointerMove(event: Finger) {
      if (event.pointerId === owner.current?.id) move(event);
    },
    onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
  };
}

// Only the primary touch is guaranteed a click. Let that native click open
// dialogs so it cannot land on the new backdrop and dismiss it immediately.
// The other thumb completes its own tap on release.
export function TouchButton({className, label, title, pressed, action, children, touch = true}: {
  className: string;
  label?: string;
  title?: string;
  pressed?: boolean;
  action: () => void;
  children: ReactNode;
  touch?: boolean;
}) {
  const clickReady = useRef(false);
  const finger = useFinger(() => {}, (completed, event) => {
    clickReady.current = false;
    if (!completed || !event) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) return;
    if (event.isPrimary) clickReady.current = true;
    else action();
  }, true);
  return <button {...(touch ? finger : {})} type="button" className={className} title={title}
    aria-label={label} aria-pressed={pressed}
    onClick={event => {
      if (!touch || event.detail === 0 || clickReady.current) action();
      clickReady.current = false;
    }}>{children}</button>;
}
