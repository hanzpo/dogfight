import * as T from "three";
import { DogfightViewer } from "../../src/viewer/index.ts";
import { HANGAR, TOWER } from "../../src/sim/airfield.ts";
import { SUN_DIRECTION } from "../../src/viewer/weather.ts";

// Compare a second render from the sun with the three cached footprints.
// Skip the outlines where the canvas and GPU use different sample rules.
export async function apronCheck() {
  const viewer = new DogfightViewer(document.body, true);
  const { renderer, field, ground } = viewer;
  const mesh = field.structures;
  const ink = ground.structures.value.image;
  const pixels = ink.getContext("2d").getImageData(0,0,512,512).data;
  const target = new T.WebGLRenderTarget(512,512,{depthBuffer:false});
  const material = new T.MeshBasicMaterial({side:T.DoubleSide,depthTest:false});
  const scene = new T.Scene();
  scene.add(new T.Mesh(mesh.geometry,material));
  const test = new T.OrthographicCamera(-64,64,64,-64,-100,100);
  test.projectionMatrix.set(
    1/64, -SUN_DIRECTION.x/(SUN_DIRECTION.y*64), 0, 0,
    0, -SUN_DIRECTION.z/(SUN_DIRECTION.y*64), 1/64, 0,
    0, -.01, 0, 0,
    0, 0, 0, 1);
  renderer.setClearColor(0);
  renderer.setRenderTarget(target);
  const result = [];
  try {
    for (const [channel,x,z] of [[0,HANGAR.x,0],[1,HANGAR.x,HANGAR.pitch*HANGAR.open[0]],[2,TOWER.x,TOWER.z]]) {
      test.position.set(x,0,z);
      renderer.render(scene,test);
      const sample = new Uint8Array(pixels.length);
      renderer.readRenderTargetPixels(target,0,0,512,512,sample);
      let count=0,diff=0;
      for (let i=0; i<sample.length; i+=4) {
        const expected=pixels[i+channel];
        if (expected>10 && expected<245) continue;
        if (sample[i]>127) count++;
        if ((sample[i]>127)!==(expected>127)) diff++;
      }
      result.push({channel,count,diff});
    }
    const screen=mesh.material.map;
    const end=performance.now()+4000;
    while (!screen.image?.complete && performance.now()<end) await new Promise(r=>setTimeout(r,20));
    return { result, width:screen.image?.naturalWidth, error:renderer.getContext().getError() };
  } finally {
    renderer.setRenderTarget(null);
    material.dispose();
    target.dispose();
    viewer.dispose();
  }
}
