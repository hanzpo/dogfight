import assert from "node:assert/strict";

// Observe the live display. There are no objectives on this flight and no
// mode switch or store selection should be necessary after pressing Start.
export async function checkTrigger(page, touch = false) {
  const counter = page.locator('[data-hud="ammo"]');
  const count = async () => Number((await counter.textContent()).match(/\d+$/)?.[0]);
  await counter.waitFor({state:"visible", timeout:7000});
  const initial = await count();
  assert(initial > 5, "Missing initial ammunition");
  const waitForShots = async (previous, shots = 1) => {
    await page.waitForFunction(maximum => {
      const label = document.querySelector('[data-hud="ammo"]')?.textContent;
      return Number(label?.match(/\d+$/)?.[0]) <= maximum;
    },previous-shots,{timeout:5000});
  };
  if (touch) {
    await page.locator(".touch-fire").tap();
    await waitForShots(initial);
    return;
  }
  await page.keyboard.press("Space");
  await waitForShots(initial);
  let remaining = await count();
  await page.mouse.click(500,300);
  await waitForShots(remaining);
  remaining = await count();
  await page.keyboard.down("Space");
  await waitForShots(remaining,5);
  await page.keyboard.up("Space");
  await page.waitForTimeout(140);
  const stopped = await count();
  await page.waitForTimeout(250);
  assert.equal(await count(),stopped,"Trigger remained held after keyup");
}
