import {chromium,webkit} from 'playwright';
const browser=await (process.argv.includes('webkit')?webkit.launch():chromium.launch({channel:'chrome'}));
const base=process.env.SITE??'http://127.0.0.1:5199';
try {
const page=await browser.newPage({viewport:{width:1400,height:850},reducedMotion:"reduce"});
page.on('pageerror',e=>console.log("ERROR",e.message));
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,550))});
page.setDefaultTimeout(7500);
async function shot(name){
 await page.waitForTimeout(650);
 console.log(name,await page.evaluate(()=>[...document.querySelectorAll('.home,.launch-bar,.topbar')].map(e=>[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])));
 await page.screenshot({path:"artifacts/dogfight/d-"+name+".png"});
}
await page.goto(base+'/');await page.locator('#fly').waitFor();await page.waitForTimeout(700);
await shot('home');
if(process.argv.includes('all')){
 await page.locator('[value=mig29a]').check();await shot('mig');
 await page.locator('[value=training]').check();await page.locator('.settings-trigger').click();await shot('settings');
 await page.getByRole('button',{name:"Done"}).click();
 await page.locator('.spec-link').click();await shot('spec');await page.keyboard.press("Escape");
 for (const [width,height] of [[1100,660],[960,540],[768,1024],[390,844],[320,568],[844,390],[568,320]]){
 await page.setViewportSize({width,height});await shot('w'+width)}
 await page.setViewportSize({width:1280,height:800});
 for (const path of ['leaderboard','matches','lab']){await page.goto(base+'/'+path);await page.waitForTimeout(800);await shot(path);}
}
}finally{await browser.close()}
