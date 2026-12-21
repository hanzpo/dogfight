import { ArrowCounterClockwise, Keyboard } from "@phosphor-icons/react";
import { useState, type KeyboardEvent } from "react";
import { ACTION_LABEL, ACTIONS, bindable, DEFAULT_KEYS, keyLabel, rebind, type FlightAction } from "../input/bindings";
import type { ControlScheme, PilotInputSettings } from "../input/pilot-input";
import { SCHEMES } from "../setup";
import { ChoiceGroup } from "./ChoiceGroup";

interface SettingsProps {
  scheme: ControlScheme;
  setScheme: (scheme: ControlScheme) => void;
  inputSettings: PilotInputSettings;
  setInputSettings: (settings: PilotInputSettings) => void;
}

function Bindings({ inputSettings: settings, setInputSettings: save }: Pick<SettingsProps, "inputSettings" | "setInputSettings">) {
  const [listening, setListening] = useState<FlightAction>();
  const [feedback, setFeedback] = useState("");
  const map = settings.bindings;
  const bind = (event: KeyboardEvent<HTMLButtonElement>, action: FlightAction) => {
    if (listening !== action || event.code === "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    const code = event.code;
    if (code === "Escape") {
      setListening(undefined);
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey || !bindable(code)) {
      setFeedback("Use a letter, number, arrow or Space. M, V and P are reserved.");
      return;
    }
    const other = ACTIONS.find(k => k !== action && map[k] === code);
    save({ ...settings, bindings: rebind(map, action, code) });
    setFeedback(other ? ACTION_LABEL[other] + " moved to " + keyLabel(map[action]) : "");
    setListening(undefined);
  };
  return <details className="bindings">
    <summary><Keyboard size={19} /> Keyboard bindings</summary>
    <p>Select a key, then press its replacement. Shared keys swap.</p>
    <div className="binding-grid">
      {ACTIONS.map(action => <button key={action} type="button"
        aria-pressed={listening === action}
        onClick={event => {
          event.currentTarget.focus();
          setFeedback("");
          setListening(listening === action ? undefined : action);
        }}
        onBlur={() => setListening(undefined)}
        onKeyDown={event => bind(event, action)}>
        {ACTION_LABEL[action]}
        <kbd>{listening === action ? "Press…" : keyLabel(map[action])}</kbd>
      </button>)}
    </div>
    <p role="status">{feedback}</p>
    <button type="button" className="quiet" onClick={() => {
      save({ ...settings, bindings: { ...DEFAULT_KEYS } });
      setFeedback("Default keys restored.");
    }}><ArrowCounterClockwise size={15} /> Reset keys</button>
  </details>;
}

export function ControlOptions({scheme, setScheme, inputSettings, setInputSettings}: SettingsProps) {
  const change = (value: Partial<PilotInputSettings>) => setInputSettings({ ...inputSettings, ...value });
  return <div className="pilot-options">
    <ChoiceGroup legend="Input" name="controls" variant="segmented" initialFocus
      choices={SCHEMES} value={scheme} onChange={setScheme} />
    {scheme === "touch" && <div className="stick-options">
      <ChoiceGroup legend="Stick hand" name="stick-hand" variant="segmented"
        choices={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]}
        value={inputSettings.touchStickSide} onChange={touchStickSide => change({ touchStickSide })} />
      <ChoiceGroup legend="Nose up" name="nose-up" variant="segmented"
        choices={[{ value: "down", label: "Drag down" }, { value: "up", label: "Drag up" }]}
        value={inputSettings.invertTouchPitch ? "up" : "down"}
        onChange={value => change({ invertTouchPitch: value === "up" })} />
    </div>}
    {scheme === "desktop" && <>
      <p className="mouse-guide">Screen centre is neutral. Move away to steer. Hold right mouse to look.</p>
      <label className="flight-setting">
        Stick travel
        <input type="range" aria-label="Stick travel" min={80} max={1000} step={10}
          value={inputSettings.mousePixelsForFullDeflection}
          onChange={event => change({ mousePixelsForFullDeflection: event.currentTarget.valueAsNumber })} />
        <output>{inputSettings.mousePixelsForFullDeflection}px</output>
      </label>
      <label className="option-check">
        <input type="checkbox" checked={inputSettings.invertMousePitch}
          onChange={event => change({ invertMousePitch: event.target.checked })} />
        Invert mouse pitch
      </label>
    </>}
    {scheme === "gamepad" && <>
      <p className="mouse-guide">D-pad to navigate · A to select · B to go back · Start to fly</p>
      <label className="flight-setting">
        Dead zone
        <input type="range" min={0} max={.5} step={.01} aria-label="Gamepad dead zone"
          value={inputSettings.gamepadDeadzone}
          onChange={event => change({ gamepadDeadzone: event.currentTarget.valueAsNumber })} />
        <output>{Math.round(inputSettings.gamepadDeadzone * 100)}%</output>
      </label>
    </>}
    <div className="flight-options">
      <label className="option-check">
        <input type="checkbox" checked={inputSettings.showLead}
          onChange={event => change({ showLead: event.target.checked })} />
        Air-to-air lead marker
      </label>
      <label className="option-check">
        <input type="checkbox" checked={inputSettings.showHints}
          onChange={event => change({ showHints: event.target.checked })} />
        Show control hints in flight
      </label>
    </div>
    {scheme === "desktop" && <Bindings inputSettings={inputSettings} setInputSettings={setInputSettings} />}
  </div>;
}
