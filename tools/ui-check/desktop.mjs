// Run against the production bundle. All test flights use an isolated,
// offline profile with real browser input and no signed-in account.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { preview } from "vite";
import { checkTrigger } from "./trigger.mjs";

async function steer(page, base) {
  const viewport = {width:1000,height:600};
  await page.setViewportSize(viewport);
  await page.addInitScript(() => {
    window.lockRequests = 0;
    HTMLElement.prototype.requestPointerLock = () => { window.lockRequests++; };
    // Old preferences must not re-enable relative input.
    localStorage.setItem("dogfight.input", JSON.stringify({
      mouseSpringPerSecond:5, bindings:{noseDown:"KeyW",left:"KeyA",powerUp:"KeyR",powerDown:"KeyF"},
    }));
  });
  await page.goto(base + "/fly?mode=free&jet=f16c&controls=desktop");
  await page.getByRole("button",{name:"Start flying"}).click();
  const waitStick = async (x, y) => {
    await page.waitForFunction(([u,v]) => {
      const dot = document.querySelector(".stick-readout circle + circle");
      return dot && Math.abs(dot.cx.baseVal.value - u)<.002 && Math.abs(dot.cy.baseVal.value - v)<.002;
    }, [x,y], {timeout:5000});
  };
  await waitStick(0,0);
  const indicated = async pattern => page.locator(".hud-summary:visible, .engine-group:visible")
    .locator("text").filter({hasText:pattern}).first().waitFor({timeout:6000});
  await indicated(/^FLP 20$/);
  await page.keyboard.press("r");
  await indicated(/^FLP \d+\/0$/);
  await page.keyboard.press("f");
  await indicated(/^FLP 20$/);
  await page.keyboard.down("w");
  await indicated(/^THR /);
  await page.keyboard.up("w");
  await page.keyboard.down("s");
  await indicated(/^IDLE$/);
  await page.keyboard.up("s");
  await page.keyboard.down("b");
  await indicated(/^FLP 20 BRK$/);
  await page.keyboard.up("b");
  await indicated(/^FLP 20$/);
  await page.keyboard.press("F1");
  await page.locator(".engine-group").waitFor({state:"visible"});
  await indicated(/^FLP 20$/);
  await checkTrigger(page);
  // Store selection works before any targets are placed. Coming back
  // to the gun must immediately accept a fresh press.
  for (const [key,selected] of [["t","1"],["3","2"],["1","0"]]) {
    await page.keyboard.press(key);
    await page.locator('[data-hud="ammo"][data-selection="' + selected + '"]').waitFor({timeout:5000});
  }
  await checkTrigger(page);
  await page.keyboard.press("F2");
  await page.locator(".hud-summary").waitFor({state:"visible"});
  await page.mouse.move(640,230);
  await waitStick(10,-5);
  await page.mouse.move(950,300);
  await waitStick(20,0);
  await page.mouse.move(640,230);
  await waitStick(10,-5);
  await page.mouse.down({button:"right"});
  await page.mouse.move(40,490);
  await page.waitForSelector('.stick-readout[data-mode="LOOK"] > span');
  await waitStick(10,-5);
  await page.mouse.up({button:"right"});
  await page.waitForSelector('.stick-readout[data-mode="STICK"] > span');
  await waitStick(10,-5);
  await page.keyboard.down("Shift");
  await page.keyboard.down("a");
  await page.waitForSelector('.stick-readout path[transform="translate(-5.25 0)"]',{state:"attached",timeout:5000});
  await waitStick(10,-5);
  await page.keyboard.up("a");
  await page.keyboard.down("ArrowLeft");
  await waitStick(-5,-5);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("Shift");
  await waitStick(10,-5);
  await page.mouse.move(500,300);
  await waitStick(0,0);
  await page.mouse.move(430,440);
  await waitStick(-5,10);
  for (const code of ["n","Escape"]) {
    await page.keyboard.press(code);
    await page.locator("dialog[open]").waitFor();
    await page.mouse.move(920,440);
    await page.keyboard.press("Escape");
    await waitStick(-5,10);
  }
  await page.keyboard.press("z");
  await waitStick(0,0);
  await page.setViewportSize({width:820,height:480});
  await page.mouse.move(550,240);
  await waitStick(10,0);
  await page.mouse.click(550,240,{button:"middle"});
  await waitStick(0,0);
  await page.mouse.click(410,240);
  assert.equal(await page.evaluate(()=>window.lockRequests),0);
  assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false);
}

const server = await preview({configFile:false, logLevel:"silent", preview:{host:"127.0.0.1", port:0}});
const base = "http://127.0.0.1:" + server.httpServer.address().port;
try {
  for (const engine of [webkit,chromium]) {
    const browser = await engine.launch();
    try {
      for (const flow of [steer]) {
        const page = await browser.newPage({viewport:{width:1000,height:600},deviceScaleFactor:engine === webkit ? 2 : 1});
        const errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.route("**/*", route => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (url.pathname.startsWith("/api/")) return route.fulfill({json:{account:null,waiting:false}});
          return route.continue();
        });
        await flow(page,base);
        assert.deepEqual(errors, []);
        await page.close();
        console.log(engine.name(),flow.name,"passed");
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
