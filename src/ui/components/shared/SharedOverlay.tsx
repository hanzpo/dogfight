import { useEffect, useRef, useState, type RefObject } from "react";
import { Vector3 } from "three";
import { RESPAWN_MS, type SharedFlight } from "../../../net/shared/session";
import { AIRFRAMES } from "../../../sim/airframes";
import { CARRIER_ID, CARRIER_NAME } from "../../../sim/carrier-layout";
import { baseById } from "../../../sim/world";
import type { DogfightViewer } from "../../../viewer";

/** Names are fully drawn up to this range and gone past the far one. */
const NEAR_M = 1_500;
const FAR_M = 12_000;
const LABEL_HEIGHT = 20;
const ABOVE_M = 4;

const point = new Vector3();
const toPoint = new Vector3();
const forward = new Vector3();

function distanceText(metres: number | undefined): string {
  if (metres === undefined) return "";
  return metres < 1_000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1_000).toFixed(metres < 10_000 ? 1 : 0)} km`;
}

/** A name over each other jet, fading with range; nearer names win when two would overlap. */
function Labels({ flight, viewer }: { flight: SharedFlight; viewer: RefObject<DogfightViewer | undefined> }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nodes = new Map<string, HTMLSpanElement>();
    const placed: Array<{ x: number; y: number; width: number }> = [];
    const order: Array<{ id: string; distance: number }> = [];
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const host = root.current;
      const view = viewer.current;
      if (!host || !view) return;
      const width = host.clientWidth;
      const height = host.clientHeight;
      const camera = view.camera;
      camera.getWorldDirection(forward);
      order.length = 0;
      for (const remote of flight.remotes.values()) {
        const node = nodes.get(remote.id);
        if (node && node.textContent !== remote.entry.name) node.textContent = remote.entry.name;
        if (!remote.entry.flying || remote.track.empty) continue;
        order.push({ id: remote.id, distance: remote.pose.position.distanceTo(camera.position) });
      }
      order.sort((a, b) => a.distance - b.distance);
      for (const [id, node] of nodes) {
        if (!flight.remotes.has(id)) {
          node.remove();
          nodes.delete(id);
        } else node.style.visibility = "hidden";
      }
      placed.length = 0;
      for (const { id, distance } of order) {
        const remote = flight.remotes.get(id)!;
        let node = nodes.get(id);
        if (!node) {
          node = document.createElement("span");
          node.className = "shared-label";
          node.textContent = remote.entry.name;
          host.appendChild(node);
          nodes.set(id, node);
        }
        const fade = Math.max(0, Math.min(1, (FAR_M - distance) / (FAR_M - NEAR_M)));
        if (fade <= 0 || !remote.view.alive) continue;
        point.copy(remote.pose.position);
        point.y += ABOVE_M + Math.min(60, distance * 0.012);
        if (toPoint.copy(point).sub(camera.position).dot(forward) <= 0) continue;
        point.project(camera);
        const x = ((point.x + 1) / 2) * width;
        let y = ((1 - point.y) / 2) * height;
        if (x < -40 || x > width + 40 || y < -20 || y > height + 20) continue;
        const labelWidth = node.offsetWidth || 60;
        let tries = 0;
        while (tries < 3 && placed.some((other) => Math.abs(other.x - x) < (other.width + labelWidth) / 2 && Math.abs(other.y - y) < LABEL_HEIGHT)) {
          y -= LABEL_HEIGHT;
          tries += 1;
        }
        if (tries === 3) continue;
        placed.push({ x, y, width: labelWidth });
        node.style.visibility = "visible";
        node.style.opacity = String(0.35 + 0.65 * fade);
        node.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      for (const node of nodes.values()) node.remove();
    };
  }, [flight, viewer]);
  return <div ref={root} className="shared-labels" aria-hidden />;
}

/** Who else is in the room: name, jet and how far away. */
function Roster({ flight }: { flight: SharedFlight }) {
  const [rows, setRows] = useState(() => flight.listing(performance.now()));
  useEffect(() => {
    const timer = setInterval(() => setRows(flight.listing(performance.now())), 500);
    return () => clearInterval(timer);
  }, [flight]);
  if (!rows.length) return null;
  return <section className="shared-roster" aria-label="Pilots in the room">
    {rows.map((row) => <div key={row.id} className="shared-roster-row" data-away={!row.flying}>
      <span className="shared-roster-name">{row.name}</span>
      <span className="shared-roster-jet">{AIRFRAMES[row.airframe].name}</span>
      <span className="shared-roster-range">{row.flying ? distanceText(row.distanceM) : "In lobby"}</span>
    </div>)}
  </section>;
}

export function SharedOverlay({ flight, viewer, roster }: {
  flight: SharedFlight;
  viewer: RefObject<DogfightViewer | undefined>;
  roster: boolean;
}) {
  return <>
    <Labels flight={flight} viewer={viewer} />
    {roster && <Roster flight={flight} />}
  </>;
}

/** After a loss: where the next jet starts, and when. */
export function Respawning({ base, reason }: { base: string; reason?: string }) {
  const [left, setLeft] = useState(RESPAWN_MS);
  useEffect(() => {
    const started = performance.now();
    const timer = setInterval(() => setLeft(Math.max(0, RESPAWN_MS - (performance.now() - started))), 200);
    return () => clearInterval(timer);
  }, []);
  const name = base === CARRIER_ID ? CARRIER_NAME : baseById(base).name;
  return <div className="shared-respawn" role="status">
    {reason && <strong>{reason}</strong>}
    <span>Back at {name} in {Math.max(1, Math.ceil(left / 1000))} s</span>
  </div>;
}
