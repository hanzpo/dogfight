import { strict as assert } from "node:assert";
import { Mesh, Raycaster, Triangle, Vector3 } from "three";
import { it, expect } from "vitest";
import { BASE, HANGAR, SERVICE_LANE, TOWER_PAD, paved } from "../src/sim/airfield";
import { apronGeometry } from "../src/viewer/apron";

it("batches the airport in a single indexed mesh with distinct faces and flat fold normals", () => {
  const g = apronGeometry();
  const p = g.getAttribute("position"), normals = g.getAttribute("normal"), uv = g.getAttribute("uv");
  const faces = new Set<string>(), normal = new Vector3(), tmp = new Vector3(), triangle = new Triangle();
  const indices = g.index!;
  expect(g.groups.length).toBe(0);
  expect(indices.count).toBeLessThan(7500 * 3);
  for (let i=0; i<indices.count; i+=3) {
    const verts = [0,1,2].map(j=>indices.getX(i+j));
    const points = verts.map(k=>new Vector3().fromBufferAttribute(p,k));
    triangle.set(points[0]!,points[1]!,points[2]!);
    assert(triangle.getArea() > .0001);
    triangle.getNormal(normal);
    for (const k of verts) {
      assert(normal.distanceTo(tmp.fromBufferAttribute(normals,k)) < .001);
      assert(uv.getX(k) > 0 && uv.getX(k) < 1 && uv.getY(k) > 0 && uv.getY(k) < 1);
    }
    const key = points.map(t=>t.toArray().join(",")).sort().join("/");
    assert(!faces.has(key), "repeated face at " + key);
    faces.add(key);
  }
});

it("covers each gable right up to the eaves with only the marked doors open", () => {
  const mesh = new Mesh(apronGeometry());
  const ray = new Raycaster();
  // Only count the first two metres inside the wall. A ray passing through
  // an opening and hitting the far wall should still count as a gap.
  for (const i of [-3,-2,-1,0,1,2,3]) {
    const centre = i*HANGAR.pitch;
    for (const s of [-1,1]) {
      ray.ray.direction.set(-s,0,0);
      ray.far = 6;
      for (const z of [-37.8,-34,-24,-12,-1,0,1,12,24,34,37.8]) {
        for (const y of [.15,6,10.35,11.98,11.996+.12*(38-Math.abs(z))]) {
          ray.ray.origin.set(HANGAR.x+30*s,y,centre+z);
          const opening = HANGAR.open.includes(i) && s === -1 && Math.abs(z)<14.8 && y<10.2;
          assert.equal(ray.intersectObject(mesh,false).length===0,opening,`bay ${i+4} at ${s},${y},${z}`);
        }
      }
    }
  }
});

it("keeps the tower forecourt and its access road connected to the apron", () => {
  const path = (x:number,z:number)=>paved(x+BASE.x,z+BASE.z);
  for (let z=TOWER_PAD.z; z<=-515; z++) {
    assert(path(SERVICE_LANE.x-3.99,z) && path(SERVICE_LANE.x+3.99,z));
    if (z>=-596 && z<=-521) assert(!path(SERVICE_LANE.x-4.01,z));
  }
  assert(!path(SERVICE_LANE.x,-TOWER_PAD.z));
});
