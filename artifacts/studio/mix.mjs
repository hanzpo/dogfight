import {chromium,webkit} from 'playwright'
for (const b of [chromium,webkit]){
 const browser=await b.launch(b===chromium?{channel:"chromium"}:{})
 const page=await browser.newPage()
 await page.goto('http://127.0.0.1:5199/')
 console.log(await page.evaluate(async()=>{
 const {createMix}=await import('/src/ui/hooks/useCockpitAudio.ts')
 const ctx=new OfflineAudioContext(1,48000*3,48000)
 const mix=createMix(ctx)
 for(let i=0;i<90;i++){
 const t=i/30
 if(t>=2.5) mix.silence(t)
 else mix.play(t,.8,.7,120,false,t<.5?"search":t<1?"growl":t<2?"lock":"off",.9,false)
 }
 const data=(await ctx.startRendering()).getChannelData(0)
 const levels=[.3,.8,1.04,1.6,2.3,2.8].map(t=>Math.sqrt(data.slice(t*48000,t*48000+2400).reduce((a,b)=>a+b*b,0)/2400))
 if(!(levels[2]>levels[3] && levels[3]>levels[4] && levels[5]<.0001 && levels[1]>levels[0]))throw Error(levels)
 return levels
 }))
 await browser.close()
}
