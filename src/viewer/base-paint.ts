import * as T from "three";
import { links, touchdownDistance } from "../sim/airfield";
import { AIRBASES, designators, type Airbase } from "../sim/world";

// Block numerals on a 20 by 60 unit cell, as rectangles [x0, y0, x1, y1].
const top = [0, 55, 20, 60], middle = [0, 27.5, 20, 32.5], bottom = [0, 0, 20, 5];
const leftUp = [0, 30, 5, 60], leftDown = [0, 0, 5, 30], rightUp = [15, 30, 20, 60], rightDown = [15, 0, 20, 30];
const left = [0, 0, 5, 60], right = [15, 0, 20, 60];
const NUMERALS = [
  [top, bottom, left, right],
  [[7.5, 0, 12.5, 60], [3, 52, 12.5, 57]],
  [top, rightUp, middle, leftDown, bottom],
  [top, middle, bottom, right],
  [leftUp, middle, right],
  [top, leftUp, middle, rightDown, bottom],
  [top, left, middle, rightDown, bottom],
  [top, right],
  [top, middle, bottom, left, right],
  [top, leftUp, middle, bottom, right],
];

/** Ten numerals side by side, 64 by 192 texels each. */
export function digitAtlas() {
  const w = 640, h = 192;
  const data = new Uint8Array(w * h);
  NUMERALS.forEach((shapes, digit) => {
    for (let row = 0; row < h; row++) for (let col = 0; col < 64; col++) {
      let ink = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const x = (col + (sx + .5) / 4 - 4) / 2.8, y = (row + (sy + .5) / 4 - 6) / 3;
        if (shapes.some(([x0, y0, x1, y1]) => x >= x0! && x <= x1! && y >= y0! && y <= y1!)) ink++;
      }
      data[row * w + digit * 64 + col] = Math.round(ink * 255 / 16);
    }
  });
  const texture = new T.DataTexture(data, w, h, T.RedFormat);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const f = (n: number) => n.toFixed(3);

export const airstripMaterial = `
  uniform sampler2D digits;
  float numerals(vec2 q, vec2 qx, vec2 qy, float hl, vec4 n) {
    float ink = 0.;
    for (int e = 0; e < 2; e++) {
      float s = e == 0 ? 1. : -1.;
      float t = (s * q.y + hl - 48.) / 18.;
      if (t < 0. || t > 1.) continue;
      float r = -s * q.x;
      for (int k = 0; k < 2; k++) {
        float g = (r + 7.25 - float(k) * 8.5) / 6.;
        if (g < 0. || g > 1.) continue;
        float digit = e == 0 ? (k == 0 ? n.x : n.y) : (k == 0 ? n.z : n.w);
        vec2 uv = vec2((digit * 64. + 4. + g * 56.) / 640., (6. + t * 180.) / 192.);
        vec2 scale = vec2(-s * 56. / 6. / 640., s * 180. / 18. / 192.);
        ink = max(ink, textureGrad(digits, uv, qx.xy * scale, qy.xy * scale).r);
      }
    }
    return ink;
  }

  vec3 airstrip(vec3 colour, vec2 q, vec2 qx, vec2 qy, vec2 fp, vec4 size, vec4 apron, vec4 numbers,
                vec4 links, vec4 extra, float aggregate, float tint) {
    float hl = size.x, hw = size.y, taxi = size.z, kind = size.w;
    vec2 a = abs(q);
    vec3 white = vec3(1., .985, .924) * (.56 + 2. * aggregate);
    vec3 yellow = vec3(.74, .445, .044) * (.9 + tint);
    if (kind == 2.) {
      float r = length(q / extra.yz);
      float bed = 1. - smoothstep(.82, 1.12, r);
      colour = mix(colour, vec3(.40, .37, .32) * (1. + 3. * aggregate + .35 * tint), bed);
    }
    float slab = lineInk(q.x - (apron.x + apron.y) * .5, apron.y - apron.x, fp.x)
               * lineInk(q.y - (apron.z + apron.w) * .5, apron.w - apron.z, fp.y);
    float reach = taxi > 0. ? taxi : apron.x;
    float guide = 0.;
    if (taxi > 0.) {
      slab = max(slab, lineInk(q.x - taxi, 23., fp.x) * insideEdge(a.y - hl + 33.5, fp.y));
      guide = lineInk(q.x - taxi, .3, fp.x) * insideEdge(a.y - hl + 45., fp.y);
    }
    for (int i = 0; i < 3; i++) {
      if (float(i) >= links.w) break;
      float c = links[i];
      float lane = lineInk(q.y - c, 23., fp.y) * lineInk(q.x - reach * .5, reach + 1., fp.x);
      slab = max(slab, lane);
      guide = max(guide, lineInk(q.y - c, .3, fp.y) * insideEdge(hw + 6. - q.x, fp.x) * insideEdge(q.x - reach, fp.x));
    }
    if (slab > 0. && kind != 2.) {
      vec3 concrete = vec3(.178, .171, .161) + aggregate + .03 * tint;
      colour = mix(colour, mix(concrete, yellow, guide), slab);
    }
    if (extra.x > 0.) {
      float road = lineInk(q.x, 13., fp.x) * insideEdge(a.y - hl - extra.x, fp.y);
      if (road > 0.) {
        float paint = lineInk(a.x - 5.3, .15, fp.x) + lineInk(q.x, .17, fp.x) * dashes(q.y, 4.5, 12., fp.y);
        vec3 surface = vec3(.099, .096, .093) + aggregate + .02 * tint;
        colour = mix(colour, surface + vec3(.35, .34, .30) * paint, road);
      }
    }
    float strip = lineInk(q.x, 2. * hw + 8., fp.x) * insideEdge(a.y - hl, fp.y);
    if (strip > 0.) {
      float inward = hl - a.y;
      vec3 surface = kind == 2. ? colour * .8
        : vec3(.086 + aggregate + .02 * tint) * (1. + .55 * smoothstep(hw - fp.x, hw + fp.x, a.x));
      float paint = 0.;
      if (a.x <= hw) {
        paint = lineInk(a.x - hw + 1.2, 1., fp.x);
        paint = max(paint, lineInk(q.x, .9, fp.x) * dashes(inward - 80., 30., 50., fp.y) * insideEdge(80. - inward, fp.y));
        if (inward > 6. && inward < 36. && a.x > 1.5 && a.x < hw - 2.5)
          paint = max(paint, lineInk(mod(a.x - 1.5, 3.6) - .9, 1.8, fp.x));
        paint = max(paint, lineInk(inward - 2.5, 1.2, fp.y));
        if (hw >= 20.) paint = max(paint, lineInk(inward - extra.w, 45., fp.y) * lineInk(a.x - hw * .42, 6., fp.x));
        paint = max(paint, numerals(q, qx, qy, hl, numbers));
      }
      colour = mix(colour, mix(surface, kind == 2. ? vec3(.07, .065, .06) : white, paint), strip);
    }
    return colour;
  }
`;

function call(base: Airbase) {
  const reach = Math.hypot(Math.max(base.pad.left, base.pad.right), base.halfLength + (base.road ?? 0)) + 40;
  const [a, b] = designators(base);
  const kind = base.kind === "lakebed" ? 2 : base.kind === "highway" ? 1 : 0;
  const l = links(base);
  const { u0, u1, v0, v1 } = base.apron;
  return `
    {
      vec2 d = p - vec2(${f(base.x)}, ${f(base.z)});
      if (abs(d.x) < ${f(reach)} && abs(d.y) < ${f(reach)}) {
        vec2 au = vec2(${f(base.cos)}, ${f(-base.sin)}), av = vec2(${f(base.sin)}, ${f(base.cos)});
        vec2 q = vec2(dot(d, au), dot(d, av));
        vec2 qx = vec2(dot(dFdx(p), au), dot(dFdx(p), av)), qy = vec2(dot(dFdy(p), au), dot(dFdy(p), av));
        vec2 fp = max(abs(qx) + abs(qy), vec2(.002));
        colour = airstrip(colour, q, qx, qy, fp,
          vec4(${f(base.halfLength)}, ${f(base.halfWidth)}, ${f(base.taxiway)}, ${kind}.),
          vec4(${f(u0)}, ${f(u1)}, ${f(v0)}, ${f(v1)}),
          vec4(${a[0]}., ${a[1]}., ${b[0]}., ${b[1]}.),
          vec4(${f(l[0] ?? 0)}, ${f(l[1] ?? 0)}, ${f(l[2] ?? 0)}, ${l.length}.),
          vec4(${f(base.road ?? 0)}, ${f(base.pad.left)}, ${f(base.pad.length)}, ${f(touchdownDistance(base))}),
          .013 * grit.r + .015 * detail.g, .18 * grit.r + .14 * detail.g + .09 * basin.g - .2);
      }
    }`;
}

/** Paint every base apart from the main field, which keeps its own detailed material. */
export const otherBases = AIRBASES.filter(b => b.kind !== "main").map(call).join("");
