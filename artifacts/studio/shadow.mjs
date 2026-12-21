import {chromium} from 'playwright'
const b=await chromium.launch({channel:'chromium'})
try{
const p=await b.newPage({viewport:{width:1046,height:814},deviceScaleFactor:2})
await p.addInitScript(()=>localStorage.setItem('dogfight.intro-seen','1'))
await p.goto('http://127.0.0.1:5199/fly?jet=jas39c&controls=keyboard')
await p.locator('.flight-display').waitFor()
await p.evaluate(()=>document.fonts.ready)
await p.waitForTimeout(1500)
await p.evaluate(()=>{const c=document.querySelector('canvas');const im=new Image();im.src=c.toDataURL();if(im.src.length>100000)console.log('canvas');window.requestAnimationFrame=()=>1})
async function snap(id){await p.screenshot({path:'artifacts/studio/'+id+'.png',timeout:5500})}
await snap("hudshadow")
await p.addStyleTag({content:'.flight-display text,.tactical text{text-shadow:none}.flight-display > g,.tactical > *{filter:none}'})
await snap("hudclear")
await p.addStyleTag({content:'.flight-display,.tactical{--hud:#0affe0!important}'})
await snap("hudcolour")
}finally{await b.close()}
