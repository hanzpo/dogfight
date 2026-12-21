import { TouchButton } from "./TouchButton";
import { List, MapTrifold } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import type { PilotInput } from "../input/pilot-input";
import { keyLabel } from "../input/bindings";

export function FlightTools({input, open, map, empty}: {
  input: PilotInput;
  open: () => void;
  map?: () => void;
  empty?: boolean;
}) {
  const [idle,setIdle] = useState(true);
  const touch = input.scheme === "touch";
  useEffect(()=>{
    if (touch) return;
    let timer = 0;
    const move = (event: PointerEvent) => {
      // Keep the controls out of the way while using the middle of the
      // screen as a stick. Moving towards the toolbar reveals it.
      if (input.isOrbiting || (input.scheme === "desktop" &&
          (event.clientY > 100 || event.clientX > (map ? 360 : 100)))) return;
      setIdle(false);
      clearTimeout(timer);
      timer = window.setTimeout(()=>setIdle(true), 2000);
    };
    addEventListener("pointermove",move);
    return ()=>{
      clearTimeout(timer);
      removeEventListener("pointermove",move);
    };
  },[input,touch,map]);
  const shortcut = input.scheme === "gamepad" ? "D-pad ←" : keyLabel(input.settings.bindings.map);
  const addTargets = !!empty && !touch;
  const fade = idle && !touch ? " idle" : "";
  const menuName = touch ? "Menu" : input.scheme === "gamepad" ? "Menu (Start)" : "Menu (Esc)";
  return <>
    <TouchButton touch={touch} className={"hud-menu" + fade} action={open} title={menuName} label={menuName}>
      <List aria-hidden/>
    </TouchButton>
    {map && <div className={"quick-tools" + fade}>
      <TouchButton touch={touch} className="quick-map" action={map}
        label={(addTargets ? "Add targets" : "Flight map") + (touch ? "" : " · " + shortcut)}>
        {touch && <MapTrifold size={19} aria-hidden/>}
        {addTargets ? "Add targets" : "Map"}{!touch && <kbd>{shortcut}</kbd>}
      </TouchButton>
    </div>}
  </>;
}
