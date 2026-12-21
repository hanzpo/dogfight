import { BEACH_OVERLAP_M } from "../terrain-geometry";
import { TERRAIN_CHUNKS, TERRAIN_CHUNK_SEGMENTS, TERRAIN_EXTENT_M } from "../../sim/terrain";

export const SEABED_SIDE = TERRAIN_CHUNKS * TERRAIN_CHUNK_SEGMENTS + 1;

export const landWgsl = `
const BEACH = ${BEACH_OVERLAP_M};
const SEABED_SIDE = ${SEABED_SIDE};
const EXTENT = ${TERRAIN_EXTENT_M}.0;

fn shoreline(p: vec2f, depth: f32, base: vec3f) -> vec3f {
    let swell = field(p, 91.0).x * 3.0 + field(p + seconds() * 0.6, 14.0).y * 1.6;
    let wave = depth + swell;
    let wet = vec3f(0.255, 0.204, 0.125);
    var wash = mix(wet, vec3f(0.066, 0.225, 0.218), smoothstep(-2.0, 3.0, wave));
    let foam = 1.0 - smoothstep(0.1, 2.1, abs(wave - 1.45));
    wash += vec3f(0.42, 0.47, 0.45) * foam * (0.65 + field(p + seconds() * 0.5, 3.0).b);
    return mix(wash, base, smoothstep(1.5, 8.0, abs(depth)));
}

fn seabed_at(cell: vec2i) -> f32 {
    let bytes = textureLoad(own_image_b, clamp(cell, vec2i(0), vec2i(SEABED_SIDE - 1)), 0);
    return (bytes.r * 255.0 + bytes.g * 65280.0) / 32.0 - 1000.0;
}

fn depth_at(uv: vec2f) -> f32 {
    let n = SEABED_SIDE - 1;
    let grid = clamp(uv, vec2f(0.0), vec2f(1.0)) * f32(n);
    let cell = min(vec2i(grid), vec2i(n - 1));
    let f = grid - vec2f(cell);
    let near_corner = f.x + f.y <= 1.0;
    let a = seabed_at(select(cell + 1, cell, near_corner));
    let b = seabed_at(cell + vec2i(1, 0));
    let c = seabed_at(cell + vec2i(0, 1));
    return a + dot(vec2f(b, c) - a, select(1.0 - f.yx, f, near_corner));
}

fn wash(p: vec2f, water: vec3f) -> vec3f {
    let ship = own_values[1];
    let trail = own_values[2].xy;
    let d = p - ship.xy;
    if dot(ship.zw, ship.zw) < 0.5 || dot(d, d) > 1600000.0 {
        return water;
    }
    let local = vec2f(dot(d, vec2f(ship.z, -ship.w)), dot(d, ship.wz));
    let z = local.y;
    if z > 182.0 || z < -1180.0 {
        return water;
    }
    let astern = max(0.0, -z - 147.0);
    let drift = astern * astern * (trail.x + astern * trail.y);
    let x = abs(local.x - drift);
    let run = max(0.0, 162.0 - z);
    if x > 32.0 + 0.34 * run {
        return water;
    }
    let t = seconds();
    let churn = field(p + t * vec2f(0.34, 0.18), 6.5) * 0.7
        + field(p + t * vec2f(-0.5, 0.4), 1.5) * 0.54
        + field(p + t * 0.15, 0.33) * 0.33;
    let bow = smoothstep(0.0, 115.0, run);
    let beam = min(run * 0.206, 17.4) * (1.0 - 0.30 * smoothstep(242.0, 322.0, run));
    let edge = x - beam + churn.x * (2.3 + 0.032 * astern);
    let flank = (1.0 - smoothstep(0.0, 5.0 + 2.0 * bow, abs(edge))) * (1.0 - smoothstep(0.0, 52.0, astern));
    let behind = smoothstep(-154.0, -138.0, -z) * (1.0 - smoothstep(50.0, 1030.0, astern));
    let mixing = step(-2.0, edge) * (1.0 - smoothstep(0.0, 15.0, edge));
    let ridge = x - 0.28 * run - 1.5 + churn.y * (1.6 + 0.021 * run);
    let bow_wave = (1.0 - smoothstep(0.2, 3.0 + run * 0.03, abs(ridge))) * (1.0 - smoothstep(0.0, 610.0, run));
    let span = 12.0 + astern * 0.044;
    let screws = (1.0 - smoothstep(0.34, 1.25, x / span)) * (0.8 + 0.2 * cos(x * 6.0 / span - 3.14));
    let stern = 1.0 - smoothstep(0.0, 7.0 + 0.051 * astern, abs(x - 14.0 - 0.19 * astern + churn.z * (3.0 + 0.045 * astern)));
    var foam = (0.6 * flank + 0.7 * bow_wave + 0.11 * mixing) * smoothstep(-4.0, 6.0, run) * (1.0 - smoothstep(0.0, 75.0, astern))
        + behind * (0.84 * screws + 0.33 * stern);
    foam *= clamp(0.8 + churn.y * 1.35 + churn.z, 0.13, 1.55);
    let shade = (1.0 - smoothstep(beam, beam + 15.0, x)) * smoothstep(0.0, 25.0, run) * (1.0 - smoothstep(0.0, 22.0, astern));
    let froth = mix(vec3f(0.012, 0.18, 0.24), vec3f(0.74, 0.83, 0.82), smoothstep(0.06, 0.84, foam));
    return mix(water * (1.0 - 0.52 * shade), froth, min(1.0, foam * 1.32));
}

/// The colour of the sea where the ray from the eye meets it, before the air.
fn sea(world: vec3f, axial: f32) -> vec3f {
    let p = world.xz;
    let uv = p / EXTENT + 0.5;
    let edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5));
    let depth = depth_at(uv);
    let t = seconds();
    let ripples = field(p + t * vec2f(3.0, 1.0), 19.0).xy
        + field(p * vec2f(0.75, 1.7) - t * 0.7, 5.0).yz
        + field(p + t * 0.45, 0.86).xz;
    let n = normalize(vec3f(0.082 * ripples.x, 1.0, 0.082 * ripples.y));
    let eye = normalize(view.eye - world);
    let sun = light.toward_sun;
    let fresnel = pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 4.0);
    let glint = pow(max(dot(reflect(-sun, n), eye), 0.0), 210.0);
    var water = mix(vec3f(0.005, 0.032, 0.075), vec3f(0.22, 0.42, 0.67), fresnel);
    var shoal = 1.0 - smoothstep(0.0, 55.0, depth);
    shoal *= 1.0 - smoothstep(0.47, 0.50, edge);
    water = mix(water, vec3f(0.014, 0.20, 0.228), shoal * 0.72);
    water += vec3f(1.0, 0.91, 0.74) * glint * 3.2;
    if depth < 8.0 && shoal > 0.0 {
        water = mix(water, shoreline(p, depth, water), shoal);
    }
    return wash(p, water) * daylight(world);
}

fn land_colour(world: vec3f, slope: vec3f, paved: u32, normal: ptr<function, vec3f>) -> vec3f {
    let p = world.xz;
    var g: Ground;
    g.p = p;
    g.world = world;
    g.broad = field(p, 1750.0);
    let warped = p + g.broad.xy * 470.0 + field(p, 265.0).yz * 110.0;
    g.basin = field(warped, 410.0);
    g.scrub = field(warped, 104.0);
    g.outcrop = field(warped, 32.0);
    let canopy = p + field(p, 8.0).xy * 4.0;
    g.trees = field(canopy, 5.0);
    g.grit = field(p, 1.2);
    g.detail = field(p, 0.25);
    let variation = 0.52 * g.basin + 0.28 * g.scrub + 0.15 * g.outcrop + 0.08 * g.trees;
    var n = normalize(slope);
    let grade = 1.0 - n.y;
    let altitude = world.y + variation.r * 390.0 + g.broad.y * 160.0;
    let moisture = g.broad.b + variation.y + 0.22 * g.trees.x - 0.00018 * altitude - n.x * 0.25;
    let forest = smoothstep(-0.07, 0.17, moisture) * (1.0 - smoothstep(1040.0, 1550.0, altitude));
    let earth = mix(vec3f(0.175, 0.132, 0.078), vec3f(0.36, 0.266, 0.144), 0.5 + variation.b);
    let grass = mix(vec3f(0.092, 0.111, 0.048), vec3f(0.215, 0.202, 0.083), 0.54 + variation.x);
    var colour = mix(earth, grass, smoothstep(-0.33, -0.03, moisture));
    colour = mix(colour, vec3f(0.031, 0.053, 0.029) * (1.0 + g.trees.b * 0.9 + g.grit.y * 0.54), forest);
    let rock = smoothstep(0.037, 0.19, grade + 0.12 * variation.x + 0.045 * g.outcrop.z);
    let strata = field(vec2f(dot(p, vec2f(0.8, 0.6)), world.y * 4.0) + g.scrub.xy * 18.0, 37.0).y;
    colour = mix(colour, vec3f(0.22, 0.188, 0.155) * (1.0 + 0.47 * strata + variation.z), rock);
    let snow = smoothstep(1420.0, 1660.0, altitude - grade * 820.0 + 135.0 * g.outcrop.y);
    colour = mix(colour, vec3f(0.74, 0.81, 0.86), snow);
    colour = mix(vec3f(0.49, 0.39, 0.235), colour, smoothstep(2.0, 15.0, world.y + g.scrub.r * 16.0 + g.basin.x * 9.0));
    colour *= 1.0 + 0.37 * variation.y + 0.26 * g.outcrop.r + 0.24 * g.trees.g + 0.36 * g.grit.b + 0.37 * g.detail.y;
    let bump = (0.20 + 0.45 * rock) * (g.scrub.yz + 0.7 * g.outcrop.xy + 0.6 * g.trees.xy + 0.35 * g.grit.xy);
    n = vec3f(n.x + bump.x, n.y, n.z + bump.y);
    if paved != NOT_PAVED {
        colour = pavement(g, colour, paved);
    }
    let ridge = clamp(0.5 + 0.45 * (variation.x + g.outcrop.g + g.grit.b), 0.0, 1.0);
    *normal = normalize(n);
    return colour * mix(0.88, 1.09, ridge);
}

const NOT_PAVED = 0xffffffffu;

fn land_shading(in: Corner, surface: ptr<function, Surface>, paved: u32) {
    var n = vec3f(0.0, 1.0, 0.0);
    let colour = land_colour(in.world, in.normal, paved, &n);
    let sun = light.toward_sun;
    let exposure = daylight(in.world);
    let direct = max(dot(n, sun), 0.0) * sun_reaches(in.world, normalize(in.normal)) * exposure;
    var lit = colour * (vec3f(0.28, 0.34, 0.43) + direct * vec3f(1.21, 1.12, 0.98));
    if in.world.y < SEA_LEVEL + 8.0 {
        lit = shoreline(in.world.xz, SEA_LEVEL - in.world.y, lit / exposure) * exposure;
    }
    (*surface).color = lit;
    (*surface).unlit = true;
}
`;
