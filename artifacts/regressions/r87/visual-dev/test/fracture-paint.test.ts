import { describe, expect, it } from "vitest";
import { BoxGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { AirframeSections } from "../src/viewer/fracture";
import { aircraftModel } from "./aircraftModel";

describe("paint across the first damage event", () => {
  it("interpolates vertex colours across cuts and reapplies soot from the original colour", () => {
    // Any affine function should interpolate exactly on every new triangle.
    const box = new BoxGeometry(10, 2, 12);
    const position = box.getAttribute("position");
    const rgb = (p: Vector3) => [0.47 + p.x * .06, 0.34 + p.y * .12, 0.39 + p.z * .05];
    const colours = Array.from({length:position.count}, (_, i) => rgb(new Vector3().fromBufferAttribute(position,i)));
    box.setAttribute("color", new Float32BufferAttribute(colours.flat(), 3));
    const material = new MeshStandardMaterial({vertexColors:true});
    const parts = new AirframeSections(new Mesh(box,material),airframe("f16c"));
    let interpolated = 0;
    for (const [name,part] of parts.parts) {
      for (const child of part.children) {
        if (!(child instanceof Mesh) || child.userData["cut"]) continue;
        const points = child.geometry.getAttribute("skinPoint");
        const paint = child.geometry.getAttribute("color");
        const before = paint.array.slice();
        for (let i=0; i<points.count; i++) {
          const point = new Vector3().fromBufferAttribute(points,i);
          if (Math.abs(point.x)<4.99) interpolated++;
          const expected = rgb(point);
          expect(paint.getX(i)).toBeCloseTo(expected[0]!,6);
          expect(paint.getY(i)).toBeCloseTo(expected[1]!,6);
          expect(paint.getZ(i)).toBeCloseTo(expected[2]!,6);
        }
        parts.scorch(name,1);
        expect(paint.getX(0)).toBeLessThan(before[0]);
        parts.scorch(name,.5);
        const half = paint.array.slice();
        parts.scorch(name,.75);
        parts.scorch(name,.5);
        expect(paint.array).toEqual(half);
        parts.scorch(name,0);
        expect(paint.array).toEqual(before);
      }
    }
    expect(interpolated).toBeGreaterThan(0);
    expect(box.getAttribute("color").array).toEqual(Float32Array.from(colours.flat()));
    parts.dispose();
    box.dispose();
    material.dispose();
  });

  it.each(AIRFRAME_IDS)("%s has unit normals and neutral, opaque contact shading", async id => {
    const model = await aircraftModel(id);
    const normal = new Vector3();
    let worst = 0, occluded = 0, exposed = 0, glass = 0, invalid = 0;
    model.traverse(child => {
      if (!(child instanceof Mesh)) return;
      const normals = child.geometry.getAttribute("normal");
      for (let i=0; i<normals.count; i++) {
        worst = Math.max(worst, Math.abs(normal.fromBufferAttribute(normals,i).length()-1));
      }
      const canopy = /^Canopy/i.test(child.material.name);
      if (!canopy && !/^Airframe paint/i.test(child.material.name)) return;
      // The brake and its moving pins are separate unbaked meshes.
      if (model.getObjectByName("SpeedbrakeAssembly")?.getObjectById(child.id)) return;
      const tint = child.geometry.getAttribute("color");
      expect(child.material.vertexColors).toBe(true);
      expect(tint.count).toBe(normals.count);
      for (let i=0; i<tint.count; i++) {
        const light = tint.getX(i);
        if (!(light >= .22 && light <= 1) || light !== tint.getY(i) || light !== tint.getZ(i) ||
            tint.getW(i) !== 1) invalid++;
        if (canopy) {
          glass++;
          if (light !== 1) invalid++;
        } else if (light < .7) occluded++;
        else if (light === 1) exposed++;
      }
    });
    expect(invalid).toBe(0);
    expect(worst).toBeLessThan(.0001);
    expect(glass).toBeGreaterThan(0);
    expect(occluded).toBeGreaterThan(0);
    expect(exposed).toBeGreaterThan(0);
  });

  it.each(AIRFRAME_IDS)("%s keeps cockpit paint when a wing separates", async id => {
    const model = await aircraftModel(id);
    const cabin = new Set<string>();
    const original = new Map<string, Set<string>>();
    // Attribute lookup in the original vertex coordinates. Clipping creates
    // new vertices too, which the affine test covers independently.
    const key = (point: Vector3) => point.toArray().map(n => n.toFixed(5)).join(",");
    const site = new Vector3(), rgb = new Vector3();
    model.traverse(child => {
      if (!(child instanceof Mesh) || !child.geometry.hasAttribute("color")) return;
      if (!child.material.vertexColors || !/Cockpit/i.test(child.name)) return;
      cabin.add(child.material.name);
      const positions = child.geometry.getAttribute("position");
      const paint = child.geometry.getAttribute("color");
      for (let i=0; i<positions.count; i++) {
        const k = key(site.fromBufferAttribute(positions,i));
        let palette = original.get(k);
        if (!palette) original.set(k, palette = new Set());
        palette.add(key(rgb.fromBufferAttribute(paint,i)));
      }
    });
    expect(original.size).toBeGreaterThan(0);
    const fractured = new AirframeSections(model,airframe(id));
    fractured.expose("left");
    const found = new Set<string>();
    const changed = new Set<string>();
    fractured.root.traverse(child => {
      // The transparent canopy and cockpit lining share a rim.
      if (!(child instanceof Mesh) || !cabin.has(child.material.name) || child.userData["cut"]) return;
      const points = child.geometry.getAttribute("skinPoint");
      const paint = child.geometry.getAttribute("color");
      for (let i=0; i<points.count; i++) {
        const k = key(site.fromBufferAttribute(points,i));
        const palette = original.get(k);
        if (!palette) continue;
        found.add(k);
        if (!palette.has(key(rgb.fromBufferAttribute(paint,i)))) changed.add(k);
      }
    });
    expect(found.size).toBe(original.size);
    expect(changed.size).toBe(0);
    fractured.dispose();
  });
});
