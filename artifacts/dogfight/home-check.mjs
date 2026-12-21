import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
const base='http://127.0.0.1:5199/';
try {
const pilot=async(width)=>{
 const page=await browser.newPage({viewport:{width,height:760},reducedMotion:'reduce'});
 page.setDefaultTimeout(11000);
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))});
 page.on('response',async r=>{if(r.status()>=400)console.log(r.url(),r.status(),(await r.text().catch(()=>'' )).slice(0,220))});
 await page.goto(base);
 await page.locator('#fly').waitFor();
 return page;
}
const home=await pilot(1366);
await home.locator('#fly').click();
await home.locator('.searching').waitFor();
await home.getByText('Cancel',{exact:true}).click();
await home.locator('input[value=friend]').check();
await home.locator('.home-callsign input').fill('Tango');
await home.locator('#fly').click();
await home.locator('.room-code-value').waitFor();
const code=(await home.locator('.room-code-value').textContent()).trim();
const second=await pilot(375);
await second.locator('#join-code').fill(code.toLowerCase());
await second.locator('.home-join button').click();
await second.locator('.room').waitFor();
await second.getByText('Tango',{exact:false}).first().waitFor();
await second.getByText('Change jet').click();
await second.locator('input[value=jas39c]').click(); await second.locator('input[value=jas39c]:checked').waitFor({state:'attached'});
await second.getByText('Done').click();
await second.getByRole('button',{name:'Ready',exact:true}).click();
await second.getByRole('button',{name:'Cancel ready',exact:true}).click();
await second.getByRole('button',{name:'Leave room'}).click();
await home.getByRole('button',{name:'Leave room'}).click();
await home.close();
console.log('quick, private host, join, switch jet, ready and leave passed');
for(const width of [320,375,500,770,1024,1280]){
 await second.setViewportSize({width,height:720});
 await second.locator('input[value=training]').check();
 await second.locator('.home-settings summary').click();
 await second.locator('.hangar-detail summary').click();
 await second.selectOption('#enemy-aircraft','m2000c');
 await second.locator('input[value=gamepad]').check();
 const geometry=await second.evaluate(()=>[...document.querySelectorAll('.topbar,.home,.home-setup,.home-options')].map(e=>[e.className,e.scrollWidth-e.clientWidth]));
 console.log(width,geometry);
 assert(geometry.every(([cls,overflow])=>overflow<=1));
 await second.locator('.home-settings summary').click();
 await second.locator('.hangar-detail summary').click();
}
await second.locator('#fly').click();
await second.getByRole('button',{name:'Start'}).click();
await second.locator('canvas').waitFor();
assert(second.url().includes('controls=gamepad')&&second.url().includes('enemy=m2000c'));
console.log('Training passed, errors',errors);
assert(!errors.length);
} finally {await browser.close()}
