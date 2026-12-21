import {CreateCanvas,PNG} from 'pngjs';
import {writeFileSync} from 'node:fs';
import {Resvg} from '@resvg/resvg-js';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {drawRelief,FIELD_VIEW,MAX_SPAN} from '../../src/ui/flightChart.ts';
import {ChartInk} from '../../src/ui/components/FlightChart.tsx';
import {BASE} from '../../src/sim/airfield.ts';
const points=[
  {kind:'Bullseye',x:-3700,z:-2700,id:1,height:0},
  {kind:'Balloon',x:-2400,z:-3650,id:2,height:550},
  {kind:'Ring',x:-5100,z:-950,id:3,height:400},
  {kind:'Ring',x:-6900,z:-2050,id:4,height:600},
  {kind:'Ring',x:-8530,z:-830,id:5,height:400},
];
for (const [width,height,mode] of [[720,510,"main"],[350,290,"small"],[610,480,"extent"]]){
 const view=mode==="extent"?{x:BASE.x,z:BASE.z,span:MAX_SPAN}:FIELD_VIEW;
 const data=new Uint8ClampedArray(width*height*4);
 drawRelief(data,width,height,view);
 const raster=PNG.sync.write({width,height,data:Buffer.from(data.buffer)}).toString("base64");
 const markup=renderToStaticMarkup(createElement(ChartInk,{plane:{x:BASE.x,z:3140,heading:0},size:{width,height},view,points,spent:new Set([4]),selected:2}));
 const src=markup.replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ').replace("><g ", `><style>text {font-size:11px;font-family:Menlo;font-weight:600;stroke:#071723;stroke-width:3;paint-order:stroke;stroke-linejoin:round;}</style><image xlink:href="data:image/png;base64,${raster}" width="${width}" height="${height}"/><g `);
 const resvg=new Resvg(src);
 writeFileSync('artifacts/free-flight/'+mode+'.png',resvg.render().asPng());
}
