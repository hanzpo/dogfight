import { CourseEffects } from "./course-effects";
import { copyItem } from "../sim/flight-items";
import { copyStores } from "../sim/loadout";
import { DamageTrail, leakSource } from "./damage-trail";
import { AdaptiveResolution, type FlightPixels } from "./resolution";
import { frameHangar, hangarFov, hangarHeading, hangarViewport, hangarPixelRatio, type HangarCrop } from "./hangar";
import { FIT, hangarControls } from "./hangar-controls";
import { batchRigid } from "./static-batch";
import { mountFlightSurfaces, type SurfacePose } from "./flight-surfaces";
import { mountSpeedbrake } from "./speedbrake";
import { mountGearDoors } from "./gear-doors";
import { exitRadius, mountNozzles } from "./nozzle";
import { AirframeSections } from "./fracture";
import { AirframeDamage } from "./airframe-damage";
import { condition, lossKind } from "../sim/damage";
import { Carrier } from "./carrier";
import { mountCarrierGear, type CarrierGearPose } from "./carrier-gear";
import { HOOK } from "../sim/carrier-layout";
import { Airfield } from "./airfield";
import { mountRemoteGear, poseRemoteGear } from "./remote";
import { apronShadow } from "./apron-shadow";
import { runwayMaps } from "./runway-paint";
import { fieldElevation, groundAt } from "../sim/airfield";
import { destination } from "../sim/sortie";
import { finishAircraft } from "./finish";
import { applyPaint, PaintLibrary } from "./paint";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { airframe, burnsTracer, fromModel, muzzleFor, type Airframe, type AirframeId } from "../sim/airframes";
import { Exhaust } from "./exhaust";
import { buildPlaceholder } from "./placeholder";
import { CloudRenderer, SCENERY, SUN_DIRECTION } from "./clouds";
import { AIM9_LENGTH_M, aim9Materials, createAim9 } from "./aim9";
import { mountStations, StoreModels, viewerStations } from "./stores";
import { storeOf, STORES, type StoreId } from "../sim/weapons/catalog";
import {
  TERRAIN_CHUNKS,
  TERRAIN_CHUNK_SEGMENTS,
  TERRAIN_EXTENT_M,
  terrainElevation,
  isWater,
  terrainHeight,
} from "../sim/terrain";
import { airBurstParts, blastSeed, cloudTexture, Craters, groundBlastParts, type BlastPart } from "./blast";
import { landscape } from "./landscape";
import { landGeometry } from "./terrain-geometry";
import { skyMaterial } from "./sky";
import { TRACER_TRAIL_SECONDS } from "../sim/tracer";
import { CameraDirector, mountCameraTarget } from "./cameras";
import type { ViewMode } from "./cameras";
import { DrivenVehicle } from "./drive";
import type { ViewerAircraft, ViewerBurst, ViewerSnapshot } from "./types";
import type { MatchState, SimEvent } from "../sim/types";

export type { ViewMode } from "./cameras";
export type { ViewerAircraft, ViewerBurst, ViewerMissile, ViewerSnapshot, ViewerTracer } from "./types";

export function extractAirframe(scene: THREE.Object3D): THREE.Object3D {
  const airframe = scene.getObjectByName("F16_Clean") ?? scene;
  for (const child of [...airframe.children]) {
    if (/^REF\b/i.test(child.name)) airframe.remove(child);
  }
  return airframe;
}

/**
 * What the viewer draws of a match. Effects come from `events` since
 * `sinceEventIndex`: the match's own, or, online, only the ones the room has
 * confirmed, since a prediction's events can be taken back.
 */
export function snapshotFromMatch(
  state: MatchState,
  sinceEventIndex = state.events.length,
  events: readonly SimEvent[] = state.events,
): ViewerSnapshot {
  const carrier = state.sortie?.carrier;
  const byId = new Map(state.aircraft.map((aircraft) => [aircraft.id, aircraft]));
  const impacts: Array<[number, number, number, number?]> = [];
  const fresh = events.slice(sinceEventIndex);
  for (const event of fresh) {
    if (event.type === "detonation" && event.position) {
      impacts.push([...event.position, event.radiusM ?? 10]);
      continue;
    }
    if (event.type !== "scene-impact" && event.type !== "hit" && event.type !== "kill" && event.type !== "ground-impact") continue;
    if (state.sortie && event.type === "ground-impact") continue;
    if (event.position) {
      impacts.push([...event.position]);
      continue;
    }
    const target = byId.get(event.targetId ?? event.actorId ?? "");
    if (target) impacts.push(target.position.toArray() as [number, number, number]);
  }
  return {
    time: state.time,
    sortie: state.sortie && {
      ...state.sortie,
      carrier: carrier && {
        ...carrier,
        shuttle:carrier.shuttle && {...carrier.shuttle},
        cable:carrier.cable && {...carrier.cable},
      },
      freeFlight: state.sortie.freeFlight && {...state.sortie.freeFlight},
      drive: state.sortie.drive && {...state.sortie.drive},
      compression: state.sortie.compression.slice(),
      rimSpeed: state.sortie.rimSpeed.slice(),
      wheelAngle: state.sortie.wheelAngle.slice(),
      items: state.sortie.items.map(copyItem),
      vehicles: state.sortie.vehicles.map(v => ({...v})),
      stores: copyStores(state.sortie.stores),
      particles: state.sortie.particles.map(copyItem),
    },
    aircraft: state.aircraft.map((aircraft) => ({
      id: aircraft.id,
      team: aircraft.team,
      position: aircraft.position.toArray() as [number, number, number],
      orientation: aircraft.orientation.toArray() as [number, number, number, number],
      airframe: aircraft.airframe,
      livery: aircraft.livery,
      alive: aircraft.alive,
      afterburner: aircraft.engine.afterburner,
      enginePower: aircraft.engine.power,
      ...(aircraft.alive && aircraft.roundsThisBurst > 0
        ? { muzzle: muzzleFor(airframe(aircraft.airframe), aircraft.ammo + 1) } : {}),
      integrity: aircraft.damage.integrity,
      fuelKg: aircraft.engine.fuelKg,
      condition: condition(aircraft.damage),
      loss: lossKind(aircraft),
      disabled: !aircraft.alive && aircraft.damage.pilotIncapacitated ? aircraft : undefined,
      velocity: aircraft.velocity.toArray(),
      angularVelocity: aircraft.angularVelocity.toArray(),
      airbrakeTicks: aircraft.airbrakeTicks,
      surfaces: {
        pitch: aircraft.flcs.pitch, roll: aircraft.flcs.roll, yaw: aircraft.flcs.yaw,
        flapFraction: aircraft.flcs.flapFraction,
        leadingEdgeRad: aircraft.flcs.leadingEdgeRad, aileronDroopRad: aircraft.flcs.aileronDroopRad,
        canardBrake: aircraft.flcs.canardBrake,
      },
      rails: railsLoaded(aircraft.stores.missileStations, aircraft.stores.missiles),
      stations: viewerStations(state.sortie && aircraft.id === state.aircraft[0]?.id ? state.sortie.stores.inventory : aircraft.stores.inventory),
    })),
    tracers: state.projectiles.filter((shot) => {
      const owner = state.aircraft.find((aircraft) => aircraft.id === shot.ownerId);
      return !owner || burnsTracer(airframe(owner.airframe).gun, shot.id, shot.age);
    }).slice(-MAX_TRACERS).map((shot) => {
      const speed = shot.velocity.length();
      const trail = Math.min(TRACER_TRAIL_SECONDS * speed, speed * shot.age);
      const direction = shot.velocity.clone().divideScalar(Math.max(speed, 1e-6));
      return {
        from: shot.position.clone().addScaledVector(direction, -trail).toArray() as [number, number, number],
        to: shot.position.toArray() as [number, number, number],
      };
    }),
    impacts,
    missiles: state.missiles.map((missile) => ({
      id: missile.id,
      kind: missile.kind,
      ...(missile.store ? { store: missile.store } : {}),
      position: missile.position.toArray() as [number, number, number],
      velocity: missile.velocity.toArray() as [number, number, number],
      motor: missile.motorRemainingS > 0,
    })),
    flares: state.flares.map((flare) => flare.position.toArray() as [number, number, number]),
    chaff: state.chaff.map((cloud) => cloud.position.toArray() as [number, number, number]),
    bursts: burstsFrom(fresh),
  };
}

/** In a sortie the camera frames an enemy only once one is close enough to matter. */
const SORTIE_FRAMING_M = 15_000;

function nearestBandit(aircraft: readonly ViewerAircraft[], follow: ViewerAircraft) {
  let best: ViewerAircraft | undefined;
  let range = SORTIE_FRAMING_M;
  for (const other of aircraft) {
    if (!other.alive || other.team === follow.team) continue;
    const distance = Math.hypot(...other.position.map((value, i) => value - follow.position[i]!) as [number, number, number]);
    if (distance < range) {
      range = distance;
      best = other;
    }
  }
  return best;
}

/** Rails are emptied in order, so the first ones fired are the first ones bare. */
export function railsLoaded(stations: number, remaining: number): boolean[] {
  return Array.from({ length: stations }, (_unused, rail) => rail >= stations - remaining);
}

/**
 * The model moved so its centre of gravity sits on the group's origin, which
 * is where the simulation's position is: the jet then turns about the point
 * it really turns about.
 */
export function aboutCentreOfGravity(frame: Airframe, model: THREE.Object3D): THREE.Group {
  const group = new THREE.Group();
  model.position.copy(modelPoint(frame.cg).negate());
  group.add(model);
  return group;
}

const PYLON_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.7, metalness: 0.2, flatShading: true });

/** A point in body axes (right, up, nose) as a point in model space, where +x is left. */
const ROCKET_MATERIALS = [
  new THREE.MeshStandardMaterial({ color: 0x9aa0a3, roughness: .55, metalness: .4 }),
  new THREE.MeshStandardMaterial({ color: 0x4b5340, roughness: .7 }),
];

/** One folding-fin rocket, nose along +z: a motor tube, a warhead and four fins. */
function rocketModel(store: StoreId): THREE.Object3D | undefined {
  const pod = STORES[store];
  if (pod.kind !== "rockets") return undefined;
  const radius = pod.rocket.diameterM / 2;
  const length = radius * 40;
  const group = new THREE.Group();
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length * .68, 10), ROCKET_MATERIALS[0]);
  motor.rotation.x = Math.PI / 2;
  motor.position.z = -length * .16;
  const warhead = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length * .2, 10), ROCKET_MATERIALS[1]);
  warhead.rotation.x = Math.PI / 2;
  warhead.position.z = length * .28;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(radius, length * .12, 10), ROCKET_MATERIALS[1]);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = length * .44;
  group.add(motor, warhead, nose);
  for (let i = 0; i < 2; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(radius * 5, radius * .15, length * .09), ROCKET_MATERIALS[0]);
    fin.rotation.z = Math.PI / 4 + i * Math.PI / 2;
    fin.position.z = -length * .46;
    group.add(fin);
  }
  return group;
}

function modelPoint([right, up, nose]: readonly [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(-right, up, nose);
}

// Keep references to the parts when cloning a jet. Looking them up by
// name every frame walks through the entire airframe and damaged skin.
export function mountWingDetails(mesh: THREE.Object3D, frame: Airframe, template: THREE.Object3D) {
  const parts = frame.rails.map((mount, i) => {
    const carried = template.clone(true);
    carried.name = `rail-${i}`;
    carried.position.copy(modelPoint(fromModel(frame, mount)));
    carried.visible = false;
    mesh.add(carried);
    let carrier: THREE.Mesh | undefined;
    if (frame.pylonHeightM) {
      const height = frame.pylonHeightM + 0.04;
      carrier = new THREE.Mesh(new THREE.BoxGeometry(0.08, height, 1.6), PYLON_MATERIAL);
      carrier.name = "carrier";
      carrier.position.copy(carried.position);
      carrier.position.y += 0.05 + height / 2;
      carrier.position.z += 0.1;
      carrier.visible = false;
      mesh.add(carrier);
    }
    const side: "left" | "right" = mount[0] < 0 ? "left" : "right";
    return { carried, carrier, side };
  });

  // The array length records which mounts were fitted at the start. An
  // empty array means clean wings. A false entry leaves its mount visible.
  return (rails: readonly boolean[] | undefined, separated?: { has(side: "left" | "right"): boolean }) => {
    for (let i = 0; i < parts.length; ++i) {
      const { carried, carrier, side } = parts[i]!;
      const fitted = i < (rails?.length ?? 0) && !separated?.has(side);
      if (carrier) carrier.visible = fitted;
      carried.visible = fitted && rails?.[i] === true;
    }
  };
}

export function burstsFrom(events: MatchState["events"]): ViewerBurst[] {
  const bursts: ViewerBurst[] = [];
  for (const event of events) {
    if (!event.position) continue;
    if (event.type === "missile-detonation") bursts.push({ position: event.position, time: event.time, kind: "warhead" });
    if (event.type === "missile-expired" && event.detail !== "hit the ground") {
      bursts.push({ position: event.position, time: event.time, kind: "self-destruct" });
    }
  }
  return bursts;
}

function makePuffTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.45, "rgba(255,255,255,0.55)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const MAX_TRACERS = 420;

function pinnedRenderScale(): number | undefined {
  if (typeof location === "undefined") return undefined;
  const raw = new URLSearchParams(location.search).get("render-scale");
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) && value > 0 && value <= 1 ? value : undefined;
}

/** Smoke is laid by distance, not by frame, so a slow frame rate leaves no gaps. */
const SMOKE_SPACING_M = 9;
const MAX_PUFFS_PER_FRAME = 240;
const FLARE_SMOKE_EVERY_S = 0.07;
/** Past this many live sprites a new puff is skipped rather than added. */
const MAX_EFFECTS = 2_400;
const DROP_SECONDS = 2.5;
const DROP_EJECT_MPS = 2;
const DROP_DRAG = 4e-4;
const DROP_PITCH_RAD_S = 0.35;

export class DogfightViewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.3, 400_000);
  readonly controls: OrbitControls;
  private readonly director: CameraDirector;
  private readonly clouds: CloudRenderer;
  private readonly ground: ReturnType<typeof landscape>;
  private preview = false;
  private stage?: HTMLElement;
  private reducedMotion?: MediaQueryList;
  private stageWidth = 0;
  private stageHeight = 0;
  private readonly crop: HangarCrop = { view: FIT, offsetX: 0, offsetY: 0 };
  private clearInspection?: () => void;
  private bearing = 1.02;
  private elevation = .165;
  private readonly dragEvents = new AbortController();
  private lastStill?: ViewerSnapshot;
  private readonly damage = new Map<string,AirframeDamage>();
  private readonly prepared = new Map<string,AirframeSections>();
  private aftermathClock?: { previous: number; elapsed: number };
  private readonly cameraTargets = new WeakMap<THREE.Object3D, ReturnType<typeof mountCameraTarget>>();
  private readonly wingDetails = new WeakMap<THREE.Object3D, ReturnType<typeof mountWingDetails>>();
  private readonly stationMounts = new WeakMap<THREE.Object3D, ReturnType<typeof mountStations>>();
  private readonly droppedStores: Array<{ mesh: THREE.Object3D; velocity: THREE.Vector3; time: number; born: number }> = [];
  private readonly storeModels = new StoreModels((model) => {
    model.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) {
        finishAircraft(object.material, this.clouds, this.ground.shadow);
      }
    });
    this.warm(model);
  });
  private storeModelVersion = 0;
  private readonly itemMeshes = new Map<number, THREE.Object3D>();
  private readonly surfaces = new WeakMap<THREE.Object3D, SurfacePose>();
  private readonly speedbrakes = new WeakMap<THREE.Object3D, (ticks: number) => void>();
  private readonly nozzles = new WeakMap<THREE.Object3D, (power: number) => void>();
  private readonly aircraftMeshes = new Map<string, THREE.Object3D>();
  private readonly tracerGeometry = new THREE.BufferGeometry();
  private readonly tracerPositions = new Float32Array(MAX_TRACERS * 6);
  private readonly tracerLines: THREE.LineSegments;
  private readonly effectGroup = new THREE.Group();
  private readonly course?: CourseEffects;
  private sky?: THREE.Mesh;
  private readonly plumes = new Map<string, Exhaust[]>();
  private readonly muzzleFlashes = new Map<string, THREE.Sprite>();
  private readonly effects: Array<{
    mesh: THREE.Sprite;
    born: number;
    life: number;
    grow: number;
    size: number;
    peak: number;
    rise?: number;
    hold?: number;
    fadeIn?: number;
    aspect?: number;
    from?: THREE.Color;
    to?: THREE.Color;
    cool?: number;
    start?: THREE.Vector3;
    velocity?: [number, number, number];
    gravity?: number;
    drag?: number;
  }> = [];
  private readonly craters = new Craters();
  private lastFrameTime = -Infinity;
  private lastImpactTime = -Infinity;
  private damageTrail?: DamageTrail;
  private lastSortieTime = 0;
  private readonly smokeFrom = new Map<number, { position: THREE.Vector3; time: number }>();
  private lastFlareSmokeTime = 0;
  private readonly missileMeshes: THREE.Group[] = [];
  private readonly flareSprites: THREE.Sprite[] = [];
  private readonly chaffSprites: THREE.Sprite[] = [];
  private readonly drawnBursts = new Set<string>();
  /** Loaded models, and placeholders for airframes that have none yet. */
  private readonly models = new Map<AirframeId, THREE.Object3D>();
  private readonly loading = new Set<AirframeId>();
  private readonly paints = new PaintLibrary(() => { this.lastStill = undefined; });
  private followId = "blue-1";
  private readonly tracerMaterial = new THREE.LineBasicMaterial({
    color: 0xffd06a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly puffTexture = makePuffTexture();
  private readonly aim9Materials = aim9Materials();
  private readonly aim9Template = batchRigid(createAim9(this.aim9Materials));
  private readonly missileFlameMaterial = new THREE.SpriteMaterial({
    map: this.puffTexture,
    color: 0xffc27a,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly flareMaterial = new THREE.SpriteMaterial({
    map: this.puffTexture,
    color: 0xfff1c9,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly missileSmokeMaterial = new THREE.SpriteMaterial({
    map: this.puffTexture,
    color: 0xe4e2de,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  private readonly sparkMaterial = new THREE.SpriteMaterial({
    map: this.puffTexture,
    color: 0xffb257,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly cloudTexture = cloudTexture();
  private readonly cloudMaterial = new THREE.SpriteMaterial({
    map: this.cloudTexture,
    transparent: true,
    depthWrite: false,
  });
  private readonly smokeMaterial = new THREE.SpriteMaterial({
    map: this.puffTexture,
    color: 0x6d6560,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  private readonly onResize = () => this.resize();
  private resizeObserver?: ResizeObserver;
  private resolution = new AdaptiveResolution();
  private flightPixels?: FlightPixels;
  private scenerySize?: THREE.Vector2;
  private readonly pinnedScale = pinnedRenderScale();
  private pixelRatioQuery?: MediaQueryList;

  private field?: Airfield;
  private driven?: DrivenVehicle;
  private ship?: Carrier;
  private readonly navalGear = new WeakMap<THREE.Object3D,CarrierGearPose>();
  private readonly floor = (x:number,z:number) =>
    this.ship?.heightAt(x,z) ?? (this.field ? groundAt(x,z) : terrainHeight(x,z));

  constructor(private readonly host: HTMLElement, sortie = false) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
      logarithmicDepthBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.info.autoReset = false;
    const paint = sortie ? runwayMaps() : undefined;
    this.clouds = new CloudRenderer(this.renderer, paint);
    this.ground = landscape(this.clouds.weather, paint);
    if (sortie) {
      this.field = new Airfield();
      this.field.add(this.driven = new DrivenVehicle());
      this.ship = new Carrier(this.ground.terrain, () => { this.lastStill = undefined; }, this.dragEvents.signal);
      this.field.add(this.ship);
      this.ground.structures.value = apronShadow(this.field.structures.geometry);
      this.scene.add(this.field);
    }
    host.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 240;
    this.controls.minPolarAngle = 0.08;
    this.controls.maxPolarAngle = Math.PI - 0.08;
    this.controls.rotateSpeed = 0.65;
    this.controls.enableZoom = false;
    this.director = new CameraDirector(this.camera, this.controls, this.floor);

    this.scene.fog = new THREE.FogExp2(0x9fbdd0, 0.0000195);
    this.scene.add(new THREE.HemisphereLight(0xdfefff, 0x6b5a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1d0, 3.0);
    sun.position.copy(SUN_DIRECTION);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0xadc6dc, 1.0));
    this.tracerGeometry.setAttribute("position", new THREE.BufferAttribute(this.tracerPositions, 3));
    this.tracerLines = new THREE.LineSegments(this.tracerGeometry, this.tracerMaterial);
    this.tracerLines.frustumCulled = false;
    this.scene.add(this.tracerLines);
    if (sortie) this.scene.add(this.course=new CourseEffects());
    this.scene.add(this.effectGroup);
    this.scene.add(this.craters);
    this.createSky();
    this.createTerrain();
    this.resize();
    this.primeEffects();
    this.warm(this.scene);
    addEventListener("resize", this.onResize);

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(host);
    }
    this.watchPixelRatio();

    const canvas = this.renderer.domElement;
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored);
  }

  /**
   * A real model where the airframe names one, a placeholder where it does
   * not, and a placeholder too when the file will not load -- a missing
   * model is a missing model, not a jet nobody can see.
   */
  private async loadModel(frame: Airframe): Promise<void> {
    if (this.models.has(frame.id) || this.loading.has(frame.id)) return;
    if (!frame.model) {
      this.models.set(frame.id, aboutCentreOfGravity(frame, buildPlaceholder(frame)));
      this.lastStill = undefined;
      return;
    }
    this.loading.add(frame.id);
    try {
      const gltf = await new GLTFLoader().loadAsync(frame.model);
      if (this.dragEvents.signal.aborted) return;
      const model = extractAirframe(gltf.scene);
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const material = object.material;
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        if (material.map) material.map.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        finishAircraft(material, this.clouds, this.ground.shadow);
      });
      model.rotation.y = ((frame.modelYawDeg ?? 0) * Math.PI) / 180;
      this.warm(model);
      this.models.set(frame.id, aboutCentreOfGravity(frame, model));
    } catch {
      this.models.set(frame.id, aboutCentreOfGravity(frame, buildPlaceholder(frame)));
    } finally {
      this.loading.delete(frame.id);
      this.lastStill = undefined;
    }
  }

  private warm(object: THREE.Object3D): void {
    this.clouds.warm(object, this.camera, this.scene);
  }

  /** One hidden copy of everything that first appears in the middle of a flight. */
  private primeEffects(): void {
    const primer = new THREE.Group();
    primer.visible = false;
    for (const material of [
      this.missileFlameMaterial, this.flareMaterial, this.missileSmokeMaterial, this.sparkMaterial, this.smokeMaterial,
    ]) primer.add(new THREE.Sprite(material));
    primer.add(this.aim9Template.clone(true));
    const rocket = rocketModel("lau68");
    if (rocket) primer.add(rocket);
    primer.add(new DamageTrail(this.clouds.noise));
    this.scene.add(primer);
  }

  setFollow(id: string): void {
    this.lastStill = undefined;
    this.followId = id;
    this.director.reset();
  }

  /** Start a new timeline even if restoring forward or by a single tick.
   * Effects that already happened at the checkpoint must stay in the past. */
  beginFlight(time: number): void {
    this.lastStill = undefined;
    this.aftermathClock = undefined;
    this.director.stopInspecting();
    this.director.reset();
    this.resetEffects();
    this.craters.prune(time);
    this.lastSortieTime = time;
    for (const part of this.damage.values()) part.dispose();
    this.damage.clear();
  }

  showHangar(stage: HTMLElement): void {
    this.stage = stage;
    this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    this.controls.enabled = false;
    this.resizeObserver?.observe(stage);
    this.showPreview();
    // Soft fill for the aircraft selector. Only the sun casts a directional shadow.
    this.scene.add(new THREE.HemisphereLight(0xfffaf4, 0x8b8174, 1.12));
    this.clearInspection = hangarControls(stage, this.dragEvents.signal, (dx, dy) => {
      this.bearing -= dx * .008;
      this.elevation = THREE.MathUtils.clamp(this.elevation + dy * .004, -.38, 1.05);
      this.lastStill = undefined;
    }, (view, reset) => {
      this.crop.view = view;
      if (reset) {
        this.bearing = 1.02;
        this.elevation = .165;
      }
      this.lastStill = undefined;
    });
  }

  showPreview(): void {
    this.preview = true;
    this.resize();
  }

  get wreckMotion() {
    const damage = this.damage.get(this.followId);
    const jet = damage?.disabled;
    if (jet) return {
      speed:jet.velocity.length(), impacted:false, severity:0,
      power: jet.engine.fuelKg ? jet.damage.subsystems.engine * Math.min(1,jet.engine.power) : 0,
    };
    if (damage?.wreck) return {
      speed: damage.wreck.velocity.length(), impacted: damage.wreck.impacted, severity: damage.impactSeverity, power: 0,
    };
  }

  setView(view: ViewMode): void {
    this.lastStill = undefined;
    this.director.setView(view);
  }

  setMouseSteering(steering: boolean): void {
    this.director.setMouseSteering(steering);
  }

  orbitBy(deltaXPixels: number, deltaYPixels: number): void {
    this.director.orbitBy(deltaXPixels, deltaYPixels);
  }

  holdLook(held: boolean, dx: number, dy: number): void {
    this.director.holdLook(held, dx, dy);
  }

  zoomBy(factor: number): void {
    this.director.zoomBy(factor);
  }

  resetView(): void {
    this.director.resetView();
  }

  get viewMode(): ViewMode {
    return this.director.mode;
  }

  private createSky(): void {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(40_000, 48, 32), skyMaterial());
    this.camera.layers.enable(SCENERY);
    this.sky.layers.set(SCENERY);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  private createTerrain(): void {
    const elevation = this.field ? fieldElevation : terrainElevation;
    const horizon = new THREE.RingGeometry(TERRAIN_EXTENT_M * .48, 260_000, 96, 28).rotateX(-Math.PI / 2);
    const distant = landGeometry(horizon, elevation);
    const addPatch = (geometry?: THREE.BufferGeometry) => {
      if (!geometry) return;
      const patch = new THREE.Mesh(geometry, this.ground.terrain);
      patch.layers.set(SCENERY);
      this.scene.add(patch);
    };
    addPatch(distant);

    const chunksPerSide = TERRAIN_CHUNKS;
    const segmentsPerChunk = TERRAIN_CHUNK_SEGMENTS;
    const chunkExtent = TERRAIN_EXTENT_M / chunksPerSide;
    for (let row = 0; row < chunksPerSide; row += 1) {
      for (let column = 0; column < chunksPerSide; column += 1) {
        const centreX = (column + 0.5) * chunkExtent - TERRAIN_EXTENT_M / 2;
        const centreZ = (row + 0.5) * chunkExtent - TERRAIN_EXTENT_M / 2;
        const geometry = new THREE.PlaneGeometry(chunkExtent, chunkExtent, segmentsPerChunk, segmentsPerChunk)
          .rotateX(-Math.PI / 2)
          .translate(centreX, 0, centreZ);
        addPatch(landGeometry(geometry, elevation, this.ground.recordDepth));
      }
    }

    // The sea shader intersects the view ray with the ocean plane.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ground.water);
    water.layers.set(SCENERY);
    water.frustumCulled = false;
    water.renderOrder = 1;
    this.scene.add(water);
  }

  private ensureAircraft(snapshot: ViewerSnapshot): void {
    for (const aircraft of snapshot.aircraft) {
      const frame = airframe(aircraft.airframe);
      const existing = this.aircraftMeshes.get(aircraft.id);
      // A seat can change aeroplanes between matches without the viewer being rebuilt.
      const template = this.models.get(frame.id);
      if (!template) {
        void this.loadModel(frame);
        continue;
      }
      const paint = this.paints.get(frame.id, aircraft.livery);
      const sameJet = existing?.userData["airframe"] === frame.id;
      if (sameJet && existing?.userData["paint"] === paint?.key) continue;
      if (existing) {
        if (!sameJet) this.clearInspection?.();
        this.damage.get(aircraft.id)?.dispose();
        this.damage.delete(aircraft.id);
        this.prepared.get(aircraft.id)?.dispose();
        this.prepared.delete(aircraft.id);
        // The GLB and carried meshes borrow template resources. Only
        // gear and carrier geometry belong to this instance.
        for (const child of existing.children) {
          if (child instanceof THREE.Mesh && child.name === "carrier") child.geometry.dispose();
          if (child.name === "landing-gear") child.traverse(part => {
            if (!(part instanceof THREE.Mesh)) return;
            part.geometry.dispose();
            part.material.dispose();
          });
        }
        this.scene.remove(existing);
        this.aircraftMeshes.delete(aircraft.id);
      }
      const mesh = template.clone(true);
      if (paint) applyPaint(mesh, paint);
      mesh.userData["airframe"] = frame.id;
      mesh.userData["paint"] = paint?.key;
      mesh.name = aircraft.id;
      this.cameraTargets.set(mesh, mountCameraTarget(mesh));
      if (this.ship && aircraft.id === "blue-1") {
        const gear = mountCarrierGear(mesh,frame.id);
        if (gear) this.navalGear.set(mesh,gear);
      }
      const brake = mountSpeedbrake(mesh,frame.id);
      if (brake) this.speedbrakes.set(mesh, brake);
      mountGearDoors(mesh);
      const nozzles = mountNozzles(mesh);
      if (nozzles) this.nozzles.set(mesh, nozzles);
      const surfaces = mountFlightSurfaces(mesh, frame);
      if (surfaces) this.surfaces.set(mesh, surfaces);
      this.wingDetails.set(mesh, mountWingDetails(mesh, frame, this.aim9Template));
      this.stationMounts.set(mesh, mountStations(mesh, frame, this.storeModels));
      if (aircraft.gear) {
        mountRemoteGear(mesh, frame.id);
        const hook = this.ship && mountCarrierGear(mesh, frame.id);
        if (hook) this.navalGear.set(mesh, hook);
        this.warm(mesh);
      }
      this.aircraftMeshes.set(aircraft.id, mesh);
      this.scene.add(mesh);
    }
    this.paints.prune(this.aircraftMeshes);
  }

  render(snapshot: ViewerSnapshot, inspection?: "watch" | "hold", paused = false): void {
    if (this.contextLost) return;
    // A paused local session and a still preview both reuse their snapshot.
    // Keep the last completed frame until a model arrives, the camera changes,
    // or the viewport moves. Inspection and online play can keep advancing.
    const still = paused || this.preview;
    if (this.storeModelVersion !== this.storeModels.version) {
      this.storeModelVersion = this.storeModels.version;
      this.lastStill = undefined;
    }
    if (still && snapshot === this.lastStill) {
      this.resolution.pause();
      return;
    }
    if (paused) this.resolution.pause();
    else if (!this.reducedMotion?.matches &&
        this.resolution.sample(performance.now(), devicePixelRatio, this.pinnedScale !== undefined, this.flightPixels)) this.resize();
    this.lastStill = still ? snapshot : undefined;
    const aftermath = !!inspection && !!snapshot.aircraft.find(a => a.id === this.followId)?.loss;
    const holdCamera = aftermath && inspection === "hold" && this.aftermathClock !== undefined;
    // Post-loss time belongs to this view only. Never advance the scored
    // session, emit new match events, or repeat the terminal tracers.
    if (aftermath) {
      const now = performance.now();
      const clock = this.aftermathClock ??= {previous: now, elapsed: 0};
      if (inspection === "watch") clock.elapsed += Math.min(.1,(now - clock.previous)/1000);
      clock.previous = now;
      snapshot = {...snapshot, time: snapshot.time + clock.elapsed, tracers:[], missiles:[], flares:[], chaff:[],
        impacts: clock.elapsed || snapshot.aircraft.some(a => a.id === this.followId && a.loss === "impact") ? [] : snapshot.impacts,
        bursts: clock.elapsed ? [] : snapshot.bursts };
    } else if (this.aftermathClock) {
      this.aftermathClock = undefined;
      this.director.stopInspecting();
      this.resetEffects();
    }
    if (snapshot.time < this.lastFrameTime && (snapshot.time === 0 || snapshot.time + .4 < this.lastFrameTime)) {
      this.resetEffects();
      this.lastSortieTime = snapshot.time;
    }
    this.lastFrameTime = snapshot.time;
    this.ensureAircraft(snapshot);
    let canPrepare = !this.stage && !this.preview && !aftermath;
    for (const aircraft of snapshot.aircraft) {
      const mesh = this.aircraftMeshes.get(aircraft.id);
      if (!mesh) continue;
      // Keep the previous model and its exhaust paired while the next model loads.
      if (mesh.userData["airframe"] !== airframe(aircraft.airframe).id) continue;
      this.speedbrakes.get(mesh)?.(aircraft.airbrakeTicks ?? 0);
      if (aircraft.enginePower !== undefined) this.nozzles.get(mesh)?.(aircraft.enginePower);
      this.surfaces.get(mesh)?.(aircraft.surfaces);
      mesh.position.fromArray(aircraft.position);
      mesh.quaternion.fromArray(aircraft.orientation);
      if (aircraft.gear) {
        poseRemoteGear(mesh, aircraft.gear, !!aircraft.loss);
        this.navalGear.get(mesh)?.(aircraft.gear.hook ?? HOOK.up);
      }
      const wreck = !!aircraft.loss && (snapshot.coasting === true || (!!snapshot.sortie && aircraft.id !== this.followId));
      const watching = (aftermath && aircraft.id === this.followId) || wreck;
      mesh.visible = aircraft.alive || !!aircraft.loss;
      if (this.aftermathClock && !watching && aircraft.velocity) {
        mesh.position.addScaledVector(new THREE.Vector3().fromArray(aircraft.velocity),this.aftermathClock.elapsed);
      }
      let damage = this.damage.get(aircraft.id);
      if (damage && (!aircraft.condition && !watching || damage.stale(aircraft,mesh,snapshot.time,watching))) {
        damage.dispose();
        this.damage.delete(aircraft.id);
        damage = undefined;
      }
      if (!damage && (aircraft.condition || watching)) {
        damage = new AirframeDamage(mesh,this.effectGroup,aircraft,snapshot.time,
          this.floor,this.prepared.get(aircraft.id));
        this.prepared.delete(aircraft.id);
        this.damage.set(aircraft.id,damage);
      } else if (!damage && canPrepare) {
        let sections = this.prepared.get(aircraft.id);
        if (!sections) {
          sections = new AirframeSections(mesh.children[0]!,airframe(aircraft.airframe),true);
          this.prepared.set(aircraft.id,sections);
        }
        canPrepare = sections.prepare(.65);
      }
      const impacted = damage?.impactTime;
      damage?.update(aircraft,snapshot.time,watching);
      if (damage?.impactTime !== undefined && impacted === undefined) {
        const severity = damage.impactSeverity;
        if (severity > .35) {
          this.groundBlast(mesh.position.x,mesh.position.y,mesh.position.z,5+11*severity,snapshot.time);
        } else {
          this.addEffect(this.smokeMaterial,mesh.position,snapshot.time,{
            life:1+4*severity,grow:2+2*severity,size:1+8*severity,peak:.14+.54*severity,
          });
        }
      }
      const stations = this.stationMounts.get(mesh)?.(watching ? undefined : aircraft.stations, damage?.separated,
        (store) => this.dropStore(store, aircraft.velocity, snapshot.time));
      this.wingDetails.get(mesh)?.(watching || stations ? undefined : aircraft.rails, damage?.separated);
      const continued = damage?.disabled;
      if (!this.stage) this.updatePlume(continued ? {
        ...aircraft, alive:true, afterburner:continued.engine.afterburner,fuelKg:continued.engine.fuelKg,
        enginePower:continued.engine.power,
        condition:condition(continued.damage),
      } : aircraft, snapshot.time);
      this.updateMuzzleFlash(aircraft, mesh, snapshot.time);
    }
    for (const [id, mesh] of this.aircraftMeshes) {
      if (!snapshot.aircraft.some((aircraft) => aircraft.id === id)) mesh.visible = false;
    }
    this.renderer.info.reset();
    if (snapshot.sortie && this.field) {
      const jet = this.aircraftMeshes.get("blue-1");
      const damage = this.damage.get("blue-1");
      const ops = snapshot.sortie.carrier;
      this.ship?.update(this.renderer,ops,snapshot.time,jet);
      this.ground.wake?.update(this.ship?.visible ? snapshot.time : undefined);
      if (jet) this.navalGear.get(jet)?.(ops?.hookAngle ?? HOOK.up,damage?.separated.has("aft"));
      this.field.update(snapshot.sortie, jet, snapshot.time, damage?.impactTime !== undefined, damage?.separated.has("nose"));
      this.driven?.update(snapshot.sortie.drive);
      for (const unit of snapshot.sortie.vehicles) {
        if (unit.kind === "Ring" || unit.cleared === undefined || unit.cleared <= this.lastSortieTime || unit.cleared > snapshot.time) continue;
        const point = new THREE.Vector3(unit.x,unit.y+4,unit.z);
        this.addEffect(this.sparkMaterial, point, snapshot.time, {life:.7, grow:2.5, size:16, peak:1});
        this.addEffect(this.smokeMaterial, point, snapshot.time, {life:6, grow:3.6, size:18, peak:.9});
      }
      this.lastSortieTime = snapshot.time;
    }
    this.course?.update(aftermath ? undefined : snapshot.sortie);
    this.spawnEffects(snapshot);
    this.drawMissiles(snapshot);
    this.drawItems(snapshot);
    this.fallDroppedStores(snapshot.time);
    this.drawFlares(snapshot);
    this.drawChaff(snapshot);
    this.drawBursts(snapshot);
    this.ageEffects(snapshot.time);
    this.craters.update(snapshot.time, this.camera.position);

    let vertex = 0;
    for (const tracer of snapshot.tracers) {
      if (vertex >= MAX_TRACERS * 6) break;
      const [ax, ay, az] = tracer.from;
      const [bx, by, bz] = tracer.to;
      if ((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2 < 0.25) continue;
      this.tracerPositions[vertex++] = ax;
      this.tracerPositions[vertex++] = ay;
      this.tracerPositions[vertex++] = az;
      this.tracerPositions[vertex++] = bx;
      this.tracerPositions[vertex++] = by;
      this.tracerPositions[vertex++] = bz;
    }
    this.tracerGeometry.setDrawRange(0, vertex / 3);
    this.tracerGeometry.attributes["position"]!.needsUpdate = true;

    const focus = this.aircraftMeshes.get(this.field ? "blue-1" : this.followId);
    const caster = focus?.visible ? focus : undefined;
    if (!holdCamera) this.positionCamera(snapshot);
    if (snapshot.sortie) this.field?.life.update(snapshot.sortie.ambient, snapshot.time, this.camera.position);
    this.ground.shadow.update(this.renderer, caster, this.camera.position);
    this.sky?.position.copy(this.camera.position);
    this.ground.seconds.value = snapshot.time;
    this.clouds.render(this.scene, this.camera, snapshot.time, this.pinnedScale ?? this.resolution.scale, this.scenerySize);
  }

  private positionCamera(snapshot: ViewerSnapshot): void {
    const follow = snapshot.aircraft.find((aircraft) => aircraft.id === this.followId) ?? snapshot.aircraft[0];
    if (!follow) return;
    const mesh = this.aircraftMeshes.get(follow.id);
    if (this.aftermathClock && mesh) {
      this.director.inspectWreck(follow,mesh.position,this.floor);
      return;
    }
    if (this.stage) {
      this.camera.rotation.set(-this.elevation, hangarHeading(snapshot.time) + this.bearing, 0, "YXZ");
      if (mesh) frameHangar(this.camera, mesh, this.stageWidth, this.stageHeight, this.camera.view!.fullHeight, this.crop);
      else this.camera.position.fromArray(follow.position);
      return;
    }
    const centre = mesh
      ? this.cameraTargets.get(mesh)!()
      : new THREE.Vector3().fromArray(follow.position);
    if (this.preview) {
      const available = this.camera.aspect * (this.host.clientWidth > 720 ? .48 : 1);
      const distance = airframe(follow.airframe).geometry.lengthM * Math.max(.98, .72 / available);
      const orientation = new THREE.Quaternion().fromArray(follow.orientation);
      this.camera.position.set(.73, .46, .83).multiplyScalar(distance).applyQuaternion(orientation).add(centre);
      this.camera.up.set(0, 1, 0).applyQuaternion(orientation);
      this.camera.lookAt(centre);
      return;
    }
    const other = snapshot.sortie
      ? nearestBandit(snapshot.aircraft, follow)
      : snapshot.aircraft.find((aircraft) => aircraft.id !== follow.id);
    const bandit = other ? new THREE.Vector3().fromArray(other.position)
      : snapshot.sortie ? new THREE.Vector3().copy(destination(snapshot.sortie, {x:follow.position[0], z:follow.position[2]})) : undefined;

    const drive = snapshot.sortie?.drive;
    if (drive && follow.id === "blue-1") this.driven?.update(drive, this.director.drive(drive));
    else if (this.director.update(follow, centre, bandit) && mesh) mesh.visible = false;
    if (this.field) {
      const eye = this.camera.position;
      eye.y = Math.max(eye.y, this.floor(eye.x,eye.z) + 1);
    }
  }

  private updatePlume(aircraft: ViewerAircraft, time: number): void {
    const frame = airframe(aircraft.airframe);
    let plumes = this.plumes.get(aircraft.id);
    if (!plumes || plumes.length !== frame.nozzles.length || plumes[0]?.userData["airframe"] !== frame.id) {
      for (const old of plumes ?? []) old.dispose();
      plumes = frame.nozzles.map((_, index) => {
        const plume = new Exhaust(frame.nozzleRadiusM, this.clouds.noise, index * .37, frame.id);
        plume.userData["airframe"] = frame.id;
        this.effectGroup.add(plume);
        return plume;
      });
      this.plumes.set(aircraft.id, plumes);
    }

    const working = aircraft.alive && (aircraft.fuelKg ?? 1) > 0 && (aircraft.condition?.[3] ?? 1) > .02;
    const lit = working && aircraft.afterburner === true;
    plumes.forEach((plume, index) => {
      plume.update(time, lit, working);
      if (!working) return;
      const jet = this.aircraftMeshes.get(aircraft.id)!;
      plume.quaternion.copy(jet.quaternion);
      plume.scale.setScalar(frame.nozzleRadiusM * exitRadius(aircraft.enginePower ?? 2));
      plume.position
        .copy(jet.position)
        .add(modelPoint(fromModel(frame, frame.nozzles[index]!)).applyQuaternion(plume.quaternion));
    });
  }

  private updateMuzzleFlash(aircraft: ViewerAircraft, jet: THREE.Object3D, time: number): void {
    let flash = this.muzzleFlashes.get(aircraft.id);
    if (!aircraft.muzzle || this.stage) {
      if (flash) flash.visible = false;
      return;
    }
    if (!flash) {
      flash = new THREE.Sprite(this.missileFlameMaterial);
      this.effectGroup.add(flash);
      this.muzzleFlashes.set(aircraft.id, flash);
    }
    const frame = airframe(aircraft.airframe);
    const [right, up, nose] = fromModel(frame, aircraft.muzzle);
    // A new shape each frame, as a real flash never repeats.
    const flicker = .55 + .45 * Math.abs(Math.sin(time * 913.7 + right * 40));
    flash.visible = true;
    flash.scale.setScalar(frame.gun.projectileDiameterM * 42 * flicker);
    flash.position.copy(jet.position).add(modelPoint([right, up, nose + .35]).applyQuaternion(jet.quaternion));
  }

  private resetEffects() {
    for (const effect of this.effects) {
      effect.mesh.removeFromParent();
      effect.mesh.material.dispose();
    }
    this.effects.length = 0;
    this.drawnBursts.clear();
    this.smokeFrom.clear();
    this.damageTrail?.reset();
    this.lastSortieTime = this.lastFlareSmokeTime = 0;
    this.lastFrameTime = this.lastImpactTime = -Infinity;
  }

  private spawnEffects(snapshot: ViewerSnapshot): void {
    if (snapshot.impacts?.length && this.lastImpactTime !== snapshot.time) {
      this.lastImpactTime = snapshot.time;
      for (const [x, y, z, radius] of snapshot.impacts) {
        if (radius === undefined) {
          this.addEffect(this.sparkMaterial,[x,y,z],snapshot.time,{life:.55,grow:9,size:3,peak:.9});
          continue;
        }
        this.groundBlast(x, y, z, radius, snapshot.time);
      }
    }

    this.damageTrail?.update(snapshot.time);
    for (const aircraft of snapshot.aircraft) {
      const damage = this.damage.get(aircraft.id);
      if (!damage) continue;
      const info = damage.disabled ? condition(damage.disabled.damage) : aircraft.condition;
      const grounded = damage.impactTime !== undefined;
      const cooling = grounded ? Math.exp(-(snapshot.time-damage.impactTime!)/8) : 1;
      const heat = Math.max(info?.[7] ?? 0,damage.broken ? .83 : 0,.9*damage.impactSeverity) * cooling;
      const leaking = !!info?.[6] && (damage.disabled?.engine.fuelKg ?? aircraft.fuelKg ?? 1) > 0;
      if (cooling < .02 || (heat < .01 && !leaking)) continue;
      if (!this.damageTrail) {
        this.damageTrail = new DamageTrail(this.clouds.noise);
        this.effectGroup.add(this.damageTrail);
        this.damageTrail.update(snapshot.time);
      }
      const source = grounded || damage.broken ? "body" : heat > .02 || !info ? "aft" : leakSource(info);
      const point = damage.sections.emitter(source);
      this.damageTrail.emit(aircraft.id,point,snapshot.time,heat,.12*cooling+.55*heat,grounded);
      const aft = damage.separated.get("aft");
      if (aft && heat > .35 && !aft.impacted) {
        this.damageTrail.emit(aircraft.id+"-aft",aft.position,snapshot.time,heat*.72,.35*heat,false);
      }
    }
  }

  private groundBlast(x: number, y: number, z: number, radius: number, time: number): void {
    this.spawnParts(groundBlastParts(radius * .5, blastSeed(x, y, z)), x, y, z, time);
    if (this.ship?.heightAt(x, z) !== undefined) return;
    const ground = this.floor(x, z);
    if (y - ground > 3 + radius * .15 || (!this.field && isWater(x, z))) return;
    this.craters.mark(x, z, radius * .75, time, this.floor);
  }

  private spawnParts(parts: BlastPart[], x: number, y: number, z: number, time: number): void {
    for (const { kind, offset, ...shape } of parts) {
      this.addEffect(kind === "glow" ? this.sparkMaterial : kind === "cloud" ? this.cloudMaterial : this.smokeMaterial,
        [x + offset[0], y + offset[1], z + offset[2]], time, shape);
    }
  }

  private addEffect(
    material: THREE.SpriteMaterial,
    position: THREE.Vector3 | [number, number, number],
    time: number,
    shape: Omit<BlastPart, "kind" | "offset">,
  ): void {
    if (this.effects.length >= MAX_EFFECTS) return;
    const sprite = new THREE.Sprite(material.clone());
    if (shape.color !== undefined) sprite.material.color.setHex(shape.color);
    if (shape.turn) sprite.material.rotation = shape.turn;
    if (Array.isArray(position)) sprite.position.fromArray(position);
    else sprite.position.copy(position);
    sprite.scale.set(shape.size, shape.size * (shape.aspect ?? 1), 1);
    if (shape.rise) sprite.userData["startHeight"] = sprite.position.y;
    this.effectGroup.add(sprite);
    const { to, turn: _turn, ...rest } = shape;
    this.effects.push({
      mesh: sprite, born: time, ...rest,
      ...(to !== undefined ? { from: sprite.material.color.clone(), to: new THREE.Color(to) } : {}),
      ...(shape.velocity ? { start: sprite.position.clone() } : {}),
    });
  }

  /** Bombs on their way down, nose along the fall. */
  private dropStore(store: THREE.Object3D, velocity: readonly number[] | undefined, time: number): void {
    store.updateWorldMatrix(true, false);
    const copy = store.clone(true);
    copy.visible = true;
    store.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
    this.scene.add(copy);
    const down = new THREE.Vector3(0, -DROP_EJECT_MPS, 0).applyQuaternion(copy.quaternion);
    this.droppedStores.push({ mesh: copy, velocity: new THREE.Vector3().fromArray(velocity ?? [0, 0, 0]).add(down), time, born: time });
  }

  private fallDroppedStores(time: number): void {
    for (const drop of [...this.droppedStores]) {
      const dt = time - drop.time;
      if (dt < 0 || time - drop.born > DROP_SECONDS) {
        this.scene.remove(drop.mesh);
        this.droppedStores.splice(this.droppedStores.indexOf(drop), 1);
        continue;
      }
      drop.time = time;
      const speed = drop.velocity.length();
      drop.velocity.addScaledVector(drop.velocity, -DROP_DRAG * speed * dt);
      drop.velocity.y -= 9.81 * dt;
      drop.mesh.position.addScaledVector(drop.velocity, dt);
      drop.mesh.rotateX(DROP_PITCH_RAD_S * dt);
    }
  }

  private drawItems(snapshot: ViewerSnapshot): void {
    const items = snapshot.sortie?.items ?? [];
    const forward = new THREE.Vector3(0, 0, 1);
    const seen = new Set<number>();
    for (const item of items) {
      seen.add(item.id);
      let mesh = this.itemMeshes.get(item.id);
      if (!mesh) {
        mesh = item.kind === "rocket" ? rocketModel(item.store) : this.storeModels.part("stores", item.store);
        if (!mesh) continue;
        this.itemMeshes.set(item.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.copy(item.position);
      const speed = item.velocity.length();
      if (speed > 1) mesh.quaternion.setFromUnitVectors(forward, item.velocity.clone().divideScalar(speed));
    }
    for (const [id, mesh] of this.itemMeshes) {
      if (seen.has(id)) continue;
      this.scene.remove(mesh);
      this.itemMeshes.delete(id);
    }
  }

  private missileMesh(index: number, kind?: StoreId): THREE.Group {
    let mesh = this.missileMeshes[index];
    if (mesh && mesh.userData["kind"] === kind) return mesh;
    if (mesh && kind) {
      const model = this.storeModels.part("stores", kind);
      if (model) {
        mesh.children.filter((child) => child.name !== "flame").forEach((child) => mesh!.remove(child));
        mesh.add(model);
        mesh.userData["kind"] = kind;
      }
      return mesh;
    }
    if (mesh) return mesh;
    mesh = new THREE.Group();
    mesh.add(this.aim9Template.clone(true));
    const flame = new THREE.Sprite(this.missileFlameMaterial);
    flame.name = "flame";
    flame.position.z = -AIM9_LENGTH_M / 2 - 0.5;
    flame.scale.setScalar(1.6);
    mesh.add(flame);
    this.scene.add(mesh);
    this.missileMeshes[index] = mesh;
    return mesh;
  }

  private drawMissiles(snapshot: ViewerSnapshot): void {
    const missiles = snapshot.missiles ?? [];
    const forward = new THREE.Vector3(0, 0, 1);
    const seen = new Set<number>();
    let budget = MAX_PUFFS_PER_FRAME;
    missiles.forEach((missile, index) => {
      const mesh = this.missileMesh(index, missile.store ?? (missile.kind && storeOf(missile.kind) ? missile.kind : undefined));
      mesh.visible = true;
      mesh.position.fromArray(missile.position);
      const velocity = new THREE.Vector3().fromArray(missile.velocity);
      const speed = velocity.length();
      if (speed > 1) mesh.quaternion.setFromUnitVectors(forward, velocity.clone().divideScalar(speed));
      const flame = mesh.getObjectByName("flame");
      if (flame) {
        flame.visible = missile.motor;
        flame.scale.setScalar(1.3 + Math.random() * 0.7);
      }

      seen.add(missile.id);
      const here = new THREE.Vector3().fromArray(missile.position);
      const from = this.smokeFrom.get(missile.id);
      // A jump further than it could have flown is a seek or a new match, not a trail.
      const plausible =
        from && snapshot.time > from.time && here.distanceTo(from.position) < speed * (snapshot.time - from.time) * 1.5 + 50;
      if (missile.motor && from && plausible) {
        const path = here.clone().sub(from.position);
        const length = path.length();
        const puffs = Math.min(Math.floor(length / SMOKE_SPACING_M), budget);
        for (let puff = 1; puff <= puffs; puff += 1) {
          const along = (puff * SMOKE_SPACING_M) / length;
          this.addEffect(
            this.missileSmokeMaterial,
            from.position.clone().addScaledVector(path, along),
            from.time + (snapshot.time - from.time) * along,
            { life: 6, grow: 4, size: 3.5, peak: 0.6 },
          );
        }
        budget -= puffs;
        if (puffs > 0) {
          const laid = (puffs * SMOKE_SPACING_M) / length;
          from.position.addScaledVector(path, laid);
          from.time += (snapshot.time - from.time) * laid;
        }
      } else {
        this.smokeFrom.set(missile.id, { position: here, time: snapshot.time });
      }
    });
    for (const id of this.smokeFrom.keys()) if (!seen.has(id)) this.smokeFrom.delete(id);
    for (let index = missiles.length; index < this.missileMeshes.length; index += 1) {
      this.missileMeshes[index]!.visible = false;
    }
  }

  private drawFlares(snapshot: ViewerSnapshot): void {
    const flares = snapshot.flares ?? [];
    const smoke = snapshot.time - this.lastFlareSmokeTime >= FLARE_SMOKE_EVERY_S || snapshot.time < this.lastFlareSmokeTime;
    if (smoke) this.lastFlareSmokeTime = snapshot.time;
    flares.forEach((position, index) => {
      let sprite = this.flareSprites[index];
      if (!sprite) {
        sprite = new THREE.Sprite(this.flareMaterial);
        this.effectGroup.add(sprite);
        this.flareSprites[index] = sprite;
      }
      sprite.visible = true;
      sprite.position.fromArray(position);
      sprite.scale.setScalar(5 + Math.random() * 3);
      if (smoke) {
        this.addEffect(this.smokeMaterial, position, snapshot.time, { life: 2.4, grow: 3, size: 2, peak: 0.28 });
      }
    });
    for (let index = flares.length; index < this.flareSprites.length; index += 1) {
      this.flareSprites[index]!.visible = false;
    }
  }

  private drawChaff(snapshot: ViewerSnapshot): void {
    const chaff = snapshot.chaff ?? [];
    chaff.forEach((position, index) => {
      let sprite = this.chaffSprites[index];
      if (!sprite) {
        sprite = new THREE.Sprite(this.smokeMaterial);
        this.effectGroup.add(sprite);
        this.chaffSprites[index] = sprite;
      }
      sprite.visible = true;
      sprite.position.fromArray(position);
      sprite.scale.setScalar(18);
    });
    for (let index = chaff.length; index < this.chaffSprites.length; index += 1) {
      this.chaffSprites[index]!.visible = false;
    }
  }

  private drawBursts(snapshot: ViewerSnapshot): void {
    for (const burst of snapshot.bursts ?? []) {
      const key = `${burst.time.toFixed(3)}:${burst.position.map((value) => value.toFixed(0)).join(",")}`;
      if (this.drawnBursts.has(key)) continue;
      this.drawnBursts.add(key);
      if (this.drawnBursts.size > 64) this.drawnBursts.delete(this.drawnBursts.values().next().value!);
      if (burst.kind === "warhead") {
        const [x, y, z] = burst.position;
        this.spawnParts(airBurstParts(14, blastSeed(x, y, z)), x, y, z, snapshot.time);
        continue;
      }
      this.addEffect(this.sparkMaterial, burst.position, snapshot.time, { life: .5, grow: 3, size: 3, peak: 1 });
      this.addEffect(this.smokeMaterial, burst.position, snapshot.time, { life: 3, grow: 2.5, size: 4, peak: .55 });
    }
  }

  private ageEffects(time: number): void {
    for (let index = this.effects.length - 1; index >= 0; index--) {
      const effect = this.effects[index]!;
      const age = time - effect.born;
      if (age < 0 || age > effect.life) {
        this.effectGroup.remove(effect.mesh);
        (effect.mesh.material as THREE.Material).dispose();
        this.effects.splice(index, 1);
        continue;
      }
      if (effect.start && effect.velocity) {
        const drag = effect.drag ?? 0;
        const reach = drag ? (1 - Math.exp(-drag * age)) / drag : age;
        effect.mesh.position.set(
          effect.start.x + effect.velocity[0] * reach,
          effect.start.y + effect.velocity[1] * reach + (effect.rise ?? 0) * age - .5 * (effect.gravity ?? 0) * age * age,
          effect.start.z + effect.velocity[2] * reach,
        );
      } else if (effect.rise) effect.mesh.position.y = effect.mesh.userData["startHeight"] + age * effect.rise;
      const progress = age / effect.life;
      if (effect.from && effect.to) {
        (effect.mesh.material as THREE.SpriteMaterial).color.lerpColors(effect.from, effect.to, Math.min(1, age / (effect.cool ?? 1)));
      }
      const size = effect.size * Math.max(.05, 1 + progress * effect.grow);
      effect.mesh.scale.set(size, size * (effect.aspect ?? 1), 1);
      const hold = effect.hold ?? 0;
      const fade = Math.min(1, (1 - progress) / (1 - hold));
      const rise = effect.fadeIn ? Math.min(1, age / effect.fadeIn) : 1;
      (effect.mesh.material as THREE.SpriteMaterial).opacity = fade * rise * effect.peak;
    }
  }

  get stats(): { frameTimeMs: number; renderScale: number; drawCalls: number; triangles: number; programs: number } {
    return {
      frameTimeMs: this.resolution.frameTimeMs,
      renderScale: this.resolution.scale,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      programs: this.renderer.info.programs?.length ?? 0,
    };
  }

  project(point: THREE.Vector3): { x: number; y: number; behind: boolean } {
    const projected = point.clone().project(this.camera);
    const toCamera = point.clone().sub(this.camera.position);
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    return {
      x: (projected.x + 1) / 2,
      y: (1 - projected.y) / 2,
      behind: toCamera.dot(forward) <= 0,
    };
  }

  getFollowFraming():
    | { x: number; y: number; minX: number; maxX: number; minY: number; maxY: number; distanceM: number }
    | undefined {
    const mesh = this.aircraftMeshes.get(this.followId);
    if (!mesh) return undefined;
    mesh.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const projected = new THREE.Vector3();
    mesh.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const positions = object.geometry.attributes.position;
      if (!positions) return;
      for (let index = 0; index < positions.count; index++) {
        projected.fromBufferAttribute(positions, index).applyMatrix4(object.matrixWorld).project(this.camera);
        minX = Math.min(minX, projected.x);
        maxX = Math.max(maxX, projected.x);
        minY = Math.min(minY, projected.y);
        maxY = Math.max(maxY, projected.y);
      }
    });
    if (!Number.isFinite(minX)) return undefined;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    return {
      distanceM: this.camera.position.distanceTo(mesh.position),
      x: (centerX + 1) / 2,
      y: (1 - centerY) / 2,
      minX: (minX + 1) / 2,
      maxX: (maxX + 1) / 2,
      minY: (1 - maxY) / 2,
      maxY: (1 - minY) / 2,
    };
  }

  dispose(): void {
    for (const damage of this.damage.values()) damage.dispose();
    this.damage.clear();
    this.damageTrail?.dispose();
    this.craters.dispose();
    for (const sections of this.prepared.values()) sections.dispose();
    this.prepared.clear();
    for (const effect of this.effects) {
      effect.mesh.geometry.dispose();
      (effect.mesh.material as THREE.Material).dispose();
    }
    this.effects.length = 0;
    this.aim9Template.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    for (const material of Object.values(this.aim9Materials)) material.dispose();
    this.dragEvents.abort();
    this.controls.dispose();
    const materials = new Set<THREE.Material>();
    const geometries = new Set<THREE.BufferGeometry>();
    const textures = new Set<THREE.Texture>();
    const collect = (object: THREE.Object3D) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      if (object instanceof THREE.InstancedMesh) object.dispose();
      geometries.add(object.geometry);
      for (const material of [object.material].flat()) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    };
    this.field?.traverse(collect);
    this.ship?.dispose();
    for (const model of this.models.values()) model.traverse(collect);
    for (const mesh of this.aircraftMeshes.values()) mesh.traverse(collect);
    this.paints.dispose(materials, textures);
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const group of this.plumes.values()) for (const plume of group) plume.dispose();
    this.course?.dispose();
    this.tracerGeometry.dispose();
    this.tracerMaterial.dispose();
    this.puffTexture.dispose();
    this.cloudTexture.dispose();
    this.cloudMaterial.dispose();
    this.sparkMaterial.dispose();
    this.smokeMaterial.dispose();
    this.flareMaterial.dispose();
    this.missileFlameMaterial.dispose();
    this.missileSmokeMaterial.dispose();
    this.ground.dispose();
    this.clouds.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.resizeObserver?.disconnect();
    this.pixelRatioQuery?.removeEventListener("change", this.onPixelRatioChange);
    removeEventListener("resize", this.onResize);
  }

  private watchPixelRatio(): void {
    if (typeof matchMedia === "undefined") return;
    this.pixelRatioQuery?.removeEventListener("change", this.onPixelRatioChange);
    this.pixelRatioQuery = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    this.pixelRatioQuery.addEventListener("change", this.onPixelRatioChange);
  }

  contextLost = false;

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
  };

  private readonly onContextRestored = () => {
    this.contextLost = false;
    this.lastStill = undefined;
    this.ground.shadow.invalidate();
    this.resize();
  };

  private readonly onPixelRatioChange = () => {
    this.resolution = new AdaptiveResolution();
    this.resize();
    this.watchPixelRatio();
  };

  private resize(): void {
    this.lastStill = undefined;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (width <= 0 || height <= 0) return;
    const scale = this.pinnedScale ?? this.resolution.scale;
    const ratio = Math.max(.5, Math.min(Math.min(devicePixelRatio, 2) * scale, 2));
    const adaptive = this.pinnedScale === undefined;
    const flight = this.flightPixels = adaptive && !this.stage
      ? this.resolution.flightPixels(width, height, ratio) : undefined;
    const output = adaptive && this.stage ? hangarPixelRatio(width, height, ratio) : flight?.output ?? ratio;
    this.scenerySize = flight && flight.output > flight.scenery
      ? new THREE.Vector2(Math.max(1, Math.floor(width * flight.scenery)), Math.max(1, Math.floor(height * flight.scenery)))
      : undefined;
    this.renderer.setDrawingBufferSize(width, height, output);
    this.director.setViewport(width, height);
    this.camera.aspect = width / height;
    if (this.stage) {
      const rect = this.stage.getBoundingClientRect();
      this.stageWidth = Math.max(1, rect.width);
      this.stageHeight = Math.max(1, rect.height);
      const host = this.host.getBoundingClientRect();
      this.camera.fov = hangarFov(this.stageWidth, Math.max(height, window.innerHeight));
      hangarViewport(this.camera, width, height, window.innerHeight,
        rect.left - host.left + rect.width / 2, rect.top - host.top + rect.height / 2);
      this.crop.offsetX = this.camera.view!.offsetX;
      this.crop.offsetY = this.camera.view!.offsetY;
    } else if (this.preview) {
      const shift = width > 720 ? Math.min(width * .27, 292) : 0;
      this.camera.setViewOffset(width, height, -shift, 0, width, height);
    }
    this.camera.updateProjectionMatrix();
  }
}
