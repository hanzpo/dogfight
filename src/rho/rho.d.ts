/* tslint:disable */
/* eslint-disable */

export class Engine {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A material is the 20 numbers of `rho_asset::Material`.
     */
    add_material(words: Uint32Array | number[]): number;
    /**
     * Returns the place of the first object. The others follow it.
     */
    add_objects(words: Uint32Array | number[]): number;
    /**
     * Takes the four format, width, height and mip numbers, and returns a texture number.
     */
    add_texture(format: number, width: number, height: number): number;
    /**
     * Place, forward, up, vertical field of view in radians, and the near distance.
     */
    camera(v: Float32Array | number[]): void;
    /**
     * Clusters, triangles, and what did not fit, in the main view.
     */
    counts(): Uint32Array;
    /**
     * Draws every time. The browser already keeps the line of frames for the GPU short, and a page that leaves
     * pictures out of it stutters where a WebGL page would not.
     */
    draw(): void;
    /**
     * The finished sRGB colour for each entry of the film table, whose inputs come from `film_inputs`.
     */
    film(colors: Float32Array | number[]): void;
    /**
     * The number of the first mesh that a part brought. The others follow it.
     */
    first_mesh(part: number): number;
    /**
     * The texels of `own_image_a` (slot 0) or `own_image_b` (slot 1), with one or four bytes each.
     */
    image(slot: number, width: number, height: number, texels: Uint8Array | number[]): void;
    is_shown(part: number): boolean;
    /**
     * Thirteen numbers for each lamp: its place, reach, colour, decay, direction, and the cosines of its outer and inner angles.
     */
    lamps(v: Float32Array | number[]): void;
    /**
     * Starts to load a pack. `step` sends it to the GPU in pieces.
     */
    load(pack: Uint8Array | number[]): number;
    /**
     * The sun direction and colour, ambient, fog, fog start, exposure, shadow distance, contact shade,
     * bloom, sharpen, grain, four numbers for the game's own shading, the size of the picture of its air, the
     * samples for each pixel, and 1 when see-through surfaces bend what is behind them.
     */
    look(v: Float32Array | number[]): void;
    /**
     * Starts or stops reading back pass times and counts for `passes` and `counts`. Off at the start: it costs
     * the page and the GPU process time each frame.
     */
    measure(on: boolean): void;
    /**
     * Sends a picture to the GPU, which fits it to the BC7 texture `id` and makes its mips. `flip` turns it upside down.
     */
    pack_bitmap(id: number, bitmap: ImageBitmap, flip: boolean): void;
    /**
     * Like `pack_bitmap`, from 4 bytes for each texel, red first.
     */
    pack_texels(id: number, width: number, height: number, rgba: Uint8Array | number[]): void;
    /**
     * One line for each pass: its name, a tab, then milliseconds. The first line is the whole frame.
     */
    passes(): string;
    remove_material(index: number): void;
    remove_objects(first: number, count: number): void;
    remove_texture(id: number): void;
    resize(width: number, height: number): void;
    /**
     * The texels of one of the two boxes of room light, four bytes each.
     */
    room_texels(slot: number, width: number, height: number, depth: number, texels: Uint8Array | number[]): void;
    /**
     * The low corner, weight, size and gain of both boxes.
     */
    rooms(v: Float32Array | number[]): void;
    /**
     * 12 numbers for each bone: the rows of its matrix.
     */
    set_bones(rows: Float32Array | number[]): void;
    /**
     * Returns whether objects that wear it must be set again, because it is drawn in another way now.
     */
    set_material(index: number, words: Uint32Array | number[]): boolean;
    /**
     * Replaces all moving objects. Returns how many did not fit.
     */
    set_moving(words: Uint32Array | number[]): number;
    set_objects(first: number, words: Uint32Array | number[]): void;
    /**
     * Linear light, three numbers for each texel. Row 0 is straight up.
     * `light` lights the scene in place of the sky, and can be empty.
     */
    sky(width: number, height: number, texels: Float32Array | number[], light: Float32Array | number[]): void;
    /**
     * Twenty words for each sprite, as in `Sprite`. Later ones are drawn over earlier ones.
     */
    sprites(words: Uint32Array | number[]): void;
    step(bytes: number): void;
    unload(part: number): void;
    /**
     * Numbers for the game's own shading, four in each group.
     */
    values(first: number, values: Float32Array | number[]): void;
    /**
     * The texels of `own_volume_a` (slot 0) to `own_volume_d` (slot 3), with one or four bytes each.
     */
    volume(slot: number, width: number, height: number, depth: number, texels: Uint8Array | number[]): void;
    write_texture(id: number, mip: number, row: number, bytes: Uint8Array | number[]): void;
}

/**
 * Collects meshes for one pack.
 */
export class Maker {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Adds geometry. A long one becomes several meshes. Returns how many.
     * Lists that are empty are left out, and `colors` and `joints` are never used together.
     */
    add(name: string, metres: number, indices: Uint32Array | number[], positions: Float32Array | number[], normals: Float32Array | number[], uvs: Float32Array | number[], tangents: Float32Array | number[], colors: Uint32Array | number[], joints: Uint8Array | number[], weights: Uint8Array | number[], extra: Uint8Array | number[]): number;
    finish(): Uint8Array;
    meshes(): number;
    constructor();
}

/**
 * The linear colours that the film table covers, three numbers for each entry.
 */
export function film_inputs(): Float32Array;

/**
 * `shelves` has four numbers for each texture size: format, width, height and how many fit.
 * `room` is how many vertices, triangles, clusters, meshes, objects, materials and skin records fit,
 * then the most clusters and triangles in one view, then moving objects and bones.
 */
export function open(canvas: HTMLCanvasElement, shelves: Uint32Array | number[], room: Uint32Array | number[], shading?: string | null): Promise<Engine>;

export function open_bc7(width: number, height: number, blocks: Uint8Array | number[]): Uint8Array;

/**
 * Resizes a picture, mixing colours as light when `srgb` is set.
 */
export function resize(width: number, height: number, rgba: Uint8Array | number[], new_width: number, new_height: number, srgb: boolean): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_engine_free: (a: number, b: number) => void;
    readonly __wbg_maker_free: (a: number, b: number) => void;
    readonly engine_add_material: (a: number, b: number, c: number) => [number, number, number];
    readonly engine_add_objects: (a: number, b: number, c: number) => [number, number, number];
    readonly engine_add_texture: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly engine_camera: (a: number, b: number, c: number) => void;
    readonly engine_counts: (a: number) => [number, number];
    readonly engine_draw: (a: number) => void;
    readonly engine_film: (a: number, b: number, c: number) => void;
    readonly engine_first_mesh: (a: number, b: number) => number;
    readonly engine_image: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly engine_is_shown: (a: number, b: number) => number;
    readonly engine_lamps: (a: number, b: number, c: number) => void;
    readonly engine_load: (a: number, b: number, c: number) => [number, number, number];
    readonly engine_look: (a: number, b: number, c: number) => [number, number];
    readonly engine_measure: (a: number, b: number) => void;
    readonly engine_pack_bitmap: (a: number, b: number, c: any, d: number) => [number, number];
    readonly engine_pack_texels: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly engine_passes: (a: number) => [number, number];
    readonly engine_remove_material: (a: number, b: number) => void;
    readonly engine_remove_objects: (a: number, b: number, c: number) => void;
    readonly engine_remove_texture: (a: number, b: number) => void;
    readonly engine_resize: (a: number, b: number, c: number) => void;
    readonly engine_room_texels: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly engine_rooms: (a: number, b: number, c: number) => void;
    readonly engine_set_bones: (a: number, b: number, c: number) => void;
    readonly engine_set_material: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly engine_set_moving: (a: number, b: number, c: number) => number;
    readonly engine_set_objects: (a: number, b: number, c: number, d: number) => void;
    readonly engine_sky: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly engine_sprites: (a: number, b: number, c: number) => [number, number];
    readonly engine_step: (a: number, b: number) => void;
    readonly engine_unload: (a: number, b: number) => void;
    readonly engine_values: (a: number, b: number, c: number, d: number) => void;
    readonly engine_volume: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly engine_write_texture: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly film_inputs: () => [number, number];
    readonly maker_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number) => number;
    readonly maker_finish: (a: number) => [number, number, number, number];
    readonly maker_meshes: (a: number) => number;
    readonly maker_new: () => number;
    readonly open: (a: any, b: number, c: number, d: number, e: number, f: number, g: number) => any;
    readonly open_bc7: (a: number, b: number, c: number, d: number) => [number, number];
    readonly resize: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly wasm_bindgen_771783d6aba40865___convert__closures_____invoke___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined_______true_: (a: number, b: number, c: any, d: any) => void;
    readonly wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__45: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__46: (a: number, b: number, c: any) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
