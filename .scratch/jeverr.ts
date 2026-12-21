import { chromium } from "playwright";
const BASE = process.env["UI_CHECK_URL"] ?? "https://dogfight.hanzpo.com";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const notes: string[] = [];
page.on("console", (m) => { if (m.type() === "error") notes.push(`console: ${m.text()}`); });
page.on("pageerror", (e) => notes.push(`pageerror: ${e.message}`));
page.on("response", async (r) => {
  if (r.url().includes("/api/") && r.status() >= 400) {
    notes.push(`HTTP ${r.status()} ${r.url()} -> ${(await r.text().catch(() => "")).slice(0, 300)}`);
  }
});
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(3_000);
const options = await page.locator("#red-pilot option").allTextContents();
console.log("opponent options:", options);
const jev = options.find((o) => o.toLowerCase().includes("jev"));
if (jev) await page.selectOption("#red-pilot", { label: jev });
await page.waitForTimeout(12_000);
console.log("decision-error:", await page.locator(".decision-error").allTextContents());
console.log("notices:", await page.locator(".notice").allTextContents());
console.log(notes.slice(0, 12).join("\n"));
await page.screenshot({ path: ".scratch/shots/jev-error.png" });
await browser.close();
