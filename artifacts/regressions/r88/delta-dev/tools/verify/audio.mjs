// Render the game's mixer to PCM in a native, offline Node audio context.
// See README.md for the optional dependency. No speakers or browser needed.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Random } from "../../src/sim/random.ts";
import { createMix } from "../../src/ui/hooks/useCockpitAudio.ts";

const require = createRequire(import.meta.url);
const runtime = require.resolve("node-web-audio-api", {paths:[".scratch/verify-audio",process.cwd()]});
const { OfflineAudioContext } = await import(pathToFileURL(runtime).href);

for (const hz of [44100,48000]) {
  const rng = new Random(20261212);
  const context = new OfflineAudioContext(1,11*hz,hz);
  const mix = createMix(context,() => rng.next());
  // Idle, power loss at rest, a continuous game cue and its release.
  mix.play(0,1,0,0,false,"off",0,false);
  mix.play(1,1,undefined,0,false,"off",0,false);
  mix.burst(1.56,1);
  mix.passThrough(2.02);
  for (let i=0; i<60; i++) mix.play(3+i/30,1,undefined,0,false,"lock",1,false);
  mix.aftermath(5,1,0,0);
  // A second flight ends in a high-speed breakup and ground contact.
  mix.play(6,1,1,340,true,"growl",1,true);
  for (let i=0;i<24;i++) mix.burst(6.04+i/30,4);
  mix.impact(6.65,.26);
  mix.aftermath(7,1,320,0);
  mix.impact(7,.39);
  mix.aftermath(8,1,0,0);
  mix.impact(8,.6);
  mix.silence(9);

  const samples = (await context.startRendering()).getChannelData(0);
  const rms = (a,b) => {
    const window = samples.subarray(Math.round(a*hz),Math.round(b*hz));
    return Math.sqrt(window.reduce((sum,x) => sum+x*x,0)/window.length);
  };
  const peak = samples.reduce((max,x) => Math.max(max,Math.abs(x)),0);
  assert(peak > .05 && peak < 1,"invalid samples, clipping or no output");
  assert(rms(.6,.95) > .002,"idle missing");
  assert(rms(1.564,1.579) > .015 && rms(1.82,1.88) < .0001,"short tap missing or stuck on");
  assert(rms(2.07,2.12) > .009 && rms(2.46,2.51)<.0002,"ring airflow or decay missing");
  assert(rms(2.7,2.95) < rms(.6,.95)*.001,"engine tone did not decay");
  const attack = rms(3.05,3.085), sustain = rms(4.5,4.95);
  assert(sustain > .005 && attack > 1.6*sustain,"missing attack or repeated lock cue");
  assert(rms(5.25,5.95) < sustain*.0001,"cue survives the loss");
  assert(rms(7.7,7.95) > .006,"airflow missing");
  assert(rms(8.01,8.05) > 2*rms(7.7,7.95),"contact missing");
  assert(rms(9.3,11) < 1e-8,"audio leaking through results");
  console.log(hz+" Hz, "+samples.length+" samples, peak "+peak.toFixed(4)+
    ", attack/sustain "+(attack/sustain).toFixed(2)+", transitions passed");
}
