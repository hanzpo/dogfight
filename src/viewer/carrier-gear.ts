import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AirframeId } from "../sim/airframes";
import { HOOK } from "../sim/carrier-layout";
import { DARK, EDGE, PAINT, STEEL, painted, pin, plate } from "./hornet-gear";

export type CarrierGearPose = (hookAngleRad: number, aftLost?: boolean) => void;

const finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .32 });

// The Hornet GLB faces -Z. Its stowed hook is baked into six material
// primitives. The last ring of the fixed shroud is at model z = 5.93.
// Between it and the shoe the shaft clears the belly by a narrow gap.
function splitHook(source: T.BufferGeometry, material: string) {
  const pos = source.getAttribute("position");
  const index = source.getIndex();
  if (!index) return;
  const onArm = (i: number) => {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    return Math.abs(x) < .10 && y < -.065 &&
      (z > 7.685 || (z > 6.31 && y < -.223) || Math.abs(z - 5.93) < .005);
  };
  const body: number[] = [], arm: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    (onArm(a) && onArm(b) && onArm(c) ? arm : body).push(a,b,c);
  }
  if (!arm.length) return;
  // Borrow all original buffers. Only the index list differs from the template.
  const fixed = new T.BufferGeometry().setIndex(body);
  for (const [name, attr] of Object.entries(source.attributes)) fixed.setAttribute(name, attr);
  const moving = new T.BufferGeometry().setIndex(arm)
    .setAttribute("position", pos).setAttribute("normal", source.getAttribute("normal"));
  const colour = /oxidised/i.test(material) ? 0x866446 : /ceramic/i.test(material) ? 0x171a1b :
    /titanium/i.test(material) ? 0x706b63 : /burnished/i.test(material) ? STEEL : PAINT;
  return { fixed, moving: painted(moving, colour) };
}

function rig(skin: T.Object3D) {
  const body = new Map<T.BufferGeometry, T.BufferGeometry>();
  const arm: T.BufferGeometry[] = [];
  for (const part of skin.children) {
    if (!(part instanceof T.Mesh)) continue;
    const split = splitHook(part.geometry, part.material.name);
    if (!split) continue;
    body.set(part.geometry, split.fixed);
    arm.push(split.moving);
  }
  if (!arm.length) return;
  // Register the original pivot ring and lowest point of the shoe to the
  // simulation's contact segment. Keep the cross section at original scale.
  const hook = mergeGeometries(arm)
    .rotateY(Math.PI).translate(0,.386,5.93)
    .rotateX(-Math.atan2(.110, 2.064))
    .scale(1,1,HOOK.length / Math.hypot(.110,2.064));
  // The GLB stores packed normals. The new hinge uses floats.
  const packed = hook.getAttribute("normal");
  const normals = new T.Float32BufferAttribute(new Float32Array(packed.count * 3), 3);
  for (let i = 0; i < packed.count; i++) normals.setXYZ(i, packed.getX(i), packed.getY(i), packed.getZ(i));
  hook.setAttribute("normal", normals);
  // The two open decagonal rims of the cut are enclosed by the pivot
  // drum and fixed shroud respectively, including at full deflection.
  const tail = mergeGeometries([hook, pin(STEEL,0,0,.056,.125)]);
  const mount = mergeGeometries([
    plate(PAINT,0,.126, [[.218,.058],[.213,.172],[-.123,.24],[-.099,.107],[.055,.055]]),
    ...[-.076,.076].map(x => plate(STEEL,x,.021, [
      [.166,.096],[.112,.018],[.046,-.04],[-.016,-.06],[-.054,-.032],[-.056,.066],[.014,.136],
    ])),
    pin(DARK,0,0,.039,.19), pin(EDGE,0,0,.025,.196,6),
  ]);

  return { body, tail, mount };
}

const rigs = new WeakMap<T.BufferGeometry, ReturnType<typeof rig>>();

export function mountCarrierGear(aircraft: T.Object3D, id: AirframeId): CarrierGearPose | undefined {
  if (id !== "fa18c") return;
  const skin = aircraft.getObjectByName("Airframe_Static");
  const key = skin?.children[0];
  if (!skin || !(key instanceof T.Mesh)) return;
  const parts = rigs.get(key.geometry) ?? rig(skin);
  if (!parts) return;
  rigs.set(key.geometry, parts);
  for (const node of skin.children) {
    if (node instanceof T.Mesh) node.geometry = parts.body.get(node.geometry) ?? node.geometry;
  }

  const hinge = new T.Mesh(parts.mount, finish);
  hinge.name = "HookMount";
  hinge.position.set(0, HOOK.y, HOOK.z);
  const hook = new T.Mesh(parts.tail, finish);
  hook.name = "Tailhook";
  hook.rotation.x = -HOOK.up;
  hinge.add(hook);

  // Leave the moving assembly outside the skin baked for fracture.
  aircraft.add(hinge);
  return (angle, aftLost) => {
    hinge.visible = !aftLost;
    hook.rotation.x = -angle;
  };
}
