import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import type { Section } from "../sim/structure";

export type CutEdge = [Vector3, Vector3];

// Joining endpoints on UV and material seams makes one contour per
// connected piece of skin. This keeps separate engine ducts separate.
function contours(edges: CutEdge[]) {
  const byPoint = new Map<string, number[]>();
  const key = (v: Vector3) => [v.x,v.y,v.z].map(x => Math.round(x*10000)).join("/");
  const ends = edges.map(([a,b],index) => {
    const keys = [key(a),key(b)];
    for (const k of keys) {
      let adjacent = byPoint.get(k);
      if (!adjacent) byPoint.set(k,adjacent = []);
      adjacent.push(index);
    }
    return keys;
  });
  const visited = new Set<number>();
  const loops: CutEdge[][] = [];
  for (let start=0; start<edges.length; start++) {
    if (visited.has(start)) continue;
    const loop: CutEdge[] = [];
    const todo = [start];
    while (todo.length) {
      const index = todo.pop()!;
      if (visited.has(index)) continue;
      visited.add(index);
      loop.push(edges[index]!);
      for (const k of ends[index]!) for (const next of byPoint.get(k)!) {
        if (!visited.has(next)) todo.push(next);
      }
    }
    loops.push(loop);
  }
  return loops;
}

export function tornEdge(side: Section, cut: Section, edges: CutEdge[]) {
  const axis = cut === "left" ? new Vector3(1,0,0) : cut === "right" ? new Vector3(-1,0,0)
    : cut === "nose" ? new Vector3(0,0,1) : cut === "aft" ? new Vector3(0,0,-1) : new Vector3(0,1,0);
  if (side !== cut) axis.negate();
  const positions: number[] = [], colours: number[] = [];
  function push(a: Vector3, b: Vector3, c: Vector3, shade: number) {
    for (const p of [a,b,c]) {
      positions.push(p.x,p.y,p.z);
      colours.push(shade,shade*.89,shade*.79);
    }
  }
  for (const loop of contours(edges)) {
    if (loop.length < 2) continue;
    const centre = new Vector3();
    let length = 0;
    for (const [a,b] of loop) {
      const span = a.distanceTo(b);
      centre.addScaledVector(a,.5*span).addScaledVector(b,.5*span);
      length += span;
    }
    if (length < .01) continue;
    centre.divideScalar(length);
    // A thin peeled rim, a darker buckled inner sheet and a recessed
    // back. Evaluate the folds at shared endpoints so adjoining strips
    // meet even at a UV split. Keep the back planar, otherwise every
    // triangle reflects light toward the centre like a pinwheel.
    const depth = Math.min(.29,.046 * length);
    const back = centre.clone().addScaledVector(axis,depth);
    // A retained wing root or tail stub can still take runway contact.
    // Its torn lip must stay within the flight collision envelope. Loose
    // fragments use their actual vertices for contact.
    const retained = side !== cut && cut !== "aft" && cut !== "nose";
    const crease = (p: Vector3) => .5 + .5*Math.sin(19*p.x+47*p.y+29*p.z);
    const rim = (p: Vector3) => {
      const k = crease(p);
      return p.clone().lerp(centre,.027+.051*k).addScaledVector(axis,depth*(retained ? .26-.29*k : .23-.52*k));
    };
    const recess = (p: Vector3) => {
      const v = p.clone().lerp(centre,.16+.13*crease(p));
      return v.addScaledVector(axis,back.dot(axis)-v.dot(axis));
    };
    for (const [a,b] of loop) {
      const u = rim(a), v = rim(b);
      const r = recess(a), s = recess(b);
      const grain = crease(a);
      const metal = .084 + .31*grain;
      push(a,b,v,metal);
      push(a,v,u,metal*.78);
      const sidewall = .019 + .045*grain;
      push(u,v,s,sidewall);
      push(u,s,r,sidewall*.77);
      push(r,s,back,.012);
      // An occasional turned-up tongue exposes brighter metal inside.
      // It shares its base with the torn edge, never floats off the cut.
      if (grain > .77 && a.distanceToSquared(b) > .0025) {
        const tip = u.clone().lerp(v,.31).lerp(centre,.23).addScaledVector(axis,(retained ? -.02 : -.18)*depth);
        push(u,v,tip,.16+.18*crease(b));
      }
    }
  }
  if (!positions.length) return;
  const g = new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(positions,3));
  g.setAttribute("color",new Float32BufferAttribute(colours,3));
  g.computeVertexNormals();
  return g;
}
