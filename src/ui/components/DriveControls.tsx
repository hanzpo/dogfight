import { vehicleSpeed } from "../../sim/ground-vehicle";
import { canDrive, canReturn, VEHICLE_STOPPED_MPS, type SortieState } from "../../sim/sortie";
import { keyLabel } from "../input/bindings";
import type { PilotInput } from "../input/pilot-input";

/** Key hints for getting out of the jet and back. Touch has its own button. */
export function DriveControls({state, input}: {state?: SortieState; input: PilotInput}) {
  const drive = state?.sortie.drive;
  if (!state || (!drive && !canDrive(state))) return null;
  const touch = input.scheme === "touch", pad = input.scheme === "gamepad";
  const key = (action: "drive" | "cycle") =>
    pad ? (action === "drive" ? "LB + D-pad →" : "D-pad →") : keyLabel(input.settings.bindings[action]);
  const hint = (action: "drive" | "cycle", text: string) =>
    <span className="deck-hint"><kbd>{key(action)}</kbd>{text}</span>;
  if (!drive) return touch ? null : <div className="deck-keys drive-keys">{hint("drive", "Drive")}</div>;
  if (Math.abs(vehicleSpeed(drive)) >= VEHICLE_STOPPED_MPS) return null;
  const near = canReturn(state);
  if (touch) return near ? null : <div className="deck-keys drive-keys"><span className="deck-hint">Drive back to the jet</span></div>;
  return <div className="deck-keys drive-keys">
    {near ? hint("drive", "Back to jet") : <span className="deck-hint">Drive back to the jet</span>}
    {hint("cycle", "Change vehicle")}
  </div>;
}
