import { HIGH, LEVELS, LOW, SIDE } from "../weather";
import { SEA_LEVEL_M } from "../../sim/terrain";

const deck = (d: typeof LOW) => `vec3f(${d.bottom}.0, ${d.top}.0, ${d.period}.0)`;

export const airWgsl = `
const LOW = ${deck(LOW)};
const HIGH = ${deck(HIGH)};
const SEA_LEVEL = ${SEA_LEVEL_M.toFixed(1)};

fn wind() -> vec2f {
    return own_values[0].xy;
}

fn seconds() -> f32 {
    return own_values[0].z;
}

fn thin_air() -> f32 {
    return smoothstep(0.0, 9200.0, view.eye.y);
}

fn horizon_light(ray: vec3f, sun: vec3f, high: f32) -> vec3f {
    let haze = mix(vec3f(0.59, 0.69, 0.81), vec3f(0.405, 0.575, 0.76), high);
    let facing = max(0.0, dot(ray, sun));
    return haze + vec3f(0.27, 0.217, 0.145) * pow(facing, 6.0);
}

fn sky_radiance(ray: vec3f, sun: vec3f, high: f32) -> vec3f {
    let elevation = max(0.0, ray.y);
    let zenith = mix(vec3f(0.016, 0.125, 0.356), vec3f(0.003, 0.048, 0.177), high);
    let depth = exp(-elevation * (4.6 + 5.3 * high) * elevation / (elevation + 0.012));
    return mix(zenith, horizon_light(ray, sun, high), depth);
}

fn air_tint(ray: vec3f, sun: vec3f, high: f32, visibility: f32) -> vec3f {
    return horizon_light(ray, sun, high) * (1.0 - visibility * vec3f(0.58, 0.38, 0.108));
}

fn weather_at(uv: vec3f, upper: bool, lod: f32) -> vec2f {
    let edge = 0.5 * exp2(lod) / ${LEVELS}.0;
    let field = textureSampleLevel(own_volume_a, volume_sampler, vec3f(uv.xy, clamp(uv.z, edge, 1.0 - edge)), lod);
    return select(field.rg, field.ba, upper);
}

fn deck_sun(world: vec3f, xz: vec2f, layer: vec3f, upper: bool) -> f32 {
    if world.y >= layer.y {
        return 1.0;
    }
    let crossing = xz + light.toward_sun.xz / light.toward_sun.y * max(0.0, layer.x - world.y);
    return weather_at(vec3f(crossing / layer.z, (world.y - layer.x) / (layer.y - layer.x)), upper, 0.0).y;
}

fn cloud_sun(world: vec3f) -> f32 {
    let xz = world.xz - wind();
    return deck_sun(world, xz, LOW, false) * deck_sun(world, xz, HIGH, true);
}

fn daylight(world: vec3f) -> f32 {
    return 0.55 + 0.45 * cloud_sun(world);
}

fn own_sun(world: vec3f) -> f32 {
    return 0.1 + 0.9 * cloud_sun(world);
}

fn own_fog(color: vec3f, world: vec3f) -> vec3f {
    let delta = world - view.eye;
    let d = length(delta);
    let ray = delta / max(0.01, d);
    let high = thin_air();
    let thickness = d * (0.000011 - 0.000004 * high) + d * d * 0.00000000037;
    let visibility = exp(-thickness);
    return mix(air_tint(ray, light.toward_sun, high, visibility), color, visibility);
}

fn own_sky(direction: vec3f, sky: vec3f) -> vec3f {
    if direction.y < 0.0 && view.eye.y > SEA_LEVEL {
        let world = view.eye + direction * ((SEA_LEVEL - view.eye.y) / direction.y);
        return own_fog(sea(world, 1e4), world);
    }
    let sun = light.toward_sun;
    let elevation = max(0.0, direction.y);
    let glow = max(dot(direction, sun), 0.0);
    let solar = vec3f(1.0, 0.91, 0.77) * smoothstep(0.0, 0.24, elevation)
        * (0.30 * pow(glow, 13.0) + 0.78 * pow(glow, 480.0) + 9.0 * smoothstep(0.99996, 0.99999, glow));
    return sky_radiance(direction, sun, thin_air()) + solar;
}

struct Clouds {
    light: vec4f,
    near: f32,
    far: f32,
}

fn noise_at(p: vec3f) -> f32 {
    return textureSampleLevel(own_volume_b, volume_sampler, p, 0.0).r;
}

fn march_deck(deck: vec3f, upper: bool, eye: vec3f, ray: vec3f, before: Clouds) -> Clouds {
    var clouds = before;
    let vertical = select(ray.y, select(0.00001, -0.00001, ray.y < 0.0), abs(ray.y) < 0.00001);
    let crossings = (deck.xy - eye.y) / vertical;
    let start = max(0.0, min(crossings.x, crossings.y));
    let end = min(46000.0, max(crossings.x, crossings.y));
    if end <= start || clouds.light.a > 0.99 {
        return clouds;
    }
    let sun = light.toward_sun;
    let scatter = pow(max(dot(ray, sun), 0.0), 8.0);
    let haze_light = horizon_light(ray, sun, thin_air());
    let gain = 0.018;
    let radius = 880.0;
    let shell = floor(log2(1.0 + start / radius) / gain);
    var edge = radius * exp2(shell * gain);
    let ratio = exp2(gain);
    for (var i = 0; i < 332; i++) {
        let near_m = max(start, edge - radius);
        if near_m >= end {
            break;
        }
        edge *= ratio;
        let far_m = min(end, edge - radius);
        let length_m = far_m - near_m;
        let distance = 0.5 * (near_m + far_m);
        let point = eye + ray * distance;
        let level = (point.y - deck.x) / (deck.y - deck.x);
        let moving = vec3f(point.xz - wind(), point.y);
        let lod = min(2.0, log2(max(1.0, length_m * ${SIDE}.0 / (1.85 * deck.z))));
        let mass = weather_at(vec3f(moving.xy / deck.z, level), upper, lod);
        if mass.x < 0.038 {
            continue;
        }
        let detail = 1.0 - smoothstep(160.0, 900.0, length_m);
        var amount = smoothstep(0.12, 0.85, mass.x);
        if detail > 0.0 {
            let roll = noise_at(moving / 2370.0);
            let fold = noise_at(moving / 930.0);
            let wisp = noise_at(moving / 290.0);
            let fine = 1.0 - smoothstep(60.0, 260.0, length_m);
            let erode = mix(roll, mix(fold, wisp, 0.37 * fine + 0.07), 0.71 * detail);
            let shape = smoothstep(0.17, 0.59, mass.x + (erode - 0.537) * 3.45);
            amount = mix(amount, shape * smoothstep(0.04, 0.28, mass.x), detail);
        }
        if amount < 0.006 {
            continue;
        }
        let lit = clamp(mass.y + (mass.x - amount) * 0.14, 0.0, 1.0);
        let ambient = mix(vec3f(0.08, 0.113, 0.154), vec3f(0.19, 0.26, 0.36), level);
        let direct = vec3f(1.32, 1.20, 1.08) * (0.83 + 0.44 * level + scatter * 0.70);
        var colour = ambient + lit * mix(0.15, lit, 0.85) * direct;
        colour = mix(colour, haze_light, 1.0 - exp(-distance * 0.000029));
        let fade = 1.0 - smoothstep(22000.0, 46000.0, distance);
        let alpha = 1.0 - exp(-amount * length_m * select(0.005, 0.0031, upper) * fade);
        let added = (1.0 - clouds.light.a) * alpha;
        if added > 0.002 {
            if clouds.light.a < 0.02 {
                clouds.near = near_m;
            }
            clouds.far = far_m;
        }
        clouds.light += added * vec4f(colour, 1.0);
        if clouds.light.a > 0.99 {
            break;
        }
    }
    return clouds;
}

fn own_air(eye: vec3f, ray: vec3f, pixel: vec2f) -> Air {
    var clouds = Clouds(vec4f(0.0), 0.0, 0.0);
    if ray.y >= 0.0 {
        clouds = march_deck(LOW, false, eye, ray, clouds);
        clouds = march_deck(HIGH, true, eye, ray, clouds);
    } else {
        clouds = march_deck(HIGH, true, eye, ray, clouds);
        clouds = march_deck(LOW, false, eye, ray, clouds);
    }
    return Air(clouds.light, vec2f(clouds.near, max(clouds.far, clouds.near + 1.0)));
}
`;
