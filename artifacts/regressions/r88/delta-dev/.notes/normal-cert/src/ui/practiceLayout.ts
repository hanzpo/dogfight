import { readLayout, type Placement } from "../sim/practice";

const LAYOUT_KEY = "dogfight.freeFlight.v1";
// Retain edits for the current tab even when persistent storage is disabled.
let unsaved: Placement[] | undefined;

export function loadPracticeLayout(): Placement[] {
  if (unsaved) return readLayout(unsaved);
  try {
    return readLayout(JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "[]"));
  } catch {
    return [];
  }
}

export function savePracticeLayout(layout: readonly Placement[]): void {
  const safe = readLayout(layout);
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(safe));
    unsaved = undefined;
  } catch {
    unsaved = safe;
  }
}
