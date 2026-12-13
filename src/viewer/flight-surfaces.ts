import { Matrix4, Mesh, Object3D, Vector3 } from "three";
import type { Airframe } from "../sim/airframes";
import type { FlcsState } from "../sim/flcs";
import type { Section } from "../sim/structure";
import { FULCRUM_LEF } from "../sim/fulcrum";
import { clamp, lerp, radians } from "../math";

export type SurfacePosition = Pick<FlcsState, "pitch" | "roll" | "yaw" | "flapFraction" | "leadingEdgeRad" | "aileronDroopRad" | "canardBrake">;
const neutral: SurfacePosition = { pitch: 0, roll: 0, yaw: 0 };

export interface Hinge {
  section: Section;
  axis: Vector3;
  angle: (controls: SurfacePosition) => number;
}

// The mesh origin is the hinge. Blender's L/R labels refer to model X,
// which reverses on the Hornet. Work in aircraft coordinates for the mix.
export function hingeFor(node: Object3D, frame: Airframe): Hinge | undefined {
  // Viewed from behind, a positive pedal moves the trailing edge
  // to the pilot's right. Each fin has its own outward cant and sweep.
  if ((node.name === "Rudder_L" || node.name === "Rudder_R") && node.userData.hingeAxis) {
    return {
      section: "fin",
      axis: new Vector3().fromArray(node.userData.hingeAxis).normalize(),
      angle: controls => controls.yaw * frame.surfaces.rudderMaxRad,
    };
  }
  const { elevatorMaxRad, elevatorDownRad = elevatorMaxRad, aileronMaxRad } = frame.surfaces;
  const pitchAngle = (pitch: number, differential = 0) =>
    clamp(pitch * elevatorMaxRad + differential, -elevatorDownRad, elevatorMaxRad);
  if (node.name === "Canard_L" || node.name === "Canard_R") {
    // The foreplanes pivot forward of the CG. A nose-up input
    // raises their leading edges, opposite to the tailplanes below.
    const brake = frame.aero.canardBrake?.angleRad ?? 0;
    return {
      section: "nose", axis: new Vector3(1, 0, 0),
      angle: controls => lerp(-pitchAngle(controls.pitch), brake, controls.canardBrake ?? 0),
    };
  }
  const facing = frame.modelYawDeg === 180 ? -1 : 1;
  const left = facing * node.position.x > 0;
  const side = left ? -1 : 1;
  const panel = /^(Elevon|Aileron|Flaperon|Flap|LeadingEdge|LeadingEdgeRoot)_[LR]$/.exec(node.name)?.[1];
  if (panel && node.userData.hingeAxis) {
    // Positive angles raise the trailing edge. The flap actuator is a
    // measured fraction of full travel, including any pressure relief.
    const travel = frame.aero.highLift?.travelRad ?? 0;
    return {
      section: panel === "LeadingEdgeRoot" ? "body" : left ? "left" : "right",
      axis: new Vector3().fromArray(node.userData.hingeAxis).normalize(),
      angle: controls => {
        const fraction = controls.flapFraction ?? 0;
        const flap = travel * fraction;
        const roll = side * controls.roll;
        if (panel === "Flap") return -flap;
        if (panel === "LeadingEdge" || panel === "LeadingEdgeRoot") return controls.leadingEdgeRad ?? 0;
        if (panel === "Elevon") return pitchAngle(controls.pitch, roll * aileronMaxRad);
        if (panel === "Flaperon") {
          if (frame.id === "su27s") {
            // At 18° down, the Flanker has 27° up and 16° down remaining.
            return roll * lerp(aileronMaxRad, radians(roll > 0 ? 27 : 16), fraction) - flap;
          }
          // The Viper's shared trailing edge stops at 23° up, 20° down.
          return clamp(roll * aileronMaxRad - flap, -travel, radians(23));
        }
        if (frame.id === "fa18c") {
          // Old replays have only the inboard angle. In AUTO the two
          // actuators are independent, so a moving flap need not imply droop.
          const droop = controls.aileronDroopRad ?? flap - .2 * Math.max(0,flap-radians(30));
          return Math.max(-radians(42), roll * aileronMaxRad - droop);
        }
        return roll * aileronMaxRad;
      },
    };
  }
  if (node.name !== "Stabilator_L" && node.name !== "Stabilator_R") return;
  // Estimate half the aileron travel when no differential limit is published.
  const roll = side * (frame.surfaces.differentialTailRad ?? .5 * aileronMaxRad);
  // GAF T.O. 1F-MIG29-1, p. 1-61: no differential taileron with the LEF out.
  // https://www.airwar.ru/other/manuals/%5Baviation%5D%20-%20%5Bmanuals%5D%20-%20MiG-29%20Flight%20Manual.pdf#page=84
  const lift = frame.aero.highLift;
  const fulcrum = !!lift && !lift.schedule && lift.leadingEdge === "fulcrum";
  return {
    section: "aft", axis: new Vector3(facing, 0, 0),
    angle: controls => pitchAngle(controls.pitch, controls.roll * roll
      * (fulcrum ? 1 - clamp((controls.leadingEdgeRad ?? 0) / FULCRUM_LEF.downRad,0,1) : 1)),
  };
}

export type SurfacePose = (controls?: SurfacePosition) => void;
export function mountFlightSurfaces(aircraft: Object3D, frame: Airframe): SurfacePose | undefined {
  const panels: SurfacePose[] = [];
  aircraft.traverse(node => {
    const hinge = hingeFor(node, frame);
    if (!hinge) return;
    panels.push((controls = neutral) => {
      node.quaternion.setFromAxisAngle(hinge.axis, hinge.angle(controls));
    });
  });
  if (panels.length) return controls => {
    for (const update of panels) update(controls);
  };
}

/** The damage mesh is already in section space. Move it about the same
 * pivot as the intact jet, even when the preparation spanned many frames. */
export function bindSectionPanel(mesh: Mesh, hinge: Hinge, rest: Matrix4, centre: Vector3): SurfacePose {
  const pivot = new Vector3().setFromMatrixPosition(rest).sub(centre);
  const axis = hinge.axis.clone().transformDirection(rest);
  mesh.matrixAutoUpdate = false;
  return (controls = neutral) => {
    mesh.quaternion.setFromAxisAngle(axis, hinge.angle(controls));
    mesh.position.copy(pivot).applyQuaternion(mesh.quaternion).negate().add(pivot);
    mesh.updateMatrix();
  };
}
