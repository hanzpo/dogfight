import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, PilotInput } from "../src/ui/input/pilot-input";

const pad = () => ({ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) });

describe("gamepad scenario prompt", () => {
  it("starts the offer with A once per press and keeps A from firing meanwhile", () => {
    const gamepad = pad();
    vi.stubGlobal("navigator", { getGamepads: () => [gamepad] });
    try {
      const pilot = new PilotInput(DEFAULT_SETTINGS);
      pilot.scheme = "gamepad";
      pilot.setFlightActive(true);
      const a = gamepad.buttons[0]!;
      expect(pilot.offerButton(true)).toBe(false);
      a.pressed = true;
      expect(pilot.sample(.01).fire).toBe(false);
      expect(pilot.offerButton(true)).toBe(true);
      expect(pilot.offerButton(true)).toBe(false);
      expect(pilot.sample(.01).fire).toBe(false);
      pilot.offerButton(false);
      expect(pilot.sample(.01).fire).toBe(false);
      a.pressed = false;
      pilot.sample(.01);
      a.pressed = true;
      expect(pilot.offerButton(false)).toBe(false);
      expect(pilot.sample(.01).fire).toBe(true);
    } finally { vi.unstubAllGlobals(); }
  });

  it("ignores an A already held when the prompt appears and other schemes", () => {
    const gamepad = pad();
    vi.stubGlobal("navigator", { getGamepads: () => [gamepad] });
    try {
      const pilot = new PilotInput(DEFAULT_SETTINGS);
      pilot.scheme = "gamepad";
      pilot.setFlightActive(true);
      gamepad.buttons[0]!.pressed = true;
      expect(pilot.offerButton(true)).toBe(false);
      expect(pilot.offerButton(true)).toBe(false);
      gamepad.buttons[0]!.pressed = false;
      expect(pilot.offerButton(true)).toBe(false);
      gamepad.buttons[0]!.pressed = true;
      expect(pilot.offerButton(true)).toBe(true);
      pilot.scheme = "desktop";
      gamepad.buttons[0]!.pressed = false;
      pilot.offerButton(true);
      gamepad.buttons[0]!.pressed = true;
      expect(pilot.offerButton(true)).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });
});
