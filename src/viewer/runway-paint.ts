import * as T from "three";
import { BASE, SERVICE_LANE, TOUCHDOWN, TOWER_PAD } from "../sim/airfield";
import { digitAtlas, otherBases } from "./base-paint";

// Mirror the long painted strip at midfield. Its mask and the two runway
// designators total 1 MiB. The taxiway lettering adds 34 KiB before mipmaps.
function mask(data: Uint8Array<ArrayBuffer>, width:number, height:number) {
  const texture = new T.DataTexture(data,width,height,T.RedFormat);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function runwayPaint() {
  const width = 256, height = 2048;
  const data = new Uint8Array(width*height);
  const sx = width/(2*BASE.halfWidth), sy = height/BASE.halfLength;

  // Paint exact fractional coverage so paired stripes have the same width.
  const box = (x:number, inward:number, w:number, h:number) => {
    const left = (x+BASE.halfWidth-w/2)*sx, right = left + w*sx;
    const top = (inward-h/2)*sy, bottom = top + h*sy;
    for (let j=Math.max(0,Math.floor(top));j<Math.min(height,bottom);j++) {
      const coverage = Math.min(j+1,bottom) - Math.max(j,top);
      for (let i=Math.max(0,Math.floor(left));i<Math.min(width,right);i++) {
        const ink = Math.round(255 * coverage * (Math.min(i+1,right) - Math.max(i,left)));
        const index = j*width+i;
        data[index] = Math.max(data[index]!,ink);
      }
    }
  };
  for (let z=0;z<=1300;z+=65) box(0,BASE.halfLength-z,1,36);
  for (const side of [1,-1]) {
    box(side*(BASE.halfWidth-1.2),BASE.halfLength/2,1,BASE.halfLength);
    for (let i=0;i<8;i++) box(side*(4+i*4.2),40,2.55,46);
    box(side*16,BASE.halfLength-TOUCHDOWN,6.5,46);
    for (const [distance,count] of [[150,3],[450,2],[600,2],[750,1],[900,1]] as const) {
      for (let i=0;i<count;i++) box(side*(14+i*4),distance,1.95,23);
    }
  }
  return mask(data,width,height);
}

// Hand-drawn in feet, measured from the bottom left of each numeral.
// FAA AC 150/5340-1M, Fig. A-6. The paired 1 has no bottom stroke.
// https://www.faa.gov/documentLibrary/media/Advisory_Circular/150-5340-1M-Chg-1-Airport-Markings.pdf#page=124
type Outline = [number,number][];
const one: Outline[] = [
  [[0,58],[3,60],[8,60],[8,0],[2.5,0],[2.5,50],[0,50]],
];
const three: Outline[] = [
  [[0,60],[20,60],[20,43],[12,36],[20,29],[20,0],[0,0],[0,10],
   [14.5,10],[14.5,25.5],[3,36],[14.5,46.5],[14.5,50],[0,50]],
];
const six: Outline[] = [
  [[0,0],[20,0],[20,35],[5.5,35],[5.5,47],[15,56],[15,63],[0,50]],
  [[5.5,10],[14.5,10],[14.5,25],[5.5,25]],
];
const eight: Outline[] = [
  [[0,60],[20,60],[20,39],[15.5,34.5],[20,30],[20,0],[0,0],[0,30],[4.5,34.5],[0,39]],
  [[5.5,10],[14.5,10],[14.5,28],[5.5,28]],
  [[5.5,39],[14.5,39],[14.5,50],[5.5,50]],
];

export const NUMBER_TILE_M = 24;
export const NUMBER_CENTRE_M = 93.6;

function fillInk(data: Uint8Array, width: number, start: number, end: number, outlines: Outline[]) {
  // Four sub-scanlines plus exact horizontal coverage. Even/odd pairs
  // draw the counters of 6 and 8 without a second mask or canvas.
  const row = new Float32Array(width);
  const cuts:number[] = [];
  for (let j=start; j<end; j++) {
    row.fill(0);
    for (let q=0;q<4;q++) {
      const y = j+(q+.5)/4;
      cuts.length = 0;
      for (const shape of outlines) for (let i=0;i<shape.length;i++) {
        const a = shape[i]!, b = shape[(i+1)%shape.length]!;
        if ((a[1]>y)!==(b[1]>y)) cuts.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
      }
      cuts.sort((a,b)=>a-b);
      for (let k=0; k+1<cuts.length; k+=2) {
        const left = cuts[k]!, right = cuts[k+1]!;
        for (let i=Math.floor(left); i<right; i++) {
          row[i] = row[i]! + Math.min(i+1,right) - Math.max(i,left);
        }
      }
    }
    for (let i=0;i<width;i++) if (row[i]) data[j*width+i] = Math.round(row[i]!*255/4);
  }
}

export function runwayNumbers() {
  const side = 512;
  const data = new Uint8Array(side*side*2);
  const feet = side / NUMBER_TILE_M * .3048;
  const digit = (tile:number, start:number, outlines:Outline[]) => {
    const baseline = (tile+.5)*side - 31.5*feet;
    const edges = outlines.map(shape=>shape.map(([x,y])=>[side/2+(start+x)*feet,baseline+y*feet] as [number, number]));
    fillInk(data,side,tile*side,(tile+1)*side,edges);
  };
  digit(0,-27.5,three);
  digit(0,7.5,six);
  digit(1,-21.5,one);
  digit(1,1.5,eight);
  return mask(data,side,side*2);
}

// Surface signs use rounded, narrower numerals than the threshold paint.
// Both connectors meet the runway from the same side. The inscription
// reads 36–18 from the apron at either end, with 36 on the pilot's left.
export function holdingNumbers() {
  const width = 288, height = 120;
  const data = new Uint8Array(width*height);
  const loop = (x:number, y:number, a:number, b:number): Outline =>
    Array.from({ length:24 }, (_,i) => [x+a*Math.cos(i*Math.PI/12), y+b*Math.sin(i*Math.PI/12)]);
  const letters: Outline[] = [
    // 3
    [[17,87],[19,96],[24,102],[32,105],[41,105],[49,102],[54,95],[56,85],[55,76],
     [51,68],[46,63],[53,58],[56,50],[57,41],[55,28],[51,21],[44,16],[36,14],
     [28,15],[22,19],[17,26],[15,37],[25,40],[27,31],[31,26],[37,25],[43,28],[46,36],
     [46,48],[43,54],[38,57],[31,57],[31,68],[37,68],[42,72],[45,80],[45,87],[42,93],
     [37,95],[31,93],[27,89],[26,84]],
    // 6
    [[112,99],[101,106],[90,95],[81,82],[74,67],[70,53],[69,42],[71,30],
     [75,22],[81,17],[90,14],[99,15],[105,19],[111,28],[114,40],[113,52],[110,61],
     [104,68],[96,71],[88,70],[85,68],[89,78],[98,89]],
    loop(91.5,42.5,11.5,17.5),
    [[128,54],[159,54],[159,65],[128,65]],
    // 1
    [[174,86],[187,104],[198,104],[198,16],[186,16],[186,88],[174,72]],
    // 8
    [[226,84],[228,94],[234,102],[244,106],[253,105],[261,101],[266,94],[268,84],
     [267,74],[260,64],[267,56],[270,47],[270,36],[267,26],[261,19],[254,15],
     [244,14],[235,17],[228,23],[224,33],[223,43],[225,53],[230,60],[234,64],[228,73]],
    loop(247,82,10,13), loop(247,41,12,16),
  ];
  fillInk(data,width,0,height,letters);
  return mask(data,width,height);
}

export function runwayMaps() {
  return {
    markings: { value: runwayPaint() },
    designators: { value: runwayNumbers() },
    holdLetters: { value: holdingNumbers() },
    digits: { value: digitAtlas() },
    resolvePaint: { value: false },
  };
}

export type RunwayMaps = ReturnType<typeof runwayMaps>;

// Evaluate the gradients before branching. The same mapping serves both
// the terrain shader and the final pixel grid when scenery is reduced.
export const markingCoordinates = `
    vec2 r = abs(local);
    float inward = ${BASE.halfLength}. - r.y;
    vec2 strip = vec2(local.x / ${2*BASE.halfWidth}. + .5, inward / ${BASE.halfLength}.);
    vec2 alongX = dFdx(strip), alongY = dFdy(strip);
    vec2 glyph = vec2(local.x * sign(local.y), inward - ${NUMBER_CENTRE_M}) / ${NUMBER_TILE_M}.;
    vec2 glyphX = dFdx(glyph) * vec2(1.,.5), glyphY = dFdy(glyph) * vec2(1.,.5);
`;

export const markingCoverage = `
    float paint = textureGrad(markings, strip, alongX, alongY).r;
    if (max(abs(glyph.x), abs(glyph.y)) < .5) {
      vec2 uv = vec2(glyph.x + .5, glyph.y*.5 + (local.y < 0. ? .75 : .25));
      paint = max(paint, textureGrad(designators, uv, glyphX, glyphY).r);
    }
`;

function slabArea({ x,z,w,d }: {x:number,z:number,w:number,d:number}) {
  return `lineInk(local.x - (${x}.), ${w}., footprint.x) * lineInk(local.y - (${z}.), ${d}., footprint.y)`;
}

// Road surfaces live on the terrain itself, including the graded runway.
// A smaller scenery pass leaves just the fine white marks for enlargement.
export const pavement = `
    vec2 local = p - vec2(${BASE.x}.0, ${BASE.z}.0);
    ${markingCoordinates}
    float paintDelta = 0.;
    vec2 pixelX = dFdx(local), pixelY = dFdy(local);
    vec2 footprint = max(abs(pixelX)+abs(pixelY),vec2(.002));
    float aggregate = .013*grit.r + .015*detail.g;
    float seal = paintRoad(p, pixelX, pixelY, aggregate, trees.x, colour);
    ${otherBases}
    if (local.x > -60. && local.x < 275. && r.y < 1500.) {
      vec2 taxiPoint = vec2(local.x, r.y);
      float taxi = lineInk(local.x-162., 26., footprint.x) * insideEdge(r.y-1480.,footprint.y);
      float crossLane = lineInk(local.x-83.5, 167., footprint.x)
                      * lineInk(r.y-1300.,26.,footprint.y);
      float apron = lineInk(local.x-187.5,145.,footprint.x) * insideEdge(r.y-520.,footprint.y);
      vec2 corner = junction(taxiPoint,footprint);
      crossLane = max(crossLane,corner.x);
      float service = 0.;
      if (local.x > 180. && local.y < -500. && local.y > -650.)
        service = max(${slabArea(TOWER_PAD)}, ${slabArea(SERVICE_LANE)});
      float hardstand = max(max(taxi, service), max(crossLane, apron));
      float fade = .89 + .18 * grit.r + .14 * detail.g + .09 * basin.g;
      vec3 yellow = vec3(.74,.445,.044) * fade;
      if (hardstand > 0.) {
        // Slight changes in the tone of concrete on either side of a joint.
        vec2 cell = (local - vec2(162., 0.)) / 6. + .5;
        vec2 dist = (fract(cell) - .5) * 6.;
        float joint = max(lineInk(dist.x,.034,footprint.x), lineInk(dist.y,.034,footprint.y));
        float stain = textureLod(grain,(floor(cell)+.5)/256.,0.).g - .5;
        stain *= 1. / (1.+.19*max(footprint.x,footprint.y));
        vec3 slab = vec3(.178,.171,.161) + aggregate + .033*stain + .028*outcrop.x + .026*grit.g;
        vec2 ink = taxiPaint(taxiPoint, footprint, corner.y);
        slab = slab*(1.-ink.x) + vec3(.026)*(ink.x-ink.y) + yellow*ink.y;
        if (abs(taxiPoint.y-1300.) < 15. && abs(taxiPoint.x-98.5) < 5.)
          slab = holdSigns(slab, local, footprint, pixelX, pixelY, fade);
        if (apron>0.) slab = standClearance(slab,taxiPoint,footprint);
        if (service>0.) {
          float parking = lineInk(local.x-192.8, 5.6, footprint.x)
             * lineInk(local.y+608., 15.5, footprint.y)
             * lineInk(mod(local.y+609.5,3.)-1.5,.12,footprint.y);
          slab = mix(slab, vec3(.51), parking);
        }
        colour = mix(colour, slab * (1.-.46*joint), hardstand);
      }
      float rw = ${BASE.halfWidth}.;
      float runway = lineInk(local.x, 2.*(rw+6.), footprint.x)
                   * insideEdge(-inward, footprint.y);
      if (runway > 0.) {
        // Directional rubber streaks and narrow paving joins carry through
        // the white paint. Keep the mineral grain achromatic at ground level.
        vec2 streak = field(local * vec2(8.5,.14), 1.).rg;
        vec2 fine = field(local * vec2(26.,.31), 1.).rg;
        float asphalt = .086 + aggregate + .024*field(p,16.).r
                      + .014*streak.g + .012*fine.x;
        float joint = abs(mod(local.x + 7.5, 5.) - 2.5);
        float seam = (1.-smoothstep(0., .014+footprint.x, joint)) * .014/(.014+footprint.x);
        float track = r.x - 3.5 - streak.x*.75 - scrub.z*1.15;
        float trackbed = exp(-track*track*.20);
        float deposits = smoothstep(50.,255.,inward) * (1.-smoothstep(365.,1120.,inward));
        float wear = trackbed * (.13 + deposits*.43) * clamp(.88+streak.x*.46+fine.y*.55, .25, 1.3);
        float shoulder = smoothstep(rw-footprint.x,rw+footprint.x,r.x);
        vec3 surface = vec3(1.,.99,1.01) * (asphalt + .046*shoulder);
        surface = mix(surface, yellow, runwayTurn(taxiPoint, footprint));
        float pigment = .56 + .07*grit.r + .04*detail.g + .065*fine.y;
        if (resolvePaint) {
          // Carry the change in brightness over the worn asphalt in
          // scenery alpha. Extend it into the shoulder for filtering.
          paintDelta = (pigment - asphalt) * (1.-wear) * (1.-.42*seam);
        } else if (r.x <= rw) {
          ${markingCoverage}
          surface = mix(surface, vec3(1.,.985,.924)*pigment, paint);
        }
        colour = mix(colour, surface * (1.-wear) * (1.-.42*seam), runway);
      }
    }
`;
