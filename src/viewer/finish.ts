import * as THREE from "three";
import { KIND } from "./wgsl/index";

const kindOf = (name: string) => {
  if (/^canopy/i.test(name) && !/seal/i.test(name)) return KIND.glass;
  if (/airframe paint/i.test(name)) return KIND.paint;
  if (/recess|interior|burnished|ceramic/i.test(name)) return KIND.liner;
  if (/titanium|steel|nozzle|^exhaust/i.test(name)) return KIND.metal;
  return 0;
};

/** Chooses the jet shading in `wgsl/jets.ts` from the material's name. */
export function finishAircraft(material: THREE.MeshStandardMaterial) {
  const kind = kindOf(material.name);
  if (kind === KIND.glass) {
    material.depthWrite = true;
    material.side = THREE.FrontSide;
  }
  if (kind) material.userData["rho"] = { kind };
}

/** Each damaged section reads its own scar site, kept up to date from `site`. */
export function finishDamage(source: THREE.Material, copy: THREE.Material, site: THREE.Vector4) {
  const kind = kindOf(source.name);
  if (kind !== KIND.paint) return;
  const values = new Float32Array(4);
  copy.userData["rho"] = {
    kind,
    b: 1,
    get values() {
      values.set([site.x, site.y, site.z, site.w]);
      return values;
    },
  };
}
