// Inspect the actual terrain program from overhead, with an exact integer
// number of pixels per metre and a diagnostic output for material coverage.
import * as T from "three";
import { DogfightViewer } from "../../src/viewer/index.ts";
import { BASE, paved } from "../../src/sim/airfield.ts";

export function pavementCheck() {
  const viewer = new DogfightViewer(document.body, true);
  const { ground, renderer, scene } = viewer;
  const terrain = ground.terrain;
  for (const obj of scene.children) obj.visible = obj.material === terrain;
  terrain.fragmentShader = terrain.fragmentShader
    .replace("float paintDelta", "float airfieldCover=0.; float paintDelta")
    .replace("if (runway > 0.)", "airfieldCover=max(hardstand,runway); if (runway > 0.)")
    .replace(/}\s*$/, `
    gl_FragColor = vec4(max(airfieldCover, seal), colour.r, colour.b, 1.);
  }`);
  const target = new T.WebGLRenderTarget(1, 1);
  renderer.setClearColor(0,0);
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,300);
  camera.layers.mask = viewer.camera.layers.mask;
  camera.up.set(0,0,-1);
  const sample = (cx,cz,w,h,ppm=1) => {
    target.setSize(w,h);
    camera.left = -w/(ppm*2); camera.right = -camera.left;
    camera.bottom = -h/(ppm*2); camera.top = -camera.bottom;
    camera.position.set(cx,BASE.height+100,cz);
    camera.lookAt(cx,BASE.height,cz);
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    const data = new Uint8Array(w*h*4);
    renderer.readRenderTargetPixels(target,0,0,w,h,data);
    return data;
  };
  let missing = 0, mismatch = 0, points = 0, paint = 0, wrong = 0;
  const atlas = ground.terrain.uniforms.holdLetters.value.image;
  try {
    for (const side of [-1,1]) {
      const w=332,h=1500;
      const data = sample(BASE.x+106,BASE.z+side*h/2,w,h);
      for(let row=0;row<h;row++) for(let col=0;col<w;col++) {
        const i=4*(row*w+col);
        const x=BASE.x+106+col+.5-w/2;
        const z=BASE.z+(side+1)*h/2-row-.5;
        if (!data[i+3]) ++missing;
        if ((data[i]>=128) !== paved(x,z)) ++mismatch;
        ++points;
      }
      // Compare all four inscriptions against the original letter outlines
      // in the local east-to-west taxiing view. Ignore fractional edge pixels.
      for (const offset of [-6.48,6.48]) {
        const pixels=sample(BASE.x+98.5,BASE.z+side*1300+offset,138,316,32);
        for(let y=0;y<316;y++) for(let x=0;x<138;x++){
          const u=.5+(y+.5-158)/(9.48*32), v=.5-(x+.5-69)/(4.14*32);
          if (u<.03||u>.97||v<.03||v>.97) continue;
          const expected=atlas.data[Math.floor(v*atlas.height)*atlas.width+Math.floor(u*atlas.width)];
          if(expected>12 && expected<243) continue;
          const blue = pixels[(y*138+x)*4+2];
          if ((expected>127) !== (blue>74)) ++wrong;
          ++paint;
        }
      }
    }
    return { missing, mismatch, points, paint, wrong, error: renderer.getContext().getError() };
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
    viewer.dispose();
  }
}
