import { chromium } from "playwright";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
let ok = 0;
let bad = 0;
page.on("response", (r) => {
  if (!r.url().endsWith("/api/decide")) return;
  if (r.status() === 200) ok += 1; else bad += 1;
});
await page.goto("https://dogfight.hanzpo.com", { waitUntil: "networkidle" });
await page.waitForTimeout(3_000);
await page.selectOption("#red-pilot", { label: "jev/jev-latest · manoeuvres · free" });
await page.waitForTimeout(20_000);
console.log(`decisions: ${ok} ok, ${bad} failed`);
console.log("command:", (await page.locator(".details").innerText()).split("\n").slice(0, 8).join(" | "));
await page.screenshot({ path: ".scratch/shots/jev-live.png" });
await browser.close();
