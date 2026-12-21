import { chromium } from "playwright";
const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5174";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(5_000);
await page.click("#pause");
await page.waitForTimeout(1_000);
for (const view of ["free", "chase", "track", "arena"]) {
  await page.selectOption("#view", view);
  await page.waitForTimeout(2_500);
  const out = await page.evaluate(() => {
    const d = document.querySelector<HTMLElement>("#app")!.dataset;
    return { camera: d["camera"], w: Number(d["subjectMaxX"]) - Number(d["subjectMinX"]) };
  });
  console.log(view.padEnd(6), out.camera, "width", out.w.toFixed(3));
}
await browser.close();
