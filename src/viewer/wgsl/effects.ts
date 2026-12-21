import { DECK_BOUNDS } from "../../sim/carrier-layout";

const { port, starboard, bow, stern } = DECK_BOUNDS;

export const effectsWgsl = `
fn deflector_shading(material: Material, in: Corner, surface: ptr<function, Surface>) {
    if in.extra.x < 0.5 {
        return;
    }
    let pivot = own_values[material.own_a].xyz;
    let flat = pivot + in.place + vec3f(in.tint.a * 10.0 - 5.0, 0.0, 0.0);
    let uv = vec2f((${port}.0 - flat.x) / ${port - starboard}.0, (flat.z - (${stern}.0)) / ${bow - stern}.0);
    let paint = u32(own_values[material.own_a + 1u].x);
    (*surface).color = read_texture(paint, uv).rgb;
}

fn turbulence(p: vec3f) -> f32 {
    return textureSampleLevel(own_volume_b, volume_sampler, p, 0.0).r;
}

fn throat(ray: vec3f, entry: vec3f, glow: array<vec4f, 2>, t: f32) -> vec3f {
    if ray.z <= 0.12 {
        return vec3f(0.0);
    }
    let liner = glow[0].xyz;
    let depth = glow[0].w;
    let streaks = glow[1].w;
    let slope = ray.xy / ray.z;
    let mouth = entry.xy - entry.z * slope;
    let aperture = 1.0 - smoothstep(0.95, 1.0, length(mouth));
    if aperture == 0.0 {
        return vec3f(0.0);
    }
    let back = mouth + slope * depth;
    let n = turbulence(vec3f(back * 0.41, t * 1.25)) - 0.48;
    var radius = length(back);
    let uv = back / max(0.21, radius) * 0.92 + n * 0.26;
    let streak = turbulence(vec3f(uv, t * 0.43 + 0.14 * radius)) - 0.49;
    let radial = smoothstep(0.10, 0.28, radius);
    radius += n * 0.37;
    let shine = 1.0 - smoothstep(0.53, 1.16, radius);
    let ring = 1.0 - smoothstep(0.0, 0.29, abs(radius - 0.48));
    let reflection = 0.035 * (1.0 - smoothstep(0.82, 3.6, radius));
    var lit = 0.73 + 0.27 * ring + 1.96 * n;
    lit += streaks * mix(-0.68, streak * 3.9, radial);
    return liner * mix(reflection, max(0.16, lit), shine) * aperture;
}

fn haze_at(p: vec3f) -> f32 {
    return (1.0 - smoothstep(0.32, 1.52, length(p.xy))) * (1.0 - smoothstep(2.0, 15.0, -p.z));
}

fn exhaust_shading(material: Material, in: Corner, surface: ptr<function, Surface>) {
    let at = material.own_a;
    let state = own_values[at];
    let power = state.x;
    let t = state.y;
    let glow = array<vec4f, 2>(own_values[at + 1u], own_values[at + 2u]);
    let cells = glow[1].xyz;
    let local = mat4x4f(own_values[at + 3u], own_values[at + 4u], own_values[at + 5u], own_values[at + 6u]);
    let eye = (local * vec4f(view.eye, 1.0)).xyz;
    let entry = in.place;
    let ray = normalize(entry - eye);
    let side = step(vec3f(0.0), ray);
    let far_corner = mix(vec3f(-1.65, -1.65, -15.0), vec3f(1.65, 1.65, 0.0), side);
    let distances = abs(far_corner - entry) / max(abs(ray), vec3f(0.00001));
    let path = min(distances.x, min(distances.y, distances.z));
    (*surface).unlit = true;
    (*surface).cover = 0.0;
    (*surface).alpha = 1.0;
    (*surface).color = vec3f(0.0);
    (*surface).emissive = vec3f(0.0);
    var heat = 0.0;
    for (var i = 0; i < 4; i++) {
        heat += haze_at(entry + (f32(i) + 0.5) * 0.25 * path * ray);
    }
    let swirl = vec3f(in.clip.xy * 0.019, wind().y * 0.49);
    (*surface).bending = min(0.68 + 0.25 * power, heat * 0.25 * path * (0.105 + 0.19 * power));
    (*surface).bend = (vec2f(turbulence(swirl), turbulence(swirl + 0.37)) - 0.5) * 6.4;
    if power < 0.001 {
        return;
    }
    let stride = path / 16.0;
    var p = entry + 0.5 * stride * ray;
    var colour = vec3f(0.0);
    for (var i = 0; i < 16; i++) {
        let z = -p.z;
        let n = turbulence(p * vec3f(0.22, 0.22, 0.086) + vec3f(0.0, 0.0, t * 1.7)) - 0.48;
        let along = z / 12.0;
        let r = length(p.xy) + n * (0.11 + 0.58 * along);
        let fade = 1.0 - smoothstep(0.08, 1.14, along);
        let wave = abs(fract(0.35 * z + 0.13 + n * 0.073) * 2.0 - 1.0);
        let edge = 0.73 + 0.17 * wave - 0.11 * along;
        let plume = 1.0 - smoothstep(edge - 0.23 - along * 0.27, edge + 0.16, r);
        let cell = 1.0 - smoothstep(0.02, 0.34 + 0.33 * along, abs(r - wave * 0.69));
        let veil = 1.0 - smoothstep(0.02, 0.26 + 0.35 * along, abs(r - edge));
        colour += fade * (cells * plume * cell + vec3f(0.033, 0.032, 0.055) * veil + cells * 0.17 * plume) * (1.0 + n * 0.74);
        p += stride * ray;
    }
    let spread = 1.0 - 0.92 * smoothstep(0.697, 1.0, abs(ray.z));
    (*surface).color = power * (throat(ray, entry, glow, t) + colour * (stride * spread));
}

fn deck_shading(material: Material, in: Corner, surface: ptr<function, Surface>) {
    let grit = paint_at(GRAIN, in.place.xz / vec2f(11.2, 18.0)).xy - 0.5;
    (*surface).color *= 1.0 + 0.19 * grit.x;
    (*surface).roughness = clamp((*surface).roughness + 0.24 * grit.y, 0.4, 1.0);
    let panel = own_values[material.own_a];
    if panel.y > 0.0 {
        let p = in.place.xz - panel.xy;
        if abs(p.x) < 6.0 && p.y < 0.0 && p.y > -4.0 {
            let channel = abs(abs(p.x + 1.0 - 2.0 * floor((p.x + 1.0) / 2.0) - 1.0) - 0.32);
            (*surface).gain *= mix(0.32, 0.73, smoothstep(0.10, 0.15, channel));
        }
    }
}

fn lens(rr: f32, core: f32, edge: f32, halo: f32) -> f32 {
    return core * (1.0 - smoothstep(0.01 + edge * 0.0, edge, rr)) + halo * exp(-3.0 * rr);
}

fn field_light(sprite: Sprite) -> Sprite {
    var out = sprite;
    let world = view.eye - sprite.place;
    let axis = sprite.extra.zw;
    let delta = vec3f(dot(world.xz, vec2f(axis.y, -axis.x)), world.y, dot(world.xz, axis));
    let range = max(1.0, length(delta));
    let along = abs(delta.z) / range;
    var fade = smoothstep(0.45, 0.94, along) * (1.0 - smoothstep(5800.0, 9400.0, range));
    var warm = vec3f(1.0, 0.84, 0.58);
    let red = vec3f(1.0, 0.017, 0.001);
    var power = 1.65;
    var diameter = 2.7;
    let lamp = sprite.extra.xy;
    if lamp.x == 1.0 {
        warm = select(red, vec3f(0.05, 1.0, 0.36), delta.z * lamp.y > 0.0);
        power = 2.3;
        diameter = 3.6;
    } else if lamp.x == 2.0 {
        let front = max(1.0, -delta.z);
        let slope = delta.y / front;
        warm = mix(red, vec3f(1.0, 0.97, 0.84), smoothstep(lamp.y - 0.00035, lamp.y + 0.00035, slope));
        fade *= smoothstep(0.0, 50.0, -delta.z) * (1.0 - smoothstep(0.19, 0.25, abs(delta.x) / front));
        power = 6.0;
        diameter = 5.0;
    }
    let size = 490.0 / light.up.w / range;
    out.color = vec4f(warm * power, fade);
    out.size = clamp(diameter + size * 0.55, 1.0, 18.0);
    return out;
}

fn deck_light(sprite: Sprite) -> Sprite {
    var out = sprite;
    let r = distance(sprite.place, view.eye);
    let aid = sprite.extra.x > 0.5;
    let ball = sprite.extra.x > 1.5;
    let rgb = select(sprite.color.rgb, vec3f(1.0, 0.022, 0.003), ball && sprite.extra.y < -1.0);
    let power = select(0.98, 4.0, aid);
    let fade = select(1.0 - smoothstep(420.0, 1900.0, r), 1.0 - smoothstep(1400.0, 2900.0, r), aid);
    out.color = vec4f(rgb * power, fade);
    out.size = clamp(select(2.4, 5.0, aid) + 84.0 / light.up.w / max(1.0, r), 1.0, 16.0);
    return out;
}

fn smoke_trail(sprite: Sprite) -> Sprite {
    var out = sprite;
    let radius = sprite.size * 0.5;
    let toward = dot(sprite.place - view.eye, cross(light.up.xyz, light.right.xyz));
    out.color = vec4f(1.0, 1.0, 1.0, smoothstep(0.24, 1.8, toward / radius));
    return out;
}

fn smoke_trail_color(sprite: Sprite, uv: vec2f) -> vec4f {
    let r2 = dot(uv, uv);
    if r2 > 1.0 {
        return vec4f(0.0);
    }
    let t = sprite.extra.x;
    let heat = sprite.extra.y;
    let p = vec3f(uv * 0.48, sprite.extra.w + t * 0.41);
    let n = turbulence(p);
    let fine = turbulence(p * 2.7);
    let edge = r2 + (0.52 - n) * 0.63 + (0.48 - fine) * 0.32;
    let cloud = 1.0 - smoothstep(0.02, 1.0, edge);
    let opacity = sprite.extra.z * sprite.color.a * cloud * (1.0 - t) * (1.0 - t);
    let flame = heat * (1.0 - smoothstep(0.0, 0.071, t)) * (1.0 - smoothstep(0.01, 0.55, edge));
    var smoke = mix(vec3f(0.67, 0.7, 0.71), vec3f(0.052, 0.043, 0.038), smoothstep(0.0, 0.53, heat));
    smoke *= 0.6 + 0.56 * n + 0.36 * fine + 0.12 * uv.y;
    let fire = mix(vec3f(2.4, 0.25, 0.025), vec3f(5.3, 2.0, 0.27), smoothstep(0.24, 0.84, flame));
    return vec4f(mix(smoke, fire, flame), min(1.0, opacity * (1.0 + flame)));
}
`;
