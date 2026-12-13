import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Flat-coloured pieces merged into one geometry. */
export class Kit {
  private pieces: T.BufferGeometry[] = [];
  private matrix = new T.Matrix4();
  private colour = new T.Color();

  add(source: T.BufferGeometry, tint: number, matrix: T.Matrix4) {
    const geo = source.index ? source.toNonIndexed() : source;
    geo.deleteAttribute("uv");
    geo.applyMatrix4(matrix);
    const c = this.colour.setHex(tint);
    const count = geo.getAttribute("position").count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute("color", new T.BufferAttribute(colours, 3));
    this.pieces.push(geo);
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, yaw = 0) {
    this.add(new T.BoxGeometry(w, h, d), tint, this.matrix.makeRotationY(yaw).setPosition(x, y, z));
  }

  cylinder(x: number, y: number, z: number, top: number, bottom: number, h: number, tint: number, sides = 10) {
    this.add(new T.CylinderGeometry(top, bottom, h, sides), tint, this.matrix.makeTranslation(x, y, z));
  }

  /** A slab between two points, for spans, arches and struts. */
  beam(a: T.Vector3, b: T.Vector3, w: number, h: number, tint: number) {
    const length = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(.5);
    const dir = b.clone().sub(a).normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir);
    this.add(new T.BoxGeometry(w, h, length), tint, this.matrix.compose(mid, q, new T.Vector3(1, 1, 1)));
  }

  triangles(points: number[], tint: number) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geo.computeVertexNormals();
    geo.setAttribute("uv", new T.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
    this.add(geo, tint, this.matrix.identity());
  }

  finish() {
    return mergeGeometries(this.pieces);
  }
}
