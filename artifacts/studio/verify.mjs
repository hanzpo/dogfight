import { webkit } from 'playwright';
import assert from 'node:assert/strict';
const browser=await webkit.launch();
const url=process.env.URL || 'https://dogfight.hanzpo.com';
try {
 const page=await browser.newPage({viewport:{width:1200,height:780}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,240))});
 page.setDefaultTimeout(14000);
 await page.addInitScript(()=>localStorage.setItem('dogfight.intro-seen','1'));
 const markers=new Set(), cues=new Set();
 for(const id of ['f16c','mig29a','fa18c','f15c','su27s','m2000c','f5e','jas39c']){
   await page.goto(url+'/fly?jet='+id+'&controls=keyboard');
   await page.locator('.flight-display[data-jet='+id+']').waitFor();
   await page.locator('.tactical[data-jet='+id+']').waitFor();
   await page.keyboard.press('v');
   await page.locator('.conformal[visibility=visible]').waitFor({state:'attached'});
   const [marker,arrow,badge,frame] = await page.evaluate(()=>['.flight-marker','.bandit-arrow path','.lock-diamond path','.cue-frame'].map(q=>document.querySelector(q).getAttribute('d')));
   assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.flight-display,.tactical,.flight-display *,.tactical *')].filter(e=>getComputedStyle(e).textShadow!=='none'||getComputedStyle(e).filter.includes('drop-shadow')).length),0)
   await page.evaluate(()=>document.fonts.ready)
   const fonts=await page.evaluate(async()=>{
    const s=getComputedStyle(document.querySelector('.speed-group .tape-box text'))
    return (await document.fonts.load(s.fontSize+' '+s.fontFamily.split(',')[0],'19876')).length
   })
   assert.equal(fonts,1)
   assert(marker&&arrow&&badge&&frame);
   markers.add(marker); cues.add(arrow+badge+frame);
   console.log('Live',id,await page.locator('.speed-group .hud-unit').textContent());
   if(true){
     await page.waitForTimeout(1750);
     await page.screenshot({path:'artifacts/studio/newhud-'+id+'.png'});
   }
 }
 assert.equal(markers.size,8);assert.equal(cues.size,8);
 assert.deepEqual(errors,[]);
 console.log('Eight distinct sets of flight and combat artwork loaded with no browser errors.');
} finally {await browser.close()}
