import { describe, expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { jettisonable } from "../src/sim/loadout";
import { createFreeFlight } from "../src/sim/sortie";
import { jettison } from "../src/sim/weapons/inventory";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";
import { TouchControls } from "../src/ui/components/TouchControls";

describe("touch jettison", () => {
  const controls = (canJettison: boolean) => {
    const input = new PilotInput(DEFAULT_SETTINGS);
    input.scheme = "touch";
    return render(<TouchControls input={input} extra={false} view="chase" setView={() => {}} sortie canJettison={canJettison}/>);
  };

  it("shows the button only while there is something to drop", () => {
    const strike = createFreeFlight("f16c", [], { preset: "strike" }).sortie.stores;
    expect(jettisonable(strike)).toBe(true);
    expect(controls(true)).toContain("touch-jettison");
    expect(controls(true)).toContain(">Jettison<");
    expect(controls(false)).not.toContain("touch-jettison");
    while (jettison(strike.inventory));
    expect(jettisonable(strike)).toBe(false);
    expect(strike.inventory.some(entry => entry.remaining > 0)).toBe(true);
    expect(jettisonable(createFreeFlight("f16c", [], { preset: "clean" }).sortie.stores)).toBe(false);
  });

  it("queues one jettison per tap", () => {
    const input = new PilotInput(DEFAULT_SETTINGS);
    input.scheme = "touch";
    input.setFlightActive(true);
    input.queueJettison();
    expect(input.sample(.01).jettison).toBe(true);
    expect(input.sample(.01).jettison).toBeUndefined();
  });
});
