// Artwork in model space. The horizontal coordinate runs from the nose to the tail.
// Side A and B have separate islands so lettering reads forward on both faces.
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
const id='f15c';
 const [length,span,radome,paint,belly,nose,root,tip]={
   f16c:[15.2,9.9,-5.10,'#697586','#afb7be','#747778',[1.35,-.41,3.38],[4.7,2.28,3.58]],
   f15c:[19.7,13.3,-6.95,'#909dad','#abb4bd','#7c8488',[1.95,-.42,4.92],[6.48,4.12,5.79]],
   fa18c:[17.3,11.9,-6.8,'#939ca3','#b3b8bb','#a8a79d',[1.5,.32,4.16],[5.7,2.27,4.16]],
   f5e:[14.6,8.25,-4.65,'#64694e','#b3b3a5','#272d33',[1,.735,3.38],[3.95,2.25,3.17]],
   jas39c:[14.7,8.3,-4.44,'#939ca6','#b0b7bf','#7e868b',[1.1,.12,4.97],[4,3.64,4.8]],
   mig29a:[17.6,11.6,-5.32,'#9ca6a3','#b5bcba','#505963',[1.97,.22,4.41],[5.64,3.88,5.12]],
   su27s:[22.2,15,-8.1,'#a6bdce','#b5c7d2','#cecfca',[2.8,.03,5.08],[7.2,4.1,6.45]],
   m2000c:[14.6,9.35,-4.56,'#afbdc8','#c2c9ce','#838990',[1.1,-1.49,5.11],[4.565,4.11,4.86]],
 }[id];
 const canvas=createCanvas(1,1);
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
   const ink='#424a55';
   disc(x,y,r,null,ink,r*.137);
   c.save();c.translate(x,y);c.scale(r,r);
   for(const [a,b] of [[-.37,.23],[.37,.23],[0,-.34]]){
     c.save();c.translate(a,b);
     path('M-.308 .162L-.132 .064 0 .19 .132 .064 .308 .162 .181 -.187 -.181 -.187Z',ink);
     c.restore();
   }
   c.restore();
 }
 function french(x,y,r){
   disc(x,y,r,'#b44440','#c9b079');disc(x,y,.68*r,'#e1e2df');disc(x,y,r*.36,'#375978');
 }
 function usa(x,y,r,low=true){
   const ink=low?'#525b65':'#26354a',white=low?'#a8b1b7':'#e2e1d9';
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
 function camouflage(){
   if(id==='f5e'){
     path('M-5 0C-3.9 1 -4.5 2 -3.2 2S-1 .5 -.1 1 1 4 2.6 5L-5 5ZM.6 -5C1 -.7 2.4 -1 2.7 .1S2 2.2 3.2 2.1 5.4 3.2 4.5 4L8 5V-5Z','#424f3c');
     path('M-5 -.8C-3 -.7 -3.7 .65 -2.85 .81S-1.5 -.15 -.55 -.3 .4 -1.4 -.35 -1.6 -1.8 -3.8 -1 -5H-5ZM2 -5C2.4 -2.6 3 -2.4 3.66 -1.6S3.4 .4 4.18 .63 5.82 .94 5.49 1.84 4.86 2.16 5.44 3L7 4V-5Z','#a88c64');
   }
   if(id==='mig29a'){
     path('M-6 .06C-4.9 .06 -4 .29 -3.52 .45S-2.75 .8 -1.74 1.14 .09 1.11 .49 2.1 -.53 3.75 1.2 3.9 2.6 4 3.2 6H-6ZM-.7 -6C1.6 -3 3 -4 3.6 -2.5S2 -.9 3.62 -.3 6 .14 5.97 .81 4.78 3 5.83 3L10 3V-6Z','#728582');
     path('M5.7 1.9Q7 1.4 8 2.8L8.3 3.5H5Z','#9ba7a3');
   }
   if(id==='su27s'){
     path('M-9 1C-5 .4 -5.3 1.9 -2.7 1.8S.9 3.2 2.4 3 4.1 6 7 5L7 8H-9ZM-4 -7C-3 -3 -3 -.8 -.6 -.4S1.7 1 3.05 .82 4.6 -1.5 5.64 -.5 5.8 2.6 7.24 3.2 9.8 3.1 12 4V-8Z','#7396b5');
     path('M-6 -1C-3 -1.7 -3 -.49 -1.1 .6S1.9 1.8 .15 2.5 -4.1 1 -4.6 2.8L-6 4ZM2.2 -6C2.1 -3.9 4.4 -2.1 7 -4S8 -6 8 -6Z','#c0cdd3');
   }
   if(id==='f15c'){
     path('M-5 .4Q-2 2 1.1 1.3C2 1.2 3.6 4.8 5.1 4.3S7.2 4 8.5 6L5.5 6.4Q3.6 5 3 4.8C1.5 4.5 .1 3 -1 3S-4 4 -5 .4ZM-6 -.3C-5 -2.8 -3 -1.4 -.1 -2.5S3 -5.6 5.2 -5 6.1 -2.4 4.7 -.9 3.6 .51 1.4 .41 -.8 -.92 -2 -.4 -5 .73 -6 -.3Z','#738395');
   }
   if(id==='m2000c'){
     path('M-5 0C-4 .8 -4 1.68 -3.1 1.3S-2.5 1.4 -1.8 1 .3 1.2 .4 .46 -.3 -.6 -.2 -1 2 -2.4 .1 -4L-5 -5ZM.45 2Q1 .92 3 1.21T4.45 2.46C4.5 4 5.37 2.79 5.97 3.34S7.5 4 7.5 4L8 6H2ZM3 -5C1 -2 5 -2 4 .14S6 .6 8 1V-5Z','#718fa9');
   }
   if(id==='f16c')path('M-9 -6V6H3Q1 3 -.2 2T-1.45 .1Q-.96 -2.75 3 -6Z','#9aa6b3');
 }

 function sideArt(){
   if(id==='f16c'){
     checkers(5.8,7.51,3.05,.122);
     text(6.51,2.42,'HL',.39);text(6.4,2.04,'419 TH FW',.17);
     path('M6.68 2.74V2.91H6.91V2.74L6.79 2.69Z','#2d566e','#c8aa60',.021);
     path('M6.7 2.82L6.77 2.84 6.79 2.91 6.82 2.84 6.89 2.82 6.79 2.75Z','#dab047');
     usa(-.27,-.39,.138);
   }
   if(id==='f15c'){
     rect(7.1,2.98,1.65,.125,'#383e47');text(8.12,2.37,'LN',.42);
     text(8.05,1.9,'AF 86 154',.196);
     usa(-4.74,-.157,.155);
   }
   if(id==='fa18c'){
     text(5.45,1.96,'NG',.4,'#4f575d');text(3.23,-.147,'NAVY',.183,'#515a62');
     text(-5.61,.23,'301',.20,'#464f56');
     path('M4.2 2.33L6.4 2.54 6.6 2.4 4.5 2.22Z','#59626a');
     usa(-4.72,.031,.151);
   }
   if(id==='f5e'){
     checkers(4.85,6.2,2.58,.077);
     star(5.44,2.09,.316,'#a13028','#dabe7d',.025);
     text(5.47,1.49,'01558',.118);
     text(-3.91,.158,'58',.284,'#a73224');
     text(2.05,.69,'U.S. AIR FORCE',.115);usa(1.16,.39,.175,false);
   }
   if(id==='mig29a'){
     star(6.97,1.45,.44,'#a62f2b','#eee8d9',.026);
     text(-3.16,.76,'24',.37,'#e5e5d7',.92);text(-3.16,.76,'24',.33,'#ac3735',.92);
     rect(6.3,2.24,1.4,.32,'#585f62');
   }
   if(id==='su27s'){
     star(7.01,2.67,.535,'#ad332c','#f8f2e5',.034);
     text(-5.03,.587,'52',.37,'#f5f3ee',.93);text(-5.03,.587,'52',.333,'#3c6c99',.92);
     rect(6.4,3.63,1.6,.48,'#ccd2cf');
   }
   if(id==='jas39c'){
     text(5.36,2.01,'223',.38,'#545b60',.89);crowns(-3.26,.392,.222);
     path('M-1.87 .59L-2.32 .375 -1.87 .18',null,'#505860',.028);
     text(-2.03,.379,'DANGER',.048,'#505860');
     rect(-2.999,.406,.31,.091,'#c0c6ca');text(-2.844,.448,'EMERGENCY',.03,'#333947');
     rect(5.11,2.53,1.33,.102,'#717882');
     for(let k=0;k<3;k++)line('M'+(3.55+k*.21)+' .91l.119 .08',.05,'#555d65');
   }
   if(id==='m2000c'){
     text(-3.64,.303,'2-EY',.21);text(5.32,1.67,"ARMÉE DE L’AIR",.099);
     french(5.95,.57,.215);
     path('M5.14 2L5.7 2.2 5.91 2.14 6.19 2.23 5.96 2.05 6.31 1.99 5.67 2.02Z','#456078','#e1e0d8',.019);
     text(6.34,3,'92',.13);
   }
   const [cx,h]={
     f5e:[-2.26,.45],jas39c:[-2.89,.673],mig29a:[-2.15,.96],su27s:[-4.18,.834],
     f16c:[-4.16,.065],fa18c:[-3.72,.61],f15c:[-5.17,.083],m2000c:[-3.26,.53]
   }[id];
   c.save();c.translate(cx,h);
   path('M-.093 .043H.093L0 -.111Z','#9c4433','#e4dcca',.018);
   path('M-.055 .02H.055L0 -.071Z','#e3ded1');
   if(id!=='jas39c'){rect(.18,-.02,.32,.063,'#d7b96f');text(.34,.01,'RESCUE',.038);}
   if(id!=='jas39c')for(const [x,y] of [[.7,.02],[.7,-.03],[.73,-.065]])rect(x,y,.2,.017,'#35445299');
   c.restore();
 }
 for (const [offset,height,view] of [[0,896,'top'],[896,256,'belly'],[1152,448,'left'],[1600,448,'right']]){
   const side=offset>=1152;
   mirror=view==='right';
   c.save();c.scale(2,2);c.translate(0,offset);
   c.beginPath();c.rect(0,0,2048,height);c.clip();
   c.translate(1024,side?4.25*height/6:height/2);
   c.scale((mirror?-1:1)*2048/length,-height/(side?6:span));
   rect(-13,-9,26,18,view==='belly'?belly:paint);
   if(view!=='belly')camouflage();
   if(side){
     const bottom=id==='f5e'||id==='jas39c'||id==='m2000c'?.2:id==='mig29a'?-.53:-.26;
     const g=c.createLinearGradient(0,bottom+.36,0,bottom-.14);
     g.addColorStop(0,belly+'00');g.addColorStop(1,belly);
     rect(-13,-4,26,bottom+4.36,g);
   }
   rect(-13,-9,13+radome,18,nose);
   if(id==='f5e'){
     rect(5.87,-.91,2,1.82,'#8c8679');
     rect(6.23,-.91, .22,1.82,'#ada798');
   }
   if(id==='su27s'&&!side){
     for(const a of [-1,1]){rect(6.28,a*1.1-.52,2.42,1.04,'#605f63');rect(6.78,a*1.1-.52,.35,1.04,'#7a7772')}
   }
   if(id==='f15c'&&!side){
     for(let a of [-1,1])rect(5.2,a*.72-.613,2.18,1.226,'#828288');
   }
   for(const x of [radome,radome+.45,radome+1.26,-1.1,.6,1.42,2.58,3.5,4.8,5.89,6.24]){
     if(id==='f15c' && view==='top' && x>-.9 && x<2.46) {
       line('M'+x+' -1.25V-.57M'+x+' 1.25V.57');
     } else line('M'+x+' -1.25V'+(side?.93:1.25));
   }
   if(side){
     for(const [z,x] of [[.74,.58],[1.74,.13],[2.76,.59],[4.82,.21]]){
       line('M'+z+' '+x+'h.28l.035 -.034v-.14l-.035 -.035h-.28l-.035 .035v.14Z',.009,'#1a28333b');
       rect(z+.045,x-.065,.165,.024,'#2337435c');
       rect(z+.045,x-.102,.1,.018,'#23374348');
       disc(z+.238,x-.124,.024,'#27394551');
     }
     line('M-6 .07L-2 .19 1 .14 2 .31 6 .31');
     line('M1 .8H4.6L5 .72H6.1');
     line('M5 .98L5.74 3.6M4.14 1.24L8.6 1.24');
     sideArt();
   }else{
     for (const sign of [-1,1]){
       function wing(t,chord){
         const [x,f,b]=root.map((v,i)=>v+(tip[i]-v)*t);
         return [f+chord*(b-f),sign*x];
       }
       function join(...coords){line('M'+coords.join('L'))}
       // Align the painted seams with the creases sculpted in the master mesh.
       const [base,end,back0,back1,front0,front1,split]={
         f5e:[1.14,3.83,2.75,2.90,1.18,2.39,2.47],
         mig29a:[2.16,5.54,3.46,4.65,.99,4.02,4.08],
         jas39c:[1.24,3.85,3.96,4.27,1.14,3.73,2.695],
         su27s:[3.03,7.05,4.08,5.76,.98,4.39,4.66],
         f16c:[1.67,4.51,2.71,3.02,.36,2.38,3.38],
         f15c:[2.16,5.82,4.28,5.07,.18,3.78,3.98],
         fa18c:[1.94,5.55,2.82,3.41,.98,2.49,3.81],
         m2000c:[1.37,4.37,3.97,4.38,-.25,4.05,3.02]
       }[id];
       const crease=(x,a,b)=>[a+(b-a)*(x-base)/(end-base),sign*x];
       const back=x=>crease(x,back0,back1);
       const front=x=>crease(x,front0,front1);
       join(front(base),front(end));
       join(back(base),back(end));
       for(const x of [base,split,end]){
         join(back(x),wing((x-root[0])/(tip[0]-root[0]),1));
       }
       for(const k of [.19,.51,.96]){
         const x=base+k*(end-base);
         join(front(x),back(x));
       }
       for(const k of (id==='jas39c'?[.2,.41]:[.2,.41,.64,.83]))disc(...wing(k,.55),.063,null,seam,.009);
       for(let x=base+.035;x<end;x+=.079){
         const [y,z]=back(x);
         disc(y-.045,z,.007,'#14202a40');
       }
       for(const k of [.29,.68]){
         const [sz,sx]=wing(k,.62);
         line('M'+sz+' '+sx+'h.24',.022,'#353f464a');
         line('M'+sz+' '+(sx+.047)+'h.15',.014,'#353f464a');
       }
       const w=sign*root[0]*.52;
       // The Eagle's dorsal panel is articulated. Its perimeter is a real seam.
       const brake = id==='f15c' && view==='top';
       if(brake){
         join([-.46,sign*.253],[-.014,sign*.323],[2.42,sign*.302]);
         join([-.81,sign*.423],[.03,sign*.733],[2.55,sign*.733],[3.38,w],[4,w],[4.44,w*.83]);
         for(const x of [.15,.32,1.08,1.24,2.03,2.2])disc(x,sign*.35,.011,'#17233255');
       }else join([-.7,w*.3],[.1,w],[4,w],[4.44,w*.83]);
       for(const x of (brake?[3.15,4.56]:[.2,1.74,3.15,4.56])){
         join([x,w*.14],[x,w*.79],[x+.44,w*.79],[x+.52,w*.14],[x,w*.14]);
         disc(x+.21,w*.54,.038,null,seam);
       }
       const [z,x]=wing(id==='jas39c'?.72:.62,.393);
       c.save();c.translate(z,x);c.rotate(Math.PI/2);
       if(id==='jas39c')crowns(0,0,.294);
       else if(id==='m2000c')french(0,0,.325);
       else if(id==='mig29a'||id==='su27s')star(0,0,id==='su27s'?.6:.48,'#a73731','#f0eae2',.03);
       else if(sign===(view==='top'?1:-1))usa(0,0,.221,id!=='f5e');
       c.restore();
     }
   }
   c.restore();
 }
 // Low-amplitude mottling at several scales and fine satin grain.
 let seed=1749;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const out=createCanvas(1,1);
 out.width=out.height=2048;
 const ctx=out.getContext('2d');
 ctx.drawImage(canvas,0,0,2048,2048);
 const d=ctx.getImageData(0,0,2048,2048);
 for (const [w,h,power] of [[18,24,11],[60,95,7],[69,841,5],[2048,2048,7]]){
   const layer=createCanvas(1,1);layer.width=w;layer.height=h;
   const l=layer.getContext('2d'),noise=l.createImageData(w,h);
   for(let i=0;i<noise.data.length;i+=4){noise.data[i]=rand()*255;noise.data[i+3]=255}
   l.putImageData(noise,0,0);ctx.drawImage(layer,0,0,2048,2048);
   const n=ctx.getImageData(0,0,2048,2048).data;
   for(let i=0;i<d.data.length;i+=4){
     const v=(n[i]/255-.5)*power;
     d.data[i]+=v;d.data[i+1]+=v;d.data[i+2]+=v;
   }
 }
 ctx.putImageData(d,0,0);
await writeFile('artifacts/regressions/f15/f15c.jpg',out.toBuffer('image/jpeg',93));
