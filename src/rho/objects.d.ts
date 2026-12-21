import * as T from "three";
import type { Engine } from "./rho.js";
import type { Made, MeshJob } from "./messages.js";
import type { Textures } from "./textures.js";
/** Chooses a shading from the WGSL that the game gave. It is in `userData.rho`, or in `rho` of `onBeforeCompile`. */
export type OwnShading = {
    kind?: number;
    a?: number;
    b?: number;
    /** Light also comes through from the other side. */
    thin?: boolean;
    /** Numbers for `own_values`, four in each group. `own_a` is the first group. */
    values?: Float32Array;
    /** Textures that the shading reads with `read_texture`. Their numbers come after `values`, one in each group. */
    textures?: (T.Texture | null)[];
    /** Four numbers for each point of a `Points` with this material, for `extra` of its sprite. A fifth is its size in metres, in place of pixels, and a sixth its turn. */
    sprite?: (geometry: T.BufferGeometry, index: number) => ArrayLike<number>;
    /** A picture in the place of the emissive one. */
    map?: T.Texture | null;
    /** A picture that isn't a colour, in the place of the occlusion, roughness and metalness. */
    data?: T.Texture | null;
    /** Four bytes for each vertex, for `extra` in the shading. */
    extra?: (geometry: T.BufferGeometry) => Uint8Array;
    /** A number from 0 to 1 for each instance. The shading reads it from `tint.a`. */
    each?: (mesh: T.Mesh, instance: number) => number;
};
export declare const shadingOf: (material: T.Material) => OwnShading | undefined;
/** The groups at the start of `own_values` that hold the game's own numbers for the whole frame. */
export declare const GLOBALS = 64;
/** Places in the list of numbers that the game's shading reads. */
declare class Values {
    used: number;
    free: Map<number, number[]>;
    held: Map<T.Material<T.MaterialEventMap>, {
        first: number;
        values: Float32Array;
    }>;
    engine: Engine;
    constructor(engine: Engine);
    put(material: T.Material, values: Float32Array): number;
    drop(material: T.Material): void;
}
type Standard = T.MeshStandardMaterial & T.MeshBasicMaterial;
export type Worn = {
    index: number;
    frame: number;
    hidden: boolean;
    turn: number;
};
export declare class Materials {
    worn: Map<T.Material<T.MaterialEventMap>, Worn & {
        floats: Float32Array;
        words: Uint32Array;
    }>;
    next: Float32Array<ArrayBuffer>;
    nextWords: Uint32Array<ArrayBuffer>;
    engine: Engine;
    textures: Textures;
    values: Values;
    constructor(engine: Engine, textures: Textures);
    /** Returns nothing while a texture is still on its way. `turn` grows when objects must be set again. */
    wear(material: T.Material, frame: number): Worn | undefined;
    drop(material: T.Material): void;
    describe(material: Standard): boolean;
}
export type Shape = {
    key: number;
    version: number;
    first: number;
    count: number;
    part: number;
    turn: number;
    waits: boolean;
    bright: boolean;
};
/** Geometry that the worker turns into meshes. */
export declare class Shapes {
    byName: Map<string, Shape>;
    byKey: Map<number, Shape>;
    parts: Map<number, {
        shapes: Shape[];
        live: number;
    }>;
    jobs: MeshJob[];
    arriving: {
        part: number;
        meshes: Made[];
    }[];
    next: number;
    engine: Engine;
    constructor(engine: Engine);
    /** Returns the meshes for this part of the geometry, or nothing while they are not on the GPU yet. */
    find(geometry: T.BufferGeometry, start: number, count: number, uv: T.Matrix3 | undefined, flip: boolean, inside: boolean, metres: number, own?: OwnShading): Shape | undefined;
    arrive(bytes: Uint8Array, meshes: Made[]): void;
    /** Puts finished packs to use. Returns whether there were any. */
    settle(): boolean;
    drop(name: string, shape: Shape): void;
    dropped: boolean;
    leave(shape: Shape): void;
    old: number[];
    /** Call this after no object uses the replaced meshes any more. */
    sweep(): void;
}
export declare function versionOf({ index, attributes }: T.BufferGeometry): number;
export {};
