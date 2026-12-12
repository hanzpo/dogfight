import { describe, expect, it } from "vitest";
import { Box3, BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { AIRFRAME_IDS, airframe } from "../src/sim/airframes";
import { CameraDirector, mountCameraTarget } from "../src/viewer/cameras";
import { mountSpeedbrake } from "../src/viewer/speedbrake";
import { mountFlightSurfaces } from "../src/viewer/flight-surfaces";
import { AIRBRAKE_TICKS } from "../src/sim/runway";
import type { ViewerAircraft } from "../src/viewer/types";
import { aircraftModel } from "./aircraftModel";

describe("chase view across displays", () => {
  it.each(AIRFRAME_IDS)("anchors the %s view to the same point throughout a manoeuvre", async id => {
    const jet = await aircraftModel(id);
    const home = new Box3().setFromObject(jet).getCenter(new Vector3());
    const target = mountCameraTarget(jet);
    const brake = mountSpeedbrake(jet,id);
    const pose = mountFlightSurfaces(jet, airframe(id));
    const accessory = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    accessory.visible = false;
    accessory.position.set(0, -8, 0);
    jet.add(accessory);
    for (let i = 0; i <= 96; ++i) {
      const t = i * Math.PI / 48;
      jet.rotation.set(t, t * 2, t * 3);
      jet.position.set(4700 + i, 2000 - i, i * 12);
      brake?.(Math.round(AIRBRAKE_TICKS * i / 96));
      pose?.({ pitch: Math.cos(3 * t), roll: Math.sin(2 * t), yaw: Math.sin(t) });
      accessory.visible = !!(i % 2);
      accessory.position.y += .2;
      const local = target().clone().sub(jet.position).applyQuaternion(jet.quaternion.clone().invert());
      expect(local.distanceTo(home)).toBeLessThan(1e-9);
    }
    accessory.geometry.dispose();
    accessory.material.dispose();
  });

  it.each(AIRFRAME_IDS)("keeps the %s visible with room around the wings", async airframe => {
    const jet = await aircraftModel(airframe);
    jet.position.y = 2400;
    const target = mountCameraTarget(jet);
    const centre = target().clone();
    const aircraft: ViewerAircraft = {
      id: "blue-1", team: "blue", airframe, position: [0,2400,0], orientation: [0,0,0,1], alive: true,
    };
    for (const [width,height] of [
      [568,320], [667,375], [844,390], [932,430], [1050,600], [1280,720], [3440,1440],
      [1024,768], [768,1024], [390,844], [320,882],
    ] as const) {
      const camera = new PerspectiveCamera(55, width / height, .3, 400000);
      const director = new CameraDirector(camera, new OrbitControls(camera), () => 0);
      director.setView("chase");
      director.setViewport(width,height);
      director.update(aircraft,centre,undefined);
      const home = camera.position.clone();
      const point = new Vector3();
      const clip = new Matrix4();
      const bounds = () => {
        camera.updateMatrixWorld();
        const box = new Box3();
        jet.traverse(node => {
          if (!(node instanceof Mesh)) return;
          const positions = node.geometry.getAttribute("position");
          clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(node.matrixWorld);
          for (let i=0; i<positions.count; ++i) {
            point.fromBufferAttribute(positions,i).applyMatrix4(clip);
            box.expandByPoint(point);
          }
        });
        return box;
      };
      const box = bounds();
      const pixelSpan = (box.max.x - box.min.x) * width / 2;
      const shortSide = Math.min(width,height);
      // Use the exported mesh including the swept tips, not just nominal span.
      expect(pixelSpan).toBeGreaterThan(shortSide * .25);
      expect(pixelSpan).toBeLessThan(shortSide * .424);
      const limit = width >= height * 1.7 ? .206 : .424;
      expect(box.max.x).toBeLessThan(limit);
      expect(box.min.x).toBeGreaterThan(-limit);
      expect(box.min.y).toBeGreaterThan(-.44);
      expect(box.max.y).toBeLessThan(0);
      expect(camera.fov).toBe(55);
      for (const roll of [Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2, 0]) {
        jet.rotation.z = roll;
        const mid = target();
        director.update({...aircraft, orientation:jet.quaternion.toArray()},mid,undefined);
        const rolled = bounds();
        expect(Math.max(-rolled.min.x, rolled.max.x, -rolled.min.y, rolled.max.y)).toBeLessThan(.67);
      }
      director.zoomBy(.01);
      director.reset();
      director.update(aircraft,centre,undefined);
      expect(camera.position.distanceTo(centre)).toBeLessThan(home.distanceTo(centre));
      for (const [x,y] of [[0,0], [314,-87], [628,87], [-314,-30], [0,-700]] as const) {
        director.holdLook(false);
        director.holdLook(true,x,y);
        director.update(aircraft,centre,undefined);
        const near = bounds();
        expect(near.min.z).toBeGreaterThan(-1);
        expect(near.max.z).toBeLessThan(1);
      }
      expect(aircraft.position).toEqual([0,2400,0]);
      expect(aircraft.orientation).toEqual([0,0,0,1]);
    }
  });
});

it("resets zoom and temporary look without changing mode or flight state", () => {
  const jet: ViewerAircraft = {
    id: "blue-1", team: "blue", airframe: "f15c", position: [0,2400,0], orientation: [0,0,0,1], alive: true,
  };
  const camera = new PerspectiveCamera(55, 844/390, .3, 400000);
  const director = new CameraDirector(camera, new OrbitControls(camera), () => 0);
  const centre = new Vector3(...jet.position);
  const other = new Vector3(200,2600,550);
  director.setViewport(844,390);
  for (const mode of ["chase", "cockpit", "arena", "track", "free"] as const) {
    director.setView(mode);
    director.update(jet,centre,other);
    const before = camera.position.clone(), straight = camera.quaternion.clone();
    director.zoomBy(.46);
    director.holdLook(true,45,10);
    director.update(jet,centre,other);
    if (mode === "cockpit") expect(camera.fov).toBeLessThan(55);
    else expect(camera.position.distanceTo(before)).toBeGreaterThan(1);
    director.resetView();
    director.update(jet,centre,other);
    expect(camera.position.distanceTo(before)).toBeLessThan(1e-7);
    expect(camera.quaternion.angleTo(straight)).toBeLessThan(1e-6);
    expect(camera.fov).toBe(55);
    expect(director.mode).toBe(mode);
    expect(jet.position).toEqual([0,2400,0]);
  }
});
