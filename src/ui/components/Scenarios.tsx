import { useEffect, useEffectEvent } from "react";
import { Check, Flag, X } from "@phosphor-icons/react";
import type { Sortie } from "../../sim/sortie";
import type { ControlScheme, PilotInput } from "../input/pilot-input";
import type { AircraftState } from "../../sim/types";
import { SCENARIOS, scenarioById, type Scenario } from "../../sim/scenarios";
import { objectiveProgress, offerPoint } from "../../sim/scenarios/runner";
import type { SortieState } from "../../sim/sortie";
import { clockTime } from "../flightSession";
import { scoreText, type ScenarioRecords } from "../scenarioRecords";

const RESULT_S = 8;

function distanceText(metres: number) {
  return metres < 950 ? "Here" : metres < 9500 ? (metres / 1000).toFixed(1) + " km" : Math.round(metres / 1000) + " km";
}

function Legs({count, done}: {count:number; done:number}) {
  return <div className="mission-legs" style={{gridTemplateColumns:`repeat(${count},1fr)`}} aria-hidden>
    {Array.from({length:count},(_,i)=><i key={i} data-done={i < done}/>)}
  </div>;
}

/** The running scenario: its objective, progress and clock, in the corner of the flight view. */
export function ScenarioPanel({state}: {state: SortieState}) {
  const active = state.sortie.scenario;
  if (!active || active.result) return null;
  const scenario = active.def;
  const objective = scenario.objectives[active.stage];
  const {done, total} = objectiveProgress(state, scenario, active);
  const elapsed = state.time - active.startedAt;
  const clock = scenario.timeLimit !== undefined ? Math.max(0, scenario.timeLimit - elapsed) : elapsed;
  const count = objective?.kind === "survive" ? clockTime(done) + " / " + clockTime(total) : total > 1 ? done + " / " + total : "";
  return <section className="scenario-panel" aria-label={scenario.name}>
    <header>
      <strong>{scenario.name}</strong>
      <time data-low={scenario.timeLimit !== undefined && clock < 30}>{clockTime(clock)}</time>
    </header>
    <p>{objective?.label}{count && <span className="mission-count"> {count}</span>}</p>
    {scenario.objectives.length > 1 && <Legs count={scenario.objectives.length} done={active.stage}/>}
  </section>;
}

/** A scenario on offer where the pilot is: a key or a tap starts it. */
export function ScenarioOffer({sortie, scheme, input, accept}: {
  sortie: Sortie;
  scheme: ControlScheme;
  input?: PilotInput;
  accept: (id: string, here: boolean) => void;
}) {
  const scenario = !sortie.scenario ? scenarioById(sortie.offer?.id) : undefined;
  const ring = sortie.offer?.until !== undefined;
  const start = useEffectEvent(() => scenario && accept(scenario.id, ring));
  const pad = scheme === "gamepad" && !!scenario && !!input;
  useEffect(() => {
    if (!pad) return;
    let frame = requestAnimationFrame(function poll() {
      if (input.offerButton(!document.querySelector("dialog[open]"))) start();
      frame = requestAnimationFrame(poll);
    });
    return () => {
      cancelAnimationFrame(frame);
      input.offerButton(false);
    };
  }, [pad, input]);
  useEffect(() => {
    if (!scenario) return;
    const key = (event: KeyboardEvent) => {
      if (event.code !== "Enter" || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        event.target instanceof HTMLButtonElement || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      start();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [scenario]);
  if (!scenario) return null;
  return <button type="button" className="scenario-offer" onClick={start}>
    <Flag weight="fill" aria-hidden/>
    <span><strong>{scenario.name}</strong><small>{scenario.kind}</small></span>
    {scheme === "desktop" ? <kbd>Enter</kbd> : scheme === "gamepad" ? <kbd className="pad-button" aria-label="A button">A</kbd> : <b>Start</b>}
  </button>;
}

/** How the last scenario ended, for a few seconds after. */
export function ScenarioResultNotice({sortie, time, records}: {sortie: Sortie; time: number; records: ScenarioRecords}) {
  const result = sortie.scenarioResult;
  const scenario = result && scenarioById(result.id);
  if (!result || !scenario || time - result.at > RESULT_S || result.reason === "Abandoned.") return null;
  const best = records[result.id]?.best;
  const score = scoreText(result.id, result.score);
  return <div className="scenario-result" data-success={result.success} role="status">
    <span className="scenario-mark" aria-hidden>{result.success ? <Check weight="bold"/> : <X weight="bold"/>}</span>
    <div>
      <strong>{scenario.name} {result.success ? "complete" : "failed"}</strong>
      <p>{result.reason}</p>
      {score && <p className="scenario-score">
        {scenario.score === "landing" ? "Score " : ""}{score}
        {best !== undefined && best !== result.score && <span> · Best {scoreText(result.id, best)}</span>}
        {best === result.score && <span> · Best</span>}
      </p>}
    </div>
  </div>;
}

function Status({scenario, records}: {scenario: Scenario; records: ScenarioRecords}) {
  const record = records[scenario.id];
  if (!record) return null;
  return <span className="scenario-status" aria-label={"Completed" + (record.best !== undefined ? ", best " + scoreText(scenario.id, record.best) : "")}>
    <Check weight="bold" aria-hidden/>{record.best !== undefined && scoreText(scenario.id, record.best)}
  </span>;
}

/** Every scenario, nearest first, with what was done before. */
export function ScenarioList({jet, records, active, start, abandon, back}: {
  jet?: AircraftState;
  records: ScenarioRecords;
  active?: string;
  start: (id: string) => void;
  abandon: () => void;
  back: () => void;
}) {
  const far = (scenario: Scenario) => {
    if (!jet) return 0;
    const point = offerPoint(scenario);
    return Math.hypot(point.x - jet.position.x, point.z - jet.position.z);
  };
  const list = SCENARIOS.map(scenario => ({scenario, distance: far(scenario)})).sort((a, b) => a.distance - b.distance);
  return <div className="scenario-list">
    <ul>
      {list.map(({scenario, distance}) => <li key={scenario.id}>
        <button type="button" onClick={() => start(scenario.id)} aria-current={active === scenario.id || undefined}
          data-initial-focus={list[0]!.scenario === scenario || undefined}>
          <span className="scenario-name"><strong>{scenario.name}</strong><Status scenario={scenario} records={records}/></span>
          <span className="scenario-summary">{scenario.summary}</span>
          <span className="scenario-meta">{scenario.kind}{jet && <> · {distanceText(distance)}</>}</span>
        </button>
      </li>)}
    </ul>
    <div className="dialog-actions">
      {active && <button type="button" onClick={abandon}>Abandon {scenarioById(active)?.name}</button>}
      <button type="button" className="quiet" onClick={back}>Back</button>
    </div>
  </div>;
}
