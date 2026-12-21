import * as T from "three";
import type { GameRenderer } from "./rho";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CarrierState } from "../sim/carrier-gear";
import { CarrierDeck, shipTrack } from "../sim/carrier-motion";
import { DeckShade } from "./carrier-deck";
import { Deflector } from "./carrier-deflector";
import { DeckEquipment } from "./carrier-equipment";

/** Load only inside visual range. Shore flights don't have to download
 * the ship to taxi, and neither asset delays physical deck contact. */
export class Carrier extends T.Group {
  private readonly shade = new DeckShade();
  private readonly gear = new DeckEquipment();
  private readonly surface: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  private shield?: Deflector;
  private loading = false;
  private deck?: CarrierDeck;

  constructor(private readonly invalidate:()=>void, private readonly signal:AbortSignal) {
    super();
    this.name = "Kestrel";
    this.surface = this.shade.surface();
    this.surface.name = "Flight deck";
    this.add(this.surface,this.gear);
    this.visible = false;
  }

  private load(renderer:GameRenderer) {
    this.loading = true;
    const anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const paint = new T.TextureLoader().load("/models/kestrel-deck.webp", map => {
      if (this.signal.aborted) return map.dispose();
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = anisotropy;
      const deck = this.surface.material;
      deck.color.set(0xffffff);
      deck.map = map;
      deck.needsUpdate = true;
      this.invalidate();
    });
    new GLTFLoader().load("/models/kestrel.glb", ({scene}) => {
      if (this.signal.aborted) return;
      scene.traverse(part => {
        if (part instanceof T.Mesh && part.material.map) part.material.map.anisotropy = anisotropy;
      });
      // A cached copy of the original shell has no moving prototypes.
      if (scene.getObjectByName("Deflector")) {
        this.shield = new Deflector(scene,paint);
        this.gear.add(this.shield);
      }
      this.add(scene);
      this.invalidate();
    });
  }

  heightAt(x:number,z:number) {
    return this.deck?.heightAt(x,z);
  }

  update(renderer:GameRenderer, state:CarrierState | undefined, time:number, player?:T.Object3D) {
    const track = shipTrack(time);
    const p = player?.position;
    const range = p ? Math.hypot(track.x-p.x,track.z-p.z) : Infinity;
    this.visible = !!state && range < 20000;
    if (!state || !this.visible) {
      this.deck = undefined;
      return;
    }
    if (!this.loading) this.load(renderer);
    this.deck = new CarrierDeck(time,track);
    this.position.copy(this.deck.origin);
    this.quaternion.copy(this.deck.orientation);
    this.gear.visible = range < 4000;
    if (this.gear.visible) {
      this.gear.update(state,this.deck,player);
      this.shield?.update(state);
      this.shade.update(this.deck.inverse,this.shield);
    }
  }

  dispose() {
    this.surface.material.map?.dispose();
    this.surface.material.dispose();
  }
}
