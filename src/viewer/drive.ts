import * as T from "three";
import { vehicleCentre, vehicleOrientation, VEHICLE_KINDS, type GroundVehicle, type VehicleKind } from "../sim/ground-vehicle";
import { carModel, serviceModel } from "./ambient";

const TINT: Record<VehicleKind, number> = { car: 0x2f5d8a, van: 0xffffff, truck: 0xffffff, fuel: 0xffffff, tug: 0xffffff };

function model(kind: VehicleKind) {
  return kind === "fuel" || kind === "tug" ? serviceModel(kind) : carModel(kind);
}

/** The vehicle the pilot drives, drawn with the same models as the traffic. */
export class DrivenVehicle extends T.Group {
  private readonly meshes = new Map<VehicleKind, T.Mesh>();

  constructor() {
    super();
    for (const kind of VEHICLE_KINDS) {
      const mesh = new T.Mesh(model(kind), new T.MeshStandardMaterial({ vertexColors: true, roughness: .7, color: TINT[kind] }));
      mesh.visible = false;
      this.meshes.set(kind, mesh);
      this.add(mesh);
    }
  }

  update(vehicle: GroundVehicle | undefined, hidden = false) {
    for (const [kind, mesh] of this.meshes) mesh.visible = !hidden && kind === vehicle?.kind;
    if (!vehicle) return;
    const centre = vehicleCentre(vehicle);
    this.position.set(centre.x, centre.y, centre.z);
    vehicleOrientation(vehicle, this.quaternion);
  }
}
