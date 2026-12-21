import {chromium,webkit} from 'playwright'
const browser=process.env.WEBKIT?await webkit.launch():await chromium.launch({channel:"chromium"})
const url=process.env.URL||'http://127.0.0.1:5199'
const errors=[]
try{
 const page=await browser.newPage({viewport:{width:1200,height:780},hasTouch:true})
 page.on("console",m=>{if(m.type()==='error')errors.push(m.text().slice(0,1350))})
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(url)
 await page.locator('label.mode-card').filter({hasText:"Mission"}).click()
 for(const [width,height] of [[1200,780],[568,320],[320,568],[390,844],[844,390]]){
 await page.setViewportSize({width,height})
 console.log(width, await page.evaluate(()=>[document.body.scrollWidth,document.querySelector('#fly').getBoundingClientRect().right]))
 await page.screenshot({path:'artifacts/studio/hangar'+width+'.png'})
 }
 for(const controls of ['keyboard','touch']){
 if(controls==='keyboard'){
 await page.setViewportSize({width:1200,height:780})
 await page.click('#fly')
 }else await page.goto(url+'/fly?mode=sortie&controls=touch&jet=su27s')
 await page.locator('.intro[open]').waitFor({timeout:6000})
 await page.screenshot({path:'artifacts/studio/brief'+controls+'.png'})
 await page.getByRole('button',{name:'Start',exact:true}).click()
 await page.waitForTimeout(1800)
 console.log(errors)
 await page.locator('.flight-display[data-jet]').waitFor({timeout:7500})
 const sizes=controls==='keyboard'?[[1200,780]]:[[844,390],[390,844],[320,568],[568,320]]
 for(const [width,height] of sizes){
 await page.setViewportSize({width,height})
 await page.waitForTimeout(500)
 await page.screenshot({path:'artifacts/studio/field'+width+'.png'})
 }
 if(controls==='keyboard'){
 await page.keyboard.down("r")
 await page.waitForTimeout(3300)
 await page.keyboard.up("r")
 console.log(await page.locator('.sortie-guide').textContent())
 await page.keyboard.press("Escape")
 await page.getByRole('slider').first().fill("32")
 await page.getByRole("button",{name:"Resume",exact:true}).click()
 console.log("volume",await page.evaluate(()=>localStorage.getItem("dogfight.volume")))
 }
 }
 console.log(errors)
 if(errors.length)process.exitCode=1
}finally{await browser.close()}
