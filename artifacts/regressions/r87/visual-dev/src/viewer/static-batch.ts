import { BufferGeometry, Group, Matrix4, Mesh, type Material } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Flatten a rigid template before it is cloned. Its parts all move together,
 * use opaque single materials and have the same vertex attributes. Preserve
 * separate finishes without rendering one draw per tiny detail.
 */
export function batchRigid(source: Group): Group {
  source.updateWorldMatrix(true, true);
  const toLocal = source.matrixWorld.clone().invert();
  const transform = new Matrix4();
  const batches = new Map<Material, BufferGeometry[]>();
  source.traverseVisible(part => {
    if (!(part instanceof Mesh)) return;
    const { material, geometry } = part;
    const pieces = batches.get(material) ?? [];
    if (!pieces.length) batches.set(material, pieces);
    const copy: BufferGeometry = geometry.clone();
    copy.applyMatrix4(transform.multiplyMatrices(toLocal, part.matrixWorld));
    // Mixed indexed and flat pieces need compatible buffers. Preserve the
    // original index sharing on curved surfaces.
    if (!copy.index) {
      copy.setIndex(Array.from({ length: copy.getAttribute("position").count }, (_, i) => i));
    }
    pieces.push(copy);
  });
  const group = source.clone(false);
  for (const [material, pieces] of batches) {
    const joined = pieces.length === 1 ? pieces[0]! : mergeGeometries(pieces);
    group.add(new Mesh(joined, material));
  }
  return group;
}
