import { chromium } from "playwright";
const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5173";
const browser = await chromium.launch();
for (const [w, h] of [[1280, 800], [1024, 768]] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.waitForTimeout(7_000);
  await page.screenshot({ path: `.scratch/shots/live-${w}.png` });
  await page.close();
  console.log(w);
}
await browser.close();
