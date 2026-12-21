import { chromium, webkit } from 'playwright';
for(const [label, engine, options] of [['Chrome',chromium,{channel:'chrome'}],['WebKit',webkit,{}],['Chromium headless shell',chromium,{}]]) {
 const browser=await engine.launch(options);
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.on('pageerror',e=>console.log(label,e.message));
 await page.route('**/check.html', r=>r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body style="margin:0"><div id="view" style="height:100vh"></div></body>'}));
 await page.goto('http://127.0.0.1:5199/check.html');
 console.log(label,await page.evaluate(async()=>{
  const {DogfightViewer}=await import('/src/viewer/index.ts');
  const viewer = new DogfightViewer(document.querySelector('#view'));
  const gl=viewer.renderer.getContext();
  const debug=gl.getExtension("WEBGL_debug_renderer_info");
  const gpu=debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  const snapshot={aircraft:[],time:0,missiles:[],tracers:[],impacts:[],flares:[],bursts:[]};
  const camera=viewer.camera;
  const views=[];
  for (const [label,x,y,z,dy] of [['coast',0,5800,0,-.65],['cloud',0,4400,-4000,.08],['valley',0,1200,-4000,-.17]]) {
    const start=performance.now();
    let samples=[],previous=0;
    while(performance.now()-start<6500) {
     await new Promise(requestAnimationFrame);
     const now=performance.now();
     if(now>start+4500)samples.push(now-previous);
     previous=now;
     snapshot.time=now/1000;
     const forward=z+(now-start)*.18;
     camera.position.set(x,y,forward);
     camera.lookAt(x-.3,y+dy,forward+1);
     viewer.render(snapshot);
    }
    samples.sort((a,b)=>a-b);
    views.push({label,scale:viewer.stats.renderScale,median:samples[Math.floor(samples.length*.5)],p95:samples[Math.floor(samples.length*.95)]});
  }
  viewer.dispose();
  return {gpu,views};
 }));
 await browser.close();
}
