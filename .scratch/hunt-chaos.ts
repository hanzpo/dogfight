import { chromium } from "playwright";

const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5173";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  if (/WebGL: context lost/i.test(m.text())) return;
  errors.push(`console: ${m.text()}`);
});
page.on("response", (r) => {
  if (r.url().includes("/api/") && r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`);
});

await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(4_000);

const simTime = () => page.evaluate(() => Number(document.querySelector("#app")?.getAttribute("data-sim-time") ?? 0));
const views = ["free", "chase", "track", "arena", "cockpit"];
const schemes = ["keyboard", "mouse", "gamepad"];
const pilots = ["human", "basic", "basic-pursuit"];

let step = 0;
for (let round = 0; round < 3; round += 1) {
  for (const view of views) {
    await page.selectOption("#view", view);
    await page.selectOption("#control-scheme", schemes[step % schemes.length]!);
    await page.selectOption("#blue-pilot", pilots[step % pilots.length]!);
    await page.click(step % 2 ? "#follow" : "#follow-blue");
    await page.selectOption("#speed", ["1", "4", "16"][step % 3]!).catch(() => {});
    if (step % 4 === 3) await page.click("#pause");
    if (step % 4 === 0) await page.click("#restart").catch(() => {});
    await page.mouse.move(700, 450);
    await page.mouse.wheel(0, step % 2 ? -400 : 400);
    await page.waitForTimeout(500);
    step += 1;
  }
}

// Leave it in a state that must still be running.
await page.selectOption("#view", "free");
await page.selectOption("#control-scheme", "keyboard");
await page.selectOption("#blue-pilot", "basic");
const paused = await page.getAttribute("#app", "data-sim-status");
if (paused === "paused") await page.click("#pause");
await page.waitForTimeout(1_500);
const before = await simTime();
await page.waitForTimeout(3_000);
const after = await simTime();

console.log(`${step} transitions`);
console.log(`sim advanced: ${before.toFixed(1)}s -> ${after.toFixed(1)}s`, after > before ? "OK" : "STUCK");
console.log(`status: ${await page.getAttribute("#app", "data-sim-status")}`);
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].slice(0, 10).join("\n")}` : "no errors");
await page.screenshot({ path: ".scratch/shots/chaos.png" });
await browser.close();
