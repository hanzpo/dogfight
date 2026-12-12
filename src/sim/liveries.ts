import type { AirframeId } from "./airframes";

interface Livery {
  /** The empty id uses the paint packed inside the GLB. */
  id: string;
  name: string;
  colors: readonly [string, string, string];
}

export const LIVERIES: Record<AirframeId, readonly [Livery, ...Livery[]]> = {
  f16c: [{ id: "", name: "Hill Grey", colors: ["#636a74", "#9fa6ac", "#353a40"] }],
  f15c: [{ id: "", name: "Lakenheath", colors: ["#939ca6", "#737f8e", "#c69849"] }],
  fa18c: [
    { id: "", name: "VFA-37 Ragin’ Bulls", colors: ["#879299", "#a4adb2", "#202933"] },
    { id: "cf18", name: "CF-18 · RCAF 188774", colors: ["#84929e", "#bbc3c8", "#545f69"] },
  ],
  f5e: [{ id: "", name: "Alconbury", colors: ["#d2b996", "#80805e", "#664536"] }],
  jas39c: [{ id: "", name: "Swedish Air Force", colors: ["#939ca6", "#b0b7bf", "#484d53"] }],
  mig29a: [{ id: "", name: "Fulcrum Grey", colors: ["#9ca6a3", "#b5bcba", "#505963"] }],
  su27s: [{ id: "", name: "Flanker Blue", colors: ["#a6bdce", "#b5c7d2", "#cecfca"] }],
  m2000c: [{ id: "", name: "Orange", colors: ["#8fa2b5", "#bebfc2", "#324e69"] }],
};

/** Saved setups, links and remote players may come from a different version. */
export function liveryFor(jet: AirframeId, id: unknown): Livery {
  const choices = LIVERIES[jet];
  return choices.find(choice => choice.id === id) ?? choices[0];
}
