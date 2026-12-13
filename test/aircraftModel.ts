import { readFileSync } from "node:fs";
import { Texture } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AIRFRAMES, type AirframeId } from "../src/sim/airframes";
import { aboutCentreOfGravity, extractAirframe } from "../src/viewer";

// Parse the shipped GLB with the game's loader. Node has no image element
// and the model tests only need the hierarchy, geometry and transforms.
export async function loadModel(path:string) {
  const file = readFileSync("public" + path);
  const loader = new GLTFLoader();
  loader.register(() => ({ name: "test_no_image_decode", loadTexture: async () => new Texture() }));
  const { scene } = await loader.parseAsync(Uint8Array.from(file).buffer, "");
  return scene;
}

export async function aircraftModel(id: AirframeId) {
  const frame = AIRFRAMES[id];
  if (!frame.model) throw new Error("No model specified for " + id);
  const model = extractAirframe(await loadModel(frame.model));
  model.rotation.y = (frame.modelYawDeg ?? 0) * Math.PI / 180;
  return aboutCentreOfGravity(frame, model);
}
