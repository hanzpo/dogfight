import {chromium} from 'playwright';
const browser=await chromium.launch({channel:"chrome"});
try{
 const base='http://127.0.0.1:8788/';
 const pilot=async (width,height)=>{
   const page=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width,height}});
   page.on("pageerror",error=>console.log(error.message));page.setDefaultTimeout(12000);await page.goto(base);return page;
 };
 const host=await pilot(844,390);
 await host.locator('input[value=friend]').check();
 await host.locator('#fly').tap();
 const code=(await host.locator('.room-code-value').textContent()).trim();
 const guest=await pilot(390,844);
 await guest.locator('.join-trigger').tap();
 await guest.locator('#join-code').fill(code);
 await guest.locator('.home-join button').tap();
 await guest.getByRole('button',{name:'Ready',exact:true}).tap();
 await host.getByRole('button',{name:'Ready',exact:true}).tap();
 for(const p of [guest,host]){
   await p.locator('.touch-stick').waitFor();
   await p.locator('.touch-view').tap();
   await p.locator('.touch-stick').tap({position:{x:22,y:35}});
   await p.locator('.hud-menu').tap();
   await p.getByRole('button',{name:'Back to the fight',exact:true}).tap();
   await p.locator('.touch-stick').waitFor();
 }
 console.log("Two touch browsers joined the same room, started, changed view, opened the menu and resumed.");
}finally{await browser.close()}
