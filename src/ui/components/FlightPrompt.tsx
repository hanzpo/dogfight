import { useEffect, useEffectEvent, type ReactNode } from "react";
import { typingInto } from "../hooks/useFlightView";
import { TouchButton } from "./TouchButton";

/** Hints never take the mouse away from the flight surface. Only Touch mode
 * needs a button. Escape and gamepad Start are handled by useFlightEnd. */
export function FlightPrompt({ className, touch, enter, action, children }: {
  className: string;
  touch: boolean;
  enter?: boolean;
  action: () => void;
  children: ReactNode;
}) {
  const confirm = useEffectEvent(action);
  useEffect(() => {
    if (!enter) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Enter" && event.code !== "NumpadEnter") return;
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
          event.isComposing || typingInto(event.target) || event.target instanceof HTMLButtonElement ||
          document.querySelector("dialog[open]")) return;
      event.preventDefault();
      confirm();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enter]);

  return touch
    ? <TouchButton className={className} action={action}>{children}</TouchButton>
    : <span className={className + " flight-hint"}>{children}</span>;
}
