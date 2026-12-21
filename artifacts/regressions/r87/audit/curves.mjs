import fs from 'fs';
let p = [...fs.readFileSync("B7-1.svg","utf8").matchAll(/<path fill="none" stroke-width="([^"]+)".*? d="([^"]+)"/g)];
const [t,a]=p[39][2].split('M').slice(1).map(line=>line.trim().split(' L ').map(xy=>xy.split(" ").map(Number)));
for(let w=20;w<=30;w++){const x=145.585938+(w-20)*(287.433594-145.585938)/10;const one=row=>{ const i=row.findIndex(([xx])=>xx>=x);const [x1,y1]=row[i-1],[x2,y2]=row[i]; const y=y1+(y2-y1)*(x-x1)/(x2-x1); return +(110+110*(y-225.636719)/(537.675781-225.636719)).toFixed(2);};console.log(w,one(a),one(t))}
