import {chromium} from 'playwright';
const browser=await chromium.launch({channel:'chromium'});
try{
const page=await browser.newPage({viewport:{width:780,height:440}});
page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,1000))});
page.on('pageerror',e=>console.log(e.message));
await page.route('**/inspection**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"><div id="view" style="height:100vh"></div>'}));
await page.goto('http://127.0.0.1:5199/inspection?render-scale=1');
await page.evaluate(async()=>{
 const {DogfightViewer}=await import('/src/viewer/index.ts');
 const {airframe}=await import('/src/sim/airframes.ts');
 const viewer=window.viewer=new DogfightViewer(document.querySelector('#view'));
 window.draw=async(id,view)=>{
 const spec=airframe(id), l=spec.geometry.lengthM;
 await viewer.loadModel(spec);
 const snapshot={aircraft:[{id:'blue-1',position:[0,6000,0],orientation:[0,0,0,1],alive:true,team:'blue',airframe:id,afterburner:false}],time:4,tracers:[]};
 viewer.ensureAircraft(snapshot);
 const {Box3,Vector3}=await import('/node_modules/three/build/three.module.js');
 const mesh=viewer.aircraftMeshes.get('blue-1');
 mesh.position.set(0,6000,0);
 const c=new Box3().setFromObject(mesh).getCenter(new Vector3());
 const back=spec.nozzles[0];
 viewer.positionCamera=()=>{
 let [x,y,z,a,b,fov]=({
 wing:[1.7,5.2,-.41,.1-spec.cg[1],-3.92-spec.cg[2],27],port:[l*2,.45,0,0,0,16.5],starboard:[-l*2,.45,0,0,0,16.5],
 top:[0,l*2.57,.001,0,0,26],underside:[0,-l*2.57,.001,0,0,26],
 cabin:[4.2,1.4,-1.2,({f16c:.65,mig29a:1.18,f15c:.46,su27s:1.28,fa18c:.96,f5e:.77,jas39c:.89,m2000c:.86})[id]-spec.cg[1],({f16c:3.1,mig29a:3.2,f15c:4.3,su27s:5,fa18c:3.5,f5e:2.03,jas39c:2.88,m2000c:2.95})[id]-spec.cg[2],31],front:[0,.05,l*1.55,0,0,19],angle:[.77*l,.35*l,.77*l,0,0,27],
 aft:[4,1.6,-7,back[1]-spec.cg[1],back[2]-spec.cg[2],23],
 tail:[l*.655,.4,.8,({su27s:2.19, f16c:1.84,mig29a:1.32,jas39c:1.9,f5e:1.8,m2000c:1.95,f15c:1.72,fa18c:1.6})[id]-spec.cg[1],-l*.325-spec.cg[2],25],
 back:[-l*.52,.44*l,-l*.77,0,0,28]
 })[view]??[l*.93*Math.cos(view),l*.25,l*.93*Math.sin(view),0,0,33];
 const to=view==='wing'?new Vector3(3.11,6000+a,b):view==="cabin"||view==='aft'||view==='tail'?new Vector3(0,6000+a,b):c.clone().add(new Vector3(0,a,b));
 viewer.camera.fov=fov;viewer.camera.updateProjectionMatrix();
 viewer.camera.position.copy(to).add(new Vector3(x,y,z));
 viewer.camera.up.set(0,1,0);
 viewer.camera.lookAt(to);
 };
 viewer.render(snapshot);
 const gl=viewer.renderer.getContext();
 if(gl.getError()!==gl.NO_ERROR)throw Error("GL error");
 const data=new Uint8Array(780*440*4);
 gl.readPixels(0,0,780,440,gl.RGBA,gl.UNSIGNED_BYTE,data);
 return data;
 };
});
for(const id of process.argv.slice(2)){
 console.log(id,await page.evaluate(async id=>{
  const step=2*Math.PI/48;
  const start=await window.draw(id,0);
  let prev=start,worst=0;
  for(let i=1;i<=48;i++){
   const f=await window.draw(id,i*step);
   let d=0;
   for(let k=0;k<f.length;k+=4)d+=Math.abs(f[k]-prev[k]);
   worst=Math.max(worst,Math.round(d*4/f.length*100)/100);prev=f;
  }
  const last=await window.draw(id,0);
  return {frames:50,worstMeanRedDelta:worst,repeatPixelMismatch:last.reduce((n,c,i)=>n+(c!==start[i]),0)};
 },id))
}
}finally{await browser.close()}