const fk=require('fontkit');
const display=fk.openSync("node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2");
const title=fk.openSync("node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2");
const normal=fk.openSync("node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2");
const lengths=new Map();
const measure=(str,font,px,em=0)=>{
 const k=font.postscriptName+str;
 if(!lengths.has(k))lengths.set(k,font.layout(str).advanceWidth/font.unitsPerEm);
 return Math.ceil(px*lengths.get(k)+em*px*str.length);
}
const sum=(items)=>items.reduce((a,b)=>a+b,0);
const max=(items)=>Math.max(...items);
const plans=["FREE FLIGHT","COASTAL RUN","AIR QUAKE","ONLINE"];
const aircraft=["F-16C","F/A-18C","2000C","JAS 39C","MIG-29A","SU-27S","F-15C","F-5E"];
const names=["F-16C Fighting Falcon","F/A-18C Hornet","Mirage 2000C","JAS 39C Gripen","MiG-29A Fulcrum","Su-27S Flanker","F-15C Eagle","F-5E Tiger II"];
const worst = {};
function sample(section,w,h,slack){
 if(!worst[section]||worst[section][0]>slack)worst[section]=[Math.round(slack*10)/10,w,h];
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
for(let w=320;w<=1800;w++)for(const h of [320,360,390,550,600,667,701,750,850,1000]){
  if(h>=w&&h<500||h<w&&w<530)continue;
  const phone=w<=720||w<=h;
  const short=h<=580&&w>h;
  const g=short?16:phone?clamp(.046*w,14,34):w<=1080?.03*w:clamp(.043*w,24,108);
  const width=w-2*g;
  const dense=w<=930||h<=710;
  const c=w<=785?44:measure("Controls",normal,13)+26+19+7;
  const ps=w<=375?12:w<=655?clamp(w*.0355,13,16):w<=785?16:dense?17:19;
  const gap=w<=655?0:dense?19:clamp(.032*w,20,68);
  const pWidth=sum(plans.map(t=>measure(t,display,ps,w<=375?0:w<=655?.025:.06)))+3*gap+(w<=655||short?0:4*(19+(dense?6:9)));
  sample("activity header",w,h,width-pWidth-c-(w<=375?2:w<=655?7:0));
  const tablet=w<=655&&short;
  const cta=tablet?121:w<=655?width:w<=785?158:dense?185:clamp(.21*w,215,360);
  const btnpad=tablet?7:w<=375?11:w<=655?16:w<=785?12:dense?16:22;
  const ctaFont=tablet?16:w<=375?17:w<=655?19:w<=785?18:dense?20:23;
  const slotP=tablet||w<=375?5:w<=785?8:dense?10:clamp(w*.015,10,26);
  const label=tablet?12:dense?13:14;
  const font=t=>measure(t,normal,label);
  const selector=(items)=>sum(items.map(t=>font(t)+2*slotP))+3*(items.length-1)+8;
  const selectors=[selector(["Quick rounds","Training"]),selector(["Runway","Airborne","On final"]),selector(["Quick match","Private room"])];
  const launch=["TRAIN","FLY APPROACH","CREATE ROOM"];
  const gapx=short?6:dense?10:clamp(.017*w,14,30);
  for(const [i,items]of selectors.entries()){
   const side=i===0?0:(tablet?14:((w<=655?14:w<=785?9:dense?13:18)*2+2)+26)+measure(i===1?"Flight map":"Join room",normal,w<=785?13:14);
   const stacked=w<=655&&!tablet;
   const available=stacked?width-side-(side?9:0):cta;
   const required=measure(launch[i],title,ctaFont,.035)+2+btnpad*2+(tablet||w>=656&&w<=785?0:32);
   sample("CTA "+launch[i],w,h,available-required);
   const remaining=stacked?width:width-cta-gapx-side-(side?gapx:0);
   const options=i!==0||stacked?0:(short?5:dense?8:12)*2+font("Hard AI")+(tablet?33:38)+(tablet?78:105);
   sample("options "+i,w,h,remaining-items-options);
  }
  const fontSize=short?.13*h:phone?h<=680?44:clamp(Math.min(.086*h,.17*w),50,100):w<=1080?.09*w:clamp(Math.min(.095*w,.16*h),74,170);
  const aircraftWidth=max(aircraft.map(t=>measure(t,title,fontSize,-.025)));
  if(phone&&!short)sample("designation",w,h,width-aircraftWidth-(w<=400?87:126));
  const tabWidth=(width-7*(short?4:clamp(.0085*w,6,16)))/8;
  if(short||!phone)sample("aircraft tile",w,h,tabWidth-max(aircraft.map(t=>measure(t,display,short?12:w<=875?14:16,.05)))-(short?2:w<=875?6:14));
}
console.log(worst)
console.log("Longest jet name",max(names.map(n=>measure(n,normal,14))));
