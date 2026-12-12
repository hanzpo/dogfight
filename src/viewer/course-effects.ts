import * as THREE from "three";
import type { Sortie } from "../sim/sortie";

// Two shared draws, regardless of the number of moving course effects.
// Keep the tip readable against a white cloud and the tail against terrain.
export class CourseEffects extends THREE.Group {
  private readonly positions = new Float32Array(128*6);
  private readonly tips = new Float32Array(128*3);
  private readonly lines: THREE.LineSegments<THREE.BufferGeometry,THREE.LineBasicMaterial>;
  private readonly points: THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>;
  constructor() {
    super();
    const trails = new THREE.BufferGeometry();
    const tips = new THREE.BufferGeometry();
    trails.setAttribute("position",new THREE.BufferAttribute(this.positions,3).setUsage(THREE.DynamicDrawUsage));
    tips.setAttribute("position",new THREE.BufferAttribute(this.tips,3).setUsage(THREE.DynamicDrawUsage));
    const colors = new Float32Array(this.positions.length);
    const end = new THREE.Color(0xff621d), head = new THREE.Color(0xfff1b5);
    for (let i=0; i<colors.length; i+=6) {
      end.toArray(colors,i);
      head.toArray(colors,i+3);
    }
    trails.setAttribute("color",new THREE.BufferAttribute(colors,3));
    this.lines = new THREE.LineSegments(trails,new THREE.LineBasicMaterial({vertexColors:true,toneMapped:false}));
    this.points = new THREE.Points(tips,new THREE.PointsMaterial({
      color:0xff6120,size:2.6,sizeAttenuation:false,toneMapped:false,
    }));
    this.lines.frustumCulled = this.points.frustumCulled = false;
    this.add(this.lines,this.points);
    this.visible=false;
  }
  dispose() {
    for (const batch of [this.lines,this.points]) {
      batch.geometry.dispose();
      batch.material.dispose();
    }
  }
  update(s?:Sortie) {
    let n=0;
    const add=(point:{position:THREE.Vector3; velocity:THREE.Vector3; age:number},seconds:number) => {
      if (n*3>=this.tips.length) return;
      const {position:p,velocity:v}=point;
      const t = Math.min(seconds,point.age);
      const offset=n*6;
      this.positions[offset] = p.x - t*v.x;
      this.positions[offset+1] = p.y - t*v.y;
      this.positions[offset+2] = p.z - t*v.z;
      p.toArray(this.positions,offset+3);
      p.toArray(this.tips,n*3);
      n++;
    };
    if (s) {
      for (const p of s.particles) add(p,p.source === "AAA" ? .085 : .18);
      for (const p of s.items) if (p.kind==="rockets") add(p,.055);
    }
    this.visible=n>0;
    this.lines.geometry.setDrawRange(0,n*2);
    this.points.geometry.setDrawRange(0,n);
    if (n) for (const batch of [this.lines,this.points]) batch.geometry.attributes["position"]!.needsUpdate=true;
  }
}
