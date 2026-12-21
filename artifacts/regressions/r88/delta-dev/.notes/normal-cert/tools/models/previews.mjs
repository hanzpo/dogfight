// Bake small transparent selector images from the same GLBs the viewer loads.
// Run with node tools/models/previews.mjs from the repository root.
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import { chromium } from "playwright";

const vite = await createServer({ server: { host: "127.0.0.1", port: 5188 } });
await vite.listen();
try {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/__previews", (route) => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
    await page.goto(vite.resolvedUrls.local[0] + "__previews");
    const images = await page.evaluate(async (selection) => {
      const THREE = await import("/node_modules/three/build/three.module.js");
      const { GLTFLoader } = await import("/node_modules/three/examples/jsm/loaders/GLTFLoader.js");
      const { AIRFRAMES } = await import("/src/sim/airframes.ts");
      const { extractAirframe } = await import("/src/viewer/index.ts");
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(440, 200);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xcbe4ff, 0xc5b7a7, 2.2));
      const sun = new THREE.DirectionalLight(0xfff6ea, 4.2);
      sun.position.set(2, 5, 3);
      scene.add(sun);
      const rim = new THREE.DirectionalLight(0xc7ddff, 3);
      rim.position.set(-3, 1, -2);
      scene.add(rim);
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
      const result = {};
      for (const id of selection) {
        if (!Object.hasOwn(AIRFRAMES, id)) throw new Error("Unknown aircraft " + id);
      }
      for (const frame of Object.values(AIRFRAMES)) {
        if (selection.length && !selection.includes(frame.id)) continue;
        const model = extractAirframe((await new GLTFLoader().loadAsync(frame.model)).scene);
        model.rotation.y = (frame.modelYawDeg ?? 0) * Math.PI / 180;
        scene.add(model);
        const center = new THREE.Box3().setFromObject(model, true).getCenter(new THREE.Vector3());
        camera.position.set(1, .32, .55).multiplyScalar(50).add(center);
        camera.lookAt(center);
        camera.updateMatrixWorld();
        const projected = new THREE.Box3();
        model.traverse(mesh => {
          if (!mesh.isMesh) return;
          const pos = mesh.geometry.attributes.position;
          const transform = new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
          for (let i = 0; i < pos.count; ++i) {
            projected.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(transform));
          }
        });
        const size = projected.getSize(new THREE.Vector3());
        const mid = projected.getCenter(new THREE.Vector3());
        const h = .525 * Math.max(size.y, size.x / 2.2);
        Object.assign(camera, { left: mid.x - 2.2*h, right: mid.x + 2.2*h, top: mid.y+h, bottom: mid.y-h });
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        result[frame.id] = renderer.domElement.toDataURL("image/webp", .94).split(",")[1];
        scene.remove(model);
      }
      renderer.dispose();
      return result;
    }, process.argv.slice(2));
    await mkdir("public/previews", { recursive: true });
    for (const [id, data] of Object.entries(images)) {
      await writeFile(`public/previews/${id}.webp`, Buffer.from(data, "base64"));
    }
  } finally {
    await browser.close();
  }
} finally {
  await vite.close();
}
