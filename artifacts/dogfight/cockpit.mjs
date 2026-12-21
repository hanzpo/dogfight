import { chromium, webkit } from 'playwright';
for(const [label, engine, options] of [['Chrome',chromium,{channel:'chrome'}],['WebKit',webkit,{}]]) {
 const browser=await engine.launch(options);
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.on('pageerror',e=>console.log(label,e.message));
 page.on('console',m=>{if(m.type()==='error') console.log(label,m.text().slice(0,250))});
 await page.goto('http://127.0.0.1:5199/lab');
 await page.waitForFunction(()=>Number(document.querySelector('#app')?.dataset.simTime)>3);
 console.log(label,await page.evaluate(async()=>{
   const samples=[];
   const app=document.querySelector('#app');
   const start=performance.now();
   let previous=start;
   const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   while (performance.now()-start<6000){
     const now=await frame();
     samples.push(now-previous);
     previous=now;
   }
   samples.sort((a,b)=>a-b);
   return {frames:samples.length,median:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)],scale:app.dataset.renderScale,triangles:app.dataset.triangles,draws:app.dataset.drawCalls}
 }));
 await page.screenshot({path:'artifacts/dogfight/in-flight-'+label+'.png'});
 } finally {await browser.close();}
}
