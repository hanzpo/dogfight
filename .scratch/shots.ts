import { chromium } from "playwright";

const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5173";
const OUT = ".scratch/shots";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.selectOption("#blue-pilot", "basic-pursuit").catch(() => {});
await page.selectOption("#red-pilot", "energy-fighter").catch(() => {});
await page.waitForTimeout(6_000);
for (const view of ["chase", "track", "arena", "cockpit", "free"]) {
  await page.selectOption("#view", view);
  await page.waitForTimeout(3_000);
  await page.screenshot({ path: `${OUT}/${view}.png` });
  console.log(view);
}
await browser.close();
