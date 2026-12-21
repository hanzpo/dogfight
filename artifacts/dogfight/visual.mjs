import {chromium} from 'playwright';
const browser=await chromium.launch({channel:"chrome"});
const base=process.env.SITE??"http://127.0.0.1:5199";
try {
 const page=await browser.newPage({viewport:{width:1300,height:780}});
 page.on('pageerror',e=>console.log("ERROR",e.message));
 page.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,1400))});
 page.setDefaultTimeout(7000);
 await page.addInitScript(()=>localStorage.setItem("dogfight.intro-seen","1"));
 const shot=name=>page.screenshot({path:'artifacts/dogfight/'+name+'.png'});
 if(process.argv.includes('hud')){
 for(const id of ['f16c','mig29a','su27s','fa18c','m2000c','f15c','f5e','jas39c']){
 await page.goto(base+'/fly?jet='+id+'&controls=keyboard');
 await page.locator('.flight-display[data-jet='+id+']').waitFor();
 await page.locator('.tactical[data-jet='+id+']').waitFor();
 await page.keyboard.press("v");await page.waitForTimeout(550);await shot('hud-'+id);
 console.log(id,await page.locator('.flight-display .speed-group').textContent());
 }}
 if(process.argv.includes('engine')){
 await page.route('**/check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"><div id="view" style="height:100vh"></div>'}));
 await page.goto(base+'/check.html');
 await page.evaluate(async()=>{
 const {DogfightViewer}=await import('/src/viewer/index.ts');
 const viewer=window.viewer=new DogfightViewer(document.querySelector('#view'));
 await viewer.loadAircraft();
 });
 for(const [name,id,x,z,burn] of [['angle','f16c',13,-18,true],['aft','mig29a',2,-22,true],['side','f16c',16,-7,true],['off','f16c',13,-18,false],['close','fa18c',6,-14,true]]){
 await page.evaluate(async({id,x,z,burn})=>{
 const viewer=window.viewer;
 await viewer.loadModel((await import('/src/sim/airframes.ts')).airframe(id));
 const snapshot={aircraft:[{id:'blue-1',position:[0,6000,0],orientation:[0,0,0,1],alive:true,team:'blue',airframe:id,afterburner:burn}],time:2,tracers:[]};
 viewer.positionCamera=()=>{viewer.camera.position.set(x,6003,z);viewer.camera.lookAt(0,6000,-5)};
 viewer.render(snapshot);
 await new Promise(r=>requestAnimationFrame(r));
 snapshot.time=3;
 viewer.render(snapshot);
 },{id,x,z,burn}); await page.waitForTimeout(370);await shot('engine-'+name);
 }}
}finally{await browser.close()}
