import { Matrix4, Mesh, Object3D, Vector3 } from "three";
import type { Airframe } from "../sim/airframes";
import type { FlcsState } from "../sim/flcs";
import type { Section } from "../sim/structure";
import { clamp } from "../math";

export type SurfacePosition = Pick<FlcsState, "pitch" | "roll" | "yaw">;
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
      section: "aft", axis: new Vector3().fromArray(node.userData.hingeAxis).normalize(),
      angle: controls => controls.yaw * frame.surfaces.rudderMaxRad,
    };
  }
  const { elevatorMaxRad, elevatorDownRad = elevatorMaxRad, aileronMaxRad } = frame.surfaces;
  const pitchAngle = (pitch: number, differential = 0) =>
    clamp(pitch * elevatorMaxRad + differential, -elevatorDownRad, elevatorMaxRad);
  if (node.name === "Canard_L" || node.name === "Canard_R") {
    // Both Gripen foreplanes pivot forward of the CG. A nose-up input
    // raises their leading edges, opposite to the tailplanes below.
    return {
      section: "nose", axis: new Vector3(1, 0, 0),
      angle: controls => -pitchAngle(controls.pitch),
    };
  }
  const elevon = node.name === "Elevon_L" || node.name === "Elevon_R";
  const aileron = (node.name === "Aileron_L" || node.name === "Aileron_R") && !!node.userData.hingeAxis;
  if (!elevon && !aileron && node.name !== "Stabilator_L" && node.name !== "Stabilator_R") return;
  const facing = frame.modelYawDeg === 180 ? -1 : 1;
  const left = facing * node.position.x > 0;
  const side = left ? -1 : 1;
  if (aileron || elevon) {
    // A single angled hinge drives one aileron or both Mirage
    // panels on this wing. Their axes are authored in the model.
    const roll = side * aileronMaxRad;
    return {
      section: left ? "left" : "right",
      axis: new Vector3().fromArray(node.userData.hingeAxis).normalize(),
      angle: elevon
        ? controls => pitchAngle(controls.pitch, controls.roll * roll)
        : controls => controls.roll * roll,
    };
  }
  // The Tiger's two tail halves move together. Differential tail
  // motion on the other airframes is a visual estimate.
  const roll = frame.id === "f5e" ? 0 : side * .5 * aileronMaxRad;
  return {
    section: "aft", axis: new Vector3(facing, 0, 0),
    angle: controls => pitchAngle(controls.pitch, controls.roll * roll),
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
