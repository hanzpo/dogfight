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
  film(colors2) {
    const ptr0 = passArrayF32ToWasm0(colors2, wasm.__wbindgen_malloc);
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
  set_bones(rows) {
    const ptr0 = passArrayF32ToWasm0(rows, wasm.__wbindgen_malloc);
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
  add(name, metres, indices2, positions, normals, uvs, tangents, colors2, joints, weights2, extra) {
    const val11 = +metres;
    let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9;
    try {
      ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      len0 = WASM_VECTOR_LEN;
      ptr1 = passArray32ToWasm0(indices2, wasm.__wbindgen_malloc);
      len1 = WASM_VECTOR_LEN;
      ptr2 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
      len2 = WASM_VECTOR_LEN;
      ptr3 = passArrayF32ToWasm0(normals, wasm.__wbindgen_malloc);
      len3 = WASM_VECTOR_LEN;
      ptr4 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
      len4 = WASM_VECTOR_LEN;
      ptr5 = passArrayF32ToWasm0(tangents, wasm.__wbindgen_malloc);
      len5 = WASM_VECTOR_LEN;
      ptr6 = passArray32ToWasm0(colors2, wasm.__wbindgen_malloc);
      len6 = WASM_VECTOR_LEN;
      ptr7 = passArray8ToWasm0(joints, wasm.__wbindgen_malloc);
      len7 = WASM_VECTOR_LEN;
      ptr8 = passArray8ToWasm0(weights2, wasm.__wbindgen_malloc);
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
function open_bc7(width, height, blocks) {
  const val2 = +width;
  const val3 = +height;
  const ptr0 = passArray8ToWasm0(blocks, wasm.__wbindgen_malloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.open_bc7(val2, val3, ptr0, len0);
  var v4 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
  wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
  return v4;
}
function resize(width, height, rgba, new_width, new_height, srgb) {
  const val2 = +width;
  const val3 = +height;
  const val4 = +new_width;
  const val5 = +new_height;
  const val6 = +srgb;
  const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
  const len0 = WASM_VECTOR_LEN;
  const ret = wasm.resize(val2, val3, ptr0, len0, val4, val5, val6);
  var v7 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
  wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
  return v7;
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

// web/three/maker.ts
var post = (message, transfer = []) => self.postMessage(message, { transfer });
var NO_FLOATS = new Float32Array();
var NO_BYTES = new Uint8Array();
var NO_WORDS = new Uint32Array();
function most(array) {
  if (array instanceof Uint8Array || array instanceof Uint8ClampedArray) return 255;
  if (array instanceof Uint16Array) return 65535;
  if (array instanceof Int16Array) return 32767;
  if (array instanceof Int8Array) return 127;
  return 1;
}
function floats(from, size) {
  if (!from) return NO_FLOATS;
  const { array, stride, offset, count } = from;
  if (array instanceof Float32Array && from.size === size && stride === size && offset === 0) return array.subarray(0, count * size);
  const out = new Float32Array(count * size);
  const scale = from.normalized ? 1 / most(array) : 1;
  const given = Math.min(size, from.size);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < given; j++) out[i * size + j] = Math.max(array[i * stride + offset + j] * scale, from.normalized ? -1 : -Infinity);
    if (size === 4 && given === 3) out[i * 4 + 3] = 1;
  }
  return out;
}
var shut = (c) => Math.round(255 * Math.min(1, Math.max(0, c <= 31308e-7 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)));
function colors(from, bright) {
  if (!from) return NO_WORDS;
  const values = floats(from, 4);
  const part = bright ? 0.25 : 1;
  return Uint32Array.from({ length: from.count }, (_, i) => {
    const [r, g, b, a] = values.subarray(i * 4, i * 4 + 4);
    return (shut(r * part) | shut(g * part) << 8 | shut(b * part) << 16 | Math.round(Math.min(1, Math.max(0, a)) * 255) << 24) >>> 0;
  });
}
function isBright(from) {
  return from?.array instanceof Float32Array && from.array.some((value) => value > 1.001);
}
function weights(from) {
  const values = floats(from, 4);
  const out = new Uint8Array(values.length);
  for (let i = 0; i < values.length; i += 4) {
    const sum = values[i] + values[i + 1] + values[i + 2] + values[i + 3] || 1;
    let left = 255;
    let largest = i;
    for (let j = i; j < i + 4; j++) {
      out[j] = Math.round(values[j] / sum * 255);
      left -= out[j];
      if (values[j] > values[largest]) largest = j;
    }
    out[largest] += left;
  }
  return out;
}
function indices({ index, start, count, flip, attributes }) {
  const end = Math.min(start + count, index ? index.length : attributes.position.count);
  const out = new Uint32Array(Math.max(0, Math.floor((end - start) / 3) * 3));
  for (let i = 0; i < out.length; i++) out[i] = index ? index[start + i] : start + i;
  if (flip) for (let i = 0; i < out.length; i += 3) [out[i], out[i + 1]] = [out[i + 1], out[i]];
  return out;
}
function moved(uvs, rows) {
  if (!rows || !uvs.length) return uvs;
  const [a, b, c, d, e, f] = rows;
  const out = new Float32Array(uvs.length);
  for (let i = 0; i < uvs.length; i += 2) {
    const [u, v] = [uvs[i], uvs[i + 1]];
    out[i] = a * u + b * v + c;
    out[i + 1] = d * u + e * v + f;
  }
  return out;
}
var PACK_VERTICES = 6e4;
function meshes(jobs) {
  let maker = new Maker();
  let vertices = 0;
  let made = [];
  for (const job of jobs) {
    const { attributes: list } = job;
    const first = maker.meshes();
    const bent = !!list.skinIndex;
    const bright = !bent && isBright(list.color);
    const count = maker.add(
      job.name,
      job.metres,
      indices(job),
      floats(list.position, 3),
      job.inside ? floats(list.normal, 3).map((v) => -v) : floats(list.normal, 3),
      moved(floats(list.uv, 2), job.uv),
      floats(list.tangent, 4),
      bent ? NO_WORDS : colors(list.color, bright),
      bent ? Uint8Array.from(floats(list.skinIndex, 4)) : NO_BYTES,
      bent ? weights(list.skinWeight) : NO_BYTES,
      job.extra ?? NO_BYTES
    );
    made.push({ key: job.key, first, count, bright });
    if (count > 400) console.log(`rho: ${job.name} has ${count} blocks, ${indices(job).length / 3} triangles`);
    vertices += list.position.count;
    if (vertices < PACK_VERTICES) continue;
    send(maker, made);
    [maker, made, vertices] = [new Maker(), [], 0];
  }
  if (made.length) send(maker, made);
  else maker.free();
}
function send(maker, made) {
  const bytes = maker.finish();
  post({ kind: "pack", bytes, meshes: made }, [bytes.buffer]);
}
var canvas;
function open(source) {
  if (source.kind === "bc7") {
    const { width: width2, height: height2, bytes } = source;
    return { width: width2, height: height2, rgba: open_bc7(width2, height2, bytes) };
  }
  if (source.kind === "bytes") {
    const { width: width2, height: height2, bytes, channels } = source;
    if (channels === 4) return { width: width2, height: height2, rgba: bytes };
    const rgba = new Uint8Array(width2 * height2 * 4).fill(255);
    for (let i = 0; i < width2 * height2; i++)
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = bytes[i * channels + Math.min(c, channels - 1)];
    return { width: width2, height: height2, rgba };
  }
  const { bitmap, flip } = source;
  const { width, height } = bitmap;
  canvas ??= new OffscreenCanvas(1, 1);
  [canvas.width, canvas.height] = [width, height];
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (flip) context.setTransform(1, 0, 0, -1, 0, height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = context.getImageData(0, 0, width, height);
  return { width, height, rgba: new Uint8Array(data.buffer) };
}
function together(pictures, size) {
  const rgba = new Uint8Array(size * size * 4).fill(255);
  pictures.forEach((picture, channel) => {
    if (!picture) return;
    const { width, height } = picture;
    const same = width === size && height === size;
    const from = same ? picture.rgba : resize(width, height, picture.rgba, size, size, false);
    for (let i = 0; i < size * size; i++) rgba[i * 4 + channel] = from[i * 4 + channel];
  });
  return { width: size, height: size, rgba };
}
function texture({ key, sources, size }) {
  const pictures = sources.map((source) => source && open(source));
  const { width, height, rgba } = pictures.length === 1 ? pictures[0] : together(pictures, size);
  post({ kind: "picture", key, width, height, rgba }, [rgba.buffer]);
}
var started = __wbg_init().then(() => post({ kind: "ready" }));
self.addEventListener("message", async ({ data }) => {
  await started;
  try {
    if (data.kind === "meshes") meshes(data.jobs);
    else texture(data.job);
  } catch (error) {
    post({ kind: "problem", text: error instanceof Error ? error.stack ?? error.message : String(error) });
  }
});
