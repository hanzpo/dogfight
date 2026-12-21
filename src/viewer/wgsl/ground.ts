export const LAND_TEXTURES = ["markings", "designators", "holdLetters", "digits"] as const;

export const groundWgsl = `
const GRAIN = 4u;
const MARKINGS = 0u;
const DESIGNATORS = 1u;
const HOLD_LETTERS = 2u;
const DIGITS = 3u;

fn land_texture(k: u32) -> u32 {
    return u32(own_values[3u][k]);
}

fn paint_grad(k: u32, uv: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
    if k == GRAIN {
        return textureSampleGrad(own_image_a, volume_sampler, uv, dx, dy);
    }
    let edge = min(max(max(abs(dx), abs(dy)), vec2f(0.0005)), vec2f(0.5));
    return read_texture_grad(land_texture(k), clamp(uv, edge, 1.0 - edge), dx, dy);
}

fn paint_at(k: u32, uv: vec2f) -> vec4f {
    if k == GRAIN {
        return textureSample(own_image_a, volume_sampler, uv);
    }
    let edge = min(max(fwidth(uv), vec2f(0.0005)), vec2f(0.5));
    return read_texture(land_texture(k), clamp(uv, edge, 1.0 - edge));
}

fn paint_level0(k: u32, uv: vec2f) -> vec4f {
    return paint_grad(k, uv, vec2f(0.0), vec2f(0.0));
}

fn road_data(i: i32) -> vec4f {
    return own_values[u32(own_values[4].z) + u32(i)];
}

fn field(p: vec2f, metres: f32) -> vec3f {
    return paint_at(GRAIN, p / (256.0 * metres)).rgb - 0.5;
}

struct Ground {
    p: vec2f,
    world: vec3f,
    broad: vec3f,
    basin: vec3f,
    scrub: vec3f,
    outcrop: vec3f,
    trees: vec3f,
    grit: vec3f,
    detail: vec3f,
}
`;
