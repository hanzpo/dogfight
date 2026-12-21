import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base=process.argv[2]??'http://127.0.0.1:8788';
for (const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:"chrome"}:{});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
 page.setDefaultTimeout(9000);
 let errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))});
 const snap=async label=>{await page.waitForTimeout(430); await page.screenshot({path:'artifacts/dogfight/'+engine.name()+'-'+label+'.png',scale:'css'})};
 await page.goto(base+'/');
 await page.locator('#fly').waitFor();
 await page.getByRole('button',{name:'Sign in',exact:true}).tap();
 await page.getByRole('button',{name:'Play as a guest'}).tap();
 await page.locator('.account-name').waitFor();
 assert.equal(await page.locator('.account-name').textContent(),'Guest');
 await page.reload();
 await page.locator('.account-name').waitFor();
 await page.locator('input[value="training"]').check();
 await page.locator('.settings-trigger').tap();
 assert(await page.locator('input[value="touch"]').isChecked());
 await page.locator('input[value="fox2"]').check();
 await page.getByRole('button',{name:'Done'}).tap();
 await snap('menu');
 await page.locator('#fly').tap();
 await page.getByRole('button',{name:'Start'}).tap();
 const stick=page.locator('.touch-stick');
 await stick.waitFor();
 await snap('flight');
 await page.locator('.touch-view').tap();
 await page.locator('.hud-menu').tap();
 await page.getByRole('button',{name:'Resume'}).tap();
 for(const [width,height] of [[320,568],[844,390],[568,320]]){
 await page.setViewportSize({width,height});
 await page.waitForTimeout(300);
 const overlap=await page.evaluate(()=>{
 const rects=Array.from(document.querySelectorAll('.touch-flight button,.hud-menu')).map(e=>e.getBoundingClientRect());
 return rects.some((b,i)=>b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1||rects.slice(i+1).some(c=>c.left<b.right&&c.right>b.left&&c.bottom>b.top&&c.top<b.bottom));
 });
 assert(!overlap,'overlap '+width);
 if(width===844)await snap('landscape');
 }
 if(engine===chromium){
 const client=await page.context().newCDPSession(page);
 const pt=async(selector,id)=>{const b=await page.locator(selector).boundingBox();return {id,x:b.x+b.width/2,y:b.y+b.height/2}};
 const a=await pt('.touch-stick',1), b=await pt('.touch-fire',2), c=await pt('.touch-power',3);
 const touch=(type,touchPoints)=>client.send('Input.dispatchTouchEvent',{type,touchPoints});
 await touch('touchStart',[a,b,c]);
 await touch('touchMove',[{...a,x:a.x+34,y:a.y+17},b,{...c,y:c.y-35}]);
 assert.equal(await page.locator('[data-held]').count(),3);
 await touch('touchCancel',[]);
 await page.waitForTimeout(100);
 assert.equal(await page.locator('[data-held]').count(),0);
 assert.equal(await stick.locator('span').evaluate(el=>el.style.transform),'');
 }
 console.log(engine.name(),'passed',errors);
 assert.equal(errors.length,0);
 }finally{await browser.close()}
}
