import { airStore } from "../../sim/loadout";
import { pilotStrain } from "../strain";
import type { DogfightViewer } from "../../viewer";
import { gearExtension } from "../../sim/runway";
import { useEffect, useRef, useState, type RefObject } from "react";
import { rwrContacts } from "../../sim/rwr";
import { airframe } from "../../sim/airframes";
import type { AircraftState, MatchState } from "../../sim/types";
import type { Sortie } from "../../sim/sortie";

const STORAGE = "dogfight.volume";
function savedLevel() {
  try {
    const n = Number(localStorage.getItem(STORAGE) ?? 65);
    if (Number.isFinite(n) && n >= 0 && n <= 100) return n;
  } catch { /* Storage may be disabled. */ }
  return 65;
}

// An idling engine makes sound at zero commanded power. An engine
// that has failed or exhausted its fuel has no idle tone.
export function audiblePower(jet: Pick<AircraftState,"engine" | "damage">) {
  const health = jet.damage.subsystems.engine;
  if (jet.engine.fuelKg <= 0 || health <= 0) return;
  return Math.min(1,jet.engine.power) * health;
}

interface DeckSound {
  part: "rail" | "wire";
  travel: number;
  speed: number;
}

interface AirfieldSample {
  source: Sortie;
  time: number;
  onGround: boolean;
  gear: number;
  deck?: DeckSound;
}

// A new air start and a restored checkpoint are already in progress. Only
// changes between consecutive samples of the same flight produce sounds.
export function airfieldAudio(source: Sortie, time: number, last?: AirfieldSample) {
  const onGround = source.phase !== "flight";
  const gear = gearExtension(source);
  const previous = last?.source === source && last.time <= time ? last : undefined;
  // Copy travelled distance by value. The flight mutates hardware in
  // place and an audio tick need not coincide with a simulation tick.
  const {cable,shuttle} = source.carrier ?? {};
  let deck: DeckSound | undefined;
  if (cable) deck = {part:"wire",travel:cable.payout/2,speed:0};
  else if (shuttle?.release !== undefined) deck = {part:"rail",travel:shuttle.travel,speed:0};
  if (deck && previous?.deck?.part === deck.part) {
    const dt = time-previous.time;
    deck.speed = dt > 0 ? Math.max(0,(deck.travel-previous.deck.travel)/dt) : previous.deck.speed;
  }
  return {
    source, time, onGround, gear, deck,
    hardware: previous && previous.deck?.part !== deck?.part ? deck?.part ?? "release" : undefined,
    touchdown: previous?.onGround === false && onGround,
    gearStopped: !!previous && previous.gear !== gear && (gear === 0 || gear === 1),
    passed: previous && source.vehicles.find(v => v.cleared !== undefined && v.cleared > previous.time)?.kind,
    fresh: !previous,
  };
}

export function useCockpitAudio(
  stateRef: RefObject<MatchState | undefined>, followId: string, enabled: boolean,
  aftermath?: RefObject<DogfightViewer | undefined>,
) {
  const [volume, setVolume] = useState(savedLevel);
  const previous = useRef(65);
  const level = useRef(0);
  const spectator = useRef(aftermath);
  spectator.current = aftermath;
  level.current = enabled || aftermath ? volume / 100 : 0;
  useEffect(() => {
    if (volume) previous.current = volume;
    try { localStorage.setItem(STORAGE, String(volume)); } catch { /* session only */ }
  }, [volume]);

  useEffect(() => {
    let context: AudioContext | undefined;
    let mix: ReturnType<typeof createMix> | undefined;
    const start = () => {
      if (typeof AudioContext === "undefined") return;
      try {
        context ??= new AudioContext();
        mix ??= createMix(context);
        if (context.state !== "running") void context.resume().catch(() => {});
      } catch {
        void context?.close();
        context = undefined;
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      start();
      if (e.code === "KeyM" && !e.defaultPrevented && !document.querySelector("dialog[open]") &&
          !(e.target instanceof HTMLElement && e.target.closest("input, textarea, select"))) {
        setVolume(value => value ? 0 : previous.current);
      }
    };
    let lastField: AirfieldSample | undefined;
    let previousAmmo: number | undefined;
    let previousTime = 0;
    let hits = 0;
    let lost = false;
    let struck = false;
    const update = () => {
      if (!mix || !context) return;
      const state = stateRef.current;
      const own = state?.aircraft.find(a => a.id === followId);
      const now = context.currentTime;
      if (!state || !own || !level.current || document.hidden) {
        lastField = undefined;
        previousAmmo = undefined;
        mix.silence(now);
        return;
      }
      if (spectator.current && !own.alive) {
        const motion = spectator.current.current?.wreckMotion;
        if (!motion) {
          mix.silence(now);
          return;
        }
        mix.aftermath(now, level.current, motion.speed, motion.power);
        if (motion.impacted && !struck) mix.impact(now, .17 + .43*motion.severity);
        else if (!lost) mix.impact(now, .39);
        struck = motion.impacted;
        lost = true;
        return;
      }
      if (state.finished || !own.alive) {
        mix.silence(now);
        return;
      }
      lost = struck = false;
      const sortie = state.sortie;
      // Follow actual game output. Pauses, checkpoint restores, rearming
      // and empty presses must not create phantom sound.
      const firing = previousAmmo !== undefined && own.roundsThisBurst > 0 && own.ammo > 0 && state.time > previousTime &&
          (!sortie || lastField?.source === sortie);
      if (firing) {
        const gun = airframe(own.airframe).gun;
        mix.gun(now, gun.ratePerSecond * (gun.initialRateFraction + (1 - gun.initialRateFraction) * own.gunSpin),
          gun.projectileDiameterM);
      } else mix.gunOff(now);
      previousAmmo = own.ammo;
      previousTime = state.time;
      if (sortie) {
        const sample = airfieldAudio(sortie,state.time,lastField);
        if (sample.fresh) hits = own.damage.hitsTaken;
        mix.deck(now,sample.deck);
        if (sample.hardware) mix.impact(now,sample.hardware === "release" ? .13 : .33);
        else if (sample.touchdown) mix.impact(now, .24);
        if (sample.gearStopped) mix.impact(now, .10);
        if (sample.passed === "Ring") mix.passThrough(now);
        else if (sample.passed) mix.impact(now, .32);
        lastField = sample;
      }
      if (own.damage.hitsTaken > hits) mix.impact(now, .26);
      hits = own.damage.hitsTaken;
      const threats = sortie ? sortie.opponents.length > 0 || sortie.stores.air.length > 0 : own.stores.missileStations > 0;
      const warning = threats && rwrContacts(state, own.id).some(c => c.kind === "missile");
      const seeking = own.stores.missiles > 0 && (!sortie || !!airStore(sortie.stores));
      const power = audiblePower(own);
      const muffled = level.current * (1 - .75 * Math.max(0, (pilotStrain.grey - .5) / .5));
      mix.play(now, muffled, power, own.velocity.length(), own.engine.afterburner && (power ?? 0) > .25,
        seeking ? own.seeker.tone : "off", own.seeker.signal, warning);
      mix.strain(now, pilotStrain.effort, pilotStrain.out ? 0 : pilotStrain.grey);
    };
    if (navigator.userActivation?.hasBeenActive) start();
    window.addEventListener("pointerdown", start);
    window.addEventListener("pointerup", start);
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", update);
    const timer = window.setInterval(update, 33);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("pointerup", start);
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", update);
      void context?.close();
    };
  }, [stateRef, followId]);
  return {volume, setVolume};
}

// A single continuous sound graph. Change envelopes only on transitions, so
// a held cue gets one attack and a quiet sustain, even on low frame rates.
export function createMix(ctx: BaseAudioContext, random = Math.random) {
  function gain(value = 0) {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  }
  function osc(hz: number, type: OscillatorType = "sine") {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.value = hz;
    node.start();
    return node;
  }
  function tremolo(hz: number, depth: number) {
    const node = gain(1 - depth);
    osc(hz).connect(gain(depth)).connect(node.gain);
    return node;
  }
  const master = gain();
  master.connect(ctx.destination);
  const wind = gain(), engine = gain(), growl = gain(), lock = gain(), warning = gain();
  for (const voice of [wind, engine, growl, lock, warning]) voice.connect(master);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; ++i) samples[i] = random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  noise.start();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  noise.connect(filter).connect(wind);
  const spool = osc(75);
  spool.connect(engine);
  const whistle = osc(420);
  whistle.connect(gain(.23)).connect(engine);

  const buzz = osc(220, "triangle");
  const ripple = tremolo(19, .36);
  buzz.connect(ripple).connect(growl);
  noise.connect(gain(.09)).connect(ripple);
  const chime = tremolo(7, .07);
  osc(720, "triangle").connect(chime).connect(lock);
  osc(1080).connect(gain(.18)).connect(chime);
  osc(490).connect(tremolo(4, .49)).connect(warning);

  // One pulse for each round: a saw at the rate of fire, shaped into a sharp
  // attack and a short decay. A rotary gun runs together into a buzz and a
  // slow cannon stays as separate reports.
  const rattle = gain();
  const shots = gain(0);
  const cadence = osc(100, "sawtooth");
  const shape = ctx.createWaveShaper();
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; ++i) curve[i] = ((curve.length - 1 - i) / (curve.length - 1)) ** 5;
  shape.curve = curve;
  cadence.connect(shape).connect(shots.gain);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 880;
  band.Q.value = .68;
  noise.connect(band).connect(shots).connect(rattle).connect(master);
  const thump = gain(.5);
  osc(82,"triangle").connect(thump).connect(shots);
  const bump = gain();
  const body = ctx.createBiquadFilter();
  body.frequency.value = 310;
  noise.connect(body).connect(bump).connect(master);
  osc(68).connect(gain(.28)).connect(bump);
  const breath = gain();
  const mouth = ctx.createBiquadFilter();
  mouth.type = "bandpass";
  mouth.frequency.value = 1150;
  mouth.Q.value = .9;
  noise.connect(mouth).connect(breath).connect(master);
  let breathPhase = 0;
  let breathTime: number | undefined;
  let rush: { filter:BiquadFilterNode; level:GainNode } | undefined;
  let slide: {filter:BiquadFilterNode; level:GainNode; resonance:OscillatorNode} | undefined;
  const last = new Map<AudioParam, number>();
  function fade(param: AudioParam, value: number, now: number, tau = .04) {
    if (last.get(param) === value) return;
    last.set(param, value);
    param.setTargetAtTime(value, now, tau);
  }
  let locked = false;
  function cue(on: boolean, now: number) {
    if (on === locked) return;
    locked = on;
    lock.gain.cancelScheduledValues(now);
    lock.gain.setTargetAtTime(on ? .078 : 0, now, .014);
    if (on) lock.gain.setTargetAtTime(.035, now + .085, .095);
  }
  // The rail winds up while the wire winds down. Drive both from actual
  // travel so an idle hold, a miss or a stopped jet falls silent.
  function deck(now:number, motion?:DeckSound) {
    const speed = Math.min(95,Math.round(motion?.speed ?? 0));
    if (!motion || !speed) {
      if (slide) fade(slide.level.gain,0,now,.06);
      return;
    }
    if (!slide) {
      const filter = ctx.createBiquadFilter(), level = gain(), resonance = osc(80,"triangle");
      filter.type = "bandpass";
      filter.Q.value = 1.3;
      noise.connect(filter).connect(level).connect(master);
      resonance.connect(gain(.085)).connect(level);
      slide = {filter,level,resonance};
    }
    const wire = motion.part === "wire";
    fade(slide.filter.frequency,(wire ? 470 : 155) + speed*(wire ? 20 : 11),now);
    fade(slide.resonance.frequency,(wire ? 136 : 46) + speed*(wire ? 4.4 : 1.8),now);
    fade(slide.level.gain,Math.min(.235,Math.sqrt(speed)*.031),now,.024);
  }
  return {
    deck,
    gun(now: number, roundsPerSecond: number, calibreM: number) {
      const heavy = calibreM > .025;
      fade(cadence.frequency, Math.round(roundsPerSecond), now, .03);
      fade(band.frequency, heavy ? 520 : 1050, now, .01);
      fade(thump.gain, heavy ? .9 : .4, now, .01);
      fade(rattle.gain, heavy ? .42 : .34, now, .004);
    },
    gunOff(now: number) {
      fade(rattle.gain, 0, now, .02);
    },
    passThrough(now: number) {
      if (!rush) {
        rush = {filter:ctx.createBiquadFilter(),level:gain()};
        rush.filter.type="bandpass";
        rush.filter.Q.value=.75;
        noise.connect(rush.filter).connect(rush.level).connect(master);
      }
      const frequency=rush.filter.frequency, envelope=rush.level.gain;
      frequency.cancelScheduledValues(now);
      frequency.setValueAtTime(850,now);
      frequency.exponentialRampToValueAtTime(210,now+.26);
      envelope.cancelScheduledValues(now);
      envelope.setTargetAtTime(.22,now,.033);
      envelope.setTargetAtTime(0,now+.085,.052);
    },
    impact(now: number, amplitude: number) {
      bump.gain.cancelScheduledValues(now);
      bump.gain.setTargetAtTime(amplitude, now, .006);
      bump.gain.setTargetAtTime(0, now + .025, amplitude * .45);
    },
    aftermath(now: number, volume: number, speed: number, power: number) {
      deck(now);
      cue(false, now);
      fade(master.gain, volume, now);
      for (const voice of [growl, warning]) fade(voice.gain, 0, now, .024);
      fade(engine.gain, .019*power, now, .12);
      if (power) fade(spool.frequency, 56 + power * 81, now, .32);
      const air = Math.min(1, Math.round(speed/4)/65);
      fade(filter.frequency, 210 + 640*air, now);
      fade(wind.gain, .22*air, now, .09);
    },
    strain(now: number, effort: number, grey: number) {
      const dt = breathTime === undefined ? 0 : Math.min(.2, Math.max(0, now - breathTime));
      breathTime = now;
      const labour = Math.max(effort, grey);
      breathPhase = (breathPhase + dt * (.3 + .75 * labour)) % 1;
      const inhale = breathPhase < .38;
      const stroke = Math.sin(Math.PI * (inhale ? breathPhase / .38 : (breathPhase - .38) / .62));
      const level = labour < .04 ? 0 : (.012 + .075 * labour) * Math.max(0, stroke) ** (inhale ? 1 : 2.2);
      breath.gain.setTargetAtTime(level, now, .04);
      mouth.frequency.setTargetAtTime(inhale ? 1500 : 950, now, .08);
    },
    silence(now: number) {
      breath.gain.setTargetAtTime(0, now, .03);
      deck(now);
      fade(master.gain, 0, now, .012);
      cue(false, now);
    },
    play(now: number, volume: number, throttle: number | undefined, speed: number, ab: boolean,
         tone: string, signal: number, warn: boolean) {
      const air = Math.min(1, Math.round(speed / 5) / 90);
      const running = throttle !== undefined;
      const power = Math.round((throttle ?? 0) * 100) / 100;
      fade(master.gain, volume, now);
      fade(engine.gain, running ? .006 + power * .019 : 0, now, .21);
      fade(spool.frequency, 56 + power * 81, now, .32);
      fade(whistle.frequency, 325 + power * 366, now, .41);
      fade(filter.frequency, 240 + air * 950 + power * 260, now, .24);
      const flow = .03*Math.min(1,air*8) + air*.13;
      const exhaust = running ? .01 + power*.08 + (ab ? .09 : 0) : 0;
      fade(wind.gain, flow + exhaust, now, .18);
      const strength = Math.min(1, Math.max(0, signal));
      fade(buzz.frequency, tone === "growl" ? 265 + Math.round(180 * strength) : 206, now);
      fade(growl.gain, tone === "growl" ? .029 + .04 * strength : tone === "search" ? .013 : 0, now);
      cue(tone === "lock", now);
      fade(warning.gain, warn ? .074 : 0, now);
    },
  };
}
