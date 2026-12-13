import { useEffect, useRef, type RefObject } from "react";
import { Vector3 } from "three";
import { clamp } from "../../math";
import { destination, steeringBase, steeringToCarrier, type Sortie } from "../../sim/sortie";
import type { AircraftState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import { markTransform, missionCue, navigating, visibleMark } from "../cueLayout";
import { applyHudStyle } from "../hudStyles";
import { navCaption, runwayCueOpacity } from "../flightInstruments";

export function GroundCue({sortie, jet, viewer}: {
  sortie: Sortie;
  jet: AircraftState;
  viewer: RefObject<DogfightViewer | undefined>;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const mark = useRef<SVGGElement>(null);
  const caption = useRef<SVGTextElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const pointerLabel = useRef<SVGTextElement>(null);

  useEffect(() => {
    const layer = svg.current!;
    const scratch = new Vector3();
    const badge = mark.current!;
    const label = caption.current!;
    const arrow = pointer.current!;
    const guide = pointerLabel.current!;
    applyHudStyle(layer, jet.airframe);
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const scene = viewer.current;
      const width = layer.clientWidth, height = layer.clientHeight;
      const active = !!scene && navigating(sortie) && width > 0 && height > 0;
      layer.style.visibility = active ? "visible" : "hidden";
      if (!active) return;
      const base = steeringBase(sortie, jet.position);
      const target = destination(sortie, jet.position);
      const opacity = base ? runwayCueOpacity(jet, base) :
        steeringToCarrier(sortie) ? clamp((jet.position.distanceTo(target)-380)/570,0,1) : 1;
      layer.style.opacity = String(opacity);
      if (opacity === 0) return;
      const projected = scene.project(scratch.set(target.x, target.y + (sortie.freeFlight && !sortie.scenario ? 0 : 4), target.z));
      const centre = visibleMark(projected, width, height, 24);
      layer.dataset.symbol = missionCue(sortie);
      badge.style.display = centre ? "" : "none";
      arrow.style.display = centre ? "none" : "";
      guide.style.display = centre ? "none" : "";
      if (!centre) {
        const sign = projected.behind ? -1 : 1;
        const angle = Math.atan2((projected.y - .5) * height * sign, (projected.x - .5) * width * sign);
        if (!Number.isFinite(angle)) { arrow.style.display = guide.style.display = "none"; return; }
        const radius = Math.min(width, height) * .25;
        const anchor = {x:width/2 + Math.cos(angle)*radius, y:height/2 + Math.sin(angle)*radius};
        arrow.setAttribute("transform", markTransform(anchor) + " rotate(" + angle * 180 / Math.PI + ")");
        guide.setAttribute("transform", markTransform({
          x: Math.max(65, Math.min(width-65, anchor.x)), y: anchor.y + (anchor.y > height/2 ? -20 : 25),
        }));
        const text = navCaption(sortie, jet);
        if (guide.textContent !== text) guide.textContent = text;
        return;
      }
      badge.setAttribute("transform", markTransform(centre));
      // Leave the caption on the same side during small centreline corrections.
      const nearRightEdge = centre.x > width - 150;
      label.setAttribute("text-anchor", nearRightEdge ? "end" : "start");
      label.setAttribute("x", nearRightEdge ? "-23" : "23");
      const text = navCaption(sortie, jet);
      if (label.textContent !== text) label.textContent = text;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [viewer, jet, sortie]);

  return <svg className="tactical ground-cues" ref={svg} style={{visibility:"hidden"}} aria-hidden>
    <g ref={pointer} className="bandit-arrow"><path /></g>
    <text ref={pointerLabel} textAnchor="middle" />
    <g ref={mark}>
      <path className="nav-cue" d="M0 -10L10 0 0 10 -10 0Z" />
      <path className="runway-cue" d="M-6 -13H6V13H-6ZM0 -10V-6M0 -2V2M0 6V10" />
      <text ref={caption} y="4" />
    </g>
  </svg>;
}
