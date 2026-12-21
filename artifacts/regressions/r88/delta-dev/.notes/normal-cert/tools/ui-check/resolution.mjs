// Flat distant surface, a colour behind it, and one-pixel-wide foreground
// stripes. All three have the same logarithmic depth as the flight scene.
import * as T from "three";
import { DogfightViewer } from "../../src/viewer/index.ts";
import { BASE } from "../../src/sim/airfield.ts";
import { SCENERY } from "../../src/viewer/clouds.ts";

export function resolutionCheck() {
  const viewer = new DogfightViewer(document.body);
  const { camera, clouds, renderer } = viewer;
  const gl = renderer.getContext();
  const w = 256, h = 128;
  renderer.setDrawingBufferSize(w, h, 1);
  camera.fov = 90;
  camera.aspect = w / h;
  camera.position.set(0, 100, 0);
  camera.lookAt(0, 100, -1);
  camera.updateProjectionMatrix();
  const scene = new T.Scene();
  const tile = new T.PlaneGeometry();
  const materials = [0x00ff00, 0xff0000, 0x0000ff].map(color => new T.MeshBasicMaterial({ color }));
  function plate(depth, x, width, paint) {
    const m = new T.Mesh(tile, materials[paint]);
    m.scale.set(width * depth / 64, 2.2 * depth, 1);
    m.position.set((x - w/2) * depth / 64, 100, -depth);
    scene.add(m);
    return m;
  }
  plate(64, 128, 258, 0).layers.set(SCENERY);
  plate(65, 128, 258, 1);
  for (let x = 33; x < 220; x += 4) plate(63, x + .5, 1, 2);
  const mask = camera.layers.mask;
  function sample(width, height) {
    clouds.render(scene, camera, 2, .5, new T.Vector2(width, height));
    if (mask !== camera.layers.mask || !renderer.autoClear || renderer.getRenderTarget()) {
      throw new Error("The next render would inherit stale state");
    }
    const line = new Uint8Array(w * 4);
    gl.readPixels(0, h/2, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, line);
    return line;
  }
  const full = sample(w,h);
  let hidden = 0, stripes = 0, peak = 0;
  for (const [width, height] of [[128,64],[196,98],[131,65],[256,128]]) {
    const pixels = sample(width, height);
    for (let i = 0; i < pixels.length; ++i) peak = Math.max(peak, Math.abs(pixels[i] - full[i]));
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > pixels[i+1] && pixels[i] > pixels[i+2]) ++hidden;
      if (pixels[i+2] > pixels[i+1]) ++stripes;
    }
  }
  const error = gl.getError();
  tile.dispose();
  for (const m of materials) m.dispose();
  viewer.dispose();
  return { hidden, stripes, peak, error };
}

// Compare the painted pixels themselves against full resolution at both
// headings. Use the same frame without the ink to isolate the paint.
export function runwayCheck() {
  const viewer = new DogfightViewer(document.body, true);
  const { camera, scene, clouds, renderer, ground } = viewer;
  const gl = renderer.getContext();
  const w = 660, h = 320;
  const { markings, designators, resolvePaint } = ground.terrain.uniforms;
  const ink = markings.value, numbers = designators.value;
  const black = new T.DataTexture(new Uint8Array(4), 1, 1);
  black.needsUpdate = true;
  const read = (width, height, show = true) => {
    markings.value = show ? ink : black;
    designators.value = show ? numbers : black;
    clouds.render(scene, camera, 2, .5, new T.Vector2(width, height));
    if (resolvePaint.value) throw new Error("Runway resolution leaked between frames");
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  };
  let count = 0, squared = 0, peak = 0;
  try {
    renderer.setDrawingBufferSize(w, h, 1);
    camera.fov = 54;
    for (const side of [-1, 1]) {
      camera.setViewOffset(w, h, 27 * side, 0, w, h);
      camera.position.set(BASE.x + 2, BASE.height + 6, BASE.z + side * 1386);
      camera.lookAt(BASE.x, BASE.height, BASE.z + side * 1289);
      camera.rotateZ(.048 * side);
      const full = read(w, h), blank = read(w, h, false);
      for (const [width, height] of [[330, 160], [491, 239]]) {
        const reduced = read(width, height);
        for (let i = 1; i < full.length; i += 4) {
          if (full[i] - blank[i] < 16) continue;
          const err = reduced[i] - full[i];
          count++;
          squared += err * err;
        }
      }
      const restored = read(w, h);
      for (let i = 0; i < full.length; ++i) peak = Math.max(peak, Math.abs(full[i] - restored[i]));
    }
    return { count, rms: Math.sqrt(squared / count), peak, error: gl.getError() };
  } finally {
    markings.value = ink;
    designators.value = numbers;
    black.dispose();
    viewer.dispose();
  }
}
