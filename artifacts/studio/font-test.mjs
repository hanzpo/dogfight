import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict'
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({channel:'chromium'})
const touch=!!process.env.MOBILE
const url=process.env.URL||'http://127.0.0.1:5199'
const errors=[]
try {
const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:1046,height:814},deviceScaleFactor:touch?1:2,hasTouch:touch})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(/decode downloaded font|OTS parsing/i.test(e.text())||e.type()==='error')errors.push(e.text().slice(0,160))})
await page.addInitScript(()=>localStorage.setItem('dogfight.intro-seen','1'))
for(const id of ['jas39c','f16c','su27s','fa18c','f15c','mig29a','m2000c','f5e']){
 await page.goto(url+'/fly?jet='+id+(touch?'&controls=touch':'&controls=keyboard'))
 await page.locator('.flight-display[data-jet='+id+']').waitFor()
 await page.waitForTimeout(touch?600:1750)
 const info=await page.evaluate(async()=>{
 await document.fonts.ready
 const speed=document.querySelector('.speed-group .tape-box text')
 const alt=document.querySelector('.alt-group .tape-box text')
 const style=getComputedStyle(speed)
 const font=style.fontFamily.split(',')[0]
 const faces=await document.fonts.load('15px '+font,'360')
 const blurred=[...document.querySelectorAll('.flight-display *,.tactical *')].filter(e=>getComputedStyle(e).textShadow!=='none'||getComputedStyle(e).filter.includes('drop-shadow'))
 return [font,faces.length,blurred.length,style.fill,alt.getComputedTextLength()]
 })
 console.log(id,...info)
 assert.equal(info[1],1);assert.equal(info[2],0);assert.ok(info[4]<56)
 await page.screenshot({path:'artifacts/studio/'+process.argv[2]+id+'.png'})
 if(!touch && process.env.BOTH){await page.keyboard.press('v');await page.waitForTimeout(300);await page.screenshot({path:'artifacts/studio/'+process.argv[2]+id+'pit.png'})}
}
}finally{await browser.close();console.log(errors);assert.deepEqual(errors,[])}
