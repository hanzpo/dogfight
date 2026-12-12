import { Vector3 } from "three";
import { F16_CG, GEOMETRY, type GeometrySpec } from "./config";
import type { AircraftState, DamageState, MatchState, SimEvent, Subsystem } from "./types";
import { clamp } from "../math";
import { failWing, syncMissiles } from "./weapons/inventory";

export interface HitVolume {
  subsystem: Subsystem;
  /** Body axes, right-up-nose. `HIT_VOLUMES` are on the F-16's model; `hitVolumesFor` measures from the CG. */
  offset: readonly [number, number, number];
  radiusM: number;
  integrityLoss: number;
  subsystemLoss: number;
  fuelLeakKgS: number;
  pilotKillChance: number;
}

export const HIT_VOLUMES: readonly HitVolume[] = [
  {
    subsystem: "cockpit",
    offset: [0, 0.55, 3.2],
    radiusM: 1.05,
    integrityLoss: 0.2,
    subsystemLoss: 0.25,
    fuelLeakKgS: 0,
    pilotKillChance: 0.35,
  },
  {
    subsystem: "forward-fuselage",
    offset: [0, 0.15, 1.0],
    radiusM: 1.5,
    integrityLoss: 0.12,
    subsystemLoss: 0.18,
    fuelLeakKgS: 0.8,
    pilotKillChance: 0,
  },
  {
    subsystem: "left-wing",
    offset: [-2.9, -0.05, -0.6],
    radiusM: 1.7,
    integrityLoss: 0.08,
    subsystemLoss: 0.22,
    fuelLeakKgS: 0.6,
    pilotKillChance: 0,
  },
  {
    subsystem: "right-wing",
    offset: [2.9, -0.05, -0.6],
    radiusM: 1.7,
    integrityLoss: 0.08,
    subsystemLoss: 0.22,
    fuelLeakKgS: 0.6,
    pilotKillChance: 0,
  },
  {
    subsystem: "engine",
    offset: [0, 0, -4.2],
    radiusM: 1.35,
    integrityLoss: 0.16,
    subsystemLoss: 0.3,
    fuelLeakKgS: 0.4,
    pilotKillChance: 0,
  },
  {
    subsystem: "tail",
    offset: [0, 1.5, -5.3],
    radiusM: 1.3,
    integrityLoss: 0.09,
    subsystemLoss: 0.28,
    fuelLeakKgS: 0,
    pilotKillChance: 0,
  },
];

function hullRadius(volumes: readonly HitVolume[]): number {
  return volumes.reduce((max, volume) => Math.max(max, Math.hypot(...volume.offset) + volume.radiusM), 0);
}

export const HULL_RADIUS_M = hullRadius(HIT_VOLUMES);

/** What the hit table needs to know about an airframe; an F-16 when not said. */
export interface HitFrame {
  geometry: GeometrySpec;
  /** Centre of gravity on the model, in body axes. */
  cg: readonly [number, number, number];
  /** Volumes placed on the model itself, in model coordinates; otherwise the F-16's, stretched. */
  hitVolumes?: readonly HitVolume[];
}

const F16_HIT_FRAME: HitFrame = { geometry: GEOMETRY, cg: F16_CG };

const placed = new WeakMap<HitFrame, { volumes: readonly HitVolume[]; hullRadiusM: number }>();

/**
 * The hit table for an airframe, measured from its centre of gravity, which
 * is where the simulation holds it.
 *
 * An airframe with a model can place its volumes on it; one without gets
 * the F-16's stretched sideways by span, fore and aft by length and each
 * sphere by the mean of the two. A Su-27 is a bigger target than an F-5
 * because it is bigger, not because of a number picked for it.
 */
export function hitVolumesFor(frame: HitFrame = F16_HIT_FRAME): { volumes: readonly HitVolume[]; hullRadiusM: number } {
  const known = placed.get(frame);
  if (known) return known;
  const across = frame.geometry.wingSpanM / GEOMETRY.wingSpanM;
  const along = frame.geometry.lengthM / GEOMETRY.lengthM;
  const size = (across + along) / 2;
  const onModel =
    frame.hitVolumes ??
    HIT_VOLUMES.map((volume) => ({
      ...volume,
      offset: [volume.offset[0] * across, volume.offset[1] * size, volume.offset[2] * along] as const,
      radiusM: volume.radiusM * size,
    }));
  const [cgRight, cgUp, cgNose] = frame.cg;
  const volumes = onModel.map((volume) => ({
    ...volume,
    offset: [volume.offset[0] - cgRight, volume.offset[1] - cgUp, volume.offset[2] - cgNose] as const,
  }));
  const entry = { volumes, hullRadiusM: hullRadius(volumes) };
  placed.set(frame, entry);
  return entry;
}

export function createDamageState(): DamageState {
  return {
    integrity: 1,
    subsystems: {
      cockpit: 1,
      "forward-fuselage": 1,
      "left-wing": 1,
      "right-wing": 1,
      engine: 1,
      tail: 1,
    },
    fuelLeakKgS: 0,
    fire: 0,
    pilotIncapacitated: false,
    hitsTaken: 0,
    radar: 1,
  };
}

/**
 * Chance, per hit at full severity, that it breaks a system the pilot then
 * has to fly without. A round at a quarter of its energy has a quarter of it.
 */
export const SYSTEM_FAILURE = {
  /** A forward-fuselage hit takes the radar down a step: half range, then out. */
  radar: 0.4,
  /** A wing hit cuts the release circuits to every weapon on that wing. */
  stores: 0.3,
  /** A cockpit hit blanks the HUD's weapon symbology. */
  hud: 0.5,
} as const;

/**
 * A second uniform number from a roll already drawn, so a system failure
 * takes nothing from the seeded stream and every other draw stays where it was.
 */
export function systemRoll(roll: number, salt = 0) {
  return (roll * 0x1_0000 * (2 * salt + 1)) % 1;
}

/** Systems a hit on this part of the airframe can break. */
export function breakSystems(jet: AircraftState, subsystem: Subsystem, severity: number, roll: number, time: number) {
  const fails = (chance: number) => roll < Math.min(0.9, chance * severity);
  const d = jet.damage;
  if (subsystem === "forward-fuselage") {
    if (d.radar > 0 && fails(SYSTEM_FAILURE.radar)) d.radar = d.radar > 0.5 ? 0.5 : 0;
  } else if (subsystem === "cockpit") {
    if (d.hudFailedAt === undefined && fails(SYSTEM_FAILURE.hud)) d.hudFailedAt = time;
  } else if (subsystem === "left-wing" || subsystem === "right-wing") {
    if (jet.stores.inventory && fails(SYSTEM_FAILURE.stores) &&
        failWing(jet.stores.inventory, subsystem === "left-wing" ? "left" : "right")) syncMissiles(jet.stores);
  }
}

/** How hard a gun round hits, as `applyHit` scales it. */
export function hitSeverity(energyFraction: number, damageScale = 1) {
  return clamp(energyFraction, 0.25, 1) * damageScale;
}

export function volumeCenter(
  volume: HitVolume,
  position: Vector3,
  right: Vector3,
  up: Vector3,
  nose: Vector3,
): Vector3 {
  return position
    .clone()
    .addScaledVector(right, volume.offset[0])
    .addScaledVector(up, volume.offset[1])
    .addScaledVector(nose, volume.offset[2]);
}

/** `damageScale` is the round against a 20 mm one: a 30 mm shell does about twice the harm. */
export function applyHit(
  damage: DamageState,
  volume: HitVolume,
  energyFraction: number,
  roll: number,
  damageScale = 1,
): void {
  const scale = hitSeverity(energyFraction, damageScale);
  damage.hitsTaken += 1;
  damage.integrity = Math.max(0, damage.integrity - volume.integrityLoss * scale);
  damage.subsystems[volume.subsystem] = Math.max(
    0,
    damage.subsystems[volume.subsystem] - volume.subsystemLoss * scale,
  );
  damage.fuelLeakKgS += volume.fuelLeakKgS * scale;
  if (volume.pilotKillChance > 0 && roll < volume.pilotKillChance * scale) {
    damage.pilotIncapacitated = true;
  }
}

export function brokenAirframe(damage: DamageState) {
  return damage.integrity <= 0 ||
    (damage.subsystems["left-wing"] <= 0 && damage.subsystems["right-wing"] <= 0);
}

export function isDestroyed(damage: DamageState): boolean {
  return damage.pilotIncapacitated || brokenAirframe(damage);
}

/** Physical end of flight. A score or boundary ruling cannot write off a
 * healthy jet. The same transition handles immediate and delayed loss. */
export function resolveLoss(
  state: MatchState, jet: AircraftState, event?: { impact?: boolean; position?: SimEvent["position"] },
) {
  if (!jet.alive || !isDestroyed(jet.damage)) return false;
  jet.alive = false;
  if (event?.impact) {
    jet.destroyedReason = "terrain impact";
    state.events.push({time:state.time, type:"ground-impact", actorId:jet.id, position:event.position});
  } else {
    jet.destroyedWeapon = jet.lastHit;
    jet.destroyedBy = jet.lastHit?.by;
    jet.destroyedReason = brokenAirframe(jet.damage) ? "airframe destroyed" : "pilot incapacitated";
    state.events.push({
      time:state.time, type:"kill", actorId:jet.destroyedBy, targetId:jet.id,
      detail:jet.destroyedReason, ...(event?.position && {position:event.position}),
    });
  }
  return true;
}

export function groundLoss(state: MatchState, jet: AircraftState) {
  if (!jet.alive) return;
  jet.damage.integrity = 0;
  resolveLoss(state,jet,{impact:true,position:jet.position.toArray()});
}

/**
 * A blast-fragmentation warhead going off near the aeroplane.
 *
 * Each part of the airframe is hurt by how close the burst was to it, falling
 * away to nothing at the lethal radius and squared so that a near miss is much
 * worse than a far one. A burst inside a few metres takes the jet apart; one
 * at the edge of the fuze's reach cripples it.
 */
export function applyBlast(
  damage: DamageState,
  burst: Vector3,
  position: Vector3,
  right: Vector3,
  up: Vector3,
  nose: Vector3,
  lethalRadiusM: number,
  roll: number,
  volumes: readonly HitVolume[] = HIT_VOLUMES,
  onPart?: (volume: HitVolume, severity: number, index: number) => void,
): number {
  const before = damage.integrity;
  let struck = false;
  for (const [index, volume] of volumes.entries()) {
    const centre = volumeCenter(volume, position, right, up, nose);
    const distance = Math.max(0, centre.distanceTo(burst) - volume.radiusM);
    const exposure = clamp(1 - distance / lethalRadiusM, 0, 1) ** 2;
    if (exposure <= 0) continue;
    struck = true;
    damage.integrity = Math.max(0, damage.integrity - 0.9 * exposure);
    damage.subsystems[volume.subsystem] = Math.max(0, damage.subsystems[volume.subsystem] - 1.5 * exposure);
    damage.fuelLeakKgS += volume.fuelLeakKgS * 3 * exposure;
    if (volume.pilotKillChance > 0 && roll < volume.pilotKillChance * 1.5 * exposure) {
      damage.pilotIncapacitated = true;
    }
    onPart?.(volume, 1.5 * exposure, index);
  }
  if (struck) damage.hitsTaken += 1;
  return before - damage.integrity;
}

// Game damage coefficients. A weakened surface can survive low loading
// but lose more of its remaining structure under sustained bending.
export function progressDamage(jet: AircraftState, dt: number, designLoad: number) {
  const d = jet.damage;
  const parts = d.subsystems;
  if (!d.hitsTaken && !d.fire) return;
  const load = Math.abs(jet.loadFactor) / designLoad;
  for (const part of ["left-wing", "right-wing", "tail"] as const) {
    const health = parts[part];
    if (health <= 0 || health === 1) continue;
    const excess = Math.max(0, load - (.11 + health));
    const loss = Math.min(health, dt * excess * excess * (1 - health) * 1.6);
    parts[part] -= loss;
    d.integrity = Math.max(0, d.integrity - .2 * loss);
  }

  // An engine fire has thermal inertia. Heat propagates to the surrounding
  // structure. Fuel exhaustion cools it and cannot restore lost structure.
  const fuel = jet.engine.fuelKg > 0 && d.fuelLeakKgS > 0;
  const heat = fuel ? clamp((.45 - parts.engine) * 3, 0, 1) * (.4 + .6 * jet.controls.throttle) : 0;
  d.fire = heat + ((d.fire ?? 0) - heat) * Math.exp(-dt / (heat > d.fire ? 1.8 : 3));
  if (d.fire > 0) {
    const burn = dt * d.fire;
    parts.engine = Math.max(0, parts.engine - burn * .055);
    parts.tail = Math.max(0, parts.tail - burn * .013);
    d.integrity = Math.max(0, d.integrity - burn * .024);
  }
}

export function damageEffects(d: DamageState) {
  const s = d.subsystems;
  const left = 1 - s["left-wing"], right = 1 - s["right-wing"];
  const wingLoss = (left + right) * .5;
  const controls = .35 + .65 * s["forward-fuselage"];
  return {
    // Opposite wings act at opposite moment arms. Roll follows the
    // *signed* lift coefficient, so negative lift reverses the effect.
    differential: right - left,
    lift: 1 - .62 * wingLoss,
    drag: .061 * wingLoss + .023 * (1 - s.tail) + .019 * (1 - s["forward-fuselage"]),
    pitch: controls * (.24 + .76 * s.tail),
    roll: controls * (1 - .84 * wingLoss),
    yaw: controls * (.08 + .92 * s.tail),
  };
}

export type LossKind = "impact" | "breakup" | "disabled";

// Retiring from a match is distinct from physical loss of the airframe.
export function lossKind(jet: Pick<AircraftState, "alive" | "destroyedReason" | "damage">): LossKind | undefined {
  if (jet.alive) return;
  if (jet.destroyedReason === "terrain impact") return "impact";
  if (jet.destroyedReason === "hard deck violation" || jet.destroyedReason === "left the arena") return;
  if (jet.damage.pilotIncapacitated && !brokenAirframe(jet.damage)) return "disabled";
  if (jet.destroyedReason || isDestroyed(jet.damage)) return "breakup";
}

// Compact, optional condition record. Undamaged aircraft need no extra
// payload in saved flights. Zero means that the section has failed.
export type Condition = [number, number, number, number, number, number, number, number];
export function condition(d: DamageState): Condition | undefined {
  if (d.hitsTaken === 0 && d.integrity === 1 && !d.fire) return;
  const s = d.subsystems;
  return [s["left-wing"], s["right-wing"], s.tail, s.engine, s["forward-fuselage"],
    s.cockpit, d.fuelLeakKgS, d.fire ?? 0];
}

export function readCondition(values: Condition | undefined, integrity: number): DamageState {
  const damage = createDamageState();
  damage.integrity = integrity;
  if (values) {
    const s = damage.subsystems;
    [s["left-wing"], s["right-wing"], s.tail, s.engine, s["forward-fuselage"],
      s.cockpit, damage.fuelLeakKgS, damage.fire] = values;
  }
  return damage;
}
