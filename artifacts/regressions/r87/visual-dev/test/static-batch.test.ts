import { describe, expect, it } from "vitest";
import { Group, Matrix3, Mesh, Vector3, type Material, type Object3D } from "three";
import { aim9Materials, createAim9 } from "../src/viewer/aim9";
import { batchRigid } from "../src/viewer/static-batch";

function corners(model: Object3D) {
  const batches = new Map<Material, Float64Array[]>();
  model.updateWorldMatrix(true, true);
  const p = new Vector3(), n = new Vector3();
  const normal = new Matrix3();
  model.traverseVisible(part => {
    if (!(part instanceof Mesh)) return;
    const attributes = part.geometry.attributes;
    const index = part.geometry.index;
    const count = index?.count ?? attributes.position.count;
    normal.getNormalMatrix(part.matrixWorld);
    const corners = new Float64Array(count * 8);
    for (let i = 0; i < count; i++) {
      const k = index?.getX(i) ?? i;
      p.fromBufferAttribute(attributes.position, k).applyMatrix4(part.matrixWorld);
      n.fromBufferAttribute(attributes.normal, k).applyNormalMatrix(normal);
      corners.set([p.x, p.y, p.z, n.x, n.y, n.z, attributes.uv.getX(k), attributes.uv.getY(k)], i * 8);
    }
    const pieces = batches.get(part.material) ?? [];
    pieces.push(corners);
    batches.set(part.material, pieces);
  });
  return batches;
}

describe("rigid detail batches", () => {
  it("retains every oriented corner, UV and finish in a single mesh per material", () => {
    const source = createAim9(aim9Materials());
    const parent = new Group();
    parent.position.set(15, 2, 1);
    source.rotation.set(.1, .4, .12);
    source.position.set(1, -2, .5);
    parent.add(source);
    const before = corners(source);
    const packed = batchRigid(source);
    parent.add(packed);
    const after = corners(packed);
    expect(packed.children).toHaveLength(before.size);
    expect(after.size).toBe(before.size);
    expect(packed.children.length).toBeLessThan(source.children.length / 2);
    for (const [material, all] of before) {
      const batch = after.get(material)!;
      expect(batch).toHaveLength(1);
      const joined = batch[0]!;
      let maxDelta = 0;
      let k = 0;
      for (const piece of all) {
        for (const value of piece) maxDelta = Math.max(maxDelta, Math.abs(value - joined[k++]!));
      }
      expect(k).toBe(joined.length);
      expect(maxDelta).toBeLessThan(1e-6);
    }
  });
});
