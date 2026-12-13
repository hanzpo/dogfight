import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { fromModel, type Airframe, type BodyPoint } from "../sim/airframes";
import { STORES, type StoreId } from "../sim/weapons/catalog";
import { mountStack, placeStore } from "../sim/weapons/mounts";
import { hardpoint, hardpointPosition } from "../sim/weapons/hardpoints";

export interface ViewerStation {
  station: string;
  store: StoreId;
  count: number;
  /** Per slot on the rack: still there. */
  loaded: boolean[];
  /** Jettisoned: its stores fall away rather than vanish. */
  dropped?: boolean;
}

/** Rocket pods stay on the jet when empty; everything else leaves its slot. */
export function viewerStations(inventory: ReadonlyArray<{ station: string; store: StoreId; count: number; remaining: number; jettisoned?: boolean }> | undefined): ViewerStation[] | undefined {
  if (!inventory?.length) return undefined;
  return inventory.map((entry) => ({
    station: entry.station,
    store: entry.store,
    count: entry.count,
    loaded: Array.from({ length: entry.count }, (_, i) =>
      !entry.jettisoned && (STORES[entry.store].kind === "rockets" || i >= entry.count - entry.remaining)),
    ...(entry.jettisoned ? { dropped: true } : {}),
  }));
}

const FALLBACK = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.6, metalness: 0.2, flatShading: true });

function fallbackStore(id: StoreId): THREE.Object3D {
  const entry = STORES[id];
  const body = new THREE.CylinderGeometry(entry.diameterM / 2, entry.diameterM / 2, entry.lengthM, 12).rotateX(Math.PI / 2);
  return new THREE.Mesh(body, FALLBACK);
}

/** Store and mount models, loaded once and shared by every jet. */
export class StoreModels {
  private readonly templates = new Map<string, THREE.Object3D>();
  private readonly pending = new Set<string>();
  private readonly failed = new Set<string>();
  version = 0;

  constructor(private readonly prepare: (model: THREE.Object3D) => void = () => {}) {}

  private load(path: string) {
    if (this.templates.has(path) || this.pending.has(path) || this.failed.has(path)) return;
    this.pending.add(path);
    new GLTFLoader().loadAsync(path).then((gltf) => {
      gltf.scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      this.prepare(gltf.scene);
      this.templates.set(path, gltf.scene);
    }, () => this.failed.add(path)).finally(() => {
      this.pending.delete(path);
      this.version++;
    });
  }

  /** The model, or undefined while it loads. A file that will not load gives a plain stand-in. */
  part(kind: "stores" | "mounts", id: string): THREE.Object3D | undefined {
    const path = kind === "stores" ? `/stores/${id}.glb` : `/stores/mounts/${id}.glb`;
    const template = this.templates.get(path);
    if (template) return template.clone(true);
    this.load(path);
    if (!this.failed.has(path)) return undefined;
    return kind === "stores" ? fallbackStore(id as StoreId) : new THREE.Group();
  }

  dispose() {
    for (const template of this.templates.values()) {
      template.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) material.dispose();
        }
      });
    }
    this.templates.clear();
  }
}

/** A point in body axes (right, up, nose) as a point in model space, where +x is left. */
function modelPoint([right, up, nose]: BodyPoint): THREE.Vector3 {
  return new THREE.Vector3(-right, up, nose);
}

interface Hung {
  station: string;
  side: "left" | "right" | "centre";
  group: THREE.Group;
  stores: THREE.Object3D[];
}

/**
 * Hangs each loaded station's pylon, launcher or rack and stores on the jet,
 * and returns an update that hides stores as they go and everything on a
 * wing that has come off. Parts appear once their models have loaded.
 */
export function mountStations(mesh: THREE.Object3D, frame: Airframe, models: StoreModels) {
  let hung: Hung[] | undefined;
  let key = "";

  const build = (stations: readonly ViewerStation[]): Hung[] | undefined => {
    const parts: Hung[] = [];
    for (const entry of stations) {
      const stack = mountStack(frame.id, entry.station, entry.store, entry.count);
      const group = new THREE.Group();
      group.name = `station-${entry.station}`;
      const pieces: Array<[THREE.Object3D | undefined, BodyPoint]> = [];
      const fit = stack.carriage;
      if (fit.pylon) pieces.push([models.part("mounts", fit.pylon), stack.top]);
      if (fit.launcher) pieces.push([models.part("mounts", fit.launcher), stack.foot]);
      if (fit.rack && fit.rack !== "single") pieces.push([models.part("mounts", fit.rack), stack.foot]);
      const stores: THREE.Object3D[] = [];
      for (let index = 0; index < entry.count; index++) {
        const placed = placeStore(stack, entry.store, index);
        const model = models.part("stores", entry.store);
        if (!model) return undefined;
        model.position.copy(modelPoint(fromModel(frame, placed.centre)));
        model.rotation.z = -(placed.rollDeg * Math.PI) / 180;
        stores.push(model);
        group.add(model);
      }
      for (const [model, at] of pieces) {
        if (!model) return undefined;
        model.position.copy(modelPoint(fromModel(frame, at)));
        model.rotation.z = -(stack.rollDeg * Math.PI) / 180;
        group.add(model);
      }
      const right = stack.top[0];
      parts.push({ station: entry.station, side: Math.abs(right) < 0.3 ? "centre" : right < 0 ? "left" : "right", group, stores });
    }
    const loaded = new Set(stations.map((entry) => entry.station));
    for (const entry of stations) {
      const host = hardpoint(frame.id, entry.station)?.host;
      const pylon = host && hardpoint(frame.id, host)?.pylon;
      if (!host || !pylon || loaded.has(host)) continue;
      loaded.add(host);
      const model = models.part("mounts", pylon);
      if (!model) return undefined;
      const top = hardpointPosition(frame.id, host);
      model.position.copy(modelPoint(fromModel(frame, top)));
      const group = new THREE.Group();
      group.name = `station-${host}`;
      group.add(model);
      parts.push({ station: host, side: top[0] < 0 ? "left" : "right", group, stores: [] });
    }
    for (const part of parts) mesh.add(part.group);
    return parts;
  };

  return (
    stations: readonly ViewerStation[] | undefined,
    separated?: { has(side: "left" | "right"): boolean },
    onDrop?: (store: THREE.Object3D) => void,
  ) => {
    const next = stations?.map((entry) => `${entry.station}:${entry.store}:${entry.count}`).join(",") ?? "";
    if (next !== key) {
      for (const part of hung ?? []) mesh.remove(part.group);
      hung = undefined;
      key = next;
    }
    if (!stations?.length) return false;
    const built = !hung;
    hung ??= build(stations);
    if (!hung) return true;
    for (const part of hung) {
      const entry = stations.find((station) => station.station === part.station);
      part.group.visible = part.side === "centre" || !separated?.has(part.side);
      part.stores.forEach((store, index) => {
        const loaded = entry?.loaded[index] ?? false;
        if (!built && store.visible && !loaded && entry?.dropped && part.group.visible) onDrop?.(store);
        store.visible = loaded;
      });
    }
    return true;
  };
}
