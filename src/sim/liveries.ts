import type { AirframeId } from "./airframes";

interface Livery {
  /** The empty id uses the paint packed inside the GLB. */
  id: string;
  name: string;
  colors: readonly [string, string, string];
}

export const LIVERIES: Record<AirframeId, readonly [Livery, ...Livery[]]> = {
  f16c: [
    { id: "", name: "Hill · 419 FW", colors: ["#636a74", "#9fa6ac", "#353a40"] },
    { id: "arctic", name: "Arctic · 354 FW", colors: ["#202530", "#747c84", "#dfdfd9"] },
  ],
  f15c: [
    { id: "", name: "Lakenheath · 86-0154", colors: ["#939ca6", "#737f8e", "#c69849"] },
    { id: "aggressor", name: "65 AGRS · 78-0515", colors: ["#b1cdda", "#4b7592", "#e3af42"] },
  ],
  fa18c: [
    { id: "", name: "VFA-37 Ragin’ Bulls", colors: ["#879299", "#a4adb2", "#202933"] },
    { id: "cf18", name: "CF-18 · RCAF 188774", colors: ["#84929e", "#bbc3c8", "#545f69"] },
  ],
  f5e: [
    { id: "", name: "Alconbury · 74-1553", colors: ["#d2b996", "#80805e", "#664536"] },
    { id: "suisse", name: "Patrouille Suisse", colors: ["#f5f4ef", "#cd1428", "#e9eae7"] },
  ],
  jas39c: [
    { id: "", name: "Sweden · 39223", colors: ["#939ca6", "#b0b7bf", "#484d53"] },
    { id: "puma", name: "Puma · Tiger Meet 2023", colors: ["#25252d", "#b12d28", "#d3a34f"] },
  ],
  mig29a: [
    { id: "", name: "Farnborough · Blue 10", colors: ["#9ca6a3", "#b5bcba", "#505963"] },
    { id: "luftwaffe", name: "Luftwaffe · 29+05", colors: ["#818e98", "#b0b9c1", "#2f3339"] },
  ],
  su27s: [
    { id: "", name: "Le Bourget · 388", colors: ["#a6bdce", "#b5c7d2", "#cecfca"] },
    { id: "pixel", name: "Ukraine · Blue 58", colors: ["#105294", "#1485c8", "#65b6e4"] },
  ],
  j10a: [
    { id: "", name: "PLAAF · 50655", colors: ["#8d9baa", "#aebbc9", "#535861"] },
    { id: "bayi", name: "Bayi · 07", colors: ["#17264b", "#e1e7ef", "#cc223a"] },
  ],
  m2000c: [
    { id: "", name: "Orange · 2-EY", colors: ["#8fa2b5", "#bebfc2", "#324e69"] },
    { id: "aegean", name: "Hellenic Air Force · 217", colors: ["#7895a9", "#c0c8cf", "#172d4d"] },
  ],
};

/** Saved setups, links and remote players may come from a different version. */
export function liveryFor(jet: AirframeId, id: unknown): Livery {
  const choices = LIVERIES[jet];
  return choices.find(choice => choice.id === id) ?? choices[0];
}
