// Run after npm run build. Exercise the actual bundled viewer with no calls
// to auth, multiplayer, providers, or the production API.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { checkTrigger } from "./trigger.mjs";

const portrait = { width: 390, height: 844 };
const landscape = { width: 844, height: 390 };

async function preflight(page, base) {
  await page.goto(base);
  const controls = page.locator(".flight-controls[open]");
  const setStick = async (side, direction) => {
    await controls.locator('input[name="stick-hand"][value="' + side + '"]').tap();
    await controls.locator('input[name="nose-up"][value="' + direction + '"]').tap();
    await controls.getByRole("button", { name: "Done" }).tap();
  };
  const fits = panel => panel.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth);
  await page.locator(".plan-controls").tap();
  await controls.waitFor();
  assert(await fits(controls.locator(".dialog-panel")));
  await setStick("right", "up");
  await page.reload();
  await page.locator(".plane-select").selectOption("f15c");
  assert(await page.locator('[name=start][value=runway]').isChecked());
  for (const viewport of [{width:280,height:653},{width:320,height:568},{width:480,height:320},portrait]) {
    await page.setViewportSize(viewport);
    const good = await page.locator(".flight-plan").evaluate(plan => {
      const options = [...plan.querySelectorAll("label,button,select")].filter(el=>el.offsetWidth);
      const box = options.map(el=>el.getBoundingClientRect());
      return plan.scrollWidth<=plan.clientWidth && box.every((b,i) =>
        b.width>=43.9 && b.height>=43.9 && b.left>=0 && b.right<=innerWidth && b.bottom<=innerHeight &&
        box.slice(i+1).every(d=>Math.min(b.right,d.right)<=Math.max(b.left,d.left)+.05 ||
          Math.min(b.bottom,d.bottom)<=Math.max(b.top,d.top)+.05));
    });
    assert(good, "Start choices and hit areas at "+viewport.width+"x"+viewport.height);
  }
  await page.locator('[name=start][value=ramp]').tap();
  assert.equal((await page.locator("#fly").textContent()).trim(), "Taxi out");
  await page.getByRole("button", {name:"Flight map",exact:true}).tap();
  const map = page.locator("dialog.flight-map[open]");
  const airfield = map.locator('[data-chart="airfield"]');
  await airfield.waitFor();
  for (const end of ["18","36"]) await airfield.locator("..").getByText(end,{exact:true}).waitFor();
  // Compare the actual SVG transformations at the selected stand. The map
  // applies one camera to the world and another transform to the local apron.
  for (const action of [null,"Centre on aircraft","Zoom in","Zoom in"]) {
    if (action) await map.getByRole("button", {name:action,exact:true}).tap();
    const error=await airfield.evaluate(ground=>{
      const jet=ground.ownerSVGElement.querySelector('path[fill="white"][stroke="#0b1b22"]');
      const p=new DOMPoint(0,0).matrixTransform(jet.getScreenCTM());
      const q=new DOMPoint(186,266).matrixTransform(ground.getScreenCTM());
      return Math.hypot(p.x-q.x,p.y-q.y);
    });
    assert(error<.02, "Aircraft marker offset at the stand: "+error);
  }
  await page.keyboard.press("Escape");
  await page.locator(".plan-loadout").tap();
  const stations = page.locator(".station-pair select");
  await stations.first().selectOption("empty");
  await stations.last().selectOption("beacon");
  const apply = page.locator(".loadout-editor .dialog-actions .primary");
  await apply.tap();
  await page.setViewportSize(landscape);
  await page.locator(".plan-loadout").tap();
  assert.equal(await stations.first().inputValue(), "empty");
  assert.equal(await stations.last().inputValue(), "beacon");
  await apply.tap();
  const atlas = page.waitForResponse(r=>/apron-[^/]+\.webp$/.test(r.url()));
  await page.locator("#fly").tap();
  assert.equal((await atlas).status(), 200);
  const stickOnLeft = async () => {
    const stick = await page.locator(".touch-stick").boundingBox();
    const power = await page.locator(".touch-power").boundingBox();
    return stick.x < power.x;
  };
  await page.locator(".touch-stick").waitFor();
  assert.equal(await stickOnLeft(), false);
  await checkTrigger(page,true);
  // A running flight must survive a deployment retiring the old scripts.
  const scripts = [];
  await page.route("**/assets/*.js", route => {
    scripts.push(route.request().url());
    return route.abort();
  });
  const query = new URL(page.url()).searchParams;
  for (const [key, value] of Object.entries({ jet: "f15c", start: "ramp", controls: "touch", left: "empty", right: "beacon" })) {
    assert.equal(query.get(key), value);
  }
  const cycle = page.locator(".touch-next");
  assert.equal((await cycle.textContent()).trim(),"GUN");
  await cycle.tap();
  await page.locator('.touch-next[aria-label$="G12"]').waitFor();
  await cycle.tap();
  await page.locator('.touch-next[aria-label$="GUN"]').waitFor();
  await page.locator(".quick-map").tap();
  await page.locator('[data-tool="Balloon"]').tap();
  await page.locator(".chart-surface").tap({ position: { x: 180, y: 105 } });
  await page.locator(".map-actions .primary").tap();
  await page.locator(".touch-fire").waitFor();
  await page.setViewportSize(portrait);
  await page.locator(".hud-menu").tap();
  const menu = page.locator("dialog.flight-pause[open]");
  await menu.waitFor();
  await page.setViewportSize({ width: 568, height: 320 });
  const panel = menu.locator(".dialog-panel");
  // Short landscape phones need both rows of settings and the bottom
  // actions visible. Playwright would otherwise scroll a clipped button.
  assert(await fits(panel));
  await menu.getByRole("button", { name: "Controls" }).tap();
  await controls.waitFor();
  assert(await fits(controls.locator(".dialog-panel")));
  assert(await controls.locator('input[name="nose-up"][value="up"]').isChecked());
  await setStick("left", "down");
  await menu.waitFor();
  assert.equal(await menu.getByRole("button",{name:"Weapons"}).count(),0);
  await page.keyboard.press("Escape");
  await page.locator(".touch-fire").waitFor();
  assert.equal(await stickOnLeft(), true);
  await page.setViewportSize(portrait);
  await page.locator(".hud-menu").tap();
  await menu.waitFor();
  await menu.getByRole("button", { name: "Flight log" }).tap();
  await page.locator(".review-workspace").waitFor();
  await page.keyboard.press("Escape");
  await menu.getByRole("button", { name: "Loadout" }).tap();
  await page.locator(".loadout-editor[open]").waitFor();
  await page.keyboard.press("Escape");
  await menu.waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".quick-map").tap();
  await page.locator("dialog.flight-map[open]").waitFor();
  assert.deepEqual(scripts, []);
}

// Chromium's touch domain delivers native pointer capture, secondary
// pointers and synthetic clicks. Dispatching JS click events misses all three.
async function multiTouch(page, base) {
  const session = await page.context().newCDPSession(page);
  const contacts = new Map();
  const point = async (id, selector, x, y) => {
    const box = await page.locator(selector).boundingBox();
    assert(box, selector);
    return { id, x: Math.round(box.x + box.width * x), y: Math.round(box.y + box.height * y) };
  };
  const dispatch = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
  const down = async (id, selector, x = .5, y = .5) => {
    contacts.set(id, await point(id, selector, x, y));
    await dispatch("touchStart", [...contacts.values()]);
  };
  const up = async id => {
    const ended = contacts.get(id);
    contacts.delete(id);
    await dispatch("touchEnd", [ended]);
  };
  const cancel = async () => {
    contacts.clear();
    await dispatch("touchCancel", []);
  };
  const stick = page.locator(".touch-stick");
  const control = page.locator(".touch-stick span");
  const throttle = page.locator(".touch-power > span > span");
  const held = page.locator("[data-held]");
  const reset = async () => {
    await stick.waitFor();
    assert.equal(await control.evaluate(el => el.style.transform), "");
    assert.equal(await held.count(), 0);
  };
  await page.setViewportSize(landscape);
  await page.goto(base + "/fly?jet=f15c&mode=free&controls=touch");
  await stick.waitFor();
  // Pick up the knob near its edge, slide strictly upward, then cross centre.
  // The horizontal offset under the thumb must never turn into a roll input.
  const offset = () => control.evaluate(el => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return [m.m41,m.m42];
  });
  // CDP acknowledges some touch moves before Chromium has delivered the
  // corresponding pointer event. Synchronize on the input, independently
  // of the knob transform being tested. Each position here is distinct.
  await stick.evaluate(el => {
    el.addEventListener("pointermove", event => {
      window.lastStickPoint = [event.clientX, event.clientY];
    });
  });
  await down(1, ".touch-stick", .63, .5);
  assert.deepEqual(await offset(), [0,0]);
  for (const dy of [-26, 27, 0]) {
    const contact = await point(1, ".touch-stick", .63, .5);
    contact.y += dy;
    contacts.set(1,contact);
    await dispatch("touchMove", [...contacts.values()]);
    await page.waitForFunction(({x,y}) => window.lastStickPoint?.[0] === x && window.lastStickPoint[1] === y,
      contact, { timeout: 2500 });
    const [x,y] = await offset();
    assert(Math.abs(x)<.1 && Math.abs(y-dy)<.1, "The stick follows the drag from the pickup point");
  }
  await up(1);
  await reset();
  await down(1, ".touch-stick", .77, .62);
  await down(2, ".touch-power", .5, .60);
  assert.equal(await held.count(), 2);
  const value = await throttle.evaluate(el => el.style.height);
  assert(parseFloat(value) > 30 && parseFloat(value) < 45);
  await up(2);
  assert.equal(await held.count(), 1);
  await down(2, ".touch-next");
  await up(2);
  await page.locator('.touch-next[aria-label$="R4"]').waitFor();
  // Releasing outside a button cancels the tap, leaving the stick held.
  await down(2, ".quick-map");
  contacts.set(2, { id: 2, x: 450, y: 140 });
  await dispatch("touchMove", [...contacts.values()]);
  await up(2);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  assert.match(await control.evaluate(el => el.style.transform), /translate/);
  for (const [button, dialog] of [[".quick-map", ".flight-map"], [".hud-menu", ".flight-pause"]]) {
    if (!contacts.has(1)) await down(1, ".touch-stick", .4, .35);
    await down(2, button);
    await up(2);
    await page.locator("dialog[open]" + dialog).waitFor();
    await up(1);
    await page.keyboard.press("Escape");
    await reset();
    assert.equal(await throttle.evaluate(el => el.style.height), value);
  }
  await down(1, ".touch-stick", .4, .35);
  await down(2, ".touch-brake");
  await down(3, ".touch-next");
  assert.equal(await held.count(), 3);
  await cancel();
  await reset();
  assert.equal((await page.locator(".touch-next").textContent()).trim(), "R4");

  // A phone can rotate before the browser delivers its native cancellation.
  await down(1, ".touch-stick", .81, .56);
  await down(2, ".touch-brake");
  await page.setViewportSize(portrait);
  await page.waitForFunction(() => !document.querySelector("[data-held]"));
  await reset();
  await cancel();
  assert.equal(await throttle.evaluate(el => el.style.height), value);
}

const server = await preview({ configFile: false, logLevel: "silent", preview: { host: "127.0.0.1", port: 0 } });
const base = "http://127.0.0.1:" + server.httpServer.address().port;
try {
  for (const engine of [webkit, chromium]) {
    const browser = await engine.launch();
    try {
      for (const flow of engine === chromium ? [preflight, multiTouch] : [preflight]) {
        const page = await browser.newPage({ viewport: portrait, isMobile: true, hasTouch: true });
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { account: null, waiting: false } });
          return route.continue();
        });
        await flow(page, base);
        assert.deepEqual(errors, []);
        await page.close();
        console.log(engine.name(), flow.name, "passed");
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
