export type Numbers = Float32Array | Uint32Array | Int32Array | Uint16Array | Int16Array | Uint8Array | Uint8ClampedArray | Int8Array;
export type Attribute = {
    array: Numbers;
    size: number;
    normalized: boolean;
    stride: number;
    offset: number;
    count: number;
};
export type MeshJob = {
    key: number;
    name: string;
    /** The length of one unit in the world. */
    metres: number;
    attributes: Record<string, Attribute | undefined>;
    index: Numbers | undefined;
    start: number;
    count: number;
    /** Three numbers for u and three for v. */
    uv: number[] | undefined;
    flip: boolean;
    /** Set when only the back of the geometry shows. */
    inside: boolean;
    extra: Uint8Array | undefined;
};
/** `bright` says that the vertex colours are a quarter of the real ones, to leave room above 1. */
export type Made = {
    key: number;
    first: number;
    count: number;
    bright: boolean;
};
export type Source = {
    kind: "bitmap";
    bitmap: ImageBitmap;
    flip: boolean;
} | {
    kind: "bytes";
    bytes: Uint8Array;
    width: number;
    height: number;
    channels: number;
} | {
    kind: "bc7";
    bytes: Uint8Array;
    width: number;
    height: number;
};
/** `sources` has one picture, or the occlusion, roughness and metalness pictures that become one of `size`. */
export type TextureJob = {
    key: number;
    sources: (Source | undefined)[];
    size: number;
};
export type ToMaker = {
    kind: "meshes";
    jobs: MeshJob[];
} | {
    kind: "texture";
    job: TextureJob;
};
export type FromMaker = {
    kind: "ready";
} | {
    kind: "pack";
    bytes: Uint8Array;
    meshes: Made[];
} | {
    kind: "picture";
    key: number;
    width: number;
    height: number;
    rgba: Uint8Array;
} | {
    kind: "problem";
    text: string;
};
