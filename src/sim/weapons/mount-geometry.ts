import type { BodyPoint } from "../airframes";
import type { LauncherId, PylonId, RackId } from "./hardpoints";

/**
 * Measured off the exported mount models by tools/models/mounts/build.py.
 * Each part hangs from its origin. `bottom` is where the next part hangs
 * from; a slot is where a store's lug line sits, with the store rolled about
 * its own axis by `rollDeg`: positive turns its underside toward the right.
 */
export interface Slot {
  at: BodyPoint;
  rollDeg: number;
}

export const PYLONS: Record<PylonId, { bottom: BodyPoint }> = {
  "f16-wing": { bottom: [0, -0.33, 0.3] },
  "f16-centre": { bottom: [0, -0.22, 0] },
  "fa18-wing": { bottom: [0, -0.4, 0.1] },
  "fa18-centre": { bottom: [0, -0.26, 0] },
  "f15-wing": { bottom: [0, -0.56, 0.3] },
  "f15-centre": { bottom: [0, -0.3, 0] },
  "mig29-wing": { bottom: [0, -0.3, 0.05] },
  "mig29-centre": { bottom: [0, -0.2, 0] },
  "su27-wing": { bottom: [0, -0.34, 0.2] },
  "su27-tunnel": { bottom: [0, -0.2, 0] },
  "m2000-wing": { bottom: [0, -0.28, 0.15] },
  "m2000-centre": { bottom: [0, -0.24, 0] },
  "f5-wing": { bottom: [0, -0.24, -0.02] },
  "f5-centre": { bottom: [0, -0.22, 0] },
  "jas39-wing": { bottom: [0, -0.28, 0.05] },
  "jas39-centre": { bottom: [0, -0.22, 0] },
  "j10-outer": { bottom: [0, -0.22, 0.05] },
  "j10-wing": { bottom: [0, -0.3, 0.05] },
  "j10-centre": { bottom: [0, -0.22, 0] },
};

export const LAUNCHERS: Record<LauncherId, { slot: Slot }> = {
  lau129: { slot: { at: [0, -0.165, 0.35], rollDeg: 0 } },
  lau7: { slot: { at: [0, -0.155, 0.15], rollDeg: 0 } },
  lau127: { slot: { at: [0, -0.165, 0.25], rollDeg: 0 } },
  lau114: { slot: { at: [0, -0.145, 0.45], rollDeg: 0 } },
  apu60: { slot: { at: [0, -0.135, 0.15], rollDeg: 0 } },
  p72: { slot: { at: [0, -0.165, 0.2], rollDeg: 0 } },
  apu470: { slot: { at: [0, -0.195, 0.3], rollDeg: 0 } },
  lm2000: { slot: { at: [0, -0.155, 0.2], rollDeg: 0 } },
  lm530: { slot: { at: [0, -0.165, 0.25], rollDeg: 0 } },
  "jas-rail": { slot: { at: [0, -0.135, 0.2], rollDeg: 0 } },
  "pl8-rail": { slot: { at: [0, -0.145, 0.2], rollDeg: 0 } },
  "pl12-rail": { slot: { at: [0, -0.155, 0.25], rollDeg: 0 } },
  lau116: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  lau106: { slot: { at: [0, -0.12, 0], rollDeg: 0 } },
  aku470: { slot: { at: [0, -0.18, 0], rollDeg: 0 } },
};

export const RACKS: Record<RackId, { slots: readonly Slot[] }> = {
  single: { slots: [{ at: [0, -0.07, 0], rollDeg: 0 }] },
  ter: {
    slots: [
      { at: [-0.15, -0.14, 0], rollDeg: -45 },
      { at: [0.15, -0.14, 0], rollDeg: 45 },
      { at: [0, -0.27, 0], rollDeg: 0 },
    ],
  },
  mer: {
    slots: [
      { at: [-0.15, -0.14, 1.25], rollDeg: -45 },
      { at: [0.15, -0.14, 1.25], rollDeg: 45 },
      { at: [0, -0.27, 1.25], rollDeg: 0 },
      { at: [-0.15, -0.14, -1.25], rollDeg: -45 },
      { at: [0.15, -0.14, -1.25], rollDeg: 45 },
      { at: [0, -0.27, -1.25], rollDeg: 0 },
    ],
  },
  ver: {
    slots: [
      { at: [-0.17, -0.2, 0], rollDeg: -30 },
      { at: [0.17, -0.2, 0], rollDeg: 30 },
    ],
  },
  mbd3: {
    slots: [
      { at: [-0.16, -0.16, 1.15], rollDeg: -45 },
      { at: [0.16, -0.16, 1.15], rollDeg: 45 },
      { at: [-0.16, -0.16, -1.15], rollDeg: -45 },
      { at: [0.16, -0.16, -1.15], rollDeg: 45 },
      { at: [0, -0.29, 1.15], rollDeg: 0 },
      { at: [0, -0.29, -1.15], rollDeg: 0 },
    ],
  },
};
