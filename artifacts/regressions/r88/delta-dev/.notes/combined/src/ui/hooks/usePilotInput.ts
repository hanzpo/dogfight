import { useCallback, useEffect, useRef, useState } from "react";
import { PilotInput, saveSettings, type ControlScheme, type PilotInputSettings } from "../input/pilot-input";
import { loadSetup, saveSetup } from "../setup";

// Local and network matches must agree about both the bindings and the
// virtual stick. Changing devices never restarts a flight or moves the throttle.
export function usePilotInput(initial?: ControlScheme) {
  const [pilot] = useState(() => {
    const input = new PilotInput();
    input.setFlightActive(false);
    input.scheme = initial ?? loadSetup().scheme;
    return input;
  });
  const inputRef = useRef(pilot);
  const [scheme, changeScheme] = useState(pilot.scheme);
  const [inputSettings, changeSettings] = useState(pilot.settings);

  useEffect(() => pilot.attach(document.getElementById("viewport") ?? document.body), [pilot]);

  const setScheme = useCallback((next: ControlScheme) => {
    if (next === pilot.scheme) return;
    pilot.releaseControls();
    pilot.scheme = next;
    changeScheme(next);
    saveSetup({ ...loadSetup(), scheme: next });
  }, [pilot]);

  const setInputSettings = useCallback((settings: PilotInputSettings) => {
    pilot.releaseControls();
    pilot.settings = settings;
    changeSettings(settings);
    saveSettings(settings);
  }, [pilot]);

  return { inputRef, scheme, setScheme, inputSettings, setInputSettings };
}

export type PilotControls = ReturnType<typeof usePilotInput>;
