// Imported by the viewer test in the local Vite page. Compare the very
// same receiver with no occluder, a solid panel and a glazed panel.
import * as T from "three";
import { finishAircraft } from "../../src/viewer/finish.ts";
import { SUN_DIRECTION } from "../../src/viewer/weather.ts";
import { DogfightViewer } from "../../src/viewer/index.ts";

export function shadowCheck() {
  const viewer = new DogfightViewer(document.body);
  const { renderer, clouds, camera, ground } = viewer;
  const scene = new T.Scene(), jet = new T.Group();
  const sun = new T.DirectionalLight(0xffffff, 1);
  sun.position.copy(SUN_DIRECTION);
  scene.add(jet, sun);
  const paint = new T.MeshStandardMaterial({ name:"Airframe paint", side:T.DoubleSide });
  finishAircraft(paint, clouds, ground.shadow);
  const plane = new T.Mesh(new T.PlaneGeometry(9,9), paint);
  const cover = new T.Mesh(new T.PlaneGeometry(4,4), new T.MeshBasicMaterial());
  cover.position.copy(SUN_DIRECTION).multiplyScalar(1.2);
  cover.quaternion.setFromUnitVectors(new T.Vector3(0,0,1), SUN_DIRECTION);
  jet.add(plane, cover);
  const gl = renderer.getContext();
  const pixels = new Uint8Array(64*64*4);
  function mean(enable, covered, glass) {
    cover.visible = covered;
    cover.material.transparent = glass;
    ground.shadow.update(renderer, enable ? jet : undefined, camera.position);
    // Only the projected shadow may change the observed patch.
    cover.visible = false;
    renderer.render(scene,camera);
    gl.readPixels((gl.drawingBufferWidth-64)>>1, (gl.drawingBufferHeight-64)>>1,64,64,
      gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    let sum = 0;
    for (let k=1; k<pixels.length; k+=4) sum += pixels[k];
    return sum / (64*64);
  }

  let lit = 1, blocked = 0, transparent = 1;
  for (const normal of [[0,1,0],[-1,0,0],[0,0,1],[-1,1,0],[-1,-.35,0],[1,1,0]]) {
    const axis = new T.Vector3(...normal).normalize();
    plane.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
    camera.up.set(.18,.92,.35).normalize();
    // Exercise the same slope near the origin and after a large translation.
    for (const h of [0,6500]) {
      jet.position.set(h*.3,h,-h*.2);
      camera.position.copy(jet.position).addScaledVector(axis,4);
      camera.lookAt(jet.position);
      const clear = mean(false,false,false);
      lit = Math.min(lit, mean(true,false,false) / clear);
      blocked = Math.max(blocked, mean(true,true,false) / clear);
      transparent = Math.min(transparent, mean(true,true,true) / clear);
    }
  }
  for (const node of [plane,cover]) {
    node.geometry.dispose();
    node.material.dispose();
  }
  viewer.dispose();
  return {lit, blocked, transparent, error:gl.getError()};
}
