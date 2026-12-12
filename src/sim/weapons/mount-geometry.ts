import type { BodyPoint } from "../airframes";
import type { LauncherId, PylonId, RackId } from "./hardpoints";

/**
 * Measured off the exported mount models. Each part hangs from its origin.
 * `bottom` is where the next part hangs from; a slot is where a store's lug
 * line sits, with the store rolled about its own axis by `rollDeg`.
 */
export interface Slot {
  at: BodyPoint;
  rollDeg: number;
}

export const PYLONS: Record<PylonId, { bottom: BodyPoint }> = {
  "f16-wing": { bottom: [0, -0.32, 0] },
  "f16-centre": { bottom: [0, -0.3, 0] },
  "fa18-wing": { bottom: [0, -0.38, 0] },
  "fa18-centre": { bottom: [0, -0.3, 0] },
  "f15-wing": { bottom: [0, -0.35, 0] },
  "f15-centre": { bottom: [0, -0.3, 0] },
  "mig29-wing": { bottom: [0, -0.3, 0] },
  "mig29-centre": { bottom: [0, -0.25, 0] },
  "su27-wing": { bottom: [0, -0.32, 0] },
  "su27-tunnel": { bottom: [0, -0.25, 0] },
  "m2000-wing": { bottom: [0, -0.3, 0] },
  "m2000-centre": { bottom: [0, -0.25, 0] },
  "f5-wing": { bottom: [0, -0.28, 0] },
  "f5-centre": { bottom: [0, -0.25, 0] },
  "jas39-wing": { bottom: [0, -0.3, 0] },
  "jas39-centre": { bottom: [0, -0.25, 0] },
};

export const LAUNCHERS: Record<LauncherId, { slot: Slot }> = {
  lau129: { slot: { at: [0, -0.1, 0], rollDeg: 0 } },
  lau7: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  lau127: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  lau114: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  lau116: { slot: { at: [0, -0.05, 0], rollDeg: 0 } },
  lau106: { slot: { at: [0, -0.05, 0], rollDeg: 0 } },
  apu60: { slot: { at: [0, -0.1, 0], rollDeg: 0 } },
  p72: { slot: { at: [0, -0.14, 0], rollDeg: 0 } },
  apu470: { slot: { at: [0, -0.15, 0], rollDeg: 0 } },
  aku470: { slot: { at: [0, -0.08, 0], rollDeg: 0 } },
  lm2000: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  lm530: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  "jas-rail": { slot: { at: [0, -0.1, 0], rollDeg: 0 } },
};

export const RACKS: Record<RackId, { slots: readonly Slot[] }> = {
  single: { slots: [{ at: [0, -0.05, 0], rollDeg: 0 }] },
  ter: {
    slots: [
      { at: [0, -0.2, 0], rollDeg: 0 },
      { at: [-0.16, -0.12, 0], rollDeg: -45 },
      { at: [0.16, -0.12, 0], rollDeg: 45 },
    ],
  },
  mer: {
    slots: [
      { at: [0, -0.2, 1.3], rollDeg: 0 },
      { at: [-0.16, -0.12, 1.3], rollDeg: -45 },
      { at: [0.16, -0.12, 1.3], rollDeg: 45 },
      { at: [0, -0.2, -1.3], rollDeg: 0 },
      { at: [-0.16, -0.12, -1.3], rollDeg: -45 },
      { at: [0.16, -0.12, -1.3], rollDeg: 45 },
    ],
  },
  ver: {
    slots: [
      { at: [0, -0.15, 0.8], rollDeg: 0 },
      { at: [0, -0.15, -0.8], rollDeg: 0 },
    ],
  },
  mbd3: {
    slots: [
      { at: [0, -0.22, 0.9], rollDeg: 0 },
      { at: [0, -0.22, -0.9], rollDeg: 0 },
      { at: [-0.2, -0.12, 0], rollDeg: -45 },
      { at: [0.2, -0.12, 0], rollDeg: 45 },
    ],
  },
};
