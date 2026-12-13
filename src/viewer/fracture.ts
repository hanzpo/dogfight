import * as T from "three";
import { bindSectionPanel, hingeFor, type Hinge, type SurfacePosition } from "./flight-surfaces";
import { finishDamage } from "./finish";
import { tornEdge, type CutEdge } from "./torn-edge";
import type { Airframe } from "../sim/airframes";
import { cuts, SECTIONS, type Cut, type Section } from "../sim/structure";

type Vertex = { p: T.Vector3; skin: T.Vector3; n: T.Vector3; uv: T.Vector2; paint?: T.Color; edge?: Section };
type Panel = { name: string; hinge: Hinge; rest: T.Matrix4 };
type Batch = { material: T.Material; panel?: Panel; positions: number[]; skin: number[]; normals: number[]; uvs: number[]; paint?: number[]; wear: number[]; cut: number[] };

// The cut is evaluated on shared vertices to keep neighbouring triangles
// joined. Clipped vertices interpolate the skin's UVs, normals and linear vertex colours too.
function split(polygon: Vertex[], cut: Cut, boundary: Section): [Vertex[], Vertex[]] {
  const positive: Vertex[] = [], negative: Vertex[] = [];
  let a = polygon.at(-1)!;
  let da = cut(a.p);
  for (const b of polygon) {
    const db = cut(b.p);
    if (da * db < 0) {
      const t = da / (da - db);
      const v = {
        p: a.p.clone().lerp(b.p,t),
        skin: a.skin.clone().lerp(b.skin,t),
        n: a.n.clone().lerp(b.n,t).normalize(),
        uv: a.uv.clone().lerp(b.uv,t),
        paint: a.paint && b.paint ? a.paint.clone().lerp(b.paint,t) : undefined,
        edge: boundary,
      };
      positive.push(v);
      negative.push(v);
    }
    if (db >= 0) positive.push(b);
    if (db <= 0) negative.push(b);
    a = b;
    da = db;
  }
  return [positive, negative];
}

// One bit per cut. A seam stays invisible until one of its neighbours
// actually separates. The two vertical tails can separate independently.
const BIT: Record<Section,number> = {left:1,right:2,fin:4,finRight:8,nose:16,aft:32,body:0};

function emit(batch: Batch, polygon: Vertex[], twin: boolean) {
  for (let i=2; i<polygon.length; i++) {
    for (const vertex of [polygon[0]!, polygon[i-1]!, polygon[i]!]) {
      const {p,skin,n,uv,edge} = vertex;
      batch.positions.push(p.x,p.y,p.z);
      batch.skin.push(skin.x,skin.y,skin.z);
      batch.normals.push(n.x,n.y,n.z);
      batch.uvs.push(uv.x,uv.y);
      if (batch.paint) {
        const paint = vertex.paint;
        batch.paint.push(paint?.r ?? 1, paint?.g ?? 1, paint?.b ?? 1);
      }
      const stain = Math.sin(9*p.x + 11*p.y + 3*p.z) * Math.sin(4*p.z - 5*p.x);
      batch.wear.push(.55 + .35 * stain);
      batch.cut.push(edge ? BIT[edge === "fin" && twin && p.x < 0 ? "finRight" : edge] : 0);
    }
  }
}

function* batchesFor(skin: T.Object3D, frame: Airframe) {
  const sections = new Map<Section, Map<T.Material | Panel, Batch>>();
  const edges = new Map<Section,Map<Section,CutEdge[]>>();
  const planes = cuts(frame);
  const paint = (part: Section, surface: T.Material, polygon: Vertex[], panel?: Panel) => {
    if (polygon.length < 3) return;
    if (part === "fin" && frame.placeholder.fins === 2 && polygon[0]!.p.x < 0) part = "finRight";
    for (let i=0; i<polygon.length; i++) {
      const a = polygon[i]!, b = polygon[(i+1) % polygon.length]!;
      if (!a.edge || a.edge !== b.edge) continue;
      const cut = a.edge === "fin" && frame.placeholder.fins === 2 && a.p.x < 0 ? "finRight" : a.edge;
      let boundaries = edges.get(part);
      if (!boundaries) edges.set(part,boundaries = new Map());
      let segments = boundaries.get(cut);
      if (!segments) boundaries.set(cut,segments = []);
      segments.push([a.p,b.p]);
    }
    let batches = sections.get(part);
    if (!batches) sections.set(part, batches = new Map());
    const key = panel ?? surface;
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = {
      material: surface, panel,
      positions:[], skin:[], normals:[], uvs:[], wear:[], cut:[],
      paint: surface.vertexColors ? [] : undefined,
    });
    emit(batch,polygon,frame.placeholder.fins === 2);
  };

  // Work from local transforms. The same mesh can already be in flight,
  // several kilometres from the origin, when the first damage occurs.
  function* visit(object: T.Object3D, parent: T.Matrix4, owner?: Panel): Generator<void> {
    if (object.matrixAutoUpdate) object.updateMatrix();
    // A moving surface stays rigid on its parent section. Prepare at rest
    // regardless of the angle on the frame that happens to visit this node.
    const hinge = hingeFor(object, frame);
    const local = hinge ? new T.Matrix4().makeTranslation(object.position) : object.matrix;
    const transform = new T.Matrix4().multiplyMatrices(parent,local);
    const pivot = hinge ? { name: object.name, hinge, rest: transform } : owner;
    for (const child of object.children) yield* visit(child,transform,pivot);
    if (!(object instanceof T.Mesh)) return;
    const panel = pivot && { ...pivot };
    const geo: T.BufferGeometry = object.geometry;
    const pos = geo.getAttribute("position");
    const normal = geo.getAttribute("normal");
    const uv = geo.getAttribute("uv");
    const colour = geo.getAttribute("color");
    const nTransform = new T.Matrix3().getNormalMatrix(transform);
    // Baking a reflected mesh removes the negative scale Three normally
    // uses to select the front face. Preserve its winding explicitly.
    const mirrored = transform.determinant() < 0;
    const vertices: Vertex[] = [];
    for (let i=0; i<pos.count; i++) {
      if (i && i % 256 === 0) yield;
      // Keep the original object coordinates too. Material grain and
      // brushed metal must not move as the fragment is recentered.
      const skin = new T.Vector3().fromBufferAttribute(pos,i);
      vertices.push({
        skin, p: skin.clone().applyMatrix4(transform),
        n: normal ? new T.Vector3().fromBufferAttribute(normal,i).applyNormalMatrix(nTransform) : new T.Vector3(0,1,0),
        uv: uv ? new T.Vector2(uv.getX(i), uv.getY(i)) : new T.Vector2(),
        paint: colour ? new T.Color(colour.getX(i), colour.getY(i), colour.getZ(i)) : undefined,
      });
    }
    const point = (i: number) => vertices[geo.index ? geo.index.getX(i) : i]!;
    const count = geo.index?.count ?? pos.count;
    for (let i=0; i<count; i+=3) {
      if (i % 288 === 0) yield;
      const mat = Array.isArray(object.material)
        ? object.material[geo.groups.find(g => i >= g.start && i < g.start+g.count)?.materialIndex ?? 0]
        : object.material;
      let rest = mirrored ? [point(i),point(i+2),point(i+1)] : [point(i),point(i+1),point(i+2)];
      if (panel) {
        paint(panel.hinge.section,mat,rest,panel);
        continue;
      }
      for (let k=0; k<planes.length && rest.length>=3; k++) {
        const [piece, remainder] = split(rest,planes[k]!,SECTIONS[k]!);
        paint(SECTIONS[k]!,mat,piece);
        rest = remainder;
      }
      paint("body",mat,rest);
    }
  }
  yield* visit(skin,new T.Matrix4());
  return {sections,edges};
}

// Place the mark on an actual triangle, even on very coarse wing skins.
// The simulation identifies a section, so the precise mark within it is
// an artistic choice. The same point is the source of leaking-fluid effects.
function* locateMark(group: T.Group, bounds: T.Box3, site: T.Vector4) {
  const target = bounds.getSize(new T.Vector3()).multiply(new T.Vector3(.04,.37,.045));
  if (group.name === "fin" || group.name === "finRight") {
    target.x = group.name === "fin" ? .28 : -.28;
    target.y = 0;
  }
  if (group.name === "nose") target.x = .52;
  const triangle = new T.Triangle(), point = new T.Vector3();
  let best = Infinity;
  for (const child of group.children) {
    if (!(child instanceof T.Mesh) || !/airframe paint/i.test(child.material.name)) continue;
    const pos = child.geometry.getAttribute("position");
    for (let i=0; i<pos.count; i+=3) {
      if (i && i % 768 === 0) yield;
      triangle.a.fromBufferAttribute(pos,i);
      triangle.b.fromBufferAttribute(pos,i+1);
      triangle.c.fromBufferAttribute(pos,i+2);
      triangle.closestPointToPoint(target,point);
      const distance = point.distanceToSquared(target);
      if (distance < best) {
        best = distance;
        site.set(point.x,point.y,point.z,0);
      }
    }
  }
}

// One set of private batches per damaged aircraft. Reuse texture maps and
// shader hooks. Never recolour, split or dispose the pristine GLB template.
export class AirframeSections {
  readonly root = new T.Group();
  readonly parts = new Map<Section,T.Group>();
  private readonly surfaces = new Set<T.Material>();
  readonly marks = new Map<Section,T.Vector4>();
  readonly joints = new Map<Section,T.Vector3>();
  private readonly lining = new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, metalness:.31, roughness:.64,
  });
  private readonly panels: Array<(controls?: SurfacePosition) => void> = [];
  private exposed = 0;
  private readonly shades = new Map<Section,number>();
  private work?: Generator<void>;

  constructor(skin: T.Object3D, frame: Airframe, deferred = false) {
    this.work = this.build(skin,frame);
    if (!deferred) this.prepare(Infinity);
  }

  // Yield between short batches. During a flight the viewer pays a small
  // shared time budget, without attaching anything to the pristine mesh.
  prepare(budgetMs: number): boolean {
    if (!this.work) return true;
    const until = performance.now() + budgetMs;
    do {
      if (this.work.next().done) {
        this.work = undefined;
        return true;
      }
    } while (budgetMs === Infinity || performance.now() < until);
    return false;
  }

  private *build(skin: T.Object3D, frame: Airframe) {
    const {sections,edges} = yield* batchesFor(skin,frame);
    for (const [name,batches] of sections) {
      const group = new T.Group();
      group.name = name;
      this.parts.set(name,group);
      const bounds = new T.Box3();
      const site = new T.Vector4(0,0,0,0);
      this.marks.set(name,site);
      const panels = new Map<T.Mesh, Panel>();
      for (const batch of batches.values()) {
        const original = batch.material;
        const geo = new T.BufferGeometry();
        geo.setAttribute("position",new T.Float32BufferAttribute(batch.positions,3));
        geo.setAttribute("skinPoint",new T.Float32BufferAttribute(batch.skin,3));
        geo.setAttribute("normal",new T.Float32BufferAttribute(batch.normals,3));
        geo.setAttribute("uv",new T.Float32BufferAttribute(batch.uvs,2));
        // Keep the original tint only on surfaces painted in the asset.
        // Scorch, detachment and replay updates can revisit the same vertex.
        const base = batch.paint && new Float32Array(batch.paint);
        if (base) geo.userData["baseColour"] = base;
        geo.setAttribute("color",new T.BufferAttribute(base?.slice() ?? new Float32Array(batch.positions.length).fill(1),3));
        geo.userData["wear"] = new Float32Array(batch.wear);
        geo.userData["cuts"] = new Uint8Array(batch.cut);
        geo.computeBoundingBox();
        bounds.union(geo.boundingBox!);
        const material = original.clone();
        material.vertexColors = true;
        finishDamage(original,material,site);
        this.surfaces.add(material);
        const mesh = new T.Mesh(geo,material);
        if (batch.panel) panels.set(mesh, batch.panel);
        group.add(mesh);
        yield;
      }
      for (const [cut,segments] of edges.get(name) ?? []) {
        // Length weighting makes the joint independent of how densely the
        // modeller tessellated each face of the skin. Keep it CG-local.
        if (name === cut) {
          const centre = new T.Vector3();
          let perimeter = 0;
          for (const [a,b] of segments) {
            const span = a.distanceTo(b);
            centre.addScaledVector(a,.5*span).addScaledVector(b,.5*span);
            perimeter += span;
          }
          if (perimeter) this.joints.set(name,centre.divideScalar(perimeter));
        }
        const geo = tornEdge(name,cut,segments);
        if (!geo) continue;
        const lining = new T.Mesh(geo,this.lining);
        lining.visible = false;
        lining.userData["cut"] = cut;
        group.add(lining);
        yield;
      }
      bounds.getCenter(group.position);
      for (const mesh of group.children) {
        (mesh as T.Mesh).geometry.translate(-group.position.x, -group.position.y, -group.position.z);
      }
      for (const [mesh, panel] of panels) {
        mesh.name = panel.name;
        const pose = bindSectionPanel(mesh, panel.hinge, panel.rest, group.position);
        this.panels.push(controls => {
          if (group.parent === this.root) pose(controls);
        });
      }
      yield* locateMark(group,bounds,site);
      this.root.add(group);
      yield;
    }
  }

  pose(controls?: SurfacePosition) {
    for (const update of this.panels) update(controls);
  }

  expose(name: Section) {
    this.exposed |= BIT[name];
    for (const [part, group] of this.parts) {
      let changed = false;
      for (const child of group.children) {
        const cut = child.userData["cut"];
        if (cut && !child.visible && (cut === name || part === name)) {
          child.visible = true;
          changed = true;
        }
      }
      if (changed) this.tint(part,this.shades.get(part) ?? 0);
    }
  }

  // Prefer the broken edge still attached to the jet when the leaking
  // part itself has separated. Otherwise emit at the mark on the skin.
  emitter(name: Section) {
    const group = this.parts.get(name);
    if (group?.parent === this.root) {
      const mark = this.marks.get(name)!;
      return group.localToWorld(new T.Vector3(mark.x,mark.y,mark.z));
    }
    for (const part of this.root.children) for (const child of part.children) {
      if (!(child instanceof T.Mesh) || child.userData["cut"] !== name) continue;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      return child.localToWorld(child.geometry.boundingBox.getCenter(new T.Vector3()));
    }
    return this.root.getWorldPosition(new T.Vector3());
  }

  scorch(name: Section, amount: number, keepExisting = false, local = amount) {
    const shade = Math.max(keepExisting ? this.shades.get(name) ?? 0 : 0,Math.round(amount*32)/32);
    const mark = this.marks.get(name);
    if (mark) mark.w = Math.max(keepExisting ? mark.w : 0,local);
    if ((this.shades.get(name) ?? 0) === shade) return;
    this.shades.set(name,shade);
    this.tint(name,shade);
  }

  private tint(name: Section, shade: number) {
    const mask = (this.exposed & BIT[name]) ? 0xff : this.exposed;
    for (const child of this.parts.get(name)?.children ?? []) {
      if (child.userData["cut"]) continue;
      const geo: T.BufferGeometry = (child as T.Mesh).geometry;
      const wear = geo.userData["wear"] as Float32Array;
      const cuts = geo.userData["cuts"] as Uint8Array;
      const base = geo.userData["baseColour"] as Float32Array | undefined;
      const colour = geo.getAttribute("color");
      for (let i=0; i<colour.count; i++) {
        const v = mask & cuts[i]! ? .032 + .14*wear[i]! : 1 - shade*shade * wear[i]! * .76;
        if (base) colour.setXYZ(i,base[3*i]! * v,base[3*i+1]! * v**1.18,base[3*i+2]! * v**1.3);
        else colour.setXYZ(i,v,v**1.18,v**1.3);
      }
      colour.needsUpdate = true;
    }
  }

  dispose() {
    this.work = undefined;
    this.lining.dispose();
    this.root.removeFromParent();
    for (const part of this.parts.values()) {
      part.removeFromParent();
      for (const child of part.children) (child as T.Mesh).geometry.dispose();
    }
    for (const material of this.surfaces.values()) material.dispose();
  }
}
