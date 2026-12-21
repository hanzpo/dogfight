// web/three/index.ts
import * as T3 from "three";

// dist/js/rho.js
var Engine = class _Engine {
  static __wrap(ptr) {
    const obj = Object.create(_Engine.prototype);
    obj.__wbg_ptr = ptr;
    EngineFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    EngineFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_engine_free(ptr, 0);
  }
  /**
   * A material is the 20 numbers of `rho_asset::Material`.
   * @param {Uint32Array | number[]} words
   * @returns {number}
   */
  add_material(words) {
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_add_material(this.__wbg_ptr, ptr0, len0);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] >>> 0;
  }
  /**
   * Returns the place of the first object. The others follow it.
   * @param {Uint32Array | number[]} words
   * @returns {number}
   */
  add_objects(words) {
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_add_objects(this.__wbg_ptr, ptr0, len0);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] >>> 0;
  }
  /**
   * Takes the four format, width, height and mip numbers, and returns a texture number.
   * @param {number} format
   * @param {number} width
   * @param {number} height
   * @returns {number}
   */
  add_texture(format, width, height) {
    const ret = wasm.engine_add_texture(this.__wbg_ptr, format, width, height);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] >>> 0;
  }
  /**
   * Place, forward, up, vertical field of view in radians, and the near distance.
   * @param {Float32Array | number[]} v
   */
  camera(v) {
    const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_camera(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * Clusters, triangles, and what did not fit, in the main view.
   * @returns {Uint32Array}
   */
  counts() {
    const ret = wasm.engine_counts(this.__wbg_ptr);
    var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v1;
  }
  /**
   * Draws every time. The browser already keeps the line of frames for the GPU short, and a page that leaves
   * pictures out of it stutters where a WebGL page would not.
   */
  draw() {
    wasm.engine_draw(this.__wbg_ptr);
  }
  /**
   * The finished sRGB colour for each entry of the film table, whose inputs come from `film_inputs`.
   * @param {Float32Array | number[]} colors
   */
  film(colors) {
    const ptr0 = passArrayF32ToWasm0(colors, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_film(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * The number of the first mesh that a part brought. The others follow it.
   * @param {number} part
   * @returns {number}
   */
  first_mesh(part) {
    const ret = wasm.engine_first_mesh(this.__wbg_ptr, part);
    return ret >>> 0;
  }
  /**
   * The texels of `own_image_a` (slot 0) or `own_image_b` (slot 1), with one or four bytes each.
   * @param {number} slot
   * @param {number} width
   * @param {number} height
   * @param {Uint8Array | number[]} texels
   */
  image(slot, width, height, texels) {
    const val2 = +slot;
    const val3 = +width;
    const val4 = +height;
    const ptr0 = passArray8ToWasm0(texels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_image(this.__wbg_ptr, val2, val3, val4, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * @param {number} part
   * @returns {boolean}
   */
  is_shown(part) {
    const ret = wasm.engine_is_shown(this.__wbg_ptr, part);
    return ret !== 0;
  }
  /**
   * Thirteen numbers for each lamp: its place, reach, colour, decay, direction, and the cosines of its outer and inner angles.
   * @param {Float32Array | number[]} v
   */
  lamps(v) {
    const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_lamps(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * Starts to load a pack. `step` sends it to the GPU in pieces.
   * @param {Uint8Array | number[]} pack
   * @returns {number}
   */
  load(pack) {
    const ptr0 = passArray8ToWasm0(pack, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_load(this.__wbg_ptr, ptr0, len0);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] >>> 0;
  }
  /**
   * The sun direction and colour, ambient, fog, fog start, exposure, shadow distance, contact shade,
   * bloom, sharpen, grain, four numbers for the game's own shading, the size of the picture of its air, the
   * samples for each pixel, and 1 when see-through surfaces bend what is behind them.
   * @param {Float32Array | number[]} v
   */
  look(v) {
    const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_look(this.__wbg_ptr, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * Starts or stops reading back pass times and counts for `passes` and `counts`. Off at the start: it costs
   * the page and the GPU process time each frame.
   * @param {boolean} on
   */
  measure(on) {
    wasm.engine_measure(this.__wbg_ptr, on);
  }
  /**
   * Sends a picture to the GPU, which fits it to the BC7 texture `id` and makes its mips. `flip` turns it upside down.
   * @param {number} id
   * @param {ImageBitmap} bitmap
   * @param {boolean} flip
   */
  pack_bitmap(id, bitmap, flip) {
    const ret = wasm.engine_pack_bitmap(this.__wbg_ptr, id, bitmap, flip);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * Like `pack_bitmap`, from 4 bytes for each texel, red first.
   * @param {number} id
   * @param {number} width
   * @param {number} height
   * @param {Uint8Array | number[]} rgba
   */
  pack_texels(id, width, height, rgba) {
    const val2 = +id;
    const val3 = +width;
    const val4 = +height;
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_pack_texels(this.__wbg_ptr, val2, val3, val4, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * One line for each pass: its name, a tab, then milliseconds. The first line is the whole frame.
   * @returns {string}
   */
  passes() {
    let deferred1_0;
    let deferred1_1;
    try {
      const ret = wasm.engine_passes(this.__wbg_ptr);
      deferred1_0 = ret[0];
      deferred1_1 = ret[1];
      return getStringFromWasm0(ret[0], ret[1]);
    } finally {
      wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
  }
  /**
   * @param {number} index
   */
  remove_material(index) {
    wasm.engine_remove_material(this.__wbg_ptr, index);
  }
  /**
   * @param {number} first
   * @param {number} count
   */
  remove_objects(first, count) {
    wasm.engine_remove_objects(this.__wbg_ptr, first, count);
  }
  /**
   * @param {number} id
   */
  remove_texture(id) {
    wasm.engine_remove_texture(this.__wbg_ptr, id);
  }
  /**
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    wasm.engine_resize(this.__wbg_ptr, width, height);
  }
  /**
   * The texels of one of the two boxes of room light, four bytes each.
   * @param {number} slot
   * @param {number} width
   * @param {number} height
   * @param {number} depth
   * @param {Uint8Array | number[]} texels
   */
  room_texels(slot, width, height, depth, texels) {
    const val2 = +slot;
    const val3 = +width;
    const val4 = +height;
    const val5 = +depth;
    const ptr0 = passArray8ToWasm0(texels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_room_texels(this.__wbg_ptr, val2, val3, val4, val5, ptr0, len0);
  }
  /**
   * The low corner, weight, size and gain of both boxes.
   * @param {Float32Array | number[]} v
   */
  rooms(v) {
    const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_rooms(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * 12 numbers for each bone: the rows of its matrix.
   * @param {Float32Array | number[]} rows
   */
  set_bones(rows2) {
    const ptr0 = passArrayF32ToWasm0(rows2, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_set_bones(this.__wbg_ptr, ptr0, len0);
  }
  /**
   * Returns whether objects that wear it must be set again, because it is drawn in another way now.
   * @param {number} index
   * @param {Uint32Array | number[]} words
   * @returns {boolean}
   */
  set_material(index, words) {
    const val2 = +index;
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_set_material(this.__wbg_ptr, val2, ptr0, len0);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] !== 0;
  }
  /**
   * Replaces all moving objects. Returns how many did not fit.
   * @param {Uint32Array | number[]} words
   * @returns {number}
   */
  set_moving(words) {
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_set_moving(this.__wbg_ptr, ptr0, len0);
    return ret >>> 0;
  }
  /**
   * @param {number} first
   * @param {Uint32Array | number[]} words
   */
  set_objects(first, words) {
    const val2 = +first;
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_set_objects(this.__wbg_ptr, val2, ptr0, len0);
  }
  /**
   * Linear light, three numbers for each texel. Row 0 is straight up.
   * `light` lights the scene in place of the sky, and can be empty.
   * @param {number} width
   * @param {number} height
   * @param {Float32Array | number[]} texels
   * @param {Float32Array | number[]} light
   */
  sky(width, height, texels, light) {
    const val3 = +width;
    const val4 = +height;
    let ptr0, len0, ptr1, len1;
    try {
      ptr0 = passArrayF32ToWasm0(texels, wasm.__wbindgen_malloc);
      len0 = WASM_VECTOR_LEN;
      ptr1 = passArrayF32ToWasm0(light, wasm.__wbindgen_malloc);
      len1 = WASM_VECTOR_LEN;
    } catch (e) {
      if (ptr1) {
        wasm.__wbindgen_free(ptr1, len1 * 4, 4);
      }
      if (ptr0) {
        wasm.__wbindgen_free(ptr0, len0 * 4, 4);
      }
      throw e;
    }
    wasm.engine_sky(this.__wbg_ptr, val3, val4, ptr0, len0, ptr1, len1);
  }
  /**
   * Twenty words for each sprite, as in `Sprite`. Later ones are drawn over earlier ones.
   * @param {Uint32Array | number[]} words
   */
  sprites(words) {
    const ptr0 = passArray32ToWasm0(words, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_sprites(this.__wbg_ptr, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * @param {number} bytes
   */
  step(bytes) {
    wasm.engine_step(this.__wbg_ptr, bytes);
  }
  /**
   * @param {number} part
   */
  unload(part) {
    wasm.engine_unload(this.__wbg_ptr, part);
  }
  /**
   * Numbers for the game's own shading, four in each group.
   * @param {number} first
   * @param {Float32Array | number[]} values
   */
  values(first, values) {
    const val2 = +first;
    const ptr0 = passArrayF32ToWasm0(values, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_values(this.__wbg_ptr, val2, ptr0, len0);
  }
  /**
   * The texels of `own_volume_a` (slot 0) to `own_volume_d` (slot 3), with one or four bytes each.
   * @param {number} slot
   * @param {number} width
   * @param {number} height
   * @param {number} depth
   * @param {Uint8Array | number[]} texels
   */
  volume(slot, width, height, depth, texels) {
    const val2 = +slot;
    const val3 = +width;
    const val4 = +height;
    const val5 = +depth;
    const ptr0 = passArray8ToWasm0(texels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.engine_volume(this.__wbg_ptr, val2, val3, val4, val5, ptr0, len0);
    if (ret[1]) {
      throw takeFromExternrefTable0(ret[0]);
    }
  }
  /**
   * @param {number} id
   * @param {number} mip
   * @param {number} row
   * @param {Uint8Array | number[]} bytes
   */
  write_texture(id, mip, row, bytes) {
    const val2 = +id;
    const val3 = +mip;
    const val4 = +row;
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    wasm.engine_write_texture(this.__wbg_ptr, val2, val3, val4, ptr0, len0);
  }
};
if (Symbol.dispose) Engine.prototype[Symbol.dispose] = Engine.prototype.free;
var Maker = class {
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    MakerFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_maker_free(ptr, 0);
  }
  /**
   * Adds geometry. A long one becomes several meshes. Returns how many.
   * Lists that are empty are left out, and `colors` and `joints` are never used together.
   * @param {string} name
   * @param {number} metres
   * @param {Uint32Array | number[]} indices
   * @param {Float32Array | number[]} positions
   * @param {Float32Array | number[]} normals
   * @param {Float32Array | number[]} uvs
   * @param {Float32Array | number[]} tangents
   * @param {Uint32Array | number[]} colors
   * @param {Uint8Array | number[]} joints
   * @param {Uint8Array | number[]} weights
   * @param {Uint8Array | number[]} extra
   * @returns {number}
   */
  add(name, metres, indices, positions, normals, uvs, tangents, colors, joints, weights, extra) {
    const val11 = +metres;
    let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9;
    try {
      ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      len0 = WASM_VECTOR_LEN;
      ptr1 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
      len1 = WASM_VECTOR_LEN;
      ptr2 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
      len2 = WASM_VECTOR_LEN;
      ptr3 = passArrayF32ToWasm0(normals, wasm.__wbindgen_malloc);
      len3 = WASM_VECTOR_LEN;
      ptr4 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
      len4 = WASM_VECTOR_LEN;
      ptr5 = passArrayF32ToWasm0(tangents, wasm.__wbindgen_malloc);
      len5 = WASM_VECTOR_LEN;
      ptr6 = passArray32ToWasm0(colors, wasm.__wbindgen_malloc);
      len6 = WASM_VECTOR_LEN;
      ptr7 = passArray8ToWasm0(joints, wasm.__wbindgen_malloc);
      len7 = WASM_VECTOR_LEN;
      ptr8 = passArray8ToWasm0(weights, wasm.__wbindgen_malloc);
      len8 = WASM_VECTOR_LEN;
      ptr9 = passArray8ToWasm0(extra, wasm.__wbindgen_malloc);
      len9 = WASM_VECTOR_LEN;
    } catch (e) {
      if (ptr9) {
        wasm.__wbindgen_free(ptr9, len9 * 1, 1);
      }
      if (ptr8) {
        wasm.__wbindgen_free(ptr8, len8 * 1, 1);
      }
      if (ptr7) {
        wasm.__wbindgen_free(ptr7, len7 * 1, 1);
      }
      if (ptr6) {
        wasm.__wbindgen_free(ptr6, len6 * 4, 4);
      }
      if (ptr5) {
        wasm.__wbindgen_free(ptr5, len5 * 4, 4);
      }
      if (ptr4) {
        wasm.__wbindgen_free(ptr4, len4 * 4, 4);
      }
      if (ptr3) {
        wasm.__wbindgen_free(ptr3, len3 * 4, 4);
      }
      if (ptr2) {
        wasm.__wbindgen_free(ptr2, len2 * 4, 4);
      }
      if (ptr1) {
        wasm.__wbindgen_free(ptr1, len1 * 4, 4);
      }
      if (ptr0) {
        wasm.__wbindgen_free(ptr0, len0 * 1, 1);
      }
      throw e;
    }
    const ret = wasm.maker_add(this.__wbg_ptr, ptr0, len0, val11, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9);
    return ret >>> 0;
  }
  /**
   * @returns {Uint8Array}
   */
  finish() {
    const ptr = this.__destroy_into_raw();
    const ret = wasm.maker_finish(ptr);
    if (ret[3]) {
      throw takeFromExternrefTable0(ret[2]);
    }
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
  }
  /**
   * @returns {number}
   */
  meshes() {
    const ret = wasm.maker_meshes(this.__wbg_ptr);
    return ret >>> 0;
  }
  constructor() {
    const ret = wasm.maker_new();
    this.__wbg_ptr = ret;
    MakerFinalization.register(this, this.__wbg_ptr, this);
    return this;
  }
};
if (Symbol.dispose) Maker.prototype[Symbol.dispose] = Maker.prototype.free;
function film_inputs() {
  const ret = wasm.film_inputs();
  var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
  wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
  return v1;
}
function open(canvas, shelves2, room, shading) {
  let ptr0, len0, ptr1, len1, ptr2, len2;
  try {
    ptr0 = passArray32ToWasm0(shelves2, wasm.__wbindgen_malloc);
    len0 = WASM_VECTOR_LEN;
    ptr1 = passArray32ToWasm0(room, wasm.__wbindgen_malloc);
    len1 = WASM_VECTOR_LEN;
    ptr2 = isLikeNone(shading) ? 0 : passStringToWasm0(shading, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    len2 = WASM_VECTOR_LEN;
  } catch (e) {
    if (ptr2) {
      wasm.__wbindgen_free(ptr2, len2 * 1, 1);
    }
    if (ptr1) {
      wasm.__wbindgen_free(ptr1, len1 * 4, 4);
    }
    if (ptr0) {
      wasm.__wbindgen_free(ptr0, len0 * 4, 4);
    }
    throw e;
  }
  const ret = wasm.open(canvas, ptr0, len0, ptr1, len1, ptr2, len2);
  return ret;
}
function __wbg_get_imports() {
  const import0 = {
    __proto__: null,
    __wbg_Error_208446807d0d1e30: function(arg0, arg1) {
      const ret = Error(getStringFromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_Window_2eea0e8c11667edf: function(arg0) {
      const ret = arg0.Window;
      return ret;
    },
    __wbg_WorkerGlobalScope_3c7dac1200510f9e: function(arg0) {
      const ret = arg0.WorkerGlobalScope;
      return ret;
    },
    __wbg___wbindgen_debug_string_f249a2a76caa9a55: function(arg0, arg1) {
      const ret = debugString(arg1);
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_is_function_741ff2bb612836f5: function(arg0) {
      const ret = typeof arg0 === "function";
      return ret;
    },
    __wbg___wbindgen_is_null_c22311b1cc228e3a: function(arg0) {
      const ret = arg0 === null;
      return ret;
    },
    __wbg___wbindgen_is_string_fc456fee5d3317de: function(arg0) {
      const ret = typeof arg0 === "string";
      return ret;
    },
    __wbg___wbindgen_is_undefined_be5b34249ff1fc15: function(arg0) {
      const ret = arg0 === void 0;
      return ret;
    },
    __wbg___wbindgen_string_get_7ce8eee7fd327545: function(arg0, arg1) {
      const obj = arg1;
      const ret = typeof obj === "string" ? obj : void 0;
      var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      var len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
      throw new Error(getStringFromWasm0(arg0, arg1));
    },
    __wbg__wbg_cb_unref_09736879a3f67559: function(arg0) {
      arg0._wbg_cb_unref();
    },
    __wbg_beginComputePass_217b869c92423fd3: function(arg0, arg1) {
      const ret = arg0.beginComputePass(arg1);
      return ret;
    },
    __wbg_beginRenderPass_42a259ff4e5eca67: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.beginRenderPass(arg1);
        return ret;
      }, arguments);
    },
    __wbg_call_a410eb4b59ed5965: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.call(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_clearBuffer_1e3222818279d144: function(arg0, arg1, arg2, arg3) {
      arg0.clearBuffer(arg1, arg2, arg3);
    },
    __wbg_clearBuffer_f85355bcc2ac4155: function(arg0, arg1, arg2) {
      arg0.clearBuffer(arg1, arg2);
    },
    __wbg_configure_508f3035b606bb74: function() {
      return handleError(function(arg0, arg1) {
        arg0.configure(arg1);
      }, arguments);
    },
    __wbg_copyBufferToBuffer_058fe5a11db95e39: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4) {
        arg0.copyBufferToBuffer(arg1, arg2, arg3, arg4);
      }, arguments);
    },
    __wbg_copyBufferToBuffer_ab515d9e18aba1b2: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4, arg5) {
        arg0.copyBufferToBuffer(arg1, arg2, arg3, arg4, arg5);
      }, arguments);
    },
    __wbg_copyBufferToTexture_edcc3842b7bff3ee: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        arg0.copyBufferToTexture(arg1, arg2, arg3);
      }, arguments);
    },
    __wbg_copyExternalImageToTexture_31b893b81cb7b8c1: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        arg0.copyExternalImageToTexture(arg1, arg2, arg3);
      }, arguments);
    },
    __wbg_createBindGroupLayout_db62c0c8d59c1362: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createBindGroupLayout(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createBindGroup_e6598a031aa86476: function(arg0, arg1) {
      const ret = arg0.createBindGroup(arg1);
      return ret;
    },
    __wbg_createBuffer_abdff9466d60b4ee: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createBuffer(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createCommandEncoder_2bf53c21b5947b1d: function(arg0, arg1) {
      const ret = arg0.createCommandEncoder(arg1);
      return ret;
    },
    __wbg_createComputePipeline_52bc43fee5ce6adb: function(arg0, arg1) {
      const ret = arg0.createComputePipeline(arg1);
      return ret;
    },
    __wbg_createPipelineLayout_cfa06d2b432b7035: function(arg0, arg1) {
      const ret = arg0.createPipelineLayout(arg1);
      return ret;
    },
    __wbg_createQuerySet_3d61ba92e8c331a8: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createQuerySet(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createRenderPipeline_578e922ae509d0c4: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createRenderPipeline(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createSampler_c47d9e091432ab0a: function(arg0, arg1) {
      const ret = arg0.createSampler(arg1);
      return ret;
    },
    __wbg_createShaderModule_e97d2748d02dfa91: function(arg0, arg1) {
      const ret = arg0.createShaderModule(arg1);
      return ret;
    },
    __wbg_createTexture_5f030a0cccdc8591: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createTexture(arg1);
        return ret;
      }, arguments);
    },
    __wbg_createView_09e0e676463cecea: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.createView(arg1);
        return ret;
      }, arguments);
    },
    __wbg_description_08111d97288c92de: function(arg0, arg1) {
      const ret = arg1.description;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
    },
    __wbg_dispatchWorkgroupsIndirect_2dfce7fcb3169c68: function(arg0, arg1, arg2) {
      arg0.dispatchWorkgroupsIndirect(arg1, arg2);
    },
    __wbg_dispatchWorkgroups_cc6e45e0753d875d: function(arg0, arg1, arg2, arg3) {
      arg0.dispatchWorkgroups(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0);
    },
    __wbg_document_3b5c3071b43e97ee: function(arg0) {
      const ret = arg0.document;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_done_57e08d0be6e30c02: function(arg0) {
      const ret = arg0.done;
      return ret;
    },
    __wbg_drawIndexedIndirect_686d847fc932e172: function(arg0, arg1, arg2) {
      arg0.drawIndexedIndirect(arg1, arg2);
    },
    __wbg_draw_1fec30819b27edeb: function(arg0, arg1, arg2, arg3, arg4) {
      arg0.draw(arg1 >>> 0, arg2 >>> 0, arg3 >>> 0, arg4 >>> 0);
    },
    __wbg_end_aca75d4ac2b04bad: function(arg0) {
      arg0.end();
    },
    __wbg_end_c253c98163862dc7: function(arg0) {
      arg0.end();
    },
    __wbg_engine_new: function(arg0) {
      const ret = Engine.__wrap(arg0);
      return ret;
    },
    __wbg_error_757e9472f8410341: function(arg0, arg1) {
      let deferred0_0;
      let deferred0_1;
      try {
        deferred0_0 = arg0;
        deferred0_1 = arg1;
        console.error(getStringFromWasm0(arg0, arg1));
      } finally {
        wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
      }
    },
    __wbg_features_21b67b9db055df6a: function(arg0) {
      const ret = arg0.features;
      return ret;
    },
    __wbg_features_71b22c9aab169b66: function(arg0) {
      const ret = arg0.features;
      return ret;
    },
    __wbg_finish_19a97d34cce03dd8: function(arg0, arg1) {
      const ret = arg0.finish(arg1);
      return ret;
    },
    __wbg_finish_8642c0ffd4348612: function(arg0) {
      const ret = arg0.finish();
      return ret;
    },
    __wbg_getBindGroupLayout_4b08ca69637ed0b7: function(arg0, arg1) {
      const ret = arg0.getBindGroupLayout(arg1 >>> 0);
      return ret;
    },
    __wbg_getContext_1938edb9a972f63d: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.getContext(getStringFromWasm0(arg1, arg2));
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_getContext_d93f904b714852ae: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.getContext(getStringFromWasm0(arg1, arg2));
        return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
      }, arguments);
    },
    __wbg_getCurrentTexture_9f208d94dd233dd0: function() {
      return handleError(function(arg0) {
        const ret = arg0.getCurrentTexture();
        return ret;
      }, arguments);
    },
    __wbg_getMappedRange_7793601815075041: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.getMappedRange(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_getPreferredCanvasFormat_1de1aae5b9a5e3df: function(arg0) {
      const ret = arg0.getPreferredCanvasFormat();
      return (__wbindgen_enum_GpuTextureFormat.indexOf(ret) + 1 || 102) - 1;
    },
    __wbg_get_0c55869fe53c7d14: function(arg0, arg1) {
      const ret = arg0[arg1 >>> 0];
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_gpu_d3192d6ec3a8dfb0: function(arg0) {
      const ret = arg0.gpu;
      return ret;
    },
    __wbg_height_a587c99454238459: function(arg0) {
      const ret = arg0.height;
      return ret;
    },
    __wbg_height_ac6f1c3f49c13fe2: function(arg0) {
      const ret = arg0.height;
      return ret;
    },
    __wbg_info_332523bd6a02ea1c: function(arg0) {
      const ret = arg0.info;
      return ret;
    },
    __wbg_instanceof_Window_5cf453f5639aa1a2: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Window;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_isFallbackAdapter_6bc5bf5dbbfbb11d: function(arg0) {
      const ret = arg0.isFallbackAdapter;
      return ret;
    },
    __wbg_label_41404e58f675de82: function(arg0, arg1) {
      const ret = arg1.label;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
    },
    __wbg_length_186163212ffe79c3: function(arg0) {
      const ret = arg0.length;
      return ret;
    },
    __wbg_limits_217740ad49b007bc: function(arg0) {
      const ret = arg0.limits;
      return ret;
    },
    __wbg_limits_2a594a4714068364: function(arg0) {
      const ret = arg0.limits;
      return ret;
    },
    __wbg_mapAsync_ce2b6eca2cec92cb: function(arg0, arg1, arg2, arg3) {
      const ret = arg0.mapAsync(arg1 >>> 0, arg2, arg3);
      return ret;
    },
    __wbg_maxBindGroupsPlusVertexBuffers_10dc68261d86255f: function(arg0) {
      const ret = arg0.maxBindGroupsPlusVertexBuffers;
      return ret;
    },
    __wbg_maxBindGroups_5891004bb0ead0d3: function(arg0) {
      const ret = arg0.maxBindGroups;
      return ret;
    },
    __wbg_maxBindingsPerBindGroup_c923a00c206afc1d: function(arg0) {
      const ret = arg0.maxBindingsPerBindGroup;
      return ret;
    },
    __wbg_maxBufferSize_4dc582b84f35b452: function(arg0) {
      const ret = arg0.maxBufferSize;
      return ret;
    },
    __wbg_maxColorAttachmentBytesPerSample_36c5e897e052d205: function(arg0) {
      const ret = arg0.maxColorAttachmentBytesPerSample;
      return ret;
    },
    __wbg_maxColorAttachments_ff23b26e06544226: function(arg0) {
      const ret = arg0.maxColorAttachments;
      return ret;
    },
    __wbg_maxComputeInvocationsPerWorkgroup_18eefb5aa0d4729c: function(arg0) {
      const ret = arg0.maxComputeInvocationsPerWorkgroup;
      return ret;
    },
    __wbg_maxComputeWorkgroupSizeX_1d2702ced49c81ee: function(arg0) {
      const ret = arg0.maxComputeWorkgroupSizeX;
      return ret;
    },
    __wbg_maxComputeWorkgroupSizeY_e69c4a7a3dcf643b: function(arg0) {
      const ret = arg0.maxComputeWorkgroupSizeY;
      return ret;
    },
    __wbg_maxComputeWorkgroupSizeZ_c64537dd6d429659: function(arg0) {
      const ret = arg0.maxComputeWorkgroupSizeZ;
      return ret;
    },
    __wbg_maxComputeWorkgroupStorageSize_a64e2260457552c3: function(arg0) {
      const ret = arg0.maxComputeWorkgroupStorageSize;
      return ret;
    },
    __wbg_maxComputeWorkgroupsPerDimension_cd44fb38897441be: function(arg0) {
      const ret = arg0.maxComputeWorkgroupsPerDimension;
      return ret;
    },
    __wbg_maxDynamicStorageBuffersPerPipelineLayout_0f7a4ebc038d1bd5: function(arg0) {
      const ret = arg0.maxDynamicStorageBuffersPerPipelineLayout;
      return ret;
    },
    __wbg_maxDynamicUniformBuffersPerPipelineLayout_e206396c89eae2bc: function(arg0) {
      const ret = arg0.maxDynamicUniformBuffersPerPipelineLayout;
      return ret;
    },
    __wbg_maxInterStageShaderVariables_acb3b503d423a119: function(arg0) {
      const ret = arg0.maxInterStageShaderVariables;
      return ret;
    },
    __wbg_maxSampledTexturesPerShaderStage_9cad5010c7e6b12c: function(arg0) {
      const ret = arg0.maxSampledTexturesPerShaderStage;
      return ret;
    },
    __wbg_maxSamplersPerShaderStage_d374babc6b0bec10: function(arg0) {
      const ret = arg0.maxSamplersPerShaderStage;
      return ret;
    },
    __wbg_maxStorageBufferBindingSize_de9dac1adf65a8d9: function(arg0) {
      const ret = arg0.maxStorageBufferBindingSize;
      return ret;
    },
    __wbg_maxStorageBuffersInFragmentStage_d6eb21492a980305: function(arg0) {
      const ret = arg0.maxStorageBuffersInFragmentStage;
      return ret;
    },
    __wbg_maxStorageBuffersInVertexStage_64158125beb817cb: function(arg0) {
      const ret = arg0.maxStorageBuffersInVertexStage;
      return ret;
    },
    __wbg_maxStorageBuffersPerShaderStage_d6666b36d8a58c4c: function(arg0) {
      const ret = arg0.maxStorageBuffersPerShaderStage;
      return ret;
    },
    __wbg_maxStorageTexturesInFragmentStage_41166a530778c580: function(arg0) {
      const ret = arg0.maxStorageTexturesInFragmentStage;
      return ret;
    },
    __wbg_maxStorageTexturesInVertexStage_c4756948aa1dbdd0: function(arg0) {
      const ret = arg0.maxStorageTexturesInVertexStage;
      return ret;
    },
    __wbg_maxStorageTexturesPerShaderStage_e680d021dd03ac70: function(arg0) {
      const ret = arg0.maxStorageTexturesPerShaderStage;
      return ret;
    },
    __wbg_maxTextureArrayLayers_58e9d2886a4b0add: function(arg0) {
      const ret = arg0.maxTextureArrayLayers;
      return ret;
    },
    __wbg_maxTextureDimension1D_5a1e99864203f07b: function(arg0) {
      const ret = arg0.maxTextureDimension1D;
      return ret;
    },
    __wbg_maxTextureDimension2D_aa34e0d100f5a7f2: function(arg0) {
      const ret = arg0.maxTextureDimension2D;
      return ret;
    },
    __wbg_maxTextureDimension3D_6aaea51c6d7a9419: function(arg0) {
      const ret = arg0.maxTextureDimension3D;
      return ret;
    },
    __wbg_maxUniformBufferBindingSize_37848d298b8c6776: function(arg0) {
      const ret = arg0.maxUniformBufferBindingSize;
      return ret;
    },
    __wbg_maxUniformBuffersPerShaderStage_492a0b7cb16b7933: function(arg0) {
      const ret = arg0.maxUniformBuffersPerShaderStage;
      return ret;
    },
    __wbg_maxVertexAttributes_0c72c6ed8119a209: function(arg0) {
      const ret = arg0.maxVertexAttributes;
      return ret;
    },
    __wbg_maxVertexBufferArrayStride_4aafc891cbb65b62: function(arg0) {
      const ret = arg0.maxVertexBufferArrayStride;
      return ret;
    },
    __wbg_maxVertexBuffers_38953892261a41bf: function(arg0) {
      const ret = arg0.maxVertexBuffers;
      return ret;
    },
    __wbg_minStorageBufferOffsetAlignment_6a3c39f4ad7f4951: function(arg0) {
      const ret = arg0.minStorageBufferOffsetAlignment;
      return ret;
    },
    __wbg_minUniformBufferOffsetAlignment_69446cf939c0dbd6: function(arg0) {
      const ret = arg0.minUniformBufferOffsetAlignment;
      return ret;
    },
    __wbg_navigator_9641ab32fa612dd1: function(arg0) {
      const ret = arg0.navigator;
      return ret;
    },
    __wbg_navigator_c17f443a6fe5d38d: function(arg0) {
      const ret = arg0.navigator;
      return ret;
    },
    __wbg_new_2bfd0f45e60518b1: function() {
      return handleError(function(arg0, arg1) {
        const ret = new OffscreenCanvas(arg0 >>> 0, arg1 >>> 0);
        return ret;
      }, arguments);
    },
    __wbg_new_bb74001155cb8ca8: function() {
      const ret = new Error();
      return ret;
    },
    __wbg_new_cd4348290afae586: function() {
      const ret = new Object();
      return ret;
    },
    __wbg_new_typed_6b60b99917da27d6: function() {
      const ret = new Object();
      return ret;
    },
    __wbg_new_typed_e09da9dae6ee5935: function(arg0, arg1) {
      try {
        var state0 = { a: arg0, b: arg1 };
        var cb0 = (arg02, arg12) => {
          const a = state0.a;
          state0.a = 0;
          try {
            return wasm_bindgen_771783d6aba40865___convert__closures_____invoke___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined_______true_(a, state0.b, arg02, arg12);
          } finally {
            state0.a = a;
          }
        };
        const ret = new Promise(cb0);
        return ret;
      } finally {
        state0.a = 0;
      }
    },
    __wbg_new_with_byte_offset_and_length_3cd32055a417f095: function(arg0, arg1, arg2) {
      const ret = new Uint8Array(arg0, arg1 >>> 0, arg2 >>> 0);
      return ret;
    },
    __wbg_next_af5ac6a08bb0a717: function() {
      return handleError(function(arg0) {
        const ret = arg0.next();
        return ret;
      }, arguments);
    },
    __wbg_onSubmittedWorkDone_c3071df8f9e882bb: function(arg0) {
      const ret = arg0.onSubmittedWorkDone();
      return ret;
    },
    __wbg_prototypesetcall_13162965d1fe7aa3: function(arg0, arg1, arg2) {
      Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
    },
    __wbg_querySelectorAll_6c1bd81d448fb480: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.querySelectorAll(getStringFromWasm0(arg1, arg2));
        return ret;
      }, arguments);
    },
    __wbg_queueMicrotask_1e8503a8a690f0a3: function(arg0) {
      const ret = arg0.queueMicrotask;
      return ret;
    },
    __wbg_queueMicrotask_4a1a4d8dd332373b: function(arg0) {
      queueMicrotask(arg0);
    },
    __wbg_queue_2fe18f51dae24ad8: function(arg0) {
      const ret = arg0.queue;
      return ret;
    },
    __wbg_requestAdapter_585159593620fb46: function(arg0, arg1) {
      const ret = arg0.requestAdapter(arg1);
      return ret;
    },
    __wbg_requestDevice_e45d8656c8ce010d: function(arg0, arg1) {
      const ret = arg0.requestDevice(arg1);
      return ret;
    },
    __wbg_resolveQuerySet_f0f91a6bac3fd416: function(arg0, arg1, arg2, arg3, arg4, arg5) {
      arg0.resolveQuerySet(arg1, arg2 >>> 0, arg3 >>> 0, arg4, arg5 >>> 0);
    },
    __wbg_resolve_dbf78ab4942478b0: function(arg0) {
      const ret = Promise.resolve(arg0);
      return ret;
    },
    __wbg_setBindGroup_1c631d224e86f4ff: function(arg0, arg1, arg2) {
      arg0.setBindGroup(arg1 >>> 0, arg2);
    },
    __wbg_setBindGroup_88b7fb085437fb4e: function(arg0, arg1, arg2) {
      arg0.setBindGroup(arg1 >>> 0, arg2);
    },
    __wbg_setBindGroup_a49c15c4441b469a: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
        arg0.setBindGroup(arg1 >>> 0, arg2, getArrayU32FromWasm0(arg3, arg4), arg5, arg6 >>> 0);
      }, arguments);
    },
    __wbg_setBindGroup_cf21e26b898ea560: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
        arg0.setBindGroup(arg1 >>> 0, arg2, getArrayU32FromWasm0(arg3, arg4), arg5, arg6 >>> 0);
      }, arguments);
    },
    __wbg_setIndexBuffer_ca6593b4735d4af1: function(arg0, arg1, arg2, arg3, arg4) {
      arg0.setIndexBuffer(arg1, __wbindgen_enum_GpuIndexFormat[arg2], arg3, arg4);
    },
    __wbg_setPipeline_03892baf5dd74a5d: function(arg0, arg1) {
      arg0.setPipeline(arg1);
    },
    __wbg_setPipeline_6d973f4b18cd7b1d: function(arg0, arg1) {
      arg0.setPipeline(arg1);
    },
    __wbg_set_118fefd528ab0a79: function(arg0, arg1, arg2) {
      arg0.set(arg1, arg2 >>> 0);
    },
    __wbg_set_2793479888329cb6: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = Reflect.set(arg0, arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_set_a_c10584fce6626ad0: function(arg0, arg1) {
      arg0.a = arg1;
    },
    __wbg_set_access_765ccaa76b436f54: function(arg0, arg1) {
      arg0.access = __wbindgen_enum_GpuStorageTextureAccess[arg1];
    },
    __wbg_set_address_mode_u_9d4a6b7fb12d52c7: function(arg0, arg1) {
      arg0.addressModeU = __wbindgen_enum_GpuAddressMode[arg1];
    },
    __wbg_set_address_mode_v_c4df7f3bcc066f7e: function(arg0, arg1) {
      arg0.addressModeV = __wbindgen_enum_GpuAddressMode[arg1];
    },
    __wbg_set_address_mode_w_99ce5a7913ce52d9: function(arg0, arg1) {
      arg0.addressModeW = __wbindgen_enum_GpuAddressMode[arg1];
    },
    __wbg_set_alpha_9c6632a72ce86d83: function(arg0, arg1) {
      arg0.alpha = arg1;
    },
    __wbg_set_alpha_mode_4646987756aa5ff8: function(arg0, arg1) {
      arg0.alphaMode = __wbindgen_enum_GpuCanvasAlphaMode[arg1];
    },
    __wbg_set_alpha_to_coverage_enabled_4bcb9e56effd3121: function(arg0, arg1) {
      arg0.alphaToCoverageEnabled = arg1 !== 0;
    },
    __wbg_set_array_layer_count_d5f69c3e84dbebab: function(arg0, arg1) {
      arg0.arrayLayerCount = arg1 >>> 0;
    },
    __wbg_set_array_stride_f64_8d8f69d2fab3e457: function(arg0, arg1) {
      arg0.arrayStride = arg1;
    },
    __wbg_set_aspect_537204792f1b8363: function(arg0, arg1) {
      arg0.aspect = __wbindgen_enum_GpuTextureAspect[arg1];
    },
    __wbg_set_aspect_a0d2ec02ac36ad91: function(arg0, arg1) {
      arg0.aspect = __wbindgen_enum_GpuTextureAspect[arg1];
    },
    __wbg_set_aspect_cc2c0aaff9e71e54: function(arg0, arg1) {
      arg0.aspect = __wbindgen_enum_GpuTextureAspect[arg1];
    },
    __wbg_set_attributes_2a97cc1ef0b33ffc: function(arg0, arg1, arg2) {
      arg0.attributes = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_b_a82811c292445be8: function(arg0, arg1) {
      arg0.b = arg1;
    },
    __wbg_set_base_array_layer_e4ff992dae3d0af4: function(arg0, arg1) {
      arg0.baseArrayLayer = arg1 >>> 0;
    },
    __wbg_set_base_mip_level_38d21b3f72b1110b: function(arg0, arg1) {
      arg0.baseMipLevel = arg1 >>> 0;
    },
    __wbg_set_beginning_of_pass_write_index_5760dd556c807a29: function(arg0, arg1) {
      arg0.beginningOfPassWriteIndex = arg1 >>> 0;
    },
    __wbg_set_beginning_of_pass_write_index_edbd356340a505b2: function(arg0, arg1) {
      arg0.beginningOfPassWriteIndex = arg1 >>> 0;
    },
    __wbg_set_bind_group_layouts_5329f6a47819b2e9: function(arg0, arg1, arg2) {
      arg0.bindGroupLayouts = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_binding_2a0bed71de1fe704: function(arg0, arg1) {
      arg0.binding = arg1 >>> 0;
    },
    __wbg_set_binding_3d9d4b7a26fe2e2e: function(arg0, arg1) {
      arg0.binding = arg1 >>> 0;
    },
    __wbg_set_blend_c5091558527de73c: function(arg0, arg1) {
      arg0.blend = arg1;
    },
    __wbg_set_buffer_49291c4c965118d4: function(arg0, arg1) {
      arg0.buffer = arg1;
    },
    __wbg_set_buffer_e86e1d2625f898de: function(arg0, arg1) {
      arg0.buffer = arg1;
    },
    __wbg_set_buffer_f3cfae17d1ada91e: function(arg0, arg1) {
      arg0.buffer = arg1;
    },
    __wbg_set_buffers_c84a904e0bd1b2cd: function(arg0, arg1, arg2) {
      arg0.buffers = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_bytes_per_row_0cbf6907d85f9345: function(arg0, arg1) {
      arg0.bytesPerRow = arg1 >>> 0;
    },
    __wbg_set_bytes_per_row_c107816902d500cd: function(arg0, arg1) {
      arg0.bytesPerRow = arg1 >>> 0;
    },
    __wbg_set_clear_value_gpu_color_dict_6d8d4f520f17daaf: function(arg0, arg1) {
      arg0.clearValue = arg1;
    },
    __wbg_set_code_b90c14daa54c8978: function(arg0, arg1, arg2) {
      arg0.code = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_color_6a9a7410beffe72a: function(arg0, arg1) {
      arg0.color = arg1;
    },
    __wbg_set_color_attachments_04ae6872abb7067a: function(arg0, arg1, arg2) {
      arg0.colorAttachments = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_compare_0212c3277af6a7ce: function(arg0, arg1) {
      arg0.compare = __wbindgen_enum_GpuCompareFunction[arg1];
    },
    __wbg_set_compare_b3ab6e1379b9c302: function(arg0, arg1) {
      arg0.compare = __wbindgen_enum_GpuCompareFunction[arg1];
    },
    __wbg_set_compute_5aafda558b85703e: function(arg0, arg1) {
      arg0.compute = arg1;
    },
    __wbg_set_count_99df4fb7fab8a7e1: function(arg0, arg1) {
      arg0.count = arg1 >>> 0;
    },
    __wbg_set_count_ebd4c7761c525574: function(arg0, arg1) {
      arg0.count = arg1 >>> 0;
    },
    __wbg_set_cull_mode_e5c61bf18a070412: function(arg0, arg1) {
      arg0.cullMode = __wbindgen_enum_GpuCullMode[arg1];
    },
    __wbg_set_default_queue_36841423ab02cc9c: function(arg0, arg1) {
      arg0.defaultQueue = arg1;
    },
    __wbg_set_depth_bias_8cc1a4153fa45e08: function(arg0, arg1) {
      arg0.depthBias = arg1;
    },
    __wbg_set_depth_bias_clamp_adff2fd4226c3fb0: function(arg0, arg1) {
      arg0.depthBiasClamp = arg1;
    },
    __wbg_set_depth_bias_slope_scale_eb5780a9cdfa55c3: function(arg0, arg1) {
      arg0.depthBiasSlopeScale = arg1;
    },
    __wbg_set_depth_clear_value_5ddc7445f95b1e8c: function(arg0, arg1) {
      arg0.depthClearValue = arg1;
    },
    __wbg_set_depth_compare_7e3a3aeacdfc7d7a: function(arg0, arg1) {
      arg0.depthCompare = __wbindgen_enum_GpuCompareFunction[arg1];
    },
    __wbg_set_depth_fail_op_0f75cea1fbd4de95: function(arg0, arg1) {
      arg0.depthFailOp = __wbindgen_enum_GpuStencilOperation[arg1];
    },
    __wbg_set_depth_load_op_cd9399b2a1aeb27f: function(arg0, arg1) {
      arg0.depthLoadOp = __wbindgen_enum_GpuLoadOp[arg1];
    },
    __wbg_set_depth_or_array_layers_11191d450172560c: function(arg0, arg1) {
      arg0.depthOrArrayLayers = arg1 >>> 0;
    },
    __wbg_set_depth_read_only_8e101643b4dc6800: function(arg0, arg1) {
      arg0.depthReadOnly = arg1 !== 0;
    },
    __wbg_set_depth_slice_2b16593e80eed989: function(arg0, arg1) {
      arg0.depthSlice = arg1 >>> 0;
    },
    __wbg_set_depth_stencil_729bfbca84f81e1d: function(arg0, arg1) {
      arg0.depthStencil = arg1;
    },
    __wbg_set_depth_stencil_attachment_b5435d602eae5c49: function(arg0, arg1) {
      arg0.depthStencilAttachment = arg1;
    },
    __wbg_set_depth_store_op_4b18cf06aca55f0d: function(arg0, arg1) {
      arg0.depthStoreOp = __wbindgen_enum_GpuStoreOp[arg1];
    },
    __wbg_set_depth_write_enabled_7f0e4a32c951cb7c: function(arg0, arg1) {
      arg0.depthWriteEnabled = arg1 !== 0;
    },
    __wbg_set_device_e1989a9753656b32: function(arg0, arg1) {
      arg0.device = arg1;
    },
    __wbg_set_dimension_315cda9b2b3e0cb5: function(arg0, arg1) {
      arg0.dimension = __wbindgen_enum_GpuTextureViewDimension[arg1];
    },
    __wbg_set_dimension_b2b546bc12deb9d8: function(arg0, arg1) {
      arg0.dimension = __wbindgen_enum_GpuTextureDimension[arg1];
    },
    __wbg_set_dst_factor_342de52a23947801: function(arg0, arg1) {
      arg0.dstFactor = __wbindgen_enum_GpuBlendFactor[arg1];
    },
    __wbg_set_end_of_pass_write_index_0dd598186753cc51: function(arg0, arg1) {
      arg0.endOfPassWriteIndex = arg1 >>> 0;
    },
    __wbg_set_end_of_pass_write_index_38547bb3bf00561d: function(arg0, arg1) {
      arg0.endOfPassWriteIndex = arg1 >>> 0;
    },
    __wbg_set_entries_83553e0d824e7225: function(arg0, arg1, arg2) {
      arg0.entries = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_entries_a81c802d23f96bf0: function(arg0, arg1, arg2) {
      arg0.entries = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_entry_point_2b818b2b46a795a3: function(arg0, arg1, arg2) {
      arg0.entryPoint = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_entry_point_5ae0e66efbe4160a: function(arg0, arg1, arg2) {
      arg0.entryPoint = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_entry_point_f6c84d10001d439f: function(arg0, arg1, arg2) {
      arg0.entryPoint = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_external_texture_13401fa1bd40c47a: function(arg0, arg1) {
      arg0.externalTexture = arg1;
    },
    __wbg_set_fail_op_6c342d0f685f7b1e: function(arg0, arg1) {
      arg0.failOp = __wbindgen_enum_GpuStencilOperation[arg1];
    },
    __wbg_set_flip_y_8b65d9376250483a: function(arg0, arg1) {
      arg0.flipY = arg1 !== 0;
    },
    __wbg_set_format_0e9595f136034b67: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_1bcb69a0005dc591: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_529223e60c23e379: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_595df81b8b690c02: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_866d67f28c039002: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_a5701fc343b21d86: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuTextureFormat[arg1];
    },
    __wbg_set_format_ebf9d567b8d4afc2: function(arg0, arg1) {
      arg0.format = __wbindgen_enum_GpuVertexFormat[arg1];
    },
    __wbg_set_fragment_fd5c7bab9a6111cf: function(arg0, arg1) {
      arg0.fragment = arg1;
    },
    __wbg_set_front_face_138688a8c1b3cfde: function(arg0, arg1) {
      arg0.frontFace = __wbindgen_enum_GpuFrontFace[arg1];
    },
    __wbg_set_g_3cd552413d0102bd: function(arg0, arg1) {
      arg0.g = arg1;
    },
    __wbg_set_has_dynamic_offset_164fb4a2b4721362: function(arg0, arg1) {
      arg0.hasDynamicOffset = arg1 !== 0;
    },
    __wbg_set_height_3ca3c1399affb821: function(arg0, arg1) {
      arg0.height = arg1 >>> 0;
    },
    __wbg_set_height_ae0610d318c3428c: function(arg0, arg1) {
      arg0.height = arg1 >>> 0;
    },
    __wbg_set_height_ae24c2f7d580ae0a: function(arg0, arg1) {
      arg0.height = arg1 >>> 0;
    },
    __wbg_set_label_1e222b35c5da959d: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_28b02734f1f03ead: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_3128cf7873e92d5b: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_31c19a3edc4c1ffc: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_496e885ab069e462: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_510a72e0966ccd97: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_526028252d40d174: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_57f38231237c863c: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_5b17d3ac9a5e25bc: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_5ccf8db37baa30a5: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_62dea017efeb3cd5: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_7f5e4047ed2f8586: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_8b7500efde338eae: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_a9374e13d2b4b935: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_aa73a21a4115eae3: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_bf0ea6dd771be417: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_label_bf51a1d84477ec41: function(arg0, arg1, arg2) {
      arg0.label = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_layout_a74188e1dbdc0fe9: function(arg0, arg1) {
      arg0.layout = arg1;
    },
    __wbg_set_layout_b6354d9656935a96: function(arg0, arg1) {
      arg0.layout = arg1;
    },
    __wbg_set_layout_d8388bf40a3a730e: function(arg0, arg1) {
      arg0.layout = arg1;
    },
    __wbg_set_layout_gpu_auto_layout_mode_7875511e8e2273e6: function(arg0, arg1) {
      arg0.layout = __wbindgen_enum_GpuAutoLayoutMode[arg1];
    },
    __wbg_set_layout_gpu_auto_layout_mode_e47bd2855a716f51: function(arg0, arg1) {
      arg0.layout = __wbindgen_enum_GpuAutoLayoutMode[arg1];
    },
    __wbg_set_load_op_1ecb0b9b70a47c27: function(arg0, arg1) {
      arg0.loadOp = __wbindgen_enum_GpuLoadOp[arg1];
    },
    __wbg_set_lod_max_clamp_a9fc529c572a529b: function(arg0, arg1) {
      arg0.lodMaxClamp = arg1;
    },
    __wbg_set_lod_min_clamp_73afd2563305d99e: function(arg0, arg1) {
      arg0.lodMinClamp = arg1;
    },
    __wbg_set_mag_filter_6ff069574e3892b0: function(arg0, arg1) {
      arg0.magFilter = __wbindgen_enum_GpuFilterMode[arg1];
    },
    __wbg_set_mapped_at_creation_0616361b10981ac1: function(arg0, arg1) {
      arg0.mappedAtCreation = arg1 !== 0;
    },
    __wbg_set_mask_d62af41b26ab9327: function(arg0, arg1) {
      arg0.mask = arg1 >>> 0;
    },
    __wbg_set_max_anisotropy_6a86b14f3eb2a719: function(arg0, arg1) {
      arg0.maxAnisotropy = arg1;
    },
    __wbg_set_min_binding_size_f64_d8b4e8185b1ce74d: function(arg0, arg1) {
      arg0.minBindingSize = arg1;
    },
    __wbg_set_min_filter_d96dbb8a914e7388: function(arg0, arg1) {
      arg0.minFilter = __wbindgen_enum_GpuFilterMode[arg1];
    },
    __wbg_set_mip_level_count_fe07e6f279d6da19: function(arg0, arg1) {
      arg0.mipLevelCount = arg1 >>> 0;
    },
    __wbg_set_mip_level_count_fef47599c44e4c82: function(arg0, arg1) {
      arg0.mipLevelCount = arg1 >>> 0;
    },
    __wbg_set_mip_level_db088ef5b22ed2c3: function(arg0, arg1) {
      arg0.mipLevel = arg1 >>> 0;
    },
    __wbg_set_mip_level_f81a7b607dfbcabd: function(arg0, arg1) {
      arg0.mipLevel = arg1 >>> 0;
    },
    __wbg_set_mipmap_filter_f96145b9e64d5e29: function(arg0, arg1) {
      arg0.mipmapFilter = __wbindgen_enum_GpuMipmapFilterMode[arg1];
    },
    __wbg_set_mode_425a90c9485509d3: function(arg0, arg1) {
      arg0.mode = __wbindgen_enum_GpuCanvasToneMappingMode[arg1];
    },
    __wbg_set_module_8941a7db834daaf3: function(arg0, arg1) {
      arg0.module = arg1;
    },
    __wbg_set_module_8f8c2144065dccb9: function(arg0, arg1) {
      arg0.module = arg1;
    },
    __wbg_set_module_f147ed4a69e3be88: function(arg0, arg1) {
      arg0.module = arg1;
    },
    __wbg_set_multisample_139ca36fe0605f42: function(arg0, arg1) {
      arg0.multisample = arg1;
    },
    __wbg_set_multisampled_d6ed016fc0043a05: function(arg0, arg1) {
      arg0.multisampled = arg1 !== 0;
    },
    __wbg_set_offset_f64_0a6e44a63de4bac0: function(arg0, arg1) {
      arg0.offset = arg1;
    },
    __wbg_set_offset_f64_5cd06bf157c77e30: function(arg0, arg1) {
      arg0.offset = arg1;
    },
    __wbg_set_offset_f64_bc71ee6fddd1fb17: function(arg0, arg1) {
      arg0.offset = arg1;
    },
    __wbg_set_offset_f64_d8651db8fd8ed00b: function(arg0, arg1) {
      arg0.offset = arg1;
    },
    __wbg_set_operation_db4a536bc52f6dae: function(arg0, arg1) {
      arg0.operation = __wbindgen_enum_GpuBlendOperation[arg1];
    },
    __wbg_set_origin_gpu_origin_2d_dict_63f7f56381c4b561: function(arg0, arg1) {
      arg0.origin = arg1;
    },
    __wbg_set_origin_gpu_origin_3d_dict_097019584e936064: function(arg0, arg1) {
      arg0.origin = arg1;
    },
    __wbg_set_origin_gpu_origin_3d_dict_414e7c070890d61b: function(arg0, arg1) {
      arg0.origin = arg1;
    },
    __wbg_set_pass_op_b17feb07de60d284: function(arg0, arg1) {
      arg0.passOp = __wbindgen_enum_GpuStencilOperation[arg1];
    },
    __wbg_set_power_preference_5c924792c0b7d1a5: function(arg0, arg1) {
      arg0.powerPreference = __wbindgen_enum_GpuPowerPreference[arg1];
    },
    __wbg_set_premultiplied_alpha_1ec726434ebf6618: function(arg0, arg1) {
      arg0.premultipliedAlpha = arg1 !== 0;
    },
    __wbg_set_primitive_a63d47cd359ade98: function(arg0, arg1) {
      arg0.primitive = arg1;
    },
    __wbg_set_query_set_492cb67282ac7efd: function(arg0, arg1) {
      arg0.querySet = arg1;
    },
    __wbg_set_query_set_ecc6d618eba8d470: function(arg0, arg1) {
      arg0.querySet = arg1;
    },
    __wbg_set_r_60e468c45c11fe98: function(arg0, arg1) {
      arg0.r = arg1;
    },
    __wbg_set_required_features_c44faf98b88d8c08: function(arg0, arg1, arg2) {
      arg0.requiredFeatures = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_required_limits_e2c075dba989e66d: function(arg0, arg1) {
      arg0.requiredLimits = arg1;
    },
    __wbg_set_resolve_target_gpu_texture_view_8a94cc2f0fa03806: function(arg0, arg1) {
      arg0.resolveTarget = arg1;
    },
    __wbg_set_resource_e4f3d29c3864a285: function(arg0, arg1) {
      arg0.resource = arg1;
    },
    __wbg_set_resource_gpu_buffer_binding_f2479c87d3e760af: function(arg0, arg1) {
      arg0.resource = arg1;
    },
    __wbg_set_resource_gpu_external_texture_e8df66e0fcb42bd6: function(arg0, arg1) {
      arg0.resource = arg1;
    },
    __wbg_set_resource_gpu_texture_view_8bb84664b75cd0f5: function(arg0, arg1) {
      arg0.resource = arg1;
    },
    __wbg_set_rows_per_image_b6217b6cb2ec075d: function(arg0, arg1) {
      arg0.rowsPerImage = arg1 >>> 0;
    },
    __wbg_set_rows_per_image_cd70873e76774ece: function(arg0, arg1) {
      arg0.rowsPerImage = arg1 >>> 0;
    },
    __wbg_set_sample_count_f7cddcd3728eda9d: function(arg0, arg1) {
      arg0.sampleCount = arg1 >>> 0;
    },
    __wbg_set_sample_type_211f00b57d41bf06: function(arg0, arg1) {
      arg0.sampleType = __wbindgen_enum_GpuTextureSampleType[arg1];
    },
    __wbg_set_sampler_23763dc73f0bab3d: function(arg0, arg1) {
      arg0.sampler = arg1;
    },
    __wbg_set_shader_location_4fa3247172ad948b: function(arg0, arg1) {
      arg0.shaderLocation = arg1 >>> 0;
    },
    __wbg_set_size_f64_022e714b45b83beb: function(arg0, arg1) {
      arg0.size = arg1;
    },
    __wbg_set_size_f64_9f13972c2ee3222a: function(arg0, arg1) {
      arg0.size = arg1;
    },
    __wbg_set_size_gpu_extent_3d_dict_d5012481f53e341b: function(arg0, arg1) {
      arg0.size = arg1;
    },
    __wbg_set_source_e5fc3a33e6f48818: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_html_canvas_element_30c90114fae14792: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_html_image_element_8762638848209955: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_html_video_element_02538162de62bc38: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_image_data_21d1342473aaf35c: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_offscreen_canvas_decda434111d4f94: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_source_video_frame_60b38a4956b9024e: function(arg0, arg1) {
      arg0.source = arg1;
    },
    __wbg_set_src_factor_8d9aaf6b8f9272ee: function(arg0, arg1) {
      arg0.srcFactor = __wbindgen_enum_GpuBlendFactor[arg1];
    },
    __wbg_set_stencil_back_8326bd82f1da7921: function(arg0, arg1) {
      arg0.stencilBack = arg1;
    },
    __wbg_set_stencil_clear_value_46dba0a9445d0b04: function(arg0, arg1) {
      arg0.stencilClearValue = arg1 >>> 0;
    },
    __wbg_set_stencil_front_575bafa45e8771d7: function(arg0, arg1) {
      arg0.stencilFront = arg1;
    },
    __wbg_set_stencil_load_op_79497f0241045cfd: function(arg0, arg1) {
      arg0.stencilLoadOp = __wbindgen_enum_GpuLoadOp[arg1];
    },
    __wbg_set_stencil_read_mask_87d971c444123137: function(arg0, arg1) {
      arg0.stencilReadMask = arg1 >>> 0;
    },
    __wbg_set_stencil_read_only_fa00b471cdfbdf2c: function(arg0, arg1) {
      arg0.stencilReadOnly = arg1 !== 0;
    },
    __wbg_set_stencil_store_op_6c546a97e2c32943: function(arg0, arg1) {
      arg0.stencilStoreOp = __wbindgen_enum_GpuStoreOp[arg1];
    },
    __wbg_set_stencil_write_mask_47e59137a091b37c: function(arg0, arg1) {
      arg0.stencilWriteMask = arg1 >>> 0;
    },
    __wbg_set_step_mode_4282ed7515adb6ee: function(arg0, arg1) {
      arg0.stepMode = __wbindgen_enum_GpuVertexStepMode[arg1];
    },
    __wbg_set_storage_texture_9c4a1180856c82b6: function(arg0, arg1) {
      arg0.storageTexture = arg1;
    },
    __wbg_set_store_op_1fe727a8c941ca31: function(arg0, arg1) {
      arg0.storeOp = __wbindgen_enum_GpuStoreOp[arg1];
    },
    __wbg_set_strip_index_format_50f7945f2327bb2d: function(arg0, arg1) {
      arg0.stripIndexFormat = __wbindgen_enum_GpuIndexFormat[arg1];
    },
    __wbg_set_swizzle_8e43a403799f06f9: function(arg0, arg1, arg2) {
      arg0.swizzle = getStringFromWasm0(arg1, arg2);
    },
    __wbg_set_targets_cf244a380cf7fdbb: function(arg0, arg1, arg2) {
      arg0.targets = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_texture_996d791f1f9a8b68: function(arg0, arg1) {
      arg0.texture = arg1;
    },
    __wbg_set_texture_cb63e74fbc1881b2: function(arg0, arg1) {
      arg0.texture = arg1;
    },
    __wbg_set_texture_d0d27a9dd77cabee: function(arg0, arg1) {
      arg0.texture = arg1;
    },
    __wbg_set_timestamp_writes_0e7636ef4635ad55: function(arg0, arg1) {
      arg0.timestampWrites = arg1;
    },
    __wbg_set_timestamp_writes_8e405402c9aa6a30: function(arg0, arg1) {
      arg0.timestampWrites = arg1;
    },
    __wbg_set_tone_mapping_49e57d30c4e2b9d8: function(arg0, arg1) {
      arg0.toneMapping = arg1;
    },
    __wbg_set_topology_d0d6b2cf48db34a3: function(arg0, arg1) {
      arg0.topology = __wbindgen_enum_GpuPrimitiveTopology[arg1];
    },
    __wbg_set_type_1354c2198d440bad: function(arg0, arg1) {
      arg0.type = __wbindgen_enum_GpuQueryType[arg1];
    },
    __wbg_set_type_31e20f0b61e50f2e: function(arg0, arg1) {
      arg0.type = __wbindgen_enum_GpuSamplerBindingType[arg1];
    },
    __wbg_set_type_8dbdcbfa0280e69f: function(arg0, arg1) {
      arg0.type = __wbindgen_enum_GpuBufferBindingType[arg1];
    },
    __wbg_set_unclipped_depth_6767e627784c6031: function(arg0, arg1) {
      arg0.unclippedDepth = arg1 !== 0;
    },
    __wbg_set_usage_7b0866ec354636cd: function(arg0, arg1) {
      arg0.usage = arg1 >>> 0;
    },
    __wbg_set_usage_b2285d12a5563fad: function(arg0, arg1) {
      arg0.usage = arg1 >>> 0;
    },
    __wbg_set_usage_c8b7e3dd0386c7f2: function(arg0, arg1) {
      arg0.usage = arg1 >>> 0;
    },
    __wbg_set_usage_ca7d785db4180589: function(arg0, arg1) {
      arg0.usage = arg1 >>> 0;
    },
    __wbg_set_vertex_a6a70b2046ef0ae3: function(arg0, arg1) {
      arg0.vertex = arg1;
    },
    __wbg_set_view_dimension_5ea01bec4c723843: function(arg0, arg1) {
      arg0.viewDimension = __wbindgen_enum_GpuTextureViewDimension[arg1];
    },
    __wbg_set_view_dimension_9f23d7f33f12b18f: function(arg0, arg1) {
      arg0.viewDimension = __wbindgen_enum_GpuTextureViewDimension[arg1];
    },
    __wbg_set_view_formats_55eb8a43bfe505a8: function(arg0, arg1, arg2) {
      arg0.viewFormats = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_view_formats_77b2cc2d6f82e949: function(arg0, arg1, arg2) {
      arg0.viewFormats = getArrayJsValueViewFromWasm0(arg1, arg2);
    },
    __wbg_set_view_gpu_texture_view_2d1c9764e64335da: function(arg0, arg1) {
      arg0.view = arg1;
    },
    __wbg_set_view_gpu_texture_view_5b749199acf98274: function(arg0, arg1) {
      arg0.view = arg1;
    },
    __wbg_set_visibility_d8ea3574e0e137eb: function(arg0, arg1) {
      arg0.visibility = arg1 >>> 0;
    },
    __wbg_set_width_5f89a551b5472887: function(arg0, arg1) {
      arg0.width = arg1 >>> 0;
    },
    __wbg_set_width_dd4c83e1ef206e79: function(arg0, arg1) {
      arg0.width = arg1 >>> 0;
    },
    __wbg_set_width_eb3001e1dcabb909: function(arg0, arg1) {
      arg0.width = arg1 >>> 0;
    },
    __wbg_set_write_mask_9b151e942e8fef96: function(arg0, arg1) {
      arg0.writeMask = arg1 >>> 0;
    },
    __wbg_set_x_7ffbd55d1211f918: function(arg0, arg1) {
      arg0.x = arg1 >>> 0;
    },
    __wbg_set_x_e1dd17c522389a59: function(arg0, arg1) {
      arg0.x = arg1 >>> 0;
    },
    __wbg_set_y_1fff04704ad9d0cc: function(arg0, arg1) {
      arg0.y = arg1 >>> 0;
    },
    __wbg_set_y_3d6c599a88a9d48b: function(arg0, arg1) {
      arg0.y = arg1 >>> 0;
    },
    __wbg_set_z_44dae2609d70b666: function(arg0, arg1) {
      arg0.z = arg1 >>> 0;
    },
    __wbg_stack_575c4e0918581b9c: function(arg0, arg1) {
      const ret = arg1.stack;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
      getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
    },
    __wbg_static_accessor_GLOBAL_THIS_003ee833af9699fc: function() {
      const ret = typeof globalThis === "undefined" ? void 0 : globalThis;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_GLOBAL_e4293fb22cbe77da: function() {
      const ret = typeof global === "undefined" ? void 0 : global;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_SELF_53bb20457401453d: function() {
      const ret = typeof self === "undefined" ? void 0 : self;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_WINDOW_b5e0810bfecb7feb: function() {
      const ret = typeof window === "undefined" ? void 0 : window;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_subgroupMaxSize_032c175c9ace1bf4: function(arg0) {
      const ret = arg0.subgroupMaxSize;
      return ret;
    },
    __wbg_subgroupMinSize_03ce92546475196b: function(arg0) {
      const ret = arg0.subgroupMinSize;
      return ret;
    },
    __wbg_submit_8d87f9cb410e6352: function(arg0, arg1, arg2) {
      arg0.submit(getArrayJsValueViewFromWasm0(arg1, arg2));
    },
    __wbg_then_656f253a5dd7d8ea: function(arg0, arg1, arg2) {
      const ret = arg0.then(arg1, arg2);
      return ret;
    },
    __wbg_then_e3f7f2d365708be8: function(arg0, arg1) {
      const ret = arg0.then(arg1);
      return ret;
    },
    __wbg_unconfigure_9b44be57c8467275: function(arg0) {
      arg0.unconfigure();
    },
    __wbg_unmap_48f231ef442cb798: function(arg0) {
      arg0.unmap();
    },
    __wbg_value_e0f328965e184931: function(arg0) {
      const ret = arg0.value;
      return ret;
    },
    __wbg_values_b379e8ec60e0ea71: function(arg0) {
      const ret = arg0.values();
      return ret;
    },
    __wbg_width_babc5dc7654771b1: function(arg0) {
      const ret = arg0.width;
      return ret;
    },
    __wbg_width_f84552448726a9a9: function(arg0) {
      const ret = arg0.width;
      return ret;
    },
    __wbg_writeBuffer_9e17fa50d69736ec: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4, arg5, arg6) {
        arg0.writeBuffer(arg1, arg2, getArrayU8FromWasm0(arg3, arg4), arg5, arg6);
      }, arguments);
    },
    __wbg_writeTexture_79caa0350c508976: function() {
      return handleError(function(arg0, arg1, arg2, arg3, arg4, arg5) {
        arg0.writeTexture(arg1, getArrayU8FromWasm0(arg2, arg3), arg4, arg5);
      }, arguments);
    },
    __wbindgen_generic_0000000000000001: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_);
      return ret;
    },
    __wbindgen_generic_0000000000000002: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_);
      return ret;
    },
    __wbindgen_generic_0000000000000003: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__45);
      return ret;
    },
    __wbindgen_generic_0000000000000004: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__46);
      return ret;
    },
    __wbindgen_generic_0000000000000005: function(arg0) {
      const ret = arg0;
      return ret;
    },
    __wbindgen_generic_0000000000000006: function(arg0, arg1) {
      const ret = getArrayU8FromWasm0(arg0, arg1);
      return ret;
    },
    __wbindgen_generic_0000000000000007: function(arg0, arg1) {
      const ret = getStringFromWasm0(arg0, arg1);
      return ret;
    },
    __wbindgen_init_externref_table: function() {
      const table = wasm.__wbindgen_externrefs;
      table.set(0, void 0);
      table.set(1024, void 0);
      table.set(1025, null);
      table.set(1026, true);
      table.set(1027, false);
    }
  };
  return {
    __proto__: null,
    "./rho_bg.js": import0
  };
}
function wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___JsValue__core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true_(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__45(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__45(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__46(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_771783d6aba40865___convert__closures_____invoke___wasm_bindgen_771783d6aba40865___sys__JsNullable_wgpu_5581b10adac68a3c___backend__webgpu__webgpu_sys__gen_GpuError__GpuError___core_f0fd674eaa06beef___result__Result_____wasm_bindgen_771783d6aba40865___JsError___true__46(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_771783d6aba40865___convert__closures_____invoke___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
  wasm.wasm_bindgen_771783d6aba40865___convert__closures_____invoke___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined___js_sys_f642190784f24b55___Function_fn_wasm_bindgen_771783d6aba40865___JsValue_____wasm_bindgen_771783d6aba40865___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
}
var __wbindgen_enum_GpuAddressMode = ["clamp-to-edge", "repeat", "mirror-repeat"];
var __wbindgen_enum_GpuAutoLayoutMode = ["auto"];
var __wbindgen_enum_GpuBlendFactor = ["zero", "one", "src", "one-minus-src", "src-alpha", "one-minus-src-alpha", "dst", "one-minus-dst", "dst-alpha", "one-minus-dst-alpha", "src-alpha-saturated", "constant", "one-minus-constant", "src1", "one-minus-src1", "src1-alpha", "one-minus-src1-alpha"];
var __wbindgen_enum_GpuBlendOperation = ["add", "subtract", "reverse-subtract", "min", "max"];
var __wbindgen_enum_GpuBufferBindingType = ["uniform", "storage", "read-only-storage"];
var __wbindgen_enum_GpuCanvasAlphaMode = ["opaque", "premultiplied"];
var __wbindgen_enum_GpuCanvasToneMappingMode = ["standard", "extended"];
var __wbindgen_enum_GpuCompareFunction = ["never", "less", "equal", "less-equal", "greater", "not-equal", "greater-equal", "always"];
var __wbindgen_enum_GpuCullMode = ["none", "front", "back"];
var __wbindgen_enum_GpuFilterMode = ["nearest", "linear"];
var __wbindgen_enum_GpuFrontFace = ["ccw", "cw"];
var __wbindgen_enum_GpuIndexFormat = ["uint16", "uint32"];
var __wbindgen_enum_GpuLoadOp = ["load", "clear"];
var __wbindgen_enum_GpuMipmapFilterMode = ["nearest", "linear"];
var __wbindgen_enum_GpuPowerPreference = ["low-power", "high-performance"];
var __wbindgen_enum_GpuPrimitiveTopology = ["point-list", "line-list", "line-strip", "triangle-list", "triangle-strip"];
var __wbindgen_enum_GpuQueryType = ["occlusion", "timestamp"];
var __wbindgen_enum_GpuSamplerBindingType = ["filtering", "non-filtering", "comparison"];
var __wbindgen_enum_GpuStencilOperation = ["keep", "zero", "replace", "invert", "increment-clamp", "decrement-clamp", "increment-wrap", "decrement-wrap"];
var __wbindgen_enum_GpuStorageTextureAccess = ["write-only", "read-only", "read-write"];
var __wbindgen_enum_GpuStoreOp = ["store", "discard"];
var __wbindgen_enum_GpuTextureAspect = ["all", "stencil-only", "depth-only"];
var __wbindgen_enum_GpuTextureDimension = ["1d", "2d", "3d"];
var __wbindgen_enum_GpuTextureFormat = ["r8unorm", "r8snorm", "r8uint", "r8sint", "r16unorm", "r16snorm", "r16uint", "r16sint", "r16float", "rg8unorm", "rg8snorm", "rg8uint", "rg8sint", "r32uint", "r32sint", "r32float", "rg16unorm", "rg16snorm", "rg16uint", "rg16sint", "rg16float", "rgba8unorm", "rgba8unorm-srgb", "rgba8snorm", "rgba8uint", "rgba8sint", "bgra8unorm", "bgra8unorm-srgb", "rgb9e5ufloat", "rgb10a2uint", "rgb10a2unorm", "rg11b10ufloat", "rg32uint", "rg32sint", "rg32float", "rgba16unorm", "rgba16snorm", "rgba16uint", "rgba16sint", "rgba16float", "rgba32uint", "rgba32sint", "rgba32float", "stencil8", "depth16unorm", "depth24plus", "depth24plus-stencil8", "depth32float", "depth32float-stencil8", "bc1-rgba-unorm", "bc1-rgba-unorm-srgb", "bc2-rgba-unorm", "bc2-rgba-unorm-srgb", "bc3-rgba-unorm", "bc3-rgba-unorm-srgb", "bc4-r-unorm", "bc4-r-snorm", "bc5-rg-unorm", "bc5-rg-snorm", "bc6h-rgb-ufloat", "bc6h-rgb-float", "bc7-rgba-unorm", "bc7-rgba-unorm-srgb", "etc2-rgb8unorm", "etc2-rgb8unorm-srgb", "etc2-rgb8a1unorm", "etc2-rgb8a1unorm-srgb", "etc2-rgba8unorm", "etc2-rgba8unorm-srgb", "eac-r11unorm", "eac-r11snorm", "eac-rg11unorm", "eac-rg11snorm", "astc-4x4-unorm", "astc-4x4-unorm-srgb", "astc-5x4-unorm", "astc-5x4-unorm-srgb", "astc-5x5-unorm", "astc-5x5-unorm-srgb", "astc-6x5-unorm", "astc-6x5-unorm-srgb", "astc-6x6-unorm", "astc-6x6-unorm-srgb", "astc-8x5-unorm", "astc-8x5-unorm-srgb", "astc-8x6-unorm", "astc-8x6-unorm-srgb", "astc-8x8-unorm", "astc-8x8-unorm-srgb", "astc-10x5-unorm", "astc-10x5-unorm-srgb", "astc-10x6-unorm", "astc-10x6-unorm-srgb", "astc-10x8-unorm", "astc-10x8-unorm-srgb", "astc-10x10-unorm", "astc-10x10-unorm-srgb", "astc-12x10-unorm", "astc-12x10-unorm-srgb", "astc-12x12-unorm", "astc-12x12-unorm-srgb"];
var __wbindgen_enum_GpuTextureSampleType = ["float", "unfilterable-float", "depth", "sint", "uint"];
var __wbindgen_enum_GpuTextureViewDimension = ["1d", "2d", "2d-array", "cube", "cube-array", "3d"];
var __wbindgen_enum_GpuVertexFormat = ["uint8", "uint8x2", "uint8x4", "sint8", "sint8x2", "sint8x4", "unorm8", "unorm8x2", "unorm8x4", "snorm8", "snorm8x2", "snorm8x4", "uint16", "uint16x2", "uint16x4", "sint16", "sint16x2", "sint16x4", "unorm16", "unorm16x2", "unorm16x4", "snorm16", "snorm16x2", "snorm16x4", "float16", "float16x2", "float16x4", "float32", "float32x2", "float32x3", "float32x4", "uint32", "uint32x2", "uint32x3", "uint32x4", "sint32", "sint32x2", "sint32x3", "sint32x4", "unorm10-10-10-2", "unorm8x4-bgra"];
var __wbindgen_enum_GpuVertexStepMode = ["vertex", "instance"];
var EngineFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_engine_free(ptr, 1));
var MakerFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_maker_free(ptr, 1));
function addToExternrefTable0(obj) {
  const idx = wasm.__externref_table_alloc();
  wasm.__wbindgen_externrefs.set(idx, obj);
  return idx;
}
var CLOSURE_DTORS = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((state) => wasm.__wbindgen_destroy_closure(state.a, state.b));
function debugString(val) {
  switch (typeof val) {
    // primitive types
    case "number":
    case "boolean":
    case "undefined":
      return `${val}`;
    case "string":
      return JSON.stringify(val);
    case "bigint":
      return `${val}n`;
    case "symbol":
      return val.description !== void 0 ? `Symbol(${val.description})` : "Symbol";
    case "function":
      return typeof val.name === "string" && val.name !== "" ? `Function(${val.name})` : "Function";
    case "object": {
      if (val === null) {
        return "null";
      }
      if (Array.isArray(val)) {
        return "[" + Array.from(val, debugString).join(", ") + "]";
      }
      if (val instanceof Error) {
        return `${val.name}: ${val.message}
${val.stack}`;
      }
      const toStringOutput = toString.call(val);
      const className = /\[object ([^\]]+)\]/.exec(toStringOutput)?.[1];
      if (className === void 0) {
        return toStringOutput;
      }
      if (className === "Object") {
        try {
          return "Object(" + JSON.stringify(val) + ")";
        } catch (_) {
          return "Object";
        }
      }
      return className;
    }
  }
}
function getArrayF32FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}
function getArrayJsValueViewFromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  const mem = getDataViewMemory0();
  const result = [];
  for (let i = ptr; i < ptr + 4 * len; i += 4) {
    result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
  }
  return result;
}
function getArrayU32FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}
function getArrayU8FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}
var cachedDataViewMemory0 = null;
function getDataViewMemory0() {
  if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
    cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
  }
  return cachedDataViewMemory0;
}
var cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
  if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
    cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
  }
  return cachedFloat32ArrayMemory0;
}
function getStringFromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}
var cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
  if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
    cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
  }
  return cachedUint32ArrayMemory0;
}
var cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
  if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
    cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
  }
  return cachedUint8ArrayMemory0;
}
function handleError(f, args) {
  try {
    return f.apply(this, args);
  } catch (e) {
    const idx = addToExternrefTable0(e);
    wasm.__wbindgen_exn_store(idx);
  }
}
function isLikeNone(x) {
  return x === void 0 || x === null;
}
function makeMutClosure(arg0, arg1, f) {
  const state = { a: arg0, b: arg1, cnt: 1 };
  const real = (...args) => {
    state.cnt++;
    const a = state.a;
    state.a = 0;
    try {
      return f(a, state.b, ...args);
    } finally {
      state.a = a;
      real._wbg_cb_unref();
    }
  };
  real._wbg_cb_unref = () => {
    if (--state.cnt === 0) {
      wasm.__wbindgen_destroy_closure(state.a, state.b);
      state.a = 0;
      CLOSURE_DTORS.unregister(state);
    }
  };
  CLOSURE_DTORS.register(real, state, state);
  return real;
}
function passArray32ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 4, 4) >>> 0;
  getUint32ArrayMemory0().set(arg, ptr / 4);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArray8ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 1, 1) >>> 0;
  getUint8ArrayMemory0().set(arg, ptr / 1);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArrayF32ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 4, 4) >>> 0;
  getFloat32ArrayMemory0().set(arg, ptr / 4);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passStringToWasm0(arg, malloc, realloc) {
  if (realloc === void 0) {
    const buf = cachedTextEncoder.encode(arg);
    const ptr2 = malloc(buf.length, 1) >>> 0;
    getUint8ArrayMemory0().subarray(ptr2, ptr2 + buf.length).set(buf);
    WASM_VECTOR_LEN = buf.length;
    return ptr2;
  }
  let len = arg.length;
  let ptr = malloc(len, 1) >>> 0;
  const mem = getUint8ArrayMemory0();
  let offset = 0;
  for (; offset < len; offset++) {
    const code = arg.charCodeAt(offset);
    if (code > 127) break;
    mem[ptr + offset] = code;
  }
  if (offset !== len) {
    if (offset !== 0) {
      arg = arg.slice(offset);
    }
    ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
    const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
    const ret = cachedTextEncoder.encodeInto(arg, view);
    offset += ret.written;
    ptr = realloc(ptr, len, offset, 1) >>> 0;
  }
  WASM_VECTOR_LEN = offset;
  return ptr;
}
function takeFromExternrefTable0(idx) {
  const value = wasm.__wbindgen_externrefs.get(idx);
  wasm.__externref_table_dealloc(idx);
  return value;
}
var cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
cachedTextDecoder.decode();
var MAX_SAFARI_DECODE_BYTES = 2146435072;
var numBytesDecoded = 0;
function decodeText(bytes) {
  numBytesDecoded += bytes.length;
  if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
    cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
    cachedTextDecoder.decode();
    numBytesDecoded = bytes.length;
  }
  return cachedTextDecoder.decode(bytes);
}
var cachedTextEncoder = new TextEncoder();
if (!("encodeInto" in cachedTextEncoder)) {
  cachedTextEncoder.encodeInto = function(arg, view) {
    const buf = cachedTextEncoder.encode(arg);
    view.set(buf);
    return {
      read: arg.length,
      written: buf.length
    };
  };
}
var WASM_VECTOR_LEN = 0;
var wasmModule;
var wasmInstance;
var wasm;
function __wbg_finalize_init(instance, module) {
  wasmInstance = instance;
  wasm = instance.exports;
  wasmModule = module;
  cachedDataViewMemory0 = null;
  cachedFloat32ArrayMemory0 = null;
  cachedUint32ArrayMemory0 = null;
  cachedUint8ArrayMemory0 = null;
  wasm.__wbindgen_start();
  return wasm;
}
async function __wbg_load(module, imports) {
  if (typeof Response === "function" && module instanceof Response) {
    if (!module.ok) {
      throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
    }
    if (typeof WebAssembly.instantiateStreaming === "function") {
      try {
        return await WebAssembly.instantiateStreaming(module, imports);
      } catch (e) {
        const validResponse = expectedResponseType(module.type);
        if (validResponse && module.headers.get("Content-Type") !== "application/wasm") {
          console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
        } else {
          throw e;
        }
      }
    }
    const bytes = await module.arrayBuffer();
    return await WebAssembly.instantiate(bytes, imports);
  } else {
    const instance = await WebAssembly.instantiate(module, imports);
    if (instance instanceof WebAssembly.Instance) {
      return { instance, module };
    } else {
      return instance;
    }
  }
  function expectedResponseType(type) {
    switch (type) {
      case "basic":
      case "cors":
      case "default":
        return true;
    }
    return false;
  }
}
var __wbg_init_promise;
async function __wbg_init(module_or_path) {
  if (wasm !== void 0) return wasm;
  if (__wbg_init_promise === void 0) {
    __wbg_init_promise = __wbg_init_once(module_or_path);
    __wbg_init_promise.catch(() => {
      __wbg_init_promise = void 0;
    });
  }
  return __wbg_init_promise;
}
async function __wbg_init_once(module_or_path) {
  if (module_or_path !== void 0) {
    if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
      ({ module_or_path } = module_or_path);
    } else {
      console.warn("using deprecated parameters for the initialization function; pass a single object instead");
    }
  }
  if (module_or_path === void 0) {
    module_or_path = new URL("rho_bg.wasm", import.meta.url);
  }
  const imports = __wbg_get_imports();
  if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) {
    module_or_path = fetch(module_or_path);
  }
  const { instance, module } = await __wbg_load(await module_or_path, imports);
  return __wbg_finalize_init(instance, module);
}

// web/three/objects.ts
import * as T from "three";
var NONE = 4294967295;
var DOUBLE_SIDED = 1;
var MASKED = 2;
var BLENDED = 4;
var UNLIT = 8;
var DECAL = 16;
var RANK = 8;
var CLAMP = 32;
var THIN = 64;
var ADDED = 128;
var MATERIAL_WORDS = 20;
var shadingOf = (material) => material.onBeforeCompile.rho ?? material.userData.rho;
var MOST_VALUES = 65536;
var GLOBALS = 64;
var Values = class {
  used = GLOBALS;
  free = /* @__PURE__ */ new Map();
  held = /* @__PURE__ */ new Map();
  engine;
  constructor(engine) {
    this.engine = engine;
  }
  put(material, values) {
    let old = this.held.get(material);
    if (old && old.values.length === values.length && old.values.every((one, i) => one === values[i])) return old.first;
    if (old?.values.length !== values.length) {
      this.drop(material);
      const groups = values.length / 4;
      let first = this.free.get(groups)?.pop();
      if (first === void 0) {
        if (this.used + groups > MOST_VALUES) throw new Error("the materials use more numbers than the list has");
        first = this.used;
        this.used += groups;
      }
      old = { first, values };
    }
    this.held.set(material, { first: old.first, values: values.slice() });
    this.engine.values(old.first, values);
    return old.first;
  }
  drop(material) {
    const old = this.held.get(material);
    if (!old) return;
    this.held.delete(material);
    const groups = old.values.length / 4;
    this.free.set(groups, [...this.free.get(groups) ?? [], old.first]);
  }
};
var Materials = class {
  worn = /* @__PURE__ */ new Map();
  next = new Float32Array(MATERIAL_WORDS);
  nextWords = new Uint32Array(this.next.buffer);
  engine;
  textures;
  values;
  constructor(engine, textures) {
    [this.engine, this.textures] = [engine, textures];
    this.values = new Values(engine);
  }
  /** Returns nothing while a texture is still on its way. `turn` grows when objects must be set again. */
  wear(material, frame) {
    const old = this.worn.get(material);
    if (old?.frame === frame) return old;
    if (!this.describe(material)) {
      if (!old) return void 0;
      old.frame = frame;
      const whole = [12, 13, 14, 15].every((i) => this.textures.live.has(old.words[i]));
      if (!whole && !old.hidden) {
        old.hidden = true;
        old.turn++;
      }
      return old;
    }
    if (!old) {
      const words = this.nextWords.slice();
      const made = { index: this.engine.add_material(words), frame, hidden: !material.visible, turn: 0, words, floats: new Float32Array(words.buffer) };
      this.worn.set(material, made);
      material.addEventListener("dispose", () => this.drop(material));
      return made;
    }
    old.frame = frame;
    if (old.hidden === material.visible) {
      old.hidden = !material.visible;
      old.turn++;
    }
    if (this.nextWords.some((word, i) => word !== old.words[i])) {
      old.words.set(this.nextWords);
      if (this.engine.set_material(old.index, old.words)) old.turn++;
    }
    return old;
  }
  drop(material) {
    const old = this.worn.get(material);
    if (!old) return;
    this.worn.delete(material);
    this.engine.remove_material(old.index);
    this.values.drop(material);
  }
  describe(material) {
    const { next, nextWords: words, textures } = this;
    const lit = !material.isMeshBasicMaterial;
    const { map } = material;
    const own = shadingOf(material);
    const color = textures.find([map], true);
    const normal = textures.find([lit ? material.normalMap : null], false);
    const surfaces = lit ? [material.aoMap, material.roughnessMap, material.metalnessMap] : [];
    const same2 = surfaces.filter((one) => !!one);
    const surface = own?.data ? textures.find([own.data], false) : textures.find(same2.length === 3 && new Set(same2.map((one) => one.source)).size === 1 ? [same2[0]] : surfaces, false);
    const shine = textures.find([own?.map ?? (lit ? material.emissiveMap : null)], true);
    if (color === void 0 || normal === void 0 || surface === void 0 || shine === void 0) return false;
    const read = own?.textures?.map((map2) => textures.find([map2], map2?.colorSpace === T.SRGBColorSpace));
    if (read?.some((id) => id === void 0)) return false;
    const see = material.transparent || material.blending === T.AdditiveBlending;
    const masked = !see && (material.alphaTest > 0 || material.alphaHash);
    next[0] = material.color?.r ?? 1;
    next[1] = material.color?.g ?? 1;
    next[2] = material.color?.b ?? 1;
    next[3] = material.opacity;
    const glow = lit ? material.emissiveIntensity ?? 0 : 0;
    next[4] = (material.emissive?.r ?? 0) * glow;
    next[5] = (material.emissive?.g ?? 0) * glow;
    next[6] = (material.emissive?.b ?? 0) * glow;
    next[7] = normal === NONE ? 1 : material.normalScale?.x ?? 1;
    next[8] = material.roughness ?? 1;
    next[9] = material.metalness ?? 0;
    next[10] = masked ? material.alphaTest || 0.5 : 0;
    words[11] = (material.side === T.DoubleSide ? DOUBLE_SIDED : 0) | (masked ? MASKED : 0) | (see ? BLENDED : 0) | (lit ? 0 : UNLIT) | rankOf(material) | (map && map.wrapS === T.ClampToEdgeWrapping && map.wrapT === T.ClampToEdgeWrapping ? CLAMP : 0) | (own?.thin ? THIN : 0) | (material.blending === T.AdditiveBlending ? ADDED : 0);
    words[12] = color;
    words[13] = normal;
    words[14] = surface;
    words[15] = shine;
    words[16] = 0;
    words[17] = own?.kind ?? 0;
    if (read?.length) {
      const values = new Float32Array((own.values?.length ?? 0) + read.length * 4);
      if (own.values) values.set(own.values);
      read.forEach((id, i) => values[(own.values?.length ?? 0) + i * 4] = id);
      words[18] = this.values.put(material, values);
    } else if (own?.values) words[18] = this.values.put(material, own.values);
    else words[18] = own?.a ?? 0;
    words[19] = own?.b ?? 0;
    return true;
  }
};
var Shapes = class {
  byName = /* @__PURE__ */ new Map();
  byKey = /* @__PURE__ */ new Map();
  parts = /* @__PURE__ */ new Map();
  jobs = [];
  arriving = [];
  next = 1;
  engine;
  constructor(engine) {
    this.engine = engine;
  }
  /** Returns the meshes for this part of the geometry, or nothing while they are not on the GPU yet. */
  find(geometry, start, count, uv, flip, inside, metres, own) {
    const turned = uv?.elements.map((v) => Math.round(v * 1e5) / 1e5).join(",") ?? "";
    const name = `${geometry.id}:${start}:${count}:${flip ? 1 : 0}:${inside ? 1 : 0}:${own?.extra ? own.kind : 0}:${turned}`;
    let shape = this.byName.get(name);
    const version = versionOf(geometry);
    if (!shape) {
      shape = { key: this.next++, version: -1, first: 0, count: -1, part: 0, turn: 0, waits: false, bright: false };
      this.byName.set(name, shape);
      this.byKey.set(shape.key, shape);
      const made = shape;
      geometry.addEventListener("dispose", () => this.drop(name, made));
    }
    if (shape.version !== version && !shape.waits) {
      shape.version = version;
      shape.waits = true;
      this.jobs.push(describe(shape.key, geometry, start, count, uv, flip, inside, metres, own?.extra?.(geometry)));
    }
    return shape.count < 0 ? void 0 : shape;
  }
  arrive(bytes, meshes) {
    this.arriving.push({ part: this.engine.load(bytes), meshes });
  }
  /** Puts finished packs to use. Returns whether there were any. */
  settle() {
    const ready = this.arriving.filter(({ part }) => this.engine.is_shown(part));
    const { dropped } = this;
    this.dropped = false;
    if (!ready.length) return dropped;
    this.arriving = this.arriving.filter((one) => !ready.includes(one));
    for (const { part, meshes } of ready) {
      const first = this.engine.first_mesh(part);
      const shapes = [];
      for (const mesh of meshes) {
        const shape = this.byKey.get(mesh.key);
        if (!shape) continue;
        if (shape.part) this.leave(shape);
        Object.assign(shape, { first: first + mesh.first, count: mesh.count, bright: mesh.bright, part, waits: false });
        shape.turn++;
        shapes.push(shape);
      }
      this.parts.set(part, { shapes, live: shapes.length });
    }
    return true;
  }
  drop(name, shape) {
    if (this.byName.get(name) !== shape) return;
    this.byName.delete(name);
    this.byKey.delete(shape.key);
    if (shape.part) this.leave(shape);
    Object.assign(shape, { part: 0, count: -1 });
    shape.turn++;
    this.dropped = true;
  }
  dropped = false;
  leave(shape) {
    const part = this.parts.get(shape.part);
    if (part && --part.live === 0) this.old.push(shape.part);
  }
  old = [];
  /** Call this after no object uses the replaced meshes any more. */
  sweep() {
    for (const part of this.old) {
      this.engine.unload(part);
      this.parts.delete(part);
    }
    this.old.length = 0;
  }
};
var versionIn = (one) => one ? one.version ?? one.data.version : 0;
function versionOf({ index, attributes }) {
  return versionIn(index) + versionIn(attributes.position) + versionIn(attributes.normal) + versionIn(attributes.uv) + versionIn(attributes.color);
}
function attribute(one) {
  if (!one) return void 0;
  if ("data" in one) {
    const { data, offset } = one;
    return { array: data.array, size: one.itemSize, normalized: one.normalized, stride: data.stride, offset, count: data.count };
  }
  const { array, itemSize, normalized, count } = one;
  return { array, size: itemSize, normalized, stride: itemSize, offset: 0, count };
}
var PARTS = ["position", "normal", "uv", "tangent", "color", "skinIndex", "skinWeight"];
function describe(key, geometry, start, count, uv, flip, inside, metres, extra) {
  const e = uv?.elements;
  return {
    key,
    name: geometry.name || `geometry ${geometry.id}`,
    metres,
    attributes: Object.fromEntries(PARTS.map((name) => [name, attribute(geometry.getAttribute(name))])),
    index: geometry.index?.array,
    start,
    count,
    uv: e && [e[0], e[3], e[6], e[1], e[4], e[7]],
    flip,
    inside,
    extra
  };
}
function rankOf({ polygonOffset, polygonOffsetFactor: factor, polygonOffsetUnits: units }) {
  if (!polygonOffset || (factor || units) >= 0) return 0;
  return DECAL | Math.min(15, Math.max(1, Math.round(-(units || factor)))) << RANK;
}

// web/three/textures.ts
import * as T2 from "three";
var BC7 = 2;
var BC7_SRGB = 3;
var SIZES = [128, 256, 512, 1024, 2048];
var PIECE = 1 << 19;
var NONE2 = 4294967295;
function shelves(counts) {
  return new Uint32Array(
    SIZES.flatMap((size) => {
      const [plain, srgb] = counts[size] ?? [0, 0];
      return [[BC7, size, size, plain], [BC7_SRGB, size, size, srgb]].filter((shelf) => shelf[3] > 0).flat();
    })
  );
}
function fitting(width, height) {
  const longest = Math.max(width, height);
  return SIZES.find((size) => size >= longest * 0.8) ?? SIZES.at(-1);
}
var Textures = class {
  entries = /* @__PURE__ */ new Map();
  byKey = /* @__PURE__ */ new Map();
  live = /* @__PURE__ */ new Set([NONE2]);
  uploads = [];
  /** Pictures that the GPU fits, mips and packs, one after another. */
  pictures = [];
  next = 1;
  engine;
  send;
  missing;
  constructor(engine, send, missing) {
    [this.engine, this.send, this.missing] = [engine, send, missing];
  }
  /** Returns the texture number, `NONE` without a texture, or nothing while it is not on the GPU yet. */
  find(maps, srgb) {
    const used = maps.filter((map) => !!map);
    if (!used.length) return NONE2;
    const name = `${srgb ? "s" : "p"}${maps.map((map) => map?.source.uuid ?? "").join("|")}`;
    let entry = this.entries.get(name);
    const version = used.reduce((sum, map) => sum + map.version + map.source.version, 0);
    if (!entry || entry.version !== version && !entry.waits) entry = this.start(name, entry, maps, version, srgb);
    return entry?.ready ? entry.id : void 0;
  }
  start(name, old, maps, version, srgb) {
    const sizes = maps.flatMap((map) => {
      const image = map?.image;
      return image?.width && image.height ? [fitting(image.width, image.height)] : [];
    });
    const size = Math.max(0, ...sizes);
    if (!size) return old;
    let entry = old;
    if (!entry || entry.wanted !== size) {
      if (entry) this.free(entry);
      const made2 = this.claim(size, srgb);
      if (!made2) return void 0;
      entry = { wanted: size, ...made2, key: this.next++, version, ready: false, waits: true };
      this.entries.set(name, entry);
      this.live.add(entry.id);
      this.byKey.set(entry.key, entry);
    }
    entry.version = version;
    entry.waits = true;
    const made = entry;
    const drop = () => this.drop(name, made);
    for (const map of maps) map?.addEventListener("dispose", drop);
    this.read(entry, maps).catch(() => {
      made.waits = false;
      made.version = -1;
    });
    return entry;
  }
  /** Takes a smaller texture when the shelf for this size is full. */
  claim(size, srgb) {
    for (const fit of SIZES.filter((one) => one <= size).toReversed()) {
      try {
        return { id: this.engine.add_texture(srgb ? BC7_SRGB : BC7, fit, fit), size: fit };
      } catch {
        this.missing(`room for textures of ${fit}${srgb ? " with colour" : ""}`);
      }
    }
    return void 0;
  }
  free(entry) {
    if (!this.byKey.delete(entry.key)) return;
    this.live.delete(entry.id);
    this.uploads = this.uploads.filter((upload) => upload.entry !== entry);
    for (const picture of this.pictures) if (picture.entry === entry && picture.kind === "bitmap") picture.bitmap.close();
    this.pictures = this.pictures.filter((picture) => picture.entry !== entry);
    this.engine.remove_texture(entry.id);
  }
  drop(name, entry) {
    if (this.entries.get(name) === entry) this.entries.delete(name);
    this.free(entry);
  }
  async read(entry, maps) {
    const alone = maps.length === 1 ? maps[0] : void 0;
    const mipmaps = alone?.isCompressedTexture ? alone.mipmaps : [];
    const levels = Math.log2(entry.size) + 1;
    const exact = mipmaps.slice(-levels);
    const whole = exact.length === levels && exact[0].width === entry.size && exact[0].height === entry.size;
    if (alone?.format === T2.RGBA_BPTC_Format && whole) {
      const bytes = new Uint8Array(exact.reduce((sum, mip) => sum + mip.data.byteLength, 0));
      let at = 0;
      for (const { data } of exact) {
        bytes.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), at);
        at += data.byteLength;
      }
      this.arrive(entry.key, bytes);
      return;
    }
    const sources = await Promise.all(maps.map((map) => map ? this.source(map) : void 0));
    const [only] = sources;
    if (sources.length === 1 && only?.kind === "bitmap") {
      if (this.byKey.get(entry.key) === entry) this.pictures.push({ entry, kind: "bitmap", bitmap: only.bitmap, flip: only.flip });
      else only.bitmap.close();
      return;
    }
    const transfer = [];
    for (const source of sources) if (source) transfer.push(source.kind === "bitmap" ? source.bitmap : source.bytes.buffer);
    this.send({ key: entry.key, sources, size: entry.size }, transfer);
  }
  async source(map) {
    const packed = map;
    if (packed.isCompressedTexture) {
      const mip = packed.mipmaps[0];
      if (packed.format === T2.RGBA_BPTC_Format) return { kind: "bc7", bytes: new Uint8Array(mip.data), width: mip.width, height: mip.height };
      this.missing(`compressed texture format ${packed.format}`);
      return void 0;
    }
    const { data, width, height } = map.image;
    if (data) {
      const channels = data.length / (width * height);
      const bytes = map.type === T2.UnsignedByteType ? Uint8Array.from(data) : Uint8Array.from(data, (v) => Math.min(255, Math.max(0, v * 255)));
      return { kind: "bytes", bytes, width, height, channels };
    }
    const bitmap = await createImageBitmap(map.image, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    return { kind: "bitmap", bitmap, flip: map.flipY && !(map.image instanceof ImageBitmap) };
  }
  arrive(key, bytes) {
    const entry = this.byKey.get(key);
    if (entry) this.uploads.push({ entry, bytes, mip: 0, row: 0, at: 0 });
  }
  picture(key, width, height, rgba) {
    const entry = this.byKey.get(key);
    if (entry) this.pictures.push({ entry, kind: "texels", width, height, rgba });
  }
  /** Sends about this many bytes to the GPU. Returns whether a texture became ready. */
  step(budget) {
    let finished = false;
    let left = budget;
    while (left > 0 && this.pictures.length) {
      const picture = this.pictures.shift();
      const { entry } = picture;
      try {
        if (picture.kind === "bitmap") {
          this.engine.pack_bitmap(entry.id, picture.bitmap, picture.flip);
          left -= picture.bitmap.width * picture.bitmap.height * 4;
          picture.bitmap.close();
        } else {
          this.engine.pack_texels(entry.id, picture.width, picture.height, picture.rgba);
          left -= picture.rgba.byteLength;
        }
        [entry.ready, entry.waits] = [true, false];
        finished = true;
      } catch (error) {
        this.missing(`a texture the GPU can pack: ${error instanceof Error ? error.message : String(error)}`);
        [entry.waits, entry.version] = [false, -1];
      }
    }
    while (left > 0 && this.uploads.length) {
      const upload = this.uploads[0];
      const { entry, bytes } = upload;
      const rows2 = Math.ceil(Math.max(1, entry.size >> upload.mip) / 4);
      const line = rows2 * 16;
      const count = Math.min(rows2 - upload.row, Math.max(1, Math.floor(PIECE / line)));
      const length = count * line;
      this.engine.write_texture(entry.id, upload.mip, upload.row, bytes.subarray(upload.at, upload.at + length));
      left -= length;
      upload.at += length;
      upload.row += count;
      if (upload.row === rows2) [upload.mip, upload.row] = [upload.mip + 1, 0];
      if (entry.size >> upload.mip === 0) {
        this.uploads.shift();
        [entry.ready, entry.waits] = [true, false];
        finished = true;
      }
    }
    return finished;
  }
};

// web/three/index.ts
var OBJECT = 17;
var NO_SHADOW = 1;
var COLORED = 1048576;
var BRIGHT = 67108864;
var ONLY_SHADOW = 2097152;
var BENT = 1073741824;
var WHITE = 4294967295;
var STILL_FRAMES = 90;
var LAMPS = 8;
var FAR = 1e5;
var SPRITE = 20;
var SPRITE_PLACES = 2 ** 20;
var depthBits = new Uint32Array(1);
var depthFloat = new Float32Array(depthBits.buffer);
var SPRITE_ADDED = 1;
var SPRITE_PIXELS = 2;
var SPRITE_LINE = 4;
var SPRITE_ROUND = 8;
var NO_TEXTURE = 4294967295;
var rows = (out, at, m) => {
  for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) out[at + row * 4 + column] = m[column * 4 + row];
};
var shut = (c) => Math.round(255 * Math.min(1, Math.max(0, c <= 31308e-7 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)));
var RhoRenderer = class _RhoRenderer {
  engine;
  domElement;
  materials;
  textures;
  shapes;
  workers;
  budget;
  look = {
    ambient: 1,
    fog: 0,
    fogStart: 0,
    exposure: 1,
    shadowDistance: 300,
    contactShade: 1,
    bloom: 0.05,
    sharpen: 0.4,
    grain: 0,
    own: [0, 0, 0, 0],
    air: 0.5,
    samples: 4,
    bend: false
  };
  /** What the scene uses that this renderer does not draw, with one example for each. */
  missing = /* @__PURE__ */ new Map();
  frame = 0;
  reshaped = false;
  arrived = true;
  live = /* @__PURE__ */ new Map();
  movingWords = new Uint32Array(0);
  bones;
  boneCount = 0;
  matrix = new T3.Matrix4();
  turned = new T3.Matrix4();
  color = new T3.Color();
  lit;
  lamps = [];
  lampsOn = false;
  nextWorker = 0;
  /** The layers that cast shadows in the light of the sun. */
  casting = new T3.Layers();
  view = new T3.Frustum();
  sprites = new Float32Array(SPRITE * 256);
  spriteWords = new Uint32Array(this.sprites.buffer);
  spriteCount = 0;
  spriteDepths = [];
  spriteOrder = new Float64Array(0);
  spriteOut = new Uint32Array(0);
  shown = 0;
  point = new T3.Vector3();
  other = new T3.Vector3();
  scene;
  camera;
  static async open(options) {
    await __wbg_init({ module_or_path: options.wasm });
    const { room } = options;
    const numbers = [
      room.vertices,
      room.triangles,
      room.clusters,
      room.meshes,
      room.objects,
      room.materials,
      room.skinned,
      room.seenClusters,
      room.seenTriangles,
      room.moving,
      room.bones
    ];
    const engine = await open(options.canvas, shelves(options.textures), new Uint32Array(numbers), options.shading);
    return new _RhoRenderer(engine, options);
  }
  constructor(engine, { canvas, maker, budget = 4 << 20, room }) {
    this.engine = engine;
    this.domElement = canvas;
    this.budget = budget;
    this.bones = new Float32Array(room.bones * 12);
    this.movingWords = new Uint32Array(room.moving * OBJECT);
    const miss = (what) => this.miss(what, "texture");
    this.textures = new Textures(engine, (job, transfer) => this.ask({ kind: "texture", job }, transfer), miss);
    this.materials = new Materials(engine, this.textures);
    this.shapes = new Shapes(engine);
    this.workers = [maker(), maker()];
    for (const worker of this.workers) worker.addEventListener("message", ({ data }) => this.hear(data));
  }
  ask(message, transfer = []) {
    const worker = message.kind === "meshes" ? 0 : this.nextWorker++ % this.workers.length;
    this.workers[worker].postMessage(message, transfer);
  }
  hear(message) {
    if (message.kind === "pack") this.shapes.arrive(message.bytes, message.meshes);
    else if (message.kind === "picture") this.textures.picture(message.key, message.width, message.height, message.rgba);
    else if (message.kind === "problem") console.error(`rho: ${message.text}`);
  }
  miss(what, example) {
    if (!this.missing.has(what)) this.missing.set(what, example);
  }
  setSize(width, height) {
    [this.domElement.width, this.domElement.height] = [width, height];
    this.engine.resize(width, height);
  }
  /** `curve` turns linear light into a finished sRGB colour. */
  setFilm(curve) {
    const light = film_inputs();
    for (let i = 0; i < light.length; i += 3) light.set(curve(light[i], light[i + 1], light[i + 2]), i);
    this.engine.film(light);
  }
  /** Four bytes for each texel. Each colour is the square root of a quarter of the light. */
  setRoomTexels(slot, [width, height, depth], texels) {
    this.engine.room_texels(slot, width, height, depth, texels);
  }
  setRooms(rooms) {
    this.engine.rooms(new Float32Array(rooms.flatMap(({ low, weight, size, gain }) => [...low, weight, ...size, gain])));
  }
  render(scene, camera) {
    this.frame++;
    if (scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    [this.scene, this.camera] = [scene, camera];
    this.matrix.multiplyMatrices(camera.projectionMatrix, this.turned.copy(camera.matrixWorld).invert());
    this.view.setFromProjectionMatrix(this.matrix, camera.coordinateSystem, camera.reversedDepth);
    this.engine.step(this.budget);
    const textured = this.textures.step(this.budget);
    this.reshaped = this.shapes.settle();
    this.arrived ||= textured || this.reshaped;
    this.boneCount = 0;
    this.lit = void 0;
    this.lamps.length = 0;
    this.spriteCount = 0;
    this.spriteDepths.length = 0;
    this.walk(scene, camera.layers);
    this.sendSprites();
    this.arrived = false;
    let moving = 0;
    for (const [mesh, record] of this.live) {
      if (record.frame !== this.frame) {
        this.release(record);
        this.live.delete(mesh);
      } else if (record.moving && record.objects) {
        const { words } = record;
        if ((moving + record.objects) * OBJECT > this.movingWords.length) {
          this.miss("more moving objects than the room has", mesh.name);
          continue;
        }
        this.movingWords.set(words, moving * OBJECT);
        moving += record.objects;
      }
    }
    this.shapes.sweep();
    this.engine.set_moving(this.movingWords.subarray(0, moving * OBJECT));
    if (this.boneCount) this.engine.set_bones(this.bones.subarray(0, this.boneCount * 12));
    if (this.shapes.jobs.length) {
      this.ask({ kind: "meshes", jobs: this.shapes.jobs });
      this.shapes.jobs = [];
    }
    this.light(camera);
    this.engine.draw();
  }
  light(camera) {
    const { look, lit } = this;
    const sun = [0, 1, 0, 0, 0, 0];
    if (lit) {
      const from = lit.matrixWorld.elements;
      const to = lit.target.matrixWorld.elements;
      const away = new T3.Vector3(from[12] - to[12], from[13] - to[13], from[14] - to[14]).normalize();
      const power = lit.intensity;
      sun.splice(0, 6, away.x, away.y, away.z, lit.color.r * power, lit.color.g * power, lit.color.b * power);
    }
    const { ambient, fog, fogStart, exposure, shadowDistance, contactShade, bloom, sharpen, grain, own, air, samples, bend } = look;
    this.engine.look(new Float32Array([...sun, ambient, fog, fogStart, exposure, shadowDistance, contactShade, bloom, sharpen, grain, ...own, air, samples, Number(bend)]));
    if (this.lamps.length || this.lampsOn) this.engine.lamps(new Float32Array(this.lamps.flatMap((lamp) => lampNumbers(lamp, camera))));
    this.lampsOn = this.lamps.length > 0;
    const e = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    const tall = 2 * Math.atan(1 / p[5]);
    this.engine.camera(new Float32Array([e[12], e[13], e[14], -e[8], -e[9], -e[10], e[4], e[5], e[6], tall, camera.near, -p[8], -p[9]]));
  }
  walk(object, layers) {
    if (!object.visible) return;
    if (object.isMesh) {
      const seen = object.layers.test(layers);
      const casts = object.castShadow && object.layers.test(this.casting);
      if (seen || casts) this.call(object, seen);
      if (seen || casts) this.mesh(object, (casts ? 0 : NO_SHADOW) | (seen ? 0 : ONLY_SHADOW));
    } else if (object.isDirectionalLight) {
      const light = object;
      if (!light.castShadow) this.lamp(light);
      else if (light.intensity > (this.lit?.intensity ?? 0)) {
        this.lit = light;
        const own = light.shadow.camera.layers;
        this.casting = own.mask === 1 ? layers : own;
      }
    } else if (object.isSpotLight || object.isPointLight) {
      this.lamp(object);
    } else if (object.isSprite) {
      if (object.layers.test(layers)) this.sprite(object);
    } else if (object.isPoints) {
      if (object.layers.test(layers)) this.points(object);
    } else if (object.isLineSegments) {
      if (object.layers.test(layers)) this.lines(object);
    } else if (object.isLine) {
      this.miss(object.type, object.name);
    }
    const { children } = object;
    for (let i = 0; i < children.length; i++) this.walk(children[i], layers);
  }
  /** Room for one more sprite at this place. Returns where its words start. */
  addSprite(place) {
    if ((this.spriteCount + 1) * SPRITE > this.sprites.length) {
      const bigger = new Float32Array(this.sprites.length * 2);
      bigger.set(this.sprites);
      this.sprites = bigger;
      this.spriteWords = new Uint32Array(bigger.buffer);
    }
    const at = this.spriteCount++ * SPRITE;
    this.spriteDepths.push(place.distanceToSquared(this.camera.position));
    this.sprites[at] = place.x;
    this.sprites[at + 1] = place.y;
    this.sprites[at + 2] = place.z;
    this.sprites.fill(0, at + 3, at + SPRITE);
    this.spriteWords[at + 16] = NO_TEXTURE;
    this.sprites[at + 19] = 1;
    return at;
  }
  /** The texture of a sprite, `NO_TEXTURE`, or nothing while it is on its way. */
  spriteTexture(map) {
    return this.textures.find([map], map?.colorSpace !== T3.NoColorSpace && map?.colorSpace !== T3.LinearSRGBColorSpace);
  }
  sprite(sprite) {
    const { material, matrixWorld } = sprite;
    const texture = this.spriteTexture(material.map);
    if (texture === void 0) return;
    if (sprite.center.x !== 0.5 || sprite.center.y !== 0.5) this.miss("sprites with another center", sprite.name);
    if (!material.sizeAttenuation) this.miss("sprites without size attenuation", sprite.name);
    const at = this.addSprite(this.point.setFromMatrixPosition(matrixWorld));
    const e = matrixWorld.elements;
    const wide = Math.hypot(e[0], e[1], e[2]);
    const { r, g, b } = material.color;
    const { sprites } = this;
    sprites[at + 3] = wide;
    sprites[at + 4] = r;
    sprites[at + 5] = g;
    sprites[at + 6] = b;
    sprites[at + 7] = material.opacity;
    sprites[at + 11] = material.rotation;
    this.spriteWords[at + 16] = texture;
    this.spriteWords[at + 17] = material.blending === T3.AdditiveBlending ? SPRITE_ADDED : 0;
    this.sprites[at + 19] = Math.hypot(e[4], e[5], e[6]) / wide;
  }
  points(points) {
    const material = points.material;
    const own = shadingOf(material);
    const plain = material.isPointsMaterial ? material : void 0;
    if (!own?.kind && !plain) return this.miss("points without own shading", points.name);
    const texture = this.spriteTexture(plain?.map ?? null);
    if (texture === void 0) return;
    const { geometry, matrixWorld } = points;
    const place = geometry.getAttribute("position");
    const colors = plain?.vertexColors ? geometry.getAttribute("color") : void 0;
    const first = geometry.drawRange.start;
    const last = Math.min(place.count, first + geometry.drawRange.count);
    const tall = Math.tan(T3.MathUtils.degToRad(this.camera.fov) / 2) / this.camera.zoom;
    const size = plain ? plain.sizeAttenuation ? plain.size * tall : plain.size : 1;
    const flags = (material.blending === T3.AdditiveBlending ? SPRITE_ADDED : 0) | (plain && !plain.sizeAttenuation ? SPRITE_PIXELS : 0) | (own ? SPRITE_PIXELS : 0);
    const { r, g, b } = plain?.color ?? { r: 1, g: 1, b: 1 };
    for (let i = first; i < last; i++) {
      const at = this.addSprite(this.point.fromBufferAttribute(place, i).applyMatrix4(matrixWorld));
      const sprites = this.sprites;
      sprites[at + 3] = size;
      sprites[at + 4] = colors ? r * colors.getX(i) : r;
      sprites[at + 5] = colors ? g * colors.getY(i) : g;
      sprites[at + 6] = colors ? b * colors.getZ(i) : b;
      sprites[at + 7] = material.opacity;
      this.spriteWords[at + 16] = texture;
      this.spriteWords[at + 17] = flags;
      if (own?.kind) {
        this.spriteWords[at + 18] = own.kind;
        const v = own.sprite?.(geometry, i);
        if (v) {
          for (let k = 0; k < 4; k++) sprites[at + 12 + k] = v[k] ?? 0;
          if (v.length > 4) {
            sprites[at + 3] = v[4];
            sprites[at + 11] = v[5] ?? 0;
            this.spriteWords[at + 17] = flags & ~SPRITE_PIXELS;
          }
        }
      }
    }
  }
  lines(lines) {
    const material = lines.material;
    if (!material.isLineBasicMaterial) return this.miss("lines without a basic material", lines.name);
    const { geometry, matrixWorld } = lines;
    const place = geometry.getAttribute("position");
    const colors = material.vertexColors ? geometry.getAttribute("color") : void 0;
    const first = geometry.drawRange.start;
    const last = Math.min(place.count, first + geometry.drawRange.count);
    const own = shadingOf(material);
    const flags = SPRITE_LINE | (own?.kind ? 0 : SPRITE_PIXELS | SPRITE_ROUND) | (material.blending === T3.AdditiveBlending ? SPRITE_ADDED : 0);
    const { r, g, b } = material.color;
    for (let i = first; i + 1 < last; i += 2) {
      this.point.fromBufferAttribute(place, i).applyMatrix4(matrixWorld);
      this.other.fromBufferAttribute(place, i + 1).applyMatrix4(matrixWorld);
      const at = this.addSprite(this.point);
      this.spriteDepths[this.spriteDepths.length - 1] = Math.min(this.spriteDepths.at(-1), this.other.distanceToSquared(this.camera.position));
      this.sprites[at + 3] = own?.kind ? own.a ?? 1 : 2 * material.linewidth;
      this.spriteWords[at + 18] = own?.kind ?? 0;
      const { sprites, other } = this;
      sprites[at + 4] = colors ? r * colors.getX(i) : r;
      sprites[at + 5] = colors ? g * colors.getY(i) : g;
      sprites[at + 6] = colors ? b * colors.getZ(i) : b;
      sprites[at + 7] = material.opacity;
      sprites[at + 8] = other.x;
      sprites[at + 9] = other.y;
      sprites[at + 10] = other.z;
      this.spriteWords[at + 17] = flags;
    }
  }
  /** Sends the sprites from the farthest to the nearest. */
  sendSprites() {
    const count = this.spriteCount;
    if (!count && !this.shown) return;
    this.shown = count;
    if (this.spriteOrder.length < count) this.spriteOrder = new Float64Array(count * 2);
    const keys = this.spriteOrder.subarray(0, count);
    for (let i = 0; i < count; i++) {
      depthFloat[0] = this.spriteDepths[i];
      keys[i] = depthBits[0] * SPRITE_PLACES + i;
    }
    keys.sort();
    if (this.spriteOut.length < count * SPRITE) this.spriteOut = new Uint32Array(count * SPRITE * 2);
    const words = this.spriteOut;
    const { spriteWords } = this;
    for (let i = 0; i < count; i++) {
      const from = keys[count - 1 - i] % SPRITE_PLACES * SPRITE;
      for (let k = 0, to = i * SPRITE; k < SPRITE; k++) words[to + k] = spriteWords[from + k];
    }
    this.engine.sprites(words.subarray(0, count * SPRITE));
  }
  /** The number that `read_texture` knows this texture by, or nothing while it is on its way to the GPU. */
  textureNumber(map) {
    return this.textures.find([map], map.colorSpace === T3.SRGBColorSpace);
  }
  /** Keeps numbers for the game's shading in `own_values` while `owner` lives. Returns the first group. */
  keepValues(owner, values) {
    return this.materials.values.put(owner, values);
  }
  /** Numbers that the game's shading reads from the start of `own_values`, four in each group. */
  setGlobals(values) {
    if (values.length > GLOBALS * 4) throw new Error(`the game's own numbers for the frame fit in ${GLOBALS} groups`);
    this.engine.values(0, values);
  }
  /** A volume that the game's shading reads as `own_volume_a` (slot 0) to `own_volume_d` (slot 3). */
  setVolume(slot, texture) {
    const { data, width, height, depth } = texture.image;
    if (!data) throw new Error("a volume needs its texels");
    this.engine.volume(slot, width, height, depth, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  /** An image that the game's shading reads as `own_image_a` (slot 0) or `own_image_b` (slot 1), with `volume_sampler`. */
  setImage(slot, texture) {
    const { data, width, height } = texture.image;
    if (!data) throw new Error("an image needs its texels");
    this.engine.image(slot, width, height, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  lamp(light) {
    if (light.intensity <= 0) return;
    if (this.lamps.length < LAMPS) this.lamps.push(light);
    else this.miss("more lamps than the engine has", light.name);
  }
  /** Runs what the game itself added to a mesh for each frame that shows it. */
  call(mesh, seen) {
    const own = mesh.intersectsFrustum;
    const asks = own !== void 0 && own !== T3.Mesh.prototype.intersectsFrustum;
    const { onBeforeRender } = mesh;
    const hooked = seen && onBeforeRender !== T3.Object3D.prototype.onBeforeRender;
    if (!asks && !hooked) return;
    if (mesh.frustumCulled && !(asks ? own.call(mesh, this.view) : this.view.intersectsObject(mesh))) return;
    if (hooked) onBeforeRender.call(mesh, this, this.scene, this.camera, mesh.geometry, mesh.material, null);
  }
  mesh(mesh, flags) {
    const { geometry, material } = mesh;
    for (const one of Array.isArray(material) ? material : [material]) {
      if (one.isShaderMaterial && !shadingOf(one)) this.miss("shader materials without own shading", mesh.name || one.name);
    }
    const many = mesh.isInstancedMesh ? mesh : void 0;
    const bent = mesh.isSkinnedMesh ? mesh : void 0;
    let record = this.live.get(mesh);
    if (!record) {
      record = blank(mesh);
      record.moving = !!bent;
      this.live.set(mesh, record);
    }
    record.frame = this.frame;
    const version = versionOf(geometry);
    const copies = many ? many.count : 1;
    const { elements } = mesh.matrixWorld;
    const { world } = record;
    let moved = false;
    for (let i = 0; i < 16; i++) {
      if (world[i] !== Math.fround(elements[i])) {
        world[i] = elements[i];
        moved = true;
      }
    }
    const matrices = many?.instanceMatrix.version ?? 0;
    const tints = many?.instanceColor?.version ?? 0;
    let turns = 0;
    if (Array.isArray(material)) for (const one of material) turns += this.materials.wear(one, this.frame)?.turn ?? 0;
    else turns = this.materials.wear(material, this.frame)?.turn ?? 0;
    const other = record.geometry !== geometry || record.version !== version || record.material !== material || record.copies !== copies || record.turns !== turns || record.flags !== flags || this.reshaped && turnsOf(record.shapes) !== record.shapeTurns || record.waits && this.arrived;
    const changed = moved || record.matrices !== matrices || record.tints !== tints;
    if (!other && !changed && !bent) {
      if (record.moving && ++record.still > STILL_FRAMES) this.settleDown(record);
      return;
    }
    const steady = changed && !other && record.still < 2 && record.objects > 0;
    record.still = changed ? 0 : record.still + 1;
    Object.assign(record, { geometry, version, material, copies, turns, matrices, tints, flags });
    if (steady && !record.moving) {
      this.release(record);
      record.moving = true;
    }
    const backward = record.backward;
    if (other || !record.pieces || moved && mesh.matrixWorld.determinant() < 0 !== backward) this.fill(record, many, bent);
    else this.write(record, many, bent, record.pieces);
    if (!record.moving) this.place(record);
  }
  /** Writes the record's objects. It stays as it was while something it needs is on its way. */
  fill(record, many, bent) {
    const { object: mesh, copies } = record;
    const { list, waits } = this.piecesOf(mesh);
    record.waits = waits;
    record.pieces = void 0;
    if (waits) return;
    const pieces = list.filter(({ worn }) => !worn.hidden);
    const objects = pieces.reduce((sum, { shape }) => sum + shape.count * copies, 0);
    if (record.words.length !== objects * OBJECT) {
      this.release(record);
      record.words = new Uint32Array(objects * OBJECT);
      record.floats = new Float32Array(record.words.buffer);
    }
    record.objects = objects;
    record.shapes = list.map(({ shape }) => shape);
    record.shapeTurns = turnsOf(record.shapes);
    record.pieces = pieces;
    record.backward = mesh.matrixWorld.determinant() < 0;
    this.write(record, many, bent, pieces);
  }
  write(record, many, bent, pieces) {
    const { object: mesh, copies, words, floats } = record;
    const bones = bent ? this.pose(bent) : 0;
    let at = 0;
    for (let copy = 0; copy < copies; copy++) {
      let { matrixWorld } = mesh;
      let tint = WHITE;
      if (many) {
        this.matrix.fromArray(many.instanceMatrix.array, copy * 16);
        matrixWorld = this.turned.multiplyMatrices(mesh.matrixWorld, this.matrix);
        if (many.instanceColor) {
          const { r, g, b } = this.color.fromArray(many.instanceColor.array, copy * 3);
          if (Math.max(r, g, b) > 1.01) this.miss("instance colours above 1", mesh.name);
          tint = (shut(r) | shut(g) << 8 | shut(b) << 16 | 4278190080) >>> 0;
        }
      } else if (bent) {
        matrixWorld = this.turned.multiplyMatrices(mesh.matrixWorld, bent.bindMatrixInverse);
      }
      for (const { shape, worn, colored, each } of pieces) {
        const { first, count, bright } = shape;
        const flags = record.flags | (colored && !bent ? bright ? COLORED | BRIGHT : COLORED : 0) | (bent ? BENT : 0);
        for (let i = 0; i < count; i++, at += OBJECT) {
          rows(floats, at, matrixWorld.elements);
          words[at + 12] = first + i;
          words[at + 13] = each ? (tint & 16777215 | Math.round(each(mesh, copy) * 255) << 24) >>> 0 : tint;
          words[at + 14] = bones;
          words[at + 15] = flags;
          words[at + 16] = worn.index;
        }
      }
    }
  }
  /** Loads everything that the group needs. Returns whether all of it is on the GPU. */
  prepare(root) {
    let ready = true;
    root.traverse((object) => {
      if (!object.isMesh) return;
      const mesh = object;
      mesh.updateWorldMatrix(true, false);
      const pieces = this.piecesOf(mesh);
      ready &&= !pieces.waits;
    });
    return ready;
  }
  /** The length of one unit of the mesh in the world. */
  sizeOf(mesh) {
    const size = mesh.matrixWorld.getMaxScaleOnAxis() || 1;
    if (!mesh.isInstancedMesh) return size;
    const { instanceMatrix, count } = mesh;
    let most = 0;
    for (let i = 0; i < Math.min(count, 16); i++) most = Math.max(most, this.matrix.fromArray(instanceMatrix.array, i * 16).getMaxScaleOnAxis());
    return size * (most || 1);
  }
  piecesOf(mesh) {
    const { geometry, material } = mesh;
    const backward = mesh.matrixWorld.determinant() < 0;
    const { drawRange } = geometry;
    const whole = { start: 0, count: Infinity, materialIndex: 0 };
    const metres = this.sizeOf(mesh);
    const list = [];
    let waits = false;
    for (const group of Array.isArray(material) ? geometry.groups : [whole]) {
      const one = Array.isArray(material) ? material[group.materialIndex ?? 0] : material;
      if (!one) continue;
      const worn = this.materials.wear(one, this.frame);
      const start = Math.max(group.start, drawRange.start);
      const end = Math.min(group.start + group.count, drawRange.start + drawRange.count);
      const map = one.map ?? one.normalMap;
      if (map?.matrixAutoUpdate) map.updateMatrix();
      const uv = map && !same(map.matrix) ? map.matrix : void 0;
      const inside = one.side === T3.BackSide;
      const own = shadingOf(one);
      const shape = this.shapes.find(geometry, start, Math.min(end - start, 4294967280), uv, inside !== backward, inside, metres, own);
      if (worn && shape) list.push({ shape, worn, colored: one.vertexColors && !!geometry.attributes.color, each: own?.each });
      else waits = true;
    }
    return { list, waits };
  }
  pose(mesh) {
    const { skeleton } = mesh;
    skeleton.update();
    const first = this.boneCount;
    const count = skeleton.bones.length;
    if ((first + count) * 12 > this.bones.length) {
      this.miss("more bones than the room has", mesh.name);
      return 0;
    }
    for (let i = 0; i < count; i++) {
      this.matrix.fromArray(skeleton.boneMatrices, i * 16).multiply(mesh.bindMatrix);
      rows(this.bones, (first + i) * 12, this.matrix.elements);
    }
    this.boneCount += count;
    return first;
  }
  place(record) {
    if (!record.objects) return;
    if (record.first >= 0) {
      this.engine.set_objects(record.first, record.words);
      return;
    }
    try {
      record.first = this.engine.add_objects(record.words);
    } catch (error) {
      this.miss(String(error), record.object.name);
    }
  }
  settleDown(record) {
    record.moving = false;
    this.place(record);
  }
  release(record) {
    if (record.first >= 0) this.engine.remove_objects(record.first, record.objects);
    record.first = -1;
  }
  /** Starts or stops reading back pass times and counts for `stats`. Off at the start, since it costs time each frame. */
  measure(on) {
    this.engine.measure(on);
  }
  /** The last frame measured, a few frames late, once `measure(true)` was called. */
  stats() {
    const passes = Object.fromEntries(
      this.engine.passes().trim().split("\n").map((line) => line.split("	")).map(([name, ms]) => [name, Number(ms)])
    );
    const [clusters, triangles, lost] = this.engine.counts();
    return { passes, clusters, triangles, lost, objects: this.live.size, waiting: this.shapes.arriving.length + this.textures.uploads.length + this.textures.pictures.length };
  }
};
function lampNumbers(light, camera) {
  const color = [light.color.r, light.color.g, light.color.b].map((c) => c * light.intensity);
  const place = new T3.Vector3().setFromMatrixPosition(light.matrixWorld);
  if (light.isPointLight) {
    const { distance: distance2, decay: decay2 } = light;
    return [...place, distance2 || FAR, ...color, decay2, 0, -1, 0, -2, -1];
  }
  const { target } = light;
  const toward = new T3.Vector3().setFromMatrixPosition(target.matrixWorld).sub(place).normalize();
  if (light.isDirectionalLight) {
    place.setFromMatrixPosition(camera.matrixWorld).addScaledVector(toward, -FAR / 10);
    return [...place, FAR, ...color, 0, ...toward, -2, -1];
  }
  const { distance, decay, angle, penumbra } = light;
  return [...place, distance || FAR, ...color, decay, ...toward, Math.cos(angle), Math.cos(angle * (1 - penumbra))];
}
var turnsOf = (shapes) => shapes.reduce((sum, { turn }) => sum + turn, 0);
var same = ({ elements: e }) => e[0] === 1 && e[4] === 1 && !e[1] && !e[3] && !e[6] && !e[7];
function blank(object) {
  return {
    object,
    frame: 0,
    geometry: object.geometry,
    version: -1,
    material: object.material,
    turns: 0,
    copies: 0,
    matrices: -1,
    tints: -1,
    flags: 0,
    shapeTurns: 0,
    words: new Uint32Array(0),
    floats: new Float32Array(0),
    objects: 0,
    first: -1,
    moving: false,
    still: 0,
    world: new Float32Array(16),
    shapes: [],
    waits: true,
    pieces: void 0,
    backward: false
  };
}
export {
  RhoRenderer
};
