import {PNG} from "pngjs";
import {writeFileSync} from "node:fs";
import {runwayPaint} from "../../src/viewer/runway-paint";
const {data,width,height} = runwayPaint().image;
const h=492;
const png=new PNG({width:width*2+8, height:h});
for(let y=0;y<h;y++)for(let x=0;x<png.width;x++){
  const row=y/(3.37/1.41);
  const k=x<width?(width-1-x)+Math.round(h/(3.37/1.41)-row)*width:x>width+7?(x-width-8)+(height-1-Math.round(h/(3.37/1.41)-row))*width:-1;
  const v=k===-1?4:42+.75*data[k];
  const i=(y*png.width+x)*4;
  png.data.set([v,v,v,255],i);
}
writeFileSync('artifacts/ux/thresholds.png',PNG.sync.write(png));
