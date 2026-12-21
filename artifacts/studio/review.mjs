import { webkit,chromium } from 'playwright'
import assert from 'node:assert/strict'
for(const [engine,width] of [[webkit,390],[chromium,1280]]) {
 const browser=await engine.launch(engine===chromium?{channel:'chromium'}:{})
 try{
  const p=await browser.newPage({viewport:{width,height:844}})
  const errors=[]
  p.on("pageerror",e=>errors.push(e.message))
  await p.goto("http://127.0.0.1:5199/artifacts/studio/review.html#su27s")
  const count=await p.evaluate(async()=>{
   let count=0
   for (const b of document.querySelectorAll("button")) {
    b.click()
    const s=document.querySelector("select")
    for(const o of s.options){
     if(o.disabled)continue
     s.value=o.value;s.dispatchEvent(new Event("change"))
     for(const i of document.images)if(i.offsetWidth){await i.decode();count++}
     if(document.documentElement.scrollWidth>innerWidth)throw Error('Overflow')
    }
   }
   return count
  })
  console.log(engine.name(),count,errors)
  assert.deepEqual(errors,[])
  assert.equal(count,197)
 }finally{await browser.close()}
}
