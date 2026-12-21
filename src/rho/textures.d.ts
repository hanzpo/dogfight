import * as T from "three";
import type { Engine } from "./rho.js";
import type { Source, TextureJob } from "./messages.js";
type Entry = {
    key: number;
    id: number;
    wanted: number;
    size: number;
    version: number;
    ready: boolean;
    waits: boolean;
};
type Upload = {
    entry: Entry;
    bytes: Uint8Array;
    mip: number;
    row: number;
    at: number;
};
type Waiting = {
    entry: Entry;
    kind: "bitmap";
    bitmap: ImageBitmap;
    flip: boolean;
} | {
    entry: Entry;
    kind: "texels";
    width: number;
    height: number;
    rgba: Uint8Array;
};
/** The format, width, height and layer count of each shelf, for the engine. */
export declare function shelves(counts: Record<number, [plain: number, srgb: number]>): Uint32Array;
export declare class Textures {
    entries: Map<string, Entry>;
    byKey: Map<number, Entry>;
    live: Set<number>;
    uploads: Upload[];
    /** Pictures that the GPU fits, mips and packs, one after another. */
    pictures: Waiting[];
    next: number;
    engine: Engine;
    send: (job: TextureJob, transfer: Transferable[]) => void;
    missing: (what: string) => void;
    constructor(engine: Engine, send: Textures["send"], missing: Textures["missing"]);
    /** Returns the texture number, `NONE` without a texture, or nothing while it is not on the GPU yet. */
    find(maps: (T.Texture | null | undefined)[], srgb: boolean): number | undefined;
    start(name: string, old: Entry | undefined, maps: (T.Texture | null | undefined)[], version: number, srgb: boolean): Entry | undefined;
    /** Takes a smaller texture when the shelf for this size is full. */
    claim(size: number, srgb: boolean): {
        id: number;
        size: number;
    } | undefined;
    free(entry: Entry): void;
    drop(name: string, entry: Entry): void;
    read(entry: Entry, maps: (T.Texture | null | undefined)[]): Promise<void>;
    source(map: T.Texture): Promise<Source | undefined>;
    arrive(key: number, bytes: Uint8Array): void;
    picture(key: number, width: number, height: number, rgba: Uint8Array): void;
    /** Sends about this many bytes to the GPU. Returns whether a texture became ready. */
    step(budget: number): boolean;
}
export {};
