import { chromium } from "playwright";

const BASE = process.env["UI_CHECK_URL"] ?? "http://localhost:5173";
const OVERLAP = `(() => {
  const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect(); return r.width && r.height ? {l:r.x,t:r.y,r:r.x+r.width,b:r.y+r.height} : null; };
  const named = { controls: rect('.controls'), details: rect('.details'), topbar: rect('.topbar'), strip: rect('.flight-strip') };
  const hits = [];
  const keys = Object.keys(named);
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = named[keys[i]], b = named[keys[j]];
    if (a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) hits.push(keys[i] + ' over ' + keys[j]);
  }
  const canvas = document.querySelector('canvas');
  const cr = canvas ? canvas.getBoundingClientRect() : null;
  const d = document.querySelector('#app').dataset;
  return {
    hits,
    canvasFits: cr ? Math.abs(cr.width - innerWidth) <= 2 && Math.abs(cr.height - innerHeight) <= 2 : false,
    offRight: Math.max(0, (named.controls?.r ?? 0) - innerWidth),
    offBottom: Math.max(0, (named.controls?.b ?? 0) - innerHeight),
    subjectOk: Number.isFinite(Number(d.subjectScreenX)),
    scrollX: document.documentElement.scrollWidth > innerWidth + 2,
  };
})()`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error" && !/context lost/i.test(m.text())) errors.push(m.text()); });
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(5_000);

for (const [w, h] of [[1920, 1080], [1440, 900], [1280, 720], [1100, 700], [900, 650], [760, 600], [500, 800], [390, 844]] as const) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(1_200);
  const out = (await page.evaluate(OVERLAP)) as Record<string, unknown>;
  const bad = [
    (out["hits"] as string[]).length ? `overlap ${(out["hits"] as string[]).join(", ")}` : "",
    out["canvasFits"] ? "" : "canvas does not fit",
    Number(out["offRight"]) > 0 ? `bar ${out["offRight"]}px off the right` : "",
    Number(out["offBottom"]) > 0 ? `bar ${out["offBottom"]}px below the fold` : "",
    out["subjectOk"] ? "" : "framing not measured",
    out["scrollX"] ? "horizontal scrollbar" : "",
  ].filter(Boolean);
  console.log(`${String(w).padStart(4)}x${h}  ${bad.length ? bad.join(" | ") : "ok"}`);
  if (w <= 760) await page.screenshot({ path: `.scratch/shots/size-${w}.png` });
}
console.log(errors.length ? `errors: ${[...new Set(errors)].slice(0, 5).join(" | ")}` : "no errors");
await browser.close();
