import { Matrix4, Mesh, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { frameHangar, hangarFov, hangarHeading, hangarPosition, hangarPixelRatio, hangarViewport } from "../src/viewer/hangar";
import { FIT, inspect } from "../src/viewer/hangar-controls";
import { aircraftModel } from "./aircraftModel";

describe("hangar camera", () => {
  it("keeps the preview on the map and its nose tangent to the path over a full day", () => {
    let error = 0, drift = 0, radius = 0;
    const p = new Vector3();
    const velocity = new Vector3();
    for (let second = 0; second <= 86400; second += 5) {
      p.fromArray(hangarPosition(second));
      radius = Math.max(radius, Math.hypot(p.x, p.z));
      velocity.fromArray(hangarPosition(second + .01))
        .sub(p.fromArray(hangarPosition(second - .01))).multiplyScalar(50);
      const yaw = hangarHeading(second);
      drift = Math.max(drift, Math.abs(velocity.length() - 150));
      error = Math.max(error, Math.abs(velocity.x * Math.cos(yaw) - velocity.z * Math.sin(yaw)));
    }
    expect(radius).toBeLessThan(18000);
    expect(drift).toBeLessThan(.00001);
    expect(error).toBeLessThan(.00001);
  });

  it("bounds the horizontal aperture across portrait, landscape and ultrawide layouts", () => {
    for (const width of [320, 390, 844, 1366, 2560, 5120]) {
      for (const height of [300, 390, 720, 1024, 1366]) {
        const vertical = hangarFov(width, height);
        const horizontal = Math.atan(Math.tan(vertical * Math.PI / 360) * width / height) * 360 / Math.PI;
        expect(vertical).toBeGreaterThan(0);
        expect(vertical).toBeLessThanOrEqual(42);
        expect(horizontal).toBeLessThanOrEqual(19.00001);
        if (vertical < 42) expect(horizontal).toBeCloseTo(19, 8);
      }
    }
  });

  it("preserves the full-screen rays while rendering just the showroom", () => {
    for (const [width, height, left, top, w, h, cx, cy] of [
      [844,390,0,50,532,340,278,196], [390,844,0,50,390,609,195,343],
      [1280,720,0,54,1280,436,807,218], [1024,768,46,80,950,538,680,250],
    ] as const) {
      const full = new PerspectiveCamera(hangarFov(w, height), width/height, .3, 400000);
      full.setViewOffset(width, height, width/2-left-cx, height/2-top-cy, width, height);
      const crop = full.clone();
      hangarViewport(crop, w, h, height, cx, cy);
      for (const x of [0, w/2, cx, w]) for (const y of [0, h/2, cy, h]) {
        const a = new Vector3((x+left)*2/width-1, 1-(y+top)*2/height, 0).unproject(full);
        const b = new Vector3(x*2/w-1, 1-y*2/h, 0).unproject(crop);
        expect(a.distanceTo(b)).toBeLessThan(1e-9);
      }
    }
  });

  it("keeps small previews crisp while bounding the adaptive resolution floor", () => {
    for (const w of [320,390,532,1024,1280,3840]) for (const h of [218,340,609,2160]) {
      expect(hangarPixelRatio(w,h,1.5)).toBe(1.5);
      const scale = hangarPixelRatio(w,h,.5);
      expect(scale).toBeGreaterThanOrEqual(.5);
      expect(scale * scale * w * h).toBeLessThanOrEqual(Math.max(320001, w*h/4));
      if (w*h <= 320000) expect(scale).toBe(1);
    }
  });

  it.each(AIRFRAME_IDS)("keeps all %s vertices in the stage throughout an orbit", async id => {
    const jet = await aircraftModel(id);
    const point = new Vector3();
    const modelView = new Matrix4();
    for (const [width, height, x, y, w, h] of [
      [390,844,13,126,364,533], [844,390,24,102,508,288],
      [568,320,19,102,313,218], [1280,720,384,54,845,436], [2388,900,716,72,1588,564],
    ] as const) {
      const camera = new PerspectiveCamera(hangarFov(w, height), width / height, .3, 400000);
      camera.setViewOffset(width, height, (width-w)/2-x, (height-h)/2-y, width, height);
      for (let i = 0; i < 20; i++) {
        const time = i * 91;
        const heading = hangarHeading(time);
        jet.position.fromArray(hangarPosition(time));
        jet.rotation.set(.015 + .009 * Math.sin(time * .46), heading, -.28 + .035 * Math.sin(time * .32), "YXZ");
        jet.updateMatrixWorld(true);
        // Include the end-on views and slightly off-axis nose and tail.
        const yaw = i < 16 ? i * Math.PI / 8 : [0, .1, Math.PI, Math.PI + .1][i - 16]!;
        camera.rotation.set(i < 16 ? [.38, -.165, -1.05, -.62][i%4]! : 0, heading + yaw, 0, "YXZ");
        frameHangar(camera, jet, w, h, height);
        camera.updateMatrixWorld();
        let nearest = Infinity, farthest = 0;
        let maxX = 0, maxY = 0, maxZ = 0;
        jet.traverse(node => {
          if (!(node instanceof Mesh)) return;
          modelView.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld);
          const positions = node.geometry.getAttribute("position");
          for (let j = 0; j < positions.count; ++j) {
            point.fromBufferAttribute(positions, j).applyMatrix4(modelView);
            nearest = Math.min(nearest, -point.z);
            farthest = Math.max(farthest, -point.z);
            point.applyMatrix4(camera.projectionMatrix);
            maxX = Math.max(maxX, Math.abs((point.x + 1) * width / 2 - x - w/2) / (w/2));
            maxY = Math.max(maxY, Math.abs((1 - point.y) * height / 2 - y - h/2) / (h/2));
            maxZ = Math.max(maxZ, Math.abs(point.z));
          }
        });
        expect(maxX).toBeLessThanOrEqual(.92001);
        expect(maxY).toBeLessThanOrEqual(.86001);
        expect(maxZ).toBeLessThan(1);
        // At a fixed focal length, magnification is inversely proportional
        // to eye-space depth. Include every vertex of the actual GLB.
        expect(nearest).toBeGreaterThan(camera.near);
        expect(farthest / nearest).toBeLessThan(2);
        // Also reject a camera so far back that the plane is a tiny speck.
        expect(Math.max(maxX, maxY)).toBeGreaterThan(.85999);
      }
    }
  });
});

describe("inspecting an aircraft", () => {
  it("keeps the pointed detail under the moving pinch centre up to the zoom limit", () => {
    for (const x of [-.26, 0, .26]) for (const y of [-.21, 0, .21]) {
      for (const zoom of [1.4, 2, 3.5, 12]) {
        const first = inspect(FIT, zoom, {x, y}, {x: x + .06, y: y - .04});
        expect(first.zoom).toBe(Math.min(3.5, zoom));
        expect(x * first.zoom + first.x).toBeCloseTo(x + .06, 10);
        expect(y * first.zoom + first.y).toBeCloseTo(y - .04, 10);
        expect(inspect(first, .1, {x, y})).toEqual(FIT);
      }
    }
  });

  it.each(AIRFRAME_IDS)("keeps a %s detail visible at the four corners without moving the camera", async id => {
    const jet = await aircraftModel(id);
    const p = new Vector3(), projection = new Matrix4(), clip = new Matrix4();
    const yaw = [0, 1.57, 2.618, 5.22];
    for (const [width, height, w, h, x, y] of [[390, 844, 364, 533, 195, 354], [844, 390, 508, 288, 268, 223]] as const) {
      const camera = new PerspectiveCamera(hangarFov(w, height), width / height, .3, 400000);
      hangarViewport(camera, width, height, height, x, y);
      const base = { offsetX: camera.view!.offsetX, offsetY: camera.view!.offsetY };
      for (const bearing of yaw) {
        camera.rotation.set(-.06, bearing, 0, "YXZ");
        frameHangar(camera, jet, w, h, height);
        const position = camera.position.clone();
        const original = camera.projectionMatrix.clone();
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          const view = inspect(FIT, 4, {x: dx, y: dy});
          frameHangar(camera, jet, w, h, height, { ...base, view });
          camera.updateMatrixWorld();
          expect(camera.position.distanceTo(position)).toBeLessThan(1e-7);
          expect(camera.zoom).toBe(3.5);
          expect(camera.view!.offsetX).toBeCloseTo(base.offsetX - view.x*w,6);
          expect(camera.view!.offsetY).toBeCloseTo(base.offsetY - view.y*h,6);
          projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
          let visible = false;
          jet.traverse(part => {
            if (visible || !(part instanceof Mesh)) return;
            const positions = part.geometry.getAttribute("position");
            clip.multiplyMatrices(projection, part.matrixWorld);
            for (let i=0; i<positions.count; ++i) {
              p.fromBufferAttribute(positions,i).applyMatrix4(clip);
              if (Math.abs((1+p.x)*width/2-x)<w*.271 && Math.abs((1-p.y)*height/2-y)<h*.271) {
                visible = true;
                break;
              }
            }
          });
          expect(visible).toBe(true);
        }
        frameHangar(camera, jet, w, h, height, { ...base, view: FIT });
        expect(camera.projectionMatrix.equals(original)).toBe(true);
      }
    }
  });
});
