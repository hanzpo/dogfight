// Offline colour only. Kestrel's rig supplies its own cables, lights and rail slots.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  DECK_BOUNDS, LANDING_ANGLE, LAUNCH_TRACKS, SHUTTLE_START, SHUTTLE_END, WIRE_Z,
  landingX, wireEnds,
} from '../../../src/sim/carrier-layout.ts';

const { port, starboard, bow, stern } = DECK_BOUNDS;
const layout = {
  span: port-starboard,
  length: bow-stern,
  tracks: LAUNCH_TRACKS.map(x => port-x),
  start: bow-SHUTTLE_START,
  end: bow-SHUTTLE_END,
  lane: port-landingX(stern),
  angle: LANDING_ANGLE,
  anchors: WIRE_Z.flatMap(wireEnds).map(({ x, z }) => [port-x, bow-z]),
};
const svg = await readFile(new URL('kestrel.svg', import.meta.url), 'utf8');
const out = process.argv[2] ?? new URL('../../../public/models/kestrel-deck.webp', import.meta.url);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const url = await page.evaluate(paint, { svg, layout });
  if (!url.startsWith('data:image/webp;')) throw new Error('WebP export failed');
  await writeFile(out, Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}

async function paint({ svg, layout }) {
  const { span, length, tracks, lane, angle, start, end, anchors } = layout;
  const { documentElement: art } = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const W = 1024, H = 4096;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  // Antialias the small steel parts and stencil edges before applying grain.
  art.setAttribute('width', W*2); art.setAttribute('height', H*2);
  const base = new Image();
  base.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(art));
  await base.decode();
  c.imageSmoothingQuality = 'high';
  c.drawImage(base, 0, 0, W, H);
  const paintLayer = c.getImageData(0,0,W,H).data;

  let seed = 42082;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = (a, b) => a + (b-a)*rand();
  const scatter = () => rand()+rand()+rand()-1.5;
  const unit = x => Math.min(1, Math.max(0, x));

  // Irregular service stains. Sizes, paths and distances below are in metres.
  const rubber = '#12161d';
  function spot(x, y, rx, ry, color, opacity, tilt = 0) {
    c.save(); c.translate(x,y); c.rotate(tilt); c.scale(rx,ry);
    const g = c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color); g.addColorStop(.32,color+'b8'); g.addColorStop(1,color+'00');
    c.fillStyle = g; c.globalAlpha = opacity; c.fillRect(-1,-1,2,2); c.restore();
  }
  function line(path, ink, width, alpha) {
    c.strokeStyle = ink; c.lineWidth = width; c.globalAlpha = alpha;
    c.stroke(new Path2D(path));
  }
  function spill(x,y,r) {
    const oil = rand() < .34 ? '#41291c' : '#232227';
    c.save(); c.translate(x,y); c.scale(r,r*pick(.75,1.9));
    const blob = new Path2D();
    for (let j=0; j<24; j++) {
      const a = j*Math.PI/12, d = pick(.56,1);
      blob.lineTo(d*Math.sin(a),d*Math.cos(a));
    }
    blob.closePath();
    c.globalAlpha = pick(.09,.34); c.fillStyle = oil; c.fill(blob);
    c.strokeStyle = oil; c.lineWidth = .073; c.stroke(blob);
    spot(0,0,1.9,1.75,oil,.23);
    for (let j=0; j<5; j++) spot(scatter()*1.55,scatter()*2.45,.22,.29,oil,.37);
    c.restore();
  }
  // A soft rubber trace flanked by a sharp shoulder, feathered towards the exit.
  function streak(x, y0, y1, drift, width, alpha) {
    const g = c.createLinearGradient(0,y0,0,y1);
    const opacity = pick(.3,.95);
    g.addColorStop(0,rubber+'00');
    g.addColorStop(pick(.025,.21),rubber);
    g.addColorStop(pick(.26,.6),rubber+'b4');
    g.addColorStop(.83,rubber+'53');
    g.addColorStop(1,rubber+'00');
    const d = 'M'+x+' '+y0+'Q'+(x+drift*.5+scatter()*.18)+' '+((y0+y1)/2)+' '+(x+drift)+' '+y1;
    line(d,g,width*1.9,.19*alpha);
    line(d,g,width,opacity*alpha);
    c.save(); c.translate(width*.43,0); line(d,g,.055,.34*alpha); c.restore();
  }
  function taxi(path) {
    c.save();
    for (const dx of [-1.96,0,1.96]) {
      for (let i=0; i<8; i++) {
        c.save(); c.translate(dx+scatter()*.66,scatter()*1.46);
        line(path,rubber,pick(.12,.34),pick(.02,.081)); c.restore();
      }
    }
    c.restore();
  }

  c.save();
  c.scale(W/span,H/length);
  const rim = new Path2D(art.querySelector('#rim').getAttribute('d'));
  c.clip(rim); c.lineCap='round';
  for(let i=0;i<385;i++){
    const x=pick(1,81), y=pick(2,324);
    spot(x,y,pick(.24,2.9),pick(.7,4.1),rand()<.6?'#262930':'#b9afa1',pick(.05,.22));
    if(rand()<.41) spill(x,y,pick(.09,.66));
  }
  for(const [x,y] of [[39,65],[56,86],[39,118],[35,142],[60,144],[50,193],[61,212],[42,228],[26,158],[53,272],[30,296],[11,265]]) {
    for(let i=0;i<15;i++)spill(x+scatter()*2.6,y+scatter()*3.75,pick(.08,.58));
  }
  for(let x=1.632;x<span;x+=3.05)for(let y=1.52;y<length;y+=3.05){
    if(rand()<.48)spot(x,y+.18,.31,pick(.44,1.38),'#653318',pick(.04,.29),scatter()*.29);
    if(rand()<.19)spot(x-.02,y-.05,.6,.46,'#ddd2bb',.13);
  }

  // The tow paths run between the lifts, the island apron and the bow.
  taxi('M12 223C15 205 29 202 35 183S35 155 34 134');
  taxi('M23 220C25 202 46 199 49 182Q51 171 50 143');
  taxi('M51 235C47 213 49 202 50 192V136');
  taxi('M64 155Q51 131 51 116');
  taxi('M41 149C39 138 31 137 33 102');
  taxi('M8 154C16 140 31 142 33 120');
  taxi('M33 238Q48 212 55 211C66 210 66 191 54 182');
  taxi('M44 204C59 198 55 177 43 178S33 192 44 194');
  for (let i=0; i<70; i++) streak(50+scatter()*3,199+scatter()*3,178+scatter()*16,scatter(),.22,.098);

  // Grease, hot panel centres and dark wheel paths down the two launch lanes.
  for (const x of tracks) {
    for (const side of [-1,1]) {
      spot(x+side*1.98,71,1.88,72,rubber,.275);
      for(let i=0; i<89; i++) {
        const y = pick(end+9,start+8);
        streak(x+side*1.98+scatter()*.69,y,Math.max(end-6,y-pick(7,62)),scatter()*.33,pick(.13,.31),.156);
      }
    }
    for(let i=0; i<48; i++) {
      const y=pick(end,start);
      spot(x,y,pick(.18,1.3),pick(1.6,5.8),'#39342f',.22);
    }
    spot(x,start,3.2,7.4,rubber,.48);
    spot(x,end,2.2,3.5,rubber,.29);
    spot(x,134.5,7.32,3.61,rubber,.51);
    spot(x,133.91,4.82,2.18,'#120f0c',.58);
    for(let i=0;i<47;i++) {
      const xx=x+scatter()*2.6;
      spot(xx,134.22+scatter()*.62,pick(.2,2.64),pick(.2,1.98),'#1e1919',pick(.025,.19));
      streak(xx,134+scatter(),124+scatter()*8,scatter()*1.4,.35,.2);
    }
  }

  // Landing axis. The dark touchdown cluster tails off into individual tracks.
  c.save(); c.translate(lane,length); c.rotate(-angle); c.scale(1,-1);
  spot(0,57,8.05,35,rubber,.21);
  spot(-.16,47,6.4,21,'#18191c',.23);
  for(const side of [-1,1]){
    spot(side*1.79,53,3.8,34,rubber,.28);
    for(let i=0;i<167;i++){
      const x = side*pick(1.57,2.17)+scatter()*2.37, y = 42+scatter()*19;
      streak(x,y,y+pick(5,34),scatter()*.84,pick(.12,.34),pick(.12,.32));
    }
    for(let i=0;i<75;i++)streak(side*1.87+scatter()*2.7,pick(47,86),pick(91,183),scatter()*4,.2,.087);
  }
  for(let i=0;i<64;i++)streak(scatter()*1.8,pick(38,63),pick(65,95),scatter()*.93,.19,.085);
  c.restore();

  // Sockets stay recessed in the non-skid. No fixed wires painted between them.
  for(const [x,y] of anchors){
    c.save(); c.translate(x,y); c.rotate(-angle);
    spot(0,.1,1.64,2.25,'#352922',.6);
    c.globalAlpha=1; c.fillStyle='#41434a'; c.fillRect(-.55,-1.09,1.1,2.18);
    line('M-.46-.98H.46V.98H-.46Z','#979489',.09,.75);
    line('M0-.62V.62','#202329',.48,1); line('M0-.54V.54','#85807c',.22,1);
    c.restore();
  }
  c.restore();

  // Offline abrasion and grit at independent scales. A long narrow grain in v
  // has the direction of the rolled non-skid, even on the angled landing area.
  function field(dx,dy) {
    const cols=Math.ceil(W/dx)+1, rows=Math.ceil(H/dy)+1;
    const values=Float32Array.from({length:cols*rows},()=>pick(-1,1));
    return (u,v)=>{
      u/=dx;v/=dy;
      const i=Math.floor(u),j=Math.floor(v), k=j*cols+i;
      const a=u-i,b=v-j;
      return (values[k]*(1-a)+values[k+1]*a)*(1-b)+(values[k+cols]*(1-a)+values[k+cols+1]*a)*b;
    };
  }
  const salt=field(68,89), weather=field(21,30), rust=field(11,17);
  const chalk=field(3.6,4.2), grit=field(1.12,6.12);
  const pixels=c.getImageData(0,0,W,H), rgb=pixels.data;
  // Use a small bleed around the outline for oblique texture filtering.
  c.save(); c.scale(W/span,H/length);
  c.fillStyle='black'; c.fillRect(0,0,span,length);
  c.fillStyle=c.strokeStyle='white'; c.lineWidth=.72; c.fill(rim); c.stroke(rim);
  c.restore();
  const mask=c.getImageData(0,0,W,H).data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
    const i=4*(y*W+x);
    if(mask[i]<128)continue;
    const stain=weather(x,y), dust=chalk(x,y), coarse=salt(x,y), roll=grit(x,y);
    // Fresh paint breaks through the older tire layers, especially at touchdown.
    const topcoat=unit((paintLayer[i]-161)/62)*(.21+.088*stain+.061*dust);
    for(let k=i;k<i+3;k++)rgb[k]+=topcoat*(paintLayer[k]-rgb[k]);
    const bright=unit((rgb[i]-124)/60);
    const flecks=unit((rand()-.94+.17*dust+.09*roll+.085*stain)*5.9);
    const abraded=bright*(.062+.56*flecks+unit(-.09+.18*dust+.19*coarse+.08*roll));
    const patina=rust(x,y)*4.6+coarse*2.7;
    const relief=(rand()-rand())*15 + roll*8.5 + dust*6.8 + stain*6.9 + coarse*9.8;
    const value=relief*(1-.42*bright)+flecks*7.4;
    rgb[i]   +=value+patina+(101-rgb[i])*abraded;
    rgb[i+1] +=value+.17*patina+(102-rgb[i+1])*abraded;
    rgb[i+2] +=value-.82*patina+(105-rgb[i+2])*abraded;
  }
  c.putImageData(pixels,0,0);
  return canvas.toDataURL('image/webp',.91);
}
