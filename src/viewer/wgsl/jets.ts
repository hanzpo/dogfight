export const jetsWgsl = `
fn reflect_deck(colour: vec3f, ray: vec3f, deck: vec3f, upper: bool) -> vec3f {
    var result = colour;
    let vertical = select(ray.y, 0.0001, abs(ray.y) < 0.0001);
    let hits = (deck.xy - view.eye.y) / vertical;
    let near_m = max(0.0, min(hits.x, hits.y));
    let far_m = min(26000.0, max(hits.x, hits.y));
    if far_m <= near_m {
        return result;
    }
    for (var i = 0; i < 2; i++) {
        let distance_m = mix(far_m, near_m, 0.3 + f32(i) * 0.4);
        let p = view.eye + ray * distance_m;
        let level = (p.y - deck.x) / (deck.y - deck.x);
        let lod = clamp(distance_m * 0.00022, 0.2, 2.0);
        let mass = weather_at(vec3f((p.xz - wind()) / deck.z, level), upper, lod);
        let tint = vec3f(0.13, 0.18, 0.25) + vec3f(1.04, 0.98, 0.93) * mass.y * mass.y;
        let opacity = smoothstep(0.035, 0.44, mass.x) * (1.0 - smoothstep(9000.0, 26000.0, distance_m));
        result = mix(result, tint, opacity * min(1.0, (far_m - near_m) * 0.002));
    }
    return result;
}

fn finish_environment(ray: vec3f) -> vec3f {
    let altitude = thin_air();
    let sky = sky_radiance(ray, light.toward_sun, altitude);
    let ground = mix(vec3f(0.062, 0.077, 0.065), vec3f(0.105, 0.16, 0.208), altitude);
    return mix(ground, sky, smoothstep(-0.34, 0.03, ray.y));
}

fn scar(material: Material, place: vec3f, surface: ptr<function, Surface>) -> f32 {
    if material.own_b == 0u {
        return 0.0;
    }
    let site = own_values[material.own_a];
    let cut = place - site.xyz;
    let damage = site.w;
    let scale = 0.16 + 0.71 * sqrt(damage);
    if damage <= 0.0 || dot(cut, cut) >= 12.0 * scale * scale {
        return 0.0;
    }
    let noise_a = textureSample(own_volume_b, volume_sampler, cut * 0.72).r - 0.5;
    let noise_b = textureSample(own_volume_b, volume_sampler, cut * 1.83).r - 0.5;
    var d = cut / scale;
    let ragged = length(d) + 0.32 * noise_a + 0.16 * noise_b;
    let back = max(0.0, -d.z);
    d = vec3f(d.xy + vec2f(noise_a, noise_b) * back * 0.28, d.z + back * 0.72);
    let trail = length(d) + 0.4 * noise_a + 0.14 * noise_b;
    let coverage = smoothstep(0.0, 0.14, damage);
    let charred = coverage * (1.0 - smoothstep(0.13, 0.93, trail));
    let metal = coverage * (1.0 - smoothstep(0.18, 0.24, ragged));
    let hole = coverage * (1.0 - smoothstep(0.11, 0.165, ragged));
    (*surface).color *= mix(vec3f(1.0), vec3f(0.068, 0.047, 0.031), charred);
    (*surface).color = mix((*surface).color, vec3f(0.27, 0.235, 0.20), metal);
    (*surface).color = mix((*surface).color, vec3f(0.004, 0.003, 0.002), hole);
    (*surface).roughness = mix((*surface).roughness, 0.92, charred);
    (*surface).roughness = mix((*surface).roughness, 0.38, metal - hole);
    (*surface).metalness = mix((*surface).metalness, 0.71, metal - hole);
    return charred;
}

fn finish_shading(kind: u32, material: Material, in: Corner, surface: ptr<function, Surface>) {
    let v = normalize(view.eye - in.world);
    let n = (*surface).normal;
    let grazing = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
    let ray = reflect(-v, n);
    if kind == KIND_GLASS {
        (*surface).color *= vec3f(0.43, 0.51, 0.59);
        let upwards = ray.y > 0.0;
        var env = finish_environment(ray);
        env = reflect_deck(env, ray, select(LOW, HIGH, upwards), upwards);
        env = reflect_deck(env, ray, select(HIGH, LOW, upwards), !upwards);
        let coat = sqrt(grazing);
        let gleam = cloud_sun(in.world) * sun_reaches(in.world, n) * pow(max(0.0, dot(ray, light.toward_sun)), 55.0);
        (*surface).emissive += vec3f(0.27, 0.239, 0.19) * gleam + env * (0.23 + coat * 0.65);
        (*surface).alpha = mix(0.58, 0.98, coat);
        (*surface).shine = 0.0;
        return;
    }
    if kind == KIND_LINER {
        (*surface).roughness = 0.81;
        (*surface).occlusion *= 0.32;
        let phase = in.place.z * 83.0;
        let rib = smoothstep(0.46, 0.93, sin(phase)) * (1.0 - smoothstep(1.0, 3.1, fwidth(phase)));
        (*surface).emissive += vec3f(0.011, 0.008, 0.006) * (0.16 + rib);
        return;
    }
    let grain = textureSample(own_volume_b, volume_sampler, in.place * vec3f(0.84, 1.6, 0.105)).r - 0.48;
    (*surface).roughness = clamp((*surface).roughness + grain * 0.31, 0.25, 0.72);
    var shine = (0.056 + 0.30 * grazing) * (1.16 - (*surface).roughness);
    if kind == KIND_METAL {
        let bands = in.place.z * 64.0;
        let width = fwidth(bands);
        let brushing = sin(bands) * 0.045 * (1.0 - smoothstep(1.0, 3.1, width))
            + sin(bands * 3.7) * 0.023 * (1.0 - smoothstep(0.27, 0.84, width));
        let stain = smoothstep(-0.34, 0.21, grain + sin(bands * 0.25) * 0.2 * (1.0 - smoothstep(4.0, 12.0, width)));
        (*surface).color *= mix(vec3f(0.67, 0.79, 0.97), vec3f(1.05, 0.91, 0.77), stain) + brushing;
        (*surface).roughness += 0.13 * stain;
        shine = (0.16 + 0.46 * grazing) * (1.08 - 0.37 * stain);
    } else {
        (*surface).color *= 1.0 + grain * 0.095;
    }
    let charred = scar(material, in.place, surface);
    (*surface).emissive += finish_environment(ray) * shine * in.tint.r * (1.0 - 0.64 * charred);
    (*surface).gain *= 1.0 - 0.64 * charred;
    (*surface).shine = 0.0;
}
`;
