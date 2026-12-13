import { guidanceOf, selectedMissile } from "../../sim/missile";
import { BORESIGHT_RAD } from "../../sim/weapons/radar";
import { hudView, leadLayout, visibleMark } from "../cueLayout";
import { airAction, primaryBandit, selectedWeapon } from "../flightCues";
import type { PilotInput } from "../input/pilot-input";
import { applyHudStyle } from "../hudStyles";
import { useEffect, useRef, type RefObject } from "react";
import { airframe, missileSpec } from "../../sim/airframes";
import { bodyAxes } from "../../sim/flight-model";
import { bulletImpactPoint, hitThresholdM, solveGunsight, wouldConnect } from "../../sim/gunsight";
import { missileLaunchZone } from "../../sim/rwr";
import type { MatchState } from "../../sim/types";
import type { DogfightViewer } from "../../viewer";
import { radians } from "../../math";
import { clamp } from "../../math";

export function TacticalOverlay({
  pilot,
  stateRef,
  viewerRef,
  followId,
}: {
  pilot?: PilotInput;
  stateRef: RefObject<MatchState | undefined>;
  viewerRef: RefObject<DogfightViewer | undefined>;
  followId: string;
}) {
  const root = useRef<SVGSVGElement>(null);
  const lead = useRef<SVGGElement>(null);
  const leadRing = useRef<SVGGElement>(null);
  const leadLine = useRef<SVGPathElement>(null);
  const reticle = useRef<SVGGElement>(null);
  const reticleRing = useRef<SVGCircleElement>(null);
  const targetBox = useRef<SVGGElement>(null);
  const boxRect = useRef<SVGRectElement>(null);
  const rangeLabel = useRef<SVGTextElement>(null);
  const arrow = useRef<SVGGElement>(null);
  const triggerLabel = useRef<SVGTextElement>(null);
  const shootCue = useRef<SVGGElement>(null);
  const seekerCircle = useRef<SVGCircleElement>(null);
  const lockDiamond = useRef<SVGGElement>(null);
  const lockLabel = useRef<SVGTextElement>(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const state = stateRef.current;
      const viewer = viewerRef.current;
      const svg = root.current;
      if (!state || !viewer || !svg) return;

      const own = state.aircraft.find((aircraft) => aircraft.id === followId);
      const width = svg.clientWidth;
      const height = svg.clientHeight;
      if (!own || !width || !height) return;
      const bandit = primaryBandit(state, own);

      const hide = (element: SVGElement | null) => element?.setAttribute("visibility", "hidden");
      const show = (element: SVGElement | null) => element?.setAttribute("visibility", "visible");

      if (!own.alive || !bandit) {
        for (const element of [
          lead.current,
          reticle.current,
          targetBox.current,
          arrow.current,
          shootCue.current,
          seekerCircle.current,
          lockDiamond.current,
        ]) {
          hide(element);
        }
        return;
      }

      const range = own.position.distanceTo(bandit.position);
      const jet = airframe(own.airframe);
      applyHudStyle(svg, jet.id);
      const gun = jet.gun;
      const solution = solveGunsight({
        position: own.position,
        velocity: own.velocity,
        orientation: own.orientation,
        targetPosition: bandit.position,
        targetVelocity: bandit.velocity,
        targetAcceleration: bandit.acceleration,
        gun,
      });

      const sight = hudView(viewer.viewMode);
      const weapon = selectedWeapon(state, own, pilot);
      const blank = own.damage.hudFailedAt !== undefined;
      const gunActive = weapon === "gun" && !blank;
      const target = viewer.project(bandit.position);
      const screenTarget = visibleMark(target, width, height, 2);
      const onScreen = !!screenTarget;
      const canHit = sight && gunActive && wouldConnect(solution, gun) && own.ammo > 0;
      const half = clamp(Math.atan2(16, Math.max(range, 1)) / radians(viewer.camera.fov) * height, 11, 220);
      // Render the game's existing sight solution in the same projection as
      // the aircraft. Nothing in the HUD writes back to the simulation.
      const assisted = pilot?.settings.showLead !== false && gunActive && own.ammo > 0 &&
        solution.inLethalRange && sight;
      const mark = assisted && screenTarget
        ? visibleMark(viewer.project(own.position.clone().addScaledVector(solution.direction, range)), width, height, 17)
        : undefined;
      const cue = mark && screenTarget ? leadLayout(screenTarget, mark, half) : undefined;
      if (cue) {
        show(lead.current);
        leadRing.current?.setAttribute("transform", cue.centre);
        leadLine.current?.setAttribute("d", cue.path);
      } else hide(lead.current);

      // In the assisted display the movable lead symbol carries the offset.
      // Keep the stick reference steady so it isn't counted a second time.
      const point = mark ? own.position.clone().addScaledVector(bodyAxes(own.orientation).nose, range)
        : bulletImpactPoint(own.position, own.velocity, own.orientation, range, gun);
      const aim = viewer.project(point);
      const aimX = aim.x * width;
      const aimY = aim.y * height;
      if (!sight || !visibleMark(aim, width, height, 0) || !gunActive || !own.ammo) {
        hide(reticle.current);
      } else {
        show(reticle.current);
        reticle.current?.setAttribute("transform", 'translate(' + aimX.toFixed(1) + ' ' + aimY.toFixed(1) + ')');
        const spreadRadians = Math.atan2(hitThresholdM(range, gun), Math.max(range, 1));
        const fieldOfView = radians(viewer.camera.fov);
        const radius = clamp((spreadRadians / fieldOfView) * height, 6, 140);
        reticleRing.current?.setAttribute("r", radius.toFixed(1));
      }

      /**
       * The missile's seeker: a circle the size of its acquisition cone,
       * slaved to the nose, until it has tone -- then a diamond on whatever it
       * is tracking, which need not be where the nose is pointing.
       */
      const drawSeeker = () => {
        const seeker = own.seeker;
        if (!sight || blank || weapon === "ground" || weapon === "safe" || own.stores.missiles <= 0 || seeker.tone === "off" || canHit ||
            (gunActive && seeker.tone !== "lock")) {
          hide(seekerCircle.current);
          hide(lockDiamond.current);
          return;
        }
        if (seeker.tone === "lock") {
          hide(seekerCircle.current);
          const locked = target;
          if (!onScreen || cue) {
            hide(lockDiamond.current);
            return;
          }
          show(lockDiamond.current);
          lockDiamond.current?.setAttribute(
            "transform",
            `translate(${(locked.x * width).toFixed(1)} ${(locked.y * height).toFixed(1)})`,
          );
          const zone = missileLaunchZone(own, bandit);
          const inRange = range >= zone.minM && range <= zone.maxM;
          if (lockLabel.current) {
            const ready = inRange && own.stores.launchCooldownS <= 0;
            const key = airAction(pilot, gunActive);
            const label = own.stores.launchCooldownS > 0 ? "WAIT" :
              ready ? (key ? key + "  MSL" : "MSL") : range > zone.maxM ? "LONG" : "CLOSE";
            if (lockLabel.current.textContent !== label) lockLabel.current.textContent = label;
            lockLabel.current.setAttribute("class", ready ? "lock-label in-range" : "lock-label");
            lockLabel.current.setAttribute("y", locked.y * height < 42 ? "36" : "-22");
          }
          return;
        }
        hide(lockDiamond.current);
        const axes = bodyAxes(own.orientation);
        const ahead = own.position.clone().addScaledVector(axes.nose, 1_000);
        const centre = viewer.project(ahead);
        const kind = selectedMissile(own);
        const cone = guidanceOf(kind) === "ir" ? missileSpec(kind).acquisitionConeRad : BORESIGHT_RAD;
        const edge = viewer.project(ahead.clone().addScaledVector(axes.up, Math.tan(cone) * 1_000));
        if (centre.behind || edge.behind) {
          hide(seekerCircle.current);
          return;
        }
        show(seekerCircle.current);
        const radius = Math.hypot((edge.x - centre.x) * width, (edge.y - centre.y) * height);
        seekerCircle.current?.setAttribute("cx", (centre.x * width).toFixed(1));
        seekerCircle.current?.setAttribute("cy", (centre.y * height).toFixed(1));
        seekerCircle.current?.setAttribute("r", clamp(radius, 8, 400).toFixed(1));
        seekerCircle.current?.setAttribute("class", `seeker-circle ${seeker.tone}`);
      };

      const targetX = target.x * width;
      const targetY = target.y * height;

      if (onScreen) {
        show(targetBox.current);
        hide(arrow.current);
        boxRect.current?.setAttribute("x", (-half).toFixed(1));
        boxRect.current?.setAttribute("y", (-half).toFixed(1));
        boxRect.current?.setAttribute("width", (half * 2).toFixed(1));
        boxRect.current?.setAttribute("height", (half * 2).toFixed(1));
        targetBox.current?.setAttribute("transform", `translate(${targetX.toFixed(1)} ${targetY.toFixed(1)})`);
        const left = targetX + half + 84 > width || (!!cue?.labelLeft && targetX > half + 84);
        rangeLabel.current?.setAttribute("text-anchor", left ? "end" : "start");
        rangeLabel.current?.setAttribute("x", ((left ? -1 : 1) * (half + 6)).toFixed(1));
        rangeLabel.current?.setAttribute("y", (half + 4).toFixed(1));
        if (rangeLabel.current) {
          rangeLabel.current.textContent =
            range >= 1_000 ? `${(range / 1_000).toFixed(1)} KM` : `${Math.round(range)} M`;
        }

      } else {
        hide(targetBox.current);
        show(arrow.current);
        const dx = (target.x - 0.5) * (target.behind ? -1 : 1);
        const dy = (target.y - 0.5) * (target.behind ? -1 : 1);
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        const radius = Math.min(width, height) * 0.36;
        const cx = width / 2 + Math.cos(radians(angle)) * radius;
        const cy = height / 2 + Math.sin(radians(angle)) * radius;
        arrow.current?.setAttribute("transform", `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${angle.toFixed(1)})`);
      }

      drawSeeker();

      if (canHit && onScreen && !aim.behind) {
        if (triggerLabel.current) {
          const label = airAction(pilot, false) || "GUN";
          if (triggerLabel.current.textContent !== label) triggerLabel.current.textContent = label;
        }
        show(shootCue.current);
        const onScreenAim =
          !aim.behind && aimX > 30 && aimX < width - 30 && aimY > 70 && aimY < height - 130;
        const cueX = onScreenAim ? aimX : width / 2;
        const cueY = onScreenAim ? aimY - 46 : height * 0.74;
        shootCue.current?.setAttribute("transform", `translate(${cueX.toFixed(1)} ${cueY.toFixed(1)})`);
        reticleRing.current?.setAttribute("stroke-width", "2");
      } else {
        hide(shootCue.current);
        reticleRing.current?.removeAttribute("stroke-width");
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [stateRef, viewerRef, followId, pilot]);

  return (
    <svg ref={root} className="tactical" aria-hidden>
      <g ref={lead} className="lead-guide" visibility="hidden">
        <path ref={leadLine} strokeDasharray="3 4" />
        <g ref={leadRing}>
          <circle className="lead-ring" pathLength="100" r="8" />
          <path d="M-13 0H-7M7 0H13M0 -13V-8" />
          <circle r="1.5" className="lead-dot" />
        </g>
      </g>
      <g ref={reticle} className="reticle" visibility="hidden">
        <circle className="reticle-ring" pathLength="100" ref={reticleRing} r="26" />
        <circle className="pip" r="1.6" />
      </g>

      <g ref={targetBox} className="target-box" visibility="hidden">
        <rect pathLength="100" ref={boxRect} x="-18" y="-18" width="36" height="36" />
        <text ref={rangeLabel} y="33">
          0 M
        </text>
      </g>

      <g ref={arrow} className="bandit-arrow" visibility="hidden">
        <path />
      </g>

      <circle ref={seekerCircle} className="seeker-circle" r="40" visibility="hidden" />

      <g ref={lockDiamond} className="lock-diamond" visibility="hidden">
        <path />
        <text ref={lockLabel} className="lock-label" y="-20" textAnchor="middle">
          LOCK
        </text>
      </g>

      <g ref={shootCue} className="shoot-cue" visibility="hidden">
        <path className="cue-frame" />
        <text ref={triggerLabel} textAnchor="middle">GUN</text>
      </g>
    </svg>
  );
}
