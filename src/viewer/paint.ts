import * as THREE from "three";
import type { AirframeId } from "../sim/airframes";
import { liveryFor } from "../sim/liveries";

interface Paint {
  texture: THREE.Texture;
  materials: Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>;
}

/** The mesh, its UVs and the metal/glass finish are shared by every livery.
 * Only the painted material and its colour map belong to the new scheme. */
export function applyPaint(model: THREE.Object3D, paint: Paint) {
  const { texture, materials } = paint;
  model.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const source = part.material;
    if (!(source instanceof THREE.MeshStandardMaterial) || !source.map || !/airframe paint/i.test(source.name)) return;
    let material = materials.get(source);
    if (!material) {
      material = source.clone();
      // Three omits shader callbacks from Material.copy.
      material.onBeforeCompile = source.onBeforeCompile;
      material.customProgramCacheKey = source.customProgramCacheKey;
      texture.colorSpace = source.map.colorSpace;
      texture.anisotropy = source.map.anisotropy;
      texture.wrapS = source.map.wrapS;
      texture.wrapT = source.map.wrapT;
      texture.flipY = false;
      material.map = texture;
      materials.set(source, material);
    }
    part.material = material;
  });
}

/** A 2048² map occupies about 21 MiB with mipmaps, even when the download
 * is small. Retain the schemes in use and at most two recent choices. */
export class PaintLibrary {
  private readonly entries = new Map<string, (Paint & { key: string }) | undefined>();
  private readonly loader = new THREE.TextureLoader();

  constructor(private readonly invalidate: () => void) {}

  get(jet: AirframeId, requested?: string) {
    if (!requested) return;
    const { id } = liveryFor(jet, requested);
    if (!id) return;
    const key = jet + "/" + id;
    if (this.entries.has(key)) return this.entries.get(key);
    this.entries.set(key, undefined);
    void this.loader.loadAsync("/liveries/" + key + ".webp").then(texture => {
      if (!this.entries.has(key)) {
        texture.dispose();
        return;
      }
      this.entries.set(key, { key, texture, materials: new Map() });
      this.invalidate();
    }, () => {
      // Leave the embedded scheme visible. Never retry a failed URL every frame.
    });
  }

  prune(mounted: Map<string, THREE.Object3D>) {
    if (this.entries.size <= 2) return;
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= 2) break;
      if (!entry) continue;
      let used = false;
      for (const mesh of mounted.values()) if (mesh.userData["paint"] === key) used = true;
      if (used) continue;
      for (const material of entry.materials.values()) material.dispose();
      entry.texture.dispose();
      this.entries.delete(key);
    }
  }

  dispose(materials: Set<THREE.Material>, textures: Set<THREE.Texture>) {
    for (const entry of this.entries.values()) {
      if (!entry) continue;
      textures.add(entry.texture);
      for (const material of entry.materials.values()) materials.add(material);
    }
    this.entries.clear();
  }
}
