import { scenarioById } from "../sim/scenarios";
import type { ScenarioResult } from "../sim/scenarios/runner";
import { clockTime } from "./flightSession";

const RECORDS_KEY = "dogfight.scenarios.v1";

export interface ScenarioRecord {
  done: true;
  /** Seconds for a timed scenario, points for a landing. */
  best?: number;
}

export type ScenarioRecords = Record<string, ScenarioRecord>;

export function loadRecords(): ScenarioRecords {
  try {
    const saved = JSON.parse(localStorage.getItem(RECORDS_KEY) ?? "{}") as Record<string, unknown>;
    const records: ScenarioRecords = {};
    for (const [id, value] of Object.entries(saved)) {
      if (!scenarioById(id) || !value || typeof value !== "object") continue;
      const best = (value as Record<string, unknown>)["best"];
      records[id] = { done: true, ...(typeof best === "number" && Number.isFinite(best) ? { best } : {}) };
    }
    return records;
  } catch {
    return {};
  }
}

/** Keeps a success and the better of the two scores; a failure changes nothing. */
export function recordResult(records: ScenarioRecords, result: ScenarioResult): ScenarioRecords {
  const scenario = scenarioById(result.id);
  if (!scenario || !result.success) return records;
  const before = records[result.id]?.best;
  const score = result.score;
  const better = score !== undefined && (before === undefined ||
    (scenario.score === "time" ? score < before : score > before));
  return { ...records, [result.id]: { done: true, ...(better ? { best: score } : before !== undefined ? { best: before } : {}) } };
}

export function saveRecords(records: ScenarioRecords) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch {
    // Blocked storage only means the record is not kept.
  }
}

export function scoreText(id: string, score: number | undefined) {
  if (score === undefined) return "";
  return scenarioById(id)?.score === "landing" ? String(Math.round(score)) : clockTime(score);
}
