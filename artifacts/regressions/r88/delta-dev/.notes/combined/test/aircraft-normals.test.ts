import { expect, it } from "vitest";
import { Mesh, Vector3 } from "three";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { aircraftModel } from "./aircraftModel";

it.each(AIRFRAME_IDS)("%s keeps every shading normal on the visible side of its triangle", async id => {
  // A unit-length check alone misses smoothing across the leading edge and
  // underside of a thin wing. Check every corner after glTF quantisation.
  const model = await aircraftModel(id);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const face = new Vector3(), n = new Vector3();
  let count = 0, worst = 1, invalid = "";
  model.traverse(child => {
    if (!(child instanceof Mesh)) return;
    const geometry = child.geometry;
    const points = geometry.getAttribute("position");
    const normals = geometry.getAttribute("normal");
    const index = geometry.getIndex();
    const vertex = (i: number) => index ? index.getX(i) : i;
    const end = index ? index.count : points.count;
    for (let i=0; i<end; i+=3) {
      a.fromBufferAttribute(points,vertex(i));
      b.fromBufferAttribute(points,vertex(i+1));
      c.fromBufferAttribute(points,vertex(i+2));
      face.crossVectors(b.sub(a), c.sub(a)).normalize();
      for (let j=i; j<i+3; j++) {
        const dot = face.dot(n.fromBufferAttribute(normals,vertex(j)));
        if (!Number.isFinite(dot)) throw new Error(`Invalid normal on ${child.name} at ${j}`);
        if (dot < worst) {
          worst = dot;
          invalid = `${child.name}, triangle ${i/3}, corner ${j-i}`;
        }
      }
      count++;
    }
  });
  expect(count).toBeGreaterThan(0);
  // Within 60 degrees of the face with allowance for 16-bit normal packing.
  expect(worst,invalid).toBeGreaterThanOrEqual(.5 - 1e-4);
});
