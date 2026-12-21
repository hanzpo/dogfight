import { BASE, RAMP, SERVICE_LANE, TOWER_PAD, links, touchdownDistance } from "../../sim/airfield";
import { ROAD_GRID } from "../../sim/roads";
import { AIRBASES, designators, type Airbase } from "../../sim/world";
import { NUMBER_CENTRE_M, NUMBER_TILE_M } from "../runway-paint";

const n = (v: number) => Number.isInteger(v) ? `${v}.0` : `${v}`;
const f = (v: number) => v.toFixed(3);


function slabArea({ x, z, w, d }: { x: number, z: number, w: number, d: number }) {
  return `pave_line_ink(local.x - (${n(x)}), ${n(w)}, footprint.x) * pave_line_ink(local.y - (${n(z)}), ${n(d)}, footprint.y)`;
}

export const MAIN_PAVEMENT = { left: -60, right: 275, along: 1500 } as const;

export function baseReach(base: Airbase) {
  return Math.hypot(Math.max(base.pad.left, base.pad.right), base.halfLength + (base.road ?? 0)) + 40;
}

function entry(base: Airbase) {
  const reach = baseReach(base);
  const [a, b] = designators(base);
  const kind = base.kind === "lakebed" ? 2 : base.kind === "highway" ? 1 : 0;
  const l = links(base);
  const { u0, u1, v0, v1 } = base.apron;
  return `    PaveBase(vec4f(${f(base.x)}, ${f(base.z)}, ${f(base.cos)}, ${f(base.sin)}), ${f(reach)},
        vec4f(${f(base.halfLength)}, ${f(base.halfWidth)}, ${f(base.taxiway)}, ${kind}.0),
        vec4f(${f(u0)}, ${f(u1)}, ${f(v0)}, ${f(v1)}),
        vec4f(${a[0]}.0, ${a[1]}.0, ${b[0]}.0, ${b[1]}.0),
        vec4f(${f(l[0] ?? 0)}, ${f(l[1] ?? 0)}, ${f(l[2] ?? 0)}, ${l.length}.0),
        vec4f(${f(base.road ?? 0)}, ${f(base.pad.left)}, ${f(base.pad.length)}, ${f(touchdownDistance(base))}))`;
}

const others = AIRBASES.filter(b => b.kind !== "main");
const otherBases = `
    var near = -1;
    for (var i = 0; i < ${others.length}; i++) {
        let d = p - PAVE_BASES[i].place.xy;
        if (abs(d.x) < PAVE_BASES[i].reach && abs(d.y) < PAVE_BASES[i].reach) {
            near = i;
        }
    }
    if (near >= 0) {
        let base = PAVE_BASES[near];
        let d = p - base.place.xy;
        let au = vec2f(base.place.z, -base.place.w);
        let av = vec2f(base.place.w, base.place.z);
        let q = vec2f(dot(d, au), dot(d, av));
        let qx = vec2f(dot(dpdx(p), au), dot(dpdx(p), av));
        let qy = vec2f(dot(dpdy(p), au), dot(dpdy(p), av));
        let fp = max(abs(qx) + abs(qy), vec2f(0.002));
        painted = pave_airstrip(painted, q, qx, qy, fp, base.size, base.apron, base.numbers, base.links, base.extra,
            0.013 * grit.r + 0.015 * detail.g, 0.18 * grit.r + 0.14 * detail.g + 0.09 * basin.g - 0.2);
    }`;

export const PAVE_PART = { bases: 1, main: 2 } as const;

export const pavementWgsl = `
const PAVE_BASES_PART = ${PAVE_PART.bases}u;
const PAVE_MAIN_PART = ${PAVE_PART.main}u;
struct PaveBase {
    place: vec4f,
    reach: f32,
    size: vec4f,
    apron: vec4f,
    numbers: vec4f,
    links: vec4f,
    extra: vec4f,
}

const PAVE_BASES = array<PaveBase, ${others.length}>(
${others.map(entry).join(",\n")}
);
fn pave_mod(a: f32, b: f32) -> f32 {
    return a - b * floor(a / b);
}

fn pave_line_ink(at: f32, width: f32, pixel: f32) -> f32 {
    return clamp(min(width, (width + pixel) * 0.5 - abs(at)) / pixel, 0.0, 1.0);
}

fn pave_inside_edge(d: f32, pixel: f32) -> f32 {
    return clamp(0.5 - d / pixel, 0.0, 1.0);
}

fn pave_dashes(along: f32, length_on: f32, period: f32, pixel: f32) -> f32 {
    let ends = (along + vec2f(-0.5, 0.5) * pixel) / period;
    let ink = floor(ends) * length_on + min(fract(ends) * period, vec2f(length_on));
    return clamp((ink.y - ink.x) / pixel, 0.0, 1.0);
}

fn pave_bend(delta: vec2f, radius: f32, pixel: vec2f) -> f32 {
    let d = length(delta);
    let span = dot(abs(delta), pixel) / max(0.01, d);
    return pave_line_ink(d - radius, 0.30, max(0.002, span));
}

fn pave_guide(d: f32, pixel: f32) -> vec2f {
    return vec2f(pave_line_ink(d, 0.60, pixel), pave_line_ink(d, 0.30, pixel));
}

fn pave_stand_offset(t: f32) -> f32 {
    return ${n(RAMP.x - 162)} * (1.0 - smoothstep(0.0, 1.0, t));
}

fn pave_junction(at: vec2f, pixel: vec2f) -> vec2f {
    let along = 29.0 - abs(at.y - 1300.0);
    if (along <= 0.0 || at.x < 42.0 || at.x > 155.0) {
        return vec2f(0.0);
    }
    let delta = vec2f(at.x - clamp(at.x, 60.0, 133.0), along);
    let r = length(delta);
    let span = max(0.002, dot(abs(delta), pixel) / max(0.001, r));
    let pair = pave_line_ink(r - 16.35, 0.15, span) + pave_line_ink(r - 16.65, 0.15, span);
    return vec2f(pave_inside_edge(16.0 - r, span), pair);
}

fn pave_taxi_paint(at: vec2f, pixel: vec2f, border: f32) -> vec2f {
    let lateral = at.x - 162.0;
    let exit_lane = abs(at.y - 1300.0);
    var ink = pave_guide(lateral, pixel.x);
    let edge = abs(lateral) - 12.5;
    var pair = pave_line_ink(edge - 0.15, 0.15, pixel.x) + pave_line_ink(edge + 0.15, 0.15, pixel.x);
    if (at.y < 520.0) {
        pair *= pave_dashes(at.y, 4.5, 12.0, pixel.y);
    }
    if (lateral < 0.0 && exit_lane < 29.0) {
        pair = border;
    }
    let stand = at.y - ${n(RAMP.z)};
    if (lateral > -1.0 && stand > -14.0 && stand < ${n(RAMP.straight + RAMP.turn)}) {
        let t = max(0.0, (stand - ${n(RAMP.straight)}) / ${n(RAMP.turn)});
        let slope = ${n(6 * (RAMP.x - 162))} * t * (1.0 - t) / ${n(RAMP.turn)};
        let normal = inverseSqrt(1.0 + slope * slope);
        let centre = lateral - pave_stand_offset(t);
        let spread = pixel.x + slope * pixel.y;
        let extent = pave_inside_edge(-stand - 11.0, pixel.y);
        ink = max(ink, extent * pave_guide(centre * normal, spread * normal));
        if (lateral > 0.0 && abs(centre) < 1.5) {
            pair = 0.0;
        }
    }
    ink = max(ink, vec2f(pair));
    if (exit_lane < 46.0 && lateral <= 0.0) {
        if (at.x >= 133.0 && exit_lane < 29.0) {
            let delta = vec2f(at.x - 133.0, exit_lane - 29.0);
            ink = max(ink, pave_guide(length(delta) - 29.0, max(0.002, dot(abs(delta) / 29.0, pixel))));
        }
        if (at.x <= 133.0 && abs(at.x - 94.0) > 1.4) {
            ink = max(ink, pave_guide(exit_lane, pixel.y));
            if (at.x > 94.0) {
                let dash = pave_dashes(at.x - 95.4, 3.0, 4.0, pixel.x);
                ink = max(ink, dash * vec2f(pave_line_ink(exit_lane - 0.435, 0.44, pixel.y),
                                            pave_line_ink(exit_lane - 0.435, 0.15, pixel.y)));
            }
        }
        if (lateral < -12.5) {
            let x = abs(at.x - 94.0);
            var bars = pave_line_ink(x - 0.3, 0.3, pixel.x) + pave_line_ink(x - 0.9, 0.3, pixel.x);
            if (at.x < 94.0) {
                bars *= pave_dashes(exit_lane + 0.45, 0.9, 1.8, pixel.y);
            }
            ink = max(ink, vec2f(pave_line_ink(x, 2.74, pixel.x), bars));
        }
    }
    return min(ink, vec2f(1.0));
}

fn pave_stand_clearance(base: vec3f, at: vec2f, pixel: vec2f) -> vec3f {
    let d = abs(at - vec2f(${n(RAMP.x)}, ${n(RAMP.z)}));
    let tail = pave_line_ink(at.y - ${n(RAMP.z - 13)}, 0.16, pixel.y) * pave_line_ink(d.x, 20.0, pixel.x);
    let side = pave_line_ink(d.x - 10.0, 0.16, pixel.x) * pave_line_ink(d.y, 26.0, pixel.y);
    return mix(base, vec3f(0.605, 0.596, 0.556), max(tail, side));
}

fn pave_hold_signs(base: vec3f, local: vec2f, pixel: vec2f, dx: vec2f, dy: vec2f, fade: f32) -> vec3f {
    let across = local.y - sign(local.y) * 1300.0;
    let offset = vec2f(across - sign(across) * 6.48, local.x - 98.5);
    let size = vec2f(9.48, 4.14);
    let bed = pave_line_ink(offset.x, size.x + 0.62, pixel.y) * pave_line_ink(offset.y, size.y + 0.62, pixel.x);
    if (bed <= 0.0) {
        return base;
    }
    let panel = pave_line_ink(offset.x, size.x, pixel.y) * pave_line_ink(offset.y, size.y, pixel.x);
    let label = paint_grad(HOLD_LETTERS, 0.5 - offset / size, -dx.yx / size, -dy.yx / size).r;
    let red = mix(vec3f(0.40, 0.026, 0.022), vec3f(0.74, 0.72, 0.665), label);
    return base * (1.0 - bed) + vec3f(0.036) * (bed - panel) + fade * red * panel;
}

fn pave_runway_turn(at: vec2f, pixel: vec2f) -> f32 {
    if (at.x < 0.0 || at.y > 1302.0 || at.y < 1220.0) {
        return 0.0;
    }
    if (at.y < 1262.0) {
        return pave_line_ink(at.x - 1.7, 0.30, pixel.x);
    }
    if (at.x > 39.7) {
        return pave_line_ink(at.y - 1300.0, 0.30, pixel.y);
    }
    if (at.y > 1288.0 && abs(pave_mod(at.x, 4.0) - 2.0) < 1.24 && at.x > 12.0 && at.x < 24.0) {
        return 0.0;
    }
    return pave_bend(at - vec2f(39.7, 1262.0), 38.0, pixel);
}

fn pave_road_texel(cell: vec2i) -> vec4f {
    return road_data(cell.x + cell.y * ${ROAD_GRID.side});
}

fn pave_road_data(i: i32) -> vec4f {
    return road_data(i);
}

fn pave_paint_road(p: vec2f, pixel_x: vec2f, pixel_y: vec2f, aggregate: f32, wear: f32, colour: ptr<function, vec3f>) -> f32 {
    let location = (p - vec2f(${n(ROAD_GRID.x)}, ${n(ROAD_GRID.z)})) / ${n(ROAD_GRID.spacing)};
    if (any(location < vec2f(0.0)) || any(location >= vec2f(${n(ROAD_GRID.side)}))) {
        return 0.0;
    }
    let span = vec2i(pave_road_texel(vec2i(location)).xy);
    if (span.y == 0) {
        return 0.0;
    }
    var edge = ${n(ROAD_GRID.margin)};
    var along = 0.0;
    var half_width = 0.0;
    var tangent = vec2f(0.0, 1.0);
    for (var j = 0; j < span.y; j++) {
        let line = pave_road_data(span.x + j * 2);
        let info = pave_road_data(span.x + j * 2 + 1).xyz;
        let d = p - line.xy;
        let u = clamp(dot(d, line.zw), 0.0, info.x);
        let border = length(d - u * line.zw) - info.z;
        if (border < edge) {
            edge = border;
            tangent = line.zw;
            along = u + info.y;
            half_width = info.z;
        }
    }
    if (edge > 17.0) {
        return 0.0;
    }
    let normal = vec2f(-tangent.y, tangent.x);
    let across = max(0.01, abs(dot(pixel_x, normal)) + abs(dot(pixel_y, normal)));
    let length_px = max(0.01, abs(dot(pixel_x, tangent)) + abs(dot(pixel_y, tangent)));
    let road = edge + half_width;
    let seal = pave_line_ink(road, 2.0 * half_width, across);
    let fade = 1.0 - smoothstep(9.0, 30.0, across);
    let shoulder = pave_line_ink(road, 2.0 * half_width + 3.6, across);
    let dust = 0.59 + wear * 0.17;
    *colour = mix(*colour, vec3f(0.22, 0.188, 0.139) + aggregate, dust * shoulder * fade);

    var paint = 0.0;
    if (half_width > 5.0) {
        paint = pave_line_ink(edge + 1.3, 0.14, across) +
            pave_line_ink(road, 0.17, across) * pave_dashes(along, 4.5, 12.0, length_px);
    }
    let tracks = pave_line_ink(abs(road - 2.35) - 0.79, 0.54, across);
    let margin = smoothstep(-1.7, 0.6, edge + wear * 0.45);
    let surface = vec3f(0.099, 0.096, 0.093) + aggregate + 0.019 * wear + 0.027 * margin - 0.013 * tracks;
    *colour = mix(*colour, surface + vec3f(0.35, 0.34, 0.30) * paint, seal * fade);
    return seal;
}

fn pave_numerals(q: vec2f, qx: vec2f, qy: vec2f, hl: f32, n: vec4f) -> f32 {
    var ink = 0.0;
    for (var e = 0; e < 2; e++) {
        let s = select(-1.0, 1.0, e == 0);
        let t = (s * q.y + hl - 48.0) / 18.0;
        if (t < 0.0 || t > 1.0) {
            continue;
        }
        let r = -s * q.x;
        for (var k = 0; k < 2; k++) {
            let g = (r + 7.25 - f32(k) * 8.5) / 6.0;
            if (g < 0.0 || g > 1.0) {
                continue;
            }
            var digit = select(n.w, n.z, k == 0);
            if (e == 0) {
                digit = select(n.y, n.x, k == 0);
            }
            let uv = vec2f((digit * 64.0 + 4.0 + g * 56.0) / 640.0, (6.0 + t * 180.0) / 192.0);
            let scale = vec2f(-s * 56.0 / 6.0 / 640.0, s * 180.0 / 18.0 / 192.0);
            ink = max(ink, paint_grad(DIGITS, uv, qx.xy * scale, qy.xy * scale).r);
        }
    }
    return ink;
}

fn pave_airstrip(base_colour: vec3f, q: vec2f, qx: vec2f, qy: vec2f, fp: vec2f, size: vec4f, apron: vec4f, numbers: vec4f,
                 links: vec4f, extra: vec4f, aggregate: f32, tint: f32) -> vec3f {
    var colour = base_colour;
    let hl = size.x;
    let hw = size.y;
    let taxi = size.z;
    let kind = size.w;
    let a = abs(q);
    let white = vec3f(1.0, 0.985, 0.924) * (0.56 + 2.0 * aggregate);
    let yellow = vec3f(0.74, 0.445, 0.044) * (0.9 + tint);
    if (kind == 2.0) {
        let r = length(q / extra.yz);
        let bed = 1.0 - smoothstep(0.82, 1.12, r);
        colour = mix(colour, vec3f(0.40, 0.37, 0.32) * (1.0 + 3.0 * aggregate + 0.35 * tint), bed);
    }
    var slab = pave_line_ink(q.x - (apron.x + apron.y) * 0.5, apron.y - apron.x, fp.x)
             * pave_line_ink(q.y - (apron.z + apron.w) * 0.5, apron.w - apron.z, fp.y);
    let reach = select(apron.x, taxi, taxi > 0.0);
    var guide = 0.0;
    if (taxi > 0.0) {
        slab = max(slab, pave_line_ink(q.x - taxi, 23.0, fp.x) * pave_inside_edge(a.y - hl + 33.5, fp.y));
        guide = pave_line_ink(q.x - taxi, 0.3, fp.x) * pave_inside_edge(a.y - hl + 45.0, fp.y);
    }
    for (var i = 0; i < 3; i++) {
        if (f32(i) >= links.w) {
            break;
        }
        let c = links[i];
        let lane = pave_line_ink(q.y - c, 23.0, fp.y) * pave_line_ink(q.x - reach * 0.5, reach + 1.0, fp.x);
        slab = max(slab, lane);
        guide = max(guide, pave_line_ink(q.y - c, 0.3, fp.y) * pave_inside_edge(hw + 6.0 - q.x, fp.x) * pave_inside_edge(q.x - reach, fp.x));
    }
    if (slab > 0.0 && kind != 2.0) {
        let concrete = vec3f(0.178, 0.171, 0.161) + aggregate + 0.03 * tint;
        colour = mix(colour, mix(concrete, yellow, guide), slab);
    }
    if (extra.x > 0.0) {
        let road = pave_line_ink(q.x, 13.0, fp.x) * pave_inside_edge(a.y - hl - extra.x, fp.y);
        if (road > 0.0) {
            let paint = pave_line_ink(a.x - 5.3, 0.15, fp.x) + pave_line_ink(q.x, 0.17, fp.x) * pave_dashes(q.y, 4.5, 12.0, fp.y);
            let surface = vec3f(0.099, 0.096, 0.093) + aggregate + 0.02 * tint;
            colour = mix(colour, surface + vec3f(0.35, 0.34, 0.30) * paint, road);
        }
    }
    let strip = pave_line_ink(q.x, 2.0 * hw + 8.0, fp.x) * pave_inside_edge(a.y - hl, fp.y);
    if (strip > 0.0) {
        let inward = hl - a.y;
        let surface = select(vec3f(0.086 + aggregate + 0.02 * tint) * (1.0 + 0.55 * smoothstep(hw - fp.x, hw + fp.x, a.x)),
                             colour * 0.8, kind == 2.0);
        var paint = 0.0;
        if (a.x <= hw) {
            paint = pave_line_ink(a.x - hw + 1.2, 1.0, fp.x);
            paint = max(paint, pave_line_ink(q.x, 0.9, fp.x) * pave_dashes(inward - 80.0, 30.0, 50.0, fp.y) * pave_inside_edge(80.0 - inward, fp.y));
            if (inward > 6.0 && inward < 36.0 && a.x > 1.5 && a.x < hw - 2.5) {
                paint = max(paint, pave_line_ink(pave_mod(a.x - 1.5, 3.6) - 0.9, 1.8, fp.x));
            }
            paint = max(paint, pave_line_ink(inward - 2.5, 1.2, fp.y));
            if (hw >= 20.0) {
                paint = max(paint, pave_line_ink(inward - extra.w, 45.0, fp.y) * pave_line_ink(a.x - hw * 0.42, 6.0, fp.x));
            }
            paint = max(paint, pave_numerals(q, qx, qy, hl, numbers));
        }
        colour = mix(colour, mix(surface, select(white, vec3f(0.07, 0.065, 0.06), kind == 2.0), paint), strip);
    }
    return colour;
}

/// Paints the runway, taxiways, apron, roads and the other bases over the natural colour of the ground.
fn pavement(g: Ground, colour: vec3f, parts: u32) -> vec3f {
    let p = g.p;
    let basin = g.basin;
    let scrub = g.scrub;
    let outcrop = g.outcrop;
    let trees = g.trees;
    let grit = g.grit;
    let detail = g.detail;
    var painted = colour;

    let local = p - vec2f(${n(BASE.x)}, ${n(BASE.z)});
    let r = abs(local);
    let inward = ${n(BASE.halfLength)} - r.y;
    let strip = vec2f(local.x / ${n(2 * BASE.halfWidth)} + 0.5, inward / ${n(BASE.halfLength)});
    let along_x = dpdx(strip);
    let along_y = dpdy(strip);
    let glyph = vec2f(local.x * sign(local.y), inward - ${n(NUMBER_CENTRE_M)}) / ${n(NUMBER_TILE_M)};
    let glyph_x = dpdx(glyph) * vec2f(1.0, 0.5);
    let glyph_y = dpdy(glyph) * vec2f(1.0, 0.5);

    let pixel_x = dpdx(local);
    let pixel_y = dpdy(local);
    let footprint = max(abs(pixel_x) + abs(pixel_y), vec2f(0.002));
    let aggregate = 0.013 * grit.r + 0.015 * detail.g;
    _ = pave_paint_road(p, pixel_x, pixel_y, aggregate, trees.x, &painted);
    if (parts & PAVE_BASES_PART) != 0u {
${otherBases}
    }
    if ((parts & PAVE_MAIN_PART) != 0u && local.x > ${n(MAIN_PAVEMENT.left)} && local.x < ${n(MAIN_PAVEMENT.right)} && r.y < ${n(MAIN_PAVEMENT.along)}) {
        let taxi_point = vec2f(local.x, r.y);
        let taxi = pave_line_ink(local.x - 162.0, 26.0, footprint.x) * pave_inside_edge(r.y - 1480.0, footprint.y);
        var cross_lane = pave_line_ink(local.x - 83.5, 167.0, footprint.x)
                       * pave_line_ink(r.y - 1300.0, 26.0, footprint.y);
        let apron = pave_line_ink(local.x - 187.5, 145.0, footprint.x) * pave_inside_edge(r.y - 520.0, footprint.y);
        let corner = pave_junction(taxi_point, footprint);
        cross_lane = max(cross_lane, corner.x);
        var service = 0.0;
        if (local.x > 180.0 && local.y < -500.0 && local.y > -650.0) {
            service = max(${slabArea(TOWER_PAD)}, ${slabArea(SERVICE_LANE)});
        }
        let hardstand = max(max(taxi, service), max(cross_lane, apron));
        let fade = 0.89 + 0.18 * grit.r + 0.14 * detail.g + 0.09 * basin.g;
        let yellow = vec3f(0.74, 0.445, 0.044) * fade;
        if (hardstand > 0.0) {
            let cell = (local - vec2f(162.0, 0.0)) / 6.0 + 0.5;
            let dist = (fract(cell) - 0.5) * 6.0;
            let joint = max(pave_line_ink(dist.x, 0.034, footprint.x), pave_line_ink(dist.y, 0.034, footprint.y));
            var stain = paint_level0(GRAIN, (floor(cell) + 0.5) / 256.0).g - 0.5;
            stain *= 1.0 / (1.0 + 0.19 * max(footprint.x, footprint.y));
            var slab = vec3f(0.178, 0.171, 0.161) + aggregate + 0.033 * stain + 0.028 * outcrop.x + 0.026 * grit.g;
            let ink = pave_taxi_paint(taxi_point, footprint, corner.y);
            slab = slab * (1.0 - ink.x) + vec3f(0.026) * (ink.x - ink.y) + yellow * ink.y;
            if (abs(taxi_point.y - 1300.0) < 15.0 && abs(taxi_point.x - 98.5) < 5.0) {
                slab = pave_hold_signs(slab, local, footprint, pixel_x, pixel_y, fade);
            }
            if (apron > 0.0) {
                slab = pave_stand_clearance(slab, taxi_point, footprint);
            }
            if (service > 0.0) {
                let parking = pave_line_ink(local.x - 192.8, 5.6, footprint.x)
                    * pave_line_ink(local.y + 608.0, 15.5, footprint.y)
                    * pave_line_ink(pave_mod(local.y + 609.5, 3.0) - 1.5, 0.12, footprint.y);
                slab = mix(slab, vec3f(0.51), parking);
            }
            painted = mix(painted, slab * (1.0 - 0.46 * joint), hardstand);
        }
        let rw = ${n(BASE.halfWidth)};
        let runway = pave_line_ink(local.x, 2.0 * (rw + 6.0), footprint.x)
                   * pave_inside_edge(-inward, footprint.y);
        if (runway > 0.0) {
            let streak = field(local * vec2f(8.5, 0.14), 1.0).xy;
            let fine = field(local * vec2f(26.0, 0.31), 1.0).xy;
            let asphalt = 0.086 + aggregate + 0.024 * field(p, 16.0).r
                        + 0.014 * streak.y + 0.012 * fine.x;
            let joint = abs(pave_mod(local.x + 7.5, 5.0) - 2.5);
            let seam = (1.0 - smoothstep(0.0, 0.014 + footprint.x, joint)) * 0.014 / (0.014 + footprint.x);
            let track = r.x - 3.5 - streak.x * 0.75 - scrub.z * 1.15;
            let trackbed = exp(-track * track * 0.20);
            let deposits = smoothstep(50.0, 255.0, inward) * (1.0 - smoothstep(365.0, 1120.0, inward));
            let wear = trackbed * (0.13 + deposits * 0.43) * clamp(0.88 + streak.x * 0.46 + fine.y * 0.55, 0.25, 1.3);
            let shoulder = smoothstep(rw - footprint.x, rw + footprint.x, r.x);
            var surface = vec3f(1.0, 0.99, 1.01) * (asphalt + 0.046 * shoulder);
            surface = mix(surface, yellow, pave_runway_turn(taxi_point, footprint));
            let pigment = 0.56 + 0.07 * grit.r + 0.04 * detail.g + 0.065 * fine.y;
            if (r.x <= rw) {
                var paint = paint_grad(MARKINGS, strip, along_x, along_y).r;
                if (max(abs(glyph.x), abs(glyph.y)) < 0.5) {
                    let uv = vec2f(glyph.x + 0.5, glyph.y * 0.5 + select(0.25, 0.75, local.y < 0.0));
                    paint = max(paint, paint_grad(DESIGNATORS, uv, glyph_x, glyph_y).r);
                }
                surface = mix(surface, vec3f(1.0, 0.985, 0.924) * pigment, paint);
            }
            painted = mix(painted, surface * (1.0 - wear) * (1.0 - 0.42 * seam), runway);
        }
    }
    return painted;
}
`;
