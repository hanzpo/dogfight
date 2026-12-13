// Artwork in model space. The horizontal coordinate runs from the nose to the tail.
// Side A and B have separate islands so lettering reads forward on both faces.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

import { paintJ10 } from './j10a-paint.mjs';
import { LIVERIES } from '../../../src/sim/liveries.ts';

const selection = process.argv.slice(2);
const aircraft = Object.keys(LIVERIES);
for (const spec of selection) {
 const [id,variant='',extra]=spec.split(':');
 if (!aircraft.includes(id) || extra!==undefined || !LIVERIES[id].some(l=>l.id===variant)) {
   throw new Error('Unknown aircraft or livery ' + spec);
 }
}
const output='artifacts/studio/paint';
await mkdir(output,{recursive:true});
const browser=await chromium.launch();
try {
 const page=await browser.newPage();
 for (const spec of selection.length ? new Set(selection) : aircraft) {
 const [id,variant='']=spec.split(':');
 const img=id==='j10a' ? await page.evaluate(paintJ10,variant==='bayi') : await page.evaluate(async ({id,variant})=>{
 const [length,span,radome,paint,belly,nose,root,tip]={
   f16c:[15.2,9.9,-5.11,'#636a74','#a3a9ad','#797d80',[1.35,-.41,3.38],[4.7,2.28,3.58]],
   f15c:[19.7,13.3,-7.51,...(variant==='aggressor'?['#b1cdda','#b1cdda','#908e90']:['#939ca6','#a4acb3','#5e626a']),[1.95,-.42,4.92],[6.48,4.12,5.79]],
   fa18c:[17.3,11.9,-6.8,...(variant==='cf18'?['#84929e','#b0bac2','#bbc3c8']:['#879299','#a4adb2','#9ca5aa']),[1.5,.32,4.16],[5.7,2.27,4.16]],
   f5e:[14.6,8.25,-5.485,...(variant==='suisse'?['#e8e9e7','#c91725','#ebe8df']:['#d2b996','#b5b1a2','#191b20']),[1,.735,3.38],[3.95,2.25,3.17]],
   jas39c:[14.7,8.3,-4.44,'#939ca6','#b0b7bf','#7e868b',[1.1,.12,4.97],[4,3.64,4.8]],
   mig29a:[17.6,11.6,-5.32,'#9ca6a3','#b5bcba','#505963',[1.97,.22,4.41],[5.64,3.88,5.12]],
   su27s:[22.2,15,-8.1,'#a6bdce','#b5c7d2','#cecfca',[2.8,.03,5.08],[7.2,4.1,6.45]],
   m2000c:[14.6,9.35],
 }[id];
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=4096;
 const c=canvas.getContext('2d',{willReadFrequently:true});
 let mirror=false;
 function path(d,fill,stroke,width=.012){
   const p=new Path2D(d);
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
 }
 const black='#242b31',seam='#17233236';
 const line=(d,width=.009,ink=seam)=>path(d,null,ink,width);
 function disc(x,y,r,color,border,w=.013){
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);
   if(color){c.fillStyle=color;c.fill()}
   if(border){c.strokeStyle=border;c.lineWidth=w;c.stroke()}
 }
 function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(x,y,t,h,color=black,aspect=.8){
   c.save();c.translate(x,y);c.scale((mirror?-1:1)*aspect*h/72,-h/72);
   c.fillStyle=color;c.font='bold 100px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(t,0,3);c.restore();
 }
 function star(x,y,r,col,border,w=.018){
   c.save();c.translate(x,y);c.scale(r,r);
   path('M0 1L.225 .309 .951 .309 .364 -.118 .588 -.809 0 -.382 -.588 -.809 -.364 -.118 -.951 .309 -.225 .309Z',col,border,w/r);
   c.restore();
 }
 function crowns(x,y,r){
   const ink='#484d53';
   disc(x,y,r*.926,null,ink,r*.148);
   c.save();c.translate(x,y);c.scale(r,r);
   for(const [a,b] of [[-.357,.175],[.357,.175],[0,-.38]]){
     c.save();c.translate(a,b);
     path('M-.302 .214L-.098 .085 0 .196 .098 .085 .302 .214 .168 -.175 -.168 -.175Z',ink);
     c.restore();
   }
   c.restore();
 }
 function french(x,y,r){
   disc(x,y,r,'#c11e34');disc(x,y,.68*r,'#f3f3ec');disc(x,y,r*.36,'#18417a');
 }
 function usa(x,y,r,low=true){
   const ink=variant==='arctic'?night:low?'#525b65':'#26354a';
   const white=variant==='arctic'?ice:low?'#a8b1b7':'#e2e1d9';
   rect(x-r*1.89,y-r*.41,r*3.78,r*.82,ink);
   rect(x-r*1.75,y-r*.29,r*3.5,r*.58,white);
   rect(x-r*1.75,y-r*.095,r*3.5,r*.19,low?ink:'#ae3d3d');
   disc(x,y,r,ink);star(x,y,.91*r,white);
 }
 function checkers(start,end,h,step){
   rect(start,h-step/2,end-start,step,black);
   for(let t=start;t<end;t+=step)path('M'+t+' '+h+'l'+step/2+' '+step/2+' '+step/2+' '+(-step/2)+' '+(-step/2)+' '+(-step/2)+'Z','#d5a842');
 }
 // Broad pigment boundaries. Keep the strokes away from the fin codes.
 function camouflage(side){
   if(id==='f5e' && variant!=='suisse')tigerWings();
   if(id==='f15c'&&!side)eaglePlan();
   if(id==='f16c') {
     if (side) {
       path('M-8 2H-2.61V.421Q-2.998 .191 -2.417 -.038L-1.745 -1H-8Z','#9fa6ac');
       path('M1.91 .695L3.845 1.146 3.701 3.66H8V.42L6.15 .50 5.32 .545 3.923 .648Z','#8c9397');
     } else {
       path('M-8 3.84V-3.84H-.24Q-1.467 -.996 -2.276 -.86L-2.692 -.547V.547L-2.276 .86Q-1.467 .996 -.24 3.84Z','#9fa6ac');
     }
   }
 }

 // Lakenheath 86-0154. Each fin has a plain inner face and an independent outer face.
 // 78-0515, Nellis, 2011. The Blue Flanker bands wrap onto the belly,
 // but the four fin faces and the sides of the nose each differ.
 const eagleBlue='#4b7592', eagleInk='#161c26',eagleTrim='#e7e4d9';
 function aggressorBars(x,z,r){
   c.save();c.translate(x,z);c.scale(r,r);
   disc(0,0,.964,null,eagleInk,.091);
   star(0,0,.868,null,eagleInk,.085);
   for(const sign of [-1,1]){
     c.save();c.scale(sign,1);
     line('M.898 .374H1.82V-.374H.898M.971 .107H1.82M.971 -.107H1.82',.083,eagleInk);
     c.restore();
   }
   c.restore();
 }
 function aggressorFin(outer){
   if(outer){
     path(mirror?
       'M5.48 .25Q6.426 .512 6.932 .647C7.401 1.043 7.814 .928 7.928 .679Q8.241 .311 8.793 .473V-.06H5.48Z':
       'M5.48 .274Q5.992 .278 6.618 .579C7 1.147 7.449 .904 7.763 .615Q8.166 .172 8.884 .212V-.06H5.48Z',eagleBlue);
     path(mirror?
       'M5.645 .22C6.867 .192 7.046 1.098 7.27 1.542S7.647 2.185 7.989 2.25Q8.236 2.376 8.335 2.169T8.832 2.004V3.16H5.645Z':
       'M5.649 .243Q6.466 .131 6.989 1.077C7.281 1.542 7.296 1.844 7.604 1.863S8.025 1.628 8.75 1.755V3.16H5.649Z',eagleBlue);
   }else{
     path(mirror?
       'M5.735 .304C6.79 .177 7.476 .389 7.624 1.019C7.793 1.89 7.73 2.548 8.014 2.572C8.376 2.614 7.947 1.697 8.439 1.663L8.833 1.655V3.164H5.735Z':
       'M5.808 .206Q6.479 .273 6.992 .845C7.55 1.485 7.265 2.524 7.75 2.526C8.028 2.473 7.987 2.012 8.787 1.833V3.162H5.808Z',eagleBlue);
   }
 }
 function aggressorTail(outer){
   rect(7.445,2.81,1.38,.254,eagleInk);
   for(let row=0;row<3;row++){
     for(let col=row%2;col<17;col+=2)rect(7.452+.079*col,2.814+.081*row,.079,.081,'#e3af42');
   }
   if(!outer)return;
   // ACC shield, gold wings, sword and scroll.
   c.save();c.translate(8.012,2.407);
   path('M-.18 .155L-.149 .196H.149L.18 .155Q.14 .057 .172 -.045L0 -.164 -.172 -.045Q-.14 .057 -.18 .155Z','#275681',eagleTrim,.018);
   path('M-.151 .024L-.058 -.003 0 .024 .058 -.003 .151 .024 .161 -.044 0 -.15 -.161 -.044Z','#9a2921');
   for(const side of [-1,1]){
     c.save();c.scale(side,1);
     path('M.015 -.064L.044 .055 .065 .024 .111 .134 .13 .11 .1 -.014 .045 -.069Z','#deb352');
     c.restore();
   }
   line('M0 -.09V.165M-.054 .095H.054',.019,eagleTrim);
   path('M-.189 -.045Q0 -.246 .189 -.045L.203 -.105Q0 -.31 -.203 -.105Z',eagleTrim,'#d3a049',.013);
   c.restore();
   // Offset light edging, including the diagonal on the A.
   c.save();c.translate(7.537,1.347);c.scale(mirror?-1:1,1);
   const wa='M-.573 .636H-.465L-.397 .224 -.319 .636H-.211L-.126 .224 -.066 .636H.039L-.072 0H-.182L-.264 .416 -.343 0H-.455Z M.04 0L.205 .636H.345L.508 0H.396L.368 .128H.18L.15 0Z M.204 .226H.345L.275 .525Z';
   path(wa,eagleInk,eagleTrim,.022);
   c.restore();
   c.save();c.translate(7.328,.758);c.scale(mirror?-1:1,1);
   c.lineJoin='bevel';c.lineCap='square';
   const code='M-.625 .098L-.657 .125H-.743L-.776 .09V-.093L-.743 -.125H-.658L-.625 -.093V-.04L-.652 -.014H-.776 M-.401 .125H-.553V.012H-.434L-.399 -.023V-.092L-.431 -.125H-.522L-.553 -.097 M-.237 -.125L-.174 .125H-.125L-.062 -.125M-.208 -.033H-.092 M.153 .086L.119 .125H.035L.004 .09V-.093L.035 -.125H.12L.153 -.093V-.019H.093 M.228 -.125V.125H.344L.376 .093V.03L.344 -.002H.228M.296 -.002L.384 -.125 M.603 .094L.574 .125H.484L.451 .091V.039L.481 .01 .574 -.01 .603 -.038V-.093L.572 -.125H.482L.451 -.093';
   c.scale(1.143,1);
   line(code,.076,eagleTrim);line(code,.048,eagleInk);
   c.restore();
   text(7.312,.433,'AF 78 0515',.142,eagleInk,.821);
 }
 function aggressorWall(){
   rect(-4.3,-1.41,3.51,1.775,paint);
   path(mirror?
     'M-1.49 .297C-1.859 -.127 -1.554 -.41 -1.426 -.752Q-1.359 -1.049 -1.204 -1.296H-.805V.296Z':
     'M-1.227 .297Q-1.542 -.165 -1.152 -.452C-.876 -.649 -1.079 -.943 -.81 -1.196H-.794V.297Z',eagleBlue);
   path('M-4.253 .263L-4.107 .089 -2.015 -1.182 -2.946 -1.182 -4.283 -.818Z','#546a76');
 }
 function aggressorIntake(){
   // Outlined numbers and the squadron badges on the separate inlet wall UV.
   c.save();c.translate(-1.722,-.641);c.scale(mirror?-1:1,1);
   path('M-.258 .178L-.184 .246H-.102V-.239H-.187V.146L-.258 .094Z M.007 .246H.249V.165H.088V.049H.188L.262 -.022V-.171L.192 -.239H.053L-.011 -.176V-.109H.066V-.138L.089 -.16H.16L.183 -.136V-.057L.16 -.032H.007Z','#243f6c',eagleTrim,.022);
   c.restore();
   c.save();c.translate(-1.185,-.65);
   path('M-.173 .142L-.142 .176H.142L.173 .142Q.145 .061 .165 -.043L0 -.178 -.165 -.043Q-.145 .061 -.173 .142Z',mirror?'#ba8845':'#356495',eagleTrim,.015);
   if(mirror){
     disc(0,.038,.103,'#202129','#dbac41',.012);
     disc(0,.038,.061,null,'#dcb255',.012);
     line('M-.117 -.026L-.018 .041 .089 .149',.021,'#c84431');
   }else{
     line('M0 .144V-.116M-.141 .04H.141M-.1 .111L.108 -.065M.1 .111L-.108 -.065',.014,'#d6b26e');
     star(0,.022,.114,'#b92e30','#dfbf83',.009);
   }
   path('M-.176 -.049Q0 -.248 .176 -.049L.187 -.104Q0 -.304 -.187 -.104Z',eagleTrim,'#ceb575',.01);
   c.restore();
 }
 function aggressorProfile(){
   path(mirror?
     'M-7.51 1.15H-6.15C-6.348 .03 -6.19 -.067 -6.098 -.444C-5.979 -.988 -5.929 -1.109 -5.147 -1.109V-1.315H-7.51Z':
     'M-7.51 1.15H-4.311C-4.589 .274 -4.632 -.051 -4.409 -.457C-4.319 -.861 -4.631 -1.072 -5.147 -1.109V-1.315H-7.51Z',eagleBlue);
   path(mirror?
     'M-3.402 .912Q-3.24 .272 -2.25 .063L-1.779 .023C-1.497 -.485 -1.376 -.829 -1.249 -1.417H.492Q-.207 -.261 -.197 .185L1.467 .922Z':
     'M-3.412 .927Q-3.122 .112 -2.129 .061L-1.208 .036C-1.017 -.379 -.682 -.579 -.37 -1.417H1.819Q1.417 -.601 1.515 .934Z',eagleBlue);
   path(mirror?
     'M1.713 .357Q1.713 -.69 1.604 -1.459H2.878Q3.743 -.493 3.793 .305Z M5.028 .238Q6.133 -.633 7.913 -.149T9.344 -.024V.311Z':
     'M2.687 .313Q2.769 -.421 2.846 -1.415H4.481Q4.564 -.353 4.561 .148Z',eagleBlue);
   text(-7.297,-.697,'515',.074,eagleInk,.761);
 }
 function aggressorTop(){
   path('M-7.584 -1.252H-4.494C-4.652 .607 -6.271 -.747 -6.089 .734H-7.584Z',eagleBlue);
   // Swept port shoulder, spine and the two offset bands aft.
   path('M-3.28 -.442Q-2.427 -.694 -1.934 -1.141C-1.287 -1.742 .577 -3.163 1.46 -4.197C1.933 -3.102 1.43 -2.767 1.539 -2.107S.503 -1.6 .706 -.518C.894 .36 .339 1.693 -.246 1.989Q-1.611 2.172 -2.86 1.517C-2.061 1.122 -2.362 .575 -3.277 .512Z',eagleBlue);
   path('M3.692 -6.213C3.32 -5.484 2.77 -5.203 3.102 -4.885S3.236 -3.816 3.492 -3.519C3.677 -2.851 3.058 -2.772 2.842 -1.942S3.145 -.155 2.512 .738C1.78 1.947 1.8 2.733 .568 3.216L1.583 4.238C2.693 3.529 2.913 2.695 3.813 2.014S4.389 .117 4.103 -.476C3.77 -1.744 4.453 -2.273 4.621 -3.112Q4.721 -3.688 4.643 -4.078T5.422 -4.933Q6.104 -5.211 6.621 -5.026V-6.872H4.153Z',eagleBlue);
   path('M7.185 -1.49C6.262 -.017 6.464 .482 5.459 1.358C4.647 2.065 4.704 2.372 3.955 3.082S3.634 4.178 2.492 4.869L3.589 6.928H6.478V2.067H8.011V-1.512Z',eagleBlue);
   path('M5.714 1.633H9.959V4.761H5.774Z M6.21 -1.575H8.369Q9.447 -2.762 8.298 -3.063L6.197 -3.777Z',eagleBlue);
 }
 function aggressorBelly(){
   path('M-7.612 -1.237L-4.196 -1.21Q-4.414 -.057 -5.102 -.116T-6.147 1.169H-7.612Z',eagleBlue);
   path('M-1.408 1.076Q-.811 .991 -.544 -.152C-.403 -.938 -.326 -1.777 .214 -2.148C.748 -2.639 .097 -2.743 .166 -3.272L.868 -4.874C2.133 -3.895 1.659 -2.476 1.674 -1.327C1.671 -.051 .046 .836 .046 1.589Q.046 2.723 1.373 4.231L-.836 3.321C-1.401 2.733 -1.281 2.104 -1.306 1.623Q-1.547 1.093 -1.408 1.076Z',eagleBlue);
   path('M.539 3.207Q1.863 2.276 1.694 1.288C1.506 .448 1.574 -.47 2.706 -.858C2.87 -1.141 2.682 -1.922 3.362 -2.323Q4.181 -2.806 3.788 -3.864C3.473 -4.722 2.657 -4.912 2.162 -5.289L3.643 -6.953H6.591V-5.931Q5.784 -5.134 5.772 -4.16Q4.557 -4.022 4.514 -2.813C4.341 -1.983 4.526 -1.47 4.444 -1.248C4.119 -.442 3.683 -.323 3.248 .081Q3.022 .687 3.122 1.453C3.273 2.329 3.044 2.635 3.024 3.387Q2.989 3.994 1.87 4.989Z',eagleBlue);
   path('M2.635 5.636Q3.372 3.778 5.078 3.762Q5.775 3.713 5.964 2.217H6.374V6.992H3.635Z M6.481 -1.758H9.954V-4.79H6.258Z M6.503 1.744H9.839Q9.893 2.845 8.435 2.994T7.311 4.621H6.125Z',eagleBlue);
 }
 function eagleFin(outer) {
   const panel='#2c364476', edge='#d3d4c74d';
   if(variant==='aggressor'){
     aggressorFin(outer);
   }else{
     path('M6.18 .16Q6.9 .19 6.85 .46T7.21 1.28Q7.64 1.66 7.69 2.47C7.76 2.86 8.15 2.96 8.344 2.747S8.21 2.34 8.324 2S8.482 1.26 8.149 .915Q7.99 .676 7.893 .48C7.75 .117 7.101 .339 6.18 .16Z','#737f8e');
     path('M8.025 .3L8.087 .621 8.343 1.997H8.75V.3Z','#8a9299ab');
   }
   line('M5.695 .091L8.59 .183V.41M6.036 .379L6.395 .331 6.537 .39',.009,'#343e4935');
   line('M8.69 .41H7.956L8.294 1.965H8.72',.016,panel);
   line('M8.672 .391H7.935L8.276 1.972',.009,edge);
   for(const z of [.492,.665,1.021,1.83,1.933]) rect(7.852+z*.218,z,.027,.049,'#262f3c93');
   if(variant==='aggressor'){aggressorTail(outer);return;}
   rect(7.5,2.811,1.39,.245,'#1a1c23');
   for(const z of [2.812,2.974])rect(7.5,z,1.39,.032,'#c69849');
   line('M7.71 2.755H8.666M7.593 2.689H8.622',.008,'#4f54637a');
   if(!outer)return;

   // Draw the shield and folded scroll in the subdued ink of the squadron marking.
   c.save();
   c.translate(7.993,2.387);
   path('M-.181 .168L-.149 .206H.149L.181 .168Q.143 .058 .17 -.044L0 -.175 -.17 -.044Q-.143 .058 -.181 .168Z','#626d785c','#495160',.012);
   for(const hand of [-1,1]) {
     c.save();c.scale(hand,1);
     path('M.013 -.03L.079 .141 .083 .034 .126 .076 .108 -.036 .044 -.087 .016 -.057Z','#475360');
     line('M.023 -.091L.114 -.041',.013,'#39404b');
     c.restore();
   }
   path('M0 -.091L-.016 .034 -.036 .021 -.015 .082 0 .12 .015 .082 .036 .021 .016 .034Z','#444b54');
   path('M-.18 -.045Q0 -.216 .18 -.045L.213 -.109Q0 -.286 -.213 -.109Z','#84909a','#495260',.012);
   line('M-.174 -.099Q0 -.232 .174 -.099',.012,'#535d69');
   c.restore();

   // Narrow block lettering. The two small lines and three digits share a baseline.
   c.save();c.translate(7.541,1.248);c.scale(mirror?-1:1,1);
   const stencil='#181d26';
   path('M-.47 0V.635H-.364V.108H-.033V0Z M.065 0V.635H.178L.405 .199V.635H.51V0H.399L.171 .432V0Z',stencil);
   c.restore();
   c.save();c.translate(7.314,.402);c.scale(mirror?-1:1,1);
   for(const [h,t] of [[.313,'AF'],[.086,'86']]){
     c.fillStyle=stencil;c.textAlign='center';c.textBaseline='middle';
     c.save();c.translate(-.374,h);c.scale(.00186,-.00227);c.font='bold 100px Arial';c.fillText(t,0,5);c.restore();
   }
   path('M-.205 0V.401H-.141V0Z M-.079 .401H.161V.336H-.014V.231H.111L.178 .165V.062L.115 0H-.016L-.079 .063V.113H-.011V.091L.014 .065H.09L.113 .089V.14L.086 .166H-.079Z',stencil);
   c.fillStyle=stencil;
   c.fill(new Path2D('M.381 0V.103H.206V.174L.366 .401H.445V.168H.486V.103H.445V0ZM.381 .168V.311L.281 .168Z'),'evenodd');
   c.restore();
 }
 function eagleSides() {
   if(variant==='aggressor'){
     aggressorProfile();
   }else{
     // Soft transition between the two exterior greys on the shoulder.
     path('M-7.56 -.084Q-7.204 .147 -6.862 .16C-6.341 .197 -6.135 -.13 -5.682 -.152Q-4.788 -.18 -4.133 -.081L-2.978 .162H.731V.95H-7.56Z','#707d8d');
     path('M-4.137 .135L-3.732 -.113 -3.08 -.174 -2.467 .082Z','#86929c');
   }
   const etched='#27334431';
   for(const y of [-7.51,-7.115,-6.490,-6.295,-5.535,-4.157,-3.892,-2.158,-1.841,-1.37,-.587,.12,1.33,2.23,4.27,5.145,6.285,7.146,8.372]){
     line('M'+y+' .355V-1.29',.009,etched);
   }
   line('M-7.509 .153V-1.202',.019,'#303441aa');
   line('M-7.488 .143V-1.198',.009,'#c3c7c86a');
   line('M-7.46 -.17L-6.459 -.123H-4.604L-4.143 -.26M-7.45 -.569L-6.432 -.514 -5.474 -.557 -4.365 -.554M-7.311 -.877L-6.667 -.844H-4.839',.009,etched);
   for (const y of [-6.97,-5.091]) {
     line('M'+y+' -.185h.383l.039 -.037v-.214l-.037 -.039h-.385l-.036 .038v.207Z',.008,etched);
     for(const x of [y+.033,y+.356])disc(x,-.433,.008,'#22313d9e');
   }
   for(const y of [-4.906,-4.857,-4.808]) rect(y,.071,.022,.063,'#2936469b');
   rect(-6.794,-.699,.466,.025,'#4d545c');
   line('M-6.782 -.694l.191 -.078h.185',.017,'#33373fba');
   // Formation lights and low contrast national marking.
   for (const [x,z,w] of [[-6.058,-.637,.695],[5.64,-.268,.658]]) {
     rect(x-.021,z-.02,w+.037,.114,'#444b5696');
     rect(x,z,w,.073,'#c9c49d');
     rect(x+w*.796,z,.018,.073,'#6f7071');
     rect(x,z+.038,w,.018,'#ddd7ac');
   }
   if(variant==='aggressor'){
     aggressorBars(-4.641,-.476,.191);
   }else{
     c.save();c.globalAlpha=.28;usa(-6.107,-.113,.151);c.restore();
   }
   path('M-5.72 .075H-5.578L-5.647 -.061Z','#584641','#c1b7a7',.009);
   path('M-5.688 .056H-5.608L-5.646 -.022Z','#b3ada2');
   path('M-5.546 .132H-5.148V.081H-5.546L-5.581 .103Z','#c8b675');
   text(-5.358,.11,'RESCUE',.031,'#303445');
   disc(-3.097,.242,.085,'#343d49','#b1b1a7',.018);
   disc(-3.088,.234,.063,'#212736');
   line('M-1.324 -.458L-.483 -.511H2.762L3.467 -.489H5.298M-.459 -.247H.214L.395 -.327H1.336L1.482 -.377H2.283',.009,etched);
   for(const y of [-.682,1.675,3.792]){
     line('M'+y+' -.278h.411l.065 -.051v-.211h-.476Z',.009,etched);
     rect(y+.034,-.356,.127,.016,'#3a465475');
   }
   // The outer walls of the intakes use their own projection above the forward fuselage.
   c.save();c.translate(0,3.354);c.scale(1,1.77);
   if(variant==='aggressor'){
     aggressorWall();
   }else{
     rect(-4.3,-1.41,3.51,1.775,'#949da8');
     path('M-4.253 .263L-4.107 .089 -2.015 -1.182 -2.946 -1.182 -4.283 -.818Z','#565e6a');
     path('M-3.638 -.074L-2.452 .02 -1.266 .048 -.812 .126V.26H-3.831Z','#808996');
   }
   line('M-4.09 .134L-2.082 -1.125M-4.016 .132L-2.043 -1.121M-3.535 -.305L-2.582 -.944',.019,'#434a547c');
   path('M-3.177 -.149H-2.916L-2.842 -.067H-3.072Z','#353d45');
   path('M-2.821 .042L-2.402 .034 -2.381 .091 -2.998 .1Z','#303843');
   rect(-2.733,.056,.106,.024,'#a3a6a3');
   line('M-2.08 .197L-1.852 -1.186M-1.982 .04L-1.431 -.01 -1.315 -.551 -1.918 -.624M-1.216 .063V-1.176M-3.569 -.287L-2.038 -.377',.011,'#444e5e6b');
   line('M-1.601 -.185h.146l.015 -.148h-.142Z',.008,etched);
   if(variant==='aggressor')aggressorIntake();
   c.restore();
   eagleFin(false);
 }
 function eaglePlan() {
   if(variant==='aggressor'){
     aggressorTop();
   }else{
     // The wing roots carry through into the two darker areas on the outer panels.
     path('M-6.962 0C-5.1 1.062 -4.217 .02 -2.899 .758S-2.11 1.464 -.123 1.292C1.101 1.236 1.196 2.31 1.362 2.853S3.02 4.188 3.496 5.289 4.74 5.59 4.783 5.026 4.802 3.577 4.482 3.031C4.215 2.586 3.115 2.004 3.041 1.207Q2.802 .418 1.835 .108C.847 -.431 -1.136 .623 -2.605 .177S-5.744 -.757 -6.962 0Z','#687789');
     path('M-6.978 0Q-5.109 -.799 -4.119 -.103C-3.3 .375 -2.747 -.464 -2.9 -.949S-1.118 -1.575 -.596 -1.325C.511 -.759 .328 -2.396 1.496 -2.478C2.647 -2.614 2.156 -3.586 3.152 -4.307Q4.67 -5.555 4.853 -4.424C5.094 -3.048 3.221 -3.052 3.646 -1.297Q4.026 .155 3.384 -.152C2.156 -.767 1.692 .52 .298 .117S-2.714 .88 -6.978 0Z','#728093');
   }
   for(const side of [-1,1]){
     c.save();c.scale(1,side);
     if(variant!=='aggressor'){
       path('M6.944 2.528C7.245 2.289 7.977 2.394 8.305 2.808S9.663 3.722 9.245 4.021C8.676 4.275 8.323 3.841 7.971 3.551S6.482 2.994 6.944 2.528Z','#738190');
       path('M4.374 .327Q4.919 .224 5.899 .192V1.286H4.461Q3.965 .793 4.374 .327Z','#7e8998');
     }
     rect(6.025,.086,1.39,1.223,'#74757b');
     for(const x of [6.224,6.913,7.248])line('M'+x+' .14V1.288',.014,'#332c344d');
     line('M-4.078 .809H-3.123L-2.748 .862H-1.745V1.527M-4.062 1.434L-1.808 1.512M-3.434 .818V1.45M-3.013 .828V1.47M-2.128 .837V1.492',.014,'#3642526b');
     path('M-1.852 .915H-1.653V1.358H-1.852Z','#303845');
     for(let i=0;i<9;i++)line('M-1.823 '+(.945+i*.049)+'h.148',.017,'#828a8f');
     for(const x of [-.736,2.838,4.337]){
       line('M'+x+' .771h.318l.041 .044v.387h-.359Z',.013,'#14213548');
       rect(x+.079,.853,.143,.017,'#484f5796');
     }
     for(const x of [-.736,2.838,4.337]){
       disc(x+.107,1.079,.059,null,'#3742517a',.014);
       disc(x+.107,1.079,.039,'#596576c4');
     }
     line('M-1.713 1.482L-1.099 1.54 -.881 1.819 -.324 1.773 1.614 3.675 3.419 5.516 4.158 6.308',.017,'#323b466e');
     line('M6.659 2.289L8.271 3.688 9.636 3.886M7.134 2.793L9.261 3.166M8.118 1.961L8.989 2.147 9.475 3.029',.012,'#3138454d');
     line('M4.342 6.428L4.903 6.283',.064,'#c9c19d');
     line('M4.36 6.435L4.911 6.288',.019,'#ede3b6');
     c.restore();
   }
   // Vent in the spine ahead of the articulated brake.
   path('M-2.308 -.298Q-2.44 0 -2.308 .298L-2.116 .287Q-2.227 0 -2.116 -.287Z','#272e37','#bbc0bd',.014);
   for(let i=-3;i<=3;i++)line('M-2.317 '+i*.069+'h.133',.021,'#626b72');
 }
 function eagleAtlas(){
   for (const reverse of [false,true]) {
     mirror=reverse;
     c.save();c.scale(2,2);
     c.translate(mirror?722:176,mirror?889:318);
     c.scale(mirror?-146:146,-99);
     c.translate(-5.35,0);
     c.beginPath();c.rect(5.301,-.048,3.602,3.195);c.clip();
     rect(5.3,-.053,3.614,3.209,paint);
     eagleFin(true);
     c.restore();
   }
   // Inlet depth across the ramp, two cap tones and the paired lamps.
   const duct=c.createLinearGradient(0,86,0,623);
   duct.addColorStop(0,'#888d94');duct.addColorStop(.25,'#404753');
   duct.addColorStop(.68,'#11151d');duct.addColorStop(1,'#090b0c');
   rect(0,0,292,660,duct);
   rect(124,668,136,118,'#485362');
   rect(187,781,46,42,'#383f49');
   rect(296,714,37,54,'#e7dbc1');
   rect(342,714,37,54,'#c34534');
   rect(147,682,34,43,'#6a3e34');
   rect(419,721,99,66,'#7d8186');
 }

 // 86-0314, 354 FW, April 2008. Two independent wing patterns meet
 // the wraparound fuselage bands at the leading-edge extensions.
 const ice='#dfdfd9', slate='#747c84', night='#202530';
 function arcticPattern(view){
   if(view==='top'){
     rect(-10,-7,20,14,slate);
     path('M-6 -2V2H-1.956L-2.945 .478Q-3.311 .183 -2.828 -.472L-2.011 -1.694Z',night);
     path('M-2.483 1.448Q-2.061 1.019 -1.786 .426L-1.353 -.358Q-1.022 -.825 -1.985 -1.363L-.429 -1.415C.187 -1.095 .364 -.576 .116 .106Q-.219 .815 -.23 1.416Z',ice);
     path('M-.412 1.49C-.392 .951 .112 .643 .099 .176S-.198 -.751 -.55 -1.314L1.945 -4.273 2.194 -3.465C2.065 -2.529 1.63 -2.065 1.237 -1.71C.931 -1.434 .612 -.767 1.16 -.293Q2.204 .753 1.442 1.411L.657 2.286Z',night);
     // Starboard wing, mid-chord stripe with an irregular narrow white gap.
     path('M.61 2.478Q1.773 2.082 2.455 2.269C2.82 2.339 2.632 1.6 3.88 1.412V2.653Q3.172 3.059 2.737 2.791Q2.178 2.565 .984 3.253Z',ice);
     path('M1 3.782Q2.296 3.61 2.756 4.02C3.123 4.314 3.094 4.124 3.922 4.186V2.54C3.485 2.618 3.147 3.139 2.602 2.919S1.446 2.793 .734 3.23Z',night);
     path('M1.021 -1.695Q1.863 -1.458 2.469 -1.214L3.543 -1.11 3.496 -1.744C2.233 -1.738 2.132 -2.528 1.772 -2.77Z',ice);
     path('M1.939 -3.852Q3.064 -3.708 3.728 -3.281L4.692 -3.089 4.192 -5.4H2.237Z',night);
     path('M1.756 -.498Q2.564 -.796 2.706 -.002T2.774 1.104L4.461 1.433 4.281 -.27 4.875 -1.336H2.371Z',ice);
     path('M4.114 1.788C4.347 1.262 4.212 .854 4.4 .299S4.279 -.659 4.37 -1.081L5.971 -1.28Q6.885 -1.353 7.131 -2.565L8 -3.7V4H7.481C7.434 1.721 6.708 1.467 5.685 1.382Z',night);
     path('M5.272 2.916Q5.938 2.183 6.516 2.186Q7.156 2.202 7.073 3.391L4.62 3.655Z',ice);
     return;
   }
   if(view==='belly'){
     rect(-10,-7,20,14,slate);
     path('M-6 2H-2.253L-2.897 .877C-3.582 .429 -4.822 .475 -4.851 -.029S-3.169 -.415 -2.96 -.868L-2.305 -2H-6Z',night);
     path('M-2.859 -1.597C-2.171 -.809 -1.926 -.33 -1.897 .067Q-1.766 .634 -2.413 1.423L.414 1.675 .439 -1.924H-1.79Z',ice);
     path('M-.048 1.272Q-.252 .622 -.16 .112C-.121 -.096 -.34 -.569 -.013 -1.105L1.546 -4.486C2.039 -4.066 2.237 -3.866 1.881 -2.861Q1.68 -2.161 1.097 -1.353C.89 -.999 .692 -.812 .681 -.49L.642 .184Q.623 .831 .999 2.102Z',night);
     path('M1.298 2.718Q1.829 1.834 1.588 1.444L2.453 .874Q2.705 .374 2.744 -.267L2.435 -1.132Q2.69 -1.711 3.759 -2.945L4.81 -1.127 4.566 -.211 4.89 .626 3.258 1.94C2.77 2.216 2.25 2.078 1.694 3.317Z',ice);
     path('M2.446 3.884Q2.449 3.011 2.376 2.52Q2.401 2.178 3.075 1.745L4.063 1.256 4.207 2.926C3.554 2.596 3.171 3.023 2.902 3.566Z',night);
     path('M4.022 1.445Q4.323 .811 4.359 .221C4.515 -.216 4.073 -.991 4.178 -1.461L6.623 -1.017 6.794 .957Q6.108 1.669 6.658 2.259L7.651 2.737V3.824H5.451Z',night);
     path('M5.126 -1.354C5.603 -2.15 6.249 -1.99 6.678 -2.268Q7.07 -2.674 7.159 -3.09H4.55Z',ice);
     return;
   }
   rect(-10,-7,20,14,slate);
   path('M-8 3H-1.935Q-1.651 1.472 -2.608 .511C-2.487 .044 -3.754 -.405 -4.368 -.573L-4.494 -1.91H-8Z',night);
   path('M-1.84 1.401C-1.282 .852 -1.883 .234 -1.792 -.162L-2.716 -1.132H.124L.332 .123 -.166 1.164Z',ice);
   path('M-.299 1.437C-.137 .878 .417 .462 -.021 .046Q-.26 -.442 -.165 -.867H.645Q.592 -.301 .77 -.135L1.931 .428 1.774 1.4Z',night);
   path('M2.142 1.37Q2.724 .713 2.589 .283L2.532 -.77 2.87 -1.922H4.644L5.102 .646 4.962 1.337Z',ice);
   path('M4.117 1.564C4.079 1.081 4.583 .352 4.359 -.087L4.246 -.733 4.17 -2.03H8V2.15L4.669 2.511Z',night);
   path('M5.071 2.676Q5.702 2.893 6.375 2.619L7.621 2.463V3.756H5.184Z',ice);
 }
 function arcticFin(){
   const pale='#ebe9dc', stencil='#a5a9ab', fine='#494d50b5';
   line('M4.042 1.14H6.828M4.239 1.143V.579M5.776 1.132L5.71 .696H6.619M6.312 1.103V.559M4.224 1.167L5.978 2.838M5.537 1.141L6.807 2.888M5.718 1.149L6.897 2.888',.012,fine);
   line('M5.55 1.147L6.825 2.889M5.723 1.15L6.919 2.887',.009,'#d6d6c45f');
   for (let i=0;i<30;i++)disc(5.514+i*.042,1.182+i*.055,.008,'#12192170');
   rect(5.841,2.962,1.794,.024,'#4b5355');
   rect(5.993,3.026,1.55,.011,'#777f87');
   c.save();c.translate(6.319,2.774);c.scale(mirror?-1:1,1);
   path('M-.143 .129Q-.051 .104 0 .15Q.065 .109 .143 .129L.112 -.066Q.057 -.124 0 -.142Q-.116 -.091 -.119 -.043Z',night,'#b2b2aa',.012);
   path('M-.088 -.046L-.032 .09 .039 .101 .033 .051 .072 .032 .032 .004 .014 -.048 -.013 -.022 -.062 -.084Z',ice);
   line('M-.147 -.054Q.013 -.268 .145 -.052',.024,night);
   c.restore();
   // Alaska silhouette under the shield.
   c.save();c.translate(6.069,2.357);
   path('M-.194 .068L-.137 .062 -.165 .143 -.12 .132 -.088 .167 -.041 .183 .044 .168 .111 .141 .123 .017 .151 -.052 .188 -.044 .233 -.11 .25 -.159 .144 -.089 .086 -.071 .041 -.083 .012 -.049 -.016 -.119 -.074 -.131 -.048 -.069 -.168 -.132 -.232 -.151 -.328 -.154 -.186 -.111 -.139 -.061 -.163 -.021 -.125 -.018 -.186 .014Z',night);
   c.restore();
   // Letterforms outlined in off-white, square cut at the top of the K.
   c.save();c.translate(5.672,1.79);c.scale(mirror?-1:1,1);c.lineJoin='round';
   const ak='M-.394 0L-.239 .485H-.122L.007 0H-.092L-.117 .104H-.273L-.305 0ZM-.247 .187H-.139L-.192 .387ZM.063 0V.485H.159V.282L.287 .485H.4L.256 .265 .415 0H.299L.192 .188 .159 .141V0Z';
   c.fillStyle=stencil;c.fill(new Path2D(ak),'evenodd');line(ak,.014,pale);
   c.restore();
   c.save();c.translate(5.301,1.442);c.scale(mirror?-.00321:.00321,-.00437);
   c.textAlign='center';c.textBaseline='middle';c.font='bold 100px Arial';
   c.lineWidth=5;c.strokeStyle=pale;c.strokeText('354 FW',0,4);
   c.fillStyle=stencil;c.fillText('354 FW',0,4);c.restore();
   text(5.092,.878,'AF 86 314',.092,stencil,.685);
   // Red 14 and the small crest sit on opposite sides of the jet intake lip.
   text(-2.116,-.641,'14',.259,'#b92e2a',.68);
   c.save();c.translate(-1.641,-.632);
   path('M-.118 .11Q0 .158 .127 .086L.102 -.078 0 -.124 -.115 -.046Z','#283654','#bbb59b',.012);
   path('M-.076 -.01L-.008 .085 .061 .029 .022 -.01 .081 -.049 -.03 -.077Z','#7993a3');
   c.restore();
   text(-4.839,.017,'314',.109,stencil,.727);
 }

 function hillTail() {
   // 88-0419. The forward half of the stripe ends at the swept leading edge.
   const carbon = '#23262d', edge = '#3139416b';
   rect(5.54, 2.895, 1.99, .219, '#15171d');
   for (let i=0; i<5; i++) {
     c.save();
     c.translate(6.125+i*.271, 3.005);
     path('M-.134 0L0 .104 .134 0 0 -.104Z', '#dda124');
     c.restore();
   }
   rect(5.96, 3.11, 1.59, .21, '#777e84');
   line('M4.23 1.16L5.98 2.83H5.625M5.538 1.147L6.813 2.887M5.695 1.147L6.9 2.887',.015,edge);
   line('M5.519 1.147L6.804 2.888M5.7 1.15L6.908 2.887',.009,'#d6d6c467');
   for (let i=0; i<32; i++) disc(5.527+i*.04, 1.175+i*.053, .0072, '#272c3252');
   line('M3.61 1.134H6.69M4.233 1.141V.617M5.768 1.141L5.71 .716H6.615M6.312 1.141V.574',.012,edge);
   // Air Combat Command crest, with a folded scroll at the foot
   c.save();
   c.translate(6.272,2.57);
   path('M-.165 .152L-.131 .2H.128L.163 .153Q.132 .07 .157 -.064L0 -.177 -.155 -.066Q-.131 .09 -.165 .152Z','#174268','#c2a356',.012);
   path('M-.149 -.063L-.117 .001 -.095 -.034 -.063 .01 -.037 -.032 0 .012 .037 -.032 .063 .01 .095 -.034 .117 .001 .149 -.063 0 -.16Z','#a23830','#efeee7',.009);
   for (const side of [-1,1]) {
     c.save();
     c.scale(side,1);
     path('M.008 -.056L.108 .153 .094 .036 .057 -.011Z','#e7b848');
     path('M.026 .016L.08 .072 .07 .036Z','#b27c28');
     c.restore();
   }
   path('M0 -.095L-.011 .103H-.044V.119H-.007L0 .164 .007 .119H.044V.103H.011Z','#e5e6db');
   path('M-.18 -.05Q0 -.218 .18 -.05L.213 -.113Q0 -.281 -.211 -.115Z','#e8e1cf','#ceb252',.012);
   line('M-.161 -.107Q0 -.228 .167 -.111',.013,'#293039');
   c.restore();

   // Original block lettering. Reverse positions across the atlas, never glyphs.
   const blocks = {
     H:'M0 0V1H.172V.596H.55V1H.722V0H.55V.424H.172V0Z',
     L:'M0 1H.172V.173H.703V0H0Z',
     '4':'M.331 1H.5V.404H.573V.238H.5V0H.331V.238H0V.407ZM.165 .404H.331V.71Z',
     '1':'M0 .83L.06 1H.19V0H.018V.81Z',
     '9':'M0 .807L.166 1H.436L.614 .813V.168L.448 0H.143L0 .15V.276H.171L.228 .171H.377L.443 .239V.423H.155L0 .585ZM.17 .77V.647L.221 .593H.443V.761L.373 .832H.226Z',
     T:'M0 1H.703V.823H.447V0H.26V.823H0Z',
     F:'M0 0V1H.599V.827H.172V.597H.495V.425H.172V0Z',
     W:'M0 1H.167L.279 .356 .388 .918H.536L.656 .352 .759 1H.933L.755 0H.585L.46 .568 .345 0H.18Z',
   };
   function letters(x,z,h,layout,stretch) {
     c.save();
     c.translate(x,z);
     c.scale((mirror?-1:1)*h*stretch,h);
     for (const [letter,at,size=1,up=0] of layout) {
       c.save();
       c.translate(at,up); c.scale(size,size);
       c.fillStyle=carbon;
       c.fill(new Path2D(blocks[letter]),'evenodd');
       c.restore();
     }
     c.restore();
   }
   letters(5.731,1.79,.48,[['H',-.81],['L',.065]],1.04);
   letters(5.344,1.292,.35,[
     ['4',-2.137],['1',-1.468],['9',-1.175],['T',-.407,.52,.481],
     ['H',.017,.52,.481],['F',.602],['W',1.259],
   ],.91);
 }
 function hillFuselage() {
   // Subdued fin and aft fuselage markings. Rescue stencil by the canopy sill.
   if(variant==='arctic')arcticFin();
   else hillTail();
   usa(4.04,.349,.154);
   path('M-4.434 .25H-4.11L-4.019 .285 -4.11 .326H-4.434Z','#c2c5c2','#48535c88',.011);
   text(-4.263,.286,'RESCUE',.04,'#55616a');
   path('M-2.237 .319H-2.05L-2.145 .18Z','#5b6065','#e5e5dd',.013);
   path('M-2.198 .296H-2.09L-2.144 .222Z','#cecfce');
   line('M-2.206 .107H-1.964M-1.932 .071L-1.921 .117M-1.892 .071L-1.882 .117',.016,'#303741');
   line('M-4.556 .403L-4.547 .254 -4.492 .197 -3.994 .191 -3.951 .243V.421M-4.407 .424Q-3.217 .372 -2.328 .447L-1.199 .771M-5.11 .107L-4.936 .042H-4.58');
   rect(-2.657,-.758,.43,.112,'#989da1');
   path('M-2.624 -.703Q-2.524 -.756 -2.218 -.703Q-2.524 -.655 -2.624 -.703Z','#373e44');
   disc(-2.548,-.702,.032,mirror?'#992f2a':'#3a7260');
   line('M-2.667 -.675L-2.679 -.999M-1.1 -.427L-1.212 -.994M.793 -.424H1.781L1.914 -.631H.937Z',.012,'#3c414745');
   line('M5.22 .46L5.465 .278 5.754 .345H6.4M6.222 .58V-.625M6.323 .523V-.612',.013,'#31374066');
 }
 function hillSpine() {
   // Narrow off-white walkway and the outlined panels on the spine
   const ash='#d3d3c0bd';
   rect(-.67,-.55,.516,1.10,'#5c626ccc');
   for(const sg of [-1,1]){
     c.save();c.scale(1,sg);
     line('M-1.384 .337L-.82 .684 1.275 .677 1.604 .708 5.812 .708 6.218 .762',.017,'#393e45d4');
     line('M-1.24 .343L-.623 .602H1.287L1.613 .631H4.106M-.481 .516H.618V.21M-.09 .293L-.334 .453',.016,ash);
     line('M-.69 .42L-.49 .13H.517L.56 .171V.53M-.342 .171V.49M.87 .218H1.254L1.291 .286V.517H.874Z',.011,'#252c3766');
     line('M-.038 .026L-.361 .173V.032M-.564 .029H-.464',.019,ash);
     line('M-.79 .34L-.256 .468 .263 .474',.011,'#d0cfbd70');
     line('M4.011 .816H5.637L6.03 .768H6.468M5.239 .701V1.169M5.32 .701V1.169M4.133 .825L4.592 1.208',.013,'#34393f64');
     line('M-1.125 1.058L-.585 1.136 .764 1.262H3.476M-1.331 1.261L-.528 1.453 2.07 4.396',.019,'#313940a8');
     line('M1.672 1.397L2.423 1.636 3.143 1.656M2.489 1.86L2.501 2.88',.011);
     path('M-3.022 .586Q-2.701 .83 -2.095 .745Q-2.636 .888 -3.022 .586Z','#303a4691');
     for (const x of [1.58,1.88,2.20,2.49,2.788,3.075,3.386,3.669]){
       rect(x,.78,.156,.021,'#22272d83');
       rect(x,.809,.129,.014,'#24292f66');
     }
     c.restore();
   }
 }

 // AC 301, Leeuwarden 1995. Stencil coordinates follow the outside faces
 // of the sloped fins, the two rudders and the projection under the LEX.
 function bullsTail(){
   // VFA-37 301, Leeuwarden, 1995
   // https://www.flickr.com/photos/109661044@N07/50548097398/
   const ink='#202933',pale='#dbe1de',joint='#3744545e';
   path('M3.015 .528L5.113 2.907H6.57V2.381H4.958Q4.839 2.38 4.726 2.272L3.212 .535Z',ink);
   path('M3.118 .574L4.624 2.185 4.657 2.201 3.187 .564Z',pale);
   rect(4.858,2.696,1.614,.028,pale);
   c.save();c.translate(5.437,2.483);c.scale(mirror?-1:1,1);
   path('M-.098 0H.023V.188H-.098ZM-.064 .029V.157H-.012V.029ZM.056 0H.09V.188H.056Z',pale);
   c.restore();
   // Upper fairings and the light just forward of their ends.
   path('M5.182 2.186L5.225 2.13 5.329 2.139 5.407 2.232V2.32H5.177Z','#65717c');
   path('M5.191 2.312H5.389L5.352 2.265 5.289 2.246 5.204 2.255Z','#6c2e31');
   line('M5.204 2.304H5.347',.014,'#b6887e');
   path('M5.146 2.139H5.19V2.077H5.166V2.122H5.146Z','#313841');
   line('M5.325 2.168H5.706M5.105 2.036H5.277',.011,joint);
   // Narrow the A at its crown and turn the ends of the C inward.
   c.save();c.translate(5.821,1.523);
   c.transform(mirror?-1:1,0,.226,1,0,0);
   path('M-.15 .046L-.116 .644H.104L.14 .046H.097L.077 .345H-.089L-.105 .046ZM-.084 .397H.076L.06 .607H-.069Z',ink);
   path('M.145 -.047H-.158V-.705H.156V-.589H.11V-.66H-.112V-.097H.096V-.17H.145Z',ink);
   c.restore();
   // Front view of the bull, with the bent forelegs below the shoulders.
   c.save();c.translate(4.545,1.539);
   path('M-.04 .232Q-.115 .258 -.097 .356L-.066 .405Q-.075 .306 -.006 .319Q.061 .344 .164 .312Q.211 .302 .204 .411Q.264 .314 .2 .254L.148 .204Q.076 .045 .177 -.032L.227 -.091Q.285 -.133 .272 -.016Q.31 .002 .288 .058Q.336 .153 .362 .084L.38 .013 .32 -.004Q.311 -.159 .233 -.118L.254 -.239 .294 -.336 .292 -.381H.249L.244 -.327Q.16 -.105 .063 -.185L.052 -.249 -.069 -.358 -.136 -.37 -.044 -.303 .014 -.246 -.023 -.239 -.119 -.299 -.086 -.207Q-.139 -.128 -.219 -.207L-.322 -.343 -.385 -.364 -.356 -.317 -.32 -.292 -.231 -.12 -.213 -.021Q-.111 .093 -.04 .232Z',ink);
   path('M.058 .238L.127 .222 .093 .174 .057 .19ZM.027 -.14L.115 -.084 .074 -.156 -.001 -.177Z','#5a66738a');
   c.restore();
   path('M5.061 1.023L5.454 1.989 5.412 2.007 5.014 1.037Z','#cdbe97','#39404e46',.011);
   line('M3.178 .598H5.343L5.745 2.248H6.225M3.71 .7L3.935 .891H5.211L5.564 1.866M4.669 .898L4.734 1.057',.009,'#343c493d');
   line('M5.055 2.219L4.891 2.215 4.343 1.603M5.435 .936L5.507 1.285M5.559 1.5L5.636 1.868',.008,'#cecfc65b');
   for(const z of [.605,1.31,1.952]){
     const x=5.408+.219*(z-.494);
     line('M'+(x-.019)+' '+(z-.042)+'l.018 .085',.025,'#252c357f');
     disc(x-.045,z,.012,'#5b6269');
   }
   text(4.358,.78,'USS  DWIGHT  D. EISENHOWER',.071,'#333c45',.509);
 }
 // RCAF 188774 in profile, plus the underside
 // of 188776. See the photo links in tools/models/README.md.
 function maple(x,y,r,ink){
   c.save();c.translate(x,y);c.scale(r,r);
   path('M0 .98L.17 .64 .34 .73 .26 .16 .56 .44 .61 .26 .91 .31 .8 .01 .94 -.04 .41 -.48 .47 -.65 .053 -.59 .078 -.94H-.078L-.053 -.59 -.47 -.65 -.41 -.48 -.94 -.04 -.8 .01 -.91 .31 -.61 .26 -.56 .44 -.26 .16 -.34 .73 -.17 .64Z',ink);
   c.restore();
 }
 function rcaf(x,y,r,ink){
   disc(x,y,.85*r,null,ink,.30*r);
   maple(x,y,.62*r,ink);
 }
 function canadaFlag(x,y,h,ink){
   rect(x-h,y-h/2,h/2,h,ink);
   rect(x+h/2,y-h/2,h/2,h,ink);
   maple(x,y,.43*h,ink);
 }
 function hornetFin(canadian){
   const joint='#36455560';
   if(canadian){
     path('M2.94 .506L5.022 2.837H6.619V.51Z','#a4afb8');
     path('M2.812 .487L4.964 2.846H5.237L3.53 .487Z','#6f7e8a');
   }else{
     path('M3.015 .528L5.113 2.907H6.57V2.381H4.958Q4.839 2.38 4.726 2.272L3.212 .535Z','#202933');
     rect(4.858,2.696,1.614,.028,'#dbe1de');
   }
   line('M3.247 .608H5.334L5.748 2.25H6.408M4.773 2.386H6.561M5.034 2.648H6.611',.013,joint);
   line('M5.353 .612L5.743 2.249H6.362',.009,'#d2d5d3a1');
   path('M5.145 2.104H5.31L5.417 2.257H5.205Z','#777f85');
   path('M5.16 2.227H5.376L5.305 2.158H5.253Z','#7f3a36');
   for (const y of [.617,1.313,1.953])rect(5.208+.225*y,y,.066,.042,'#44515f88');
 }
 function hornetCanada(){
   const ink='#505964', light='#cdd5d8', joint='#36455560';
   hornetFin(true);
   canadaFlag(4.693,1.337,.268,'#646f7a');
   text(4.64,1.018,'188774',.123,ink,.719);
   path('M5.012 1.155L5.46 1.994 5.407 2.019 4.962 1.191Z','#c4bd9d',joint,.011);
   c.save();c.translate(5.855,2.56);c.scale(mirror?-1:1,1);
   path('M-.183 .052Q-.151 .187 -.079 .078L-.102 .158 -.019 .072 .064 .126 .091 .065 .165 .054 .092 -.009 -.003 .01 -.111 -.053 -.02 -.01 -.094 .02Z','#38444e');
   line('M-.207 -.029L-.151 -.081 .025 -.143 .178 -.079 .213 -.031',.016,ink);
   c.restore();
   // Two-tone demarcation from just under the nose light to the intakes.
   path('M-6.782 .252L-4.841 .455 -2.242 .253 .228 .183V-1.017H-6.782Z',belly);
   path('M-4.842 .453L-1.716 .381 .197 .182 -.95 -.636 -2.115 -.584Z','#8997a2');
   path('M-5.371 .556Q-3.54 .482 -2.408 .528L-.136 .477 -1.914 .43 -4.246 .391Z','#313c49ac');
   // Individual sloped digits, with separate readable port/starboard projections.
   c.save();c.translate(-5.924,.316);c.transform(mirror?-1:1,0,.226,1,0,0);
   for(const x of [-.257,-.059]){
     c.save();c.translate(x,0);
     line('M0 .056V.095H.144V.066L.053 -.053V-.111',.033,ink);
     c.restore();
   }
   line('M.249 -.117V.092H.221L.126 -.037V-.055H.299',.031,ink);
   c.restore();
   rect(-6.529,.117,.953,.058,'#d2c99ca6');
   line('M-6.529 .115H-5.576',.012,'#75715f');
   text(mirror?-2.521:-3.645,-.016,'RCAF',.175,ink,.697);
   rcaf(-3.083,-.016,.214,ink);
   text(mirror?-3.597:-2.569,-.016,'ARC',.175,ink,.696);
   if (!mirror) {
     disc(-5.092,-.102,.136,'#68717b',joint,.016);
     disc(-5.092,-.102,.094,'#343b40','#999fa0',.019);
     disc(-5.092,-.102,.044,'#9aa59d');
     disc(-5.053,-.055,.025,'#ebe1cbaa');
   }
   // The upper edge of the false canopy crosses the belly/side seam.
   path('M-5.538 -.584Q-5.347 -.348 -4.728 -.302L-4.708 -.636H-5.538ZM-4.616 -.303C-3.468 -.27 -2.724 -.273 -2.418 -.565V-.724H-4.59Z','#384454');
   c.save();c.translate(.053,.752);c.scale(mirror?-1:1,1);
   c.save();c.scale(.00296,-.00296);
   c.font='100px "Times New Roman"';c.fillStyle=light;c.textBaseline='middle';c.textAlign='center';
   c.fillText('Canada',0,4);c.restore();
   canadaFlag(.381,.114,.049,light);
   c.restore();
 }
 function canadianBelly(){
   // Painted false canopy with a narrow break in the same colour as the belly.
   for(const sign of [-1,1]){
     c.save();c.scale(1,sign);
     path('M-5.711 0C-5.71 .289 -5.172 .488 -4.564 .51H-3.391Q-2.481 .487 -2.283 .125L-2.259 0Z','#384454');
     path('M-4.731 0Q-4.721 .272 -4.661 .541H-4.544Q-4.612 .248 -4.618 0Z',belly);
     line('M-5.267 0V.215L-5.159 .295H-3.111L-2.991 .214V0M-4.971 .008H-3.555V.376',.017,'#17222d72');
     rect(-3.319,.157,.088,.114,'#29303a');
     c.restore();
   }
 }
 function hornetSides(){
   const ink='#252c32';
   if(variant==='cf18')hornetCanada();
   else {
     bullsTail();
     text(4.332,-.193,'NAVY',.238,ink,.635);
     text(5.762,-.238,'164251',.09,ink,.615);
     text(4.11,.222,'CVW-3',.092,ink,.625);
     text(-1.677,.838,'VFA-37',.178,ink,.615);
     path('M-5.239 .524Q-3.148 .498 -2.263 .518L.176 .449 .287 .418 -2.051 .451 -4.104 .391Z','#151d26da');
     c.save();
     c.translate(-5.643,.233);c.transform(mirror?-1:1,0,.255,1,0,0);
     line('M-.332 .21L-.309 .243H-.157L-.132 .215V.149L-.164 .11H-.279M-.164 .11L-.132 .084V.012L-.158 -.013H-.305L-.33 .016',.045,ink);
     line('M-.049 -.012H.082L.099 .004V.224L.079 .243H-.051L-.075 .221V.012Z',.044,ink);
     line('M.176 .197L.237 .244H.243V-.034',.051,ink);
     c.restore();
     usa(-3.951,-.016,.206,false);
   }
   path('M-2.769 .649H-2.599L-2.675 .52Z','#d9d7c6','#6e3830',.019);
   line('M-2.744 .629H-2.62L-2.675 .553Z',.012,'#9e4430');
   rect(-4.592,.587,.517,.023,'#2b3842b8');
   rect(-4.568,.54,.321,.017,'#23343fa6');
   if(variant!=='cf18'){
     rect(-5.421,.201,.486,.041,'#d8c895');
     rect(-5.354,.209,.146,.019,'#64666a');
   }
   path('M.035 -.052L.588 .191V.106L.182 -.065 .575 -.264V-.356Z',ink);
   text(.391,-.075,'DANGER',.044,ink,.551);
   path('M4.734 .121L4.881 .13 4.749 .009Z',ink);
   const panels=[[4.05,.0],[4.94,-.197]];
   if(variant!=='cf18')panels.push([-6.507,.199],[-4.682,.264],[-3.83,.32]);
   for(const [x,y] of panels){
     rect(x,y,.349,.04,'#e4daab96');
     rect(x,y,.349,.008,'#6462588c');
   }
   line('M-6.81 .318V-.464M-6.71 .003H-5.005V-.512M-3.306 -.54V-.241L-3.179 -.121H-2.836L-2.782 -.505M-2.792 -.141H-.119M.86 -.599V.178M1.529 -.482V.199M3.1 -.492V.15M5.848 -.473V.47M6.809 -.385V.387',.01);
   for(const [x,y,r] of [[-6.342,.043,.056],[-6.188,-.23,.043],[-4.559,-.14,.084],[2.942,-.249,.091],[4.26,-.426,.104]]){
     disc(x,y,r,'#38434f12','#1a2a354c',.011);
   }
   for (const x of [1.757,1.815,1.872,1.929,1.985,2.042])line('M'+x+' -.18l.085 .15',.024,'#18263678');
 }

 function hornetExhaust(){
   // Hornet at Milwaukee, 2012. The two curved edges of a leaf, steel
   // return, ceramic liner and deep recess are separate UV islands.
   // USAF 120811-F-ON144-293, and the rear view at St. Stephan.
   const ramp=(x,y,w,h,stops)=>{
     const g=c.createLinearGradient(x,y,x+w,y+h);
     for (const [s,colour] of stops) g.addColorStop(s,colour);
     return g;
   };
   // Two different heat patterns, sampled in pairs around the rim.
   for(const second of [false,true]){
     c.save();
     c.translate(1004,second?1480:1180);
     const grey=second?'#7a7876':'#79746e';
     rect(-30,-18,908,286,ramp(0,0,852,0,[
       [0,'#332f30'],[.012,'#665f57'],[.042,'#90877e'],[.129,'#756f6c'],
       [.299,'#77706b'],[.469,grey],[.594,second?'#777379':'#837e7b'],
       [.696,'#8a8279'],[.725,'#8c8178'],[.855,second?'#796f68':'#6d6663'],
       [.963,'#726967'],[.984,'#80776b'],[.999,'#544d47'],[1,'#292626']]));
     rect(-30,-18,908,286,ramp(0,0,0,248,[
       [0,'#3129239e'],[.016,'#40353755'],[.06,'#b29f8d37'],[.16,'#b8b8b334'],
       [.27,'#ded2b60d'],[.51,'#231e2a2a'],[.687,'#e1d7be15'],
       [.817,'#af9d7e16'],[.933,'#d3cbc233'],[.979,'#443f3641'],[1,'#1c191975']]));
     // Burnishing follows the direction of the streaks on each leaf.
     for(let k=0;k<66;k++){
       const x=(k*79+(second?39:0))%158,y=3.7*k+1;
       const ink=k%4===0?'#fff9de1c':k%3===0?'#261e241a':'#f4d4b310';
       line('M'+x+' '+y+'q279 '+(k%4-1)+' '+(644+19*(k%5))+' '+(k%7-3),.8+(k%3),ink);
     }
     path(second?'M63 247Q208 214 366 239L602 226 683 235 818 243Z':'M11 221Q162 209 380 221L614 228 645 218 807 229Z','#42322236');
     path('M32 12Q347 27 629 9L657 11 612 15Q105 34 32 19Z','#e1d9c426');
     path('M642 0L684 10H850L795 14 680 13Z','#3c302a9a');
     line('M55 11L638 9 682 15H830M41 222L630 231M111 206L547 207',1.7,'#f0e9ce4c');
     line('M794 8Q801 47 796 99M797 152L796 232M22 18V236',2.4,'#372a2a3a');
     line('M628 3L669 1M840 53V132M844 147V169',3.6,'#fff2ce85');
     for(const [x,y] of second?[[50,183],[494,77],[705,87],[815,71]]:[[75,160],[583,105],[723,132],[794,103]]){
       line('M'+x+' '+y+'l34 -1',3,'#2e20172b');
       line('M'+(x+5)+' '+(y+2)+'l21 -1',1.4,'#f8f0dc40');
     }
     c.restore();
   }
   // Tailhook detail, below the two liners. Well-worn outer edges,
   // pale cheek pieces and a dark pin opening with a reflected sill.
   // https://www.flickr.com/photos/gen/3960999955/
   rect(3210,1418,330,380,ramp(0,1430,0,357,[
     [0,'#b4b9b7'],[.23,'#a3aaa9'],[.43,'#8a8d8b'],[.52,'#a5abad'],[.66,'#929698'],[.97,'#737675'],[1,'#949799']]));
   const ring=c.createRadialGradient(3375,1540,28,3375,1540,95);
   ring.addColorStop(.08,'#212629dc');ring.addColorStop(.44,'#28292cbe');
   ring.addColorStop(.86,'#31323722');ring.addColorStop(1,'#6a6b5900');
   rect(3210,1418,330,380,ring);
   path('M3337 1644H3368L3352 1666Z','#65362c');
   line('M3238 1642Q3375 1645 3528 1634M3277 1706L3320 1713M3444 1677H3492',2.7,'#ddddcd66');
   rect(3580,1430,350,365,ramp(0,1485,0,241,[
     [0,'#c8c7b6'],[.19,'#b2aa96'],[.45,'#b7a990'],[.6,'#a99170'],[.89,'#ad8c69'],[1,'#867459']]));
   for(let i=0;i<140;i++){
     const x=3588+(i*111)%325,y=1523+(i*73)%241;
     line('M'+x+' '+y+'l'+(-1+i%5)+' '+(5+i%24),2+(i%5),i%3?'#4736275f':'#f5dbb480');
     rect(3240+(i*87)%291,1465+(i*45)%278,i%5+1,3+i%6,i%3?'#4c48463d':'#ede5bd50');
   }
   rect(2250,2220,300,170,'#20242a');
   path('M2258 2319H2543V2343H2258Z','#b1bdbf');
   rect(505,3086,934,152,ramp(511,0,920,0,[
     [0,'#687476'],[.27,'#8f9998'],[.33,'#62615e'],[.41,'#8b9397'],[.74,'#9ca49e'],[.93,'#938978'],[1,'#716052']]));
   for (const u of [587,608,940,978,1034,1152,1304]){
     line('M'+u+' 3090V3236',u===978?63:4,'#51443835');
     line('M'+(u+5)+' 3102V3225',2,'#ddcfb769');
   }
   path('M1178 3122L1399 3131 1267 3142 1254 3131Z','#65554644');
   // The small repeated gaps along the folded metal at the outlet.
   rect(110,2195,2040,98,ramp(0,2208,0,70,[
     [0,'#393336'],[.11,'#ad9b87'],[.19,'#665848'],[.33,'#413b32'],
     [.57,'#231f20'],[.71,'#171416'],[.92,'#71695d'],[1,'#584934']]));
   c.save();c.translate(224,2208);
   for(let i=-1;i<=12;i++){
     c.save();c.translate(i*145,0);
     path('M6 19L23 11H122L133 24V52L118 47H22L5 53Z','#1c1819');
     path('M7 23V7H60L64 12H109L123 9V18L102 22H56L49 18H19Z','#817663');
     path('M0 28L12 18 17 32 10 42V62H-9V49L-5 42Z','#726959');
     path('M37 39L85 29 112 39V56H92V42L55 45 45 52H31Z','#736958');
     line('M9 14L30 11H85M19 59H125L132 52M111 28L128 31V49',3.3,'#b1a58c');
     for(const x of [8,29,102,132]){
       disc(x,33,6,'#151415','#989282',1.7);
       disc(x-1,32,2,'#b7ad90');
     }
     c.restore();
   }
   c.restore();
   // Inside of a liner panel. Pale ceramic gets darker towards the back.
   rect(120,2340,510,310,ramp(151,0,450,0,[
     [0,'#453631'],[.051,'#6d5b51'],[.193,'#ae9171'],[.372,'#b8a383'],
     [.654,'#c9b797'],[.89,'#d3be9e'],[.966,'#ddd3ba'],[1,'#817059']]));
   rect(120,2340,510,310,ramp(0,2364,0,258,[
     [0,'#392e279c'],[.068,'#27211e46'],[.334,'#61503c16'],[.544,'#fff3cd22'],
     [.813,'#52443833'],[.944,'#33241b74'],[1,'#140d0fc9']]));
   for(const x of [265,302,472,516]){
     path('M'+(x+3)+' 2487l68 5 -68 6Z','#4a2d176b');
     disc(x,2493,7.6,'#c3aa87','#f8ecc385',2);
     disc(x,2493,5.8,'#483026');
     disc(x+1,2495,3.6,'#201516');
   }
   for (const y of [2372,2616]){
     line('M173 '+y+'H588',2.6,'#673f303f');
     line('M172 '+(y+4)+'H564',2.7,'#f4e0b58c');
   }
   line('M551 2365L546 2410V2573L552 2615M577 2378V2615',1.8,'#38333349');
   // Fixed band ahead of the petals.
   rect(702,2340,290,283,ramp(728,0,232,0,[
     [0,'#4b4640'],[.03,'#948e85'],[.131,'#756d64'],[.51,'#8b8176'],
     [.845,'#998a79'],[.913,'#776b5e'],[.968,'#5b5148'],[1,'#453d38']]));
   line('M761 2367V2590M929 2357V2592M735 2374H956M735 2586H958',2,'#493f3b85');
   for (const y of [2388,2430,2517,2559]){
     disc(914,y,3.5,'#574e47','#ada59b',1.3);
     disc(747,y,3.6,'#514841','#b9aca3',1.1);
   }
   // Corrugated wall and the concentric rings several layers behind it.
   rect(1124,2352,586,259,ramp(1154,0,532,0,[
     [0,'#241e1b'],[.27,'#514943'],[.754,'#54463e'],[.95,'#736356'],[1,'#332e2d']]));
   for(let x=1154;x<1680;x+=24){
     rect(x,2362,10,233,'#231c1cb3');
     rect(x+10,2362,4,233,'#978675ac');
   }
   rect(1788,2352,74,70,'#807669');
   rect(1888,2352,87,70,'#695e58');
   c.save();c.translate(2802,3326);
   disc(0,0,226,'#362e2a');
   for(const r of [211,198,189,175,160,151,107,82,71,61]){
     disc(0,0,r,null,'#7e7064',3.7);
     disc(0,0,r-3,null,'#241e1d',2.7);
   }
   for(let i=0;i<12;i++){
     path('M-11 -80L-26 -141 -32 -169 -14 -172 5 -169 8 -145 10 -80Z','#685a4d','#211b19',2.8);
     path('M-9 -83L-18 -140 -21 -163 -10 -163 -4 -136 4 -84Z','#b29e84');
     path('M18 -91L26 -148 31 -151 47 -146 26 -88Z','#55483e');
     line('M19 -90L32 -134 38 -139M-33 -115L-48 -161',3,'#b4a68d');
     path('M-23 -92L-13 -102H16L23 -95 18 -74H-17Z','#897662','#211b18',2.3);
     line('M-19 -87L-12 -95H11L21 -90',5,'#c2ae93');
     disc(-7,-153,3.8,'#46382c');
     c.rotate(Math.PI/6);
   }
   disc(0,0,67,ramp(0,-65,0,130,[[0,'#4b3c30'],[.58,'#2b2421'],[1,'#896e53']]),'#ab987e',3);
   for(let i=0;i<12;i++){
     path('M-5 -64H3L1 -46H-2Z','#211c1b');
     c.rotate(Math.PI/6);
   }
   c.restore();
 }

 function hornetWings(view){
   if(variant==='cf18' && view==='belly')canadianBelly();
   // Distinct treatment at the folding joint, flaps and outer panel.
   for(const side of [-1,1]){
     c.save();c.scale(1,side);
     line('M.316 1.495L2.337 5.672M.884 1.494L2.717 5.676M1.732 3.684H4.107M1.758 3.727H4.107',.011,'#18262f5e');
     line('M3.322 1.562L3.616 3.698 3.781 5.706M2.88 1.505L3.48 5.72M1.28 2.437L2.992 2.425M2.043 4.129L3.306 4.123M2.324 4.802L3.374 4.802');
     for(let n=0;n<20;n++){
       rect(1.94+n*.073,3.691,.043,.04,'#353d4754');
     }
     for(const [x,y] of [[1.435,2.2],[1.857,2.835],[2.219,3.36],[2.697,4.026],[2.973,4.562],[3.224,5.28],[6.56,1.973]]){
       disc(x,y,.068,null,'#19293633',.01);
     }
     for(const [x,y,w] of [[2.696,4.152,.313],[2.6,3.325,.422],[2.943,5.263,.178],[5.348,1.19,.269]]){
       rect(x,y,w,.016,'#2838465a');
       rect(x,y-.039,w*.676,.013,'#34444f59');
     }
     if(view==='top'){
       // Non-slip inboard strips, spine panels, flush fasteners, worn aft flank
       path('M-2.022 .64L-.255 .817 .683 .845 .72 .958 -.254 .937Z','#424c566f');
       line('M-2.019 .638L-.174 .822 .64 .844M-1.773 .544L.4 .612 1.84 .562 4.188 .472');
       line('M-1.325 .242L-1.182 .322 1.478 .379 2.689 .306 3.226 .114');
       line('M2.783 0V.426L3.247 .504 5.488 .534 5.809 .399 5.943 0M4.572 0V.502M6.018 .881L5.973 .148 6.982 .044M6.72 1.104L8.359 3.026');
       rect(-.37,1.202,.08,.221,'#344554b4');
       for(const x of [5.188,5.227,5.266,5.305,5.344])rect(x,.453,.017,.223,'#27374680');
       rect(6.51,.447,.291,.204,'#222d3835');
       for(let n=0;n<6;n++)rect(6.525+n*.047,.458,.022,.182,'#19253393');
     }else{
       path('M.52 .737L1.971 .65 4.751 .87 6.042 .968 6.69 .857 6.69 .324 3.417 .413Z','#43454621');
       line('M-.507 0L-.511 .7 2.778 .774 3.961 .873 4.138 .126H6.24M1.58 1.438L2.077 .922 3.229 .851 3.436 1.366M5.337 .217L5.758 .846');
       rect(1.321,.733,.165,.306,'#242d3890');
       rect(6.528,.458,.157,.292,'#353d4483');
       for(const x of [2.868,3.147,3.411,3.667])rect(x,.536,.071,.26,'#16202b5e');
       for(const x of [4.272,5.427])disc(x,.488,.067,'#333e47c0');
     }
     if(variant==='cf18'){
       const top=view==='top', ink=top?'#c9d1d6':'#525d67';
       c.save();c.translate(2.59,3.123);c.scale(1,side*(top?1:-1));c.rotate(Math.PI/2);
       if(side===(top?-1:1))rcaf(0,0,.296,ink);
       else text(0,0,'774',.342,ink,.735);
       c.restore();
     }else if(side===(view==='top'?-1:1)){
       c.save();c.translate(2.767,4.535);c.rotate(Math.PI/2);usa(0,0,.198,false);c.restore();
     }
     c.restore();
   }
 }

 // Patrouille Suisse, J-3081. Both red ribbons taper at the nose and
 // open into the curved white band above the fin cross.
 const swissRed='#c91725', swissWhite='#e8e9e7';
 function swissCross(x,y,r,ink,lean=0){
   c.save();c.translate(x,y);c.transform(r,0,lean*r,r,0,0);
   path('M-.30 1H.30V.30H1V-.30H.30V-1H-.30V-.30H-1V.30H-.30Z',ink);
   c.restore();
 }
 function swissSide(){
   const red=swissRed, white=swissWhite;
   rect(-8,-1,16,5,white);
   path('M-5.992 -.37Q-5.916 -.065 -5.302 .024C-3.977 .238 -2.29 .402 -.877 .505C1.006 .593 3.548 .596 6.789 .565V-.92H-5.992Z',red);
   path('M-5.523 .103C-4.394 .322 -2.468 .628 -.842 .694C1.365 .761 3.882 .761 6.221 .681L6.544 .574C3.299 .698 1.618 .677 -.854 .562C-2.402 .490 -4.692 .245 -5.523 .103Z',red);
   // Radome, its dielectric break and the thin anti-glare louvers.
   path('M-7.35 1H-5.541V.32Q-5.805 .228 -5.928 -.142H-7.35Z','#ebe8df');
   line('M-5.488 -.277V.374M-4.845 .284L-4.28 .321',.009,'#8f8d87a1');
   path('M-5.075 .333Q-4.936 .372 -4.797 .372L-4.838 .337 -5.049 .312Z','#303544');
   // The red field blends into the spine at the root. The leading
   // edge of the cross leans forward on each face of the fin.
   path('M3.095 .687C4.484 .714 5.627 1.504 6.365 2.353L6.648 .634Z',red);
   path('M3.144 .687C4.629 .943 5.676 2.223 6.047 2.947L6.375 2.887C5.63 1.673 4.697 .833 3.144 .687Z',red);
   swissCross(5.784,1.198,.313,white,-.414);
   text(4.189,.395,'J-3081',.165,white,.728);
   rect(4.084,.043,.217,.195,'#ecebe8');
   rect(4.171,.041,.023,.185,'#8b413c');
   rect(4.096,.015,.187,.014,'#e5d9c2');
   path('M5.29 .035L5.345 .149 5.409 .035Z','#2f292b');
   for(const [x,y] of [[2.898,.483],[-.987,.246],[-3.627,.362]]){
     disc(x,y,.024,'#fbc670','#8d483e',.009);
     disc(x,y-.071,.021,'#ede0bd','#782935',.008);
   }
   text(-.127,.351,'www.patrouille-suisse.ch',.081,'#fffbef',.656);
   text(-.202,.99,'patrouille suisse',.067,'#ac2734',.651);
   c.save();c.translate(-.202,.997);c.scale(mirror?-1:1,1);
   for (const [x,y,a] of [[-.04,.149,-.6],[.116,.104,-.48],[.242,.021,-.22],[.198,-.104,.04]]){
     c.save();c.translate(x,y);c.rotate(a);
     path('M-.075 .047Q.016 .032 .059 -.048L.107 -.038 .057 -.083Z','#ad2734');
     c.restore();
   }
   c.restore();
   path('M-2.846 .632H-2.488L-2.651 .313Z','#a92332',white,.013);
   for(const [y,w] of [[.597,.227],[.561,.17],[.525,.135],[.452,.067]])rect(-2.659-w/2,y,w,.012,white);
   path('M-3.517 .313V.407H-3.372V.315Z',null,'#737e86ad',.011);
   line('M-3.501 .378H-3.39M-3.5 .349H-3.412',.011,'#7b8288ae');
 }
 function swissBelly(){
   // Lower view looking up. The team cross runs diagonally over
   // the belly and the roots of both wings. Both share this projection.
   path('M1.977 -1.343H3.014L2.54 -.435H3.538L3.035 .449H2.028L1.545 1.345H.493L.982 .449H-.075L.438 -.435H1.48Z',swissWhite);
   for (const side of [-1,1]){
     c.save();c.scale(1,side);
     rect(1.55,3.857,2.264,.293,swissWhite);
     line('M-.297 .323L-.04 .072H1.35V.276M1.66 .06H3.5M3.654 .015V.552L4.269 .568 4.729 .42 5.443 .41',.011,'#3d27294b');
     for(let i=0;i<5;i++)rect(4.105+i*.195,.078,.087,.052,'#6b242b8c');
     c.restore();
   }
 }

 // Alconbury 74-1553. The fin and both nose codes are independent, upright side projections.
 function tigerCamo(){
   const sand='#d2b996', olive='#80805e', earth='#664536';
   rect(-8,-1,16,5,sand);
   c.save();c.filter='blur(6px)';
   path('M-5.98 -.7V2H-4.687C-4.572 1.36 -4.439 .64 -4.307 .413S-4.154 -.095 -4.168 -.606Z',olive);
   path('M-5.976 -.7V2H-5.138C-5.182 .96 -5.015 .32 -4.828 .068Q-4.691 -.111 -4.77 -.71Z',earth);
   path('M-3.01 -.64C-3.125 .059 -3.139 .345 -3.005 .684Q-2.54 1.607 -1.828 1.871L-1.158 1.954C-1.329 1.516 -1.082 .805 -1.239 .396S-1.466 -.131 -1.123 -.61Z',olive);
   path('M-3.016 -.327C-3.207 .236 -3.135 .498 -2.949 .686S-2.903 1.159 -2.425 1.49L-1.824 1.674C-1.728 .896 -1.933 .796 -1.964 .581Q-2.023 .218 -2.225 .19C-2.39 .113 -2.246 -.262 -2.25 -.378Z',earth);
   path('M-.137 -.6C.178 -.052 .023 .291 .236 .581Q.34 .704 .11 .927C-.146 1.084 .07 1.331 .209 1.594L.475 2.049H1.628C1.491 1.669 .954 1.417 1.316 1.025Q1.432 .856 1.401 .752C1.315 .542 1.749 .218 1.533 .05L1.487 -.55Z',olive);
   path('M-.198 -.607C.248 -.014 -.085 .234 .055 .603Q.018 .743 -.043 .919C-.11 1.137 .014 1.428 .188 1.532L.459 1.894H1.189C.97 1.652 .743 1.384 .862 1.131S.69 .817 .853 .672Q.928 .548 .744 .385C.657 .169 .963 -.065 1.014 -.546Z',earth);
   path('M2.26 -.52C2.252 .011 2.534 .314 2.456 .562S2.853 1.15 2.927 1.431L3.344 2.097H4.046C3.72 1.866 3.487 1.452 3.418 1.269S3.768 1.027 3.713 .76Q3.647 .522 3.815 .299L4.203 -.432Z',olive);
   path('M2.241 -.461C2.181 -.08 2.594 .28 2.453 .566Q2.402 .701 2.597 .873L2.914 1.286Q3.09 .88 3.072 .783C3.003 .483 3.244 -.113 2.864 -.484Z',earth);
   path('M4.613 -.42C4.414 .119 4.475 .462 4.708 .81C4.971 1.206 4.533 1.397 4.269 1.735L4.577 2.22Q5.191 2.282 5.275 2.036C5.463 1.62 5.953 1.26 5.917 .715S5.709 -.036 5.897 -.491Z',earth);
   path('M4.679 2.26C5.43 2.204 5.142 1.864 5.415 1.691S5.844 1.332 5.784 .765L6.02 .719C6.219 1.412 5.664 1.708 5.568 1.917S5.479 2.295 5.016 2.476Z',olive);
   path('M4.963 2.531Q5.29 2.541 5.464 2.767Q5.517 2.83 5.739 2.817L6.461 3.01V3.34H4.885Z',earth);
   path('M4.974 2.596C5.552 2.625 5.333 2.265 5.629 2.093Q5.744 2.026 5.794 1.823C5.855 1.588 6.171 1.609 6.42 1.555L6.42 3.183H4.971Z',earth);
   c.restore();
   const underside=c.createLinearGradient(0,-.23,0,-.015);
   underside.addColorStop(0,'#b5b1a2');underside.addColorStop(1,'#b5b1a200');
   rect(-7,-.51,13,.496,underside);
   rect(-7.52,-1,7.52+radome,2,nose);
   // Black with a narrow yellow keyline on both sides. Keep the counters open at distance.
   c.save();
   c.translate(-3.585,.2);c.scale(mirror?-1:1,1);
   const digits='M-.406 .224H-.053V.149H-.331L-.337 .047 -.312 .062H-.129L-.052 -.016V-.139L-.135 -.223H-.337L-.418 -.142V-.084H-.337V-.114L-.303 -.149H-.17L-.13 -.112V-.045L-.165 -.011H-.311L-.333 -.034H-.406Z'+
     'M.057 .146L.139 .224H.329L.407 .144V.051L.354 .001 .416 -.052V-.145L.334 -.223H.126L.048 -.141V-.078H.13V-.114L.165 -.149H.301L.338 -.111V-.073L.295 -.034H.193V.039H.287L.329 .081V.115L.293 .149H.172L.137 .114V.086H.057Z';
   c.lineJoin='round';line(digits,.043,'#dbad42');path(digits,'#19191a');c.restore();
 }
 function tigerFuselage(){
   const swiss=variant==='suisse', soot='#1e1c1b';
   const joint=swiss?'#36293032':'#18161446', fine=swiss?'#5426321e':'#24180e26', fade='#eee8cf42';
   if(swiss)swissSide();
   else tigerCamo();
   // Radome band, rescue arrow, vents and forward access doors
   line('M-5.485 -.24V.389M-4.427 -.23V.671M-3.066 -.23V.716M-2.902 -.23V.702M-1.758 -.229V.718',.009,joint);
   line('M-5.48 .208L-4.682 .354H-4.097M-3.125 .364L-2.89 .495H-1.797M-4.372 -.103H-2.896M-1.636 -.127V.643H-2.19L-2.299 .544H-2.788L-2.887 .412',.008,fine);
   path('M-4.951 .183H-4.693L-4.651 .229V.349H-4.949Z','#372e2829',joint);
   for(const x of [-4.78,-4.55,-4.36,-4.117,-2.867,-2.648,-2.112,-1.838]){
     rect(x,.353,.036,.047,joint);rect(x,.355,.028,.031,fade);
   }
   if(!swiss){
     for(const x of [-2.819,-2.736,-2.653])rect(x,.021,.028,.111,soot+'96');
     path('M-2.88 .457L-2.783 .515V.481H-2.482V.431H-2.783V.399Z',soot+'a9');
     path('M-2.176 .678H-1.982L-2.081 .498Z',null,'#492922b9',.012);
     path('M-2.148 .658H-2.014L-2.08 .545Z',null,'#391c19a3',.01);
     for (const z of [.374,.345,.318]) rect(-1.865,z,.258,.011,soot+'83');
     path('M-2.93 .745L-2.722 .694H-2.155L-1.663 .728H-1.185L-1.082 .954 -1.004 1.296 -1.109 1.302 -1.251 .785 -2.18 .739Z','#4e432eaf',joint);
   }
   line('M-3.124 .684H-2.834L-2.545 .661H-1.138L-.738 1.33M-1.304 .82H-.876V.4',.011,joint);
   // Engine bay and the short black placards
   line('M-1.23 .556L-.293 .614 3.615 .676 5.169 .678 5.766 .647M-.881 -.1H2.474L3.198 .017H5.771',.009,joint);
   for(const x of [-.812,-.303,.383,.916,1.842,2.483,3.181,3.832,4.57,5.17,5.773]){
     line('M'+x+' -.17V.643',.009,fine);line('M'+(x+.01)+' -.159V.633',.006,fade);
   }
   for(const x of [.443,1.925,2.976,4.112,4.674,5.126]){
     line('M'+x+' .13h.186l.033 .036v.144l-.033 .024h-.186Z',.008,fine);
     rect(x+.034,.196,.04,.02,joint);
   }
   if(!swiss){
     text(1.442,.342,'U.S. AIR FORCE',.143,soot,.752);
     usa(2.744,.33,.155,false);
   }
   path('M3.21 .086H3.765V.64H3.208Z','#49383055',joint,.018);
   for(let i=0;i<6;i++){
     rect(3.247,.123+i*.084,.483,.05,'#17191ceb');
     rect(3.247,.173+i*.084,.483,.013,'#675d50');
   }
   for (const x of [3.329,3.481,3.623])rect(x,.119,.009,.49,'#88847784');
   line('M3.82 .15H4.03V.429H3.82ZM4.242 .446H4.421V.599H4.242ZM4.188 .11H4.678V.367H4.188Z',.012,joint);
   for(const [x,z] of [[4.281,.487],[4.267,.167],[5.374,.438],[5.126,.503],[2.992,.016]])disc(x,z,.019,soot+'a3');
   // Fin hinge, service hatch, navigation lenses and rudder marks
   line('M3.488 .99H5.767L6.585 .946M5.743 .874V1.982L5.716 2.584V2.833M4.301 1.81H6.234M4.877 2.569H6.002M4.149 1.08L5.291 2.844',.009,joint);
   path('M4.996 2.111H5.214V2.235H4.996Z',null,joint);
   rect(5.021,2.136,.152,.078,'#321f1d');rect(5.053,2.155,.101,.05,'#a53122');
   path('M5.377 2.1H5.52V2.178H5.377Z',null,joint);
   disc(5.588,2.427,.049,soot+'b7');disc(5.589,2.433,.027,'#e5ddba');
   if(!swiss){
     for(let i=0;i<5;i++)rect(5.869+.029*i,2.563-.106*i,.25,.017,'#dccba4b0');
     text(5.116,1.482,'USAF',.14,soot,.778);
     text(5.104,1.279,'01553',.138,soot,.737);
   }
   for(let n=0;n<25;n++){
     disc(5.712,1.043+n*.064,.0055,joint);
     disc(-2.896,-.125+n*.028,.006,joint);
   }
 }
 function tigerWings(){
   const brown='#664536', green='#80805e';
   c.save();c.filter='blur(6px)';
   path('M-.17 -.37C.344 -1.36 .23 -1.64 1.267 -1.184S2.424 -1.28 2.42 -2.533 3.446 -2.659 3.962 -1.746L3.827 -.561H2.427L2.693 .997Q2.135 1.741 1.518 1.141L.811 .554Z',green);
   path('M.014 -1.04C.361 -1.685 1.081 -1.548 1.419 -1.837S1.98 -2.443 1.773 -3.04 1.637 -4.7 2.696 -4.37 2.17 -3.559 2.983 -3.092 3.093 -2.055 2.474 -2.045 2.066 -.917 2.941 -.7L3.286 1.581Q2 1.646 1.377 .408L.903 -.366Z',brown);
   path('M1.841 -4.385C1.638 -3.652 2.046 -3.342 2.442 -3.544S3.141 -3.983 3.749 -3.104V-4.525ZM4.23 -1.61C5.136 -1.354 5.407 -1.508 5.63 -1.886S6.479 -2.498 6.793 -1.287L5.768 -.569H4.211Z',green);
   path('M4.715 .136C5.203 -.893 5.348 -.649 5.642 -.902S5.684 -1.551 6.73 -1.223L6.623 -.014Z',brown);
   path('M-.5 1.131C.113 1.146 .854 1.98 1.56 1.778S2.021 1.46 2.606 2.27 2.971 3.354 3.783 3.001L3.795 1.63Q1.95 .224 .408 .319Z',brown);
   path('M1.325 2.411C1.963 2.632 2.201 2.946 2.335 3.418S2.022 4.051 2.234 4.518H3.798L3.364 3.217C2.297 3.314 2.047 2.1 1.964 1.972S1.19 2.081 1.325 2.411ZM4.141 .38Q4.897 1.205 5.364 .936C5.756 .692 5.422 1.326 6.566 1.554V2.516H4.416Z',green);
   path('M1.317 4.219Q1.936 2.91 2.704 3.549T3.81 3.816V4.551ZM4.838 2.154C5.417 2.471 5.988 2.007 5.685 1.684S5.24 1.435 5.356 1.228Q5.607 .776 5.232 .814L4.444 1.235Z',brown);
   c.restore();
 }

 // 39223, Swedish Air Force. The small tail figures are drawn in reading
 // order on both sides. The tapered rudder break is aft of the last digit.
 // Hungarian #30. Tiger Meet 2023, 101/1 Puma Squadron. The red fin
 // carries the motto in English on the left and Hungarian on the right.
 const pumaPaint={upper:'#8995a5',lower:'#acb4c0',nose:'#c2c7cb'};
 function hungarianTriangle(x,y,w){
   c.save();c.translate(x,y);c.scale(w,w);
   path('M-.509 0L.491 .184V-.184Z','#737f8e','#c7cdd2',.011);
   path('M-.164 0L.491 .117V-.117Z','#d3d5da');
   path('M.218 0L.491 .05V-.05Z','#303d4c');
   c.restore();
 }
 function gripen30(x,y,h){
   c.save();c.translate(x,y);c.scale(mirror?-h:h,h);
   c.lineJoin='round';
   line('M-.557 .352C-.435 .506 -.168 .439 -.169 .206Q-.171 .065 -.346 .013C-.073 .023 -.075 -.418 -.357 -.438Q-.486 -.448 -.571 -.316M.101 -.216V.217C.101 .52 .556 .52 .556 .217V-.216C.556 -.515 .101 -.515 .101 -.216Z',.116,'#303949');
   c.restore();
 }
 function pumaTail(){
   // Local coordinates start immediately below the cap fairing. The cat
   // looks toward the nose on both faces. Only the lettering reverses.
   c.save();c.translate(3.57,2.532);c.scale(.028,-.0235);
   const ink='#221b21',ivory='#f2e0c6',brown='#83432d';
   const glow=c.createRadialGradient(61,42,2,61,42,55);
   for(const [p,col] of [[0,'#ffb443'],[.46,'#e84629'],[.73,'#a92136'],[.99,'#27212e']])glow.addColorStop(p,col);
   path('M-16 0H106V50H12V40H-16Z',glow);
   const fur=c.createLinearGradient(70,3,64,40);
   for(const [p,col] of [[0,'#c48442'],[.3,brown],[.53,'#b57952'],[.69,'#dec1a3'],[.92,ivory]])fur.addColorStop(p,col);
   // Crown, bridge, open jaw and shoulder.
   path('M107 7L84 5Q85 1 78 3C62 5 55 -1 46 8L44 12Q40 14 38 18L41 23 46 24 49 23 57 29 55 36Q59 43 65 43L70 35Q80 35 91 50H107Z',fur,ink,.91);
   path('M81 6L106 8V49H97Q93 44 92 40L89 41Q84 37 82 32L77 34Q85 23 80 13Z','#6b38288f');
   path('M84 7Q78 12 68 12L72 11 65 5Q76 5 83 3Z','#4c2924',ink,.47);
   path('M70 6Q76 7 82 4Q81 9 70 11L73 9 69 8 74 8Z','#dfbf9d');
   path('M51 8Q58 2 67 6L70 10 67 9Q74 14 73 20L70 17 71 21Q64 17 59 13Z','#69383296');
   path('M41 21Q54 15 60 17L58 19 64 18 61 20Q77 21 78 28L75 27 76 30 72 28 74 32Q68 32 66 41L60 40 62 33 54 25Z',ivory);
   path('M46 22Q60 20 66 28C67 30 65 33 63 38Q61 41 55 37L56 34Q55 30 57 28Z',ink);
   path('M59 25Q58 31 59 34L57 37 55 36Q57 34 56 31L57 28Z','#ab5052','#e08779',.35);
   for(const d of ['M42 23L44 28 44 23Z','M46 22L49 29 49 23Z','M53 34Q54 38 58 37Z','M60 34L62 38 59 37Z'])path(d,ivory,ink,.48);
   // Black muzzle, eye, ear tufts and whiskers.
   path('M38.5 18Q43 14 46 16L42 21 44 24 41 23Z',ink);
   path('M39.5 18L43 16 41 18 41 20Z','#cf8581');
   path('M42 15Q46 10 50 10Q52 6 56 4Q51 6 48 8L44 13Z','#e8af63');
   path('M43 16Q49 13 52 12Q47 10 53 7Q50 11 55 11Q59 11 62 15L57 13 52 15 50 18Z',ink);
   path('M51.8 12Q54 11 56 13L53 14Z','#c6b87f');line('M53.6 11.7L54.1 13.9',.85,ink);
   path('M47 16Q56 14 56 21L51 23 53 21 51 20 53 19Z',ink);
   line('M56 6Q62 4 66 8M66 10Q69 12 70 15M75 13L79 14M85 9L88 11M79 27L81 25M84 32L87 36M88 41L90 43',.55,'#b6836099');
   for(const [x,y] of [[47,12],[47,18],[49,18],[48,20],[50,20],[49,22],[51,22]])disc(x,y,.52,ink);
   line('M49 17Q56 14 61 15M49 19Q58 16 64 18M52 20Q64 19 70 24M54 22Q64 22 71 29',.36,ivory);
   line('M68 6l2 2M71 6l1 1M79 9l2 1M80 16l3 1M82 19l2 1M72 18l1 2M76 32l2 -2M74 33l1 -2M71 34l1 -2M93 40l2 2M91 41l1 2M88 38l1 2',.57,'#3a2423');
   function label(x,y,s,height,width){
     c.save();c.translate(x,y);c.scale(mirror?-1:1,1);
     c.font='900 '+height+'px Arial';c.textAlign='center';c.textBaseline='middle';
     c.fillStyle='#f2e9dd';c.fillText(s,0,0,width);c.restore();
   }
   label(28,29,'HUNAF 101/1',3.63,16.8);
   label(29,34.3,'PUMA SQN',7.18,28.1);
   label(34,43.3,mirror?'VEZÉRÜNK A BÁTORSÁG':'LED BY COURAGE',3.03,mirror?25.6:21);
   label(36,46.8,mirror?'KÍSÉRŐNK A SZERENCSE':'ESCORTED BY LUCK',3.07,mirror?25:23);
   rect(12.6,43.81,8.26,3.38,'#251f24');
   rect(13.48,44.63,6.68,1.68,'#d7c89a');
   c.restore();
   hungarianTriangle(4.571,1.218,.653);
   gripen30(6.001,2.864,.133);
 }
 function gripenSides(){
   const puma=variant==='puma';
   const edge='#25313c48', faint='#2430392c', dark='#464e56';
   rect(-8,-1,16,5,puma?pumaPaint.upper:'#949ca5');
   const shade=c.createLinearGradient(0,.576,0,-.016);
   shade.addColorStop(0,'#adb3b800');shade.addColorStop(1,puma?pumaPaint.lower:'#b1b8bc');
   rect(-7,-.5,14,1.076,shade);
   path('M-7 1.05H-4.753Q-4.445 .737 -4.034 .279T-3.285 -.054H-2.25V-1H-7Z','#aeb4b8');
   path('M-7 -.49H-4.456Q-4.68 .084 -4.58 .764H-7Z',puma?pumaPaint.nose:'#b4b7b9');
   line('M-4.556 .681Q-4.678 .133 -4.456 -.207',.008,edge);
   path('M-6.313 -.04H-6.186V.157H-6.313Z','#676f76');
   path('M-7.24 0L-6.313 -.015V.152H-7.24Z','#b9bdbf');
   for(const y of [-4.204,-3.955,-2.705,-1.309,-.461,.168,.944,1.77,2.614,4.32,5.777,6.261]){
     line('M'+y+' -.196V.748',.006,faint);
   }
   // Port and starboard cockpit stencils and cheek.
   if(puma){
     gripen30(-2.984,.326,.481);
     disc(-4.316,.311,.116,null,'#637081a8',.009);
     disc(-4.316,.311,.087,null,'#61708483',.006);
     path('M-4.394 .313L-4.323 .368 -4.261 .37 -4.282 .334 -4.251 .282 -4.323 .255 -4.297 .312Z','#616d8070');
   }else crowns(-3.113,.391,.166);
   rect(-3.804,.298,.192,.049,'#e9d99c');
   rect(-3.804,.283,.191,.009,'#656968');
   line('M-4.126 .405L-3.943 .344 -3.928 .274M-3.928 .455V.502H-3.579V.467',.009,edge);
   disc(-3.922,.377,.021,dark);
   path('M-3.177 .737H-2.704V.65H-2.955Z','#272f3796');
   path('M-3.082 .709H-2.996L-3.046 .604Z','#d1bc7a');
   rect(-2.996,.587,.236,.048,'#d1d4d3');
   text(-2.875,.611,puma?'DANGER':'FARA',.026,'#535960');
   path('M-2.806 .696L-2.659 .701 -2.732 .56Z','#a87761','#c4c4b4',.009);
   path('M-2.78 .679H-2.684L-2.731 .596Z','#d0c8bb');
   path('M-2.58 .759L-2.446 .678 -2.396 .647 -2.278 .072 -2.27 -.013H-2.397L-2.595 .601Z','#53616f26');
   line('M-2.475 .668L-2.415 .62 -2.284 .064',.012,edge);
   // Chevrons point aft. Both serials read forward on the flat intake walls.
   line('M-2.245 .523L-1.935 .34 -2.224 .163',.018,'#414c59a9');
   text(-2.14,.342,'DANGER',.053,'#404850c0',.758);
   text(-1.338,.315,puma?'39301':'39223',.041,'#39424ac9',.771);
   line('M-1.478 .314v.248h.513v-.32M-1.689 .697V.151M-1.474 .152v.049h.297v.178',.006,faint);
   path('M-1.024 .481H-.893L-.89 .345H-1.027Z',null,edge,.006);
   line('M-1.003 .393L-.962 .458 -.926 .393Z',.009,dark+'c1');
   disc(-.953,.287,.028,'#565956');
   disc(-.952,.289,.019,'#b7b4a3');
   line('M-.954 .29h-.062',.011,'#d6ca9f');
   path('M-.84 .47H-.592L-.588 .371H-.845Z',null,edge,.006);
   rect(-.814,.399,.181,.048,'#dfcf99');
   rect(-.813,.386,.18,.011,'#777d8199');
   rect(-.528,.212,.173,.043,'#d9cd9b');
   for(let i=0;i<7;i++){
     disc(-1.672,.201+i*.059,.0047,edge);
     disc(-1.454+i*.069,.546,.0056,edge);
   }
   line('M-2.258 .159L-1.007 .127 -.826 .049H.951L1.225 .145H3.026',.009,faint);
   for(const y of [-1.874,-1.222,-.966,-.426,.541,.939,1.797,3.111,5.98]){
     disc(y,.05,.017,null,edge,.006);
   }
   // Aft fuselage and fin root.
   path('M2.905 1.172L3.981 1.286 5.689 1.228 6.335 1.188V1.019L5.928 .964 4.092 .992Z','#a4abb0');
   line('M2.905 1.188Q4.237 1.352 6.299 1.193M3.426 1.069L4.719 1.049 5.716 .994H6.221',.009,edge);
   for(const y of [3.35,3.57,4.107,4.804,5.183,5.64])line('M'+y+' 1.06v.201',.008,edge);
   for(const y of [3.724,4.019])rect(y,1.099,.186,.043,'#e5d69d');
   path('M3.454 1.191H3.617L3.578 1.134H3.453Z','#363e45');
   line('M3.989 .847l-.073 -.117h-.188l.076 .108Z',.011,edge);
   text(3.628,.628,puma?'WARNING':'VARNING',.031,'#e6e4d1',.97);
   line('M4.794 .88L5.223 .799 5.76 .763 6.244 .736V.48M6.266 .319V.196H5.094L4.541 .255',.011,edge);
   for(const y of [4.49,4.743,4.997]){
     path('M'+y+' .523l.145 .018 .053 -.078 -.148 -.018Z','#393339','#727982',.009);
     for(const v of [.016,.041,.069,.097])line('M'+(y+v)+' .526l.049 -.07',.009,'#8c9295');
   }
   if(puma)pumaTail();
   line('M5.727 1.192L5.626 2.475H6.213M5.693 1.41H6.322M4.806 2.467L6.219 2.451',.012,'#323d475e');
   path('M5.747 1.407L5.646 2.451H6.44V1.408Z','#aab2b836');
   for (const z of [1.424,1.864,2.286])disc(5.76-(z-1.2)*.097,z,.016,dark);
   line('M4.198 1.919L4.446 1.912M4.349 2.18L4.798 2.174',.013,edge);
   if(!puma){
     c.save();c.translate(5.162,1.875);
     if(mirror)c.scale(-1,1);
     c.lineCap='butt';c.lineJoin='miter';
     const ink='#50545a';
     for(const offset of [-.29,.003]){
       c.save();c.translate(offset,0);
       line('M-.092 .113Q-.042 .197 .038 .155C.111 .108 .089 .045 .015 -.034L-.091 -.17H.098',.042,ink);
       c.restore();
     }
     line('M.204 .12C.253 .211 .408 .156 .359 .061Q.337 .027 .293 .013C.403 .001 .392 -.137 .323 -.16Q.249 -.189 .194 -.118',.042,ink);
     c.restore();
   }
   line('M5.917 2.668V3.11M4.574 2.572L5.323 2.555 6.207 2.565',.008,edge);
   rect(5.74,2.556,.27,.023,'#34393f87');
   rect(6.081,2.591,.076,.037,'#e2dbc2');
   rect(6.105,2.61,.024,.02,'#f8f3df');
 }
 function gripenPlan(underside){
   const puma=variant==='puma';
   const lineInk='#17202e38',smudge='#3036431a',lighter='#c8ced138';
   rect(-9,-5,18,10,puma?(underside?pumaPaint.lower:pumaPaint.upper):(underside?'#b1b8bc':'#949ca5'));
   if(puma){
     rect(-8,-1,3.43,2,pumaPaint.nose);
     c.save();c.filter='blur(8px)';
     for(const x of [-1.309,-.461,.168,.944,1.77,2.614,4.32])rect(x,-.612,.04,1.224,'#2f3f491a');
     c.restore();
   }
   for(const y of [-3.955,-2.705,-2.144,-1.309,-.461,.168,.944,1.77,2.614,4.32,5.777,6.261]){
     line('M'+y+' -1.072v2.144',.006,'#2430392c');
   }
   for(const sign of [-1,1]){
     c.save();
     c.scale(1,sign);
     path('M1.113 1.385L3.891 1.326 4.956 1.264 4.811 2.118H2.033Z','#a0a8ae20');
     path('M1.858 2.68L3.889 2.675 4.127 3.669 3.24 3.731Z','#67707b18');
     // Foreplane root, access seams and unpainted hinge.
     path('M-1.939 1.129L-.168 2.288 .269 2.288 -.399 .98Z','#a4acb321');
     line('M-2.067 1.045L-.107 2.239M-2.151 .945L-.349 .951M-1.897 1.179H-.244L.254 2.249',.006,lineInk);
     line('M-2.078 1.039H-.411M-2.006 1.083H-.494',.008,lineInk);
     for(const y of [-1.854,-1.731,-1.376,-1.296,-1.221,-.611,-.514])disc(y,1.068,.007,lineInk);
     // Elevon hinge line and the leading-edge break.
     line('M1.103 1.202L3.764 3.893M1.146 1.268L3.796 3.903',.008,lineInk);
     line('M.224 1.089L2.102 2.666M2.127 2.512L2.131 2.669M1.919 2.721L3.616 3.943',.009,smudge);
     line('M3.956 1.222L4.277 3.866M3.927 1.229L4.246 3.87',.011,'#29364457');
     line('M3.946 1.208L4.274 3.86',.005,lighter);
     line('M3.977 1.258L5.03 1.279M4.137 2.686H4.858M4.27 3.883H4.925',.013,'#222b3685');
     for(const span of [1.35,1.795,2.042,2.629,2.691,3.074,3.565,3.82]){
       const y=3.96+(span-1.24)*.118;
       line('M'+(y-.073)+' '+span+'h.142',.013,lineInk);
       rect(y+.022,span-.014,.069,.028,'#4048568a');
       line('M'+(1.118+span-1.24)+' '+span+'H'+(y-.05),.005,smudge);
     }
     for(const [x,y] of [[2.89,1.448],[3.036,2.34],[2.136,1.846],[3.779,2.49]]){
       disc(x,y,.044,null,lineInk,.007);
       disc(x,y,.028,null,lighter,.006);
     }
     if(underside){
       line('M-3.079 .114H-2.997L-2.783 .182 -1.117 .201 -.621 .384 1.511 .683 2.285 .684 2.586 .293 3.163 .315',.012,lineInk);
       line('M-1.74 .588H.192L1.276 .9H2.646L3.049 .924',.011,lineInk);
       line('M-.449 .277L-.046 .636H1.158L1.388 .49H1.701L2.821 .283',.013,smudge);
       for(const y of [1.018,1.316,1.57,1.855,2.044,3.738,4.05]){
         rect(y,.228,.033,.16,'#3a414b60');
       }
     }else{
       // Breaks in the raised spine and the darker hinge channels.
       line('M-1.615 .063L-1.63 .303 -.768 .166M-.746 .294L1.763 .254 2.882 .184M-.351 .672L.039 .868 2.131 .882 3.031 .806 3.636 .712',.009,lineInk);
       line('M2.091 .892Q3.386 1.071 4.647 1.05M3.948 .818L3.953 1.124',.013,lineInk);
       path('M1.993 .885L3.223 1.115 4.943 1.186 4.957 1.243 3.141 1.18Z','#cccfcf26');
       for(const y of [.376,.77,1.355,1.74,2.104,2.49,2.947,3.135]){
         line('M'+y+' .419h.169l.014 -.023V.289h-.14l-.042 .041Z',.006,smudge);
       }
       rect(2.646,.375,.24,.033,'#555c6947');
       disc(3.339,.522,.06,'#4d4345a7','#aeaeb0',.009);
       line('M3.447 .199L3.866 .515 4.77 .483 5.453 .357 6.206 .391M5.092 .319L5.916 .306',.008,lineInk);
     }
     c.restore();
     if(puma){
       hungarianTriangle(3.748,sign*3.317,.745);
     }else{
       c.save();
       c.translate(3.781,sign*3.301);
       c.rotate(Math.PI/2);
       crowns(0,0,.176);
       c.restore();
     }
   }
 }
 // Blue 388, Le Bourget, June 1989. Keep the number independent of the
 // local handedness of the fuselage, and leave the inboard fins unmarked.
 // Blue 58, Ukrainian Air Force display aircraft. Coordinates of the pixel
 // masks are in paint squares. The two fin faces carry different unit badges.
 const blue58={deep:'#105294',blue:'#1485c8',sky:'#65b6e4',pale:'#d3d7db',belly:'#76bce1',grey:'#939fac'};
 function flanker58(x,z,h){
   c.save();c.translate(x,z);c.scale(mirror?-h:h,h);
   const five='M-.324 .502H.307V.334H-.153V.135H.165L.323 -.02V-.352L.176 -.5H-.18L-.329 -.353V-.184H-.153V-.299L-.11 -.345H.105L.152 -.293V-.071L.108 -.026H-.325Z';
   const eight='M-.323 .356L-.178 .5H.178L.323 .356V.084L.239 .001 .323 -.089V-.355L.178 -.5H-.178L-.323 -.355V-.085L-.238 0 -.323 .085ZM-.155 .289V.134L-.105 .084H.105L.155 .134V.289L.103 .34H-.104ZM-.155 -.14V-.289L-.105 -.34H.104L.155 -.289V-.14L.103 -.085H-.104Z';
   for(const [u,d] of [[-.39,five],[.39,eight]]){
     c.save();c.translate(u,0);
     path(d,'#143b7b','#f4f3ee',.047);path(d,'#103c7c');c.restore();
   }
   c.restore();
 }
 function flankerShield(){
   c.save();c.translate(6.389,2.045);c.scale(.716,.855);
   const gold='#f8cf47';
   path('M-.448 .494H.448V-.095Q.448 -.456 0 -.524Q-.448 -.456 -.448 -.095Z','#143e7b',gold,.03);
   path('M0 .416C-.064 .32 .02 .108 -.101 -.06L-.041 -.087 0 .066 .041 -.087 .101 -.06C-.02 .108 .064 .32 0 .416Z',gold);
   for(const sign of [-1,1]){
     c.save();c.scale(sign,1);
     line('M.301 -.144V.33Q.173 .252 .176 .048C.251 .046 .26 -.108 .109 -.068Q.003 -.045 0 -.148M.306 -.143H0M.122 -.085Q.109 -.244 0 -.337V-.137',.038,gold);
     c.restore();
   }
   c.restore();
   if(mirror){
     c.save();c.translate(5.841,1.188);
     disc(0,0,.169,'#e6c735','#e2dfae',.008);disc(0,0,.096,'#164787');
     path('M.023 .039L.059 .341 .111 .492 .17 .336 .091 .111Z','#bdbdb7','#2d405e',.014);
     line('M-.177 -.116Q-.033 -.278 .17 -.143',.044,'#b94a37');
     c.restore();
   }else{
     c.save();c.translate(5.913,1.34);
     path('M-.391 .032Q-.418 .15 -.221 .15H.421L.376 .079 .319 .071 .289 .04 .231 .04 .206 .005 .143 .005 .093 -.023Z','#e6e7e6','#183e68',.013);
     path('M-.424 .032H.108L-.118 -.154 -.231 -.109 -.327 -.1 -.371 -.052Z','#163c8f');
     path('M-.128 .057L.044 -.016 -.104 -.124Z','#bd3938');c.restore();
   }
 }
 // Small patches break up the long edges of the larger sheets of colour.
 function flankerFlecks(ink,placements){
   const fleck='M-10 1H-7V4H-6V1H-4V6H-2V4H-1V2H2V4H3V6H6V3H5V2H8V0H10V-2H6V-4H4V-6H1V-4H-1V-2H-2V-4H-6V-3H-8V-2H-10Z';
   for(const [x,y,turn=0,s=.046] of placements){
     c.save();c.translate(x,y);c.rotate(turn*Math.PI/2);c.scale(s,s);path(fleck,ink);c.restore();
   }
 }
 function flankerPixelFin(outside){
   const {blue,deep,sky,pale}=blue58;
   rect(3.95,.16,4.54,4.04,blue);
   c.save();c.translate(4,.2);c.scale(.075,.075);
   if(!outside){
     path('M0 0H23V4H27V6H22V8H29V11H32V15H30V12H27V15H24V19H29V17H32V19H34V24H31V23H28V27H32V30H30V32H32V34H27V37H31V40H0Z',pale);
     path('M53 0H47V6H45V9H42V14H45V17H42V21H39V19H37V22H39V24H44V27H41V29H44V28H46V25H48V27H50V21H53Z',deep);
   }else if(mirror){
     path('M0 0H12V5H15V7H17V10H19V15H22V17H24V20H26V25H27V29H25V31H29V34H31V40H0Z',blue58.grey);
     path('M0 46H56V33H51V30H49V34H44V32H43V29H45V28H41V26H39V29H40V34H38V31H35V29H32V33H29V37H27V35H24V39H0Z',pale);
     path('M54 0H43V6H41V8H38V6H36V9H32V12H29V15H26V19H24V21H23V24H26V21H29V18H31V15H34V12H37V14H41V11H45V9H46V13H49V10H51V14H54Z',deep);
     path('M7 0H37V4H34V6H27V4H24V6H21V7H17V10H12V8H8Z',sky);
   }else{
     path('M0 0H21V4H24V7H22V9H17V12H21V15H19V17H22V19H26V21H25V25H20V24H19V28H22V33H0Z',pale);
     path('M54 0H40V5H34V9H38V12H42V14H39V17H42V20H38V18H36V16H33V15H29V17H32V21H34V24H39V26H43V30H41V33H37V36H35V38H37V42H55Z',deep);
     path('M28 0H34V4H36V6H32V8H28V10H25V7H27ZM42 7H45V9H48V6H50V11H47V14H45V12H42ZM46 16H49V17H52V20H48V23H45V20H46ZM43 32H47V30H49V29H51V34H43Z',blue);
   }
   c.restore();
   if(!outside){
     flankerFlecks(blue,[[5.681,1.25,1],[6.345,1.619,0,.037],[6.09,.515,1]]);
     flankerFlecks(deep,[[7.227,1.731,1,.034],[6.999,2.183,3,.035]]);
   }else if(mirror){
     flankerFlecks(blue,[[7.091,2.468,0,.034],[6.087,2.727,1,.029],[6.151,.643,0,.03]]);
     flankerFlecks(deep,[[7.326,.984,2,.03],[6.478,.692,0,.035]]);
   }else{
     flankerFlecks(blue,[[5.623,1.432,0,.039],[6.912,1.001,1,.031],[7.114,2.347,0,.032]]);
     flankerFlecks(deep,[[6.422,1.528,2,.033],[6.861,.678,1,.027],[7.596,1.428,2,.032]]);
   }
 }
 function flankerPixelBody(){
   const {blue,deep,sky,pale,belly}=blue58;
   rect(-12,-2,24,7,belly);
   rect(-10,.262,19,4,sky);
   c.save();c.translate(-8.1,.262);c.scale(.08,.08);
   path('M0 0H29V2H31V0H46V3H55V5H59V7H66V9H61V12H57V10H53V13H49V16H45V20H42V26H0Z',blue);
   path('M0 0H4V3H8V5H11V4H14V6H12V9H15V11H10V13H13V17H0ZM5 9H7V8H9V6H6V7H5Z',pale);
   path('M4 1H8V3H11V2H14V5H10V4H7V5H4ZM32 7H35V5H38V7H42V8H39V10H43V12H48V11H51V8H46V6H50V4H46V3H39V2H35V3H31V5H30V4H28V6H30V8H32Z',deep);
   if(!mirror){
     path('M10 0H16V3H20V4H26V6H24V8H20V11H16V15H12V12H13V10H16V8H11V5H14V2H10Z',sky);
     path('M34 17H48V13H54V10H49V8H44V10H42V12H39V11H35Z',deep);
   }
   path('M60 0H77V4H80V7H78V11H75V15H70V17H68V13H65V10H63V12H61V9H64V8H67V6H63V5H65V3H60Z',pale);
   path('M77 0H85V3H92V7H97V11H94V8H90V6H86V4H82V5H78Z',blue);
   c.restore();
   flankerFlecks(blue,[[-7.417,.803,0,.024],[-4.932,.61,0,.036],[-3.014,.592,3,.027],[-2.417,1.002,2,.035]]);
   flankerFlecks(sky,[[-7.223,.564,1,.032],[-4.064,.934,0,.025],[-2.104,.483,2,.039]]);
   flankerFlecks(pale,[[-7.129,.946,1,.021],[-2.722,.713,2,.024]]);
   if(mirror)path('M-5.102 .586L-4.306 .602 -4.296 .634 -3.63 .645 -3.596 .599 -3.223 .58 -3.246 .265 -5.049 .253Z','#acadac','#353e4555');
   path('M5.736 -.517H6.025V-.827H6.244V-.934H6.392V-.795H6.57V-.627H6.743V-.496H6.589V-.415H6.67V-.225H6.222V-.455H6.125V-.269H5.736Z',mirror?deep:pale);
 }
 function flankerPixelPlan(){
   const {blue,deep,sky,pale}=blue58;
   // The port wingtip and tailplane finish pale. The opposite tip is blue.
   // Rotate the stepped masks on quarter turns to keep every edge on the grid.
   const patch='M-34 1V5H-31V8H-28V6H-26V10H-23V8H-20V13H-16V11H-14V14H-11V12H-10V9H-8V7H-6V9H-4V12H-1V11H2V9H5V13H7V16H9V14H12V17H15V14H19V12H21V9H19V7H16V6H19V4H23V7H26V4H29V1H32V-2H29V-5H26V-2H24V-6H27V-9H22V-8H19V-6H16V-10H12V-13H7V-12H3V-10H2V-13H0V-16H-4V-13H-6V-10H-9V-12H-11V-9H-14V-11H-16V-14H-19V-16H-22V-12H-25V-14H-27V-10H-29V-7H-25V-3H-22V-1H-26V1H-30V-2H-34Z';
   function masks(ink,placements){
     for(const [x,y,turn=0,s=.08] of placements){
       c.save();c.translate(x,y);c.rotate(turn*Math.PI/2);c.scale(s*.55,s*.55);path(patch,ink);c.restore();
     }
   }
   rect(-12,-9,24,18,sky);
   rect(-12,-2,6,4,pale);
   rect(-6.517,-.671,2.883,1.342,blue);
   masks(blue,[
     [-3.586,-1.216,0,.048],[-4.11,0,2],[-2.76,.16,2,.065],[.15,-.98],[.993,-1.75,1],[1.596,-3.694,1,.068],
     [4.488,-4.22,1,.104],[5.22,-3.541],[4.072,-5.48,0,.068],[3.744,-6.089,3,.061],
     [.671,2.117,2,.089],[1.806,1.512,2,.069],[2.664,1.18],[3.748,1.845,3,.073],
     [4.664,3.051,2,.086],[4.88,4.397,1,.097],[4.862,5.531,1,.064],[4.174,6.718,2,.088],
     [2.875,.006,2,.043],[5.452,-.177,0,.057],[7.283,.062],[9.316,.143,2],
     [7.677,2.636,2],[8.692,3.575,1],[7.516,-2.732,2],[5.695,-2.284]
   ]);
   masks(pale,[
     [-2.328,-1.041,2,.038],[-1.912,-.17,1,.066],[-1.028,1.526,2,.058],[2.441,4.064,1,.065],[2.938,4.925,2,.047],
     [4.655,1.123,1,.076],[3.736,-1.232,3,.086],[3.007,-2.212,0,.077],[2.313,-3.151,1,.072],
     [2.305,-4.11,2,.065],[5.381,-6.705,2,.081],[5.914,-6.97,0,.079],
     [8.819,-4.034,0,.08],[8.909,2.597,3,.057],[10.534,.024,0,.042]
   ]);
   flankerFlecks(sky,[
     [-7.256,.694],[-6.128,-.174],[-3.496,-.456,2],[-2.278,.624,1],[.614,-2.16],
     [3.999,-1.58,2],[2.249,-3.931,2],[2.538,-4.079,1,.024],[4.21,-4.591,0,.027],[5.167,-3.425,1,.037],[2.972,-3.282],[3.815,-4.386,1],[4.571,-5.853],[4.327,3.391,2],[5.392,4.197],
     [2.965,4.043,3],[4.874,5.889,1],[5.377,6.46],[7.833,2.622],[8.011,-3.321]
   ]);
   flankerFlecks(blue,[
     [-5.181,-.807],[-3.782,1.013,3,.026],[-2.984,1.347,1],[-1.743,-1.461,1,.034],[-1.927,-1.012,3],[.914,.102],[1.74,-.284,2],[1.831,-2.691,1],
     [3.022,-3.703],[3.293,3.183],[2.114,4.86,1],[5.207,4.982,1],[5.942,6.434,3],[8.171,3.788],[7.126,-3.429,2]
   ]);
   flankerFlecks(pale,[
     [-2.798,.245],[.073,1.202,2],[1.702,3.843,3],[3.344,4.151],[5.01,6.15,2],[4.182,7.081,1],
     [5.365,5.307],[1.591,-2.76],[2.099,-3.986,1],[4.617,-4.371,3],[5.131,-5.966],[8.559,-3.501],[2.016,-3.769,2,.026],[4.275,-4.542,2,.025],[3.479,4.289,1,.038],[5.315,6.355,1,.024]
   ]);
   flankerFlecks(deep,[[-4.977,.463],[-3.68,-.109,2],[.969,-1.128,3],[2.393,1.193],[4.2,-3.467,1],[7.227,-.129],[7.446,-2.796]]);
 }
 function flankerFin(outside) {
   const pixel=variant==='pixel';
   const edge='#27344a80';
   if(pixel){
     flankerPixelFin(outside);
   }else{
     path('M3.95 .16H8.49V4.2H3.95Z','#a8bbd3');
     if(outside){
       path('M4.03 .56C4.46 1.1 4.83 .86 5.246 1.34S5.66 1.57 6.03 1.997 6.944 2.05 7.79 2.8L8.14 4.19H3.86Z','#9aacc6');
       path('M5.21 2.656Q5.61 3.239 6.454 2.97T7.417 2.774 8.144 3.127L8.176 4.155H5.21Z','#8196b3');
     } else {
       path('M4.14 .406C4.554 .862 5.262 1.002 5.99 1.264S6.798 3.25 7.107 2.847 7.11 2.122 7.607 2.01L8.29 1.9V.4Z','#8199b4');
     }
   }
   path('M5.58 3.34L7.813 3.47 8.29 3.59V4.38H5.58Z',pixel?blue58.grey:'#d9d9d6');
   line('M6.546 3.396L7.769 3.467M6.688 3.597L7.706 3.672',.014,'#544e533f');
   line('M6.707 3.62L7.706 3.694',.014,'#fffff068');
   line('M7.771 3.102H7.211L6.653 1.331V1.017H7.98M6.636 .986L6.6 .419H8.03',.012,edge);
   line('M7.231 3.068L6.696 1.326V1.039M6.624 .962H7.86',.01,'#ebf3fd61');
   line('M4.566 .696L6.653 .644M4.708 .72L6.015 2.564M5.127 .426L5.323 .753 5.84 .845M5.96 .652L6.222 .955H6.658M6.362 .973L6.471 1.352 6.674 1.421M6.449 1.352L7.125 3.5',.007);
   for(const [u,v] of [[6.672,1.404],[6.891,2.034],[7.192,3.105]]){
     rect(u-.037,v-.014,.074,.028,'#44505daa');disc(u,v,.012,'#aab0b5');
   }
   for(const y of [1.192,1.46,2.717]){
     line('M7.225 '+y+'h.79',.006,'#2b384329');
   }
   if(!outside)return;
   if(pixel){
     flanker58(6.708,2.921,.388);
     flankerShield();
     return;
   }
   // Red inner piping outside the white border of the national star.
   star(6.616,2.438,.322,'#ae3d32','#ad413b',.047);
   star(6.616,2.438,.322,'#bd4131','#f3e9dd',.031);
   c.save();c.translate(5.935,1.382);c.scale(mirror?-1:1,1);
   disc(0,0,.211,'#d8dfeb','#2d3f65',.013);
   path('M-.28 -.059L.202 .252 .161 .126 .147 .157 -.195 -.04H-.12L.036 .164 .131 .181 .004 .104 -.068 .001 .018 -.017 .064 .039 .041 -.03 .087 .019 .016 -.197 -.101 -.052Z','#263c65');
   path('M-.094 -.037L.02 -.05 .003 -.147Z','#d8dfeb');
   c.restore();
   for(const [u,v] of [[5.461,.867],[5.547,.512],[7.147,.573],[4.795,.878]]){
     rect(u,v,.223,.013,'#965c5574');rect(u+.02,v-.026,.151,.009,'#975b5271');
   }
 }
 function flankerBody(){
   const pixel=variant==='pixel';
   if(pixel){
     flankerPixelBody();
   }else{
     rect(-12,-2,24,7,'#a4b9cd');
     path('M-8.214 .666C-7.326 .322 -7.5 .048 -6.606 .112S-5.219 .102 -4.637 .521 -3.884 1.216 -3.417 1.255 -2.276 .742 -1.584 .787 -.2 .632 .654 .931L.713 3H-8.147Z','#a6bad2');
     path('M-4.505 .096Q-4.13 .614 -3.559 .634T-2.882 .731 -2.116 .768 -1.072 .782 .044 .531 .782 .042L.955 -.469H-4.54Z','#94adc6');
     const low=c.createLinearGradient(0,.413,0,-.102);
     low.addColorStop(0,'#b7c9d800');low.addColorStop(1,'#b8c9d6');
     rect(-11,-3,22,3.413,low);
   }
   path('M-12 3H-8.462L-8.166 1.096 -7.912 -.44 -7.73 -1.6H-12Z',pixel?blue58.grey:'#e2dfd5');
   line('M-8.178 1.147L-7.92 -.44',.014,'#37333580');
   path('M-7.768 .074L-7.802 .406Q-7.817 .479 -7.743 .482L-7.547 .499Q-7.474 .504 -7.471 .441L-7.433 .158Q-7.414 .081 -7.478 .077L-7.697 .05Q-7.754 .044 -7.768 .074Z',pixel?'#a3afb7':'#dbdcd9');
   rect(-7.922,.117,.092,.05,'#424a4f');
   line('M-7.166 1.082L-7.068 .349 -7.114 -.458M-6.897 .261L-5.483 .297 -4.574 .322 -3.513 .327M-6.441 .278L-6.382 -.44M-4.828 1.181L-4.816 .232M-4.002 1.224L-3.965 -.394M-3.626 .309L-3.606 .789M-2.893 .882L-2.793 .306M-1.964 -.011L-2.044 1.012M-1.576 -.134L-1.579 .829');
   for(const y of [.379,.467]){
     for(let i=0;i<14;i++)disc(-7.027+.104*i,y-.126,.007,'#26333644');
   }
   if(pixel){
     flanker58(-6.341,.693,.586);
     path('M-5.491 .953H-5.242L-5.343 .767Z','#f4ede7','#aa413b',.021);
     path('M-5.427 .917H-5.383L-5.358 .873H-5.301L-5.343 .803Z','#a84539');
   }else{
     // The prototype's squared blue figures have short diagonals at the
     // waist, a narrow white keyline and tall rectangular counters.
     c.save();c.translate(-6.293,.712);c.scale(mirror?-.596:.596,.596);
     const three='M-.325 .356L-.233 .5H.225L.318 .401V.081L.231 -.009 .318 -.092V-.397L.228 -.5H-.243L-.326 -.413V-.308H-.188V-.361H.182V-.115L.105 -.06H-.028V.065H.112L.181 .125V.362H-.161L-.205 .321H-.325Z';
     const eight='M-.32 .4L-.23 .5H.221L.32 .4V.08L.238 .004 .32 -.09V-.407L.23 -.5H-.224L-.32 -.401V-.09L-.24 .003 -.32 .078ZM-.182 .364V.102L-.146 .067H.146L.18 .102V.364ZM-.182 -.369H.182V-.112L.149 -.075H-.15L-.182 -.11Z';
     for(const [x,d] of [[-.735,three],[0,eight],[.735,eight]]){
       c.save();c.translate(x,0);
       path(d,'#202c53','#faf4e9',.049);path(d,'#1c2c53');c.restore();
     }
     c.restore();
   }
   c.save();c.translate(-2.746,1.298);c.rotate(-.115);
   path('M-.008 0L.006 .047H.189L.207 0Z','#8b8d88');
   for(let i=0;i<10;i++)rect(.007+i*.019,.01,.01,.023,'#191e27');
   c.restore();
   for(const [u,v] of [[-6.146,1.052],[-4.815,1.057],[-3.865,.73]]){
     rect(u,v,.284,.049,'#d09648');
     for(const z of [.011,.026,.044])rect(u+.024,v+z,.21,.007,'#6b513c96');
   }
   for(const [u,v] of [[-7.262,.356],[-6.633,.317],[-5.414,.837],[-4.87,.465],[-4.15,.343],[-3.67,.581],[-2.555,.379],[-.552,-.474],[1.28,-.492],[2.343,-.609],[3.882,-.448],[4.724,-.396]]){
     rect(u,v,.15,.009,'#963d319a');rect(u,v-.017,.184,.008,'#963d317d');rect(u+.031,v-.031,.116,.006,'#78362a7d');
   }
   for(const v of [-.882,-.701]){
     for(let i=0;i<17;i++)line('M'+(-.134+i*.078)+' '+v+'l-.016 .135',.014,'#42485680');
   }
   path('M-.299 -.458L.867 -.455 .846 -.511 -.323 -.521Z','#d1a542');
   for(let i=0;i<7;i++)line('M'+(-.227+i*.165)+' -.517l.027 .061',.04,'#a44938');
   for(const u of [-.22,.67,1.559,2.064,2.226,3.003,4.141,5.075,5.338]){
     line('M'+u+' -1.42v1.881',.008);
   }
   line('M1.63 -.625h1.66v-.453H1.646ZM3.39 -.272H5.48M3.66 -.712h.578v-.332H3.66Z');
   if(pixel){
     for(const [u,v] of [[-6.583,.129],[-4.989,.078],[-.391,-.663],[1.38,-.71],[2.831,-.69],[4.311,-.924]]){
       rect(u,v,.14,.038,'#dea84c');
       for(let j=0;j<2;j++)rect(u+.011,v+.008+j*.015,.113,.006,'#664732');
     }
   }
   flankerFin(true);
   path('M8.28 .24Q8.77 .367 9.571 .35L10.41 .247 10.52 .136 10.345 -.063 8.005 -.227Z',pixel?blue58.blue:'#93aac4');
   line('M9.52 .278L9.458 -.177M10.43 .199L10.39 -.032M8.84 .206H10.32',.011);
   for(let j=0;j<6;j++)rect(8.974+j*.077,.118,.052,.054,'#39465467');
   rect(10.4,.029,.13,.188,'#e2e1dd');
   if(!pixel)path('M4.678 .128Q6.483 -.224 7.512 .18L9.21 -.015V-.556H4.611Z','#869bb4');
   line('M4.31 -.235L7.473 -.304M5.88 -1.11L6.162 -.305M7.126 -.33L7.105 -1.122');
 }
 function flankerPlan(under){
   const pixel=variant==='pixel';
   rect(-12,-9,24,18,pixel?blue58.belly:under?'#b8c9d6':'#a6bad2');
   if(!under){
     if(pixel){
       flankerPixelPlan();
     }else{
       path('M-4.501 .396Q-3.906 .729 -2.904 .964T-.874 1.504 1.388 1.912 2.161 3.505 4.143 4.384 4.815 5.352 6.132 6.316L6.433 8H-5Z','#849fbf');
       path('M-5.58 -.702C-4.141 -1.321 -3.524 -.007 -2.143 .125S-1.063 .413 -.286 -.222 1.591 -1.486 1.278 -2.654 .998 -4.694 2.225 -5.003 4.518 -5.558 3.877 -6.512 3.591 -7.481 4.546 -7.81L-6 -8Z','#b0c0d0');
       path('M1.46 -5.046C2.885 -4.152 1.632 -2.958 3.348 -2.237S4.521 -.121 5.735 -.024 7.612 -.291 8.697 -2.204 9.266 -2.298 9.695 -2.411L9.852 -7.7Q7.66 -8.223 6.724 -6.107T5.342 -5.007 3.033 -6.273 1.284 -6.03Z','#8fa7c0');
       path('M6.45 1.796C8.053 1.04 7.407 3.13 8.363 3.611S9.734 5.019 8.923 5.697H6.006Z','#91a6c2');
       // Blended shoulders, small pale patch along the dorsal panel and a
       // run of circular access plugs on the spine behind it.
       path('M-.111 -.564Q1.436 -.85 2.346 -.256T4.875 .243Q5.237 .694 3.133 .702T-.111 -.564Z','#8ca3bf');
     }
     path('M-2.392 -.133L-1.083 -.171 -.868 -.138 -.871 .129 -1.149 .166 -2.169 .149Z',pixel?'#c7cbd0ac':'#d8dad3');
     for(const k of [1.141,1.257,1.392,1.481,2.558,2.668,2.818,3.231,4.899,5.166,5.62,6.121]){
       disc(k,0,.044,pixel?'#2b568750':'#859cb4','#28384461',.009);
     }
     if(!pixel)path('M-3.116 .229H-2.196Q-1.684 .882 -.526 .743T1.098 1.801L-.73 1.543Q-1.046 1.15 -3.226 1.097Z','#a6bad2');
     for(const sg of [-1,1]){
       c.save();c.scale(1,sg);
       if(!pixel)path('M-3.217 .758Q-2.441 .702 -1.966 .845T-.711 .84L-.327 1.314 -3.378 1.347Z','#94adc6');
       line('M-2.129 .439L-2.128 .917 -1.896 1.174M-2.128 .679H-.87',.008,'#20394347');
       c.restore();
     }
   }else{
     line('M-4.386 -.337H-2.318L-1.772 -.234V.287L-2.31 .334H-4.348ZM-.826 -.343H1.853V.36H-.823Z',.012);
   }
   rect(-12,-2,under?4.04:3.834,4,pixel?blue58.grey:'#e2dfd5');
   for(const sg of [-1,1]){
     c.save();c.scale(1,sg);
     // Leading edges, slats and the cranked flaperon gap.
     path('M-.249 2.413L4.057 7.191H4.17L-.157 2.359Z','#afbfce72');
     line('M-.066 2.546L4.248 7.2M.562 2.785L4.607 7.157M1.824 4.148L2.069 3.977M3.22 5.664L3.427 5.499',.012,'#24304362');
     line('M4.112 2.448L5.839 7.276M4.074 2.44L4.862 4.733 5.714 7.223',.013,'#17253673');
     line('M4.165 2.507L5.884 7.254',.011,'#e4ecf180');
     line('M1.003 2.48L1.247 2.612H4.079M1.77 3.221H4.327M2.681 4.16H4.687M3.298 4.94H4.985M4.19 5.907H5.355M4.808 6.641H5.621M3.066 2.426L4.26 5.234M4.866 4.982L5.626 4.974M4.196 2.86L4.225 2.422M4.11 7.101H6.5',.009);
     for(const [u,v,r] of [[1.194,3.035,.075],[2.429,3.994,.083],[2.798,4.292,.085],[4.376,5.659,.103],[4.953,6.91,.075],[5.175,6.665,.065]]){
       disc(u,v,r,null,'#24303e50',.01);disc(u,v,r*.81,'#3747650c','#d6e3ea45',.008);
     }
     line('M2.457 2.306L2.604 2.967 3.278 2.975 3.14 2.301ZM.586 1.247L1.674 1.23 1.748 1.692H.667ZM3.428 1.887L3.963 1.912 4.141 2.141 3.579 2.152Z');
     for(const x of [-3.571,-2.658,1.913,2.309,3.117,4.479,5.24,6.218,7.61,8.513,9.628]){
       line('M'+x+' 0v.51',.009,'#23334c41');
     }
     for(const x of [-.98,-.44,-.241,.459,1.397,2.917,3.258,4.259,5.394]){
       line('M'+x+' .518v1.66');
     }
     line('M-.824 .584L3.83 .456 5.868 .637M-.142 1.877L4.812 2.094M.072 2.128L4.641 2.229M4.585 .688H5.498V1.742H4.585Z');
     for(const x of [-1.01,1.62,2.18,3.42,4.773,5.182]){
       rect(x,1.026,.126,.025,'#a9665578');rect(x,1.066,.165,.016,'#975b5165');
     }
     line('M6.043 2.251L8.556 4.574M6.229 2.395L9.215 2.424M7.771 2.71L9.071 3.909M8.953 4.537H9.332M8.222 2.214L8.374 1.967H8.586M8.339 .318L10.394 .211');
     c.restore();
     if(pixel){
       disc(4.654,sg*5.742,.352,'#ffda45');
       disc(4.654,sg*5.742,.189,'#16457e');
     }else{
       c.save();c.translate(5.014,sg*6.165);c.rotate(Math.PI/2);
       star(0,0,.392,'#b63c31','#b54337',.056);star(0,0,.392,'#b73b30','#f3ebdf',.034);
       c.restore();
     }
   }
 }
 // Blue 10 at Farnborough. The two cap numbers are small and face outwards.
 function fulcrumTen(x,z,h,ink,rim=false){
   c.save();c.translate(x,z);c.scale(mirror?-h:h,h);
   const glyphs='M-.462 .32L-.345 .456V-.447M.066 .45H.334L.443 .342V-.351L.35 -.45H.048L-.052 -.348V.335Z';
   if(rim)line(glyphs,.151,'#e8e7d9');
   line(glyphs,.091,ink);
   c.restore();
 }
 // JG 73, 29+05, Jever. Norm 90J wraps the outer wing panels in blue grey.
 // The white piping is confined to the concave sides of each arm.
 const norm90={blue:'#818e98',mid:'#9ca6af',light:'#b0b9c1',radome:'#565c65'};
 function germanCross(x,y,size){
   c.save();c.translate(x,y);c.scale(size,size);
   for(const [rim,ink] of [[.218,'#eeeee6'],[.151,'#191e26']]){
     const d=new Path2D();
     d.moveTo(-rim,.5);
     d.lineTo(rim,.5);d.quadraticCurveTo(rim*.64,.342,rim*.558,rim*.558);
     d.quadraticCurveTo(.342,rim*.64,.5,rim);
     d.lineTo(.5,-rim);d.quadraticCurveTo(.342,-rim*.64,rim*.558,-rim*.558);
     d.quadraticCurveTo(rim*.64,-.342,rim,-.5);
     d.lineTo(-rim,-.5);d.quadraticCurveTo(-rim*.64,-.342,-rim*.558,-rim*.558);
     d.quadraticCurveTo(-.342,-rim*.64,-.5,-rim);
     d.lineTo(-.5,rim);d.quadraticCurveTo(-.342,rim*.64,-rim*.558,rim*.558);
     d.quadraticCurveTo(-rim*.64,.342,-rim,.5);
     c.fillStyle=ink;c.fill(d);
   }
   c.restore();
 }
 function germanRegister(){
   c.save();c.translate(.052,-.518);c.scale(mirror?-.372:.372,.372);
   // DIN numerals on both cheeks read left to right, even on the reversed UV.
   const figures=[
     [-1.838,'M-.225 .215C-.223 .514 .226 .506 .226 .208Q.226 .113 .134 .006L-.228 -.394V-.43H.244'],
     [-1.044,'M-.229 -.2Q-.22 -.429 .001 -.429Q.228 -.429 .228 -.188V.184C.228 .516 -.235 .516 -.235 .184C-.235 -.134 .205 -.118 .228 .146'],
     [1.044,'M-.23 -.183V.184C-.23 .509 .227 .509 .227 .184V-.183C.227 -.509 -.23 -.509 -.23 -.183Z'],
     [1.838,'M.211 .43H-.187L-.208 .036Q-.149 .105 -.001 .105C.151 .105 .224 .009 .224 -.157C.224 -.528 -.224 -.487 -.231 -.215']
   ];
   for(const [x,d] of figures){
     c.save();c.translate(x,0);
     line(d,.189,'#efeee5');line(d,.142,'#1a1d22');
     c.restore();
   }
   germanCross(0,0,1.13);
   c.restore();
 }
 function steinhoffBadge(){
   // Black/red/gold fin flash and the golden bird over a blue shield.
   for(const [j,ink] of ['#ddab32','#ad392e','#22252b'].entries())rect(6.19,1.751+j*.049,.241,.049,ink);
   c.save();c.translate(6.066,1.318);c.scale(mirror?-.274:.274,.293);
   const shield='M-.5 .561H.5V.004Q.496 -.394 0 -.571Q-.496 -.394 -.5 .004Z';
   path(shield,'#366188','#e5e8e3',.043);c.clip(new Path2D(shield));
   for(const sx of [-1,1])for(const sy of [-1,1]){
     c.save();c.scale(sx,sy);
     line('M.189 .616L.13 .136 .537 .209M.275 .621L.212 .214 .533 .271',.029,'#f3f2e9');c.restore();
   }
   path('M-.046 .479L.067 .399 .038 .116 -.031 .018Q.116 .099 .37 .043L.349 .002Q.039 .095 -.079 -.351L-.085 -.111 -.041 -.05 -.296 .013Q.021 .088 -.046 .479Z','#dfaf36');
   c.restore();
 }
 function fulcrumFin(outside){
   const german=variant==='luftwaffe';
   if(german){
     rect(3.04,.183,4.6,2.94,norm90.mid);
     path('M3.075 .169V2.919H5.47Q5.39 2.327 5.831 2.116C6.277 1.852 6.153 1.346 6.383 1.081Q6.568 .812 6.135 .652L5.885 .149Z',norm90.blue);
   }else{
     if(!outside)rect(3.04,.183,4.6,2.94,'#c2c6bd');
     c.save();c.filter='blur(7px)';
     path('M3 .118Q3.48 .415 4.514 .508C4.976 .649 5.319 1.016 5.819 .952S6.44 .851 6.711 .589L6.535 .209H3Z',outside?'#bfc6bf':'#aebdb1');
     if(outside){
       path('M3.838 .766Q5.29 .174 5.665 .616C6.031 1.081 6.304 1.151 6.127 1.417S6.461 2.01 6.041 2.167L6.388 2.744 7.65 2.378 7.44 1.62 6.815 1.83C6.437 1.893 6.327 1.516 6.515 1.309S6.445 .875 6.721 .546L6.929 .015 5.346 .066 4.467 .24Z','#879c92');
     }else{
       path('M3.238 .341Q4.96 .392 5.433 .762T6.291 1.391Q5.592 1.52 5.526 1.905H3ZM6.493 2.535C6.321 1.662 7.228 1.727 6.812 1.16L7.39 1.076 7.5 2.886Z','#8e9f95');
     }
     c.restore();
   }
   path('M6.279 2.43L6.438 2.331 7.545 2.303V3H6.1Z',german?norm90.radome:'#585d5c');
   path('M6.286 2.323L6.74 2.756 6.763 2.765 6.318 2.316Z','#393e40');
   path('M6.793 1.754L7.326 1.745 7.387 .433 6.526 .46 6.552 .619 6.645 .634 6.648 .717 6.587 .731Z',german?'#a1abb3':outside?'#b9c2bd':'#a4b3aa','#35414564',.014);
   line('M6.535 .473L6.569 .61 6.667 .631 6.669 .731 6.607 .746 6.808 1.744 7.297 1.73M6.625 1.304L6.805 1.251 6.799 1.173 6.668 1.197',.018,'#25313988');
   line('M6.406 2.315L7.379 2.293M5.227 1.382L6.317 2.331M6.937 .19L7.24 .207M4.44 .629L4.911 .714H6.537M4.054 .177L5.631 .246 6.197 .392 7.273 .391M6.483 .938L6.329 .301',.009);
   for(const [a,b] of [[4.506,.366],[4.512,.44],[6.599,.621],[6.677,1.25],[6.715,1.283],[6.755,1.315]]){
     rect(a,b,.028,.019,'#485556a3');
   }
   for(let y=4.795;y<6.5;y+=.066)disc(y,.735,.006,'#24313756');
   for(const [a,b] of [[4.866,.495],[5.84,1.668],[6.227,.407],[6.916,1.037]]){
     c.save();c.translate(a,b);
     line('M-.027 .031L.027 -.031M-.027 -.031L.027 .031',.008,'#863724a8');
     rect(.05,.001,.072,.006,'#7d4939aa');rect(.047,-.012,.089,.006,'#74402e88');c.restore();
   }
   if(outside&&german){
     steinhoffBadge();
   }else if(outside){
     fulcrumTen(6.769,2.432,.138,'#f0efe3');
     star(6.096,1.45,.358,'#b52720','#98271e',.057);
     star(6.096,1.45,.358,'#ad271e','#f8f2de',.031);
     text(6.533,1.416,'2',.062,'#a18d36');
     rect(6.925,2.421,.071,.008,'#cccbba');rect(6.918,2.403,.052,.007,'#999c90');
   }
 }
 function fulcrumSide(){
   const german=variant==='luftwaffe';
   if(german){
     rect(-13,-8,26,16,norm90.mid);
     path('M-2.072 1.421Q-2.12 .806 -1.766 .573T-.559 .239L3.252 -.002 5.594 .177V3.2H-2.072Z',norm90.blue);
     path('M-6.091 -.087Q-5.21 -.199 -4.148 -.156T-1.355 -.068H5.64V-2H-6.091Z',norm90.light);
   }else{
     rect(-13,-8,26,16,'#bdc6c3');
     c.save();c.filter='blur(10px)';
     path('M-6 .771Q-4.89 .987 -4.232 1.078L-2.158 1.473Q-1.246 1.714 .576 1.17C-.285 .777 .907 .404 -.279 .343S-1.57 .93 -2.016 .888 -2.773 1.178 -3.389 .813C-3.683 .645 -3.511 .39 -3.78 .314S-4.177 .072 -4.3 .104C-4.533 .259 -4.733 .321 -5.048 .294S-5.79 .196 -5.89 .168Z','#91a79b');
     path('M-1.794 .139Q-.721 .218 .031 .195T1.432 .352C2.516 .554 1.354 .998 2.576 1.34S3.475 .362 4.162 .127L6.24 -.374 5.154 -1.082H-1.74Z','#aabbb5');
     path('M-1.872 -.034L1.215 -.036Q1.677 -.275 2.07 .076L3.142 .093 5.645 -.115 5.591 -1.174H-1.744Z','#c5cdca');
     path('M1.314 -.007C1.274 -.267 1.634 -.28 1.708 -.51S2.114 -.826 2.244 -.619 3.819 -.328 4.275 -.601 4.387 -.283 5.446 -.167L5.434 -.048 4.358 -.084Q4.082 .187 3.066 .244Z','#94a69c');
     c.restore();
   }
   rect(-10,-1.73,4.307,4.23,german?norm90.radome:'#777979');
   rect(-9,-.5,1.473,1,'#b7bdb9');
   rect(-9,-.4,.715,.8,'#66675f');
   if(!german)path('M-5.694 .462L-4.432 .751 -3.693 1.003 -3.367 1.161 -3.566 1.534 -5.685 .756Z','#20232a');
   line('M-5.693 -.46V.623M-5.563 .11L-5.595 .552M-4.603 -.298V.73L-3.562 1.008M-4.107 .716L-3.796 .901 -3.342 .947M-3.62 .861L-2.137 .955 -2.06 1.191M-2.159 .991V.188L-1.409 .128 -1.274 .183 -1.274 .407 -2.162 .615M-1.979 .95V1.41');
   line('M-5.65 .114L-4.512 .343 -3.141 .667 -2.144 .687M-4.152 .491V.723L-3.88 .811 -3.864 .584ZM-3.628 .651V.74L-3.466 .785V.696Z',.007);
   disc(-5.619,.168,.053,'#e7d293');disc(-5.619,.168,.031,'#a04c24');
   rect(-3.69,.908,.196,.04,'#a9532f');rect(-3.663,.923,.137,.008,'#ffdb9d');
   for(const [a,b,l] of [[-3.683,.858,.128],[-3.345,.328,.141],[-3.645,.366,.096],[-4.356,.499,.146],[-2.24,.778,.117],[-5.4,-.082,.112]]){
     rect(a,b,l,.008,'#273335ac');rect(a,b-.013,l*.74,.007,'#3542448a');
   }
   for(let i=0;i<5;i++)rect(-3.616+.056*i,.178,.031,.093,'#233038');
   for(let i=0;i<12;i++)rect(-2.487+.029*i,.326,.014,.054,'#2c3738aa');
   line('M-1.723 -.176L-.532 -.166 -.416 -.24 -.488 -.982M-.505 -.97H.776L.857 -.17M.179 -.987V-1.228M.831 -.343L1.11 -.365 1.169 -.748 .775 -.806M.14 -.198V-.078M1.249 -.27L1.561 -.16H2.962M1.81 -.208V-.681H2.665L2.813 -.309V-.178M3.13 .208V-1.256M4.926 .381V-.119L5.301 -.226V-1.212M5.523 -.238V-1.201M5.969 -.27V-1.311',.01);
   for(const [x,z] of [[-.492,-.912],[-.499,-.588],[-.524,-.358],[.734,-.813],[.782,-.488],[1.488,-.327],[1.507,-.402],[3.434,-.399],[4.641,-.527]]){
     disc(x,z,.018,'#59645c96',seam);
   }
   if(german){
     germanRegister();
     path('M-2.867 .732H-2.658L-2.759 .567Z','#bc5431','#e4b161',.01);
     if(!mirror){
       line('M-4.491 .538H-4.197V.571L-4.135 .49 -4.197 .412V.446H-4.491Z',.014,'#cda95d');
       text(-4.343,.512,'NOTFALL',.031,'#505159',.71);text(-4.343,.469,'RESCUE',.031,'#505159',.71);
     }
     line('M-5.545 .105l.064 .068M-5.545 .173l.064 -.068',.012,'#ae5534');
   }else{
     fulcrumTen(.061,-.529,.537,'#1d3961',true);
     c.save();c.translate(-.786,-.38);c.scale(mirror?-1:1,1);
     disc(-.018,0,.082,'#bca163');disc(-.02,.0,.07,'#ebeae2');
     path('M-.102 .02L.061 .122 .032 .062 -.02 .029H.086L.055 -.016H-.046L-.069 -.052Z','#34466c');
     rect(-.033,-.021,.113,.014,'#233758');
     c.restore();
   }
   fulcrumFin(true);
 }
 function fulcrumPlan(under){
   const german=variant==='luftwaffe';
   if(german){
     rect(-10,-6,20,12,under?norm90.light:norm90.mid);
     if(!under)rect(-2.02,-5,11,10,norm90.blue);
     for(const sg of [-1,1]){
       c.save();c.scale(1,sg);
       path('M1.08 3.12Q2.077 3.831 3.362 3.518T5.631 3.77L6.259 6H1.08Z',norm90.mid);
       path('M5.751 2.774Q6.606 2.674 7.545 2.954T9.241 2.97V5H6Z',norm90.mid);
       c.restore();
     }
   }else rect(-10,-6,20,12,under?'#bec9c8':'#c1c9c6');
   if(!under){
     if(!german){
       c.save();c.filter='blur(9px)';
       path('M-6 .018C-5.22 .651 -4.591 -.313 -3.159 .319S-2.133 .43 -1.979 .079 -1.005 -.312 -.529 .342 .177 .912 .95 .765 2.337 .397 3.111 1.125 3.603 2.784 2.882 2.872 2.682 3.721 2.204 4.099L2.05 5.751 4.214 5.751C4.86 4.652 3.222 3.624 3.751 2.409S4.708 1.625 5.18 1.564 6.383 2.251 6.772 3.242 7.916 2.778 8.674 3.412L9 1.037 5.852 -.008C4.732 -.117 4.982 -.627 4.138 -.412S2.021 .539 2.157 -.42 3.214 -1.525 2.219 -2.853 .277 -2.894 -.527 -1.428 -1.932 -.823 -2.945 -.763 -4.018 -.288 -5.944 -.719Z','#8fa59b');
       path('M1.178 -5.46Q3.276 -4.09 3.752 -4.648C4.172 -5.089 5.001 -4.645 4.457 -3.937S3.193 -3.789 3.316 -3.209 5.011 -2.733 5.263 -1.706 5.671 -1.676 6.532 -2.019 6.826 -3.54 8.693 -3.459L9.022 -5 5.184 -2.153 4.649 -1.218Q2.032 -2.029 1.749 -3.244Z','#8fa297');
       c.restore();
       path('M-5.695 -.314L-4.272 -.368 -3.639 -.38 -3.565 .38 -4.342 .367 -5.695 .313Z','#20242a');
     }
     line('M-4.417 -.405Q-4.731 0 -4.417 .405M-2.087 .292H-1.687L-1.623 -.237H-2.066M-1.684 .229L.11 .208 1.003 .158H2.844M-1.728 -.221L.11 -.208 1.003 -.158H2.844');
     for(const y of [-1.215,.064,.714,1.291,2.083,2.994,3.566,4.271,5.111])line('M'+y+' -.613v1.226',.008);
     line('M-.465 -.209L-.128 -.221V.239L-.462 .211ZM1.934 -.154H2.331V.154H1.934ZM2.958 -.156H3.394V.162H2.958Z',.008);
     for(const s of [-1,1]){
       c.save();c.scale(1,s);
       path('M-1.743 .692L-.203 .76 -.181 1.241 -1.743 1.331Z',german?'#8e9ba6':'#afbbb7','#2633375e',.011);
       for(let k=0;k<5;k++){
         const t=-1.68+.235*k;
         rect(t,.772,.21,.48,german?'#919ba4':'#98a8a1');
         rect(t+.003,.772,.008,.48,'#e0e0d7');
         rect(t+.189,.772,.028,.48,'#444a46');
       }
       line('M-1.776 .677L-.185 .736 -.172 1.274 -1.776 1.351Z',.009);
       c.restore();
     }
     for(let i=0;i<7;i++)rect(-2.104+.041*i,-.709,.024,.184,'#33404199');
   }
   rect(-10,-4,4.307,8,german?norm90.radome:'#777979');
   rect(-9,-1,1.473,2,'#b7bdb9');rect(-9,-1,.715,2,'#66675f');
   line('M-5.695 -1V1M-5.594 -1V1');
   for(const s of [-1,1]){
     c.save();c.scale(1,s);
     line('M-4.71 .488Q-3.532 .71 -2.026 1.344T-.676 1.657M-2.159 .607L-1.793 .537 -1.49 .624 -1.494 1.047 -1.972 .947Z');
     line('M.338 1.67L4.067 5.532M.528 1.62L4.172 5.553M.837 1.773L3.868 4.995 4.419 4.938 4.522 5.652M1.891 2.784L3.579 2.813M2.983 3.911L3.948 3.941M.403 1.859H3.226L3.339 1.981 3.872 1.994M3.021 1.774L3.401 2.753 3.663 3.72 4.098 5.6',.01);
     line('M4.432 1.853L3.793 1.956 4.03 3.366 4.569 3.287M4.046 3.459L4.446 5.112 4.971 4.996M4.609 3.349L4.041 3.443M4.099 5.603L5.055 5.595M4.154 5.51L5.048 5.504',.014,'#22333c57');
     for(let i=0;i<54;i++)disc(3.831+i*.011,1.962+i*.059,.0064,'#1f303253');
     for(const [x,y] of [[.852,1.92],[.941,2.084],[1.367,2.083],[2.169,2.962],[3.318,4.14],[3.903,5.121],[4.196,5.26]]){
       disc(x,y,.041,null,'#19262b45',.01);
     }
     for(const [x,y] of [[4.428,2.042],[4.686,3.53],[4.862,4.447],[4.486,5.568]]){
       rect(x,y,.114,.014,'#3b46488a');rect(x,y+.026,.147,.01,'#38434768');
     }
     line('M5.696 1.82L7.928 3.812M6.129 1.893L8.18 3.827M7.572 1.875L8.485 3.706M7.799 3.536L8.519 3.332M5.845 1.904L7.327 1.983M6.543 2.129L7.309 1.98 7.61 2.258',.009);
     if(!under){
       line('M.482 1.488L1.267 1.192 3.233 1.384M1.991 1.321L2.143 1.867M1.435 1.523L1.689 1.461 2.942 1.512M2.395 .289V1.346M3.863 .272V1.34M4.182 .312V1.276M5.521 .405V1.454');
       for(let i=0;i<11;i++)line('M'+(2.362+i*.108)+' 1.525v.098',.047,'#273032ae');
     }else{
       line('M-.226 .424L1.749 .45 2.262 .389 3.124 .444 4.472 .524M.649 .504V1.242M1.219 .493V1.457M1.899 .542V1.424M2.629 .468V1.336M3.43 .43V1.465M4.789 .432V1.343M5.645 .366V1.334');
     }
     if(german){
       // Port upper and starboard lower. Positive lateral UV points starboard.
       if(s===(under?1:-1))germanCross(3.874,4.732,.441);
     }else{
       c.save();c.translate(3.737,4.536);c.rotate(Math.PI/2);
       star(0,0,.329,'#ae231d','#9b2821',.051);
       star(0,0,.329,'#b72d22','#f3ebdc',.032);c.restore();
     }
     c.restore();
   }
 }
 // Hellenic AF 217. The darker blue-grey returns over the back of the
 // starboard intake and sweeps across the port side ahead of the fin.
 const aegeanPaint={blue:'#7895a9',grey:'#c0c8cf',radome:'#828d95',navy:'#172d4d',white:'#f1f0e9'};
 function greekRoundel(x,y,r){
   disc(x,y,r,aegeanPaint.navy);disc(x,y,r*.673,aegeanPaint.white);disc(x,y,r*.326,aegeanPaint.navy);
 }
 function aegeanProfile(){
   const {blue,grey,radome}=aegeanPaint;
   c.save();c.filter='blur(7px)';
   if(mirror){
     path('M-4.589 1.92H-.619V1.221Q-.67 1.063 -1.202 1.031T-2.111 .682L-2.121 -.224H-4.443Q-4.67 .052 -4.618 .447Z',blue);
     path('M.127 1.82H3.379Q3.223 1.411 3.631 1.13T3.88 .604L4.093 -.166H.541Q.184 -.012 .141 .533Z',blue);
     path('M5.096 3.129C5.45 2.775 5.345 2.153 5.479 1.835Q5.594 1.518 5.397 .944L5.833 .329Q6.44 .315 6.551 .059H7.303V3.7H5.22Z',blue);
   }else{
     path('M-4.589 1.92H-.619V1.221Q-.53 .721 -.189 .516T.442 -.228H-4.369Q-4.764 .138 -4.589 .751Z',blue);
     path('M.127 1.82V1.172Q.282 1.064 1.041 .929Q1.456 .773 2.426 .865T3.866 1.04L3.747 2.407Z',blue);
     path('M5.243 3.45Q5.66 2.842 5.48 2.112T5.184 1.539C5.387 1.221 4.856 1.102 4.337 .906Q3.998 .723 3.616 .186L4.181 -.171H5.669Q5.932 .12 6.237 .493T6.672 .698L7.349 3.805Z',blue);
   }
   c.restore();
   path('M-8 2H-5.202Q-5.031 .379 -5.134 -.474H-8Z',radome);
   line('M-4.63 .709L-4.57 -.053',.019,grey);
 }
 function aegeanCockpit(){
   const slate='#3a4454c9';
   // Script on the cheek followed by the slanted oval numerals.
   c.save();c.translate(-4.114,.489);c.scale(mirror?-.91:.91,.94);
   if(mirror)c.translate(-.987,0);
   c.lineCap='round';c.lineJoin='round';
   line('M.021 .093L.089 .162 .019 -.012 .181 .171 .108 -.004 .24 .141Q.276 .169 .261 .132L.161 -.034M.225 .03L.278 .081Q.237 -.059 .314 .045L.346 .094 .305 .004Q.375 .106 .395 .076M.445 .069Q.432 .104 .371 .019Q.371 -.042 .444 .078L.412 .009 .481 .076M.524 .065Q.51 .119 .448 .016Q.441 -.034 .524 .079L.454 -.05Q.371 -.114 .446 -.042L.568 .058Q.602 .094 .598 .067Q.488 -.001 .574 .003L.627 .029',.011,slate);
   disc(.301,.127,.008,slate);
   c.transform(1,0,.23,1,.623,0);
   line('M.001 .102Q.014 .158 .052 .132Q.074 .085 0 0H.066',.014,slate);
   for(let j=0;j<3;j++){
     c.translate(.096,0);line('M.002 .063Q.002 .142 .037 .142Q.068 .142 .068 .063Q.066 -.004 .034 -.004Q.002 -.004 .002 .063Z',.013,slate);
   }
   c.restore();
   for(const [x,z] of [[-2.873,.638],[-1.45,.492]]){
     c.save();c.translate(x,z);
     path('M-.112 .1H.112L0 -.134Z','#f5efdb','#41454d',.008);
     path('M-.064 .053H.064L0 -.08Z','#b62c32');
     line('M-.099 .142Q0 .259 .098 .142ZM0 .142V.211M-.064 .143L-.068 .198M.064 .143L.068 .198',.009,'#913c40');
     c.restore();
   }
 }
 function aegeanFin(){
   const {navy,white}=aegeanPaint;
   // Three rows of alternating squares above the fairing.
   rect(5.139,3.018,2.074,.153,white);
   for(let row=0;row<3;row++){
     for(let col=row%2;col<41;col+=2)rect(5.139+.051*col,3.018+.051*row,.051,.051,navy);
   }
   rect(5.193,2.824,.073,.19,'#e0c37a');
   rect(5.545,2.322,.353,.343,navy);rect(5.663,2.322,.117,.343,white);
   c.save();c.translate(5.122,1.949);c.scale(mirror?-.213:.213,.213);
   line('M-.857 .216Q-.841 .474 -.604 .474Q-.294 .474 -.361 .159Q-.401 .013 -.848 -.428H-.326M-.094 .29L.082 .461V-.441M.327 .447H.864L.472 -.446',.093,'#373f4cb8');
   c.restore();
 }
 function aegeanPlan(){
   const {blue,grey}=aegeanPaint;
   path('M-4.62 -1.702H-1.071L-.087 .154 -.671 1.728H-4.62Z',blue);
   path('M-2.167 .396Q-1.339 .69 -1.172 1.575L.242 1.758 .096 -.098Q-1.093 -.332 -2.167 .396Z',grey);
   path('M-.158 -.476C.796 -.553 .657 -.984 .727 -1.45Q.591 -2.043 .141 -2.744L1.412 -2.957Q1.526 -2.149 2.244 -1.991C2.688 -1.897 2.926 -2.421 3.435 -2.737S3.904 -3.105 4.193 -3.81L5.665 -3.631V-.979Q4.671 -1.183 4.291 -1.479T3.339 -1.471Q2.65 -.792 3.425 -.371L3.766 .372Q2.337 .728 .25 .42Z',blue);
   path('M.656 2.495Q1.236 1.713 1.824 1.94C2.323 2.159 2.537 1.931 2.913 1.641S3.515 .917 3.641 .768L5.061 .856Q4.15 1.421 4.128 2.512Q4.011 3.33 2.918 4.035L1.938 4.338Z',blue);
   path('M4.211 -.329Q5.21 -.135 5.22 .443T6.728 .581V-.536Q5.706 -.311 4.211 -.329Z',blue);
 }
 // Mirage 2000C no. 42 at Orange. Both codes face the viewer. The stork
 // points toward the nose on each side.
 function orangeBody(){
   const greek=variant==='aegean';
   const grey='#b6bec8', blue='#738fa8', dark='#23313f';
   rect(-9,-2,18,7,greek?aegeanPaint.grey:grey);
   if(greek){
     aegeanProfile();
   }else{
     c.save();c.filter='blur(5px)';
     path('M-5.64 1.65H-2.341C-2.43 1.363 -2.147 1.208 -1.77 1.101S-1.34 1.113 -1.053 1.039 -.121 .885 .293 .749 .148 .051 .443 -.062L-5.88 -.481Z',blue);
     path('M-.278 1.537Q-.12 1.17 .541 1.122C.913 1.109 1.437 1.135 1.751 .924S2.641 .837 3.122 .816 3.576 .882 3.467 1.221 3.388 1.767 3.11 1.771L2.598 2H-.485Z',blue);
     path('M5.152 3.38Q5.431 2.979 5.212 2.162C5.103 1.567 5.145 1.331 5.254 1.18Q5.447 .936 5.063 .932L4.47 .93C3.67 .904 3.99 .741 3.964 .427S4.008 .207 4.401 .156 5.207 -.017 5.58 .06 5.631 .376 6.029 .408Q6.41 .447 6.393 .87L6.234 1.231 7.4 1.06V3.291Z',blue);
     c.restore();
     path('M5.433 3.199L7.294 3.252V4.5H5.1Z','#aeb4bb');
     path('M5.224 2.796H5.569L5.92 2.936 5.191 2.96Z','#5e717e');
     path('M-8 2H-5.202Q-5.031 .379 -5.134 -.474H-8Z','#808287');
   }
   path('M-7.44 .3H-6.831V-.153H-7.44Z','#b7bcc1');
   const g=c.createLinearGradient(0,.25,0,-.085);
   g.addColorStop(0,'#b8c1cb00');g.addColorStop(1,'#c1c5c9');
   rect(-5.1,-1,12,1.25,g);
   line('M-5.201 1.42Q-5.033 .373 -5.131 -.474M-4.631 .793L-4.593 .118 -4.674 -.318M-3.984 .752L-3.956 -.308M-3.205 .795V.481M-3.207 .212V-.308M-2.52 .925V-.321M-2.352 1.39L-2.466 .915 -2.301 .904M-1.919 .923L-1.89 1.461M-1.324 1.011V-.15M-.39 1.388L-.266 .987 -.247 .591V-.313M.336 .989L.416 .655M1.073 -.321L1.097 .81 1.319 1.245M2.428 1.162L2.535 .707 2.535 .062M3.421 .581L3.412 1.171 3.54 1.429M4.331 1.066L4.386 .32M4.994 1.132V.26M5.617 1.133V.049M6.46 1.116V-.027',.008);
   line('M-5.105 .196H-4.626L-4.307 .171H-2.218M-4.661 .594L-3.399 .66 -2.427 .846M-2.221 .966Q.26 .932 1.583 .913M1.187 .624L1.904 .598 4.912 .618M4.992 .487H6.492M1.922 1.119L4.217 .931 5.429 1.079M2.294 1.138L3.435 1.277 6.32 1.327M3.443 1.267V1.944M4.124 1.368V2.431M4.818 1.449V2.546M6.116 2.805L5.627 1.357H6.375M6.138 2.789L6.891 2.818M5.402 2.982H6.789M5.576 3.235L6.968 3.17',.008);
   line('M5.904 1.306L6.331 2.762 6.773 2.769M5.877 1.321H6.593',.015,'#181f294c');
   for(const [x,y,w,h] of [[-4.937,.399,.182,.141],[-4.482,.284,.181,.19],[-4.201,.56,.174,.145],[-3.071,.069,.19,.14],[-1.602,.692,.132,.144],[-.868,.838,.182,.137],[.048,.924,.166,.122],[.67,.826,.173,.144],[1.998,1.019,.254,.094],[3.221,.734,.31,.142],[4.601,.679,.206,.223],[4.538,.982,.234,.112],[5.773,.407,.396,.104]]){
     c.save();c.translate(x,y);
     c.beginPath();c.roundRect(0,0,w,h,.032);c.lineWidth=.007;c.strokeStyle='#1723304e';c.stroke();
     for(const u of [.022,w-.022])for(const v of [.018,h-.018])disc(u,v,.008,'#2a313456');
     c.restore();
   }
   for(let j=0;j<25;j++)disc(3.13+j*.081,1.315,.006,'#12212f70');
   for(let j=0;j<16;j++)disc(4.521+j*.065,.635,.006,'#12212f5a');
   // Local chequering, formation strips and access markings.
   rect(-4.35,.06,.318,.062,'#847666');
   rect(-4.362,.073,.321,.033,'#968e83');
   rect(-4.593,.548,.076,.044,'#394454');
   path('M-4.255 .466L-4.091 .466 -4.13 .408 -4.235 .405Z','#314252');
   if(greek){
     aegeanCockpit();
   }else{
     path('M-2.963 .743L-2.744 .743 -2.851 .545Z','#cd272d','#f7f2df',.023);
     path('M-2.898 .707H-2.808L-2.852 .63Z','#f9f0df');
   }
   path('M-1.966 1.173L-1.784 1.228V1.208H-1.227V1.128H-1.784V1.109Z','#ffdc52');
   text(-1.503,1.166,greek?'RESCUE':'SAUVETAGE',.04,'#624e33',.814);
   rect(-2.187,.928,.264,.101,'#2c353c');
   for(let n=0;n<4;n++)rect(-2.154,.948+.017*n,.181,.006,'#d4d5b9');
   disc(-2.061,1.127,.091,'#9a7833','#e8cb6e',.011);
   disc(-2.061,1.129,.047,'#233348','#e9c06a',.013);
   line('M-1.222 .931L-1.154 1.045H-.987L-.923 .924Z',.012,'#b54145');
   path('M-.853 .927L-.698 .93 -.672 1.014 -.871 1.016Z','#41444e');
   for(let i=0;i<5;i++)rect(-.858+.031*i,.94,.014,.058,'#202730');
   for(let j=0;j<25;j++)rect(.263+.066*j,.345,.026,.015,'#bb464277');
   if(greek){
     aegeanFin();
   }else{
     // The narrow 2-EY and smaller tail numerals have straight cut ends.
     c.save();c.translate(-3.277,.355);c.scale(mirror?-1:1,1);c.lineJoin='bevel';
     line('M-.32 .077Q-.318 .12 -.255 .12Q-.185 .12 -.186 .059C-.187 .002 -.317 -.042 -.317 -.11H-.179M-.144 .002H-.069M.105 .12H-.023V-.11H.108M-.022 .009H.084M.146 .12L.219 .006 .288 .12M.219 .006V-.11',.029,'#242b33');
     c.restore();
     c.save();c.translate(5.509,2.641);c.scale(mirror?-1:1,1);
     line('M-.035 -.066V.067H-.052L-.115 -.029H-.011M.018 .034Q.02 .072 .054 .072Q.094 .072 .093 .038C.092 -.001 .02 -.02 .018 -.065H.099',.021,'#1e2932');
     c.restore();
     // Silhouette of the diving stork. Both wing and body are traced separately.
     path('M4.803 2.017L5.093 2.131 5.81 2.631 5.628 2.28 5.41 2.033Z','#399bc8');
     path('M4.731 1.992L4.856 2.064 5.131 2.066 5.314 2.025 5.443 2.059 5.566 1.986 5.731 1.957 5.531 1.923 5.404 1.951 5.339 1.873 5.185 1.902 5.023 1.983Z','#f7f6ef');
     path('M4.798 2.014L4.985 2.058 5.209 2.054 5.322 2.01 5.471 2.023 5.646 1.947 5.37 1.976 5.312 1.932 5.184 1.997 4.978 2.028Z','#263749');
     line('M5.297 2.025L5.69 1.953M4.704 2.005L4.862 2.03',.021,'#b23a31');
     text(4.776,1.616,"ARMEE DE L'AIR",.11,'#202833',.702);
     text(6.161,1.498,'AMD_BA',.061,'#293749',.819);
     text(6.478,2.692,'MIRAGE',.061,dark,.71);text(6.478,2.622,'2000',.058,dark,.719);
   }
   line('M4.891 2.289L5.058 2.498',.045,'#655f4c80');
   rect(5.815,.426,.33,.06,'#b2b2a4');
   for(let i=0;i<7;i++)rect(6.166+i*.029,1.213,.014,.055,'#1a22277a');
   if(greek)greekRoundel(5.957,.748,.205);
   else french(6.034,.747,.191);
 }
 function orangePlan(under){
   const greek=variant==='aegean';
   const grey='#b6bec8',blue='#738fa8',cream='#c1c5c9',thin='#15232d29';
   rect(-8,-6,16,12,under?cream:greek?aegeanPaint.grey:grey);
   rect(-8,-5,2.866,10,greek?aegeanPaint.radome:'#808287');
   if(!under){
     c.save();c.filter='blur(5px)';
     if(greek){
       aegeanPlan();
     }else{
       path('M-5.18 -1.7H-3.24Q-2.19 -.994 -1.784 -1.024C-1.617 -.842 -.637 -.8 -.28 -.694S.183 -.321 .086 .142 .141 .596 .318 .843 .414 1.272 .315 1.524L-.377 1.98H-5.18Z',blue);
       path('M.152 -.156C.697 -.358 .818 -.529 1.683 -.417S2.47 -.527 3.177 -.488 3.649 -.256 3.509 .082 3.75 .398 3.106 .483 2.271 .55 1.674 .388 .646 .344 .152 -.156Z',blue);
       path('M-2.36 -.457Q.296 -.537 .429 -1.186L.567 -1.717 1.655 -2.603C1.906 -2.474 1.367 -2.042 1.688 -1.975S2.937 -1.593 3.555 -2.259 4.133 -2.744 4.862 -2.941L5.485 -1.259Q4.787 -1.36 4.541 -1.193C4.157 -1.072 3.932 -.51 4.188 -.331L5.656 -.467Q6.391 -.481 6.353 -.049L6.313 .406C5.811 .524 5.94 .457 5.697 .699S4.7 .391 4.022 .39Q3.9 .152 4.494 -.216Q3.81 -.265 3.663 -.85C3.391 -1.643 1.447 -.563 .74 -1.035Q.224 -2.241 -1.742 -2.079Z',blue);
       path('M-2.399 .398H.363Q.918 .787 .432 1.31L-.017 1.926 -1.461 2.22Z',blue);
       path('M.881 2.57Q1.284 2.045 2.184 2.249C2.902 2.411 2.758 2.147 2.882 1.743S3.246 1.101 4.07 1.047 4.618 .706 5.993 1.255L5.838 2.913C4.744 2.829 4.498 2.489 3.853 3.092S3.427 3.93 2.882 3.806L1.444 3.896Z',blue);
     }
     c.restore();
   }
   for(const s of [-1,1]){
     c.save();c.scale(1,s);
     // Hinges on the delta and the narrower plated strip in front.
     path('M-.316 1.344L4.043 4.372 4.17 4.4 -.145 1.357Z',greek?'#3941583f':under?'#818892':'#646e7e');
     line('M-.285 1.347L4.07 4.375M-.167 1.35L4.188 4.399M1.005 2.623L1.597 2.65M1.526 2.61L3.932 2.618M-.2 1.39H4.016M.744 1.95L3.967 1.985M2.605 3.285H4.278M3.583 4.083H4.273M4.049 4.385H4.897M4.179 3.02L5.01 3.02M3.965 1.354L4.386 4.38',.01,thin);
     line('M3.972 1.36L4.381 4.381M4.19 3.024H4.991M1.026 2.628L1.579 2.655',.013,'#0d1b2859');
     for(let j=0;j<32;j++){
       const x=1.448+j*.09;
       disc(-.25+1.43*(x-1.37)+.099,x,.009,'#1a252e65');
       disc(4.022+.137*(x-1.37),x,.007,'#13243057');
     }
     for(const [y,x,w] of [[4.009,1.59,.082],[4.172,2.93,.083],[4.207,3.127,.071],[2.268,1.432,.094],[3.892,2.087,.074]]){
       line('M'+y+' '+x+'h.182v'+w+'h-.182Z',.009);
     }
     if(under){
       line('M-4.181 0L-4.152 .282 -3.845 .308 -3 .315 -2.87 .267 -2.744 .331H-1.876L-1.704 .218V0M-2.364 .469L-1.953 .724 -.969 .823 -.819 1.314 -.322 1.316 -.189 1.094 .294 1.081 .327 .861 .64 .872 .807 .562 .4 .292 -.165 .283 -.439 .559 -1.393 .507 -1.754 .293 -2.211 .291ZM1.261 0L1.29 .483 2.846 .395 3.079 .331V0M2.074 .436V0M3.749 0V.596L4.29 .852 4.705 .898M5.11 .245H6.245M5.62 0V.651M6.296 0V.543',.013);
       path('M-2.759 .416L-2.52 .428 -2.151 .644 -2.497 .562Z','#4f5557');
       for(let i=0;i<4;i++)rect(1.563+i*.062,.17,.033,.131,'#4b515575');
     }else{
       // Red broken walkway around the wing root and along both elevons.
       c.save();c.setLineDash([.028,.055]);
       line('M-.862 1.072L.432 1.066 .513 1.661 .891 1.685 .922 1.998 1.817 1.99 1.773 1.015 3.868 1.074 3.937 1.38 4.35 4.374',.047,'#bd413c9e');
       c.restore();
       line('M-.87 1.044L.449 1.035 .535 1.633 .904 1.65 .944 1.971 1.773 1.956 1.732 1.02M.492 1.056L1.617 1.025 1.706 .887M1.77 .977L3.893 1.02 3.964 1.363',.009);
       for(let j=0;j<23;j++)disc(1.858+j*.082,.926,.017,null,'#333c4240',.007);
       for(let j=0;j<13;j++)disc(.032+j*.081,1.143,.01,'#14283f52');
       // Read from the trailing edge on both sides. The short inboard
       // stencil wraps onto two lines, beside the actuator cover.
       for (const [x,y,inner] of [[2.232,4.489,true],[3.683,4.603,false]]){
         c.save();c.translate(y,x);c.rotate(Math.PI/2-.13);
         c.scale(s,1);
         if(greek){
           text(0,0,inner?'NO   STEP':'NO           STEP',.039,'#41495999',.839);
         }else if(inner){
           text(0,.063,'NE      PAS',.052,'#333841cc',.852);
           text(0,-.069,'MARCHER',.053,'#333841cc',.839);
         }else text(0,0,'NE           PAS           MARCHER',.05,'#323941d6',.904);
         c.restore();
       }
       for (const [x,y] of [[1.575,4.066],[2.939,4.237],[3.213,4.289],[4.124,4.418]]){
         for(let n=0;n<7;n++)disc(y+n*.056,x,.0048,'#20273469');
       }
       line('M4.402 4.143L4.858 4.142M4.045 1.503L5.041 1.502',.005,'#34405222');
       disc(1.285,1.597,.044,'#222a327d');
       for (let j=0;j<4;j++)rect(1.011+j*.045,1.352,.019,.127,'#2b313960');
       line('M1.278 1.381H1.585V1.719H1.278ZM2.468 1.068H3.397V1.319H2.468Z',.007);
     }
     if(greek)greekRoundel(3.206,3.167,.222);
     else french(3.206,3.167,.229);
     c.restore();
   }
 }
 const wingPatches={
   // Sheet bounds, pixels per metre and fore/aft and span offsets.
   // Each patch is in a blank area of the sheet. The lower wing can then
   // use square texels across the small star and bars, as on the upper wing.
   fa18c:[
     [115,14,428,314,138,1.2,5.84],
     [91,574,410,303,130,1.172,-3.58],
     [565,14,424,242,91,.06,3.845],
     [1605,1646,317,195,73,.06,-1.187],
   ],
   f5e:[[128,14,536,353,156,.42,4.197]],
   f16c:[[134,12,451,307,116,-.12,4.97]],
   f15c:[[477,1611,452,272,98,1.415,6.65]],
 }[id]??[];
 const views=[[0,0,2048,896,'top'],[0,896,2048,256,'belly'],
   [0,1152,2048,448,'left'],[0,1600,2048,448,'right']];
 for(const [x,y,w,h,...projection] of wingPatches)views.push([x,y,w,h,'belly',...projection]);
 for (const [x0,y0,width,height,view,density,front,outer] of views){
   const side=view==='left'||view==='right';
   mirror=view==='right';
   c.save();c.scale(2,2);c.translate(x0,y0);
   c.beginPath();c.rect(0,0,width,height);c.clip();
   if(id==='jas39c' && !side){
     c.translate(1024,height/2);
     c.scale(2048/length,-height/span);
     gripenPlan(view==='belly');
     c.restore();
     continue;
   }
   if(id==='jas39c' && side){
     c.translate(1024,3.177*height/3.57);
     c.scale((mirror?-1:1)*2048/length,-height/3.57);
     gripenSides();
     c.restore();
     continue;
   }
   if(id==='f5e' && side){
     c.translate(1024,2.943*height/3.35);
     c.scale((mirror?-1:1)*2048/length,-height/3.35);
     tigerFuselage();
     c.restore();
     continue;
   }
   if(id==='m2000c'){
     c.translate(1024,side?3.72*height/4.19:height/2);
     c.scale((mirror?-1:1)*2048/length,-height/(side?4.19:span));
     if(side)orangeBody();
     else orangePlan(view==='belly');
     c.restore();
     continue;
   }
   if(density){
     c.scale(density,-density);c.translate(-front,-outer);
   }else{
     c.translate(1024,side?4.25*height/6:height/2);
     c.scale((mirror?-1:1)*2048/length,-height/(side?6:span));
   }
   if(id==='mig29a'){
     if(side)fulcrumSide();
     else fulcrumPlan(view==='belly');
     c.restore();
     continue;
   }
   if(id==='su27s'){
     if(side)flankerBody();
     else flankerPlan(view==='belly');
     c.restore();
     continue;
   }
   rect(-13,-9,26,18,view==='belly'?belly:paint);
   if(view!=='belly' && variant!=='arctic')camouflage(side);
   if(side){
     const bottom=-.26;
     const g=c.createLinearGradient(0,bottom+.36,0,bottom-.14);
     g.addColorStop(0,belly+'00');g.addColorStop(1,belly);
     rect(-13,-4,26,bottom+4.36,g);
   }
   if(variant==='arctic')arcticPattern(view);
   rect(-13,-9,13+radome,18,variant==='arctic'?'#535861':nose);
   if(id==='f15c' && side){
     eagleSides();
     c.restore();
     continue;
   }
   if(id==='f15c'&&view==='belly'){
     if(variant==='aggressor')aggressorBelly();
     for(let a of [-1,1])rect(5.2,a*.72-.613,2.18,1.226,'#828288');
   }
   for(const x of [radome,radome+.45,radome+1.26,-1.1,.6,1.42,2.58,3.5,4.8,5.89,6.24]){
     if(id==='f15c' && view==='top' && x>-.9 && x<2.46) {
       line('M'+x+' -1.25V-.57M'+x+' 1.25V.57');
     } else line('M'+x+' -1.25V'+(side?.93:1.25));
   }
   if(id==='fa18c'){
     if(variant==='cf18')rect(-8.9,-1,.722,2,'#d5c9a8');
     if(side)hornetSides();
     else hornetWings(view);
   }else if(side){
     for(const [z,x] of [[.74,.58],[1.74,.13],[2.76,.59],[4.82,.21]]){
       line('M'+z+' '+x+'h.28l.035 -.034v-.14l-.035 -.035h-.28l-.035 .035v.14Z',.009,'#1a28333b');
       rect(z+.045,x-.065,.165,.024,'#2337435c');
       rect(z+.045,x-.102,.1,.018,'#23374348');
       disc(z+.238,x-.124,.024,'#27394551');
     }
     line('M-6 .07L-2 .19 1 .14 2 .31 6 .31');
     line('M1 .8H4.6L5 .72H6.1');
     if(id!=='f16c')line('M5 .98L5.74 3.6M4.14 1.24L8.6 1.24');
     hillFuselage();
   }else{
     if(variant==='suisse' && view==='belly')swissBelly();
     if(id==='f16c' && view==='top')hillSpine();
     for (const sign of [-1,1]){
       function wing(t,chord){
         const [x,f,b]=root.map((v,i)=>v+(tip[i]-v)*t);
         return [f+chord*(b-f),sign*x];
       }
       function join(...coords){line('M'+coords.join('L'))}
       // Align the painted seams with the creases sculpted in the master mesh.
       const [base,end,back0,back1,front0,front1,split]={
         f5e:[1.14,3.83,2.5735,2.8196,1.18,2.39,2.189],
         f16c:[1.67,4.51,2.71,3.02,.36,2.38,3.38],
         f15c:[2.16,5.82,4.28,5.07,.18,3.78,3.98],
       }[id];
       const crease=(x,a,b)=>[a+(b-a)*(x-base)/(end-base),sign*x];
       const back=x=>crease(x,back0,back1);
       const front=x=>crease(x,front0,front1);
       join(front(base),front(end));
       join(back(base),back(end));
       if(id==='f5e'){
         // The flap ends inboard of the small aileron, with a fixed tip beyond.
         c.save();c.scale(1,sign);
         const edge='#1f232a4d', soft='#2932442e';
         line('M2.574 1.14H3.34M2.67 2.189H3.269M2.749 3.057H3.221',.008,edge);
         line('M3.13 1.103L3.02 3.057M2.599 1.14L2.689 2.186M2.802 3.829L2.332 3.846',.006,soft);
         line('M1.972 1.273H2.282L2.509 1.556V1.921L2.413 2.028H1.93L1.881 1.985V1.368Z',.007,soft);
         line('M2.03 2.478L2.054 2.66 2.41 2.719 2.446 2.626 2.451 2.36 2.041 2.305Z',.007,soft);
         for(const z of [2.249,2.98]){
           const y=back(z)[0];
           line('M'+(y-.034)+' '+z+'h.098v.036h-.098Z',.008,edge);
         }
         for(let x=1.24;x<3.718;x+=.075)disc(back(x)[0]-.044,x,.006,edge);
         for(const x of [2.329,2.872]){
           disc(2.022,x,.024,null,edge,.009);
           disc(1.919,x,.018,null,edge,.008);
         }
         if(view==='belly'){
           line('M1.573 1.634L1.987 1.987 2.513 1.963 2.539 1.161M2.175 2.84L2.428 2.861 2.547 2.671',.009,soft);
           line('M2.703 1.926L2.817 1.916 2.854 1.956 2.755 1.991Z',.007,soft);
         }
         c.restore();
       }else{
         for(const x of [base,split,end]){
           join(back(x),wing((x-root[0])/(tip[0]-root[0]),1));
         }
         for(const k of [.19,.51,.96]){
           const x=base+k*(end-base);
           join(front(x),back(x));
         }
         for(const k of [.2,.41,.64,.83])disc(...wing(k,.55),.063,null,seam,.009);
         for(let x=base+.035;x<end;x+=.079){
           const [y,z]=back(x);
           disc(y-.045,z,.007,'#14202a40');
         }
         for(const k of [.29,.68]){
           const [sz,sx]=wing(k,.62);
           line('M'+sz+' '+sx+'h.24',.022,'#353f464a');
           line('M'+sz+' '+(sx+.047)+'h.15',.014,'#353f464a');
         }
       }
       const w=sign*root[0]*.52;
       // The Eagle's dorsal panel is articulated. Its perimeter is a real seam.
       const brake = id==='f15c' && view==='top';
       if(brake){
         join([-.46,sign*.253],[-.014,sign*.323],[2.42,sign*.302]);
         join([-.81,sign*.423],[.03,sign*.733],[2.55,sign*.733],[3.38,w],[4,w],[4.44,w*.83]);
         for(const x of [.15,.32,1.08,1.24,2.03,2.2])disc(x,sign*.35,.011,'#17233255');
       }else if(id!=='f16c')join([-.7,w*.3],[.1,w],[4,w],[4.44,w*.83]);
       for(const x of (id==='f16c'?[]:brake?[3.15,4.56]:[.2,1.74,3.15,4.56])){
         join([x,w*.14],[x,w*.79],[x+.44,w*.79],[x+.52,w*.14],[x,w*.14]);
         disc(x+.21,w*.54,.038,null,seam);
       }
       // Plan sheets have the opposite span sign to the GLB. The star
       // belongs on the upper port and lower starboard wings.
       const [z,x]=id==='f5e' ? [2.478,sign*3.285] : wing(.62,.393);
       c.save();c.translate(z,x);c.rotate(Math.PI/2);
       if(variant==='suisse'){
         if(view==='top'){
           disc(0,0,.277,swissRed);
           swissCross(0,0,.212,swissWhite);
         }
       }else if(sign===(view==='top'?-1:1)){
         if(id==='f15c'&&variant==='aggressor')aggressorBars(0,0,.228);
         else usa(0,0,id==='f5e'?.149:.221,id!=='f5e');
       }
       c.restore();
     }
   }
   c.restore();
 }
 if(id==='fa18c'){
   hornetExhaust();
   // Both inner faces share this unlettered island beside the rear engine disc.
   c.save();c.scale(2,2);rect(1719,1496,306,142,paint);
   c.translate(1728,1501);c.scale(78,-50);c.translate(-2.85,-3.06);
   hornetFin(variant==='cf18');
   c.restore();
   // Upper tail fairings. Keep the tips light on both sides.
   rect(3173,227,60,61,variant==='cf18'?'#939ea4':'#232a32');
   rect(3316,227,60,61,'#939ea4');
   rect(3460,227,60,61,'#aeb9be');
   // Dedicated strip for the two wingtip housings, outside the text projections.
   rect(1830,3290,448,195,'#919da4');
   for(const x of [1856,1939,2087,2221])rect(x,3322,2,111,'#5c656a');
   rect(1872,3381,82,9,'#d0c69f');
   rect(2149,3378,39,12,'#777d7f');
   // The inlets each have their own facing UVs on a reserved gradient.
   const duct=c.createLinearGradient(0,68,0,385);
   duct.addColorStop(0,'#858a8b');
   duct.addColorStop(.15,'#51555a');
   duct.addColorStop(.69,'#211f22');
   duct.addColorStop(1,'#150f11');
   rect(0,0,93,442,duct);
 }
 if(id==='f5e'){
   const inward=c.createLinearGradient(0,118,0,652);
   inward.addColorStop(0,'#756956');
   inward.addColorStop(.12,'#3c3530');
   inward.addColorStop(.56,'#120f0e');
   inward.addColorStop(1,'#070606');
   rect(0,0,106,723,inward);
 }
 if(id==='jas39c'){
   // Port and starboard intake interiors. The UV depth follows the inlet lip.
   const duct=c.createLinearGradient(0,64,0,567);
   duct.addColorStop(0,'#878b8d');
   duct.addColorStop(.12,'#33363a');
   duct.addColorStop(.53,'#100e11');
   duct.addColorStop(1,'#08070a');
   rect(0,0,306,644,duct);
   // Painted fairings and the wingtip strip.
   rect(493,331,155,123,'#865653');rect(719,331,138,123,'#4d7568');
   rect(1031,23,622,146,variant==='puma'?pumaPaint.upper:'#949da6');rect(1091,80,503,16,'#727982');
   line('M1092 135H1610M1171 44V134M1530 42V141',2.6,'#434e5873');
   for(const x of [1164,1178,1290,1341,1430,1548])disc(x,95,3,'#383f45');
   // Inlet lights, narrow bezels and the recessed canard bearings.
   rect(398,366,47,30,'#c63828');rect(902,366,48,32,'#3fbe79');
   rect(398,397,48,22,'#41444a');rect(448,351,28,71,'#232930');
   rect(476,355,16,62,'#5a6166');
   // Petal atlas, in an empty patch ahead of the canards.
   const brushed=c.createLinearGradient(366,0,923,0);
   for(const [t,color] of [[0,'#736a66'],[.05,'#978d7f'],[.14,'#aba394'],[.31,'#9c9285'],
         [.46,'#bbb6a6'],[.63,'#a49b8f'],[.91,'#90857b'],[.99,'#74695d'],[1,'#37302e']]){
     brushed.addColorStop(t,color);
   }
   rect(332,46,628,277,brushed);
   const brushedEdges=c.createLinearGradient(0,80,0,271);
   for(const [t,color] of [[0,'#100d12c7'],[.044,'#341e1a43'],[.14,'#1810161c'],[.22,'#261e2800'],[.49,'#f9fbe929'],
        [.67,'#e7e5e41a'],[.83,'#302b3417'],[.92,'#4b38332a'],[.98,'#422d29a8'],[1,'#1b1112aa']]){
     brushedEdges.addColorStop(t,color);
   }
   rect(332,49,628,267,brushedEdges);
   for(const x of [417,462,478,664,668,672,739,749,761,764,783])rect(x,80,1.6,191,'#2d212822');
   rect(505,121,5,101,'#f5dcc028');
   rect(512,138,4,84,'#3128291f');
   path('M936 75H839L827 81 833 91 854 92 908 90 914 107 943 111Z M938 279H844L833 271 838 261 858 259 907 260 914 248 941 244Z','#231d21');
   path('M925 98H868L834 95V92H910L915 106H921Z M831 257H904L916 246H912L908 253H841Z','#e2d6bf99');
   for(const cy of [87,262]){
     rect(558,cy-5,16,10,'#564442');rect(560,cy-3,13,6,'#d7c4a7');
     rect(562,cy-3,5,6,'#98826c');
   }
 }
 if(id==='su27s'){
   const metal=(x,y,w,h,stops,along=true)=>{
     const g=c.createLinearGradient(x,y,x+(along?w:0),y+(along?0:h));
     for(const [t,ink] of stops)g.addColorStop(t,ink);
     rect(x-4,y-4,w+8,h+8,g);
   };
   // Duct falloff, lip, fairing highlights and the three fin lights.
   metal(0,57,373,438,[[0,'#575a60'],[.095,'#343845'],[.32,'#17181c'],[.83,'#0a0b0d'],[1,'#070709']],false);
   rect(80,514,219,68,variant==='pixel'?blue58.belly:'#b7c3d1');
   rect(449,491,46,64,'#a44530');rect(503,505,48,52,'#e3e1d5');
   rect(398,516,37,44,'#d5ae52');
   // The curved metal areas wrap all the way around the jet pipes. Keep
   // the seam underneath. The outsides turn straw-coloured near the fins.
   metal(601,307,626,449,[[0,'#696778'],[.016,'#938b85'],[.12,'#93887e'],[.23,'#847e85'],
     [.371,'#74727e'],[.401,'#646173'],[.54,'#79767e'],[.714,'#aaa08d'],[.772,'#988c7c'],
     [.78,'#615860'],[.789,'#746c70'],[.816,'#746c7d'],[.92,'#847975'],[1,'#67584e']]);
   metal(568,369,689,323,[[0,'#2b2d3766'],[.218,'#71543e4d'],[.382,'#423f6649'],[.434,'#a5baf730'],
     [.566,'#40395640'],[.648,'#bac3f52c'],[.734,'#85531c4d'],[1,'#2b2d3766']],false);
   for(const x of [611,661,711,798,805,944,967,1082,1093,1172,1185,1214]){
     rect(x,314,2.1,437,'#282124aa');rect(x+3,314,1.55,437,'#c7b59a8e');
     for(let i=0;i<52;i++)disc(x+8,355+6.312*i,1.35,'#261e2494');
   }
   for(let i=-2;i<27;i++){
     const y=373+i*(313/24);
     rect(595,y,652,1.37,'#2d1e2d56');rect(609,y+2,633,1.5,'#e1c89d4a');
     if(i%3===2)rect(798,y-6,342,5,'#483d6440');
     if(i%4===1)rect(638,y+1,259,8,'#c59c6747');
     rect(1152,y+4,56,3,'#e7caaa52');
   }
   // Shingles, dark margins, two outer straps and heat tint.
   metal(454,47,692,225,[[0,'#453c40'],[.027,'#766562'],[.135,'#968674'],[.25,'#93826d'],
     [.51,'#7a6e60'],[.681,'#68585a'],[.83,'#5b5052'],[.987,'#71665a'],[1,'#373133']]);
   metal(456,79,685,151,[[0,'#141211dc'],[.054,'#140d09b3'],[.196,'#887f7a12'],[.34,'#fae6d641'],
     [.47,'#b5a08a23'],[.499,'#312521c8'],[.51,'#c3a98c22'],[.63,'#3e353394'],[.83,'#52496238'],[.94,'#fff6d829'],[1,'#1b1012c8']],false);
   for(const x of [472,485,512,530,548,632,791,852,930,1055,1096,1102]){
     rect(x,65,1.6,192,'#1a122342');
   }
   for(const y of [96,113,195,210]){
     rect(501,y-2,478,4,'#bfa88769');
     rect(501,y+2,478,2,'#302e38a4');
     for(const x of [507,586,765,969])disc(x,y,3,'#221c21');
   }
   rect(479,128,56,41,'#5746369c');rect(487,135,31,23,'#c7b7a4a3');
   path('M1134 74H934L903 92 943 102H1117V122H1143ZM1152 232H967L930 209H1115V153H1134Z','#231c1e');
   rect(1085,121,24,62,'#554443');rect(1090,124,4,55,'#a79b89');
   rect(597,308,651,464,'#99938954');rect(444,52,716,216,'#837b7043');
   c.save();c.translate(1343-4.05*146,40+4.07*112);c.scale(146,-112);
   flankerFin(false);
   c.restore();
   // Outer faces of the long fairings below each fin. The aft cover
   // breaks around the tailplane and the narrow access plate behind it.
   c.save();
   c.beginPath();c.rect(2310,3226,1170,253);c.clip();
   c.translate(2380-196*4,3366);c.scale(196,-212);
   const fairing=c.createLinearGradient(0,-.31,0,.35);
   fairing.addColorStop(0,'#b1c4d6');fairing.addColorStop(.52,'#a7bacf');fairing.addColorStop(1,'#acbed2');
   rect(3.56,-.51,6.3,1.2,fairing);
   if(variant==='pixel'){
     rect(3.56,-.51,6.3,1.2,blue58.sky);
     path('M5.971 .635H8.871V.122H8.151V.044H7.931V.123H7.719V.047H7.554V-.031H7.165V.048H6.947V.205H6.64V.121H6.427V.218H6.112Z',blue58.blue);
   }
   const hair='#3441584b', edge='#2330468f';
   line('M4.06 .243L6.406 .237L6.623 .295H8.399M4.962 .224L4.997 -.294M5.944 .236L5.999 -.286M6.492 .253V.091L6.436 .047V-.293',.009,hair);
   line('M6.603 .329V.096L8.344 .065M6.71 -.205L8.462 -.127L9.184 -.059',.009,hair);
   path('M8.428 .259Q8.378 .224 8.343 .076L8.354 .042L8.389 .028L8.532 .024L8.553 .055L8.462 .192Z','#e0e5e926');
   line('M6.61 .323H8.36Q8.471 .315 8.43 .253C8.394 .204 8.367 .144 8.344 .064H8.319L8.312 .038L8.262 -.014',.014,edge);
   line('M8.362 .091Q8.449 .058 8.477 .025L8.478 -.014M8.324 .025L8.51 .012L9.161 -.047M8.23 .068L8.217 -.069M8.401 .194Q8.514 .206 8.493 .14Q8.484 .102 8.368 .119',.008,hair);
   for(let i=0;i<24;i++)disc(6.707+i*.067,.104-.00118*i,.0058,hair);
   for(let i=0;i<11;i++)disc(8.527+i*.056,.025-.0055*i,.0057,hair);
   for(const u of [8.356,8.391,8.435])disc(u,.039,.0064,edge);
   const red='#ac493a9c';
   line('M8.113 .155l.053 .082M8.166 .155l-.053 .082',.01,red);
   for(const [y,w] of [[.298,.193],[.283,.164],[.268,.116],[.253,.17]])rect(8.117,y,w,.006,red);
   rect(8.193,.192,.059,.007,red);
   disc(7.374,-.056,.091,'#39465883','#52607153',.021);
   c.restore();
   // Tip fairings reuse the empty sky above the forebody in side view.
   const tipPaint=variant==='pixel'?blue58:null;
   rect(1524,3322,739,201,tipPaint?.blue??'#9bafc3');rect(1524,3451,729,38,tipPaint?.deep??'#596c82');
   rect(1567,3362,273,25,tipPaint?.sky??'#c3ced6');
   for(const x of [1666,1752,2119,2162])rect(x,3362,3,151,'#3c4b59b2');
 }
 if(id==='mig29a'){
   // Metal, intake and inner fin islands occupy the free corners above the nose.
   const fade=(x,y,w,h,stops,u=true)=>{
     const g=c.createLinearGradient(x,y,x+(u?w:0),y+(u?0:h));
     for(const [t,color] of stops)g.addColorStop(t,color);
     rect(x-6,y-6,w+12,h+12,g);
   };
   for(const [x,ink] of [[74,'#444946'],[143,'#99a19e'],[233,'#585e5f'],[332,'#737267']])rect(x-21,63,42,55,ink);
   fade(27,159,312,443,[[0,'#747570'],[.12,'#413f3d'],[.29,'#242529'],[.8,'#141315'],[1,'#0a0b0c']],false);
   fade(424,73,644,173,[[0,'#302f31'],[.08,'#a49c8d'],[.16,'#8f8573'],[.28,'#564c42'],
     [.4,'#4f433b'],[.627,'#594b43'],[.79,'#63595b'],[.815,'#393536'],[.85,'#c3b79e'],[.92,'#a89884'],[1,'#5e5348']]);
   fade(424,73,644,173,[[0,'#161315c3'],[.056,'#44322983'],[.122,'#f9eabe46'],[.31,'#af9e7416'],
     [.49,'#faf7ea28'],[.75,'#87847719'],[.925,'#564a5344'],[1,'#100e13bc']],false);
   for(const x of [470,539,546,557,639,679,779,909,962,971,996,1007]){
     rect(x,66,2,185,'#29272959');rect(x+2,66,1,185,'#cbc4b66b');
   }
   for(const y of [89,218]){
     rect(560,y,326,4,'#231a2083');rect(559,y+3,311,2,'#dbceb781');
     for(const x of [577,603,717,827,848])disc(x,y,3,'#181618ae');
   }
   fade(414,343,687,283,[[0,variant==='luftwaffe'?norm90.mid:'#b9c4c0'],[.474,variant==='luftwaffe'?norm90.mid:'#abb5b2'],[.525,variant==='luftwaffe'?norm90.light:'#a8b4b1'],[.538,'#4c4745'],[.552,'#958777'],[.585,'#6a615f'],[.926,'#736b62'],[.971,'#514a44'],[1,'#393434']]);
   for(const x of [458,615,647,769,822,936,1034]){
     rect(x,330,2,301,'#16222956');rect(x+3,330,1.4,301,'#f7edda6a');
   }
   for(let y=346;y<628;y+=29)rect(802,y,253,1,'#24212a73');
   c.save();c.beginPath();c.rect(1118,8,824,468);c.clip();c.translate(1134-3.35*180,47+2.86*152);c.scale(180,-152);
   fulcrumFin(false);c.restore();
   c.save();c.translate(191,1343);
   disc(0,0,166,'#161414');
   for(const r of [62,86,97,124,132,143]){
     disc(0,0,r,null,'#81796d',4);
     disc(0,0,r-3,null,'#2d2724',2);
   }
   for(let j=0;j<16;j++){
     path('M-7 -37L-13 -119 -8 -127 1 -125 6 -39Z','#71695c');
     path('M-12 -122L-9 -44 -6 -42 -9 -121Z','#bfb29a');
     path('M-5 -41L-6 -112 -1 -114 4 -43Z','#443d35');
     disc(-5,-104,2.9,'#241f1f');
     disc(-3,-45,2.4,'#bab09e');
     c.rotate(Math.PI/8);
   }
   disc(0,0,39,'#675e53','#a29783',4);
   disc(0,0,33,'#4b4239','#181515',5);
   disc(0,0,28,'#685f54','#81746a',2);
   c.restore();
 }
 if(id==='m2000c'){
   // The lip paint, petal and dark circular end wall occupy unused space
   // ahead of the delta. All three sample the same 2048 px livery.
   rect(3506,5,104,166,variant==='aegean'?'#54667a':'#485d70');
   rect(3634,5,162,116,'#657680');
   const band=c.createLinearGradient(420,0,1056,0);
   for(const [u,col] of [[0,'#393331'],[.067,'#544d4c'],[.13,'#756b5f'],[.39,'#695e55'],[.54,'#6a6267'],[.839,'#746e69'],[.925,'#7c7369'],[1,'#383337']])band.addColorStop(u,col);
   rect(404,46,667,238,band);
   const ribs=c.createLinearGradient(0,68,0,252);
   for(const [v,col] of [[0,'#0e0d1288'],[.12,'#1b171967'],[.2,'#c2bdb327'],[.4,'#a2a4a03a'],[.59,'#33302e24'],[.72,'#ede6d72d'],[.87,'#60585873'],[1,'#0e0d128c']])ribs.addColorStop(v,col);
   rect(405,46,666,238,ribs);
   for(let n=0;n<39;n++){
     const shade=n%3===0?'#eddbb524':'#271f230f';
     rect(412+(17*n)%83,69+4.7*n,533+(17*n)%50,1.75,shade);
   }
   path('M709 166Q859 155 1011 144L1016 177Q942 166 709 166Z','#211a1b9d');
   path('M499 103L1003 79 999 96Z','#29242269');
   path('M531 208L994 239 988 222Z','#22181967');
   line('M473 159H820M475 151L706 148M447 92V230M461 92V224M489 97L949 91M511 216L1003 222',2,'#f5dfba42');
   for(const y of [97,142,164,213]){
     for(let j=0;j<(y>100&&y<200?23:33);j++){
       const x=489+j*15;
       disc(x,y+1,3.7,'#b7afa3');disc(x,y-1,3.1,'#221e1c');
     }
   }
   for(const [x,y,r] of [[599,151,8],[767,156,7],[803,112,7],[803,197,8],[951,158,11],[1008,197,6],[1008,112,6]]){
     disc(x,y,r,'#1e1919','#999184',2.6);
     disc(x-1,y,r*.55,'#393636');
   }
   c.save();c.translate(233,1320);
   disc(0,0,178,'#171315');
   for (const r of [141,135,108,102,83,66,58]){
     disc(0,0,r,null,'#8b7768',4);
     disc(0,0,r-3,null,'#463f37',2);
   }
   for(let j=0;j<18;j++){
     path('M-8 -59L-9 -129 -7 -141H-1L4 -59Z','#706356');
     line('M-6 -67L-7 -132M6 -57L4 -122',2.6,'#b6ab95');
     disc(-2,-111,4,'#342a27');disc(-2,-87,2.7,'#3c3130');
     c.rotate(Math.PI/9);
   }
   disc(0,0,43,'#2b2321','#665b4e',5);
   disc(0,0,33,'#75685b','#b29c83',3);
   disc(0,0,24,'#443536','#625a52',3);
   c.restore();
 }
 if(id==='f15c')eagleAtlas();
 // Low-amplitude mottling at several scales and fine satin grain.
 let seed=1749;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const out=document.createElement('canvas');
 out.width=out.height=2048;
 const ctx=out.getContext('2d');
 ctx.drawImage(canvas,0,0,2048,2048);
 const d=ctx.getImageData(0,0,2048,2048);
 for (const [w,h,power] of [[18,24,11],[60,95,7],[69,841,5],[2048,2048,7]]){
   const layer=document.createElement('canvas');layer.width=w;layer.height=h;
   const l=layer.getContext('2d'),noise=l.createImageData(w,h);
   for(let i=0;i<noise.data.length;i+=4){noise.data[i]=rand()*255;noise.data[i+3]=255}
   l.putImageData(noise,0,0);ctx.drawImage(layer,0,0,2048,2048);
   if(w<2048)for(const wingPatch of wingPatches){
     // Carry the broad colour variation across the lower wing UV seam.
     const [x,y,width,height,scale,front,outer]=wingPatch;
     ctx.drawImage(layer,w*(.5+front/length),h*(.5-outer/(8*span)),
       w*width/(scale*length),h*height/(scale*8*span),x,y,width,height);
   }
   const n=ctx.getImageData(0,0,2048,2048).data;
   for(let i=0;i<d.data.length;i+=4){
     const v=(n[i]/255-.5)*power;
     d.data[i]+=v;d.data[i+1]+=v;d.data[i+2]+=v;
   }
 }
 ctx.putImageData(d,0,0);
 return variant?out.toDataURL('image/webp',.88):out.toDataURL('image/jpeg',.93);
 },{id,variant});
 const dir=variant?'public/liveries/'+id:output;
 await mkdir(dir,{recursive:true});
 await writeFile(dir+'/'+(variant?variant+'.webp':id+'.jpg'),Buffer.from(img.split(',')[1],'base64'));
 }
} finally {await browser.close()}
