// Renders every aircraft with each of its presets in the real viewer, from the
// front, side, below and three-quarter, to check that the stores fit.
//   node tools/ui-check/stores.mjs <out-dir> [airframe ...]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

const out = process.argv[2] ?? "store-renders";
const only = process.argv.slice(3);
mkdirSync(out, { recursive: true });

const server = await createServer({
  configFile: false, logLevel: "silent",
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
});
await server.listen();
const base = "http://127.0.0.1:" + server.httpServer.address().port;
const browser = await chromium.launch({ args: ["--mute-audio"] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname === "/") return route.fulfill({ contentType: "text/html",
      body: "<!doctype html><style>body{margin:0;height:100vh;overflow:hidden}</style><body>" });
    return route.continue();
  });
  await page.goto(base);
  const jobs = await page.evaluate(async (only) => {
    const { AIRFRAME_IDS } = await import("/src/sim/airframes.ts");
    const { PRESETS } = await import("/src/sim/weapons/loadouts.ts");
    return AIRFRAME_IDS.filter(id => !only.length || only.includes(id))
      .flatMap(id => PRESETS[id].filter(p => p.id !== "clean" && p.id !== "fox2").map(p => [id, p.id]));
  }, only);
  for (const [id, presetId] of jobs) {
    const shots = await page.evaluate(async ([id, presetId]) => {
      const THREE = await import("/node_modules/.vite/deps/three.js").catch(() => import("three"));
      const { DogfightViewer } = await import("/src/viewer/index.ts");
      const { PRESETS } = await import("/src/sim/weapons/loadouts.ts");
      const { loadInventory } = await import("/src/sim/weapons/inventory.ts");
      const { viewerStations } = await import("/src/viewer/stores.ts");
      document.body.innerHTML = "";
      const viewer = (window.__viewer ??= new DogfightViewer(document.body, true));
      const load = PRESETS[id].find(p => p.id === presetId).load;
      const stations = viewerStations(loadInventory(id, load));
      const snapshot = {
        time: 0, tracers: [],
        aircraft: [{ id: "blue-1", team: "blue", alive: true, airframe: id, stations,
          position: [0, 3000, 0], orientation: [0, 0, 0, 1] }],
      };
      document.body.appendChild(viewer.renderer.domElement);
      const settle = async () => {
        let last = -1;
        for (let i = 0; i < 200; i++) {
          viewer.render({ ...snapshot, time: i * 0.001 });
          await new Promise(r => setTimeout(r, 30));
          const mesh = viewer.scene.getObjectByName("blue-1");
          const hung = mesh?.userData.airframe === id && mesh.children.some(c => c.name.startsWith("station-"));
          if (hung && viewer.storeModels.version === last) break;
          last = viewer.storeModels.version;
        }
      };
      await settle();
      const mesh = viewer.scene.getObjectByName("blue-1");
      const box = new THREE.Box3().setFromObject(mesh);
      const centre = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3()).length();
      const camera = viewer.camera;
      const views = {
        front: [0, 0.05, 1], side: [1, 0.02, 0], below: [0.001, -1, 0.001], quarter: [0.8, -0.35, 0.9], rear: [0.5, -0.4, -0.9],
      };
      const shots = {};
      for (const [name, dir] of Object.entries(views)) {
        const d = new THREE.Vector3(...dir).normalize();
        camera.position.copy(centre).addScaledVector(d, size * 0.85);
        camera.up.set(0, name === "below" ? 0 : 1, name === "below" ? 1 : 0);
        camera.lookAt(centre);
        camera.fov = 40;
        camera.near = 0.1;
        camera.updateProjectionMatrix();
        viewer.renderer.render(viewer.scene, camera);
        shots[name] = viewer.renderer.domElement.toDataURL("image/png");
      }
      return shots;
    }, [id, presetId]);
    for (const [name, url] of Object.entries(shots)) {
      writeFileSync(`${out}/${id}-${presetId}-${name}.png`, Buffer.from(url.split(",")[1], "base64"));
    }
    console.log(id, presetId);
  }
  if (errors.length) console.log("errors", errors.slice(0, 10));
} finally {
  await browser.close();
  await server.close();
}
