import { airWgsl } from "./air";
import { effectsWgsl } from "./effects";
import { groundWgsl } from "./ground";
import { jetsWgsl } from "./jets";
import { landWgsl } from "./land";
import { pavementWgsl } from "./pavement";

export const KIND = {
  land: 1,
  beach: 2,
  glass: 3,
  paint: 4,
  metal: 5,
  liner: 6,
  exhaust: 7,
  deck: 8,
  deflector: 9,
  paved: 10,
  road: 11,
  airstrip: 12,
  airfield: 13,
} as const;

/** The land kind for ground that this paint of `PAVE_PART` can reach, with roads always. */
export const PAVED_KIND = [KIND.road, KIND.airstrip, KIND.airfield, KIND.paved] as const;

export const SPRITE_KIND = {
  fieldLight: 1,
  deckLight: 2,
  smokeTrail: 3,
  wire: 4,
} as const;

const constants = (prefix: string, kinds: Record<string, number>) =>
  Object.entries(kinds).map(([name, value]) => `const ${prefix}${name.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase()} = ${value}u;`).join("\n");

export const shading = `
${constants("KIND_", KIND)}
${constants("SPRITE_", SPRITE_KIND)}
${groundWgsl}
${airWgsl}
${pavementWgsl}
${landWgsl}
${jetsWgsl}
${effectsWgsl}

fn own_shading(material: Material, in: Corner, front: bool, surface: ptr<function, Surface>) {
    switch material.own {
        case KIND_LAND: {
            land_shading(in, surface, NOT_PAVED);
        }
        case KIND_ROAD: {
            land_shading(in, surface, 0u);
        }
        case KIND_AIRSTRIP: {
            land_shading(in, surface, PAVE_BASES_PART);
        }
        case KIND_AIRFIELD: {
            land_shading(in, surface, PAVE_MAIN_PART);
        }
        case KIND_PAVED, KIND_BEACH: {
            land_shading(in, surface, PAVE_BASES_PART | PAVE_MAIN_PART);
        }
        case KIND_GLASS, KIND_PAINT, KIND_METAL, KIND_LINER: {
            finish_shading(material.own, material, in, surface);
        }
        case KIND_EXHAUST: {
            exhaust_shading(material, in, surface);
        }
        case KIND_DECK: {
            deck_shading(material, in, surface);
        }
        case KIND_DEFLECTOR: {
            deflector_shading(material, in, surface);
        }
        default: {}
    }
}

fn own_alpha(material: Material, in: Corner, alpha: f32) -> f32 {
    if material.own == KIND_BEACH {
        return select(1.0, 0.0, in.world.y < SEA_LEVEL - BEACH);
    }
    return alpha;
}

fn own_sprite(sprite: Sprite) -> Sprite {
    switch sprite.own {
        case SPRITE_FIELD_LIGHT: {
            return field_light(sprite);
        }
        case SPRITE_DECK_LIGHT: {
            return deck_light(sprite);
        }
        case SPRITE_SMOKE_TRAIL: {
            return smoke_trail(sprite);
        }
        case SPRITE_WIRE: {
            var out = sprite;
            let middle = (sprite.place + sprite.end) * 0.5;
            out.color = vec4f(sprite.color.rgb * (vec3f(0.62, 0.7, 0.8) + light.sun * (0.25 * own_sun(middle))), sprite.color.a);
            return out;
        }
        default: {
            return sprite;
        }
    }
}

fn own_sprite_color(sprite: Sprite, uv: vec2f, color: vec4f) -> vec4f {
    let rr = dot(uv, uv);
    switch sprite.own {
        case SPRITE_FIELD_LIGHT: {
            return vec4f(color.rgb, color.a * select(0.84 * (1.0 - smoothstep(0.01, 0.21, rr)) + 0.16 * exp(-3.0 * rr), 0.0, rr > 1.0));
        }
        case SPRITE_DECK_LIGHT: {
            return vec4f(color.rgb, color.a * select(0.85 * (1.0 - smoothstep(0.02, 0.23, rr)) + 0.15 * exp(-3.0 * rr), 0.0, rr > 1.0));
        }
        case SPRITE_SMOKE_TRAIL: {
            return smoke_trail_color(sprite, uv);
        }
        default: {
            return color;
        }
    }
}
`;
