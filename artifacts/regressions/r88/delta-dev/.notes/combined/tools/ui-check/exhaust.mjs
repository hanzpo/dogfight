import * as T from "three";
import { AIRFRAME_IDS, airframe } from "../../src/sim/airframes.ts";
import { CloudRenderer } from "../../src/viewer/clouds.ts";
import { Exhaust } from "../../src/viewer/exhaust.ts";

// Subtract the trail from the whole image to isolate the light inside
// each nozzle. The rim must hide that light from rays outside the opening.
export function exhaustCheck() {
  const renderer = new T.WebGLRenderer({ logarithmicDepthBuffer: true });
  const clouds = new CloudRenderer(renderer);
  const scene = new T.Scene();
  const side = 112;
  const target = new T.WebGLRenderTarget(side, side);
  const camera = new T.PerspectiveCamera(14, 1, .02, 100);
  const sample = () => {
    const rgba = new Uint8Array(side * side * 4);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, side, side, rgba);
    return rgba;
  };
  const point = new T.Vector3();
  const ray = new T.Ray();
  let tested = 0, leaks = 0, minimum = Infinity, dry = 0, haze = 0, stopped = 0, restart = 0;
  renderer.setClearColor(0, 1);
  renderer.setRenderTarget(target);
  try {
    for (const id of AIRFRAME_IDS) {
      const radius = airframe(id).nozzleRadiusM;
      const mesh = new Exhaust(radius, clouds.noise, .37, id);
      scene.add(mesh);
      mesh.update(1, true);
      const liner = mesh.material.uniforms.liner;
      const colour = liner.value;
      const plane = new T.Plane(new T.Vector3(0, 0, -1), 0);
      for (const a of [0, .43, -.7, .92, 1.94]) {
        camera.position.set(Math.sin(a), a * .14, -Math.cos(a)).multiplyScalar(24 * radius);
        camera.lookAt(0, 0, 0);
        const lit = sample();
        liner.value = [0, 0, 0];
        const trail = sample();
        liner.value = colour;
        let inside = 0;
        ray.origin.copy(camera.position);
        for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
          const i = 4 * (y * side + x);
          if (lit[i] <= trail[i] + 2) continue;
          ray.direction.set(2 * (x + .5) / side - 1, 2 * (y + .5) / side - 1, .5)
            .unproject(camera).sub(ray.origin).normalize();
          if (ray.direction.z <= 0 || !ray.intersectPlane(plane, point) || point.length() > radius * 1.001) {
            leaks++;
          } else inside++;
          tested++;
        }
        if (a < 1) minimum = Math.min(minimum, inside);
        if (a === 0) {
          mesh.update(2, false);
          const idle = sample();
          mesh.update(2.2, false, false);
          const cold = sample();
          mesh.update(1, true);
          const replay = sample();
          for (let i = 0; i < lit.length; i += 4) {
            if (idle[i] || idle[i + 1] || idle[i + 2]) dry++;
            if (idle[i + 3] < 255) haze++;
            if (cold[i + 3] !== 255 || cold[i] || cold[i + 1] || cold[i + 2]) stopped++;
          }
          for (let i = 0; i < lit.length; i++) if (replay[i] !== lit[i]) restart++;
        }
      }
      mesh.dispose();
    }
    return { tested, leaks, minimum, dry, haze, stopped, restart, error: renderer.getContext().getError() };
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
    clouds.dispose();
    renderer.dispose();
  }
}
