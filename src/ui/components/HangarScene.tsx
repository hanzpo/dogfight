import type { Loadout } from "../../sim/types";
import { useEffect, useRef, type RefObject } from "react";
import { Euler, Quaternion } from "three";
import type { AirframeId } from "../../sim/airframes";
import type { ViewerSnapshot } from "../../viewer";
import { hangarHeading, hangarPosition } from "../../viewer/hangar";
import { ViewerCanvas } from "./ViewerCanvas";
import { viewerStations } from "../../viewer/stores";
import { isMissile, loadInventory } from "../../sim/weapons/inventory";
import { duelLoad, type StationLoads } from "../../sim/weapons/loadouts";

// Fly the selected model through the same weather as a match, without running
// two simulation agents behind the menu. A drag changes the camera bearing.
export function HangarScene({ jet, livery, weapons, load: ground, stage, paused }: {
  jet: AirframeId;
  livery?: string;
  weapons: Loadout;
  /** A mission load to show instead of the air loadout. */
  load?: StationLoads;
  stage: RefObject<HTMLDivElement | null>;
  paused: boolean;
}) {
  const snapshot = useRef<ViewerSnapshot>(undefined);
  useEffect(() => {
    // Hold a still frame behind dialogs, retaining the last pose on resume.
    if (paused && snapshot.current) return;
    const load = ground ?? duelLoad(jet, weapons);
    const inventory = loadInventory(jet, load);
    const stations = viewerStations(inventory);
    const rails = Array<boolean>(inventory.reduce((sum, entry) => sum + (isMissile(entry.store) ? entry.count : 0), 0)).fill(true);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const angles = new Euler(0, 0, 0, "YXZ");
    const pose = new Quaternion();
    let frame = 0;
    let time = snapshot.current?.time ?? 0;
    let last = performance.now();
    const onMotionChange = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    const draw = (now: number) => {
      if (!motion.matches && !paused) time += Math.max(0, Math.min(.08, (now - last) / 1000));
      last = now;
      angles.set(.015 + .009 * Math.sin(time * .46), hangarHeading(time), -.28 + .035 * Math.sin(time * .32));
      snapshot.current = {
        time,
        aircraft: [{
          id: "blue-1", team: "blue", alive: true, airframe: jet, livery, rails, ...(stations ? { stations } : {}),
          position: hangarPosition(time),
          orientation: pose.setFromEuler(angles).toArray(),
        }],
        tracers: [],
      };
      if (!paused && !motion.matches) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    motion.addEventListener("change", onMotionChange);
    return () => {
      motion.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
    };
  }, [jet, livery, weapons, ground, paused]);

  return (
    <div className="attract showcase" aria-hidden>
      <ViewerCanvas snapshotRef={snapshot} followId="blue-1" onReady={(viewer) => {
        if (stage.current) viewer.showHangar(stage.current);
      }} />
    </div>
  );
}
