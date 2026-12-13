import { expect, it } from "vitest";
import { pilotVision, restedPilot, stepPilot, type PilotBody } from "../src/sim/physiology";

function hold(body: PilotBody, g: number, seconds: number) {
  for (let t = 0; t < seconds; t += 1 / 60) body = stepPilot(body, g, 1 / 60);
  return body;
}

function secondsToBlackout(g: number, limit = 600) {
  let body = restedPilot();
  for (let t = 0; t < limit; t += 1 / 60) {
    body = stepPilot(body, g, 1 / 60);
    if (body.outS > 0) return t;
  }
  return Infinity;
}

it("leaves vision clear in sustained moderate turns", () => {
  const vision = pilotVision(hold(restedPilot(), 5, 300));
  expect(vision.grey).toBe(0);
  expect(vision.out).toBe(false);
});

it("blacks out sooner at higher load", () => {
  const nine = secondsToBlackout(9);
  const seven = secondsToBlackout(7);
  expect(nine).toBeGreaterThan(8);
  expect(nine).toBeLessThan(16);
  expect(seven).toBeGreaterThan(nine * 2);
  expect(secondsToBlackout(6)).toBeGreaterThan(60);
});

it("narrows vision before the pilot loses consciousness", () => {
  let body = restedPilot();
  let warned = 0;
  for (let t = 0; t < 30 && body.outS === 0; t += 1 / 60) {
    body = stepPilot(body, 9, 1 / 60);
    if (body.outS === 0 && pilotVision(body).grey > .1) warned += 1 / 60;
  }
  expect(warned).toBeGreaterThan(3);
});

it("recovers when the load comes off before blackout", () => {
  const strained = hold(restedPilot(), 9, 8);
  expect(pilotVision(strained).grey).toBeGreaterThan(.2);
  expect(pilotVision(hold(strained, 1, 12)).grey).toBe(0);
});

it("keeps the pilot out for a few seconds, then lets vision return", () => {
  let body = hold(restedPilot(), 9, 20);
  expect(pilotVision(body).out).toBe(true);
  body = hold(body, 1, 6);
  expect(pilotVision(body).out).toBe(false);
  expect(pilotVision(body).grey).toBeGreaterThan(.3);
  expect(pilotVision(hold(body, 1, 10)).grey).toBe(0);
});

it("reddens vision under sustained negative load only", () => {
  expect(pilotVision(hold(restedPilot(), -3, 6)).red).toBeGreaterThan(.8);
  expect(pilotVision(hold(restedPilot(), -.5, 30)).red).toBeLessThan(.01);
  expect(pilotVision(hold(hold(restedPilot(), -3, 6), 1, 15)).red).toBeLessThan(.02);
});
