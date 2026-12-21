import { describe, expect, it, vi } from "vitest";
import * as T from "three";
import { AIRFRAME_IDS } from "../src/sim/airframes";
import { BASE } from "../src/sim/airfield";
import { SUN_DIRECTION } from "../src/viewer/clouds";
import { AircraftShadow, sunProjection } from "../src/viewer/aircraft-shadow";
import { mountSpeedbrake } from "../src/viewer/speedbrake";
import { AIRBRAKE_TICKS } from "../src/sim/runway";
import { aircraftModel } from "./aircraftModel";

describe("aircraft shadow", () => {
  it("maps a caster and any receiver along the light ray to the same texel", () => {
    const projection = sunProjection();
    for (const p of [new T.Vector3(1,4,-9), new T.Vector3(-7,-2,1), new T.Vector3()]) {
      const caster = p.clone().applyMatrix4(projection);
      for (const distance of [0,.1,3.7,130,245]) {
        const ground = p.clone().addScaledVector(SUN_DIRECTION,-distance).applyMatrix4(projection);
        expect(ground.x).toBeCloseTo(caster.x,12);
        expect(ground.y).toBeCloseTo(caster.y,12);
      }
    }
  });

  for (const id of AIRFRAME_IDS) it(id + " stays inside the mask at every attitude", async () => {
    // Rotation preserves the radius of each vertex. The norm of each
    // projection row bounds its coordinate for all quaternions.
    const jet = await aircraftModel(id);
    mountSpeedbrake(jet,id)?.(AIRBRAKE_TICKS);
    jet.updateWorldMatrix(true,true);
    const m = sunProjection().elements;
    const scale = Math.max(...[0,1,2].map(i=>Math.hypot(m[i]!,m[i+4]!,m[i+8]!)));
    const v = new T.Vector3();
    let r = 0;
    jet.traverseVisible(node=>{
      if (!(node instanceof T.Mesh)) return;
      const position = node.geometry.getAttribute("position");
      for (let i=0;i<position.count;i++) {
        r = Math.max(r,v.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld).length());
      }
    });
    expect(r).toBeGreaterThan(6);
    expect(r*scale).toBeLessThan(.96);
  });

  it("shares the ground and aircraft pass and skips distant, hidden or unchanged poses", async () => {
    const terrain = new T.ShaderMaterial();
    const shadow = new AircraftShadow(terrain);
    const jet = await aircraftModel("f15c");
    const panel = mountSpeedbrake(jet,"f15c")!;
    const renderer = {getRenderTarget:()=>null, setRenderTarget:vi.fn(), render:vi.fn()};
    const draw = (distance: number) => shadow.update(renderer as unknown as T.WebGLRenderer, jet,
      jet.position.clone().add(new T.Vector3(0,0,distance)));
    jet.position.set(BASE.x,6500,BASE.z);
    draw(500);
    expect(renderer.render).not.toHaveBeenCalled();
    draw(30);
    expect(shadow.nearJet.w).toBe(1);
    expect(terrain.uniforms["caster"]!.value.w).toBe(0);
    jet.position.add(new T.Vector3(7000,1200,2300));
    draw(90);
    expect(shadow.nearJet.w).toBeGreaterThan(0);
    expect(shadow.nearJet.w).toBeLessThan(1);
    expect(shadow.nearJet.z).toBe(jet.position.z);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    jet.visible = false;
    panel(AIRBRAKE_TICKS);
    draw(1);
    expect(shadow.nearJet.w).toBe(0);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    // The hidden (cockpit) view still needs the new brake outline below.
    jet.position.set(BASE.x,BASE.height+2,BASE.z);
    draw(1);
    expect(terrain.uniforms["caster"]!.value.w).toBe(1);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    jet.visible = true;
    draw(30);
    expect(shadow.nearJet.w).toBe(1);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    panel(0);
    draw(30);
    expect(renderer.render).toHaveBeenCalledTimes(3);
    shadow.dispose();
    terrain.dispose();
  });

  it("does not redraw for wheel spin alone but keeps steering and suspension", () => {
    const terrain = new T.ShaderMaterial();
    const shadow = new AircraftShadow(terrain);
    const jet = new T.Group();
    const wheel = new T.Mesh(new T.CylinderGeometry(.4,.4,.22,24).rotateZ(Math.PI/2),new T.MeshBasicMaterial());
    wheel.name = "tyre";
    jet.add(wheel);
    jet.position.set(BASE.x,BASE.height+2,BASE.z);
    const render = vi.fn();
    const renderer = {getRenderTarget:()=>null, setRenderTarget:vi.fn(),render} as unknown as T.WebGLRenderer;
    for (let i=0;i<180;i++) {
      wheel.rotation.set(i/6,0,0,"YXZ");
      jet.position.z -= .2;
      shadow.update(renderer,jet);
    }
    expect(render).toHaveBeenCalledTimes(1);
    wheel.rotation.y = .2;
    shadow.update(renderer,jet);
    wheel.position.y += .05;
    shadow.update(renderer,jet);
    expect(render).toHaveBeenCalledTimes(3);
    shadow.dispose();
    wheel.geometry.dispose();
    wheel.material.dispose();
    terrain.dispose();
  });

  it("tracks pose and visible parts, reuses translations and skips high flight", async () => {
    const terrain = new T.ShaderMaterial();
    const shadow = new AircraftShadow(terrain);
    const origin = terrain.uniforms["caster"]!.value;
    const jet = await aircraftModel("f15c");
    const brake = mountSpeedbrake(jet,"f15c")!;
    const skin = jet.children[0]!;
    const panel = jet.getObjectByName("Speedbrake")!;
    let passes = 0;
    const previous = new T.WebGLRenderTarget();
    const setRenderTarget = vi.fn();
    const renderer = { getRenderTarget:()=>previous, setRenderTarget,
      render(scene:T.Scene) {
        passes++;
        const visible:T.Mesh[] = [];
        jet.traverseVisible(node=>{ if (node instanceof T.Mesh) visible.push(node); });
        const mask = scene.children.filter(item=>item.visible) as T.Mesh[];
        expect(mask.length).toBe(visible.length);
        for (const [i,part] of mask.entries()) {
          const original = visible[i]!;
          const world = original.matrixWorld.clone();
          const pos = new T.Vector3().setFromMatrixPosition(world).sub(jet.position);
          expect(part.geometry).toBe(original.geometry);
          expect(part.matrixWorld.elements).toEqual(world.setPosition(pos).elements);
        }
      },
    } as unknown as T.WebGLRenderer;
    const draw = () => shadow.update(renderer,jet);
    jet.position.set(BASE.x,BASE.height+1,BASE.z);
    draw();
    expect(origin.w).toBe(1);
    expect(setRenderTarget).toHaveBeenLastCalledWith(previous);
    draw();
    jet.position.z += 20;
    draw();
    expect(origin.z).toBe(jet.position.z);
    expect(passes).toBe(1);
    brake(AIRBRAKE_TICKS);
    draw();
    expect(passes).toBe(2);
    jet.rotation.z = .36;
    draw();
    expect(passes).toBe(3);
    skin.visible = false;
    draw();
    expect(passes).toBe(4);
    expect(panel.parent).toBeTruthy();
    expect(skin.parent).toBe(jet);
    jet.position.y = BASE.height+110;
    draw();
    expect(origin.w).toBeCloseTo(.5);
    jet.position.y += 500;
    jet.rotation.z = 1;
    draw();
    expect(origin.w).toBe(0);
    expect(passes).toBe(4);
    jet.position.y = BASE.height+3;
    draw();
    shadow.invalidate();
    draw();
    expect(passes).toBe(6);
    shadow.update(renderer);
    expect(origin.w).toBe(0);
    shadow.dispose();
    terrain.dispose();
    previous.dispose();
  });
});
