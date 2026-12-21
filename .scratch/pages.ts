import { chromium } from "playwright";
const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5173";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
for (const path of ["leaderboard", "matches"]) {
  await page.goto(`${BASE}/${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2_500);
  await page.screenshot({ path: `.scratch/shots/${path}.png` });
  console.log(path);
}
await browser.close();
