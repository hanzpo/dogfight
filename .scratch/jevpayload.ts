import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const BASE = process.env["UI_CHECK_URL"] ?? "https://dogfight.hanzpo.com";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
let saved = false;
page.on("request", (request) => {
  if (saved || !request.url().endsWith("/api/decide")) return;
  const body = request.postData();
  if (body) { writeFileSync(".scratch/decide-body.json", body); saved = true; }
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(3_000);
await page.selectOption("#red-pilot", { label: "jev/jev-latest · manoeuvres · free" });
await page.waitForTimeout(9_000);
await browser.close();
console.log(saved ? "captured" : "no request captured");
