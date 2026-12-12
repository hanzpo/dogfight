import { clamp } from "../math";
import type { AirframeId } from "../sim/airframes";
import {
  inRange, MAX_HEIGHT, MAX_MARKERS, MIN_HEIGHT, readLayout,
  type MapPoint, type Placement, type PracticeKind,
} from "../sim/practice";

interface MapEdit {
  points: Placement[];
  selected?: number;
}

export interface MapDraft extends MapEdit {
  history: MapEdit[];
  nextId: number;
  message?: string;
  heightDrag?: symbol;
}

export type MapAction =
  | { type:"add"; kind:PracticeKind; point:MapPoint; height:number; airframe?:AirframeId }
  | { type:"airframe"; airframe:AirframeId }
  | { type:"move"; id:number; point:MapPoint }
  | { type:"height"; height:number; drag?:symbol }
  | { type:"select"; id?:number }
  | { type:"remove" | "clear" | "undo" };

export function startDraft(initial: readonly Placement[]): MapDraft {
  const points = readLayout(initial);
  return { points, history:[], nextId:nextAvailable(points,1) };
}

function nextAvailable(points:Placement[], start:number) {
  while (points.some(p=>p.id === start)) start++;
  return start;
}

function safeHeight(kind: PracticeKind, height: number) {
  return kind === "Bullseye" ? 0 : clamp(Number.isFinite(height) ? height : 500,MIN_HEIGHT,MAX_HEIGHT);
}

// Each drag is a single undoable edit. Keep stable IDs when markers move so
// saving unrelated changes can't bring cleared objects back by accident.
export function mapEdit(draft: MapDraft, action: MapAction): MapDraft {
  const {points, selected, history, nextId} = draft;
  const next = (after: Placement[], pick?:number) => ({
    points:after, selected:pick, nextId, history:[...history.slice(-49),{points,selected}],
  });
  const outside = { ...draft, message:"Place inside the dashed boundary." };
  switch (action.type) {
    case "select":
      return { ...draft, selected:action.id, message:undefined, heightDrag:undefined };
    case "add": {
      if (!inRange(action.point)) return outside;
      if (points.length >= MAX_MARKERS) return { ...draft, message:"Map full. Remove a marker first." };
      const point: Placement = {id:nextId,kind:action.kind,x:action.point.x,z:action.point.z,height:safeHeight(action.kind,action.height)};
      if (action.kind === "Opponent" && action.airframe) point.airframe = action.airframe;
      const added = next([...points,point],nextId);
      added.nextId = nextAvailable(added.points,nextId+1);
      return added;
    }
    case "move":
      if (!inRange(action.point)) return outside;
      if (!points.some(p=>p.id===action.id)) return draft;
      return next(points.map(p=>p.id===action.id ? {...p,x:action.point.x,z:action.point.z} : p),action.id);
    case "height": {
      const marker = points.find(p=>p.id===selected);
      if (!marker || marker.kind==="Bullseye") return draft;
      const height = safeHeight(marker.kind,action.height);
      if (height === marker.height) return draft;
      const updated = points.map(p=>p===marker ? {...p,height} : p);
      // Use the live value for every sample, but only save an undo point
      // at the start of the drag. Returning to its initial value cancels it.
      const prior = action.drag && action.drag === draft.heightDrag && history.at(-1);
      if (prior) {
        if (prior.points.find(p=>p.id===selected)?.height === height) {
          return {...prior,history:history.slice(0,-1),nextId};
        }
        return {...draft,points:updated};
      }
      return {...next(updated,selected),heightDrag:action.drag};
    }
    case "airframe": {
      const marker = points.find(p=>p.id===selected);
      if (marker?.kind !== "Opponent" || marker.airframe === action.airframe) return draft;
      return next(points.map(p=>p===marker ? {...p,airframe:action.airframe} : p),selected);
    }
    case "remove":
      return selected === undefined ? draft : next(points.filter(p=>p.id!==selected));
    case "clear":
      return points.length ? next([]) : draft;
    case "undo": {
      const before = history.at(-1);
      return before ? {...before,history:history.slice(0,-1),nextId} : draft;
    }
  }
}
