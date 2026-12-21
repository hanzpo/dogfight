import { chromium } from 'playwright';
const browser=await chromium.launch({channel:'chrome'});
const page=await browser.newPage({viewport:{width:1050,height:650}});
page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,500))});
await page.route('**/check.html', r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));await page.goto('http://127.0.0.1:5199/check.html');
await page.setContent('<body style="margin:0"><div id="ground" style="width:100%;height:100%"></div></body>');
await page.evaluate(async()=>{
const {DogfightViewer}=await import('/src/viewer/index.ts');
const {terrainHeight}=await import('/src/sim/terrain.ts');
const viewer = new DogfightViewer(document.querySelector('#ground'));
await viewer.loadAircraft();
window.inspectView=(x,y,z,dx,dy,dz)=>{
const camera=viewer.camera;
camera.position.set(x,y,z);
camera.lookAt(x+dx,y+dy,z+dz);
viewer.render({aircraft:[],time:1,missiles:[],tracers:[],impacts:[],flares:[],bursts:[]});
};
});
for (const [label,view] of Object.entries({low:[0,1200,-4000,0,-.1,1],mid:[0,3250,-2500,.3,-.33,1],high:[0,5800,0,-1,-.45,.1],sea:[0,1700,0,.5,-.5,-1]})){
await page.evaluate(view=>window.inspectView(...view),view);
await page.waitForTimeout(200);
await page.screenshot({path:'artifacts/dogfight/'+label+'.png'});
}
await page.setContent('<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(2,500px)">'+['f15c','su27s','m2000c','fa18c','jas39c','mig29a','f5e','chromium'].map(id=>'<div style="background:url(/artifacts/dogfight/'+id+'.png) right center/900px auto; width:500px;height:300px"></div>').join('')+'</body>');
await page.waitForTimeout(700);
await page.screenshot({fullPage:true,path:'artifacts/dogfight/all.png'});
await browser.close();
