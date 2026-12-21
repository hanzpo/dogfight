import { chromium, webkit } from 'playwright';
const name = process.argv[2] || 'chromium';
const engine = { chromium, webkit }[name];
const browser = await engine.launch({ ...(name==='chromium'?{channel:"chrome"}:{}) });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', e => console.log(name,'PAGE',e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) console.log(name, m.text().slice(0,1800)); });
await page.route('**/api/online/quick/status',r=>r.fulfill({json:{waiting:false}}))
await page.goto('http://127.0.0.1:5199/');
await page.locator('canvas').waitFor();
await page.waitForTimeout(1700);
const out = 'artifacts/dogfight/';
await page.screenshot({path:out+name+'.png'});
if (process.argv[3]==='all') {
for(const id of ['f15c','su27s','m2000c','fa18c','jas39c','mig29a','f5e']){
await page.locator('input[value="'+id+'"]').check();await page.waitForTimeout(550);
await page.screenshot({path:out+id+'.png'});
}
}
await page.setViewportSize({width:375,height:740});
await page.locator('input[value="training"]').check();
await page.locator('.home-settings summary').click();
await page.screenshot({path:out+'mobile.png'});
await page.setViewportSize({width:1280,height:800});
await page.goto('http://127.0.0.1:5199/lab');
await page.waitForTimeout(4900);
console.log(name,await page.locator('#app').evaluate(e=>e.dataset));
await page.screenshot({path:out+'lab-'+name+'.png'});
await browser.close();
