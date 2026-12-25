var __defProp = Object.defineProperty;
var __export = (target2, all) => {
  for (var name in all)
    __defProp(target2, name, { get: all[name], enumerable: true });
};

// node_modules/vgpu/dist/index.js
var dist_exports = {};
__export(dist_exports, {
  Geometry: () => Geometry,
  Uniform: () => Uniform,
  VGPUError: () => VGPUError2,
  bundle: () => bundle,
  clock: () => clock2,
  compute: () => compute,
  draw: () => draw,
  effect: () => effect,
  frame: () => frame,
  frameLoop: () => frameLoop,
  geometry: () => geometry,
  init: () => init,
  initFromDevice: () => initFromDevice,
  isShaderFunctionExport: () => isShaderFunctionExport,
  pingPong: () => pingPong,
  pingPongStorage: () => pingPongStorage,
  sampler: () => sampler2,
  storage: () => storage2,
  surface: () => surface,
  target: () => target,
  texture: () => texture2,
  timer: () => timer,
  uniforms: () => uniforms,
  visibility: () => visibility
});

// node_modules/@vgpu/core/dist/errors.js
var VGPUError = class extends Error {
  code;
  severity;
  fix;
  where;
  cause;
  detail;
  constructor(data) {
    super(data.message, { cause: data.cause });
    this.name = "VGPUError";
    this.code = data.code;
    this.severity = data.severity ?? "error";
    this.fix = data.fix;
    this.where = data.where;
    this.cause = data.cause;
    this.detail = data.detail;
  }
};
var ValidationError = class extends VGPUError {
  constructor(data) {
    super({ ...data, severity: "error" });
    this.name = "ValidationError";
  }
};
function unsupportedFeaturesError(missing) {
  return new VGPUError({
    code: "VGPU-FEATURE-UNSUPPORTED",
    message: `Adapter does not support requested feature(s): ${missing.map((name) => `"${name}"`).join(", ")}.`,
    fix: "Remove the unsupported name(s) from init({ requiredFeatures: [...] }) or run on an adapter that supports them; gate optional code paths on device.features after init.",
    where: "init"
  });
}
function validateRequiredFeatures(supported, required2) {
  if (!supported)
    return;
  const missing = (required2 ?? []).filter((feature) => !supported.has(feature));
  if (missing.length)
    throw unsupportedFeaturesError(missing);
}

// node_modules/@vgpu/core/dist/gpu-constants.js
var fallbackUsage = {
  map_read: 1,
  map_write: 2,
  copy_src: 4,
  copy_dst: 8,
  index: 16,
  vertex: 32,
  uniform: 64,
  storage: 128,
  indirect: 256,
  query_resolve: 512
};
function bufferUsageFlags(usages) {
  const constants = globalThis.GPUBufferUsage;
  return usages.reduce((flags, usage) => flags | usageFlag(usage, constants), 0);
}
function usageFlag(usage, constants) {
  const key = usage.toUpperCase();
  return constants?.[key] ?? fallbackUsage[usage];
}
function mapReadMode() {
  return globalThis.GPUMapMode?.READ ?? 1;
}
var fallbackTextureUsage = {
  copy_src: 1,
  copy_dst: 2,
  texture_binding: 4,
  storage_binding: 8,
  render_attachment: 16
};
function textureUsageFlags(usages) {
  const constants = globalThis.GPUTextureUsage;
  return usages.reduce((flags, usage) => flags | textureUsageFlag(usage, constants), 0);
}
function textureUsageFlag(usage, constants) {
  const key = usage.toUpperCase();
  return constants?.[key] ?? fallbackTextureUsage[usage];
}

// node_modules/@vgpu/core/dist/mock-gpu-storage.js
function isMockGPUBuffer(buffer) {
  return "__vgpuMockBytes" in buffer;
}
function isMockGPUTexture(texture3) {
  return "__vgpuMockBytes" in texture3;
}

// node_modules/@vgpu/core/dist/resource-lifecycle.js
var nextResourceId = 1;
function createResourceIdentity(kind) {
  return Object.freeze({ kind, id: nextResourceId++ });
}
var DestroySignal = class {
  callbacks = /* @__PURE__ */ new Set();
  destroyed = false;
  onDestroy(resource2, cb) {
    if (this.destroyed) {
      cb(resource2);
      return () => void 0;
    }
    this.callbacks.add(cb);
    return () => {
      this.callbacks.delete(cb);
    };
  }
  emit(resource2) {
    if (this.destroyed)
      return false;
    this.destroyed = true;
    const callbacks = [...this.callbacks];
    this.callbacks.clear();
    const errors = [];
    for (const cb of callbacks) {
      try {
        cb(resource2);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw errors[0];
    return true;
  }
};

// node_modules/@vgpu/core/dist/buffer.js
var Buffer2 = class {
  device;
  gpu;
  options;
  ownership;
  destroySignal = new DestroySignal();
  identity = createResourceIdentity("buffer");
  destroyed = false;
  constructor(device, gpu2, options, ownership = "owned") {
    this.device = device;
    this.gpu = gpu2;
    this.options = options;
    this.ownership = ownership;
    Object.defineProperty(this, "assertUsable", { value: (where, device2) => this.#assertUsable(where, device2) });
  }
  get resourceIdentity() {
    return this.identity;
  }
  onDestroy(cb) {
    return this.destroySignal.onDestroy(this, cb);
  }
  #assertUsable(where = "Buffer", device) {
    if (device && device.gpu !== this.device.gpu)
      throw new ValidationError({ code: "VGPU-BUFFER-DEVICE-MISMATCH", message: "Buffer belongs to a different GPU device.", where });
    if (this.destroyed) {
      throw new ValidationError({
        code: "VGPU-BUFFER-DISPOSED",
        message: "Buffer is destroyed.",
        where,
        fix: "Wrap or create a live GPUBuffer before using it."
      });
    }
    this.device.assertUsable(where);
  }
  write(data, offset = 0) {
    this.#assertUsable("Buffer.write");
    if (this.ownership === "external") {
      this.validateExternalOperation("write", offset, data.byteLength, "copy_dst");
    }
    try {
      this.device.queue.writeBuffer(this.gpu, offset, data);
    } catch (cause) {
      if (this.ownership !== "external")
        throw cause;
      throw externalBufferValidation("Buffer.write", "The external GPUBuffer rejected the write operation.", cause);
    }
  }
  async read(byteLength2, offset = 0) {
    this.#assertUsable("Buffer.read");
    if (this.ownership === "external")
      this.validateExternalOperation("read", offset, byteLength2, "copy_src");
    try {
      const result = await this.device.readback.read(this.gpu, byteLength2, offset);
      this.#assertUsable("Buffer.read");
      return result;
    } catch (cause) {
      if (cause instanceof ValidationError || this.ownership !== "external")
        throw cause;
      throw externalBufferValidation("Buffer.read", "The external GPUBuffer rejected the read operation.", cause);
    }
  }
  destroy() {
    if (this.destroyed)
      return;
    this.destroyed = true;
    this.destroySignal.emit(this);
    if (this.ownership === "owned" && !isMockGPUBuffer(this.gpu))
      this.gpu.destroy();
  }
  dispose() {
    this.destroy();
  }
  validateExternalOperation(operation, offset, byteLength2, requiredUsage) {
    const validRange = Number.isSafeInteger(offset) && offset >= 0 && offset % 4 === 0 && Number.isSafeInteger(byteLength2) && byteLength2 >= 0 && byteLength2 % 4 === 0 && offset <= this.options.size && byteLength2 <= this.options.size - offset;
    if (!validRange) {
      throw externalBufferValidation(`Buffer.${operation}`, "External buffer offsets and lengths must be non-negative, 4-byte aligned, and within the buffer size.");
    }
    if ((this.gpu.usage & bufferUsageFlags([requiredUsage])) === 0) {
      throw externalBufferValidation(`Buffer.${operation}`, `External buffer is missing ${requiredUsage.toUpperCase()} usage.`);
    }
  }
};
function externalBufferValidation(where, message, cause) {
  return new ValidationError({
    code: "VGPU-EXTERNAL-BUFFER-VALIDATION",
    message,
    where,
    cause,
    fix: "Use a buffer with the required usage flags and an aligned in-range operation."
  });
}

// node_modules/@vgpu/wgsl/dist/compile.js
function compile(wgsl) {
  if (hasTopLevelImport(wgsl))
    throw runtimeImportError();
  const sourceMap = { version: 1, mappings: [] };
  const ast = {
    version: 1,
    modules: [{ path: "<runtime>", text: wgsl }],
    diagnostics: [],
    sourceMap,
    cacheKey: cacheKey(wgsl)
  };
  return {
    kind: "wgsl",
    wgsl,
    source: { text: wgsl, path: "<runtime>", imports: [] },
    ast,
    sourceMap,
    diagnostics: [],
    cacheKey: ast.cacheKey,
    entryPoints: entryPoints(wgsl),
    stats: { lines: wgsl.split(/\r?\n/).length, bytes: new TextEncoder().encode(wgsl).byteLength, bindGroups: 0 }
  };
}
function cacheKey(wgsl) {
  let hash = 2166136261;
  for (let i = 0; i < wgsl.length; i++)
    hash = Math.imul(hash ^ wgsl.charCodeAt(i), 16777619);
  return { default: `vgpu-wgsl-1:${(hash >>> 0).toString(16).padStart(8, "0")}` };
}
function entryPoints(wgsl) {
  const names = [];
  const read = tokenReader(wgsl);
  for (let token = read(); token !== void 0; token = read()) {
    let hasStage = false;
    while (token === "@") {
      if (/^(vertex|fragment|compute)$/.test(read()))
        hasStage = true;
      token = read();
      if (token === "(") {
        if (!skipParentheses(read))
          return names;
        token = read();
      }
    }
    if (token === "fn") {
      const name = read();
      token = read();
      if (hasStage && token === "(" && name && IDENTIFIER.test(name))
        names.push(name);
    }
    skipDeclaration(read, token);
  }
  return names;
}
var IDENTIFIER = /[_\p{XID_Start}]\p{XIDC}*/uy;
function tokenReader(source) {
  let index = 0;
  return () => {
    while (index < source.length) {
      const start2 = index;
      if (/\p{Pat_WS}/u.test(source[start2])) {
        index++;
        continue;
      }
      if (source.startsWith("//", start2)) {
        while (index < source.length && !/[\n-\r\u0085\u2028\u2029]/.test(source[index]))
          index++;
        continue;
      }
      if (source.startsWith("/*", start2)) {
        index += 2;
        let depth = 1;
        while (index < source.length && depth > 0) {
          if (source.startsWith("/*", index)) {
            depth++;
            index += 2;
          } else if (source.startsWith("*/", index)) {
            depth--;
            index += 2;
          } else {
            index++;
          }
        }
        continue;
      }
      IDENTIFIER.lastIndex = start2;
      const identifier = IDENTIFIER.exec(source);
      if (identifier) {
        index = IDENTIFIER.lastIndex;
        return identifier[0];
      }
      index++;
      return source[start2];
    }
    return void 0;
  };
}
function skipParentheses(read) {
  let depth = 1;
  for (let token = read(); token !== void 0; token = read()) {
    if (token === "(")
      depth++;
    else if (token === ")" && --depth === 0)
      return true;
  }
  return false;
}
function skipDeclaration(read, first) {
  let braces = 0;
  for (let token = first; token !== void 0; token = read()) {
    if (token === "{")
      braces++;
    else if (token === "}" && braces > 0 && --braces === 0)
      return;
    else if (token === ";" && braces === 0)
      return;
  }
}
function hasTopLevelImport(wgsl) {
  const stripped = wgsl.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "").trimStart();
  return stripped.startsWith("import ") || stripped.startsWith("import{");
}
function runtimeImportError() {
  const error = new Error("Runtime WGSL strings cannot contain import statements. Use a build-time loader or @vgpu/wgsl/runtime.");
  error.name = "VGPUWGSLRuntimeImportError";
  error.code = "VGPU-WGSL-RUNTIME-IMPORT";
  error.severity = "error";
  error.source = "wgsl";
  return error;
}

// node_modules/@vgpu/wgsl/dist/runtime/wgsl-identifier-rules.js
var WGSL_SPEC_KEYWORDS = /* @__PURE__ */ new Set([
  "alias",
  "break",
  "case",
  "const",
  "const_assert",
  "continue",
  "continuing",
  "default",
  "diagnostic",
  "discard",
  "else",
  "enable",
  "false",
  "fn",
  "for",
  "if",
  "let",
  "loop",
  "override",
  "requires",
  "return",
  "struct",
  "switch",
  "true",
  "var",
  "while"
]);
var VGPU_MODULE_KEYWORDS = /* @__PURE__ */ new Set(["import", "export", "from", "as"]);
var WGSL_KEYWORDS = /* @__PURE__ */ new Set([...WGSL_SPEC_KEYWORDS, ...VGPU_MODULE_KEYWORDS]);
var WGSL_RESERVED_WORDS = /* @__PURE__ */ new Set([
  "NULL",
  "Self",
  "abstract",
  "active",
  "alignas",
  "alignof",
  "as",
  "asm",
  "asm_fragment",
  "async",
  "attribute",
  "auto",
  "await",
  "become",
  "cast",
  "catch",
  "class",
  "co_await",
  "co_return",
  "co_yield",
  "coherent",
  "column_major",
  "common",
  "compile",
  "compile_fragment",
  "concept",
  "const_cast",
  "consteval",
  "constexpr",
  "constinit",
  "crate",
  "debugger",
  "decltype",
  "delete",
  "demote",
  "demote_to_helper",
  "do",
  "dynamic_cast",
  "enum",
  "explicit",
  "export",
  "extends",
  "extern",
  "external",
  "fallthrough",
  "filter",
  "final",
  "finally",
  "friend",
  "from",
  "fxgroup",
  "get",
  "goto",
  "groupshared",
  "highp",
  "impl",
  "implements",
  "import",
  "inline",
  "instanceof",
  "interface",
  "layout",
  "lowp",
  "macro",
  "macro_rules",
  "match",
  "mediump",
  "meta",
  "mod",
  "module",
  "move",
  "mut",
  "mutable",
  "namespace",
  "new",
  "nil",
  "noexcept",
  "noinline",
  "nointerpolation",
  "non_coherent",
  "noncoherent",
  "noperspective",
  "null",
  "nullptr",
  "of",
  "operator",
  "package",
  "packoffset",
  "partition",
  "pass",
  "patch",
  "pixelfragment",
  "precise",
  "precision",
  "premerge",
  "priv",
  "protected",
  "pub",
  "public",
  "readonly",
  "ref",
  "regardless",
  "register",
  "reinterpret_cast",
  "require",
  "resource",
  "restrict",
  "self",
  "set",
  "shared",
  "sizeof",
  "smooth",
  "snorm",
  "static",
  "static_assert",
  "static_cast",
  "std",
  "subroutine",
  "super",
  "target",
  "template",
  "this",
  "thread_local",
  "throw",
  "trait",
  "try",
  "type",
  "typedef",
  "typeid",
  "typename",
  "typeof",
  "union",
  "unless",
  "unorm",
  "unsafe",
  "unsized",
  "use",
  "using",
  "varying",
  "virtual",
  "volatile",
  "wgsl",
  "where",
  "with",
  "writeonly",
  "yield"
]);
var WGSL_LEGACY_RESERVED_WORDS = /* @__PURE__ */ new Set(["binding_array"]);
function isWgslDeclarationIdentifier(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/u.test(name) && name !== "_" && !name.startsWith("__") && !WGSL_KEYWORDS.has(name) && !WGSL_RESERVED_WORDS.has(name) && !WGSL_LEGACY_RESERVED_WORDS.has(name);
}

// node_modules/@vgpu/wgsl/dist/shader-function-export.js
function isShaderFunctionExport(value) {
  if (typeof value !== "object" || value === null)
    return false;
  try {
    const { name, resolvedName, parameterNames } = value;
    return isIdentifier(name) && isIdentifier(resolvedName) && areValidParameterNames(parameterNames);
  } catch {
    return false;
  }
}
function isIdentifier(value) {
  return typeof value === "string" && isWgslDeclarationIdentifier(value);
}
function areValidParameterNames(value) {
  if (!Array.isArray(value))
    return false;
  const names = /* @__PURE__ */ new Set();
  for (let index = 0; index < value.length; index++) {
    const parameterName = value[index];
    if (!isIdentifier(parameterName) || names.has(parameterName))
      return false;
    names.add(parameterName);
  }
  return true;
}

// node_modules/@vgpu/core/dist/texture-read-selection.js
function textureMipExtent(texture3, mipLevel) {
  const scale2 = 2 ** mipLevel;
  return [
    Math.max(1, Math.floor(texture3.width / scale2)),
    Math.max(1, Math.floor(texture3.height / scale2)),
    texture3.dimension === "3d" ? Math.max(1, Math.floor(texture3.depthOrArrayLayers / scale2)) : texture3.depthOrArrayLayers
  ];
}
function textureReadSelection(texture3, options, where) {
  const fail2 = (message) => {
    throw new ValidationError({
      code: "VGPU-CORE-TEXTURE-READ-INVALID",
      where,
      message,
      fix: 'Select an allocated mip and an in-bounds region on a single-sample texture with usage "copy_src".'
    });
  };
  if (!options || !Number.isSafeInteger(options.mipLevel) || options.mipLevel < 0 || options.mipLevel >= texture3.mipLevelCount)
    fail2("mipLevel must select an allocated mip using a nonnegative safe integer.");
  if (texture3.sampleCount !== 1)
    fail2("Texture readback requires sampleCount 1; resolve multisampled textures explicitly before reading.");
  if (!(texture3.usage & textureUsageFlags(["copy_src"])))
    fail2('Texture readback requires explicit "copy_src" usage.');
  const extent = textureMipExtent(texture3, options.mipLevel);
  const origin = options.region === "all" ? [0, 0, 0] : options.region?.origin;
  const size = options.region === "all" ? extent : options.region?.size;
  if (!Array.isArray(origin) || origin.length !== 3 || !Array.isArray(size) || size.length !== 3)
    fail2('region must be "all" or contain origin and size triples.');
  for (let i = 0; i < 3; i++) {
    const start2 = origin[i];
    const length = size[i];
    if (!Number.isSafeInteger(start2) || start2 < 0 || !Number.isSafeInteger(length) || length <= 0 || start2 > extent[i] || length > extent[i] - start2)
      fail2(`Read region axis ${i} is outside mip ${options.mipLevel} extent [${extent}].`);
  }
  return { mipLevel: options.mipLevel, origin: [...origin], size: [...size], extent };
}
function validateReadAllocation(byteLength2, maxBufferSize, where) {
  const limit = Math.min(maxBufferSize ?? 4294967295, 4294967295);
  if (!Number.isSafeInteger(byteLength2) || byteLength2 <= 0 || byteLength2 > limit) {
    throw new ValidationError({
      code: "VGPU-CORE-TEXTURE-READ-INVALID",
      where,
      message: `Readback allocation of ${byteLength2} bytes exceeds the supported limit (${limit}).`,
      fix: "Read a smaller region or a higher mip level."
    });
  }
}

// node_modules/@vgpu/core/dist/readback.js
var stagingUsage = bufferUsageFlags(["copy_dst", "map_read"]);
var Readback = class {
  device;
  constructor(device) {
    this.device = device;
  }
  async read(source, byteLength2, offset) {
    if (isMockGPUBuffer(source)) {
      return source.__vgpuMockBytes.slice(offset, offset + byteLength2).buffer;
    }
    const staging = this.device.createBuffer({
      size: byteLength2,
      usage: stagingUsage
    });
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyBufferToBuffer(source, offset, staging, 0, byteLength2);
      this.device.queue.submit([encoder.finish()]);
      await staging.mapAsync(mapReadMode());
      const copy = staging.getMappedRange().slice(0);
      unmapQuietly(staging);
      return copy;
    } finally {
      destroyQuietly(staging);
    }
  }
  async readTexture(texture3, options) {
    const formatInfo = textureReadbackFormat(texture3.format, "Readback.readTexture");
    const selection = textureReadSelection(texture3, options, "Readback.readTexture");
    const [width, height, depth] = selection.size;
    const bytesPerPixel = formatInfo.bytesPerPixel;
    const bytesPerRow = align(width * bytesPerPixel, 256);
    const byteLength2 = bytesPerRow * height * depth;
    validateReadAllocation(byteLength2, this.device.limits?.maxBufferSize, "Readback.readTexture");
    if (isMockGPUTexture(texture3)) {
      const stored = texture3.__vgpuMockMips?.[selection.mipLevel] ?? (selection.mipLevel === 0 ? texture3.__vgpuMockBytes : void 0);
      if (!stored)
        throw new Error("Mock texture has no storage for the selected mip.");
      return readMockTextureBytes(stored, selection, formatInfo);
    }
    const staging = this.device.createBuffer({ size: byteLength2, usage: stagingUsage });
    let pixels;
    try {
      const encoder = this.device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture: texture3, mipLevel: selection.mipLevel, origin: selection.origin }, { buffer: staging, bytesPerRow, rowsPerImage: height }, { width, height, depthOrArrayLayers: depth });
      this.device.queue.submit([encoder.finish()]);
      await staging.mapAsync(mapReadMode());
      const padded = new Uint8Array(staging.getMappedRange());
      pixels = new Uint8Array(width * height * depth * bytesPerPixel);
      for (let y = 0; y < height * depth; y++) {
        const src = y * bytesPerRow;
        const dst = y * width * bytesPerPixel;
        pixels.set(padded.subarray(src, src + width * bytesPerPixel), dst);
      }
      unmapQuietly(staging);
    } finally {
      destroyQuietly(staging);
    }
    if (formatInfo.swizzle === "bgra-to-rgba")
      swizzleBgraToRgba(pixels);
    return pixels;
  }
  destroy() {
  }
};
function unmapQuietly(buffer) {
  try {
    buffer.unmap();
  } catch {
  }
}
function destroyQuietly(buffer) {
  try {
    buffer.destroy();
  } catch {
  }
}
function align(value, alignment) {
  return Math.ceil(value / alignment) * alignment;
}
var readbackFormats = {
  "r8unorm": { bytesPerPixel: 1, components: 1, componentType: "unorm8" },
  "rg8unorm": { bytesPerPixel: 2, components: 2, componentType: "unorm8" },
  "rgba8unorm": { bytesPerPixel: 4, components: 4, componentType: "unorm8" },
  "rgba8unorm-srgb": { bytesPerPixel: 4, components: 4, componentType: "unorm8" },
  "bgra8unorm": { bytesPerPixel: 4, components: 4, componentType: "unorm8", swizzle: "bgra-to-rgba" },
  "bgra8unorm-srgb": { bytesPerPixel: 4, components: 4, componentType: "unorm8", swizzle: "bgra-to-rgba" },
  "r16float": { bytesPerPixel: 2, components: 1, componentType: "float16" },
  "rg16float": { bytesPerPixel: 4, components: 2, componentType: "float16" },
  "rgba16float": { bytesPerPixel: 8, components: 4, componentType: "float16" },
  "r32float": { bytesPerPixel: 4, components: 1, componentType: "float32" },
  "rg32float": { bytesPerPixel: 8, components: 2, componentType: "float32" },
  "rgba32float": { bytesPerPixel: 16, components: 4, componentType: "float32" }
};
function textureReadbackFormat(format, where) {
  const info = readbackFormats[format];
  if (info)
    return info;
  throw new ValidationError({
    code: "VGPU-CORE-UNSUPPORTED-FORMAT",
    message: `Texture.read does not support format ${format}. Supported formats: ${Object.keys(readbackFormats).join(", ")}.`,
    where
  });
}
function decodeTextureFloats(bytes2, format, where = "Texture.readFloats") {
  const info = textureReadbackFormat(format, where);
  const bytesPerComponent = info.bytesPerPixel / info.components;
  const count = Math.floor(bytes2.byteLength / bytesPerComponent);
  const floats = new Float32Array(count);
  if (info.componentType === "unorm8") {
    for (let i = 0; i < count; i++)
      floats[i] = bytes2[i] / 255;
    return floats;
  }
  const view = new DataView(bytes2.buffer, bytes2.byteOffset, bytes2.byteLength);
  if (info.componentType === "float32") {
    for (let i = 0; i < count; i++)
      floats[i] = view.getFloat32(i * 4, true);
    return floats;
  }
  const table = halfFloatTable();
  if (hostIsLittleEndian && bytes2.byteOffset % 2 === 0) {
    const halves = new Uint16Array(bytes2.buffer, bytes2.byteOffset, count);
    for (let i = 0; i < count; i++)
      floats[i] = table[halves[i]];
  } else {
    for (let i = 0; i < count; i++)
      floats[i] = table[view.getUint16(i * 2, true)];
  }
  return floats;
}
var hostIsLittleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
var halfTable;
function halfFloatTable() {
  if (!halfTable) {
    halfTable = new Float32Array(65536);
    for (let bits = 0; bits < 65536; bits++)
      halfTable[bits] = halfToFloat(bits);
  }
  return halfTable;
}
function halfToFloat(bits) {
  const sign = bits & 32768 ? -1 : 1;
  const exponent = bits >> 10 & 31;
  const mantissa = bits & 1023;
  if (exponent === 0)
    return sign * mantissa * 2 ** -24;
  if (exponent === 31)
    return mantissa === 0 ? sign * Number.POSITIVE_INFINITY : Number.NaN;
  return sign * (mantissa + 1024) * 2 ** (exponent - 25);
}
function readMockTextureBytes(stored, selection, info) {
  const { size: [width, height, depth], origin: [x, y, z], extent } = selection;
  const rowBytes = width * info.bytesPerPixel;
  const pixels = new Uint8Array(rowBytes * height * depth);
  for (let layer = 0; layer < depth; layer++)
    for (let row = 0; row < height; row++) {
      const src = (((z + layer) * extent[1] + y + row) * extent[0] + x) * info.bytesPerPixel;
      pixels.set(stored.subarray(src, src + rowBytes), (layer * height + row) * rowBytes);
    }
  if (info.swizzle === "bgra-to-rgba")
    swizzleBgraToRgba(pixels);
  return pixels;
}
function swizzleBgraToRgba(pixels) {
  for (let i = 0; i < pixels.length; i += 4) {
    const b = pixels[i];
    pixels[i] = pixels[i + 2];
    pixels[i + 2] = b;
  }
}

// node_modules/@vgpu/core/dist/mock-gpu.js
function mockBufferDescriptor(size) {
  return { size, usage: bufferUsageFlags(["copy_src", "copy_dst"]) };
}

// node_modules/@vgpu/core/dist/queue.js
var Queue = class {
  gpu;
  guard;
  constructor(gpu2, guard = () => void 0) {
    this.gpu = gpu2;
    this.guard = guard;
  }
  writeBuffer(buffer, offset, data) {
    this.guard("Queue.writeBuffer");
    this.gpu.writeBuffer(buffer, offset, data);
  }
  async flush() {
    this.guard("Queue.flush");
    await this.gpu.onSubmittedWorkDone?.();
    this.guard("Queue.flush");
  }
};

// node_modules/@vgpu/core/dist/shader.js
var Shader = class {
  gpu;
  resolved;
  constructor(gpu2, resolved) {
    this.gpu = gpu2;
    this.resolved = resolved;
  }
  dispose() {
  }
  get kind() {
    return this.resolved.kind;
  }
  get source() {
    return this.resolved.source;
  }
  get code() {
    return this.resolved.wgsl;
  }
  get entryPoints() {
    return this.resolved.entryPoints;
  }
  get stats() {
    return this.resolved.stats;
  }
};

// node_modules/@vgpu/core/dist/texture-options.js
var USAGES = /* @__PURE__ */ new Set(["copy_src", "copy_dst", "texture_binding", "storage_binding", "render_attachment"]);
var STORAGE_FORMATS = /* @__PURE__ */ new Set([
  "rgba8unorm",
  "rgba8snorm",
  "rgba8uint",
  "rgba8sint",
  "rgba16float",
  "rgba16uint",
  "rgba16sint",
  "rgba32float",
  "rgba32uint",
  "rgba32sint",
  "r32float",
  "r32uint",
  "r32sint",
  "rg32float",
  "rg32uint",
  "rg32sint"
]);
var TIER1_STORAGE_FORMATS = /* @__PURE__ */ new Set([
  "r8unorm",
  "r8snorm",
  "r8uint",
  "r8sint",
  "rg8unorm",
  "rg8snorm",
  "rg8uint",
  "rg8sint",
  "r16uint",
  "r16sint",
  "r16float",
  "rg16uint",
  "rg16sint",
  "rg16float",
  "rgb10a2uint",
  "rgb10a2unorm",
  "rg11b10ufloat",
  "r16unorm",
  "r16snorm",
  "rg16unorm",
  "rg16snorm",
  "rgba16unorm",
  "rgba16snorm"
]);
function snapshotTextureOptions(opts) {
  return Object.freeze({
    ...opts,
    size: Object.freeze([...opts.size]),
    usage: Object.freeze([...opts.usage]),
    ...opts.viewFormats === void 0 ? {} : { viewFormats: Object.freeze([...opts.viewFormats]) }
  });
}
function textureExtent(opts) {
  return [opts.size[0], opts.kind === "1d" ? 1 : opts.size[1], opts.kind === "2d-array" ? opts.layers : opts.kind === "3d" ? opts.size[2] : 1];
}
function validateTextureOptions(opts, device) {
  const fail2 = (code, message, fix) => {
    throw new ValidationError({ code, message, fix, where: "Device.createTexture" });
  };
  if (!opts || !["1d", "2d", "3d", "2d-array"].includes(opts.kind)) {
    fail2("VGPU-TEXTURE-KIND-REQUIRED", "Texture kind must be explicit.", 'Pass kind: "1d", "2d", "3d", or "2d-array".');
  }
  if ("dimension" in opts)
    fail2("VGPU-TEXTURE-KIND-REQUIRED", "Texture dimension has been replaced by kind.", 'Use kind and, for "2d-array", a separate layers count.');
  const axes = opts.kind === "1d" ? 1 : opts.kind === "3d" ? 3 : 2;
  if (!Array.isArray(opts.size) || opts.size.length !== axes || !Array.from(opts.size).every(positiveInteger)) {
    fail2("VGPU-TEXTURE-SIZE-REQUIRED", `Texture ${opts.kind} needs ${axes} positive integer spatial dimensions.`, "Pass size with exactly the spatial dimensions of kind; put array layers in layers.");
  }
  if (opts.kind === "2d-array" ? !positiveInteger(opts.layers) : opts.layers !== void 0) {
    fail2("VGPU-TEXTURE-LAYERS-INVALID", "Only 2d-array textures take a positive integer layers count.", 'Use kind: "2d-array", size: [width, height], layers: count.');
  }
  if (!Array.isArray(opts.usage) || opts.usage.length === 0 || !Array.from(opts.usage).every((usage) => USAGES.has(usage))) {
    fail2("VGPU-TEXTURE-USAGE-REQUIRED", "Texture usage must be a nonempty list of known capabilities.", 'Pass explicit usage, such as ["texture_binding", "copy_dst"]. No capabilities are added automatically.');
  }
  if (typeof opts.format !== "string" || !opts.format)
    fail2("VGPU-TEXTURE-FORMAT-REQUIRED", "Texture format is required.", 'Pass an explicit GPUTextureFormat, such as "rgba16float".');
  const levels = opts.mipLevelCount ?? 1;
  const maxLevels = opts.kind === "1d" ? 1 : Math.floor(Math.log2(Math.max(...opts.size))) + 1;
  if (!positiveInteger(levels) || levels > maxLevels) {
    fail2("VGPU-TEXTURE-MIPS-INVALID", `mipLevelCount must be between 1 and ${maxLevels}.`, "Omit mipLevelCount for the base level, or request a valid allocation count. Contents are not generated automatically.");
  }
  const samples = opts.sampleCount ?? 1;
  if (samples !== 1 && samples !== 4)
    fail2("VGPU-TEXTURE-SAMPLES-INVALID", "sampleCount must be 1 or 4.", "Omit sampleCount for single-sample storage.");
  if (samples === 4 && (opts.kind !== "2d" || levels !== 1 || !opts.usage.includes("render_attachment") || opts.usage.includes("storage_binding"))) {
    fail2("VGPU-TEXTURE-SAMPLES-INVALID", "MSAA requires a 2d render attachment with one mip and no storage_binding.", "Use a single-sample texture for storage, arrays or volumes; resolve MSAA into a separate texture.");
  }
  if (opts.kind === "1d" && (opts.usage.includes("render_attachment") || /^(depth|stencil|bc|etc2|eac|astc)/.test(opts.format))) {
    fail2("VGPU-TEXTURE-KIND-INVALID", "1d textures cannot be render attachments or use depth/stencil/compressed formats.", "Use a 2d texture or a plain color format with non-attachment usage.");
  }
  const extent = textureExtent(opts);
  const limitName = opts.kind === "1d" ? "maxTextureDimension1D" : opts.kind === "3d" ? "maxTextureDimension3D" : "maxTextureDimension2D";
  const limit = device.limits?.[limitName];
  if (limit !== void 0 && opts.size.some((size) => size > limit) || opts.kind === "2d-array" && device.limits?.maxTextureArrayLayers !== void 0 && extent[2] > device.limits.maxTextureArrayLayers) {
    fail2("VGPU-TEXTURE-LIMIT", "Texture dimensions or layers exceed enabled device limits.", "Reduce the allocation or request sufficient limits when initializing the device.");
  }
  const hasFeature = (name) => device.features?.has(name) ?? false;
  if (opts.usage.includes("storage_binding") && !STORAGE_FORMATS.has(opts.format) && !(opts.format === "bgra8unorm" && hasFeature("bgra8unorm-storage")) && !(TIER1_STORAGE_FORMATS.has(opts.format) && hasFeature("texture-formats-tier1"))) {
    fail2("VGPU-TEXTURE-STORAGE-FORMAT", `Format ${opts.format} does not support storage_binding with the enabled features.`, "Choose a supported storage format, enable the required format feature, or explicitly omit storage_binding from usage.");
  }
  if (opts.viewFormats !== void 0 && (!Array.isArray(opts.viewFormats) || !Array.from(opts.viewFormats).every((format) => typeof format === "string" && format.replace(/-srgb$/, "") === opts.format.replace(/-srgb$/, "")))) {
    fail2("VGPU-TEXTURE-VIEW-FORMAT", "viewFormats must list formats compatible with the texture format.", "Only the same format or its compatible linear/sRGB counterpart is allowed; native device restrictions also apply.");
  }
}
function positiveInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// node_modules/@vgpu/core/dist/texture.js
var textureBrand = /* @__PURE__ */ Symbol.for("vgpu/Texture");
var Texture = class {
  device;
  ownership;
  [textureBrand] = true;
  destroySignal = new DestroySignal();
  identity = createResourceIdentity("texture");
  currentGpu;
  currentOptions;
  defaultView = null;
  destroyed = false;
  constructor(device, gpu2, options, ownership = "owned") {
    this.device = device;
    this.ownership = ownership;
    this.currentGpu = gpu2;
    this.currentOptions = snapshotTextureOptions(options);
  }
  get gpu() {
    return this.currentGpu;
  }
  get options() {
    return this.currentOptions;
  }
  get size() {
    return this.options.size;
  }
  get format() {
    return this.options.format;
  }
  get usage() {
    return this.options.usage;
  }
  get mipLevelCount() {
    return this.options.mipLevelCount ?? 1;
  }
  get sampleCount() {
    return this.options.sampleCount ?? 1;
  }
  get kind() {
    return this.options.kind;
  }
  get layers() {
    return this.options.kind === "2d-array" ? this.options.layers : 1;
  }
  /** Native dimension retained for low-level interop; kind distinguishes arrays. */
  get dimension() {
    return this.options.kind === "2d-array" ? "2d" : this.options.kind;
  }
  get viewFormats() {
    return this.options.viewFormats ?? [];
  }
  get label() {
    return this.options.label;
  }
  get resourceIdentity() {
    return this.identity;
  }
  onDestroy(cb) {
    return this.destroySignal.onDestroy(this, cb);
  }
  get view() {
    this.assertAlive();
    this.defaultView ??= this.createView();
    return this.defaultView;
  }
  createView(desc) {
    this.assertAlive("Texture.createView");
    return this.gpu.createView(this.kind === "2d-array" ? { ...desc, dimension: desc?.dimension ?? "2d-array" } : desc);
  }
  /**
   * Raw, unpadded texel bytes in this texture's own format (row stride padding removed).
   * Tightly packed X, then Y, then Z across the selected mip region; `bgra*` is swizzled to RGBA.
   * Use `readFloats()` for float formats to get decoded component values.
   */
  async read(options) {
    this.assertAlive("Texture.read");
    const result = await this.device.readback.readTexture(this.gpu, options);
    this.assertAlive("Texture.read");
    return result;
  }
  /**
   * Selected texel components decoded to f32, tightly packed in X/Y/Z order.
   * `float16`/`float32` formats keep their HDR values (no clamping); `unorm8` formats are
   * normalized to `[0, 1]` without srgb gamma conversion.
   */
  async readFloats(options) {
    this.assertAlive("Texture.readFloats");
    const info = textureReadbackFormat(this.options.format, "Texture.readFloats");
    const { size } = textureReadSelection(this.gpu, options, "Texture.readFloats");
    validateReadAllocation(size[0] * size[1] * size[2] * info.components * 4, this.device.gpu.limits?.maxBufferSize, "Texture.readFloats");
    return decodeTextureFloats(await this.read(options), this.options.format);
  }
  destroy() {
    if (this.destroyed)
      return;
    this.destroyed = true;
    this.defaultView = null;
    try {
      this.destroySignal.emit(this);
    } finally {
      if (this.ownership !== "external" && !isMockGPUTexture(this.gpu))
        this.gpu.destroy();
    }
  }
  dispose() {
    this.destroy();
  }
  assertAlive(where = "Texture") {
    if (this.destroyed)
      throw new ValidationError({ code: "VGPU-CORE-TEXTURE-DESTROYED", message: "Texture is destroyed", where });
    this.device.assertUsable?.(where);
  }
};
function toGPUTextureDescriptor(opts) {
  const [width, height, depthOrArrayLayers] = textureExtent(opts);
  const desc = {
    label: opts.label,
    size: { width, height, depthOrArrayLayers },
    dimension: opts.kind === "2d-array" ? "2d" : opts.kind,
    format: opts.format,
    usage: textureUsageFlags(opts.usage)
  };
  if (opts.mipLevelCount !== void 0)
    desc.mipLevelCount = opts.mipLevelCount;
  if (opts.sampleCount !== void 0)
    desc.sampleCount = opts.sampleCount;
  if (opts.viewFormats !== void 0)
    desc.viewFormats = [...opts.viewFormats];
  if (opts.kind === "2d-array")
    desc.textureBindingViewDimension = "2d-array";
  return desc;
}

// node_modules/@vgpu/core/dist/device.js
var Device = class {
  gpu;
  adapterInfo;
  queue;
  /** @internal — use Buffer.read() and Texture.read() instead */
  readback;
  isCompatibilityMode;
  scopes = [];
  ownership;
  state = "alive";
  lossInfo;
  observeLoss = true;
  lossObservers = /* @__PURE__ */ new Set();
  constructor(gpu2, adapterInfo = null, ownershipOrOptions = "owned", options = {}) {
    this.gpu = gpu2;
    this.adapterInfo = adapterInfo;
    Object.defineProperty(this, "assertUsable", { value: (where) => this.#assertUsable(where) });
    Object.defineProperty(this, "onObservedLoss", {
      value: (observer) => {
        if (this.state === "lost" && this.lossInfo) {
          observer(this.lossInfo);
          return () => void 0;
        }
        if (!this.observeLoss || this.state !== "alive")
          return () => void 0;
        this.lossObservers.add(observer);
        return () => {
          this.lossObservers.delete(observer);
        };
      }
    });
    this.ownership = typeof ownershipOrOptions === "string" ? ownershipOrOptions : "owned";
    const opts = typeof ownershipOrOptions === "string" ? options : ownershipOrOptions;
    this.isCompatibilityMode = opts.isCompatibilityMode ?? false;
    this.queue = new Queue(gpu2.queue, (where) => this.#assertUsable(where));
    this.readback = new Readback(gpu2);
    const lost = gpu2.lost;
    if (lost && typeof lost.then === "function") {
      void Promise.resolve(lost).then((info) => {
        if (!this.observeLoss || this.state !== "alive")
          return;
        this.lossInfo = info;
        this.state = "lost";
        const observers = [...this.lossObservers];
        this.lossObservers.clear();
        for (const observer of observers) {
          try {
            observer(info);
          } catch {
          }
        }
      }, () => void 0);
    }
  }
  get limits() {
    this.#assertUsable("Device.limits");
    return this.gpu.limits;
  }
  get features() {
    this.#assertUsable("Device.features");
    return this.gpu.features;
  }
  createShader(input) {
    this.#assertUsable("Device.createShader");
    const resolved = typeof input === "string" ? compile(input) : input;
    return new Shader(this.gpu.createShaderModule({ code: resolved.wgsl }), resolved);
  }
  createTexture(opts) {
    this.#assertUsable("Device.createTexture");
    validateTextureOptions(opts, this.gpu);
    const snapshot = snapshotTextureOptions(opts);
    return new Texture(this, this.gpu.createTexture(toGPUTextureDescriptor(snapshot)), snapshot);
  }
  createBuffer(opts) {
    this.#assertUsable("Device.createBuffer");
    const error = validateBufferOptions(opts);
    if (error)
      this.captureError(error);
    const desc = error ? mockBufferDescriptor(Math.max(4, opts.size || 4)) : toGPUBufferDescriptor(opts);
    return new Buffer2(this, this.gpu.createBuffer(desc), opts);
  }
  /** Wraps a caller-owned GPUBuffer without taking ownership of its native lifetime. */
  wrapBuffer(buffer) {
    this.#assertUsable("Device.wrapBuffer");
    if (!isExternalBufferShape(buffer)) {
      throw new ValidationError({
        code: "VGPU-EXTERNAL-BUFFER-INVALID",
        message: "Device.wrapBuffer requires a GPUBuffer with finite size and usage properties.",
        where: "Device.wrapBuffer",
        fix: "Pass a live GPUBuffer created for this GPUDevice."
      });
    }
    const options = {
      size: buffer.size,
      usage: bufferUsageNames(buffer.usage),
      ...buffer.label ? { label: buffer.label } : {}
    };
    return new Buffer2(this, buffer, options, "external");
  }
  pushErrorScope(filter) {
    this.#assertUsable("Device.pushErrorScope");
    this.scopes.push([]);
    this.gpu.pushErrorScope?.(filter);
  }
  async popErrorScope() {
    this.#assertUsable("Device.popErrorScope");
    const scope = this.scopes.pop();
    const nativeError = await this.gpu.popErrorScope?.();
    this.#assertUsable("Device.popErrorScope");
    return scope?.[0] ?? nativeErrorToVGPUError(nativeError) ?? null;
  }
  #assertUsable(where) {
    if (this.state === "alive")
      return;
    if (this.state === "disposed") {
      throw new ValidationError({
        code: "VGPU-DEVICE-DISPOSED",
        message: "The GPU device wrapper has been disposed.",
        where,
        fix: "Create a new Gpu instance before performing more work."
      });
    }
    const reason = this.lossInfo?.reason;
    const nativeMessage = this.lossInfo?.message;
    throw new ValidationError({
      code: "VGPU-DEVICE-LOST",
      message: `The GPU device was lost${reason ? ` (${reason})` : ""}${nativeMessage ? `: ${nativeMessage}` : "."}`,
      where,
      cause: this.lossInfo,
      fix: "Create a new Gpu with init(), then recreate its resources and restart the loop."
    });
  }
  destroy() {
    if (this.state === "disposed")
      return;
    const wasLost = this.state === "lost";
    this.state = "disposed";
    this.observeLoss = false;
    this.lossObservers.clear();
    this.scopes.length = 0;
    this.readback.destroy();
    if (this.ownership === "owned" && !wasLost)
      this.gpu.destroy();
  }
  dispose() {
    this.destroy();
  }
  captureError(error) {
    const scope = this.scopes.at(-1);
    if (scope)
      scope.push(error);
    else
      throw error;
  }
};
function validateBufferOptions(opts) {
  if (!Number.isFinite(opts.size) || opts.size <= 0)
    return invalidUsage("Buffer size must be greater than zero.");
  if (opts.usage.length === 0)
    return invalidUsage("Buffer usage must not be empty.");
  return null;
}
function invalidUsage(message) {
  return new ValidationError({ code: "VGPU-CORE-INVALID-USAGE", message, where: "Device.createBuffer" });
}
function toGPUBufferDescriptor(opts) {
  return { label: opts.label, size: opts.size, usage: bufferUsageFlags(opts.usage) };
}
function nativeErrorToVGPUError(error) {
  if (!error)
    return null;
  return new ValidationError({ code: "VGPU-CORE-VALIDATION", message: error.message, where: "GPUDevice.popErrorScope", cause: error });
}
function isExternalBufferShape(value) {
  if (typeof value !== "object" && typeof value !== "function" || value === null)
    return false;
  const buffer = value;
  return Number.isSafeInteger(buffer.size) && (buffer.size ?? -1) >= 0 && Number.isSafeInteger(buffer.usage) && (buffer.usage ?? -1) >= 0 && typeof buffer.destroy === "function";
}
var bufferUsages = ["map_read", "map_write", "copy_src", "copy_dst", "index", "vertex", "uniform", "storage", "indirect", "query_resolve"];
function bufferUsageNames(flags) {
  return bufferUsages.filter((usage) => (flags & bufferUsageFlags([usage])) !== 0);
}

// node_modules/@vgpu/core/dist/bind-group-metadata.js
var layoutMetadata = /* @__PURE__ */ new WeakMap();
var bindGroupMetadata = /* @__PURE__ */ new WeakMap();
function attachBindGroupLayoutMetadata(layout2, metadata) {
  layoutMetadata.set(layout2, cloneLayoutMetadata(metadata));
  return layout2;
}
function bindGroupLayoutMetadata(layout2) {
  return layoutMetadata.get(layout2);
}
function attachBindGroupMetadata(bindGroup, layout2) {
  const metadata = bindGroupLayoutMetadata(layout2);
  if (metadata)
    bindGroupMetadata.set(bindGroup, { layout: metadata });
  return bindGroup;
}
function bindGroupMetadataFor(bindGroup) {
  return bindGroupMetadata.get(bindGroup);
}
function cloneLayoutMetadata(metadata) {
  return { entries: metadata.entries.map((entry) => ({ ...entry })) };
}

// node_modules/@vgpu/core/dist/bind.js
function createBindGroupLayout(device, opts) {
  const layout2 = unwrapDevice(device).createBindGroupLayout({ label: opts.label, entries: [...opts.entries] });
  return attachBindGroupLayoutMetadata(layout2, { entries: opts.entries });
}
function createBindGroup(device, opts) {
  if (!opts.layout) {
    throw new ValidationError({
      code: "VGPU-CORE-BIND-GROUP-LAYOUT-REQUIRED",
      message: 'createBindGroup requires an explicit layout. vgpu does not use layout: "auto" for bind groups.',
      where: "createBindGroup"
    });
  }
  const bindGroup = unwrapDevice(device).createBindGroup({ label: opts.label, layout: opts.layout, entries: [...opts.entries] });
  return attachBindGroupMetadata(bindGroup, opts.layout);
}
var bind = {
  uniform,
  storage,
  readonlyStorage,
  texture,
  storageTexture,
  sampler,
  resource
};
function uniform(binding, visibility2, opts = {}) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), buffer: { ...opts, type: "uniform" } };
}
function storage(binding, visibility2, opts = {}) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), buffer: { ...opts, type: "storage" } };
}
function readonlyStorage(binding, visibility2, opts = {}) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), buffer: { ...opts, type: "read-only-storage" } };
}
function texture(binding, visibility2, opts = {}) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), texture: opts };
}
function storageTexture(binding, visibility2, opts) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), storageTexture: opts };
}
function sampler(binding, visibility2, opts = {}) {
  return { binding: explicitBinding(binding), visibility: visibilityFlags(visibility2), sampler: opts };
}
function resource(binding, value) {
  return { binding: explicitBinding(binding), resource: unwrapBindingResource(value) };
}
function unwrapDevice(device) {
  return device instanceof Device ? device.gpu : "gpu" in device ? device.gpu : device;
}
function unwrapBindingResource(value) {
  if (value instanceof Buffer2)
    return { buffer: value.gpu };
  if (value instanceof Texture)
    return value.createView();
  if (isVGPUTextureLike(value))
    return value.createView();
  if (isVGPUBufferLike(value))
    return { buffer: value.gpu };
  if (isGPUBufferBinding(value))
    return value;
  if (isRawGPUBuffer(value))
    return { buffer: value };
  return value;
}
function isGPUBufferBinding(value) {
  return isObject(value) && "buffer" in value;
}
function isRawGPUBuffer(value) {
  return isObject(value) && "size" in value && "usage" in value && typeof value.destroy === "function";
}
function isVGPUBufferLike(value) {
  return isObject(value) && isRawGPUBuffer(value.gpu);
}
function isVGPUTextureLike(value) {
  return isObject(value) && typeof value.createView === "function" && "gpu" in value;
}
function explicitBinding(binding) {
  if (!Number.isInteger(binding) || binding < 0) {
    throw new ValidationError({
      code: "VGPU-CORE-BINDING-INVALID",
      message: "Binding entries require an explicit non-negative integer binding number.",
      where: "bind"
    });
  }
  return binding;
}
function visibilityFlags(visibility2) {
  if (typeof visibility2 === "number")
    return visibility2;
  const names = typeof visibility2 === "string" ? visibility2.split(/[|,\s]+/) : visibility2;
  return names.reduce((flags, name) => flags | shaderStageFlag(name), 0);
}
function shaderStageFlag(name) {
  const key = name.trim().toLowerCase();
  const constants = globalThis.GPUShaderStage;
  const flags = { vertex: constants?.VERTEX ?? 1, fragment: constants?.FRAGMENT ?? 2, compute: constants?.COMPUTE ?? 4 };
  const flag = flags[key];
  if (!flag)
    throw new ValidationError({ code: "VGPU-CORE-VISIBILITY-INVALID", message: `Unknown shader stage visibility '${name}'.`, where: "bind" });
  return flag;
}
function isObject(value) {
  return typeof value === "object" && value !== null;
}

// node_modules/vgpu/dist/errors.js
var VGPUError2 = class extends VGPUError {
};
function surfaceNotBindableError(label, binding) {
  return new VGPUError2({
    code: "VGPU-SURFACE-NOT-BINDABLE",
    message: `Binding '${binding.name}' (@group(${binding.group}) @binding(${binding.binding})) in '${label}' cannot use a Surface as an input.`,
    where: `${label}.${binding.name}`,
    fix: "Render to an offscreen target and bind that target or its texture. Use Surface only as a render destination.",
    detail: { binding: binding.binding, bindingName: binding.name }
  });
}
function destroyedBindingError(label, binding, resourceName = "resource") {
  return new VGPUError2({
    code: "VGPU-R1-BINDING-DESTROYED",
    message: `Binding '${binding.name}' (@group(${binding.group}) @binding(${binding.binding})) in '${label}' refers to destroyed resource '${resourceName}'.`,
    where: `${label}.${binding.name}`,
    fix: `Create a live resource and call set({ ${binding.name}: replacement }). Direct attachment references do not follow target.resize(); bind the Target itself to follow replacements. Re-record bundles that captured the old resource.`,
    detail: { binding: binding.binding, bindingName: binding.name, resourceName }
  });
}
function storageStageLimitError(label, stage2, entryPoint, count, limit, bindings) {
  const title = stage2 === "vertex" ? "Vertex" : "Fragment";
  const suffix = stage2 === "vertex" ? "VERTEX" : "FRAGMENT";
  const limitName = `maxStorageBuffersIn${title}Stage`;
  return new VGPUError2({
    code: `VGPU-LIMIT-STORAGE-${suffix}`,
    message: `${title} entry '${entryPoint}' in '${label}' uses ${count} storage buffer(s), but device limit ${limitName} is ${limit}.`,
    fix: stage2 === "vertex" ? `Request init({ requiredLimits: { ${limitName}: ${count} } }) if the adapter supports it, or move vertex data to geometry(gpu, ...) vertex streams.` : `Request init({ requiredLimits: { ${limitName}: ${count} } }) if the adapter supports it, or reduce fragment storage buffers.`,
    where: `${label}.pipelineLayout`,
    detail: { stage: stage2, entryPoint, count, limit, bindings: bindings.map(({ name, group, binding }) => ({ name, group, binding })) }
  });
}
function textureFilterabilityError(label, binding, format, resourceName, sampler3) {
  return new VGPUError2({
    code: "VGPU-SET-TEXTURE-FILTERABILITY",
    message: `${resourceName} (${format}) cannot satisfy filtering texture '${binding.name}' @group(${binding.group}) @binding(${binding.binding}).`,
    fix: "Use a filterable format; request float32-filterable for rgba32float when supported; or use textureLoad without a sampler.",
    where: `${label}.set`,
    detail: { format, group: binding.group, binding: binding.binding, bindingName: binding.name, resourceName, samplerName: sampler3?.name, samplerGroup: sampler3?.group, samplerBinding: sampler3?.binding }
  });
}
function neverSetError(drawLabel, binding) {
  const fix = missingBindingFix(drawLabel, binding);
  return new VGPUError2({
    code: "VGPU-R1-BINDING-NEVER-SET",
    message: `Unset \`${binding.name}\` @group(${binding.group}) @binding(${binding.binding}) in '${drawLabel}'. Fix: ${fix}; or ${drawLabel}.group(${binding.group}, bindGroup).`,
    where: `${drawLabel}.draw`
  });
}
function ownershipFlipError(name, previous) {
  const previousText = previous === "lib" ? "lib-owned by its first JS set()" : "user-owned by its first resource set()";
  const fix = previous === "lib" ? `Fix: pass a resource from the start: wave.set({ ${name}: new Uniform(gpu.device, { size: 4 }) }).` : `Fix: pass JS values from the first set(): wave.set({ ${name}: jsValue }).`;
  return new VGPUError2({
    code: "VGPU-R1-OWNERSHIP-FLIP",
    message: `\`${name}\` is ${previousText}; ownership cannot change. ${fix}`,
    where: "set"
  });
}
function claimedGroupSetError(label, group) {
  return new VGPUError2({
    code: "VGPU-R4-GROUP-CLAIMED",
    message: `group ${group} of '${label}' is claimed; set() cannot update it.`,
    fix: `Call set() first, or build from ${label}.layout(${group}); pass dynamic offsets to p.draw().`,
    where: `${label}.set`
  });
}
function claimedGroupIncompatibleError(label, group, reason, cause) {
  return new VGPUError2({
    code: "VGPU-R4-GROUP-INCOMPATIBLE",
    message: `claimed group ${group} in '${label}' is incompatible: ${reason}.`,
    fix: `Build from ${label}.layout(${group}, { dynamicOffsets? }) then call ${label}.group(${group}, bindGroup).`,
    where: `${label}.group`,
    cause
  });
}
function claimedGroupNativeValidationError(label, group, cause) {
  return new VGPUError2({
    code: "VGPU-R4-GROUP-VALIDATION",
    message: `WebGPU rejected claimed group ${group} in '${label}'.`,
    fix: `Build from ${label}.layout(${group}); pass offsets via p.draw(draw, { offsets: { ${group}: [...] } }).`,
    where: `${label}.draw`,
    cause,
    detail: { drawLabel: label, group }
  });
}
function blendInvalidError(label, value) {
  return new VGPUError2({
    code: "VGPU-BLEND-INVALID",
    message: `Invalid blend '${String(value)}' in '${label}'.`,
    fix: `Use "alpha", "additive", "premultiplied", or { color, alpha? } components.`,
    where: "draw"
  });
}
function blendConstantInvalidError(label, reason) {
  return new VGPUError2({
    code: "VGPU-BLEND-CONSTANT-INVALID",
    message: `Invalid blendConstant in '${label}': ${reason}`,
    fix: `Use [r, g, b, a] finite numbers with a blend whose color or alpha uses "constant"/"one-minus-constant"; omit it to keep the pass default (0, 0, 0, 0).`,
    where: "draw"
  });
}
function bundleDisposedError(bundleId) {
  return new VGPUError2({
    code: "VGPU-BUNDLE-DISPOSED",
    message: `Bundle '${bundleId}' has been disposed.`,
    where: "bundle",
    fix: "Record a new bundle before replaying; this bundle was disposed."
  });
}
function drawDisposedError(label, operation) {
  return new VGPUError2({
    code: "VGPU-DRAW-DISPOSED",
    message: `Draw '${label}' has been disposed.`,
    where: `${label}.${operation}`,
    fix: "Create a new draw(gpu, ...) or effect(gpu, ...); disposed render units cannot be reused.",
    detail: { label }
  });
}
function computeDisposedError(label, operation) {
  return new VGPUError2({
    code: "VGPU-COMPUTE-DISPOSED",
    message: `Compute '${label}' has been disposed.`,
    where: `${label}.${operation}`,
    fix: "Create a new compute(gpu, ...); disposed computes cannot be reused.",
    detail: { label }
  });
}
function bundleBlendConstantError(bundleId, drawLabel) {
  return new VGPUError2({
    code: "VGPU-BUNDLE-BLEND-CONSTANT",
    message: `bundle '${bundleId}' cannot record draw '${drawLabel}': blendConstant is render-pass state and render bundle encoders cannot set it.`,
    fix: `Encode the draw with p.draw(...) in a frame pass, or drop blendConstant from the draw.`,
    where: "bundle"
  });
}
function writeMaskInvalidError(label, preview2) {
  return new VGPUError2({
    code: "VGPU-WRITEMASK-INVALID",
    message: `Invalid writeMask ${preview2} in '${label}'.`,
    fix: `Use an array of r/g/b/a; omit it for all channels.`,
    where: "draw"
  });
}
function colorsInvalidError(label, reason, where = "draw") {
  return new VGPUError2({
    code: "VGPU-COLORS-INVALID",
    message: `Invalid colors in '${label}': ${reason}`,
    fix: `Use one { blend?, writeMask? } or null entry per color attachment of the target, aligned by index; omit colors to apply the top-level blend/writeMask to every attachment.`,
    where
  });
}
function cullInvalidError(label, value) {
  return new VGPUError2({
    code: "VGPU-CULL-INVALID",
    message: `Invalid cull '${String(value)}' in '${label}'.`,
    fix: `Use "none", "front", or "back"; omit it for no culling.`,
    where: "draw"
  });
}
function frontFaceInvalidError(label, value) {
  return new VGPUError2({
    code: "VGPU-FRONTFACE-INVALID",
    message: `Invalid frontFace '${String(value)}' in '${label}'.`,
    fix: `Use "ccw" or "cw"; omit it for counter-clockwise.`,
    where: "draw"
  });
}
function unclippedDepthInvalidError(label, reason) {
  return new VGPUError2({
    code: "VGPU-UNCLIPPED-DEPTH-INVALID",
    message: `Invalid unclippedDepth in '${label}': ${reason}`,
    fix: `Use a boolean. unclippedDepth: true needs the "depth-clip-control" device feature \u2014 request it with init({ requiredFeatures: ["depth-clip-control"] }) on an adapter that supports it. Omit the option to keep depth clipping.`,
    where: "draw"
  });
}
function depthInvalidError(label, reason) {
  return new VGPUError2({
    code: "VGPU-DEPTH-INVALID",
    message: `Invalid depth in '${label}': ${reason}`,
    fix: `Use false or { write?, compare?, bias?, biasSlopeScale?, biasClamp? }; omit it for { write: true, compare: "less-equal" }.`,
    where: "draw"
  });
}
function stencilInvalidError(label, reason, where = "draw") {
  return new VGPUError2({
    code: "VGPU-STENCIL-INVALID",
    message: `Invalid stencil in '${label}': ${reason}`,
    fix: `Use { front?, back?, readMask?, writeMask?, ref? } with GPUCompareFunction/GPUStencilOperation faces and u32 masks, against a target whose depth format has a stencil aspect (depth: "depth24plus-stencil8"); omit it for WebGPU's pass-through defaults.`,
    where
  });
}
function bundleStencilReferenceError(bundleId, drawLabel) {
  return new VGPUError2({
    code: "VGPU-BUNDLE-STENCIL-REF",
    message: `bundle '${bundleId}' cannot record draw '${drawLabel}': stencil.ref is render-pass state and render bundle encoders cannot set it.`,
    fix: `Encode the draw with p.draw(...) in a frame pass, or drop ref from the draw's stencil.`,
    where: "bundle"
  });
}
function multisampleInvalidError(label, reason, where = "draw") {
  return new VGPUError2({
    code: "VGPU-MULTISAMPLE-INVALID",
    message: `Invalid multisample in '${label}': ${reason}`,
    fix: `Use { alphaToCoverage?, mask? }: alphaToCoverage needs a target created with msaa: true, and mask must be an integer in [0, 0xFFFFFFFF] (bits above the target's sampleCount are ignored). Omit multisample for full-coverage defaults.`,
    where
  });
}
function constantsInvalidError(label, reason, where = "draw") {
  return new VGPUError2({
    code: "VGPU-CONSTANTS-INVALID",
    message: `Invalid constants in '${label}': ${reason}`,
    fix: `Key WGSL \`override\` constants by name, or by the decimal string of N when the declaration has @id(N); values are finite numbers or booleans, converted to the override's WGSL type (bool/i32/u32/f32/f16). Every override without a default value must be provided. Omit constants to keep the WGSL defaults.`,
    where
  });
}
function entryInvalidError(label, reason, where = "draw") {
  return new VGPUError2({
    code: "VGPU-ENTRY-INVALID",
    message: `Invalid entry in '${label}': ${reason}`,
    fix: `Use a matching stage name: draw { vertex?, fragment? }, effect { fragment? }, compute string. Defaults prefer vs_main/fs_main/cs_main, otherwise first-in-stage.`,
    where
  });
}
function indirectInvalidError(label, reason, where) {
  return new VGPUError2({
    code: "VGPU-INDIRECT-INVALID",
    message: `Invalid indirect in '${label}': ${reason}`,
    fix: `Pass a storage buffer created with storage(gpu, bytes, { indirect: true }) \u2014 bare, or as { buffer, offset? } with a 4-aligned byte offset \u2014 sized so the GPU-read arguments fit: 16 bytes for drawIndirect, 20 for drawIndexedIndirect, 12 for dispatchWorkgroupsIndirect. Omit indirect to use CPU-side counts.`,
    where
  });
}
function passPreserveMsaaError() {
  return new VGPUError2({
    code: "VGPU-PASS-PRESERVE-MSAA",
    message: "clear:false cannot preserve MSAA; use a non-MSAA target.",
    fix: "Use non-MSAA for accumulation.",
    where: "Frame.pass"
  });
}
function passClearDepthInvalidError(value, reason = "expected a number in [0, 1].", fix = `Use 1 (default), or 0 with depth: { compare: "greater" } for reversed-Z.`) {
  return new VGPUError2({
    code: "VGPU-PASS-CLEARDEPTH-INVALID",
    message: `clearDepth received ${String(value)}; ${reason}`,
    fix,
    where: "Frame.pass"
  });
}
function passViewportInvalidError(reason) {
  return new VGPUError2({
    code: "VGPU-PASS-VIEWPORT-INVALID",
    message: `Invalid viewport: ${reason}`,
    fix: `Use { x?, y?, width, height, minDepth?, maxDepth? } finite numbers within device limits; omit it for the full target.`,
    where: "Frame.pass"
  });
}
function passScissorInvalidError(reason) {
  return new VGPUError2({
    code: "VGPU-PASS-SCISSOR-INVALID",
    message: `Invalid scissor: ${reason}`,
    fix: `Use [x, y, width, height] non-negative integers with x + width and y + height within the target's current pixel size; omit it for the full target.`,
    where: "Frame.pass"
  });
}
function passPreserveClearDepthError() {
  return new VGPUError2({
    code: "VGPU-PASS-PRESERVE-CLEARDEPTH",
    message: "clear:false preserves depth; clearDepth cannot apply.",
    fix: "Remove clearDepth, or let the pass clear.",
    where: "Frame.pass"
  });
}
function passClearStencilInvalidError(reason) {
  return new VGPUError2({
    code: "VGPU-PASS-CLEARSTENCIL-INVALID",
    message: `clearStencil ${reason}`,
    fix: `Use an integer in [0, 0xFFFFFFFF] on a target whose depth format has a stencil aspect, e.g. depth: "depth24plus-stencil8"; the value is masked to the stencil aspect's bit width.`,
    where: "Frame.pass"
  });
}
function passPreserveClearStencilError() {
  return new VGPUError2({
    code: "VGPU-PASS-PRESERVE-CLEARSTENCIL",
    message: "clear:false preserves stencil; clearStencil cannot apply.",
    fix: "Remove clearStencil, or let the pass clear.",
    where: "Frame.pass"
  });
}
function passDepthReadOnlyError(reason, fix, where = "Frame.pass") {
  return new VGPUError2({
    code: "VGPU-PASS-DEPTH-READONLY",
    message: `depthReadOnly ${reason}`,
    fix,
    where
  });
}
function passDepthReadOnlyMsaaError() {
  return new VGPUError2({
    code: "VGPU-PASS-DEPTH-READONLY-MSAA",
    message: `depthReadOnly cannot read an MSAA target's depth: multisampled depth is stored with storeOp "discard", so a read-only pass tests against discarded contents.`,
    fix: "Use a non-MSAA target for read-only depth, or drop depthReadOnly and let the pass own its depth.",
    where: "Frame.pass"
  });
}
function timerInvalidError(reason, fix, where = "timer") {
  return new VGPUError2({
    code: "VGPU-TIMER-INVALID",
    message: `Invalid timer use: ${reason}`,
    fix,
    where
  });
}
function timerCapacityError(maxSpans, maxQueries) {
  return new VGPUError2({
    code: "VGPU-TIMER-CAPACITY",
    message: `frame exceeds ${maxSpans} timed spans; a timer holds one timestamp query set and WebGPU createQuerySet requires count <= ${maxQueries} (2 queries per span).`,
    fix: "Time fewer passes per frame, or spread timing across frames.",
    where: "Frame.pass"
  });
}
function visibilityInvalidError(reason, fix, where = "visibility") {
  return new VGPUError2({
    code: "VGPU-VIS-INVALID",
    message: `Invalid visibility use: ${reason}`,
    fix,
    where
  });
}
function visibilityCapacityLimitError(value, maxQueries) {
  return new VGPUError2({
    code: "VGPU-VIS-CAPACITY-LIMIT",
    message: `capacity received ${String(value)}; expected an integer in [1, ${maxQueries}] \u2014 a visibility instance holds one occlusion query set and WebGPU createQuerySet requires count <= ${maxQueries}.`,
    fix: `Use visibility(gpu, { capacity }) with an integer capacity of at most ${maxQueries} (default 64), or create several visibility instances.`,
    where: "visibility"
  });
}
function visibilityCapacityError(capacity) {
  return new VGPUError2({
    code: "VGPU-VIS-CAPACITY",
    message: `frame uses more than the declared ${capacity} occlusion query slot(s); the query set is bound to this frame's pass descriptors and cannot grow mid-frame.`,
    fix: `Raise visibility(gpu, { capacity }) (max 4096), or dispose() unused query handles so fewer slots are needed per frame.`,
    where: "FramePass.occlusion"
  });
}
function visibilityLabelDuplicateError(label) {
  return new VGPUError2({
    code: "VGPU-VIS-LABEL-DUPLICATE",
    message: `query label '${label}' is already live on this visibility instance.`,
    fix: `Reuse the existing handle \u2014 vis.query(label) handles are stable, created once outside the loop \u2014 or dispose() the old handle first, or pick a distinct label.`,
    where: "Visibility.query"
  });
}
function visibilityDisposedError(what, where) {
  return new VGPUError2({
    code: "VGPU-VIS-DISPOSED",
    message: `the ${what} is disposed.`,
    fix: what === "visibility" ? "Create a new instance with visibility(gpu)." : "Create a new handle with vis.query(label).",
    where
  });
}
function visibilityNoDepthError() {
  return new VGPUError2({
    code: "VGPU-VIS-NO-DEPTH",
    message: 'visibility is set, but the pass target has no depth attachment; without depth testing an occlusion query passes for anything rasterized, so it always reports "visible" and is useless for culling.',
    fix: "Create the target with depth: true (or a depth format), or drop visibility from this pass.",
    where: "Frame.pass"
  });
}
function queryNoVisibilityError() {
  return new VGPUError2({
    code: "VGPU-QUERY-NO-VISIBILITY",
    message: "occlusion() needs the pass to be opened with a visibility instance; the render pass has no occlusionQuerySet to write into.",
    fix: "Open the pass with f.pass({ target, visibility: vis }, ...) using the visibility(gpu) instance that created the query handle.",
    where: "FramePass.occlusion"
  });
}
function queryNestedError() {
  return new VGPUError2({
    code: "VGPU-QUERY-NESTED",
    message: "occlusion() cannot nest inside an active occlusion() body; WebGPU allows one active occlusion query per pass at a time.",
    fix: "Encode each occlusion scope sequentially: p.occlusion(a, ...); p.occlusion(b, ...).",
    where: "FramePass.occlusion"
  });
}
function queryDuplicateError(label) {
  return new VGPUError2({
    code: "VGPU-QUERY-DUPLICATE",
    message: `query '${label}' was already used this frame; a slot holds one result per frame, so reuse would silently overwrite it.`,
    fix: `Use one handle per measured object per frame, e.g. vis.query("${label}-2") for a second scope.`,
    where: "FramePass.occlusion"
  });
}
function targetRequiredError(where = "Frame.pass") {
  return new VGPUError2({
    code: "VGPU-TARGET-REQUIRED",
    message: "Target required. Fix: pass surface(gpu, canvas) or target(gpu, { size }) as { target }.",
    where
  });
}
function meshError(code, where, message, fix) {
  return new VGPUError2({ code, message: `${code}: ${message}`, fix, where });
}
function meshLayoutInvalidError(where, message) {
  return meshError("VGPU-MESH-LAYOUT-INVALID", where, message, "Fix attributes/formats/offsets; use non-numeric names and 4-aligned stride <= 2048.");
}
function meshLimitExceededError(where, message) {
  return meshError("VGPU-MESH-LIMIT-EXCEEDED", where, message, "Use <= 8 buffers and <= 16 attributes (or the device limits).");
}
function meshLocationConflictError(where, location2) {
  return meshError("VGPU-MESH-LOCATION-CONFLICT", where, `Duplicate geometry @location(${location2}).`, "Use unique locations, or omit them for name matching.");
}
function meshDataMisalignedError(where, message) {
  return meshError("VGPU-MESH-DATA-MISALIGNED", where, message, "Fix: repack data, set matching stride, or give raw buffers an explicit count.");
}
function meshRangeInvalidError(where, message) {
  return meshError("VGPU-MESH-RANGE-INVALID", where, message, "Use index ranges for indexed geometries, vertex ranges otherwise, within geometry counts.");
}
function meshWriteRangeError(where, message) {
  return meshError("VGPU-MESH-WRITE-RANGE", where, message, "Write within the buffer byteLength, or create a larger geometry.");
}
function meshAttributeUnmatchedError(where, name, available = []) {
  return meshError("VGPU-MESH-ATTRIBUTE-UNMATCHED", where, `Geometry attribute '${name}' has no shader input.`, `Use shader name${available.length ? ` (${available.join(",")})` : ""} or { location:n }.`);
}
function meshAttributeAmbiguousError(where, name, locations) {
  return meshError("VGPU-MESH-ATTRIBUTE-UNMATCHED", where, `Geometry attribute '${name}' matches locations ${locations.join(",")}.`, "Rename inputs or set { location:n }.");
}
function meshInputMissingError(where, name, available = []) {
  return meshError("VGPU-MESH-INPUT-MISSING", where, `Geometry lacks shader input '${name}'.`, `Add/remove it. Geometry attributes: ${available.join(",") || "none"}.`);
}
function meshFormatMismatchError(where, name, meshFormat, shaderType) {
  return meshError("VGPU-MESH-FORMAT-MISMATCH", where, `Attribute '${name}' ${meshFormat} != shader ${shaderType}.`, "Match the float/sint/uint shader base type; widths may differ.");
}
function pipelineLayoutGapError(group) {
  return new VGPUError2({
    code: "VGPU-PIPELINE-LAYOUT-GAP",
    message: `Pipeline bind group ${group} is missing.`,
    fix: "Use consecutive @group() indices starting at 0.",
    where: "pipeline layout"
  });
}
function compileFailedError(where, cause, signature) {
  return new VGPUError2({
    code: "VGPU-COMPILE-FAILED",
    message: "WebGPU pipeline compilation failed.",
    fix: "Check WGSL, pipeline bindings, device limits, and render target/vertex layouts when applicable.",
    where,
    cause,
    detail: signature ? { signature } : void 0
  });
}
function compileDisposedError(where) {
  return new VGPUError2({
    code: "VGPU-COMPILE-DISPOSED",
    message: "GPU disposed during pipeline compilation.",
    where
  });
}
function compileSignatureInvalidError(where, reason) {
  return new VGPUError2({
    code: "VGPU-COMPILE-SIGNATURE-INVALID",
    message: `Invalid TargetSignature: ${reason}`,
    fix: "Pass { colors, depth?, sampleCount?:1|4 } or a Target.",
    where
  });
}
function targetStencilOnlyDepthError(format) {
  return new VGPUError2({
    code: "VGPU-TARGET-DEPTH-STENCIL-ONLY",
    message: `depth received '${format}'; stencil-only depth targets are not supported yet.`,
    fix: `Use a format with a depth aspect such as "depth24plus" or "depth24plus-stencil8".`,
    where: "target"
  });
}
function targetSizeRequiredError() {
  return new VGPUError2({
    code: "VGPU-TARGET-SIZE-REQUIRED",
    message: "Target size required. Fix: target(gpu, { size: [w,h] }); update surface-derived targets in onResize.",
    where: "target"
  });
}
function surfaceNotInFrameError(where) {
  return new VGPUError2({
    code: "VGPU-SURFACE-NOT-IN-FRAME",
    message: "Surface targets are only available inside frame(gpu).",
    fix: "Encode surface draws inside frame(gpu, ...); compile(surface) and bundle(gpu, { target: surface }, ...) can prepare outside a frame.",
    where
  });
}
function surfaceDepthInvalidError(received) {
  return new VGPUError2({
    code: "VGPU-SURFACE-DEPTH-INVALID",
    message: "Surface depth must be false, true, or a depth-aspect texture format.",
    fix: 'Use depth: true, a depth-aspect format such as "depth24plus", or omit depth.',
    where: "surface",
    detail: { actual: typeof received === "string" || typeof received === "number" ? received : void 0, type: typeof received }
  });
}
function surfaceMsaaInvalidError(received) {
  return new VGPUError2({
    code: "VGPU-SURFACE-MSAA-INVALID",
    message: "Surface msaa must be false, true, or 4.",
    fix: "Use msaa: false for one sample, msaa: true or msaa: 4 for four samples, or omit msaa.",
    where: "surface",
    detail: { actual: typeof received === "string" || typeof received === "number" ? received : void 0, type: typeof received }
  });
}
function surfaceContextError() {
  return new VGPUError2({
    code: "VGPU-SURFACE-CONTEXT",
    message: "Canvas WebGPU context failed. Fix: check navigator.gpu and remove any existing 2d/webgl context.",
    where: "surface"
  });
}
function surfaceDuplicateError(label) {
  return new VGPUError2({
    code: "VGPU-SURFACE-DUPLICATE",
    message: `Canvas already has surface${label ? ` '${label}'` : ""}. Fix: reuse or dispose it.`,
    where: "surface"
  });
}
function surfaceDisposedError(label) {
  return new VGPUError2({
    code: "VGPU-SURFACE-DISPOSED",
    message: `Surface '${label ?? "surface"}' is disposed. Fix: call surface(gpu, canvas).`,
    where: "surface"
  });
}
function surfaceAutoResizeUnsupportedError() {
  return new VGPUError2({
    code: "VGPU-SURFACE-AUTORESIZE-UNSUPPORTED",
    message: "autoResize needs clientWidth. Fix: call surface.resize([w,h]) for OffscreenCanvas; onResize still fires.",
    where: "surface"
  });
}
function surfaceResizeReentrantError(label) {
  return new VGPUError2({
    code: "VGPU-SURFACE-RESIZE-REENTRANT",
    message: `Cannot resize this surface${label ? ` '${label}'` : ""} in onResize. Fix: resize derived targets only.`,
    where: "surface.resize"
  });
}
function clearColorInvalidError(where) {
  return new VGPUError2({
    code: "VGPU-CLEAR-COLOR-INVALID",
    message: `Invalid ${where}: expected four finite numbers.`,
    fix: "Assign [r, g, b, a] or a GPUColor object ({ r, g, b, a }).",
    where
  });
}
function clockDeltaInvalidError(received) {
  return new VGPUError2({
    code: "VGPU-CLOCK-DELTA-INVALID",
    message: `clock.advance() received ${String(received)}; expected a finite, non-negative number of seconds.`,
    fix: "Pass the elapsed seconds, e.g. clock(gpu).advance(1 / 60); use frame(gpu) alone to advance with wall-clock time.",
    where: "clock.advance"
  });
}
function asyncFrameCallbackError(where) {
  return new VGPUError2({
    code: "VGPU-ASYNC-FRAME-CALLBACK",
    message: `${where} callbacks must be synchronous.`,
    where,
    fix: "Await preparation before frame()/frameLoop(); keep the frame callback synchronous."
  });
}
function frameReentrantError() {
  return new VGPUError2({
    code: "VGPU-FRAME-REENTRANT",
    message: "Nested frame(gpu) is invalid. Fix: queue work for the next frame.",
    where: "frame"
  });
}
function queryReadbackError(label, cause) {
  return new VGPUError2({
    code: "VGPU-QUERY-READBACK",
    message: `${label} dropped a query readback: ${describeCause(cause)}`,
    fix: "Usually a lost or destroyed device: recreate the gpu (and the timer/visibility instance) before reading queries again. Results resume on the next successful readback; the frame itself is unaffected.",
    where: "QueryRing.onSubmitted",
    cause
  });
}
function frameCanceledError(where) {
  return new VGPUError2({
    code: "VGPU-FRAME-CANCELED",
    message: "the frame was canceled; its command encoder was dropped and nothing more can be encoded or submitted on it.",
    fix: "Open a new frame(gpu) for further work; cancel() is the last operation on a frame.",
    where
  });
}
function framePassActiveError(where) {
  return new VGPUError2({
    code: "VGPU-FRAME-PASS-ACTIVE",
    message: "the frame cannot be canceled while a pass callback is active.",
    fix: "Return from the frame.pass(...) callback first, then call frame.cancel(); this keeps pass descriptor resources alive until the pass is closed.",
    where
  });
}
function frameAlreadySubmittedError(where) {
  return new VGPUError2({
    code: "VGPU-FRAME-SUBMITTED",
    message: "the frame was already submitted; submitted GPU work cannot be canceled.",
    fix: "Call cancel() only on a frame you decided not to submit; the frame you did submit needs no cleanup.",
    where
  });
}
function incompatibleResourceError(binding, expected, fix) {
  return new VGPUError2({
    code: "VGPU-R1-BINDING-INCOMPATIBLE-RESOURCE",
    message: `binding \`${binding.name}\` @group(${binding.group}) @binding(${binding.binding}) needs ${expected}.`,
    fix,
    where: "set"
  });
}
function unsupportedError(where, message, fix) {
  return new VGPUError2({ code: "VGPU-RING1-UNSUPPORTED", message, fix, where });
}
function setValueInvalidError(detail, message) {
  return new VGPUError2({
    code: "VGPU-SET-VALUE-INVALID",
    message: `Invalid WGSL value at '${detail.path}': ${message}.`,
    fix: "Pass the exact reflected structure, vector, matrix, and array shapes; use integral in-range values for i32/u32.",
    where: "set",
    detail
  });
}
function unpreparedShaderSourceError() {
  return new VGPUError2({
    code: "VGPU-SHADER-SOURCE-UNPREPARED",
    message: "The renderer requires a prepared ShaderSource v2, but received raw WGSL or a v1 artifact.",
    fix: "Use a compatible @vgpu/wgsl loader, rebuild shader assets, or call prepareShader() from @vgpu/wgsl/prepare.",
    where: "shader source"
  });
}
function unsupportedShaderSourceVersionError(version, producer) {
  return new VGPUError2({
    code: "VGPU-SHADER-SOURCE-VERSION",
    message: `ShaderSource version ${version} is unsupported; this runtime supports version 2${producer ? ` (producer: ${producer})` : ""}.`,
    fix: "Align the shader producer and vgpu runtime versions, then regenerate the artifact.",
    where: "shader source",
    detail: { actual: version, expected: 2, reason: producer ? `producer: ${producer}` : void 0 }
  });
}
function invalidShaderSourceError(field, reason) {
  return new VGPUError2({
    code: "VGPU-SHADER-SOURCE-INVALID",
    message: `Invalid ShaderSource field '${field}': ${reason}.`,
    fix: "Regenerate the shader artifact with a compatible @vgpu/wgsl producer.",
    where: "shader source",
    detail: { path: field, reason }
  });
}
function writableStorageAliasingError(where) {
  return new VGPUError2({
    code: "VGPU-R1-STORAGE-ALIASING",
    message: "`src` and writable `dst` alias. Fix: alternate them with pingPongStorage(gpu).",
    where
  });
}
function sharedUniformLayoutMismatchError(opts) {
  return new VGPUError2({
    code: "VGPU-R1-SHARED-UNIFORMS-LAYOUT-MISMATCH",
    message: `Uniform '${opts.bindingName}' layout ${opts.adoptedLayout} from ${opts.adoptedSource} != ${opts.incomingLayout} from ${opts.incomingSource}. Fix: align structs or split uniforms.`,
    where: "uniforms"
  });
}
function describeCause(cause) {
  if (cause instanceof Error)
    return `${cause.name}: ${cause.message}`;
  return String(cause);
}
function missingBindingFix(drawLabel, binding) {
  switch (binding.kind) {
    case "sampler":
      return `${drawLabel}.set({${binding.name}:sampler(gpu)})`;
    case "texture":
      return `${drawLabel}.set({${binding.name}:scene.color})`;
    case "buffer":
      return binding.addressSpace === "uniform" ? `${drawLabel}.set({${binding.name}:{ /* values */ }})` : `${drawLabel}.set({${binding.name}:buffer})`;
    default:
      return `${drawLabel}.set({${binding.name}:resource})`;
  }
}

// node_modules/vgpu/dist/lifecycle.js
function assertDeviceUsable(device, where) {
  device.assertUsable(where);
}
function isDeviceUsable(device) {
  try {
    assertDeviceUsable(device, "Device");
    return true;
  } catch {
    return false;
  }
}
function assertBufferUsable(buffer, where, device) {
  buffer.assertUsable(where, device);
}

// node_modules/vgpu/dist/submitted-work-done.js
function submittedWorkDone(device) {
  try {
    return device.gpu.queue.onSubmittedWorkDone?.() ?? Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
}

// node_modules/vgpu/dist/kernel.js
var PHASES = ["scheduler", "resource", "service"];
function serviceToken(name) {
  return { name };
}
var kernels = /* @__PURE__ */ new WeakMap();
function kernelOf(gpu2) {
  const kernel = kernels.get(gpu2);
  if (!kernel) {
    throw new VGPUError2({
      code: "VGPU-GPU-FOREIGN",
      message: "This object was not created by init(); it has no vgpu kernel.",
      fix: "Pass the gpu returned by init() from vgpu, vgpu/node or vgpu/mock.",
      where: "gpu"
    });
  }
  return kernel;
}
var KernelImpl = class {
  device;
  #services = /* @__PURE__ */ new Map();
  #owners = new Map(PHASES.map((phase) => [phase, /* @__PURE__ */ new Set()]));
  #errorListeners = /* @__PURE__ */ new Set();
  #pendingDeliveries = /* @__PURE__ */ new Set();
  #settledSources = /* @__PURE__ */ new Set();
  #lossStops = /* @__PURE__ */ new Set();
  #releaseDeviceLoss;
  #resolveLost;
  lost;
  #disposed = false;
  #lossInfo;
  constructor(device) {
    this.device = device;
    let resolveLost;
    this.lost = new Promise((resolve) => {
      resolveLost = resolve;
    });
    this.#resolveLost = resolveLost;
    this.#releaseDeviceLoss = onObservedDeviceLoss(device, (info) => {
      if (this.#disposed || this.#lossInfo)
        return;
      this.#lossInfo = info;
      const stops = [...this.#lossStops];
      this.#lossStops.clear();
      for (const stop of stops) {
        try {
          stop();
        } catch {
        }
      }
      this.#resolveLost(info);
    });
  }
  get disposed() {
    return this.#disposed;
  }
  service(token, factory) {
    const existing = this.#services.get(token);
    if (existing !== void 0)
      return existing;
    const created = factory(this);
    this.#services.set(token, created);
    return created;
  }
  peekService(token) {
    return this.#services.get(token);
  }
  own(phase, disposer) {
    const set = this.#owners.get(phase);
    set.add(disposer);
    return () => {
      set.delete(disposer);
    };
  }
  stopOnLoss(stop) {
    if (this.#lossInfo || this.#disposed) {
      stop();
      return () => void 0;
    }
    this.#lossStops.add(stop);
    return () => {
      this.#lossStops.delete(stop);
    };
  }
  addErrorListener(cb) {
    this.#errorListeners.add(cb);
    return () => {
      this.#errorListeners.delete(cb);
    };
  }
  reportError(error) {
    if (this.#disposed)
      return Promise.resolve();
    const delivery = Promise.resolve().then(() => {
      const listeners = [...this.#errorListeners];
      if (!listeners.length) {
        console.error(error);
        return;
      }
      for (const listener of listeners) {
        try {
          listener(error);
        } catch (listenerError) {
          console.error(listenerError);
        }
      }
    });
    return this.trackDelivery(delivery);
  }
  trackDelivery(promise) {
    const tracked = Promise.resolve(promise).then(() => void 0, (error) => {
      console.error(error);
    });
    this.#pendingDeliveries.add(tracked);
    void tracked.finally(() => this.#pendingDeliveries.delete(tracked));
    return tracked;
  }
  registerSettledSource(source) {
    this.#settledSources.add(source);
    return () => {
      this.#settledSources.delete(source);
    };
  }
  async settled() {
    const queueFence = !this.#disposed && isDeviceUsable(this.device) ? submittedWorkDone(this.device) : void 0;
    const sources = [...this.#settledSources];
    const snapshot = [
      ...this.#pendingDeliveries,
      ...sources.flatMap((source) => {
        try {
          return source();
        } catch (error) {
          return [Promise.reject(error)];
        }
      })
    ];
    if (queueFence)
      snapshot.push(queueFence);
    await Promise.allSettled(snapshot);
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#releaseDeviceLoss();
    for (const phase of PHASES) {
      const set = this.#owners.get(phase);
      for (const disposer of [...set])
        disposer();
      set.clear();
    }
    this.#services.clear();
    this.#settledSources.clear();
    this.#lossStops.clear();
    this.#errorListeners.clear();
    this.device.dispose();
  }
};
function attachKernel(device) {
  const kernel = new KernelImpl(device);
  const gpu2 = {
    device,
    gpu: device.gpu,
    lost: kernel.lost,
    get disposed() {
      return kernel.disposed;
    },
    onError: (cb) => kernel.addErrorListener(cb),
    settled: () => kernel.settled(),
    dispose: () => {
      kernel.dispose();
    }
  };
  kernels.set(gpu2, kernel);
  return gpu2;
}
function onObservedDeviceLoss(device, observer) {
  return device.onObservedLoss(observer);
}
async function createCoreGpu(entry, opts = {}, adapterFactory) {
  return attachKernel(await createDevice(entry, opts, adapterFactory));
}
async function createDevice(entry, opts, adapterFactory) {
  if (opts.adapter || adapterFactory)
    return (opts.adapter ?? adapterFactory()).requestDevice(opts);
  if (entry === "browser")
    return requestBrowserDevice(opts);
  throw unsupportedError("init", `init(${entry}) requires adapterFactory.`);
}
async function requestBrowserDevice(opts) {
  const nav = globalThis.navigator;
  const adapter = await nav.gpu?.requestAdapter({ powerPreference: opts.powerPreference });
  if (!adapter)
    throw unsupportedError("init", "navigator.gpu.requestAdapter() returned null.");
  validateRequiredFeatures(adapter.features, opts.requiredFeatures);
  const gpuDevice = await adapter.requestDevice({ requiredFeatures: opts.requiredFeatures, requiredLimits: opts.requiredLimits });
  return new Device(gpuDevice, adapter.info ?? null);
}

// node_modules/vgpu/dist/init-from-device.js
async function initFromDevice(device) {
  if (!isGPUDeviceShape(device))
    throw initError("VGPU-INIT-DEVICE-INVALID", "Invalid external GPUDevice shape.");
  const wrapped = new Device(device, null, "external");
  await Promise.resolve();
  try {
    assertDeviceUsable(wrapped, "initFromDevice");
    return attachKernel(wrapped);
  } catch (error) {
    wrapped.dispose();
    throw error;
  }
}
function isGPUDeviceShape(value) {
  if (typeof value !== "object" && typeof value !== "function" || value === null)
    return false;
  try {
    const d = value;
    return (typeof d.queue === "object" || typeof d.queue === "function") && d.queue !== null && typeof d.createBuffer === "function" && typeof d.createCommandEncoder === "function" && !!d.lost && typeof d.lost.then === "function";
  } catch {
    return false;
  }
}
function initError(code, message) {
  return new VGPUError2({ code, message, where: "initFromDevice" });
}

// node_modules/vgpu/dist/draw-protocols.js
var BINDING_RESOURCE = /* @__PURE__ */ Symbol("vgpu.bindingResource");
function bindingResourceOf(value) {
  const method = typeof value === "object" && value !== null ? value[BINDING_RESOURCE] : void 0;
  return typeof method === "function" ? value : void 0;
}
var SURFACE_TARGET = /* @__PURE__ */ Symbol("vgpu.surfaceTarget");
function isSurfaceTarget(value) {
  return typeof value === "object" && value !== null && value[SURFACE_TARGET] === true;
}
var TARGET_SIGNATURE = /* @__PURE__ */ Symbol("vgpu.targetSignature");
function targetSignatureOf(value) {
  const method = typeof value === "object" && value !== null ? value[TARGET_SIGNATURE] : void 0;
  return typeof method === "function" ? method.call(value) : void 0;
}
var geometryLayoutResolver = /* @__PURE__ */ Symbol("vgpu.geometry.layoutResolver");
var geometryLiveness = /* @__PURE__ */ Symbol("vgpu.geometry.liveness");
function geometryLivenessOf(value) {
  const method = typeof value === "object" && value !== null ? value[geometryLiveness] : void 0;
  return typeof method === "function" ? value : void 0;
}

// node_modules/vgpu/dist/live-kernel.js
function liveKernel(gpu2, where) {
  const kernel = kernelOf(gpu2);
  if (kernel.disposed)
    throw gpuDisposedError(where);
  assertDeviceUsable(kernel.device, where);
  return kernel;
}
function gpuDisposedError(where) {
  return new VGPUError2({
    code: "VGPU-GPU-DISPOSED",
    message: `${where}() ran after gpu.dispose(); the device and everything it owned are gone.`,
    fix: "Create resources before disposing the gpu, or init() a new one.",
    where
  });
}
function ownQueryFeature(kernel, create) {
  let release = () => void 0;
  const feature = create({
    trackSettled: (promise) => {
      void kernel.trackDelivery(promise);
    },
    errorSink: (error) => kernel.reportError(error),
    onDispose: () => {
      release();
    }
  });
  release = kernel.own("resource", () => feature.dispose());
  return feature;
}
function ownResource(kernel, resource2, destroy, onDestroyed) {
  const release = kernel.own("resource", () => destroy(resource2));
  onDestroyed?.(release);
  return resource2;
}

// node_modules/vgpu/dist/scene/geometry-descriptor.js
var geometryComposition = /* @__PURE__ */ Symbol("vgpu.geometry.composition");
var Geometry = class {
  vertexCount;
  indexCount;
  instanceCount;
  vertexBuffers;
  indexBuffer;
  indexFormat;
  vertexBufferLayouts;
  topology;
  stripIndexFormat;
  buffers;
  #indexOwned;
  #indexByteLength;
  #normalized;
  #resolvedLayouts = /* @__PURE__ */ new Map();
  #destroyHooks = /* @__PURE__ */ new Set();
  #destroyed = false;
  constructor(device, opts) {
    const where = "geometry";
    if (opts.buffers.length > 8)
      throw meshLimitExceededError(where, `${opts.buffers.length} vertex buffers exceed limit 8.`);
    let attrCount = 0;
    const locations = /* @__PURE__ */ new Set();
    const normalized = opts.buffers.map((buffer, i) => {
      const n = normalizeBuffer(device, buffer, `${where}.buffers[${i}]`);
      attrCount += n.attributes.length;
      for (const attr of n.attributes) {
        if (attr.location === void 0)
          continue;
        if (locations.has(attr.location))
          throw meshLocationConflictError(`${where}.buffers[${i}]`, attr.location);
        locations.add(attr.location);
      }
      return n;
    });
    const maxAttributes = device.gpu.limits.maxVertexAttributes;
    if (attrCount > maxAttributes)
      throw meshLimitExceededError(where, `${attrCount} attributes exceed device limit ${maxAttributes}.`);
    const topology = opts.topology ?? "triangle-list";
    if (!TOPOLOGIES.has(topology))
      throw meshLayoutInvalidError(where, `Invalid topology: ${String(topology)}.`);
    const index = normalizeIndex(device, opts, where);
    const vertexCapacity = deriveCount(normalized, "vertex");
    const instanceCapacity = deriveCount(normalized, "instance");
    requireExplicitRawCount(normalized, "vertex", opts.vertexCount ?? vertexCapacity, where);
    requireExplicitRawCount(normalized, "instance", opts.instanceCount ?? instanceCapacity, where);
    validateOptionalCapacity(where, "vertexCount", opts.vertexCount, vertexCapacity);
    validateOptionalCapacity(where, "instanceCount", opts.instanceCount, instanceCapacity);
    validateOptionalCapacity(where, "indexCount", opts.indexCount, index.count);
    this.topology = topology;
    this.stripIndexFormat = topology.endsWith("strip") ? index.format : void 0;
    this.#normalized = normalized;
    this.vertexBufferLayouts = Object.freeze(normalized.map((n) => n.layout));
    this.vertexBuffers = Object.freeze(normalized.map((n) => n.gpu));
    this.buffers = Object.freeze(normalized.map((n, i) => new InternalGeometryBuffer(`${where}.buffers[${i}]`, n)));
    this.vertexCount = opts.vertexCount ?? vertexCapacity;
    this.instanceCount = opts.instanceCount ?? instanceCapacity;
    this.indexBuffer = index.gpu;
    this.indexFormat = index.format;
    this.indexCount = opts.indexCount ?? index.count;
    this.#indexOwned = index.owned;
    this.#indexByteLength = index.byteLength;
    lockPublicGeometryProperties(this);
  }
  /** @internal Resolves named attributes for one reflected vertex entry point. */
  [geometryLayoutResolver](inputs, where) {
    this[geometryLiveness](where);
    const key = inputs.map((input) => `${input.name}:${input.location}:${shaderTypeBase(input.type)}`).join("|");
    const cached = this.#resolvedLayouts.get(key);
    if (cached)
      return cached;
    const covered = /* @__PURE__ */ new Set();
    const names = this.#normalized.flatMap((buffer) => buffer.attributes.map((attribute) => attribute.name));
    const layouts = this.#normalized.map((buffer) => {
      const source = [...buffer.layout.attributes];
      const attributes = buffer.attributes.map((attribute, index) => {
        const matches = attribute.location === void 0 ? inputs.filter((input2) => input2.name === attribute.name) : [];
        if (attribute.location === void 0 && matches.length === 0)
          throw meshAttributeUnmatchedError(where, attribute.name, inputs.map((input2) => input2.name));
        if (matches.length > 1)
          throw meshAttributeAmbiguousError(where, attribute.name, matches.map((input2) => input2.location));
        const location2 = attribute.location ?? matches[0].location;
        if (covered.has(location2))
          throw meshLocationConflictError(where, location2);
        covered.add(location2);
        const input = inputs.find((candidate) => candidate.location === location2);
        if (input && vertexFormatBase(attribute.format) !== shaderTypeBase(input.type))
          throw meshFormatMismatchError(where, attribute.name, attribute.format, shaderTypeBase(input.type));
        return Object.freeze({ ...source[index], shaderLocation: location2 });
      });
      return Object.freeze({ arrayStride: buffer.layout.arrayStride, ...buffer.layout.stepMode ? { stepMode: buffer.layout.stepMode } : {}, attributes: Object.freeze(attributes) });
    });
    for (const input of inputs)
      if (!covered.has(input.location))
        throw meshInputMissingError(where, input.name, names);
    const result = Object.freeze(layouts);
    this.#resolvedLayouts.set(key, result);
    return result;
  }
  /** @internal Guards cached draw and bundle commands immediately before buffer use. */
  [geometryLiveness](where) {
    const custom = geometryLivenessOverrides.get(this);
    if (custom)
      return custom(where);
    if (this.#destroyed)
      throw meshLayoutInvalidError(where, "Geometry is destroyed; create a live geometry and rebuild the draw or bundle.");
  }
  /** @internal Keeps private normalized metadata behind a module-local nominal key. */
  [geometryComposition]() {
    return { normalized: this.#normalized, destroyed: this.#destroyed };
  }
  /** Creates a frozen range view sharing this geometry's buffers and layout identity. */
  slice(opts = {}) {
    return new InternalGeometrySlice(this, opts);
  }
  /** Updates bytes in vertex buffer stream 0 without resizing it. */
  write(data, byteOffset = 0) {
    const first = this.buffers[0];
    if (!first)
      throw meshWriteRangeError("geometry.write", "No vertex buffer 0; add one before writing.");
    first.write(data, byteOffset);
  }
  /** Updates bytes in the owned index buffer without resizing it. */
  writeIndices(data, byteOffset = 0) {
    if (this.#destroyed)
      throw meshWriteRangeError("geometry.writeIndices", "Geometry is destroyed; create a new geometry before writing.");
    if (!this.#indexOwned || this.#indexByteLength === void 0)
      throw meshWriteRangeError("geometry.writeIndices", "No owned index buffer; write caller-owned buffers directly.");
    validateWriteRange("geometry.writeIndices", this.#indexByteLength, data.byteLength, byteOffset);
    this.#indexOwned.write(data, byteOffset);
  }
  /** Destroys buffers owned by this geometry; caller-owned buffers are untouched. */
  destroy() {
    if (this.#destroyed)
      return;
    this.#destroyed = true;
    for (const buffer of this.buffers)
      buffer.destroyOwned();
    this.#indexOwned?.destroy();
    for (const hook of [...this.#destroyHooks])
      hook();
    this.#destroyHooks.clear();
  }
  /**
   * @internal Ownership hook: runs once, right after `destroy()` freed the buffers, so the owner
   * that registered this geometry with the kernel can drop its teardown registration.
   */
  onDestroy(hook) {
    if (this.#destroyed) {
      hook();
      return () => void 0;
    }
    this.#destroyHooks.add(hook);
    return () => {
      this.#destroyHooks.delete(hook);
    };
  }
};
var InternalGeometryBuffer = class {
  where;
  inner;
  gpu;
  stride;
  stepMode;
  #state = { destroyed: false };
  constructor(where, inner) {
    this.where = where;
    this.inner = inner;
    this.gpu = inner.gpu;
    this.stride = inner.stride;
    this.stepMode = inner.stepMode;
    Object.freeze(this);
  }
  write(data, byteOffset = 0) {
    if (this.#state.destroyed)
      throw meshWriteRangeError(this.where, "Geometry is destroyed; create a new geometry before writing.");
    if (!this.inner.owned || this.inner.byteLength === void 0)
      throw meshWriteRangeError(this.where, "Caller-owned buffer; write it directly.");
    validateWriteRange(this.where, this.inner.byteLength, byteLength(data), byteOffset);
    this.inner.owned.write(data, byteOffset);
  }
  destroyOwned() {
    this.#state.destroyed = true;
    this.inner.owned?.destroy();
  }
};
var InternalGeometrySlice = class {
  geometry;
  vertexCount;
  indexCount;
  instanceCount;
  vertexBuffers;
  indexBuffer;
  indexFormat;
  vertexBufferLayouts;
  topology;
  stripIndexFormat;
  firstIndex;
  baseVertex;
  firstVertex;
  [geometryLayoutResolver](inputs, where) {
    return this.geometry[geometryLayoutResolver](inputs, where);
  }
  [geometryLiveness](where) {
    this.geometry[geometryLiveness](where);
  }
  constructor(geometry2, opts) {
    this.geometry = geometry2;
    this.vertexBuffers = geometry2.vertexBuffers;
    this.indexBuffer = geometry2.indexBuffer;
    this.indexFormat = geometry2.indexFormat;
    this.vertexBufferLayouts = geometry2.vertexBufferLayouts;
    this.topology = geometry2.topology;
    this.stripIndexFormat = geometry2.stripIndexFormat;
    if (geometry2.indexBuffer) {
      if (opts.firstVertex !== void 0 || opts.vertexCount !== void 0)
        throw meshRangeInvalidError("geometry.slice", "Indexed slice needs firstIndex/indexCount/baseVertex; omit vertex range fields.");
      const firstIndex = opts.firstIndex ?? 0;
      const max = geometry2.indexCount ?? 0;
      const count = opts.indexCount ?? max - firstIndex;
      validateRange("geometry.slice", "firstIndex", firstIndex, max);
      validateRange("geometry.slice", "indexCount", count, max - firstIndex);
      validateRange("geometry.slice", "baseVertex", opts.baseVertex ?? 0, Number.MAX_SAFE_INTEGER);
      this.firstIndex = firstIndex;
      this.indexCount = count;
      this.baseVertex = opts.baseVertex ?? 0;
      this.vertexCount = geometry2.vertexCount;
    } else {
      if (opts.firstIndex !== void 0 || opts.indexCount !== void 0 || opts.baseVertex !== void 0)
        throw meshRangeInvalidError("geometry.slice", "Non-indexed slice needs firstVertex/vertexCount; omit index range fields.");
      const firstVertex = opts.firstVertex ?? 0;
      const max = geometry2.vertexCount ?? 0;
      const count = opts.vertexCount ?? max - firstVertex;
      validateRange("geometry.slice", "firstVertex", firstVertex, max);
      validateRange("geometry.slice", "vertexCount", count, max - firstVertex);
      this.firstVertex = firstVertex;
      this.vertexCount = count;
      this.indexCount = geometry2.indexCount;
    }
    validateRange("geometry.slice", "instanceCount", opts.instanceCount ?? geometry2.instanceCount ?? 0, Number.MAX_SAFE_INTEGER);
    this.instanceCount = opts.instanceCount ?? geometry2.instanceCount;
    Object.freeze(this);
  }
};
function geometry(gpu2, input) {
  const kernel = liveKernel(gpu2, "geometry");
  const opts = isRecipe(input) ? input.build(kernel.device) : input;
  return ownGeometry(kernel, new Geometry(kernel.device, opts));
}
function isRecipe(value) {
  return "build" in value && typeof value.build === "function";
}
function ownGeometry(kernel, value) {
  geometryProvenance.set(value, kernel);
  return ownResource(kernel, value, (owned) => owned.destroy(), (cb) => {
    value.onDestroy(cb);
  });
}
var geometryProvenance = /* @__PURE__ */ new WeakMap();
var geometryLivenessOverrides = /* @__PURE__ */ new WeakMap();
function formatByteSize(fmt) {
  if (fmt === "unorm10-10-10-2" || fmt === "unorm8x4-bgra")
    return 4;
  const m = /^(float|uint|sint|unorm|snorm)(8|16|32)(?:x([234]))?$/.exec(fmt);
  if (!m)
    return 0;
  const [, kind, bits, lanes] = m;
  if (bits === "32" ? /norm/.test(kind) : !lanes || lanes === "3" || bits === "8" && kind === "float")
    return 0;
  return Number(bits) / 8 * Number(lanes ?? 1);
}
function normalizeBuffer(device, opts, where) {
  if (opts.data !== void 0 && opts.buffer !== void 0)
    throw meshLayoutInvalidError(where, "Choose data or buffer, not both.");
  const stepMode = opts.stepMode ?? "vertex";
  if (stepMode !== "vertex" && stepMode !== "instance")
    throw meshLayoutInvalidError(where, `Invalid stepMode: ${String(stepMode)}.`);
  const attrs = [];
  const metas = [];
  let packedSize = 0;
  for (const [name, value] of Object.entries(opts.attributes)) {
    if (/^\d+$/.test(name))
      throw meshLayoutInvalidError(where, `Attribute '${name}' is numeric; use a non-numeric name.`);
    const desc = typeof value === "string" ? { format: value } : value;
    const size = formatByteSize(desc.format);
    if (!size)
      throw meshLayoutInvalidError(where, `Unknown GPUVertexFormat '${desc.format}'.`);
    const attrOffset = desc.offset ?? packedSize;
    const align2 = Math.min(4, size);
    if (!Number.isInteger(attrOffset) || attrOffset < 0 || attrOffset % align2 !== 0)
      throw meshLayoutInvalidError(where, `Attribute '${name}' offset ${String(attrOffset)} needs ${align2}-byte alignment.`);
    if (desc.location !== void 0 && (!Number.isInteger(desc.location) || desc.location < 0 || desc.location >= device.gpu.limits.maxVertexAttributes))
      throw meshLayoutInvalidError(where, `Location ${String(desc.location)} for '${name}' is outside limit ${device.gpu.limits.maxVertexAttributes}.`);
    attrs.push({ shaderLocation: desc.location ?? attrs.length, offset: attrOffset, format: desc.format });
    metas.push({ name, format: desc.format, location: desc.location });
    packedSize += size;
  }
  const stride = opts.stride ?? roundUp4(packedSize);
  if (!Number.isInteger(stride) || stride <= 0 || stride > 2048 || stride % 4 !== 0)
    throw meshLayoutInvalidError(where, `Stride ${String(stride)} must be 4-aligned in [4,2048].`);
  for (const [i, attr] of attrs.entries()) {
    const size = formatByteSize(attr.format);
    if (attr.offset + size > stride)
      throw meshLayoutInvalidError(where, `Attribute '${metas[i]?.name}' (${attr.offset}+${size}) exceeds stride ${stride}.`);
  }
  const bytes2 = opts.data ? byteLength(opts.data) : void 0;
  if (bytes2 !== void 0 && bytes2 % stride !== 0)
    throw meshDataMisalignedError(where, `Data byteLength ${bytes2} is not divisible by stride ${stride}.`);
  const owned = opts.data !== void 0 ? device.createBuffer({ label: opts.label, size: Math.max(4, bytes2 ?? 0), usage: ["vertex", "copy_dst"] }) : void 0;
  try {
    if (owned && opts.data)
      owned.write(opts.data);
  } catch (cause) {
    owned?.destroy();
    throw cause;
  }
  const layout2 = Object.freeze({ arrayStride: stride, ...opts.stepMode ? { stepMode } : {}, attributes: Object.freeze(attrs) });
  return { layout: layout2, attributes: Object.freeze(metas), stride, stepMode, byteLength: bytes2, gpu: owned?.gpu ?? requiredBuffer(opts.buffer, where), owned };
}
function normalizeIndex(device, opts, where) {
  if (opts.indices !== void 0 && opts.indexBuffer !== void 0)
    throw meshLayoutInvalidError(where, "Choose indices or indexBuffer, not both.");
  if (opts.indices === void 0) {
    const rawFields = [opts.indexBuffer, opts.indexFormat, opts.indexCount];
    const present = rawFields.filter((value) => value !== void 0).length;
    if (present !== 0 && present !== 3)
      throw meshLayoutInvalidError(where, "Provide indexBuffer, indexFormat, and indexCount together.");
    if (opts.indexFormat !== void 0 && opts.indexFormat !== "uint16" && opts.indexFormat !== "uint32")
      throw meshLayoutInvalidError(where, `Unknown index format '${String(opts.indexFormat)}'.`);
    if (opts.indexCount !== void 0)
      validateRange(where, "indexCount", opts.indexCount, Number.MAX_SAFE_INTEGER);
    return { gpu: opts.indexBuffer, format: opts.indexFormat, count: opts.indexCount };
  }
  if (opts.indexFormat !== void 0)
    throw meshLayoutInvalidError(where, "indices infer format; omit indexFormat.");
  const data = Array.isArray(opts.indices) ? new Uint32Array(opts.indices) : opts.indices;
  const format = data instanceof Uint16Array ? "uint16" : "uint32";
  const bytes2 = data.byteLength;
  if (bytes2 % (format === "uint16" ? 2 : 4) !== 0)
    throw meshDataMisalignedError(where, `Index byteLength ${bytes2} is invalid for ${format}.`);
  const size = Math.max(4, Math.ceil(bytes2 / 4) * 4);
  const owned = device.createBuffer({ label: opts.label ? `${opts.label}.indices` : void 0, size, usage: ["index", "copy_dst"] });
  try {
    if (bytes2 % 4 === 0)
      owned.write(data);
    else {
      const padded = new Uint8Array(size);
      padded.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      owned.write(padded);
    }
  } catch (cause) {
    owned.destroy();
    throw cause;
  }
  return { gpu: owned.gpu, owned, format, count: data.length, byteLength: bytes2 };
}
function deriveCount(buffers, stepMode) {
  let count;
  for (const buffer of buffers)
    if (buffer.stepMode === stepMode && buffer.byteLength !== void 0)
      count = Math.min(count ?? Infinity, Math.floor(buffer.byteLength / buffer.stride));
  return count;
}
function requireExplicitRawCount(buffers, stepMode, count, where) {
  if (count === void 0 && buffers.some((buffer) => buffer.stepMode === stepMode && buffer.byteLength === void 0))
    throw meshLayoutInvalidError(where, `Raw ${stepMode} buffer needs ${stepMode}Count.`);
}
function validateOptionalCapacity(where, field, value, capacity) {
  if (value === void 0)
    return;
  validateRange(where, field, value, capacity ?? Number.MAX_SAFE_INTEGER);
}
function lockPublicGeometryProperties(geometry2) {
  for (const key of Object.keys(geometry2))
    if (key !== "destroyed")
      Object.defineProperty(geometry2, key, { writable: false, configurable: false });
}
var TOPOLOGIES = /* @__PURE__ */ new Set(["point-list", "line-list", "line-strip", "triangle-list", "triangle-strip"]);
function requiredBuffer(buffer, where) {
  if (!buffer)
    throw meshLayoutInvalidError(where, "Provide geometry buffer data or buffer.");
  return buffer;
}
function byteLength(data) {
  return data.byteLength;
}
function roundUp4(n) {
  return n + 3 & ~3;
}
function validateWriteRange(where, capacity, length, offset) {
  if (!Number.isInteger(offset) || offset < 0 || offset % 4 !== 0 || length % 4 !== 0 || offset + length > capacity)
    throw meshWriteRangeError(where, `Write size ${length}/offset ${String(offset)} must be 4-aligned within ${capacity} bytes.`);
}
function validateRange(where, field, value, max) {
  if (!Number.isInteger(value) || value < 0 || value > max)
    throw meshRangeInvalidError(where, `${field}=${String(value)} must be an integer in [0,${max}].`);
}
function vertexFormatBase(format) {
  if (format.startsWith("sint"))
    return "i32";
  if (format.startsWith("uint"))
    return "u32";
  return "f32";
}
function shaderTypeBase(type) {
  if (type.kind === "scalar")
    return type.name;
  if (type.kind === "vector" || type.kind === "matrix" || type.kind === "atomic")
    return shaderTypeBase(type.element);
  return type.kind;
}

// node_modules/vgpu/dist/core/uniform.js
var defaultVisibility = (globalThis.GPUShaderStage?.VERTEX ?? 1) | (globalThis.GPUShaderStage?.FRAGMENT ?? 2);
var Uniform = class {
  device;
  size;
  buffer;
  bindGroupLayout;
  bindGroup;
  #destroyed = false;
  constructor(device, opts) {
    this.device = device;
    this.size = opts.size;
    this.buffer = device.createBuffer({ size: opts.size, usage: ["uniform", "copy_dst"], label: opts.label });
    this.bindGroupLayout = opts.bindGroupLayout ?? createBindGroupLayout(device, {
      label: opts.label ? `${opts.label}.bgl` : void 0,
      entries: [bind.uniform(0, opts.visibility ?? defaultVisibility, { minBindingSize: opts.size })]
    });
    this.bindGroup = createBindGroup(device, {
      label: opts.label ? `${opts.label}.bg` : void 0,
      layout: this.bindGroupLayout,
      entries: [bind.resource(0, this.buffer)]
    });
  }
  /** The underlying uniform `GPUBuffer`. */
  get gpu() {
    return this.buffer.gpu;
  }
  /**
   * Upload `data` to the buffer via `queue.writeBuffer`. No dynamic offset; the
   * bind group is unchanged. Call only when the uniform contents actually change.
   */
  write(data, offset = 0) {
    this.buffer.write(data, offset);
  }
  destroy() {
    if (this.#destroyed)
      return;
    this.#destroyed = true;
    this.buffer.destroy();
  }
  dispose() {
    this.destroy();
  }
};

// node_modules/vgpu/dist/core/render-bundle.js
var RenderBundleRecorder = class {
  gpu;
  constructor(gpu2) {
    this.gpu = gpu2;
  }
  setPipeline(pipeline) {
    this.gpu.setPipeline(pipeline);
  }
  setBindGroup(index, group, dynamicOffsets) {
    this.gpu.setBindGroup(index, group, dynamicOffsets);
  }
  setVertexBuffer(slot, buffer, offset = 0, size) {
    this.gpu.setVertexBuffer(slot, gpuBuffer(buffer), offset, size);
  }
  draw(optionsOrVertexCount, instanceCount = 1, firstVertex = 0, firstInstance = 0) {
    if (typeof optionsOrVertexCount === "number") {
      this.gpu.draw(optionsOrVertexCount, instanceCount, firstVertex, firstInstance);
      return;
    }
    this.gpu.draw(optionsOrVertexCount.vertexCount, optionsOrVertexCount.instanceCount ?? 1, optionsOrVertexCount.firstVertex ?? 0, optionsOrVertexCount.firstInstance ?? 0);
  }
};
function createRenderBundle(device, opts) {
  const encoder = device.gpu.createRenderBundleEncoder({
    label: opts.label,
    colorFormats: opts.colorFormats,
    depthStencilFormat: opts.depthStencilFormat,
    sampleCount: opts.sampleCount,
    depthReadOnly: opts.depthReadOnly,
    stencilReadOnly: opts.stencilReadOnly
  });
  opts.record(new RenderBundleRecorder(encoder));
  return encoder.finish({ label: opts.label });
}
function gpuBuffer(buffer) {
  return buffer instanceof Buffer2 ? buffer.gpu : buffer;
}

// node_modules/vgpu/dist/binding-lifetime.js
var MAINTENANCE_BUDGET = 16;
var internals = /* @__PURE__ */ new WeakMap();
function createBindingLifetimeService() {
  const markers = /* @__PURE__ */ new WeakMap();
  const state = {
    records: /* @__PURE__ */ new Map(),
    dependencies: /* @__PURE__ */ new Map(),
    markerRefs: /* @__PURE__ */ new Map(),
    markerFinalizer: new FinalizationRegistry((marker) => state.markerRefs.delete(marker)),
    finalizer: new FinalizationRegistry((record) => removeRecord(state, record)),
    nextRecord: 1,
    nextMarker: 1,
    maintenanceVisits: 0,
    targetedVisits: 0,
    disposed: false
  };
  const service = {
    destroyEpoch: 0,
    marker(resource2, dependency, subscribe) {
      let marker = markers.get(resource2);
      if (marker)
        return marker;
      service.maintain();
      marker = { dependency, destroyed: false };
      markers.set(resource2, marker);
      const markerId = state.nextMarker++;
      const markerRef = new WeakRef(marker);
      state.markerRefs.set(markerId, markerRef);
      state.markerFinalizer.register(marker, markerId, markerRef);
      const serviceRef = new WeakRef(service);
      marker.unsubscribe = subscribeMarker(subscribe, marker, markerId, markerRef, serviceRef);
      return marker;
    },
    register(target2, dependencies) {
      if (state.disposed)
        return void 0;
      service.maintain();
      if (dependencies.length === 0)
        return void 0;
      const id = state.nextRecord++;
      const record = {
        id,
        target: new WeakRef(target2),
        dependencies: [...new Set(dependencies)],
        token: {}
      };
      appendRecord(state, record);
      for (const dependency of record.dependencies) {
        let bucket = state.dependencies.get(dependency);
        if (!bucket)
          state.dependencies.set(dependency, bucket = /* @__PURE__ */ new Set());
        bucket.add(id);
      }
      state.finalizer.register(target2, id, record.token);
      return id;
    },
    unregister(record) {
      if (record !== void 0)
        removeRecord(state, record);
    },
    invalidate(dependency, filter) {
      service.maintain();
      const bucket = state.dependencies.get(dependency);
      if (!bucket)
        return;
      for (const id of [...bucket]) {
        state.targetedVisits += 1;
        const record = state.records.get(id);
        if (!record)
          continue;
        const target2 = record.target.deref();
        if (target2 && filter && !filter(target2))
          continue;
        if (target2)
          target2.invalidateLifetime(id, dependency);
        removeRecord(state, id);
      }
    },
    maintain() {
      if (state.disposed || state.head === void 0)
        return;
      let id = state.cursor ?? state.head;
      for (let visited = 0; visited < MAINTENANCE_BUDGET && state.head !== void 0; visited += 1) {
        const record = state.records.get(id);
        if (!record) {
          id = state.head;
          continue;
        }
        state.maintenanceVisits += 1;
        const next = record.next ?? state.head;
        if (!record.target.deref())
          removeRecord(state, id);
        if (state.head === void 0)
          break;
        id = state.records.has(next) ? next : state.head;
      }
      state.cursor = state.head === void 0 ? void 0 : id;
    },
    dispose() {
      if (state.disposed)
        return;
      state.disposed = true;
      service.destroyEpoch++;
      for (const reference of state.markerRefs.values()) {
        state.markerFinalizer.unregister(reference);
        reference.deref()?.unsubscribe?.();
      }
      state.markerRefs.clear();
      for (const id of [...state.records.keys()])
        removeRecord(state, id);
      state.dependencies.clear();
      state.head = void 0;
      state.cursor = void 0;
    }
  };
  internals.set(service, state);
  return service;
}
function subscribeMarker(subscribe, marker, markerId, unregisterToken, serviceRef) {
  return subscribe(() => {
    if (marker.destroyed)
      return;
    marker.destroyed = true;
    const service = serviceRef.deref();
    const state = service && internals.get(service);
    if (!service || !state)
      return;
    state.markerFinalizer.unregister(unregisterToken);
    state.markerRefs.delete(markerId);
    service.destroyEpoch++;
    service.invalidate(marker.dependency);
  });
}
function appendRecord(state, record) {
  if (state.head === void 0) {
    record.previous = record.id;
    record.next = record.id;
    state.head = record.id;
    state.cursor = record.id;
  } else {
    const head = state.records.get(state.head);
    const tail2 = state.records.get(head.previous);
    record.previous = tail2.id;
    record.next = head.id;
    tail2.next = record.id;
    head.previous = record.id;
  }
  state.records.set(record.id, record);
}
function removeRecord(state, id) {
  const record = state.records.get(id);
  if (!record)
    return;
  state.finalizer.unregister(record.token);
  for (const dependency of record.dependencies) {
    const bucket = state.dependencies.get(dependency);
    bucket?.delete(id);
    if (bucket?.size === 0)
      state.dependencies.delete(dependency);
  }
  if (record.next === id) {
    state.head = void 0;
    state.cursor = void 0;
  } else {
    const previous = state.records.get(record.previous);
    const next = state.records.get(record.next);
    if (previous)
      previous.next = record.next;
    if (next)
      next.previous = record.previous;
    if (state.head === id)
      state.head = record.next;
    if (state.cursor === id)
      state.cursor = record.next;
  }
  state.records.delete(id);
}

// node_modules/vgpu/dist/bind-cache.js
var CAPTURE_PAGE_KIND = "uniform-page";
var MAX_OWNER_ENTRIES = 64;
var MAX_CAPTURE_VARIANTS = 16;
var CacheEntry = class {
  cache;
  shard;
  group;
  layout;
  key;
  capture;
  bindGroup;
  record;
  used = ++clock;
  constructor(cache, shard, group, layout2, key, capture, bindGroup) {
    this.cache = cache;
    this.shard = shard;
    this.group = group;
    this.layout = layout2;
    this.key = key;
    this.capture = capture;
    this.bindGroup = bindGroup;
  }
  invalidateLifetime() {
    removeEntry(this.cache, this);
  }
};
var states = /* @__PURE__ */ new WeakMap();
var clock = 0;
function bindGroupClock() {
  return clock;
}
function createBindGroupCache() {
  const state = { lifetime: createBindingLifetimeService(), shards: /* @__PURE__ */ new WeakMap(), disposed: false };
  const cache = {
    lifetime: state.lifetime,
    getOrCreate(owner, group, layout2, bindings, dependencies, factory, key = bindGroupKeyOf(bindings)) {
      let shard = state.shards.get(owner);
      if (!shard) {
        shard = { groups: /* @__PURE__ */ new Map(), lru: /* @__PURE__ */ new Map(), captures: /* @__PURE__ */ new Map() };
        state.shards.set(owner, shard);
      }
      let layouts = shard.groups.get(group);
      if (!layouts)
        shard.groups.set(group, layouts = /* @__PURE__ */ new Map());
      let entries = layouts.get(layout2);
      if (!entries)
        layouts.set(layout2, entries = /* @__PURE__ */ new Map());
      const existing = entries.get(key);
      if (existing) {
        existing.used = ++clock;
        return existing.bindGroup;
      }
      const capture = bindings.some(({ key: key2 }) => isCapturedRange(key2));
      const entry = new CacheEntry(state, new WeakRef(shard), group, layout2, key, capture, factory());
      entries.set(key, entry);
      shard.lru.set(entry, true);
      entry.record = state.lifetime.register(entry, dependencies.map(baseIdentityKey));
      if (capture) {
        let variants = shard.captures.get(group);
        if (!variants)
          shard.captures.set(group, variants = /* @__PURE__ */ new Map());
        variants.set(entry, true);
        if (variants.size > MAX_CAPTURE_VARIANTS)
          removeEntry(state, leastRecent(variants));
      }
      if (shard.lru.size > MAX_OWNER_ENTRIES)
        removeEntry(state, leastRecent(shard.lru));
      return entry.bindGroup;
    },
    marker(resource2, identity2, subscribe) {
      return state.lifetime.marker(resource2, baseIdentityKey(identity2), subscribe);
    },
    evictIdentity(identity2, unusedSince) {
      state.lifetime.invalidate(baseIdentityKey(identity2), unusedSince === void 0 ? void 0 : (target2) => !(target2 instanceof CacheEntry) || target2.used <= unusedSince);
    },
    clearOwner(owner, group) {
      state.lifetime.maintain();
      const shard = state.shards.get(owner);
      if (!shard)
        return;
      for (const entry of [...shard.lru.keys()])
        if (group === void 0 || entry.group === group)
          removeEntry(state, entry);
      if (group === void 0)
        state.shards.delete(owner);
    },
    dispose() {
      if (state.disposed)
        return;
      state.disposed = true;
      state.shards = /* @__PURE__ */ new WeakMap();
      state.lifetime.dispose();
    }
  };
  states.set(cache, state);
  return cache;
}
var keys = /* @__PURE__ */ new WeakMap();
var keyBuilds = 0;
function identityKey(identity2) {
  if (typeof identity2 === "string" || typeof identity2 === "number")
    return `${typeof identity2}:${String(identity2)}`;
  let key = keys.get(identity2);
  if (key === void 0) {
    key = `${identity2.kind}:${identity2.id}`;
    if ("offset" in identity2)
      key += `@${identity2.offset}+${identity2.size}`;
    keys.set(identity2, key);
  }
  return key;
}
function baseIdentityKey(identity2) {
  if (typeof identity2 === "string" || typeof identity2 === "number")
    return `${typeof identity2}:${String(identity2)}`;
  return `${identity2.kind}:${identity2.id}`;
}
function leastRecent(entries) {
  let oldest;
  for (const entry of entries.keys())
    if (!oldest || entry.used < oldest.used)
      oldest = entry;
  return oldest;
}
function bindGroupKeyOf(bindings) {
  keyBuilds++;
  let sorted = true;
  for (let index = 1; index < bindings.length; index++)
    if (bindings[index - 1].binding > bindings[index].binding)
      sorted = false;
  const ordered = sorted ? bindings : [...bindings].sort((left, right) => left.binding - right.binding);
  let key = "";
  for (const { binding, key: identity2 } of ordered) {
    const part = identityKey(identity2);
    key += `${binding}:${part.length}:${part}`;
  }
  return key;
}
function isCapturedRange(identity2) {
  return typeof identity2 === "object" && identity2.kind === CAPTURE_PAGE_KIND;
}
function removeEntry(state, entry) {
  state.lifetime.unregister(entry.record);
  entry.record = void 0;
  const shard = entry.shard.deref();
  if (!shard)
    return;
  const layouts = shard.groups.get(entry.group);
  const entries = layouts?.get(entry.layout);
  if (entries?.get(entry.key) !== entry)
    return;
  entries.delete(entry.key);
  shard.lru.delete(entry);
  const variants = entry.capture ? shard.captures.get(entry.group) : void 0;
  variants?.delete(entry);
  if (variants?.size === 0)
    shard.captures.delete(entry.group);
  if (entries.size === 0)
    layouts.delete(entry.layout);
  if (layouts?.size === 0)
    shard.groups.delete(entry.group);
}

// node_modules/vgpu/dist/entry-metadata.js
function entryMetadata(entry, field, where) {
  const value = entry[field];
  if (!value) {
    throw new VGPUError2({
      code: "VGPU-REFLECT-ENTRY-METADATA-MISSING",
      message: `Entry point '${entry.name}' has no reflected ${field}.`,
      fix: "Pass the reflection from reflectSource()/resolveShader().",
      where
    });
  }
  return value;
}

// node_modules/vgpu/dist/claim-validation.js
var pendingScopes = /* @__PURE__ */ new WeakMap();
function pushClaimedGroupValidationScope(device, context) {
  if (!device.gpu.pushErrorScope || !device.gpu.popErrorScope)
    return;
  device.gpu.pushErrorScope("validation");
  const pending = pendingScopes.get(device.gpu);
  if (pending)
    pending.push(context);
  else
    pendingScopes.set(device.gpu, [context]);
}
function popLastClaimedGroupValidationScope(device) {
  const pending = pendingScopes.get(device.gpu);
  if (!pending?.length || !device.gpu.popErrorScope)
    return void 0;
  const context = pending.pop();
  if (!pending.length)
    pendingScopes.delete(device.gpu);
  return { context, error: device.gpu.popErrorScope() };
}
function popClaimedGroupValidationScopes(device) {
  const results = [];
  let result = popLastClaimedGroupValidationScope(device);
  while (result) {
    results.push(result);
    result = popLastClaimedGroupValidationScope(device);
  }
  return results;
}
function discardLastClaimedGroupValidationScope(device) {
  const result = popLastClaimedGroupValidationScope(device);
  if (result)
    suppressClaimedGroupValidationResult(result);
}
function discardClaimedGroupValidationScopes(device) {
  for (const result of popClaimedGroupValidationScopes(device))
    suppressClaimedGroupValidationResult(result);
}
function discardClaimedGroupValidationResults(results) {
  for (const result of results)
    suppressClaimedGroupValidationResult(result);
}
function claimedGroupValidationDone(device, results = [], opts = {}) {
  return settleClaimedGroupValidations(device, results, opts.errorSink ?? defaultErrorSink);
}
function preferClaimedGroupValidationResult(preferred, fallback) {
  return {
    context: preferred.context,
    error: preferValidationError(preferred.error, fallback.error)
  };
}
async function preferValidationError(preferred, fallback) {
  const results = await Promise.allSettled([preferred, fallback]);
  for (const result of results) {
    if (result.status === "fulfilled" && result.value)
      return result.value;
  }
  const rejection = results.find((result) => result.status === "rejected");
  if (rejection?.status === "rejected")
    throw rejection.reason;
  return null;
}
async function settleClaimedGroupValidations(device, results, errorSink) {
  await submittedWorkDone(device);
  for (const result of results) {
    try {
      const error = await result.error;
      if (error)
        await errorSink(claimedGroupNativeValidationError(result.context.label, result.context.group, error));
    } catch (error) {
      await errorSink(claimedGroupNativeValidationError(result.context.label, result.context.group, error));
    }
  }
}
function suppressClaimedGroupValidationResult(result) {
  void result.error.catch(() => void 0);
}
function defaultErrorSink(error) {
  console.error(error);
}

// node_modules/vgpu/dist/claim-validation-encode.js
function endRenderPassWithClaimValidation(device, pass2, validations2, fallbackContext) {
  try {
    pass2.end();
  } catch (error) {
    const scopes = popClaimedGroupValidationScopes(device);
    discardClaimedGroupValidationResults(validations2);
    discardClaimedGroupValidationResults(scopes);
    validations2.length = 0;
    const context = scopes[0]?.context ?? fallbackContext;
    if (context)
      throw claimedGroupNativeValidationError(context.label, context.group, error);
    throw error;
  }
}

// node_modules/vgpu/dist/binding-views.js
var TextureViewVariants = class {
  // Descriptor keys are a finite generated set. Weak values let inert keys outlive an abandoned
  // cache/service on a retained Texture without keeping native view wrappers alive.
  views = /* @__PURE__ */ new Map();
  registered = /* @__PURE__ */ new WeakSet();
  destroyed = false;
  invalidateLifetime() {
    this.destroyed = true;
    this.views.clear();
  }
};
var records = /* @__PURE__ */ new WeakMap();
function bindingTextureView(texture3, descriptor, cache, device) {
  const canonical = canonicalViewDescriptor(texture3, descriptor);
  if (canonical.defaultEquivalent)
    return { view: texture3.view, key: canonical.key };
  void texture3.view;
  void device.limits;
  let variants = records.get(texture3);
  if (!variants) {
    variants = new TextureViewVariants();
    records.set(texture3, variants);
  }
  if (!variants.registered.has(cache.lifetime)) {
    const marker = cache.marker(texture3, texture3.resourceIdentity, (callback) => texture3.onDestroy(callback));
    cache.lifetime.register(variants, [marker.dependency]);
    variants.registered.add(cache.lifetime);
  }
  if (variants.destroyed)
    return { view: texture3.createView(descriptor), key: canonical.key };
  let view = variants.views.get(canonical.key)?.deref();
  if (!view) {
    view = texture3.createView(descriptor);
    variants.views.set(canonical.key, new WeakRef(view));
  }
  return { view, key: canonical.key };
}
function canonicalViewDescriptor(texture3, descriptor) {
  const dimension = descriptor?.dimension ?? defaultDimension(texture3);
  const baseMipLevel = descriptor?.baseMipLevel ?? 0;
  const mipLevelCount = descriptor?.mipLevelCount ?? texture3.mipLevelCount - baseMipLevel;
  const baseArrayLayer = descriptor?.baseArrayLayer ?? 0;
  const arrayLayerCount = descriptor?.arrayLayerCount ?? defaultLayerCount(texture3, dimension, baseArrayLayer);
  const aspect = descriptor?.aspect ?? "all";
  const usage = descriptor?.usage === void 0 || descriptor.usage === 0 ? texture3.gpu.usage : descriptor.usage;
  const swizzle = descriptor?.swizzle ?? "rgba";
  const format = descriptor?.format ?? "@default";
  const fields = { format, dimension, aspect, baseMipLevel, mipLevelCount, baseArrayLayer, arrayLayerCount, usage, swizzle };
  const defaults = {
    format: "@default",
    dimension: defaultDimension(texture3),
    aspect: "all",
    baseMipLevel: 0,
    mipLevelCount: texture3.mipLevelCount,
    baseArrayLayer: 0,
    arrayLayerCount: defaultLayerCount(texture3, defaultDimension(texture3), 0),
    usage: texture3.gpu.usage,
    swizzle: "rgba"
  };
  return { key: JSON.stringify(fields), defaultEquivalent: JSON.stringify(fields) === JSON.stringify(defaults) };
}
function defaultDimension(texture3) {
  return texture3.kind === "2d-array" ? "2d-array" : texture3.kind;
}
function defaultLayerCount(texture3, dimension, baseArrayLayer) {
  return dimension === "2d-array" || dimension === "cube" || dimension === "cube-array" ? texture3.layers - baseArrayLayer : 1;
}

// node_modules/vgpu/dist/set-resources.js
var nextSyntheticResourceId = 1;
var syntheticIds = /* @__PURE__ */ new WeakMap();
function isPlainValue(value) {
  if (value === null)
    return true;
  if (typeof value !== "object")
    return true;
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer || Array.isArray(value))
    return true;
  if (value instanceof Buffer2 || value instanceof Texture)
    return false;
  if (bindingResourceOf(value))
    return false;
  if (isRawGPUBuffer2(value) || isGPUBufferBinding2(value))
    return false;
  return !hasAnyResourceShape(value);
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value) || value instanceof ArrayBuffer)
    return false;
  if (value instanceof Buffer2 || value instanceof Texture)
    return false;
  if (bindingResourceOf(value))
    return false;
  if (isRawGPUBuffer2(value) || isGPUBufferBinding2(value))
    return false;
  return !hasAnyResourceShape(value);
}
function normalizeResource(binding, value, context) {
  assertResourceBindable(binding, value, context.sourceHint);
  try {
    return normalizeLiveResource(binding, value, context);
  } catch (error) {
    const code = error?.code;
    if (code === "VGPU-CORE-TEXTURE-DESTROYED" || code === "VGPU-BUFFER-DISPOSED") {
      const label = code === "VGPU-BUFFER-DISPOSED" ? trackedBufferLabel(value) : value instanceof Texture ? value.label : asTarget(value)?.color.label;
      throw destroyedBindingError(context.sourceHint, binding, label);
    }
    throw error;
  }
}
function normalizeLiveResource(binding, value, context) {
  assertResourceBindable(binding, value, context.sourceHint);
  switch (binding.bindingLayout?.kind) {
    case "buffer":
      return normalizeBufferResource(binding, value, context);
    case "texture":
      return normalizeTextureResource(binding, value, context);
    case "sampler":
      return normalizeSamplerResource(binding, value);
    case "storageTexture":
      return normalizeStorageTextureResource(binding, value, context);
    case "externalTexture":
      throw incompatibleResourceError(binding, "external texture", "Pass a compatible GPUExternalTexture.");
    default:
      throw incompatibleResourceError(binding, "reflected resource", "Fix shader reflection bindingLayout.");
  }
}
function assertResourceBindable(binding, value, label) {
  if (isSurfaceTarget(value))
    throw surfaceNotBindableError(label, binding);
}
function normalizeBufferResource(binding, value, context) {
  const provider = bindingResourceOf(value);
  if (provider)
    return normalizeBufferBinding(binding, provider[BINDING_RESOURCE](binding, context.sourceHint), context);
  if (value instanceof Buffer2) {
    assertBufferUsable(value, `${context.sourceHint}.set`);
    return normalizeBufferBinding(binding, {
      resourceLabel: value.options.label ?? value.gpu.label,
      resource: { buffer: value.gpu },
      identity: value.resourceIdentity,
      tracked: [trackedResource(value, value.resourceIdentity)]
    }, context);
  }
  if (isUniformLike(value)) {
    assertBufferUsable(value.buffer, `${context.sourceHint}.set`);
    return normalizeBufferBinding(binding, {
      resourceLabel: value.buffer.options.label ?? value.buffer.gpu.label,
      resource: { buffer: value.gpu, offset: 0, size: value.size },
      identity: value.buffer.resourceIdentity,
      tracked: [trackedResource(value.buffer, value.buffer.resourceIdentity)]
    }, context);
  }
  if (isGPUBufferBinding2(value))
    return normalizeBufferBinding(binding, { resource: value, identity: syntheticIdentity(value.buffer) }, context);
  if (isRawGPUBuffer2(value))
    return normalizeBufferBinding(binding, { resource: { buffer: value }, identity: syntheticIdentity(value) }, context);
  throw incompatibleResourceError(binding, "buffer", `Pass a compatible Buffer/Uniform: ${binding.name}.set({ ${binding.name}: gpu.device.createBuffer(...) }).`);
}
function normalizeBufferBinding(binding, normalized, context) {
  if (!isGPUBufferBinding2(normalized.resource))
    return normalized;
  const { buffer } = normalized.resource;
  const offset = normalized.resource.offset === void 0 ? 0 : normalized.resource.offset;
  const size = normalized.resource.size === void 0 ? buffer.size - offset : normalized.resource.size;
  validateBufferRange(binding, buffer, offset, size, context.device.limits, normalized.tracked !== void 0);
  return {
    ...normalized,
    resource: { buffer, offset, size },
    identity: bufferRangeIdentity(buffer, offset, size),
    underlyingBuffer: buffer
  };
}
function validateBufferRange(binding, buffer, offset, size, limits, tracked) {
  const layout2 = binding.bindingLayout?.kind === "buffer" ? binding.bindingLayout.buffer : void 0;
  const storage3 = layout2?.type === "storage" || layout2?.type === "read-only-storage";
  const usageName = storage3 ? "storage" : "uniform";
  const usageFlag2 = globalThis.GPUBufferUsage?.[storage3 ? "STORAGE" : "UNIFORM"] ?? (storage3 ? 128 : 64);
  const alignment = storage3 ? limits.minStorageBufferOffsetAlignment : limits.minUniformBufferOffsetAlignment;
  const maximum = storage3 ? limits.maxStorageBufferBindingSize : limits.maxUniformBufferBindingSize;
  const minimum = Math.max(layout2?.minBindingSize ?? 0, binding.layout?.size ?? 0);
  const fix = `Create the buffer with ${usageName} usage and use a safe integer offset aligned to ${alignment} bytes plus a positive size from ${Math.max(1, minimum)} to ${maximum} bytes within buffer.size.`;
  const reject = (reason) => {
    throw incompatibleResourceError(binding, `a valid ${usageName} buffer range (${reason})`, fix);
  };
  if ((buffer.usage & usageFlag2) === 0) {
    const usageFix = tracked ? `Create with usage: ['${usageName}','copy_dst'].` : fix;
    throw incompatibleResourceError(binding, `a valid ${usageName} buffer range (buffer usage is missing ${usageName})`, usageFix);
  }
  if (!Number.isFinite(offset) || !Number.isSafeInteger(offset) || offset < 0)
    reject("offset must be a non-negative safe integer");
  if (!Number.isFinite(size) || !Number.isSafeInteger(size) || size <= 0)
    reject("size must be a positive safe integer");
  if (offset > buffer.size)
    reject("offset exceeds buffer.size");
  if (size > buffer.size - offset)
    reject("offset + size exceeds buffer.size");
  if (offset % alignment !== 0)
    reject(`offset must be aligned to ${alignment} bytes`);
  if (size < minimum)
    reject(`size is below the reflected minimum of ${minimum} bytes`);
  if (size > maximum)
    reject(`size exceeds the granted maximum of ${maximum} bytes`);
  if (storage3 && size % 4 !== 0)
    reject("storage size must be a multiple of 4 bytes");
}
function bufferRangeIdentity(buffer, offset, size) {
  return `buffer-range:${JSON.stringify([identityKey(syntheticIdentity(buffer)), offset, size])}`;
}
function normalizeTextureResource(binding, value, context) {
  const depthBinding = binding.bindingLayout?.kind === "texture" && binding.bindingLayout.texture.sampleType === "depth";
  const target2 = asTarget(value);
  if (target2) {
    if (depthBinding && !target2.depth)
      throw incompatibleResourceError(binding, "a target with a depth attachment", `Create it with target(gpu, { size, depth: true }) or bind a Texture: set({ ${binding.name}: scene.depth }).`);
    const texture3 = depthBinding ? target2.depth : target2.color;
    validateTextureFilterability(binding, texture3, context);
    const bound = bindingTextureView(texture3, textureViewDescriptor(texture3), context.cache, context.device);
    return {
      resourceLabel: texture3.label,
      resource: bound.view,
      identity: texture3.resourceIdentity,
      cacheIdentity: textureViewIdentity(texture3.resourceIdentity, bound.key),
      tracked: [trackedResource(target2, target2.resourceIdentity), trackedResource(texture3, texture3.resourceIdentity)],
      followedTarget: { target: target2, depth: depthBinding }
    };
  }
  if (value instanceof Texture) {
    validateTextureUsage(binding, value.usage);
    validateTextureFilterability(binding, value, context);
    const bound = bindingTextureView(value, textureViewDescriptor(value), context.cache, context.device);
    return { resourceLabel: value.label, resource: bound.view, identity: value.resourceIdentity, cacheIdentity: textureViewIdentity(value.resourceIdentity, bound.key), tracked: [trackedResource(value, value.resourceIdentity)] };
  }
  if (isTextureLike(value))
    return { resource: value.createView(), identity: value.resourceIdentity ?? syntheticIdentity(value) };
  if (typeof value === "object" && value !== null)
    return { resource: value, identity: syntheticIdentity(value) };
  throw incompatibleResourceError(binding, "texture/target", `Pass a Texture or Target: ${binding.name}.set({ ${binding.name}: scene.color }) or set({ ${binding.name}: scene }).`);
}
function normalizeStorageTextureResource(binding, value, context) {
  const layout2 = binding.bindingLayout?.kind === "storageTexture" ? binding.bindingLayout.storageTexture : void 0;
  const expected = { format: layout2?.format, viewDimension: layout2?.viewDimension ?? "2d" };
  const create = `texture(gpu, { kind: "${expected.viewDimension}", size${expected.viewDimension === "2d-array" ? ", layers" : ""}, format: "${expected.format ?? "rgba8unorm"}", usage: ["storage_binding"] })`;
  if (asTarget(value))
    throw incompatibleResourceError(binding, "a storage texture, not a Target", `Render targets are not storage textures. Create one with ${create} and set({ ${binding.name}: texture }).`);
  if (value instanceof Texture) {
    validateStorageTexture(binding, value, expected, create);
    const bound = bindingTextureView(value, storageViewDescriptor(expected.viewDimension), context.cache, context.device);
    return { resourceLabel: value.label, resource: bound.view, identity: value.resourceIdentity, cacheIdentity: textureViewIdentity(value.resourceIdentity, bound.key), tracked: [trackedResource(value, value.resourceIdentity)] };
  }
  if (isTextureLike(value))
    return { resource: value.createView(storageViewDescriptor(expected.viewDimension)), identity: value.resourceIdentity ?? syntheticIdentity(value) };
  if (typeof value === "object" && value !== null)
    return { resource: value, identity: syntheticIdentity(value) };
  throw incompatibleResourceError(binding, "a storage texture", `Pass a Texture from ${create}: set({ ${binding.name}: texture }).`);
}
function validateStorageTexture(binding, texture3, expected, create) {
  const name = texture3.label ?? "texture";
  if (!texture3.usage.includes("storage_binding"))
    throw incompatibleResourceError(binding, "a texture with storage_binding usage", `Create it with ${create}; include texture_binding too if you also sample it.`);
  if (expected.format && texture3.format !== expected.format) {
    throw incompatibleResourceError(binding, `format ${expected.format}`, `Texture '${name}' is ${texture3.format}. Create it with ${create} or declare texture_storage_${expected.viewDimension.replace("-", "_")}<${texture3.format}, ...> in WGSL.`);
  }
  const dimension = textureDimensionFor(expected.viewDimension);
  if (dimension && texture3.dimension !== dimension)
    throw incompatibleResourceError(binding, `dimension "${dimension}"`, `Texture '${name}' has kind "${texture3.kind}". Create it with ${create}.`);
}
function storageViewDescriptor(dimension) {
  return { dimension, baseMipLevel: 0, mipLevelCount: 1 };
}
function textureDimensionFor(viewDimension) {
  switch (viewDimension) {
    case "1d":
      return "1d";
    case "2d":
    case "2d-array":
      return "2d";
    case "3d":
      return "3d";
    default:
      return void 0;
  }
}
function normalizeSamplerResource(binding, value) {
  if (isSamplerLike(value))
    return { resource: value, identity: syntheticIdentity(value) };
  throw incompatibleResourceError(binding, "sampler", `Use the cached sampler: set({ ${binding.name}: sampler(gpu) }).`);
}
function isSamplerLike(value) {
  if (typeof value !== "object" || value === null)
    return false;
  if (value instanceof Buffer2 || value instanceof Texture)
    return false;
  return !isRawGPUBuffer2(value) && !isGPUBufferBinding2(value) && !isTextureLike(value) && !asTarget(value);
}
function validateTextureUsage(binding, usage) {
  if (!usage.includes("texture_binding") && !usage.includes("render_attachment")) {
    throw incompatibleResourceError(binding, "sampled texture", "Use texture_binding usage or a sampleable Target.");
  }
}
function validateTextureFilterability(binding, texture3, context) {
  if (!context.filterableTexture || context.float32Filterable)
    return;
  if (texture3.format === "r32float" || texture3.format === "rg32float" || texture3.format === "rgba32float") {
    throw textureFilterabilityError(context.sourceHint, binding, texture3.format, texture3.label ?? "texture", context.pairedSampler);
  }
}
function textureViewDescriptor(texture3) {
  return texture3.format.includes("stencil") ? { aspect: "depth-only" } : void 0;
}
function trackedResource(resource2, identity2) {
  return { resource: resource2, identity: identity2, subscribe: (callback) => resource2.onDestroy(callback) };
}
function trackedBufferLabel(value) {
  try {
    const buffer = value instanceof Buffer2 ? value : typeof value === "object" && value !== null && "buffer" in value ? value.buffer : void 0;
    return buffer instanceof Buffer2 ? buffer.options.label ?? buffer.gpu.label : void 0;
  } catch {
    return void 0;
  }
}
function asTarget(value) {
  if (typeof value !== "object" || value === null)
    return void 0;
  const record = value;
  if (!record.resourceIdentity || !record.color || typeof record.onDestroy !== "function")
    return void 0;
  return record;
}
function hasAnyResourceShape(value) {
  const record = value;
  return "gpu" in record || "bindGroup" in record || "createView" in record || "resourceIdentity" in record;
}
function syntheticIdentity(value) {
  if (typeof value !== "object" || value === null)
    return `value:${String(value)}`;
  let id = syntheticIds.get(value);
  if (!id) {
    id = { kind: "external", id: nextSyntheticResourceId++ };
    syntheticIds.set(value, id);
  }
  return id;
}
function textureViewIdentity(identity2, key) {
  return `texture-view:${JSON.stringify([identityKey(identity2), key])}`;
}
function isUniformLike(value) {
  return typeof value === "object" && value !== null && "gpu" in value && "size" in value && "buffer" in value && value.buffer instanceof Buffer2;
}
function isTextureLike(value) {
  return typeof value === "object" && value !== null && typeof value.createView === "function";
}
function isGPUBufferBinding2(value) {
  return typeof value === "object" && value !== null && "buffer" in value && isRawGPUBuffer2(value.buffer);
}
function isRawGPUBuffer2(value) {
  if (typeof value !== "object" || value === null)
    return false;
  const candidate = value;
  return Number.isSafeInteger(candidate.size) && candidate.size >= 0 && typeof candidate.usage === "number" && typeof candidate.destroy === "function" && typeof candidate.mapAsync === "function" && typeof candidate.getMappedRange === "function" && typeof candidate.unmap === "function";
}

// node_modules/vgpu/dist/bytes-equal.js
function bytesEqual(a, b) {
  const x = a instanceof Uint8Array ? a : new Uint8Array(a);
  const y = b instanceof Uint8Array ? b : new Uint8Array(b);
  if (x.byteLength !== y.byteLength)
    return false;
  for (let i = 0; i < x.byteLength; i++)
    if (x[i] !== y[i])
      return false;
  return true;
}

// node_modules/vgpu/dist/set-packing.js
function writeLayoutValue(layout2, value) {
  ensureStaticLayoutSize(layout2);
  validateValue(layout2, value, "$", 0, layout2.size);
  const bytes2 = new ArrayBuffer(layout2.size);
  writeValue(new DataView(bytes2), layout2, 0, value);
  return bytes2;
}
function ensureStaticLayoutSize(layout2) {
  if (layout2.size === void 0)
    throw unsupportedError("set", `No se puede inferir byteLength para layout runtime-sized '${layout2.name}'.`);
}
function writeValue(view, layout2, offset, value) {
  if (layout2.members)
    return writeStruct(view, layout2.members, offset, value);
  writeLeafValue(view, layout2, offset, value);
}
function writeStruct(view, members, base, value) {
  const object = value;
  for (const member of members)
    writeValue(view, member.layout, base + member.offset, object?.[member.name]);
}
function writeLeafValue(view, layout2, offset, value) {
  switch (layout2.type.kind) {
    case "scalar":
      return writeScalar(view, offset, layout2.type.name, value);
    case "atomic":
      return writeAtomic(view, offset, layout2.type, value);
    case "vector":
      return writeVector(view, offset, layout2.type, value);
    case "matrix":
      return writeMatrix(view, layout2, offset, value);
    case "array":
      return writeArray(view, layout2, offset, value);
    default:
      throw unsupportedError("set", `No hay writer para layout ${layout2.type.kind}.`);
  }
}
function writeScalar(view, offset, type, value) {
  if (type === "f32")
    view.setFloat32(offset, value, true);
  else if (type === "i32")
    view.setInt32(offset, value, true);
  else if (type === "u32" || type === "bool")
    view.setUint32(offset, type === "bool" ? value ? 1 : 0 : value, true);
  else
    view.setUint16(offset, float32ToFloat16(value), true);
}
function writeAtomic(view, offset, type, value) {
  writeScalar(view, offset, scalarName(type.element), value);
}
function writeVector(view, offset, type, value) {
  const values = value;
  const stride = scalarByteSize(type.element);
  for (let i = 0; i < type.width; i++)
    writeScalar(view, offset + i * stride, scalarName(type.element), values?.[i] ?? 0);
}
function writeMatrix(view, layout2, offset, value) {
  const matrix = layout2.type;
  const values = value;
  const scalar = scalarByteSize(matrix.element);
  const stride = layout2.stride ?? 16;
  for (let c = 0; c < matrix.columns; c++)
    for (let r = 0; r < matrix.rows; r++)
      writeScalar(view, offset + c * stride + r * scalar, scalarName(matrix.element), values?.[c * matrix.rows + r] ?? 0);
}
function writeArray(view, layout2, offset, value) {
  const values = value;
  const stride = layout2.stride ?? layout2.element?.size ?? 0;
  if (!layout2.element)
    throw unsupportedError("set", "Array layout sin element layout.");
  for (let i = 0; i < values.length; i++)
    writeValue(view, layout2.element, offset + i * stride, values[i]);
}
function validateValue(layout2, value, path, offset, byteLength2) {
  if (layout2.members) {
    validateStruct(layout2.members, value, path, offset, byteLength2);
    return;
  }
  switch (layout2.type.kind) {
    case "scalar":
      validateScalar(layout2.type.name, value, path);
      validateRange2(path, offset, scalarByteSize(layout2.type), byteLength2);
      return;
    case "atomic":
      validateScalar(scalarName(layout2.type.element), value, path);
      validateRange2(path, offset, 4, byteLength2);
      return;
    case "vector":
      validateVector(layout2.type, value, path, offset, byteLength2);
      return;
    case "matrix":
      validateMatrix(layout2, value, path, offset, byteLength2);
      return;
    case "array":
      validateArray(layout2, value, path, offset, byteLength2);
      return;
    default:
      throw unsupportedError("set", `No hay validator para layout ${layout2.type.kind}.`);
  }
}
function validateStruct(members, value, path, base, byteLength2) {
  if (!isPlainRecord(value))
    throwPacking("type", path, "an object", valueKind(value));
  const declared = new Set(members.map((member) => member.name));
  const unknown = Object.keys(value).find((name) => !declared.has(name));
  if (unknown !== void 0)
    throwPacking("unknown-field", `${path}.${unknown}`, "a declared field", unknown);
  for (const member of members) {
    const memberPath = `${path}.${member.name}`;
    if (!Object.hasOwn(value, member.name))
      throwPacking("missing-field", memberPath, "a required field", "missing");
    validateValue(member.layout, value[member.name], memberPath, base + member.offset, byteLength2);
  }
}
function validateVector(type, value, path, offset, byteLength2) {
  const values = exactArrayLike(value, path, type.width);
  const scalar = scalarName(type.element);
  const stride = scalarByteSize(type.element);
  for (let index = 0; index < type.width; index++) {
    validateScalar(scalar, values[index], `${path}[${index}]`);
    validateRange2(`${path}[${index}]`, offset + index * stride, stride, byteLength2);
  }
}
function validateMatrix(layout2, value, path, offset, byteLength2) {
  const matrix = layout2.type;
  const expected = matrix.columns * matrix.rows;
  const values = exactArrayLike(value, path, expected);
  const scalar = scalarName(matrix.element);
  const scalarSize = scalarByteSize(matrix.element);
  const stride = layout2.stride;
  if (stride === void 0)
    throw unsupportedError("set", `Matrix layout '${layout2.name}' sin stride.`);
  for (let column = 0; column < matrix.columns; column++) {
    for (let row = 0; row < matrix.rows; row++) {
      const index = column * matrix.rows + row;
      const elementPath = `${path}[${column}][${row}]`;
      validateScalar(scalar, values[index], elementPath);
      validateRange2(elementPath, offset + column * stride + row * scalarSize, scalarSize, byteLength2);
    }
  }
}
function validateArray(layout2, value, path, offset, byteLength2) {
  const values = arrayLike(value, path);
  const arrayType = layout2.type;
  if (arrayType.count !== void 0 && values.length !== arrayType.count) {
    throwPacking("shape", path, arrayType.count, values.length);
  }
  const stride = layout2.stride;
  if (stride === void 0 || !layout2.element)
    throw unsupportedError("set", `Array layout '${layout2.name}' sin stride o element layout.`);
  if (layout2.runtimeSized) {
    const expected = checkedExtent(stride, values.length, path);
    const actual = layout2.size ?? byteLength2 - offset;
    if (actual !== expected)
      throwPacking("extent", path, expected, actual);
  }
  for (let index = 0; index < values.length; index++) {
    validateValue(layout2.element, values[index], `${path}[${index}]`, offset + index * stride, byteLength2);
  }
}
function validateScalar(type, value, path) {
  if (type === "bool") {
    if (typeof value !== "boolean")
      throwPacking("type", path, "bool", valueKind(value), type);
    return;
  }
  if (typeof value !== "number")
    throwPacking("type", path, type, valueKind(value), type);
  if (type === "i32" && (!Number.isInteger(value) || value < -2147483648 || value > 2147483647)) {
    throwPacking("integer-range", path, "an integer in [-2147483648, 2147483647]", String(value), type);
  }
  if (type === "u32" && (!Number.isInteger(value) || value < 0 || value > 4294967295)) {
    throwPacking("integer-range", path, "an integer in [0, 4294967295]", String(value), type);
  }
}
function exactArrayLike(value, path, expected) {
  const values = arrayLike(value, path);
  if (values.length !== expected)
    throwPacking("shape", path, expected, values.length);
  return values;
}
function arrayLike(value, path) {
  if (Array.isArray(value))
    return value;
  if (ArrayBuffer.isView(value) && !(value instanceof DataView) && "length" in value) {
    return value;
  }
  throwPacking("type", path, "an array or typed array", valueKind(value));
}
function validateRange2(path, offset, size, byteLength2) {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || offset < 0 || size < 0 || offset > byteLength2 - size) {
    throwPacking("buffer-range", path, `${size} bytes inside ${byteLength2}`, offset);
  }
}
function checkedExtent(stride, count, path) {
  const extent = stride * count;
  if (!Number.isSafeInteger(stride) || stride < 0 || !Number.isSafeInteger(extent)) {
    throwPacking("extent", path, "a safe byte extent", String(extent));
  }
  return extent;
}
function throwPacking(reason, path, expected, actual, type) {
  const message = reason === "shape" ? `expected exactly ${expected} values, received ${actual}` : reason === "missing-field" ? "required field is missing" : reason === "unknown-field" ? `field '${actual}' is not declared by the layout` : reason === "integer-range" ? `${actual} is outside the exact ${type} range` : reason === "extent" ? `runtime extent requires ${expected} bytes, received ${actual}` : reason === "buffer-range" ? `write at byte ${actual} exceeds ${expected}` : `expected ${expected}, received ${actual}`;
  const detail = type === void 0 ? { reason, path, expected, actual } : { reason, path, expected, actual, type };
  throw setValueInvalidError(detail, message);
}
function isPlainRecord(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value) || ArrayBuffer.isView(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function valueKind(value) {
  if (value === null)
    return "null";
  if (Array.isArray(value))
    return "array";
  if (ArrayBuffer.isView(value))
    return value.constructor.name;
  return typeof value;
}
function scalarByteSize(type) {
  return scalarName(type) === "f16" ? 2 : 4;
}
function scalarName(type) {
  if (type.kind !== "scalar")
    throw unsupportedError("set", `Expected scalar, got ${type.kind}`);
  return type.name;
}
function float32ToFloat16(value) {
  const float = new Float32Array(1), int = new Uint32Array(float.buffer);
  float[0] = value;
  const x = int[0];
  const sign = x >> 16 & 32768, mantissa = x & 8388607, exponent = x >> 23 & 255;
  if (exponent === 255)
    return sign | (mantissa ? 32256 : 31744);
  const halfExponent = exponent - 127 + 15;
  if (halfExponent >= 31)
    return sign | 31744;
  if (halfExponent <= 0) {
    if (halfExponent < -10)
      return sign;
    return sign | roundRightToNearestEven(mantissa | 8388608, 14 - halfExponent);
  }
  const roundedMantissa = roundRightToNearestEven(mantissa, 13);
  if (roundedMantissa === 1024) {
    const roundedExponent = halfExponent + 1;
    return roundedExponent >= 31 ? sign | 31744 : sign | roundedExponent << 10;
  }
  return sign | halfExponent << 10 | roundedMantissa;
}
function roundRightToNearestEven(value, shift) {
  const truncated = value >>> shift;
  const remainderMask = (1 << shift) - 1;
  const remainder = value & remainderMask;
  const halfway = 1 << shift - 1;
  return remainder > halfway || remainder === halfway && (truncated & 1) === 1 ? truncated + 1 : truncated;
}

// node_modules/vgpu/dist/native-validation.js
function nativeScope(device, operation) {
  const gpu2 = device.gpu;
  const scoped = typeof gpu2.pushErrorScope === "function" && typeof gpu2.popErrorScope === "function";
  if (scoped)
    gpu2.pushErrorScope("validation");
  let active2 = scoped;
  const pop = () => {
    if (!active2)
      return Promise.resolve(null);
    active2 = false;
    try {
      return gpu2.popErrorScope().then((error) => error, (cause) => cause);
    } catch (cause) {
      return Promise.resolve(cause);
    }
  };
  try {
    const value = operation();
    return { value, error: pop() };
  } catch (cause) {
    void pop();
    throw cause;
  }
}
var validations = /* @__PURE__ */ new WeakMap();
function nativeObject(device, create, dependencies = []) {
  let captured;
  try {
    captured = nativeScope(device, create);
  } catch (cause) {
    throw cause instanceof VGPUError2 ? cause : compileFailedError("pipeline.setup", cause);
  }
  const { value, error } = captured;
  validations.set(value, { error: Promise.all([objectValidation(dependencies), error]).then((errors) => errors.find(Boolean) ?? null), claimed: false });
  return value;
}
function objectValidation(objects) {
  return Promise.all(objects.map((object) => {
    const validation = validations.get(object);
    if (validation)
      validation.claimed = true;
    return validation?.error;
  })).then((errors) => errors.find(Boolean) ?? null);
}
async function deliverObjectValidation(object, where, sink) {
  const validation = validations.get(object);
  const cause = await validation?.error;
  if (cause && !validation?.claimed)
    await sink(compileFailedError(where, cause));
}
function validateOperation(device, results, where, operation, origin) {
  try {
    const { value, error } = nativeScope(device, operation);
    results.push({ error, where, origin });
    return value;
  } catch (cause) {
    if (cause instanceof VGPUError2)
      throw cause;
    throw operationError(where, cause);
  }
}
function operationError(where, cause) {
  return new VGPUError2({ code: "VGPU-COMPUTE-VALIDATION", message: "WebGPU compute operation failed validation.", where, cause, fix: "Check pipeline compilation, resource compatibility, dispatch counts, and device limits." });
}
async function deliverOperations(results, sink) {
  const origins = await Promise.all(results.map((result) => result.origin?.()));
  let reported = false;
  for (const [index, result] of results.entries()) {
    const error = await result.error;
    if (origins[index]) {
      reported = true;
      continue;
    }
    if (!error)
      continue;
    if (!reported || result.origin) {
      await sink(operationError(result.where, error));
      reported = true;
    }
  }
}

// node_modules/vgpu/dist/set-layouts.js
var bindGroupLayoutCaches = /* @__PURE__ */ new WeakMap();
function visibilityForEntries(bindings, entries) {
  const masks = /* @__PURE__ */ new Map();
  const filterable = /* @__PURE__ */ new Set();
  const nonFilteringSamplers = /* @__PURE__ */ new Set();
  const depthTextures = new Set(bindings.filter((binding) => binding.bindingLayout?.kind === "texture" && binding.bindingLayout.texture.sampleType === "depth").map((binding) => `${binding.group}:${binding.binding}`));
  for (const entry of entries) {
    const stage2 = entry.stage === "vertex" ? 1 : entry.stage === "fragment" ? 2 : 4;
    for (const binding of entryMetadata(entry, "bindings", "visibility")) {
      const key = `${binding.group}:${binding.binding}`;
      masks.set(key, (masks.get(key) ?? 0) | stage2);
    }
    for (const pair of entryMetadata(entry, "samplingPairs", "visibility")) {
      if (pair.mode !== "filtering")
        continue;
      const textureKey = `${pair.texture.group}:${pair.texture.binding}`;
      if (depthTextures.has(textureKey))
        nonFilteringSamplers.add(`${pair.sampler.group}:${pair.sampler.binding}`);
      else
        filterable.add(textureKey);
    }
  }
  const policy = (binding) => masks.get(`${binding.group}:${binding.binding}`) ?? 0;
  Object.defineProperty(policy, "filterable", { value: filterable });
  Object.defineProperty(policy, "nonFilteringSamplers", { value: nonFilteringSamplers });
  return policy;
}
function bindGroupLayoutEntriesForGroup(bindings, group, visibility2 = defaultVisibility2) {
  return bindings.flatMap((binding) => {
    if (binding.group !== group)
      return [];
    const mask = visibility2(binding);
    const key = `${binding.group}:${binding.binding}`;
    return mask === 0 ? [] : [{ binding: binding.binding, visibility: mask, ...layoutEntry(binding, visibility2.filterable?.has(key) ?? false, visibility2.nonFilteringSamplers?.has(key) ?? false) }];
  });
}
function bindGroupLayoutsForReflection(device, label, reflection, visibility2 = defaultVisibility2) {
  const map = /* @__PURE__ */ new Map();
  const activeGroups = reflection.bindings.filter((binding) => visibility2(binding) !== 0).map((binding) => binding.group);
  const maxGroup = Math.max(-1, ...activeGroups);
  for (let group = 0; group <= maxGroup; group++)
    map.set(group, createBindGroupLayout2(device, label, reflection, group, visibility2));
  return map;
}
function createBindGroupLayout2(device, label, reflection, group, visibility2 = defaultVisibility2) {
  return cachedBindGroupLayout(device, `${label}.group${group}.bgl`, bindGroupLayoutEntriesForGroup(reflection.bindings, group, visibility2));
}
function cachedBindGroupLayout(device, label, entries) {
  let cache = bindGroupLayoutCaches.get(device.gpu);
  if (!cache) {
    cache = /* @__PURE__ */ new Map();
    bindGroupLayoutCaches.set(device.gpu, cache);
  }
  const key = JSON.stringify(entries);
  const cached = cache.get(key);
  if (cached)
    return cached;
  const layout2 = attachBindGroupLayoutMetadata(nativeObject(device, () => device.gpu.createBindGroupLayout({ label, entries })), { entries });
  cache.set(key, layout2);
  return layout2;
}
function layoutEntry(binding, filterable, nonFilteringSampler) {
  const reflected = binding.bindingLayout;
  if (!reflected)
    throw unsupportedError("bindGroupLayout", `Binding '${binding.name}' does not have a reflected bindingLayout.`);
  if (filterable && reflected.kind === "texture" && reflected.texture.sampleType === "unfilterable-float" && !reflected.texture.multisampled)
    return { texture: { ...reflected.texture, sampleType: "float" } };
  if (nonFilteringSampler && reflected.kind === "sampler" && reflected.sampler.type === "filtering")
    return { sampler: { type: "non-filtering" } };
  return reflectedToWebGPU(reflected);
}
function reflectedToWebGPU(layout2) {
  switch (layout2.kind) {
    case "buffer":
      return { buffer: { ...layout2.buffer } };
    case "sampler":
      return { sampler: { ...layout2.sampler } };
    case "texture":
      return { texture: { ...layout2.texture } };
    case "storageTexture":
      return { storageTexture: { ...layout2.storageTexture } };
    case "externalTexture":
      return { externalTexture: {} };
  }
}
function defaultVisibility2(binding) {
  const stages = globalThis.GPUShaderStage;
  const vertex = stages?.VERTEX ?? 1;
  const fragment = stages?.FRAGMENT ?? 2;
  const compute2 = stages?.COMPUTE ?? 4;
  return binding.kind === "buffer" ? vertex | fragment | compute2 : fragment | compute2;
}

// node_modules/vgpu/dist/set-core.js
var EMPTY = Object.freeze([]);
var setCoreTestStates = /* @__PURE__ */ new WeakMap();
var noCleanupFailure = /* @__PURE__ */ Symbol("no cleanup failure");
function createSetCore(options) {
  let liveOptions = options;
  const label = options.label;
  const disposedError = options.disposedError;
  const bindings = initializeBindings(options.reflection);
  const groups = [...options.bindGroupLayouts.keys()].sort((a, b) => a - b);
  const claimedGroups = /* @__PURE__ */ new Map();
  const cacheOwner = {};
  const activeByGroup = /* @__PURE__ */ new Map();
  const stats2 = { fullVerifications: 0, groupPlanBuilds: 0 };
  let verified = -1;
  let followed = [];
  const plans = /* @__PURE__ */ new Map();
  refreshLayouts();
  function changed() {
    verified = -1;
    plans.clear();
  }
  function current(operation) {
    if (!liveOptions)
      throw disposedError(operation);
    return liveOptions;
  }
  function set(values) {
    current("set");
    const changes = [];
    for (const [name, value] of Object.entries(values))
      changes.push(...setNamedValue(name, value));
    return changes;
  }
  function bindingIsActive(state) {
    return activeByGroup.get(state.info.group)?.active.has(state.info.binding) ?? false;
  }
  function refreshLayouts() {
    const options2 = current("layout");
    for (const [group, layout3] of options2.bindGroupLayouts) {
      const previous = activeByGroup.get(group);
      if (previous?.layout === layout3)
        continue;
      if (previous) {
        options2.cache.clearOwner(cacheOwner, group);
        changed();
      }
      const active2 = new Set(bindGroupLayoutMetadata(layout3)?.entries.map((entry) => entry.binding) ?? []);
      const bindings2 = options2.reflection.bindings.filter((binding) => binding.group === group && active2.has(binding.binding));
      activeByGroup.set(group, { layout: layout3, active: active2, bindings: bindings2 });
    }
  }
  function setNamedValue(name, value) {
    const direct = bindings.get(name);
    if (direct)
      return setBinding(direct, name, value);
    const member = findMemberBinding(name, bindings, label);
    if (!member)
      throw unsupportedError(`${label}.set`, `Binding '${name}' does not exist in '${label}'.`);
    return setBindingMember(member, name, value);
  }
  function setBinding(state, name, value) {
    assertResourceBindable(state.info, value, label);
    ensureGroupSettable(state.info.group);
    const ownership = ownershipFor(state.info, value);
    assertBindingOwnership(state, name, ownership);
    const before = identityString(state.identity);
    if (ownership === "lib")
      setLibOwned(state, mergeLibValue(state.libValue, value));
    else
      setUserOwned(state, value);
    state.ownership ??= ownership;
    return bindingIsActive(state) ? identityChangeFor(state, before) : [];
  }
  function setBindingMember(state, memberName, value) {
    ensureGroupSettable(state.info.group);
    const ownership = ownershipFor(state.info, value);
    assertBindingOwnership(state, memberName, ownership);
    assertMemberOwnership(state, memberName, ownership);
    if (ownership !== "lib")
      throw unsupportedError(`${label}.set`, `Member '${memberName}' needs a JS value; set resource '${state.info.name}' instead.`);
    const before = identityString(state.identity);
    const base = state.libValue ?? zeroLayoutValue(requiredLibLayout(state));
    setLibOwned(state, { ...objectValue(base), [memberName]: value });
    state.ownership ??= ownership;
    state.memberOwnership.set(memberName, ownership);
    return bindingIsActive(state) ? identityChangeFor(state, before) : [];
  }
  function setLibOwned(state, value) {
    const layout3 = requiredLibLayout(state);
    const bytes2 = writeLayoutValue(layout3, value);
    state.libValue = value;
    if (!state.buffer)
      createLibBuffer(state, layout3.size);
    if (!state.bytes || !bytesEqual(state.bytes, bytes2)) {
      state.bytes = bytes2;
      state.revision = (state.revision ?? 0) + 1;
      state.dirtyUniform = true;
    }
    if (state.liveUniform || state.info.addressSpace !== "uniform") {
      state.dirtyUniform = true;
      prepareUniform(state, false);
    }
  }
  function prepareUniform(state, retain) {
    state.prepareUniform?.(retain);
    if (state.dirtyUniform) {
      state.buffer.write(state.bytes, 0);
      state.dirtyUniform = false;
    }
    if (retain)
      state.liveUniform = true;
  }
  function resourceContext(binding) {
    const options2 = current("set");
    const entry = bindGroupLayoutMetadata(options2.bindGroupLayouts.get(binding.group))?.entries.find((item) => item.binding === binding.binding);
    const pair = options2.reflection.entryPoints.flatMap((item) => entryMetadata(item, "samplingPairs", label)).find((item) => item.mode === "filtering" && item.texture.group === binding.group && item.texture.binding === binding.binding);
    const pairedSampler = pair && options2.reflection.bindings.find((item) => item.group === pair.sampler.group && item.binding === pair.sampler.binding);
    return { device: options2.device, cache: options2.cache, sourceHint: label, filterableTexture: entry?.texture?.sampleType === "float", float32Filterable: options2.device.features.has("float32-filterable"), pairedSampler };
  }
  function setUserOwned(state, value) {
    const normalized = normalizeResource(state.info, value, resourceContext(state.info));
    commitNormalized(state, value, normalized);
  }
  function commitNormalized(state, value, normalized) {
    const options2 = current("set");
    changed();
    state.resource = normalized.resource;
    state.uniformValue = normalized.uniformValue;
    state.prepareUniform = normalized.prepareUniform;
    state.identity = normalized.identity;
    state.cacheIdentity = normalized.cacheIdentity;
    state.resourceLabel = normalized.resourceLabel;
    state.sourceValue = value;
    state.followedTarget = normalized.followedTarget;
    state.markers = normalized.tracked?.map(({ resource: resource2, identity: identity2, subscribe }) => options2.cache.marker(resource2, identity2, subscribe));
    state.dependencies = normalized.tracked?.map(({ identity: identity2 }) => identity2) ?? [];
    state.underlyingBuffer = normalized.underlyingBuffer;
  }
  function claimGroup(group, bindGroup, expectedLayout) {
    layout2(group);
    validateClaimedGroup(label, group, bindGroup, expectedLayout);
    const previousIdentity = claimedGroups.has(group) ? `claimed-group:${group}` : void 0;
    claimedGroups.set(group, bindGroup);
    changed();
    return previousIdentity;
  }
  function refreshFollowedTarget(state) {
    const followed2 = state.followedTarget;
    if (!followed2)
      return;
    if (state.markers?.[0]?.destroyed)
      throw destroyedBindingError(label, state.info, state.resourceLabel);
    const selected = followed2.depth ? followed2.target.depth : followed2.target.color;
    if (!selected || identityKey(selected.resourceIdentity) === identityString(state.identity))
      return;
    commitNormalized(state, followed2.target, normalizeResource(state.info, followed2.target, resourceContext(state.info)));
  }
  function assertUsable() {
    current("bindingState");
    const followedStates = [];
    for (const state of bindings.values()) {
      if (!bindingIsActive(state) || claimedGroups.has(state.info.group) || !state.resource)
        continue;
      refreshFollowedTarget(state);
      if (state.followedTarget)
        followedStates.push(state);
      if (state.markers?.some((marker) => marker.destroyed))
        throw destroyedBindingError(label, state.info, state.resourceLabel);
    }
    return followedStates;
  }
  function preflight() {
    const epoch = current("preflight").cache.lifetime.destroyEpoch;
    if (verified === epoch) {
      for (const state of followed)
        refreshFollowedTarget(state);
      if (verified === epoch)
        return;
    }
    stats2.fullVerifications++;
    followed = assertUsable();
    for (const state of bindings.values())
      if (bindingIsActive(state) && !claimedGroups.has(state.info.group))
        requiredState(state.info);
    verified = epoch;
  }
  function captureResources() {
    const options2 = current("resourceSnapshots");
    preflight();
    const snapshots = [];
    for (const state of bindings.values()) {
      if (!bindingIsActive(state) || claimedGroups.has(state.info.group))
        continue;
      if (state.info.addressSpace === "uniform")
        prepareUniform(state, true);
      if (!state.markers?.length && !state.followedTarget)
        continue;
      snapshots.push({
        lifetime: options2.cache.lifetime,
        markers: state.markers ?? [],
        group: state.info.group,
        binding: state.info.binding,
        bindingName: state.info.name,
        bindingKind: state.info.kind,
        capturedIdentity: identityString(state.identity),
        resourceLabel: state.resourceLabel,
        followedTarget: state.followedTarget
      });
    }
    return snapshots;
  }
  function layout2(group) {
    const options2 = current("layout");
    const bgl = options2.bindGroupLayouts.get(group);
    if (!bgl)
      throw unsupportedError(`${label}.layout`, `@group(${group}) does not exist in '${label}'.`);
    return bgl;
  }
  function bindGroups(capture) {
    current("bindGroups");
    preflight();
    return groups.map((group) => bindGroupFor(group, capture));
  }
  function bindGroupFor(group, capture) {
    const options2 = current("bindGroups");
    const claimed = claimedGroups.get(group);
    if (claimed)
      return { group, bindGroup: claimed, offsets: EMPTY, claimValidation: rawClaimValidation(claimed, group) };
    const cached = plans.get(group);
    if (cached)
      return cached();
    stats2.groupPlanBuilds++;
    const groupBindings = activeByGroup.get(group)?.bindings ?? [];
    const resources = [];
    const keys2 = [];
    const dependencies = [];
    let fixed = true;
    for (const binding of groupBindings) {
      const state = requiredState(binding);
      const value = state.uniformValue?.() ?? (state.bytes && binding.addressSpace === "uniform" ? ownedUniformValue(state) : void 0);
      fixed &&= !value && !state.uniformValue && !state.prepareUniform;
      const captured = capture && value ? capture.capture(value, options2.cache) : void 0;
      if (!captured)
        prepareUniform(state, false);
      if (!captured && state.buffer)
        state.mayHaveNativeConsumers = true;
      resources.push(captured?.resource ?? state.resource);
      keys2.push({ binding: binding.binding, key: captured?.identity ?? state.cacheIdentity ?? state.identity });
      if (captured)
        dependencies.push(captured.identity);
      else if (state.dependencies)
        dependencies.push(...state.dependencies);
    }
    const bindGroupLayout = layout2(group);
    const factory = () => options2.device.gpu.createBindGroup({
      label: `${label}.group${group}`,
      layout: bindGroupLayout,
      entries: groupBindings.map((binding, index) => ({ binding: binding.binding, resource: resources[index] }))
    });
    const key = bindGroupKeyOf(keys2);
    const plan = () => ({ group, bindGroup: options2.cache.getOrCreate(cacheOwner, group, bindGroupLayout, keys2, dependencies, factory, key), offsets: EMPTY });
    if (fixed)
      plans.set(group, plan);
    return plan();
  }
  function rawClaimValidation(bindGroup, group) {
    return bindGroupMetadataFor(bindGroup) ? void 0 : { label, group };
  }
  function requiredState(binding) {
    const state = bindings.get(binding.name);
    if (!state?.resource || !state.identity)
      throw neverSetError(label, binding);
    return state;
  }
  function ensureGroupSettable(group) {
    if (claimedGroups.has(group))
      throw claimedGroupSetError(label, group);
  }
  function createLibBuffer(state, size) {
    const options2 = current("set");
    changed();
    state.buffer = options2.device.createBuffer({ size, usage: ["uniform", "copy_dst"], label: `${label}.${state.info.name}` });
    state.resource = { buffer: state.buffer.gpu, offset: 0, size };
    state.identity = state.buffer.resourceIdentity;
    state.markers = [options2.cache.marker(state.buffer, state.buffer.resourceIdentity, (callback) => state.buffer.onDestroy(callback))];
    state.dependencies = [state.buffer.resourceIdentity];
    state.underlyingBuffer = state.buffer.gpu;
  }
  function requiredLibLayout(state) {
    if (state.info.kind !== "buffer" || !state.info.layout?.size)
      throw unsupportedError(`${label}.set`, `Binding '${state.info.name}' needs a compatible resource, not JS.`);
    return state.info.layout;
  }
  const core = {
    dispose() {
      const closing = liveOptions;
      if (!closing)
        return;
      liveOptions = void 0;
      setCoreTestStates.set(core, { disposedError });
      let failure = noCleanupFailure;
      try {
        closing.cache.clearOwner(cacheOwner);
      } catch (error) {
        failure = error;
      }
      for (const state of bindings.values()) {
        if (!state.buffer || state.mayHaveNativeConsumers)
          continue;
        try {
          state.buffer.destroy();
        } catch (error) {
          if (failure === noCleanupFailure)
            failure = error;
        }
      }
      bindings.clear();
      claimedGroups.clear();
      activeByGroup.clear();
      plans.clear();
      followed = [];
      if (failure !== noCleanupFailure)
        throw failure;
    },
    assertUsable,
    preflight,
    refreshLayouts,
    captureResources,
    get groups() {
      current("groups");
      return groups;
    },
    set,
    claimGroup,
    layout: layout2,
    bindGroups,
    bindingState(name) {
      current("bindingState");
      const state = bindings.get(name);
      if (!state?.ownership || !state.resource || !state.identity)
        return void 0;
      if (state.buffer)
        state.mayHaveNativeConsumers = true;
      return { info: state.info, ownership: state.ownership, resource: state.resource, identity: state.identity, underlyingBuffer: state.underlyingBuffer };
    }
  };
  setCoreTestStates.set(core, { cache: options.cache, owner: cacheOwner, stats: stats2 });
  return core;
}
function ownedUniformValue(state) {
  const value = state.ownedValue;
  if (value && value.revision === state.revision)
    return value;
  return state.ownedValue = { owner: state.captureToken, revision: state.revision, bytes: new Uint8Array(state.bytes) };
}
function initializeBindings(reflection) {
  return new Map(reflection.bindings.map((binding) => [binding.name, { info: binding, memberOwnership: /* @__PURE__ */ new Map(), captureToken: {} }]));
}
function findMemberBinding(memberName, bindings, label) {
  let match;
  for (const state of bindings.values()) {
    if (!state.info.layout?.members?.some((member) => member.name === memberName))
      continue;
    if (match)
      throw unsupportedError(`${label}.set`, `Binding member '${memberName}' is ambiguous in '${label}'; set the complete binding.`);
    match = state;
  }
  return match;
}
function ownershipFor(binding, value) {
  return binding.bindingLayout?.kind === "buffer" && isPlainValue(value) ? "lib" : "user";
}
function assertBindingOwnership(state, name, ownership) {
  if (state.ownership && state.ownership !== ownership)
    throw ownershipFlipError(name, state.ownership);
}
function assertMemberOwnership(state, memberName, ownership) {
  const previous = state.memberOwnership.get(memberName);
  if (previous && previous !== ownership)
    throw ownershipFlipError(memberName, previous);
}
function validateClaimedGroup(label, group, bindGroup, expectedLayout) {
  const claimedMetadata = bindGroupMetadataFor(bindGroup);
  if (!claimedMetadata)
    return;
  const expectedMetadata = bindGroupLayoutMetadata(expectedLayout);
  if (!expectedMetadata)
    return;
  const reason = layoutMismatchReason(expectedMetadata.entries, claimedMetadata.layout.entries);
  if (reason)
    throw claimedGroupIncompatibleError(label, group, reason);
}
function layoutMismatchReason(expected, claimed) {
  if (expected.length !== claimed.length)
    return `expected ${expected.length} bindings and received ${claimed.length}`;
  const expectedByBinding = entriesByBinding(expected);
  const claimedByBinding = entriesByBinding(claimed);
  for (const [binding, entry] of expectedByBinding) {
    const claimedEntry = claimedByBinding.get(binding);
    if (!claimedEntry)
      return `missing @binding(${binding})`;
    if (entrySignature(entry) !== entrySignature(claimedEntry))
      return `@binding(${binding}) does not match the reflected layout`;
  }
  return void 0;
}
function entriesByBinding(entries) {
  return new Map(entries.map((entry) => [entry.binding, entry]));
}
function entrySignature(entry) {
  return JSON.stringify({
    binding: entry.binding,
    visibility: entry.visibility,
    buffer: entry.buffer,
    sampler: entry.sampler,
    texture: entry.texture,
    storageTexture: entry.storageTexture,
    externalTexture: entry.externalTexture ? {} : void 0
  });
}
function identityChangeFor(state, previousIdentity) {
  const nextIdentity = identityString(state.identity);
  if (!nextIdentity || previousIdentity === nextIdentity)
    return [];
  return [{
    group: state.info.group,
    binding: state.info.binding,
    bindingName: state.info.name,
    bindingKind: state.info.kind,
    previousIdentity,
    newIdentity: nextIdentity
  }];
}
function identityString(identity2) {
  return identity2 === void 0 ? void 0 : identityKey(identity2);
}
function mergeLibValue(previous, value) {
  return isPlainObject(previous) && isPlainObject(value) ? { ...previous, ...value } : value;
}
function objectValue(value) {
  return isPlainObject(value) ? value : {};
}
function zeroLayoutValue(layout2) {
  if (layout2.members)
    return Object.fromEntries(layout2.members.map((member) => [member.name, zeroLayoutValue(member.layout)]));
  switch (layout2.type.kind) {
    case "scalar":
    case "atomic":
      return 0;
    case "vector":
      return Array.from({ length: layout2.type.width }, () => 0);
    case "matrix":
      return Array.from({ length: layout2.type.columns * layout2.type.rows }, () => 0);
    case "array": {
      const element = layout2.element;
      if (layout2.type.count === void 0 || !element)
        return [];
      return Array.from({ length: layout2.type.count }, () => zeroLayoutValue(element));
    }
    default:
      return void 0;
  }
}

// node_modules/vgpu/dist/target-utils.js
var DEFAULT_FORMAT = "rgba8unorm";
var BUILT_IN_CLEAR_COLOR = Object.freeze([0, 0, 0, 1]);
function validateClearColor(value, where) {
  const object = value;
  const components = Array.isArray(value) ? value : [object?.r, object?.g, object?.b, object?.a];
  if (components.length !== 4 || !components.every((component) => typeof component === "number" && Number.isFinite(component)))
    throw clearColorInvalidError(where);
  return copyClearColor(value);
}
function copyClearColor(value) {
  const object = value;
  return Array.isArray(value) ? [value[0], value[1], value[2], value[3]] : { r: object.r, g: object.g, b: object.b, a: object.a };
}
function colorSpecsFor(options) {
  return options.colors ?? [{ format: options.format ?? DEFAULT_FORMAT }];
}
function depthFormatFor(options) {
  return options.depth === true ? "depth24plus" : options.depth || void 0;
}
function sampleCountFor(options) {
  const msaa = options.msaa;
  if (msaa === true || msaa === 4)
    return 4;
  if (msaa === void 0 || msaa === false)
    return 1;
  const e = targetSizeRequiredError();
  e.code = "VGPU-TARGET-MSAA-INVALID";
  e.message = `msaa received ${msaa}; WebGPU 1|4; use true`;
  throw e;
}
function validateTargetOptions(options, caps) {
  if (!Array.isArray(options?.size) || options.size.length !== 2 || !Array.from(options.size).every((value) => Number.isSafeInteger(value) && value > 0))
    throw targetSizeRequiredError();
  const depthFormat = depthFormatFor(options);
  if (depthFormat === "stencil8")
    throw targetStencilOnlyDepthError(depthFormat);
  if (sampleCountFor(options) !== 4)
    return;
  for (const spec of colorSpecsFor(options))
    validateMsaaFormat(spec.format, caps);
}
function validateMsaaFormat(format, caps) {
  if (!(caps.isCompatibilityMode && format === "rgba16float"))
    return;
  throw unsupportedError("target", "Dawn compatibility mode does not support rgba16float+msaa.", "Use rgba8unorm for MSAA here, or disable msaa.");
}
function colorAttachment(resolved, msaa, clear, preserve) {
  const attachment = {
    view: (msaa ?? resolved).createView(),
    resolveTarget: msaa ? resolved.createView() : void 0,
    loadOp: preserve ? "load" : "clear",
    storeOp: msaa ? "discard" : "store"
  };
  if (!preserve)
    attachment.clearValue = colorValue(clear);
  return attachment;
}
function depthAttachment(depth, preserve, clearDepth, clearStencil, readOnly) {
  if (readOnly) {
    const attachment2 = { view: depth.createView(), depthReadOnly: true };
    if (hasStencilAspect(depth.format))
      attachment2.stencilReadOnly = true;
    return attachment2;
  }
  const attachment = { view: depth.createView(), depthLoadOp: preserve ? "load" : "clear", depthStoreOp: depth.sampleCount > 1 ? "discard" : "store" };
  if (!preserve)
    attachment.depthClearValue = clearDepth ?? 1;
  if (depth.format && hasStencilAspect(depth.format)) {
    attachment.stencilLoadOp = preserve ? "load" : "clear";
    attachment.stencilStoreOp = depth.sampleCount > 1 ? "discard" : "store";
    if (!preserve)
      attachment.stencilClearValue = clearStencil ?? 0;
  }
  return attachment;
}
function hasStencilAspect(format) {
  return !!format && format.includes("stencil");
}
function colorValue(clear) {
  return Array.isArray(clear) ? { r: clear[0], g: clear[1], b: clear[2], a: clear[3] } : clear;
}
function sameSize(a, b) {
  return a[0] === b[0] && a[1] === b[1];
}
function isTarget(value) {
  return typeof value === "object" && value !== null && typeof value.renderPassDescriptor === "function";
}

// node_modules/vgpu/dist/pipeline-store.js
var nextShaderModuleId = 1;
var nextPipelineLayoutId = 1;
var shaderModuleIds = /* @__PURE__ */ new WeakMap();
var pipelineLayoutIds = /* @__PURE__ */ new WeakMap();
function normalizeSignature(arg) {
  const configured = targetSignatureOf(arg);
  if (configured) {
    return {
      colors: [...configured.colors],
      depth: configured.depth,
      sampleCount: configured.sampleCount ?? 1
    };
  }
  if (isTarget(arg)) {
    return {
      colors: arg.colors.map((color) => color.format),
      depth: arg.depth?.format,
      sampleCount: arg.sampleCount
    };
  }
  if (typeof arg !== "object" || arg === null)
    return { colors: [] };
  return {
    colors: Array.isArray(arg.colors) ? [...arg.colors] : arg.colors ?? [],
    depth: arg.depth,
    sampleCount: arg.sampleCount ?? 1
  };
}
function signatureKeyOf(sig) {
  return `${sig.colors.join(",")}:${sig.depth ?? "none"}:${sig.sampleCount ?? 1}`;
}
function validateTargetSignature(sig, where) {
  if (!Array.isArray(sig.colors) || sig.colors.length === 0)
    throw compileSignatureInvalidError(where, "colors must be a non-empty array.");
  const invalidColor = sig.colors.find((format) => typeof format !== "string" || format.length === 0);
  if (invalidColor !== void 0)
    throw compileSignatureInvalidError(where, `colors must contain only GPUTextureFormat strings; received ${String(invalidColor)}.`);
  if (sig.depth !== void 0 && (typeof sig.depth !== "string" || sig.depth.length === 0))
    throw compileSignatureInvalidError(where, "depth must be a GPUTextureFormat string.");
  const sampleCount = sig.sampleCount ?? 1;
  if (sampleCount !== 1 && sampleCount !== 4)
    throw compileSignatureInvalidError(where, `sampleCount must be 1 or 4; received ${String(sampleCount)}.`);
}
function pipelineKeyOf(parts) {
  let key = `${idFor(shaderModuleIds, parts.vertexModule, () => nextShaderModuleId++)}|${idFor(shaderModuleIds, parts.fragmentModule, () => nextShaderModuleId++)}|${idFor(pipelineLayoutIds, parts.pipelineLayout, () => nextPipelineLayoutId++)}|${vertexLayoutHash(parts.vertexBufferLayouts ?? [])}|${signatureKeyOf(parts.signature)}`;
  if (parts.topology || parts.stripIndexFormat)
    key += `|${parts.topology ?? "triangle-list"}|${parts.stripIndexFormat ?? "none"}`;
  if (parts.cullMode || parts.frontFace)
    key += `|${parts.cullMode ?? "none"}|${parts.frontFace ?? "ccw"}`;
  if (parts.unclippedDepth)
    key += "|unclipped";
  for (const suffix of [parts.depthKey, parts.stencilKey, parts.multisampleKey, parts.constantsKey, parts.entryKey, parts.fragmentKey])
    if (suffix)
      key += `|${suffix}`;
  return key;
}
function computePipelineKeyOf(module, layout2, entry, constantsKey = "") {
  return `compute|${idFor(shaderModuleIds, module, () => nextShaderModuleId++)}|${idFor(pipelineLayoutIds, layout2, () => nextPipelineLayoutId++)}|${entry}|${constantsKey}`;
}
function selectEntryPoint(label, entryPoints2, stage2, name, where) {
  if (name === void 0) {
    const preferred = { vertex: "vs_main", fragment: "fs_main", compute: "cs_main" }[stage2];
    let first;
    for (const entry of entryPoints2) {
      if (entry.stage !== stage2)
        continue;
      first ??= entry;
      if (entry.name === preferred)
        return entry;
    }
    return first;
  }
  if (typeof name !== "string") {
    throw entryInvalidError(label, `${stage2} received ${previewConstant(name)}; expected an entry point name string.`, where);
  }
  const named = entryPoints2.find((entry) => entry.name === name);
  if (!named) {
    throw entryInvalidError(label, `"${name}" matches no entry point in the shader; available entry points: ${availableEntryPoints(entryPoints2)}.`, where);
  }
  if (named.stage !== stage2) {
    throw entryInvalidError(label, `"${name}" is a @${named.stage} entry point, not @${stage2}; available entry points: ${availableEntryPoints(entryPoints2)}.`, where);
  }
  return named;
}
function availableEntryPoints(entryPoints2) {
  if (!entryPoints2.length)
    return "none";
  return entryPoints2.map((entry) => `"${entry.name}" (@${entry.stage})`).join(", ");
}
function normalizeConstantsOptions(label, value, overrides, where) {
  if (value !== void 0 && (typeof value !== "object" || value === null || Array.isArray(value))) {
    throw constantsInvalidError(label, `received ${previewConstant(value)}; expected { overrideNameOrId: number | boolean }.`, where);
  }
  const byIdentifier = new Map(overrides.map((override) => [overrideIdentifierOf(override), override]));
  const constants = {};
  for (const [key, entry] of Object.entries(value ?? {})) {
    if (!byIdentifier.has(key)) {
      throw constantsInvalidError(label, `"${key}" matches no override in the shader; available overrides: ${availableOverrides(overrides)}.`, where);
    }
    if (typeof entry === "boolean") {
      constants[key] = entry ? 1 : 0;
      continue;
    }
    if (typeof entry !== "number" || !Number.isFinite(entry)) {
      throw constantsInvalidError(label, `"${key}" received ${previewConstant(entry)}; use a finite number or a boolean (WebGPU converts the value to the override's WGSL type, and NaN/Infinity fail that conversion).`, where);
    }
    constants[key] = entry;
  }
  for (const override of overrides) {
    const identifier = overrideIdentifierOf(override);
    if (override.defaultValue === void 0 && !(identifier in constants)) {
      throw constantsInvalidError(label, `override '${override.name}' has no default value and must be provided; add constants: { "${identifier}": value }.`, where);
    }
  }
  if (Object.keys(constants).length === 0)
    return {};
  return { constants, constantsKey: constantsKeyFor(constants) };
}
function overrideIdentifierOf(override) {
  return override.id !== void 0 ? String(override.id) : override.name;
}
function availableOverrides(overrides) {
  if (!overrides.length)
    return "none";
  return overrides.map((override) => override.id !== void 0 ? `"${override.id}" (@id of ${override.name})` : `"${override.name}"`).join(", ");
}
function constantsKeyFor(constants) {
  return `cn~${Object.entries(constants).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => `${key}=${entry}`).join("~")}`;
}
function previewConstant(value) {
  if (typeof value === "string")
    return `"${value}"`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
function createShaderModuleCache(device, observe) {
  const modules = /* @__PURE__ */ new Map();
  return {
    get(source, label) {
      let module = modules.get(source);
      if (!module) {
        module = nativeObject(device, () => device.gpu.createShaderModule({ label, code: source }));
        modules.set(source, module);
        observe?.(module, label);
      }
      return module;
    },
    dispose() {
      modules.clear();
    }
  };
}
function createPipelineLayoutCache(device, observe) {
  const layouts = /* @__PURE__ */ new Map();
  return {
    get(bindGroupLayouts) {
      const key = pipelineLayoutKeyOf(bindGroupLayouts);
      let layout2 = layouts.get(key);
      if (!layout2) {
        layout2 = nativeObject(device, () => device.gpu.createPipelineLayout({ bindGroupLayouts: contiguousLayouts(bindGroupLayouts) }), [...bindGroupLayouts.values()]);
        layouts.set(key, layout2);
        observe?.(layout2, "pipeline.layout");
      }
      return layout2;
    },
    dispose() {
      layouts.clear();
    }
  };
}
function createPipelineStore(device, opts = {}) {
  return new DevicePipelineStore(device, opts);
}
var DevicePipelineStore = class {
  device;
  #entries = /* @__PURE__ */ new Map();
  #tracked = /* @__PURE__ */ new Set();
  #errorSink;
  #unregisterSettledSource;
  #disposed = false;
  constructor(device, opts) {
    this.device = device;
    this.#errorSink = opts.errorSink ?? (() => void 0);
    this.#unregisterSettledSource = opts.registerSettledSource?.(() => [...this.#tracked]);
  }
  getReady(key) {
    return this.#entries.get(key)?.pipeline;
  }
  async failure(key) {
    const entry = this.#entries.get(key);
    await entry?.validation;
    return entry?.failure ?? null;
  }
  getSync(key, create, ctx) {
    this.#assertUsable(ctx.where);
    let entry = this.#entries.get(key);
    if (entry?.failure && !ctx.retry)
      throw entry.failure;
    if (entry?.pipeline)
      return entry.pipeline;
    if (!entry || entry.failure) {
      entry = { generation: 0 };
      this.#entries.set(key, entry);
    }
    const current = entry;
    const generation = ++current.generation;
    try {
      const { value, error } = nativeScope(this.device, create);
      current.pipeline = value;
      const validation = Promise.all([objectValidation(ctx.dependencies ?? []), error]).then(async (errors) => {
        if (this.#disposed || current.generation !== generation)
          return;
        const cause = errors.find(Boolean);
        if (cause) {
          const failure = compileFailedError(ctx.where, cause, ctx.signature);
          current.failure = failure;
          current.pipeline = void 0;
          current.pending?.reject(failure);
          current.pending = void 0;
          await this.#errorSink(failure);
        } else {
          current.validated = true;
          current.pending?.resolve(value);
          current.pending = void 0;
        }
      });
      current.validation = validation;
      this.#track(validation);
      return value;
    } catch (cause) {
      const error = compileFailedError(ctx.where, cause, ctx.signature);
      current.failure = error;
      current.pending?.reject(error);
      current.pending = void 0;
      throw error;
    }
  }
  getAsync(key, create, ctx) {
    this.#assertUsable(ctx.where);
    let entry = this.#entries.get(key);
    if (entry?.pipeline) {
      if (entry.validated)
        return Promise.resolve(entry.pipeline);
      entry.pending ??= createDeferred();
      return entry.pending.promise;
    }
    if (entry?.pending)
      return entry.pending.promise;
    entry = { generation: 0, pending: createDeferred() };
    this.#entries.set(key, entry);
    const current = entry;
    const pending = current.pending;
    const generation = ++current.generation;
    let native;
    let scope;
    try {
      const captured = nativeScope(this.device, create);
      native = captured.value;
      scope = captured.error;
    } catch (cause) {
      native = Promise.reject(cause);
      scope = Promise.resolve(null);
    }
    const work = Promise.all([native.then((value) => ({ value }), (cause) => ({ cause })), objectValidation(ctx.dependencies ?? []), scope]).then(([result, dependencyError, nativeError]) => {
      if (this.#disposed || current.generation !== generation)
        return;
      const cause = dependencyError ?? nativeError ?? ("cause" in result ? result.cause : void 0);
      if (cause || "cause" in result) {
        current.failure = compileFailedError(ctx.where, cause, ctx.signature);
        pending.reject(current.failure);
      } else {
        current.pipeline = result.value;
        current.validated = true;
        pending.resolve(current.pipeline);
      }
      current.pending = void 0;
    });
    this.#track(work);
    return pending.promise;
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    for (const entry of this.#entries.values())
      entry.pending?.reject(compileDisposedError("gpu.dispose"));
    this.#entries.clear();
    this.#tracked.clear();
    this.#unregisterSettledSource?.();
  }
  #assertUsable(where) {
    if (this.#disposed)
      throw compileDisposedError(where);
  }
  #track(promise) {
    this.#tracked.add(promise);
    void promise.then(() => this.#tracked.delete(promise), () => this.#tracked.delete(promise));
  }
};
function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  void promise.catch(() => void 0);
  return { promise, resolve, reject };
}
function idFor(ids, value, next) {
  let id = ids.get(value);
  if (!id) {
    id = next();
    ids.set(value, id);
  }
  return id;
}
function vertexLayoutHash(layouts) {
  return JSON.stringify(layouts.map((layout2) => ({
    arrayStride: layout2.arrayStride,
    stepMode: layout2.stepMode ?? "vertex",
    attributes: [...layout2.attributes].map((attribute) => ({
      shaderLocation: attribute.shaderLocation,
      offset: attribute.offset,
      format: attribute.format
    }))
  })));
}
function pipelineLayoutKeyOf(layouts) {
  return JSON.stringify([...layouts.entries()].map(([group, layout2]) => ({ group, entries: layoutEntries(layout2) })));
}
function contiguousLayouts(bindGroupLayouts) {
  const maxGroup = Math.max(-1, ...bindGroupLayouts.keys());
  const layouts = [];
  for (let i = 0; i <= maxGroup; i++)
    layouts.push(requiredLayout(bindGroupLayouts, i));
  return layouts;
}
function requiredLayout(bindGroupLayouts, group) {
  const layout2 = bindGroupLayouts.get(group);
  if (!layout2)
    throw pipelineLayoutGapError(group);
  return layout2;
}
function layoutEntries(layout2) {
  return (bindGroupLayoutMetadata(layout2)?.entries ?? []).map((entry) => ({
    binding: entry.binding,
    visibility: entry.visibility,
    buffer: entry.buffer ? { ...entry.buffer } : void 0,
    sampler: entry.sampler ? { ...entry.sampler } : void 0,
    texture: entry.texture ? { ...entry.texture } : void 0,
    storageTexture: entry.storageTexture ? { ...entry.storageTexture } : void 0,
    externalTexture: entry.externalTexture ? { ...entry.externalTexture } : void 0
  }));
}

// node_modules/vgpu/dist/frame-state.js
var frameStateToken = serviceToken("frame-state");
function frameState(kernel) {
  return kernel.service(frameStateToken, createFrameState);
}
function createFrameState() {
  const hooks = /* @__PURE__ */ new Set();
  let lastTimeMs = nowMs();
  let ticking = false;
  let manualPending = false;
  const state = {
    time: 0,
    deltaTime: 0,
    frameCount: 0,
    advanceBy(dtSeconds) {
      state.deltaTime = dtSeconds;
      state.time += dtSeconds;
      manualPending = true;
    },
    tick() {
      if (ticking)
        throw frameReentrantError();
      ticking = true;
      try {
        const next = nowMs();
        if (manualPending) {
          manualPending = false;
        } else {
          state.deltaTime = Math.max(0, (next - lastTimeMs) / 1e3);
          state.time += state.deltaTime;
        }
        lastTimeMs = next;
        state.frameCount += 1;
        for (const hook of [...hooks])
          hook();
      } finally {
        ticking = false;
      }
    },
    onAdvance(hook) {
      hooks.add(hook);
      return () => {
        hooks.delete(hook);
      };
    }
  };
  return state;
}
function nowMs() {
  return globalThis.performance?.now?.() ?? Date.now();
}

// node_modules/vgpu/dist/surface.js
function surface(gpu2, canvas2, opts = {}) {
  const kernel = liveKernel(gpu2, "surface");
  const open = openSurfaces(kernel);
  const existing = open.get(canvas2);
  if (existing && !existing.disposed)
    throw surfaceDuplicateError(existing.label);
  const created = new CanvasSurface(kernel.device, canvas2, opts, (disposed2) => {
    if (open.get(disposed2.canvas) === disposed2)
      open.delete(disposed2.canvas);
    releaseAutoResize();
    releaseOwnership();
  });
  const releaseAutoResize = frameState(kernel).onAdvance(() => created.applyAutoResize());
  const releaseOwnership = kernel.own("resource", () => created.dispose());
  open.set(canvas2, created);
  return created;
}
var openSurfacesToken = serviceToken("surfaces");
function openSurfaces(kernel) {
  return kernel.service(openSurfacesToken, () => /* @__PURE__ */ new Map());
}
var resizeCallbackDepth = 0;
var frameDepth = 0;
function isSurfaceResizeCallbackActive() {
  return resizeCallbackDepth > 0;
}
function isFrameActive() {
  return frameDepth > 0;
}
function enterFrame() {
  frameDepth += 1;
}
function leaveFrame() {
  frameDepth -= 1;
}
function isSurface(target2) {
  return target2 instanceof CanvasSurface;
}
var CanvasSurface = class {
  device;
  canvas;
  options;
  unregister;
  [SURFACE_TARGET] = true;
  resourceIdentity = createResourceIdentity("render-target");
  label;
  context;
  autoResize;
  layoutBacked;
  format;
  #signature;
  #depthFormat;
  #sampleCount;
  #destroySignal = new DestroySignal();
  #callbacks = /* @__PURE__ */ new Set();
  #texturesRecreatedCallbacks = /* @__PURE__ */ new Set();
  #currentDpr;
  #clearColor;
  #attachments;
  #generationSize;
  #isDisposed = false;
  #notifying = false;
  constructor(device, canvas2, options, unregister) {
    this.device = device;
    this.canvas = canvas2;
    this.options = options;
    this.unregister = unregister;
    this.label = options.label;
    this.#clearColor = options.clearColor === void 0 ? BUILT_IN_CLEAR_COLOR : validateClearColor(options.clearColor, "surface.clearColor");
    const context = canvas2.getContext("webgpu");
    if (!context)
      throw surfaceContextError();
    this.context = context;
    this.layoutBacked = isLayoutBacked(canvas2);
    if (options.autoResize === true && !this.layoutBacked)
      throw surfaceAutoResizeUnsupportedError();
    this.autoResize = options.autoResize ?? (options.size ? false : this.layoutBacked);
    this.#currentDpr = effectiveDpr(options.dpr);
    this.format = options.format ?? preferredCanvasFormat();
    this.#depthFormat = surfaceDepthFormat(options.depth);
    this.#sampleCount = surfaceSampleCount(options.msaa);
    this.#signature = Object.freeze({ colors: Object.freeze([this.format]), depth: this.#depthFormat, sampleCount: this.#sampleCount });
    const previousSize = canvasSize(canvas2);
    const initialSize = initialCanvasSize(canvas2, options, this.layoutBacked, this.#currentDpr);
    if (options.size || this.layoutBacked)
      setCanvasSize(canvas2, initialSize);
    try {
      context.configure({
        device: device.gpu,
        format: this.format,
        alphaMode: options.alphaMode ?? "premultiplied",
        colorSpace: options.colorSpace ?? "srgb",
        usage: canvasTextureUsage()
      });
      this.#attachments = this.#allocateAttachments(initialSize);
      this.#generationSize = Object.freeze([...initialSize]);
    } catch (error) {
      try {
        context.unconfigure?.();
      } catch {
      }
      if (options.size || this.layoutBacked) {
        try {
          setCanvasSize(canvas2, previousSize);
        } catch {
        }
      }
      throw error;
    }
  }
  get gpu() {
    return this.context;
  }
  get size() {
    this.#assertLive();
    return canvasSize(this.canvas);
  }
  get texelSize() {
    const size = this.size;
    return [1 / size[0], 1 / size[1]];
  }
  get color() {
    this.#assertLive();
    return new Texture(this.device, this.context.getCurrentTexture(), {
      kind: "2d",
      size: this.size,
      format: this.format,
      usage: ["render_attachment", "texture_binding", "copy_src"],
      label: this.options.label ? `${this.options.label}.color` : "surface.color"
    }, "external");
  }
  get colors() {
    return [this.color];
  }
  get depth() {
    this.#assertLive();
    return this.#attachments.depth;
  }
  get sampleCount() {
    this.#assertLive();
    return this.#sampleCount;
  }
  get dpr() {
    return this.#currentDpr;
  }
  /** Default clear color of this surface; passes that clear without naming a color use it. */
  get clearColor() {
    return copyClearColor(this.#clearColor);
  }
  set clearColor(value) {
    this.#clearColor = validateClearColor(value, "surface.clearColor");
  }
  get disposed() {
    return this.#isDisposed;
  }
  [TARGET_SIGNATURE]() {
    this.#assertLive();
    return this.#signature;
  }
  resize(size) {
    this.#assertLive();
    if (this.#notifying)
      throw surfaceResizeReentrantError(this.options.label);
    this.#applyResize(sanitizeSize(size), this.#currentDpr, true);
  }
  applyAutoResize() {
    if (this.#isDisposed)
      return;
    if (this.autoResize && this.layoutBacked) {
      const nextDpr = effectiveDpr(this.options.dpr);
      const nextSize = layoutCanvasSize(this.canvas, nextDpr);
      this.#applyResize(nextSize, nextDpr, true);
      return;
    }
    const currentCanvasSize = sanitizeSize(canvasSize(this.canvas));
    if (!sameSize(this.#generationSize, currentCanvasSize)) {
      this.#applyResize(currentCanvasSize, this.#currentDpr, false);
    }
  }
  onResize(cb) {
    this.#assertLive();
    this.#callbacks.add(cb);
    const wasNotifying = this.#notifying;
    this.#notifying = true;
    resizeCallbackDepth += 1;
    try {
      cb(this.#event());
    } finally {
      resizeCallbackDepth -= 1;
      this.#notifying = wasNotifying;
    }
    return () => {
      this.#callbacks.delete(cb);
    };
  }
  onDestroy(cb) {
    this.#assertLive();
    return this.#destroySignal.onDestroy(this, cb);
  }
  onTexturesRecreated(cb) {
    this.#assertLive();
    this.#texturesRecreatedCallbacks.add(cb);
    return () => {
      this.#texturesRecreatedCallbacks.delete(cb);
    };
  }
  renderPassDescriptor(opts = {}) {
    const { clear = [0, 0, 0, 1], preserve, clearDepth, clearStencil, depthReadOnly } = opts;
    this.#assertLive();
    const currentCanvasSize = sanitizeSize(canvasSize(this.canvas));
    if (!sameSize(this.#generationSize, currentCanvasSize)) {
      this.#applyResize(currentCanvasSize, this.#currentDpr, false);
    }
    const resolved = this.context.getCurrentTexture();
    return {
      colorAttachments: [colorAttachment(resolved, this.#attachments.msaaColor, clear, preserve)],
      depthStencilAttachment: this.#attachments.depth ? depthAttachment(this.#attachments.depth, preserve, clearDepth, clearStencil, depthReadOnly) : void 0
    };
  }
  dispose() {
    if (this.#isDisposed)
      return;
    this.#isDisposed = true;
    try {
      this.context.unconfigure?.();
    } catch {
    }
    const errors = [];
    try {
      this.unregister(this);
    } catch (error) {
      errors.push(error);
    }
    this.#callbacks.clear();
    this.#texturesRecreatedCallbacks.clear();
    try {
      this.#destroySignal.emit(this);
    } catch (error) {
      errors.push(error);
    }
    try {
      destroyTextures(this.#attachments.all);
    } catch (error) {
      errors.push(error);
    }
    if (errors.length)
      throw errors[0];
  }
  #applyResize(size, dpr, notify) {
    const generationChanged = !sameSize(this.#generationSize, size);
    const canvasChanged = !sameSize(canvasSize(this.canvas), size);
    if (!generationChanged && !canvasChanged) {
      this.#currentDpr = dpr;
      return;
    }
    const nextSize = Object.freeze([...size]);
    const next = generationChanged ? this.#allocateAttachments(nextSize) : this.#attachments;
    const previous = this.#attachments;
    const notifyPublic = notify && (canvasChanged || generationChanged && previous.all.length > 0);
    const wasNotifying = this.#notifying;
    this.#notifying = true;
    resizeCallbackDepth += 1;
    try {
      if (canvasChanged)
        setCanvasSize(this.canvas, nextSize);
      this.#currentDpr = dpr;
      this.#generationSize = nextSize;
      this.#attachments = next;
      const errors = [];
      try {
        this.#emitTexturesRecreated();
      } catch (error) {
        errors.push(error);
      }
      if (notifyPublic) {
        try {
          this.#notify();
        } catch (error) {
          errors.push(error);
        }
      }
      if (generationChanged) {
        try {
          destroyTextures(previous.all);
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw errors[0];
    } finally {
      resizeCallbackDepth -= 1;
      this.#notifying = wasNotifying;
    }
  }
  #emitTexturesRecreated() {
    const errors = [];
    for (const cb of [...this.#texturesRecreatedCallbacks]) {
      try {
        cb();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw errors[0];
  }
  #notify() {
    const event = this.#event();
    const errors = [];
    for (const cb of [...this.#callbacks]) {
      try {
        cb(event);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw errors[0];
  }
  #event() {
    const size = canvasSize(this.canvas);
    return { width: size[0], height: size[1], dpr: this.#currentDpr, surface: this };
  }
  #assertLive() {
    if (this.#isDisposed)
      throw surfaceDisposedError(this.options.label);
  }
  #allocateAttachments(size) {
    const allocated = [];
    const create = (options) => {
      const texture3 = this.device.createTexture(options);
      allocated.push(texture3);
      return texture3;
    };
    try {
      const msaaColor = this.#sampleCount === 4 ? create({
        kind: "2d",
        size,
        format: this.format,
        usage: ["render_attachment"],
        sampleCount: 4,
        label: this.options.label ? `${this.options.label}.color.msaa` : "surface.color.msaa"
      }) : void 0;
      const depth = this.#depthFormat ? create({
        kind: "2d",
        size,
        format: this.#depthFormat,
        usage: ["render_attachment", "texture_binding"],
        sampleCount: this.#sampleCount,
        label: this.options.label ? `${this.options.label}.depth` : "surface.depth"
      }) : void 0;
      return { msaaColor, depth, all: allocated };
    } catch (error) {
      try {
        destroyTextures(allocated);
      } catch {
      }
      throw error;
    }
  }
};
var SURFACE_DEPTH_FORMATS = /* @__PURE__ */ new Set([
  "depth16unorm",
  "depth24plus",
  "depth24plus-stencil8",
  "depth32float",
  "depth32float-stencil8"
]);
function surfaceDepthFormat(value) {
  if (value === void 0 || value === false)
    return void 0;
  if (value === true)
    return "depth24plus";
  if (SURFACE_DEPTH_FORMATS.has(value))
    return value;
  throw surfaceDepthInvalidError(value);
}
function surfaceSampleCount(value) {
  if (value === void 0 || value === false)
    return 1;
  if (value === true || value === 4)
    return 4;
  throw surfaceMsaaInvalidError(value);
}
function destroyTextures(textures) {
  const errors = [];
  for (const texture3 of textures) {
    try {
      texture3.destroy();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length)
    throw errors[0];
}
function isLayoutBacked(canvas2) {
  return typeof canvas2.clientWidth === "number";
}
function initialCanvasSize(canvas2, options, layoutBacked, dpr) {
  if (options.size)
    return sanitizeSize(options.size);
  if (layoutBacked)
    return layoutCanvasSize(canvas2, dpr);
  return sanitizeSize(canvasSize(canvas2));
}
function layoutCanvasSize(canvasLike, dpr) {
  const canvas2 = canvasLike;
  return sanitizeSize([Math.round(canvas2.clientWidth * dpr), Math.round(canvas2.clientHeight * dpr)]);
}
function canvasSize(canvasLike) {
  const canvas2 = canvasLike;
  return [canvas2.width, canvas2.height];
}
function setCanvasSize(canvasLike, size) {
  const canvas2 = canvasLike;
  canvas2.width = size[0];
  canvas2.height = size[1];
}
function sanitizeSize(size) {
  return [Math.max(1, Math.floor(size[0])), Math.max(1, Math.floor(size[1]))];
}
function effectiveDpr(dpr) {
  const raw = globalThis.devicePixelRatio ?? 1;
  if (Array.isArray(dpr))
    return Math.min(dpr[1], Math.max(dpr[0], raw));
  if (typeof dpr === "number")
    return dpr;
  return raw;
}
function preferredCanvasFormat() {
  return globalThis.navigator?.gpu?.getPreferredCanvasFormat?.() ?? "bgra8unorm";
}
function canvasTextureUsage() {
  const usage = globalThis.GPUTextureUsage;
  return usage ? usage.RENDER_ATTACHMENT | usage.TEXTURE_BINDING | usage.COPY_SRC : void 0;
}

// node_modules/vgpu/dist/indirect.js
var INDIRECT_METHODS = {
  drawIndirect: { bytes: 16, args: "4 u32 values: vertexCount, instanceCount, firstVertex, firstInstance" },
  drawIndexedIndirect: { bytes: 20, args: "5 32-bit values: indexCount, instanceCount, firstIndex, baseVertex (signed), firstInstance" },
  dispatchWorkgroupsIndirect: { bytes: 12, args: "3 u32 values: workgroupCountX, workgroupCountY, workgroupCountZ" }
};
function resolveIndirect(label, where, value, method, device) {
  const wrapped = typeof value === "object" && value !== null ? value.buffer : void 0;
  const storage3 = isStorageBufferFacade(value) ? value : isStorageBufferFacade(wrapped) ? wrapped : void 0;
  if (!storage3)
    throw indirectInvalidError(label, `received ${previewIndirect(value)}; expected a StorageBuffer or { buffer, offset? }.`, where);
  assertBufferUsable(storage3.buffer, where, device);
  const offset = storage3 === value ? 0 : value.offset ?? 0;
  if (typeof offset !== "number" || !Number.isInteger(offset) || offset < 0)
    throw indirectInvalidError(label, `offset must be an integer >= 0; received ${previewIndirect(offset)}.`, where);
  if (offset % 4 !== 0)
    throw indirectInvalidError(label, `offset must be a multiple of 4 (WebGPU requires "indirectOffset is a multiple of 4"); received ${offset}.`, where);
  if (!storage3.buffer.options.usage.includes("indirect")) {
    throw indirectInvalidError(label, `the buffer lacks the "indirect" usage (WebGPU requires "indirectBuffer.usage contains INDIRECT"); create it with storage(gpu, ${storage3.size}, { indirect: true }).`, where);
  }
  const { bytes: bytes2, args } = INDIRECT_METHODS[method];
  if (offset + bytes2 > storage3.size) {
    throw indirectInvalidError(label, `${method} reads ${bytes2} bytes (${args}) at offset ${offset}, but offset + ${bytes2} = ${offset + bytes2} exceeds the buffer size ${storage3.size}.`, where);
  }
  return { buffer: storage3.gpu, offset };
}
function isStorageBufferFacade(value) {
  return typeof value === "object" && value !== null && "gpu" in value && "size" in value && value.buffer instanceof Buffer2;
}
function previewIndirect(value) {
  if (typeof value === "string")
    return `"${value}"`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

// node_modules/vgpu/dist/frame-protocols.js
var FRAME_DRAWABLE = /* @__PURE__ */ Symbol("vgpu.frame.drawable");
function frameDrawableOf(value) {
  return value?.[FRAME_DRAWABLE];
}
var FRAME_BUNDLE = /* @__PURE__ */ Symbol("vgpu.frame.bundle");
function frameBundleOf(value) {
  return value?.[FRAME_BUNDLE];
}
var FRAME_PASS_ATTACHMENT = /* @__PURE__ */ Symbol("vgpu.frame.passAttachment");
function framePassAttachmentOf(value) {
  const attach = value?.[FRAME_PASS_ATTACHMENT];
  return typeof attach === "function" ? value : void 0;
}
var FRAME_COMPUTE = /* @__PURE__ */ Symbol("vgpu.frame.compute");
function frameComputeOf(value) {
  return value?.[FRAME_COMPUTE];
}

// node_modules/vgpu/dist/sampler.js
function sampler2(gpu2, desc) {
  return renderService(liveKernel(gpu2, "sampler")).sampler(desc);
}
var nextSamplerId = 1;
function createSamplerCache(device) {
  const byKey = /* @__PURE__ */ new Map();
  const ids = /* @__PURE__ */ new WeakMap();
  return {
    sampler(desc = {}) {
      const key = stableKey(desc);
      let sampler3 = byKey.get(key);
      if (!sampler3) {
        sampler3 = device.gpu.createSampler(desc);
        byKey.set(key, sampler3);
        ids.set(sampler3, { kind: "sampler", id: nextSamplerId++ });
      }
      return sampler3;
    },
    identity(sampler3) {
      let id = ids.get(sampler3);
      if (!id) {
        id = { kind: "sampler", id: nextSamplerId++ };
        ids.set(sampler3, id);
      }
      return id;
    }
  };
}
function stableKey(value) {
  if (value === null || typeof value !== "object")
    return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map(stableKey).join(",")}]`;
  const record = value;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableKey(record[key])}`).join(",")}}`;
}

// node_modules/vgpu/dist/render-service.js
var renderServiceToken = serviceToken("render-service");
function renderService(kernel) {
  return kernel.service(renderServiceToken, createRenderService);
}
function createRenderService(kernel) {
  const device = kernel.device;
  const binds = createBindGroupCache();
  const pipelines = createPipelineStore(device, {
    errorSink: (error) => kernel.reportError(error),
    registerSettledSource: (source) => kernel.registerSettledSource(source)
  });
  const computePipelines = createPipelineStore(device, { errorSink: (error) => kernel.reportError(error), registerSettledSource: (source) => kernel.registerSettledSource(source) });
  const pendingObjects = /* @__PURE__ */ new Set();
  const unregisterObjects = kernel.registerSettledSource(() => [...pendingObjects]);
  const observe = (object, where) => {
    const pending = deliverObjectValidation(object, where, (error) => kernel.reportError(error));
    pendingObjects.add(pending);
    void pending.then(() => pendingObjects.delete(pending), () => pendingObjects.delete(pending));
  };
  const shaderModules = createShaderModuleCache(device, observe);
  const pipelineLayouts = createPipelineLayoutCache(device, observe);
  const samplers = createSamplerCache(device);
  kernel.own("service", () => {
    pendingObjects.clear();
    unregisterObjects();
    pipelines.dispose();
    computePipelines.dispose();
    shaderModules.dispose();
    pipelineLayouts.dispose();
    binds.dispose();
  });
  return { binds, pipelines, computePipelines, shaderModules, pipelineLayouts, sampler: (desc) => samplers.sampler(desc) };
}

// node_modules/vgpu/dist/shader-source-snapshot.js
var active = /* @__PURE__ */ new WeakSet();
var provenFrozen = true;
function clonePreparedShaderData(input) {
  const outer = provenFrozen;
  provenFrozen = true;
  try {
    const data = withRecord(input, "shader", (object) => {
      const functionExports = optional(object, "functionExports", "functionExports");
      const reflection = cloneReflection(required(object, "reflection", "reflection"), "reflection");
      validateReflection(reflection);
      return {
        wgsl: stringField(object, "wgsl", "wgsl", true),
        reflection,
        sourceChecksum: stringField(object, "sourceChecksum", "sourceChecksum"),
        producer: stringField(object, "producer", "producer"),
        ...functionExports.present ? { functionExports: cloneArray(functionExports.value, "functionExports", cloneFunctionExport) } : {}
      };
    });
    return [data, provenFrozen];
  } finally {
    provenFrozen = outer;
  }
}
function isProvenFrozen(value) {
  try {
    return Object.isFrozen(value);
  } catch {
    return false;
  }
}
function noteFrozen(value) {
  if (!isProvenFrozen(value))
    provenFrozen = false;
}
function cloneReflection(value, path) {
  return withRecord(value, path, (object) => ({
    bindings: cloneArray(required(object, "bindings", `${path}.bindings`), `${path}.bindings`, cloneBinding),
    entryPoints: cloneArray(required(object, "entryPoints", `${path}.entryPoints`), `${path}.entryPoints`, cloneEntryPoint),
    overrides: cloneArray(required(object, "overrides", `${path}.overrides`), `${path}.overrides`, cloneOverride),
    featuresRequired: cloneArray(required(object, "featuresRequired", `${path}.featuresRequired`), `${path}.featuresRequired`, cloneNonemptyString),
    aliases: cloneArray(required(object, "aliases", `${path}.aliases`), `${path}.aliases`, cloneAlias),
    structs: cloneArray(required(object, "structs", `${path}.structs`), `${path}.structs`, cloneStruct),
    hostShareableLayouts: cloneArray(required(object, "hostShareableLayouts", `${path}.hostShareableLayouts`), `${path}.hostShareableLayouts`, cloneLayout)
  }));
}
function cloneBinding(value, path) {
  return withRecord(value, path, (object) => {
    const addressSpace = optional(object, "addressSpace", `${path}.addressSpace`);
    const access = optional(object, "access", `${path}.access`);
    const struct = optional(object, "struct", `${path}.struct`);
    const layout2 = optional(object, "layout", `${path}.layout`);
    const bindingLayout = optional(object, "bindingLayout", `${path}.bindingLayout`);
    return {
      group: nonnegativeInteger(required(object, "group", `${path}.group`), `${path}.group`),
      binding: nonnegativeInteger(required(object, "binding", `${path}.binding`), `${path}.binding`),
      name: stringField(object, "name", `${path}.name`),
      mangledName: stringField(object, "mangledName", `${path}.mangledName`),
      type: cloneType(required(object, "type", `${path}.type`), `${path}.type`),
      kind: oneOf(required(object, "kind", `${path}.kind`), `${path}.kind`, ["buffer", "texture", "sampler", "externalTexture", "unknown"]),
      ...addressSpace.present ? { addressSpace: oneOf(addressSpace.value, `${path}.addressSpace`, ["function", "private", "workgroup", "uniform", "storage", "handle"]) } : {},
      ...access.present ? { access: oneOf(access.value, `${path}.access`, ["read", "write", "read_write"]) } : {},
      ...struct.present ? { struct: cloneStruct(struct.value, `${path}.struct`) } : {},
      ...layout2.present ? { layout: cloneLayout(layout2.value, `${path}.layout`) } : {},
      ...bindingLayout.present ? { bindingLayout: cloneBindingLayout(bindingLayout.value, `${path}.bindingLayout`) } : {}
    };
  });
}
function cloneEntryPoint(value, path) {
  return withRecord(value, path, (object) => {
    const stage2 = oneOf(required(object, "stage", `${path}.stage`), `${path}.stage`, ["vertex", "fragment", "compute"]);
    const workgroup = optional(object, "workgroupSize", `${path}.workgroupSize`);
    const inputs = optional(object, "inputs", `${path}.inputs`);
    if (stage2 === "vertex" && !inputs.present)
      fail(`${path}.inputs`, "vertex entries require input metadata");
    if (stage2 !== "compute" && workgroup.present)
      fail(`${path}.workgroupSize`, "only compute entries may declare a workgroup size");
    const decodedWorkgroup = workgroup.present ? cloneWorkgroupSize(workgroup.value, `${path}.workgroupSize`) : void 0;
    if (stage2 === "compute" && decodedWorkgroup === void 0)
      fail(`${path}.workgroupSize`, "compute entries require workgroup metadata");
    return {
      name: stringField(object, "name", `${path}.name`),
      mangledName: stringField(object, "mangledName", `${path}.mangledName`),
      stage: stage2,
      ...decodedWorkgroup ? { workgroupSize: decodedWorkgroup } : {},
      bindings: cloneArray(required(object, "bindings", `${path}.bindings`), `${path}.bindings`, cloneBindingRef),
      samplingPairs: cloneArray(required(object, "samplingPairs", `${path}.samplingPairs`), `${path}.samplingPairs`, cloneSamplingPair),
      ...inputs.present ? { inputs: cloneArray(inputs.value, `${path}.inputs`, cloneEntryInput) } : {}
    };
  });
}
function cloneWorkgroupSize(value, path) {
  const values = cloneArray(value, path, (axis, axisPath) => axis === "unresolved" ? Number.NaN : finiteNumber(axis, axisPath));
  if (values.length !== 3)
    fail(path, "expected exactly three workgroup axes");
  return values;
}
function cloneEntryInput(value, path) {
  return withRecord(value, path, (object) => ({
    name: stringField(object, "name", `${path}.name`),
    location: nonnegativeInteger(required(object, "location", `${path}.location`), `${path}.location`),
    type: cloneType(required(object, "type", `${path}.type`), `${path}.type`)
  }));
}
function cloneBindingRef(value, path) {
  return withRecord(value, path, (object) => ({
    group: nonnegativeInteger(required(object, "group", `${path}.group`), `${path}.group`),
    binding: nonnegativeInteger(required(object, "binding", `${path}.binding`), `${path}.binding`)
  }));
}
function cloneSamplingPair(value, path) {
  return withRecord(value, path, (object) => ({
    texture: cloneBindingRef(required(object, "texture", `${path}.texture`), `${path}.texture`),
    sampler: cloneBindingRef(required(object, "sampler", `${path}.sampler`), `${path}.sampler`),
    mode: oneOf(required(object, "mode", `${path}.mode`), `${path}.mode`, ["filtering", "comparison"])
  }));
}
function cloneOverride(value, path) {
  return withRecord(value, path, (object) => {
    const id = optional(object, "id", `${path}.id`);
    const defaultValue = optional(object, "defaultValue", `${path}.defaultValue`);
    return {
      name: stringField(object, "name", `${path}.name`),
      mangledName: stringField(object, "mangledName", `${path}.mangledName`),
      ...id.present ? { id: nonnegativeInteger(id.value, `${path}.id`) } : {},
      ...defaultValue.present ? { defaultValue: nonemptyString(defaultValue.value, `${path}.defaultValue`) } : {}
    };
  });
}
function cloneAlias(value, path) {
  return withRecord(value, path, (object) => ({
    name: stringField(object, "name", `${path}.name`),
    mangledName: stringField(object, "mangledName", `${path}.mangledName`),
    target: cloneType(required(object, "target", `${path}.target`), `${path}.target`)
  }));
}
function cloneStruct(value, path) {
  return withRecord(value, path, (object) => ({
    name: stringField(object, "name", `${path}.name`),
    mangledName: stringField(object, "mangledName", `${path}.mangledName`),
    members: cloneArray(required(object, "members", `${path}.members`), `${path}.members`, cloneStructMember)
  }));
}
function cloneStructMember(value, path) {
  return withRecord(value, path, (object) => {
    const align2 = optional(object, "align", `${path}.align`);
    const size = optional(object, "size", `${path}.size`);
    return {
      name: stringField(object, "name", `${path}.name`),
      type: cloneType(required(object, "type", `${path}.type`), `${path}.type`),
      ...align2.present ? { align: positivePowerOfTwo(align2.value, `${path}.align`) } : {},
      ...size.present ? { size: nonnegativeInteger(size.value, `${path}.size`) } : {}
    };
  });
}
function cloneFunctionExport(value, path) {
  return withRecord(value, path, (object) => ({
    name: stringField(object, "name", `${path}.name`),
    resolvedName: stringField(object, "resolvedName", `${path}.resolvedName`),
    parameterNames: cloneArray(required(object, "parameterNames", `${path}.parameterNames`), `${path}.parameterNames`, cloneNonemptyString)
  }));
}
function cloneType(value, path) {
  return withRecord(value, path, (object) => {
    const kind = nonemptyString(required(object, "kind", `${path}.kind`), `${path}.kind`);
    switch (kind) {
      case "scalar":
        return { kind, name: oneOf(required(object, "name", `${path}.name`), `${path}.name`, ["f32", "f16", "i32", "u32", "bool"]) };
      case "atomic":
        return { kind, element: cloneType(required(object, "element", `${path}.element`), `${path}.element`) };
      case "vector":
        return { kind, width: oneOf(required(object, "width", `${path}.width`), `${path}.width`, [2, 3, 4]), element: cloneType(required(object, "element", `${path}.element`), `${path}.element`) };
      case "matrix":
        return { kind, columns: oneOf(required(object, "columns", `${path}.columns`), `${path}.columns`, [2, 3, 4]), rows: oneOf(required(object, "rows", `${path}.rows`), `${path}.rows`, [2, 3, 4]), element: cloneType(required(object, "element", `${path}.element`), `${path}.element`) };
      case "array": {
        const count = optional(object, "count", `${path}.count`);
        const countExpression = optional(object, "countExpression", `${path}.countExpression`);
        return { kind, element: cloneType(required(object, "element", `${path}.element`), `${path}.element`), ...count.present ? { count: positiveInteger2(count.value, `${path}.count`) } : {}, ...countExpression.present ? { countExpression: nonemptyString(countExpression.value, `${path}.countExpression`) } : {} };
      }
      case "ptr": {
        const access = optional(object, "access", `${path}.access`);
        return { kind, addressSpace: nonemptyString(required(object, "addressSpace", `${path}.addressSpace`), `${path}.addressSpace`), element: cloneType(required(object, "element", `${path}.element`), `${path}.element`), ...access.present ? { access: nonemptyString(access.value, `${path}.access`) } : {} };
      }
      case "sampler":
        return { kind, comparison: booleanValue(required(object, "comparison", `${path}.comparison`), `${path}.comparison`) };
      case "texture": {
        const dimension = optional(object, "dimension", `${path}.dimension`);
        const sampleType = optional(object, "sampleType", `${path}.sampleType`);
        const texelFormat = optional(object, "texelFormat", `${path}.texelFormat`);
        const access = optional(object, "access", `${path}.access`);
        return {
          kind,
          textureKind: nonemptyString(required(object, "textureKind", `${path}.textureKind`), `${path}.textureKind`),
          ...dimension.present ? { dimension: oneOf(dimension.value, `${path}.dimension`, ["1d", "2d", "2d_array", "3d", "cube", "cube_array", "multisampled_2d", "depth_2d", "depth_2d_array", "depth_cube", "depth_cube_array", "depth_multisampled_2d"]) } : {},
          ...sampleType.present ? { sampleType: cloneType(sampleType.value, `${path}.sampleType`) } : {},
          ...texelFormat.present ? { texelFormat: nonemptyString(texelFormat.value, `${path}.texelFormat`) } : {},
          ...access.present ? { access: oneOf(access.value, `${path}.access`, ["read", "write", "read_write"]) } : {}
        };
      }
      case "identifier": {
        const mangledName = optional(object, "mangledName", `${path}.mangledName`);
        return { kind, name: stringField(object, "name", `${path}.name`), ...mangledName.present ? { mangledName: nonemptyString(mangledName.value, `${path}.mangledName`) } : {} };
      }
      default:
        return fail(`${path}.kind`, `unknown WGSL type '${kind}'`);
    }
  });
}
function cloneLayout(value, path) {
  return withRecord(value, path, (object) => {
    const size = optional(object, "size", `${path}.size`);
    const stride = optional(object, "stride", `${path}.stride`);
    const members = optional(object, "members", `${path}.members`);
    const element = optional(object, "element", `${path}.element`);
    const runtimeSized = optional(object, "runtimeSized", `${path}.runtimeSized`);
    const layout2 = {
      name: stringField(object, "name", `${path}.name`),
      mangledName: stringField(object, "mangledName", `${path}.mangledName`),
      layoutMode: oneOf(required(object, "layoutMode", `${path}.layoutMode`), `${path}.layoutMode`, ["wgsl-host-shareable-v1"]),
      type: cloneType(required(object, "type", `${path}.type`), `${path}.type`),
      align: positivePowerOfTwo(required(object, "align", `${path}.align`), `${path}.align`),
      ...size.present ? { size: nonnegativeInteger(size.value, `${path}.size`) } : {},
      ...stride.present ? { stride: positiveInteger2(stride.value, `${path}.stride`) } : {},
      ...members.present ? { members: cloneArray(members.value, `${path}.members`, cloneLayoutMember) } : {},
      ...element.present ? { element: cloneLayout(element.value, `${path}.element`) } : {},
      ...runtimeSized.present ? { runtimeSized: booleanValue(runtimeSized.value, `${path}.runtimeSized`) } : {}
    };
    validateLayout(layout2, path);
    return layout2;
  });
}
function cloneLayoutMember(value, path) {
  return withRecord(value, path, (object) => {
    const size = optional(object, "size", `${path}.size`);
    const explicitAlign = optional(object, "explicitAlign", `${path}.explicitAlign`);
    const explicitSize = optional(object, "explicitSize", `${path}.explicitSize`);
    return {
      name: stringField(object, "name", `${path}.name`),
      offset: nonnegativeInteger(required(object, "offset", `${path}.offset`), `${path}.offset`),
      align: positivePowerOfTwo(required(object, "align", `${path}.align`), `${path}.align`),
      ...size.present ? { size: nonnegativeInteger(size.value, `${path}.size`) } : {},
      type: cloneType(required(object, "type", `${path}.type`), `${path}.type`),
      layout: cloneLayout(required(object, "layout", `${path}.layout`), `${path}.layout`),
      ...explicitAlign.present ? { explicitAlign: positivePowerOfTwo(explicitAlign.value, `${path}.explicitAlign`) } : {},
      ...explicitSize.present ? { explicitSize: nonnegativeInteger(explicitSize.value, `${path}.explicitSize`) } : {}
    };
  });
}
function cloneBindingLayout(value, path) {
  return withRecord(value, path, (object) => {
    const kind = nonemptyString(required(object, "kind", `${path}.kind`), `${path}.kind`);
    switch (kind) {
      case "buffer":
        return { kind, buffer: withRecord(required(object, "buffer", `${path}.buffer`), `${path}.buffer`, (nested) => {
          const minBindingSize = optional(nested, "minBindingSize", `${path}.buffer.minBindingSize`);
          if (required(nested, "hasDynamicOffset", `${path}.buffer.hasDynamicOffset`) !== false)
            fail(`${path}.buffer.hasDynamicOffset`, "prepared layouts require false");
          return { type: oneOf(required(nested, "type", `${path}.buffer.type`), `${path}.buffer.type`, ["uniform", "storage", "read-only-storage"]), hasDynamicOffset: false, ...minBindingSize.present ? { minBindingSize: nonnegativeInteger(minBindingSize.value, `${path}.buffer.minBindingSize`) } : {} };
        }) };
      case "sampler":
        return { kind, sampler: withRecord(required(object, "sampler", `${path}.sampler`), `${path}.sampler`, (nested) => ({ type: oneOf(required(nested, "type", `${path}.sampler.type`), `${path}.sampler.type`, ["filtering", "non-filtering", "comparison"]) })) };
      case "texture":
        return { kind, texture: withRecord(required(object, "texture", `${path}.texture`), `${path}.texture`, (nested) => ({ sampleType: oneOf(required(nested, "sampleType", `${path}.texture.sampleType`), `${path}.texture.sampleType`, ["float", "unfilterable-float", "depth", "sint", "uint"]), viewDimension: oneOf(required(nested, "viewDimension", `${path}.texture.viewDimension`), `${path}.texture.viewDimension`, ["1d", "2d", "2d-array", "cube", "cube-array", "3d"]), multisampled: booleanValue(required(nested, "multisampled", `${path}.texture.multisampled`), `${path}.texture.multisampled`) })) };
      case "storageTexture":
        return { kind, storageTexture: withRecord(required(object, "storageTexture", `${path}.storageTexture`), `${path}.storageTexture`, (nested) => ({ access: oneOf(required(nested, "access", `${path}.storageTexture.access`), `${path}.storageTexture.access`, ["write-only", "read-only", "read-write"]), format: stringField(nested, "format", `${path}.storageTexture.format`), viewDimension: oneOf(required(nested, "viewDimension", `${path}.storageTexture.viewDimension`), `${path}.storageTexture.viewDimension`, ["1d", "2d", "2d-array", "cube", "cube-array", "3d"]) })) };
      case "externalTexture":
        return { kind, externalTexture: withRecord(required(object, "externalTexture", `${path}.externalTexture`), `${path}.externalTexture`, () => ({})) };
      default:
        return fail(`${path}.kind`, `unknown binding layout '${kind}'`);
    }
  });
}
function validateReflection(reflection) {
  const coordinates = /* @__PURE__ */ new Map();
  for (const [index, binding] of reflection.bindings.entries()) {
    const key = bindingKey(binding);
    if (coordinates.has(key))
      fail(`reflection.bindings[${index}]`, `duplicate binding coordinate ${key}`);
    coordinates.set(key, binding);
    if (binding.kind === "buffer") {
      const bindingPath = `reflection.bindings[${index}]`;
      const bindingLayout = binding.bindingLayout;
      if (bindingLayout?.kind !== "buffer")
        fail(`${bindingPath}.bindingLayout`, "does not match binding kind 'buffer'");
      if (binding.addressSpace !== "uniform" && binding.addressSpace !== "storage")
        fail(`${bindingPath}.addressSpace`, "buffer bindings require a uniform or storage address space");
      if (!binding.layout)
        fail(`${bindingPath}.layout`, "buffer bindings require host-shareable packing metadata");
      const expectedType = binding.addressSpace === "uniform" ? "uniform" : binding.access === "read" ? "read-only-storage" : "storage";
      if (bindingLayout.buffer.type !== expectedType)
        fail(`${bindingPath}.bindingLayout.buffer.type`, `does not match ${binding.addressSpace}${binding.access ? `/${binding.access}` : ""} buffer metadata`);
    } else {
      const expected = binding.kind === "sampler" ? "sampler" : binding.kind === "externalTexture" ? "externalTexture" : void 0;
      if (expected && binding.bindingLayout?.kind !== expected)
        fail(`reflection.bindings[${index}].bindingLayout`, `does not match binding kind '${binding.kind}'`);
      if (binding.kind === "texture" && binding.bindingLayout && binding.bindingLayout.kind !== "texture" && binding.bindingLayout.kind !== "storageTexture")
        fail(`reflection.bindings[${index}].bindingLayout`, "does not describe a texture binding");
    }
  }
  uniqueIdentities(reflection.structs, "reflection.structs");
  uniqueIdentities(reflection.aliases, "reflection.aliases");
  uniqueIdentities(reflection.overrides, "reflection.overrides");
  uniqueStrings(reflection.featuresRequired, "reflection.featuresRequired");
  const entryNames = /* @__PURE__ */ new Set();
  for (const [index, entry] of reflection.entryPoints.entries()) {
    if (entryNames.has(entry.name))
      fail(`reflection.entryPoints[${index}].name`, `duplicate entry identity '${entry.name}'`);
    entryNames.add(entry.name);
    const used = /* @__PURE__ */ new Set();
    for (const [refIndex, ref] of (entry.bindings ?? []).entries()) {
      const key = bindingKey(ref);
      if (!coordinates.has(key))
        fail(`reflection.entryPoints[${index}].bindings[${refIndex}]`, `dangling binding reference ${key}`);
      if (used.has(key))
        fail(`reflection.entryPoints[${index}].bindings[${refIndex}]`, `duplicate binding reference ${key}`);
      used.add(key);
    }
    const locations = /* @__PURE__ */ new Set();
    for (const [inputIndex, input] of (entry.inputs ?? []).entries()) {
      if (locations.has(input.location))
        fail(`reflection.entryPoints[${index}].inputs[${inputIndex}].location`, `duplicate vertex input location ${input.location}`);
      locations.add(input.location);
    }
    const pairs = /* @__PURE__ */ new Set();
    for (const [pairIndex, pair] of (entry.samplingPairs ?? []).entries()) {
      const textureKey = bindingKey(pair.texture);
      const samplerKey = bindingKey(pair.sampler);
      const texture3 = coordinates.get(textureKey);
      const sampler3 = coordinates.get(samplerKey);
      if (!used.has(textureKey) || !texture3)
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}].texture`, `dangling or inactive texture reference ${textureKey}`);
      if (!used.has(samplerKey) || !sampler3)
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}].sampler`, `dangling or inactive sampler reference ${samplerKey}`);
      if (texture3.bindingLayout?.kind !== "texture" && texture3.bindingLayout?.kind !== "externalTexture")
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}].texture`, "reference is not a sampled texture");
      if (sampler3.bindingLayout?.kind !== "sampler")
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}].sampler`, "reference is not a sampler");
      if (pair.mode === "comparison" !== (sampler3.bindingLayout.sampler.type === "comparison"))
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}].mode`, "does not match the referenced sampler type");
      const key = `${textureKey}|${samplerKey}|${pair.mode}`;
      if (pairs.has(key))
        fail(`reflection.entryPoints[${index}].samplingPairs[${pairIndex}]`, "duplicate sampling relationship");
      pairs.add(key);
    }
  }
  const structs = /* @__PURE__ */ new Map();
  for (const item of reflection.structs) {
    structs.set(item.name, item);
    structs.set(item.mangledName, item);
  }
  const aliases = /* @__PURE__ */ new Map();
  for (const item of reflection.aliases) {
    aliases.set(item.name, item);
    aliases.set(item.mangledName, item);
  }
  forEachType(reflection, (type, path) => {
    if (type.kind === "identifier" && !structs.has(type.mangledName ?? type.name) && !aliases.has(type.mangledName ?? type.name))
      fail(path, `unknown type reference '${type.mangledName ?? type.name}'`);
  });
  for (const [index, binding] of reflection.bindings.entries()) {
    const bindingPath = `reflection.bindings[${index}]`;
    const resolvedBindingType = resolveType(binding.type, structs, aliases, /* @__PURE__ */ new Set(), `${bindingPath}.type`);
    if (binding.struct) {
      const canonical = structs.get(binding.struct.mangledName) ?? structs.get(binding.struct.name);
      if (!canonical || !dataEqual(canonical, binding.struct))
        fail(`${bindingPath}.struct`, "does not match a canonical reflected struct");
      const typeStruct = resolvedBindingType.kind === "identifier" ? structs.get(resolvedBindingType.mangledName ?? resolvedBindingType.name) : void 0;
      if (!typeStruct || !dataEqual(typeStruct, binding.struct))
        fail(`${bindingPath}.struct`, "does not match the alias-resolved binding type");
    }
    if (binding.layout) {
      if (binding.layout.name !== binding.name || binding.layout.mangledName !== binding.mangledName)
        fail(`${bindingPath}.layout`, "does not belong to the binding identity");
      const canonical = reflection.hostShareableLayouts.find((layout2) => layout2.name === binding.layout.name && layout2.mangledName === binding.layout.mangledName);
      if (!canonical || !dataEqual(canonical, binding.layout))
        fail(`${bindingPath}.layout`, "does not match a canonical host-shareable layout");
      if (!dataEqual(resolvedBindingType, binding.layout.type))
        fail(`${bindingPath}.layout.type`, "does not match the alias-resolved binding type");
      if (binding.bindingLayout?.kind === "buffer" && binding.bindingLayout.buffer.minBindingSize !== binding.layout.size)
        fail(`${bindingPath}.bindingLayout.buffer.minBindingSize`, "does not match the host-shareable layout size");
    }
  }
  reflection.hostShareableLayouts.forEach((layout2, index) => validateLayoutReferences(layout2, `reflection.hostShareableLayouts[${index}]`, structs, aliases));
}
function validateLayout(layout2, path) {
  const composite = layout2.element !== void 0 || layout2.stride !== void 0 || layout2.members !== void 0;
  if (layout2.stride !== void 0) {
    if (!layout2.element)
      fail(`${path}.element`, "stride requires element metadata");
    if (layout2.stride % layout2.element.align !== 0)
      fail(`${path}.stride`, "must be aligned to the element alignment");
    if (layout2.element.size !== void 0 && layout2.stride < layout2.element.size)
      fail(`${path}.stride`, "must not be smaller than the element size");
  }
  if (layout2.runtimeSized && (layout2.type.kind !== "array" || layout2.type.count !== void 0 || layout2.size !== void 0 || !layout2.element || layout2.stride === void 0))
    fail(`${path}.runtimeSized`, "is inconsistent with runtime-sized array metadata");
  if (layout2.type.kind === "array" || layout2.type.kind === "matrix") {
    if (!layout2.element || layout2.stride === void 0)
      fail(path, `${layout2.type.kind} layout requires element and stride metadata`);
    if (layout2.type.kind === "array" && layout2.type.count !== void 0 && layout2.size !== layout2.stride * layout2.type.count)
      fail(`${path}.size`, "does not match array count and stride");
  }
  switch (layout2.type.kind) {
    case "scalar": {
      if (layout2.type.name === "bool")
        fail(`${path}.type`, "bool is not host-shareable");
      const size = layout2.type.name === "f16" ? 2 : 4;
      validateLeafLayout(layout2, path, size, size, composite);
      break;
    }
    case "atomic":
      if (layout2.type.element.kind !== "scalar" || layout2.type.element.name !== "i32" && layout2.type.element.name !== "u32")
        fail(`${path}.type.element`, "atomic layout requires i32 or u32 scalar storage");
      validateLeafLayout(layout2, path, 4, 4, composite);
      break;
    case "vector": {
      const scalar = layout2.type.element;
      if (scalar.kind !== "scalar" || scalar.name === "bool")
        fail(`${path}.type.element`, "vector layout requires a numeric scalar");
      const scalarSize = scalar.name === "f16" ? 2 : 4;
      validateLeafLayout(layout2, path, layout2.type.width === 2 ? scalarSize * 2 : scalarSize * 4, scalarSize * layout2.type.width, composite);
      break;
    }
    case "matrix": {
      const scalar = layout2.type.element;
      if (scalar.kind !== "scalar" || scalar.name !== "f32" && scalar.name !== "f16")
        fail(`${path}.type.element`, "matrix layout requires an f32 or f16 scalar");
      if (!layout2.element || layout2.element.type.kind !== "vector" || layout2.element.type.width !== layout2.type.rows || !dataEqual(layout2.element.type.element, scalar))
        fail(`${path}.element.type`, "does not match the matrix column vector");
      const expectedStride = roundUp(layout2.element.align, requiredLayoutSize(layout2.element, `${path}.element`));
      if (layout2.align !== layout2.element.align)
        fail(`${path}.align`, "does not match the matrix column alignment");
      if (layout2.stride !== expectedStride)
        fail(`${path}.stride`, "does not match the matrix column stride");
      if (layout2.size !== expectedStride * layout2.type.columns)
        fail(`${path}.size`, "does not match matrix columns and stride");
      if (layout2.members)
        fail(`${path}.members`, "matrix layouts cannot contain struct members");
      break;
    }
    case "array": {
      if (!layout2.element || !dataEqual(layout2.element.type, layout2.type.element))
        fail(`${path}.element.type`, "does not match the array element type");
      const expectedStride = roundUp(layout2.element.align, requiredLayoutSize(layout2.element, `${path}.element`));
      if (layout2.align !== layout2.element.align)
        fail(`${path}.align`, "does not match the array element alignment");
      if (layout2.stride !== expectedStride)
        fail(`${path}.stride`, "does not match the array element stride");
      if (layout2.runtimeSized !== (layout2.type.count === void 0))
        fail(`${path}.runtimeSized`, "does not match the array count");
      if (layout2.members)
        fail(`${path}.members`, "array layouts cannot contain struct members");
      break;
    }
    case "identifier":
      if (!layout2.members || layout2.element || layout2.stride !== void 0 || layout2.runtimeSized !== void 0)
        fail(path, "struct layout shape is incomplete or contains array metadata");
      break;
    default:
      fail(`${path}.type`, `type '${layout2.type.kind}' cannot have a host-shareable layout`);
  }
  if (!layout2.members)
    return;
  let end2 = 0;
  let maxAlign = 1;
  for (const [index, member] of layout2.members.entries()) {
    const memberPath = `${path}.members[${index}]`;
    const expectedAlign = Math.max(member.layout.align, member.explicitAlign ?? 1);
    const expectedSize = Math.max(member.layout.size ?? 0, member.explicitSize ?? 0);
    if (member.align !== expectedAlign)
      fail(`${memberPath}.align`, "does not match intrinsic/explicit alignment");
    if (member.size !== expectedSize)
      fail(`${memberPath}.size`, "does not match intrinsic/explicit size");
    const expectedOffset = roundUp(member.align, end2);
    if (member.offset !== expectedOffset)
      fail(`${memberPath}.offset`, "does not match the aligned preceding bound");
    end2 = member.offset + (member.size ?? 0);
    if (member.layout.runtimeSized && index !== layout2.members.length - 1)
      fail(memberPath, "runtime-sized arrays must be the final member");
    maxAlign = Math.max(maxAlign, member.align);
  }
  if (layout2.align !== maxAlign)
    fail(`${path}.align`, "does not match the maximum member alignment");
  if (layout2.size !== roundUp(maxAlign, end2))
    fail(`${path}.size`, "does not match the rounded containing bound");
}
function validateLayoutReferences(layout2, path, structs, aliases) {
  const resolved = resolveType(layout2.type, structs, aliases, /* @__PURE__ */ new Set(), `${path}.type`);
  if (resolved.kind === "identifier") {
    const struct = structs.get(resolved.mangledName ?? resolved.name);
    if (!struct)
      fail(`${path}.type`, `unknown struct '${resolved.mangledName ?? resolved.name}'`);
    if (!layout2.members || layout2.members.length !== struct.members.length)
      fail(`${path}.members`, "does not match the canonical struct member count");
    for (let index = 0; index < struct.members.length; index++) {
      const canonical = struct.members[index];
      const member = layout2.members[index];
      if (member.name !== canonical.name || !dataEqual(member.type, canonical.type))
        fail(`${path}.members[${index}]`, "does not match the canonical struct member");
      if (member.explicitAlign !== canonical.align)
        fail(`${path}.members[${index}].explicitAlign`, "does not match the canonical struct member align attribute");
      if (member.explicitSize !== canonical.size)
        fail(`${path}.members[${index}].explicitSize`, "does not match the canonical struct member size attribute");
      const expectedType = resolveType(canonical.type, structs, aliases, /* @__PURE__ */ new Set(), `${path}.members[${index}].type`);
      if (!dataEqual(expectedType, member.layout.type))
        fail(`${path}.members[${index}].layout.type`, "does not match the resolved member type");
    }
  }
  layout2.members?.forEach((member, index) => validateLayoutReferences(member.layout, `${path}.members[${index}].layout`, structs, aliases));
  if (layout2.element)
    validateLayoutReferences(layout2.element, `${path}.element`, structs, aliases);
}
function resolveType(type, structs, aliases, resolving, path) {
  switch (type.kind) {
    case "identifier": {
      const key = type.mangledName ?? type.name;
      if (structs.has(key))
        return type;
      const alias = aliases.get(key);
      if (!alias)
        fail(path, `unknown type reference '${key}'`);
      if (resolving.has(key))
        fail(path, `cyclic alias reference '${key}'`);
      resolving.add(key);
      try {
        return resolveType(alias.target, structs, aliases, resolving, path);
      } finally {
        resolving.delete(key);
      }
    }
    case "array":
    case "atomic":
    case "vector":
    case "matrix":
    case "ptr":
      return { ...type, element: resolveType(type.element, structs, aliases, resolving, `${path}.element`) };
    case "texture":
      return { ...type, ...type.sampleType ? { sampleType: resolveType(type.sampleType, structs, aliases, resolving, `${path}.sampleType`) } : {} };
    default:
      return type;
  }
}
function validateLeafLayout(layout2, path, expectedAlign, expectedSize, composite) {
  if (layout2.align !== expectedAlign)
    fail(`${path}.align`, `expected intrinsic alignment ${expectedAlign}`);
  if (layout2.size !== expectedSize)
    fail(`${path}.size`, `expected intrinsic size ${expectedSize}`);
  if (composite || layout2.runtimeSized !== void 0)
    fail(path, "leaf layout contains composite metadata");
}
function requiredLayoutSize(layout2, path) {
  if (layout2.size === void 0)
    fail(`${path}.size`, "element layout must have a fixed size");
  return layout2.size;
}
function roundUp(align2, value) {
  return Math.ceil(value / align2) * align2;
}
function forEachType(reflection, visit) {
  const walk = (type, path) => {
    visit(type, path);
    if ("element" in type)
      walk(type.element, `${path}.element`);
    if (type.kind === "texture" && type.sampleType)
      walk(type.sampleType, `${path}.sampleType`);
  };
  reflection.bindings.forEach((binding, index) => walk(binding.type, `reflection.bindings[${index}].type`));
  reflection.entryPoints.forEach((entry, index) => entry.inputs?.forEach((input, inputIndex) => walk(input.type, `reflection.entryPoints[${index}].inputs[${inputIndex}].type`)));
  reflection.aliases.forEach((alias, index) => walk(alias.target, `reflection.aliases[${index}].target`));
  reflection.structs.forEach((struct, index) => struct.members.forEach((member, memberIndex) => walk(member.type, `reflection.structs[${index}].members[${memberIndex}].type`)));
  const walkLayout = (layout2, path) => {
    walk(layout2.type, `${path}.type`);
    layout2.members?.forEach((member, index) => {
      walk(member.type, `${path}.members[${index}].type`);
      walkLayout(member.layout, `${path}.members[${index}].layout`);
    });
    if (layout2.element)
      walkLayout(layout2.element, `${path}.element`);
  };
  reflection.hostShareableLayouts.forEach((layout2, index) => walkLayout(layout2, `reflection.hostShareableLayouts[${index}]`));
}
function uniqueIdentities(items, path) {
  const names = /* @__PURE__ */ new Set();
  const mangled = /* @__PURE__ */ new Set();
  for (const [index, item] of items.entries()) {
    if (names.has(item.name))
      fail(`${path}[${index}].name`, `duplicate identity '${item.name}'`);
    if (mangled.has(item.mangledName))
      fail(`${path}[${index}].mangledName`, `duplicate identity '${item.mangledName}'`);
    names.add(item.name);
    mangled.add(item.mangledName);
  }
}
function uniqueStrings(items, path) {
  const values = /* @__PURE__ */ new Set();
  for (const [index, item] of items.entries()) {
    if (values.has(item))
      fail(`${path}[${index}]`, `duplicate value '${item}'`);
    values.add(item);
  }
}
function bindingKey(value) {
  return `${value.group}:${value.binding}`;
}
function dataEqual(a, b) {
  if (Object.is(a, b))
    return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null)
    return false;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, index) => dataEqual(value, b[index]));
  const aEntries = Object.entries(a);
  const bEntries = Object.entries(b);
  return aEntries.length === bEntries.length && aEntries.every(([key, value]) => Object.hasOwn(b, key) && dataEqual(value, b[key]));
}
function cloneArray(value, path, clone) {
  if (!Array.isArray(value))
    fail(path, "expected an array");
  noteFrozen(value);
  return withActive(value, path, () => {
    const result = [];
    for (let index = 0; index < value.length; index++) {
      const descriptor = descriptorOf(value, String(index), `${path}[${index}]`);
      if (!descriptor)
        fail(`${path}[${index}]`, "sparse arrays are not allowed");
      if (!("value" in descriptor))
        fail(`${path}[${index}]`, "accessor array elements are not allowed");
      result.push(clone(descriptor.value, `${path}[${index}]`));
    }
    return result;
  });
}
function withRecord(value, path, build) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    fail(path, "expected a plain data object");
  noteFrozen(value);
  let prototype;
  try {
    prototype = Object.getPrototypeOf(value);
  } catch {
    return fail(path, "could not inspect object prototype");
  }
  if (prototype !== Object.prototype && prototype !== null)
    fail(path, "expected a plain data object");
  return withActive(value, path, () => build(value));
}
function withActive(value, path, build) {
  if (active.has(value))
    fail(path, "cyclic metadata is not allowed");
  active.add(value);
  try {
    return build();
  } finally {
    active.delete(value);
  }
}
function required(object, key, path) {
  const descriptor = descriptorOf(object, key, path);
  if (!descriptor)
    fail(path, "missing required own data property");
  if (!("value" in descriptor))
    fail(path, "accessor properties are not allowed");
  if (descriptor.value === void 0)
    fail(path, "undefined is not JSON-compatible");
  return descriptor.value;
}
function optional(object, key, path) {
  const descriptor = descriptorOf(object, key, path);
  if (!descriptor)
    return { present: false };
  if (!("value" in descriptor))
    fail(path, "accessor properties are not allowed");
  if (descriptor.value === void 0)
    fail(path, "optional undefined properties must be omitted");
  return { present: true, value: descriptor.value };
}
function descriptorOf(object, key, path) {
  try {
    return Object.getOwnPropertyDescriptor(object, key);
  } catch {
    return fail(path, "could not read its own property descriptor");
  }
}
function stringField(object, key, path, allowEmpty = false) {
  const value = required(object, key, path);
  if (allowEmpty && typeof value === "string")
    return value;
  return nonemptyString(value, path);
}
function cloneNonemptyString(value, path) {
  return nonemptyString(value, path);
}
function nonemptyString(value, path) {
  if (typeof value !== "string" || value.length === 0)
    fail(path, "expected a nonempty string");
  return value;
}
function finiteNumber(value, path) {
  if (typeof value !== "number" || !Number.isFinite(value))
    fail(path, "expected a finite number or 'unresolved'");
  return value;
}
function nonnegativeInteger(value, path) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    fail(path, "expected a non-negative safe integer");
  return value;
}
function positiveInteger2(value, path) {
  const result = nonnegativeInteger(value, path);
  if (result === 0)
    fail(path, "expected a positive integer");
  return result;
}
function positivePowerOfTwo(value, path) {
  const result = positiveInteger2(value, path);
  if (!Number.isInteger(Math.log2(result)))
    fail(path, "expected a positive power of two");
  return result;
}
function booleanValue(value, path) {
  if (typeof value !== "boolean")
    fail(path, "expected a boolean");
  return value;
}
function oneOf(value, path, choices) {
  if (!choices.includes(value))
    fail(path, `expected one of ${choices.map(String).join(", ")}`);
  return value;
}
function fail(path, reason) {
  throw invalidShaderSourceError(path, reason);
}

// node_modules/vgpu/dist/shader-source-checksum.js
var OFFSET_BASIS = 0xcbf29ce484222325n;
var PRIME = 0x100000001b3n;
var MASK_64 = 0xffffffffffffffffn;
function shaderSourceChecksum(source) {
  let hash = OFFSET_BASIS;
  for (let index = 0; index < source.length; index++) {
    const codeUnit = source.charCodeAt(index);
    hash = update(hash, codeUnit & 255);
    hash = update(hash, codeUnit >>> 8);
  }
  return `fnv1a64-utf16le-v1:${hash.toString(16).padStart(16, "0")}`;
}
function update(hash, byte) {
  return (hash ^ BigInt(byte)) * PRIME & MASK_64;
}

// node_modules/vgpu/dist/shader-source.js
var artifacts = /* @__PURE__ */ new WeakMap();
function snapshotShaderSource(input) {
  if (typeof input === "string")
    throw unpreparedShaderSourceError();
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw invalidShaderSourceError("shader", "expected a prepared ShaderSource object");
  }
  let known = artifacts.get(input);
  if (known?.snapshot)
    return known.snapshot;
  const rootFrozen = isProvenFrozen(input);
  const version = ownData(input, "version");
  if (version === 1)
    throw unpreparedShaderSourceError();
  if (typeof version === "number" && Number.isInteger(version) && version !== 2) {
    throw unsupportedShaderSourceVersionError(version, optionalOwnString(input, "producer"));
  }
  if (version !== 2)
    throw invalidShaderSourceError("version", "expected integer artifact version 2");
  const [data, graphFrozen] = clonePreparedShaderData(input);
  if (!/^fnv1a64-utf16le-v1:[0-9a-f]{16}$/.test(data.sourceChecksum)) {
    throw invalidShaderSourceError("sourceChecksum", "expected fnv1a64-utf16le-v1 followed by 16 lowercase hexadecimal digits");
  }
  if (known?.wgsl !== data.wgsl)
    artifacts.set(input, known = { wgsl: data.wgsl, checksum: shaderSourceChecksum(data.wgsl) });
  if (data.sourceChecksum !== known.checksum) {
    throw invalidShaderSourceError("sourceChecksum", "checksum does not match wgsl");
  }
  const snapshot = deepFreeze({
    wgsl: data.wgsl,
    reflection: data.reflection,
    ...data.functionExports !== void 0 ? { functionExports: data.functionExports } : {}
  });
  if (rootFrozen && graphFrozen)
    known.snapshot = snapshot;
  return snapshot;
}
function ownData(object, key) {
  let descriptor;
  try {
    descriptor = Object.getOwnPropertyDescriptor(object, key);
  } catch {
    throw invalidShaderSourceError(key, "could not read its own property descriptor");
  }
  if (!descriptor)
    throw invalidShaderSourceError(key, "missing required own data property");
  if (!("value" in descriptor))
    throw invalidShaderSourceError(key, "accessor properties are not allowed");
  return descriptor.value;
}
function optionalOwnString(object, key) {
  let descriptor;
  try {
    descriptor = Object.getOwnPropertyDescriptor(object, key);
  } catch {
    return void 0;
  }
  return descriptor && "value" in descriptor && typeof descriptor.value === "string" && descriptor.value.length > 0 ? descriptor.value : void 0;
}
function deepFreeze(value) {
  if (typeof value !== "object" || value === null || Object.isFrozen(value))
    return value;
  for (const nested of Object.values(value))
    deepFreeze(nested);
  return Object.freeze(value);
}

// node_modules/vgpu/dist/draw.js
function draw(gpu2, opts) {
  const kernel = liveKernel(gpu2, "draw");
  const render = renderService(kernel);
  const shader = snapshotShaderSource(opts.shader);
  const { shader: _artifact, ...internalOpts } = opts;
  return new InternalDraw(kernel.device, shader, internalOpts, render.binds, void 0, render.pipelines, render.shaderModules, render.pipelineLayouts, (error) => kernel.reportError(error), (promise) => {
    void kernel.trackDelivery(promise);
  });
}
var nextDrawId = 1;
var drawStates = /* @__PURE__ */ new WeakMap();
var noCleanupFailure2 = /* @__PURE__ */ Symbol("no cleanup failure");
var InternalDraw = class {
  label;
  #dynamicBindGroupLayouts = /* @__PURE__ */ new Map();
  constructor(device, shader, opts, cache = createBindGroupCache(), defaultTarget, pipelineStore = createPipelineStore(device), shaderModules = createShaderModuleCache(device), pipelineLayouts = createPipelineLayoutCache(device), errorSink, trackSettled, builtinVertexStage) {
    assertDeviceUsable(device, "Draw.constructor");
    this.label = opts.label ?? "draw";
    const id = nextDrawId++;
    const reflection = shader.reflection;
    const entryNames = normalizeEntryOptions(this.label, opts.entry);
    const vertexEntry = builtinVertexStage?.entry ?? selectEntryPoint(this.label, reflection.entryPoints, "vertex", entryNames.vertex, "draw");
    const fragmentEntry = selectEntryPoint(this.label, reflection.entryPoints, "fragment", entryNames.fragment, "draw");
    const entryKey = entryKeyFor(vertexEntry, fragmentEntry);
    const selectedEntries = [vertexEntry, fragmentEntry].filter((entry) => !!entry);
    const visibility2 = visibilityForEntries(reflection.bindings, selectedEntries);
    validateStorageStageLimits(device, this.label, reflection.bindings, selectedEntries, visibility2);
    const geometry2 = opts.geometry;
    const inputs = vertexEntry ? entryMetadata(vertexEntry, "inputs", this.label) : [];
    const vertexBufferLayouts = geometry2 && geometryLayoutResolver in geometry2 ? geometry2[geometryLayoutResolver](inputs, `${this.label}.geometry`) : geometry2?.vertexBufferLayouts;
    const bindGroupLayouts = new Map(bindGroupLayoutsForReflection(device, this.label, reflection, visibility2));
    const pipelineLayout = pipelineLayouts.get(bindGroupLayouts);
    const fragmentShaderModule = shaderModules.get(shader.wgsl, `${this.label}.shader`);
    const vertexShaderModule = builtinVertexStage ? shaderModules.get(builtinVertexStage.source, `${this.label}.fullscreen.shader`) : fragmentShaderModule;
    const recordedIn = createBundleRegistry();
    const lifecycle = { label: this.label, recordedIn };
    const fragmentState = normalizeFragmentState(this.label, opts);
    const blendConstantOptions = normalizeBlendConstantOptions(this.label, opts, fragmentState);
    const primitiveOptions = normalizePrimitiveOptions(device, this.label, opts);
    const depthOptions = normalizeDepthOptions(device, this.label, opts);
    const stencilOptions = normalizeStencilOptions(this.label, opts);
    const multisampleOptions = normalizeMultisampleOptions(this.label, opts);
    const constantsOptions = normalizeConstantsOptions(this.label, opts.constants, reflection.overrides, "draw");
    const disposedLabel = this.label;
    const setCore = createSetCore({
      device,
      label: this.label,
      reflection,
      bindGroupLayouts,
      cache,
      disposedError: (operation) => drawDisposedError(disposedLabel, operation)
    });
    const { set: initialSet, ...retainedOpts } = opts;
    drawStates.set(this, { id, device, opts: retainedOpts, vertexBufferLayouts, cache, defaultTarget, reflection, visibility: visibility2, vertexEntry: vertexEntry?.name ?? "vs_main", fragmentEntry: fragmentEntry?.name ?? "fs_main", entryKey, setCore, bindGroupLayouts, pipelineLayout, vertexShaderModule, fragmentShaderModule, pipelineStore, pipelineLayouts, errorSink, trackSettled, resolvedPipelineKeys: /* @__PURE__ */ new Set(), pipelineKeys: !vertexBufferLayouts || geometryLayoutResolver in geometry2 ? /* @__PURE__ */ new WeakMap() : void 0, pipelineKeyDerivations: 0, lifecycle, ...fragmentState, ...blendConstantOptions, ...primitiveOptions, ...depthOptions, ...stencilOptions, ...multisampleOptions, ...constantsOptions });
    if (initialSet)
      this.set(initialSet);
    for (const target2 of opts.targets ?? [])
      this.compileSync(target2);
  }
  get gpu() {
    const state = drawState(this, "gpu");
    for (const key of state.resolvedPipelineKeys) {
      const pipeline = state.pipelineStore.getReady(key);
      if (pipeline)
        return pipeline;
    }
    return void 0;
  }
  get targets() {
    return drawState(this, "targets").opts.targets;
  }
  dispose() {
    const state = drawStateRecord(this);
    if ("disposed" in state)
      return;
    drawStates.set(this, { disposed: true, label: this.label });
    let failure = noCleanupFailure2;
    try {
      state.lifecycle.recordedIn.markStale({ kind: "draw-disposed", drawLabel: state.lifecycle.label });
    } catch (error) {
      failure = error;
    }
    this.#dynamicBindGroupLayouts.clear();
    try {
      state.setCore.dispose();
    } catch (error) {
      if (failure === noCleanupFailure2)
        failure = error;
    }
    if (failure !== noCleanupFailure2)
      throw failure;
  }
  assertUsable(operation) {
    drawState(this, operation);
  }
  /**
   * Frame drawable protocol: a `Frame` encodes through this instead of importing draw.ts, so a
   * program that never draws never pulls this module. The instance is its own protocol object —
   * `encode`, `label` and the depth/stencil metadata below are exactly what a pass needs.
   */
  get [FRAME_DRAWABLE]() {
    drawState(this, "drawable");
    return this;
  }
  /** @internal Frame drawable protocol; see {@link drawWritesDepth}. */
  writesDepth() {
    return drawWritesDepth(this);
  }
  /** @internal Frame drawable protocol; see {@link drawStencilWritingOps}. */
  stencilWritingOps() {
    return drawStencilWritingOps(this);
  }
  set(values) {
    const state = drawState(this, "set");
    assertDeviceUsable(state.device, `${this.label}.set`);
    for (const change of state.setCore.set(values))
      state.lifecycle.recordedIn.markStale({ kind: "binding-identity", drawLabel: state.lifecycle.label, ...change });
    return this;
  }
  group(n, bindGroup) {
    const state = drawState(this, "group");
    assertDeviceUsable(state.device, `${this.label}.group`);
    const expectedLayout = this.#dynamicBindGroupLayouts.get(n) ?? this.layout(n);
    const previousIdentity = state.setCore.claimGroup(n, bindGroup, expectedLayout);
    state.lifecycle.recordedIn.markStale({ kind: "group-claim", drawLabel: state.lifecycle.label, group: n, previousIdentity, newIdentity: `claimed-group:${n}` });
    return this;
  }
  layout(n, opts = {}) {
    const state = drawState(this, "layout");
    assertDeviceUsable(state.device, `${this.label}.layout`);
    if (!opts.dynamicOffsets)
      return state.setCore.layout(n);
    return this.#dynamicLayout(n);
  }
  #dynamicLayout(group) {
    const state = drawState(this);
    state.setCore.layout(group);
    const existing = this.#dynamicBindGroupLayouts.get(group);
    if (existing)
      return existing;
    const entries = dynamicEntries(this, group);
    const layout2 = cachedBindGroupLayout(state.device, `${this.label}.group${group}.dynamic.bgl`, entries);
    this.#dynamicBindGroupLayouts.set(group, layout2);
    state.bindGroupLayouts.set(group, layout2);
    state.setCore.refreshLayouts();
    state.pipelineLayout = state.pipelineLayouts.get(state.bindGroupLayouts);
    return layout2;
  }
  /**
   * Encodes and submits this draw as a one-shot render pass.
   *
   * Raw claimed-bind-group validation failures are delivered asynchronously via
   * `gpu.onError` as `VGPU-R4-GROUP-VALIDATION`.
   */
  draw(arg = {}) {
    const live = drawState(this, "draw");
    assertDeviceUsable(live.device, `${this.label}.draw`);
    const opts = isTarget(arg) ? { target: arg } : arg;
    const state = drawState(this, "draw");
    const target2 = opts.target ?? state.defaultTarget;
    if (!target2)
      throw targetRequiredError(`${this.label}.draw`);
    assertSurfaceTargetInFrame(target2, `${this.label}.draw`);
    state.setCore.preflight();
    const encoder = state.device.gpu.createCommandEncoder();
    const pass2 = encoder.beginRenderPass(target2.renderPassDescriptor());
    const validations2 = [];
    try {
      this.encode(pass2, target2, opts, (result) => validations2.push(result));
    } catch (error) {
      discardClaimedGroupValidationResults(validations2);
      discardClaimedGroupValidationScopes(state.device);
      try {
        pass2.end();
      } catch {
      }
      throw error;
    }
    endRenderPassWithClaimValidation(state.device, pass2, validations2, validations2[0]?.context);
    let commandBuffer;
    const finishContext = validations2[0]?.context;
    if (finishContext)
      pushClaimedGroupValidationScope(state.device, finishContext);
    try {
      commandBuffer = encoder.finish();
    } catch (error) {
      const result = finishContext ? popLastClaimedGroupValidationScope(state.device) : void 0;
      discardClaimedGroupValidationResults(validations2);
      if (result)
        discardClaimedGroupValidationResults([result]);
      const context = result?.context ?? finishContext;
      if (context) {
        void reportDrawValidationError(state, context.label, context.group, error);
        return;
      }
      throw error;
    }
    if (finishContext) {
      const result = popLastClaimedGroupValidationScope(state.device);
      if (result)
        validations2[0] = validations2[0] ? preferClaimedGroupValidationResult(result, validations2[0]) : result;
    }
    const submitContext = validations2[0]?.context;
    if (submitContext)
      pushClaimedGroupValidationScope(state.device, submitContext);
    try {
      state.device.gpu.queue.submit([commandBuffer]);
    } catch (error) {
      const result = submitContext ? popLastClaimedGroupValidationScope(state.device) : void 0;
      discardClaimedGroupValidationResults(validations2);
      if (result)
        discardClaimedGroupValidationResults([result]);
      const context = result?.context ?? submitContext;
      if (context) {
        void reportDrawValidationError(state, context.label, context.group, error);
        return;
      }
      throw error;
    }
    if (submitContext) {
      const result = popLastClaimedGroupValidationScope(state.device);
      if (result)
        validations2[0] = validations2[0] ? preferClaimedGroupValidationResult(result, validations2[0]) : result;
    }
    if (validations2.length) {
      const done = claimedGroupValidationDone(state.device, validations2, { errorSink: state.errorSink });
      state.trackSettled?.(done);
    }
  }
  encode(pass2, target2, opts = {}, claimValidation, capture) {
    const state = drawState(this, "encode");
    assertDeviceUsable(state.device, `${this.label}.encode`);
    state.setCore.preflight();
    const pipeline = this.pipelineFor(target2);
    if (!pipeline)
      return;
    pass2.setPipeline(pipeline);
    if (state.blendConstant)
      pass2.setBlendConstant(state.blendConstant);
    if (state.stencilRef !== void 0)
      pass2.setStencilReference(state.stencilRef);
    for (const binding of state.setCore.bindGroups(capture))
      this.#setBindGroup(state, pass2, binding, opts, claimValidation);
    this.#encodeGeometry(state, pass2, opts);
  }
  #setBindGroup(state, pass2, binding, opts, claimValidation) {
    const offsets = offsetsForGroup(opts.offsets, binding.group, binding.offsets);
    if (!binding.claimValidation || !claimValidation) {
      pass2.setBindGroup(binding.group, binding.bindGroup, offsets);
      return;
    }
    pushClaimedGroupValidationScope(state.device, binding.claimValidation);
    try {
      pass2.setBindGroup(binding.group, binding.bindGroup, offsets);
    } catch (error) {
      discardLastClaimedGroupValidationScope(state.device);
      throw claimedGroupNativeValidationError(binding.claimValidation.label, binding.claimValidation.group, error);
    }
    const result = popLastClaimedGroupValidationScope(state.device);
    if (result)
      claimValidation(result);
  }
  compile(target2) {
    return this.#pipelineAsync("compile", target2, () => this);
  }
  #pipelineAsync(method, target2, done) {
    const state = drawState(this, method);
    assertDeviceUsable(state.device, `${this.label}.${method}`);
    const { key, signature, signatureKey } = this.#compileKey(state, target2, method);
    const promise = state.pipelineStore.getAsync(key, () => state.device.gpu.createRenderPipelineAsync(this.#pipelineDescriptor(state, signature)), { where: `${this.label}.${method}`, signature: signatureKey, dependencies: pipelineDependencies(state) });
    return promise.then((pipeline) => {
      const current = drawState(this, method);
      assertDeviceUsable(current.device, `${this.label}.${method}`);
      current.resolvedPipelineKeys.add(key);
      return done(pipeline);
    }, (error) => {
      drawState(this, method);
      throw error;
    });
  }
  compileSync(target2) {
    this.#pipelineSync("compileSync", target2, true);
    return this;
  }
  pipelineFor(target2) {
    return this.#pipelineSync("pipelineFor", target2);
  }
  #pipelineSync(method, target2, retry) {
    const state = drawState(this, method);
    assertDeviceUsable(state.device, `${this.label}.${method}`);
    const { key, create, ctx } = this.#compileKey(state, target2, method);
    const pipeline = state.pipelineStore.getSync(key, create, retry ? { ...ctx, where: `${this.label}.${method}`, retry } : ctx);
    if (pipeline)
      state.resolvedPipelineKeys.add(key);
    return pipeline;
  }
  pipelineForAsync(target2) {
    return this.#pipelineAsync("pipelineForAsync", target2, (pipeline) => pipeline);
  }
  #compileKey(state, target2, method) {
    const resolved = target2 ?? state.defaultTarget;
    const geometry2 = state.opts.geometry;
    const memo = resolved && state.pipelineKeys?.get(resolved);
    if (memo && memo.pipelineLayout === state.pipelineLayout && memo.topology === geometry2?.topology && memo.stripIndexFormat === stripIndexFormatFor(geometry2) && sameSignature(resolved, memo.signature))
      return memo;
    state.pipelineKeyDerivations++;
    const signature = this.#signatureForKeyTarget(state, target2, `${this.label}.${method}`);
    const signatureKey = signatureKeyOf(signature);
    const next = {
      signature,
      signatureKey,
      key: this.#pipelineKey(state, signature),
      pipelineLayout: state.pipelineLayout,
      topology: geometry2?.topology,
      stripIndexFormat: stripIndexFormatFor(geometry2),
      create: () => state.device.gpu.createRenderPipeline(this.#pipelineDescriptor(state, signature)),
      ctx: { where: `${this.label}.pipelineFor`, signature: signatureKey, dependencies: pipelineDependencies(state) }
    };
    state.pipelineKeys?.set(resolved, next);
    return next;
  }
  #signatureForKeyTarget(state, target2, where) {
    const resolvedTarget = target2 ?? state.defaultTarget;
    if (!resolvedTarget)
      throw targetRequiredError(where);
    const signature = normalizeSignature(resolvedTarget);
    validateTargetSignature(signature, where);
    if (state.colorStates && state.colorStates.length !== signature.colors.length) {
      throw colorsInvalidError(this.label, `expected one entry per color attachment; colors has ${state.colorStates.length}, but the target signature has ${signature.colors.length}.`, where);
    }
    if (state.multisampleState?.alphaToCoverageEnabled && (signature.sampleCount ?? 1) <= 1) {
      throw multisampleInvalidError(this.label, `alphaToCoverage requires a multisampled target, but the target signature has sampleCount ${signature.sampleCount ?? 1}; create the target with msaa: true.`, where);
    }
    if ((state.stencilState || state.stencilRef !== void 0) && !hasStencilAspect(signature.depth)) {
      throw stencilInvalidError(this.label, `stencil requires a depth format with a stencil aspect, but the target signature has ${signature.depth ? `"${signature.depth}"` : "no depth"}; create the target with depth: "depth24plus-stencil8".`, where);
    }
    return signature;
  }
  #pipelineKey(state, signature) {
    const geometry2 = state.opts.geometry;
    return pipelineKeyOf({ vertexModule: state.vertexShaderModule, fragmentModule: state.fragmentShaderModule, pipelineLayout: state.pipelineLayout, vertexBufferLayouts: state.vertexBufferLayouts, signature, fragmentKey: state.fragmentKey, topology: geometry2?.topology, stripIndexFormat: stripIndexFormatFor(geometry2), cullMode: state.cullMode, frontFace: state.frontFace, unclippedDepth: state.unclippedDepth, depthKey: state.depthKey, stencilKey: state.stencilKey, multisampleKey: state.multisampleKey, constantsKey: state.constantsKey, entryKey: state.entryKey });
  }
  #encodeGeometry(state, pass2, callOpts) {
    const geometry2 = state.opts.geometry;
    geometryLivenessOf(geometry2)?.[geometryLiveness](`${this.label}.geometry`);
    if (geometry2?.vertexBuffers)
      geometry2.vertexBuffers.forEach((buffer, index) => pass2.setVertexBuffer(index, buffer));
    if (callOpts.indirect !== void 0)
      return this.#encodeIndirect(pass2, geometry2, callOpts);
    const counts = resolveDrawCounts(this.label, geometry2, state.opts, callOpts);
    if (!geometry2?.indexBuffer)
      return pass2.draw(counts.vertexCount, counts.instanceCount, counts.firstVertex, counts.firstInstance);
    pass2.setIndexBuffer(geometry2.indexBuffer, geometry2.indexFormat ?? "uint32");
    pass2.drawIndexed(counts.indexCount, counts.instanceCount, counts.firstIndex, counts.baseVertex, counts.firstInstance);
  }
  /**
   * The GPU reads the draw arguments from the buffer, so per-call counts alongside indirect are dead options and throw.
   * A non-zero firstInstance in the buffered arguments cannot be validated on the CPU; per WebGPU, it "must be 0,
   * unless the 'indirect-first-instance' feature is enabled", otherwise the indirect call "will be treated as a no-op".
   */
  #encodeIndirect(pass2, geometry2, callOpts) {
    const where = `${this.label}.draw`;
    const conflict = INDIRECT_CONFLICT_FIELDS.find((field) => callOpts[field] !== void 0);
    if (conflict !== void 0)
      throw indirectInvalidError(this.label, `indirect cannot be combined with ${conflict} in the same call; the GPU reads the draw arguments from the buffer, so the CPU-side value would be ignored.`, where);
    const indexed = !!geometry2?.indexBuffer;
    const { buffer, offset } = resolveIndirect(this.label, where, callOpts.indirect, indexed ? "drawIndexedIndirect" : "drawIndirect");
    if (!indexed)
      return pass2.drawIndirect(buffer, offset);
    pass2.setIndexBuffer(geometry2.indexBuffer, geometry2.indexFormat ?? "uint32");
    pass2.drawIndexedIndirect(buffer, offset);
  }
  #pipelineDescriptor(state, signature) {
    return {
      label: `${this.label}.pipeline`,
      layout: state.pipelineLayout,
      vertex: { module: state.vertexShaderModule, entryPoint: state.vertexEntry, buffers: [...state.vertexBufferLayouts ?? []], ...state.vertexShaderModule === state.fragmentShaderModule && state.constants ? { constants: state.constants } : {} },
      fragment: { module: state.fragmentShaderModule, entryPoint: state.fragmentEntry, targets: fragmentTargets(signature, state), ...state.constants ? { constants: state.constants } : {} },
      primitive: primitiveState(state.opts.geometry, state.cullMode, state.frontFace, state.unclippedDepth),
      depthStencil: depthStencilState(signature, state),
      multisample: multisampleStateFor(signature, state)
    };
  }
};
function validateStorageStageLimits(device, label, bindings, entries, visibility2) {
  const limits = device.limits;
  for (const [stage2, flag, limitName] of [["vertex", 1, "maxStorageBuffersInVertexStage"], ["fragment", 2, "maxStorageBuffersInFragmentStage"]]) {
    const entry = entries.find((item) => item.stage === stage2);
    if (!entry)
      continue;
    const used = bindings.filter((binding) => binding.bindingLayout?.kind === "buffer" && binding.bindingLayout.buffer.type !== "uniform" && visibility2(binding) & flag);
    const limit = limits[limitName] ?? limits.maxStorageBuffersPerShaderStage;
    if (limit !== void 0 && used.length > limit)
      throw storageStageLimitError(label, stage2, entry.name, used.length, limit, used);
  }
}
var INDIRECT_CONFLICT_FIELDS = ["vertices", "indices", "instances", "firstVertex", "firstIndex", "baseVertex", "firstInstance"];
function fragmentTargets(signature, state) {
  return signature.colors.map((format, index) => {
    const overrides = state.colorStates?.[index];
    const blendState2 = overrides?.blendState ?? state.blendState;
    const writeMask = overrides?.writeMask ?? state.writeMask;
    const target2 = { format };
    if (blendState2)
      target2.blend = blendState2;
    if (writeMask !== void 0)
      target2.writeMask = writeMask;
    return target2;
  });
}
function resolveDrawCounts(label, geometry2, drawOpts, callOpts) {
  validateOptionalDrawCount(label, "DrawOptions.instances", drawOpts.instances);
  validateOptionalDrawCount(label, "DrawOptions.vertices", drawOpts.vertices);
  validateOptionalDrawCount(label, "DrawOptions.firstInstance", drawOpts.firstInstance);
  validateOptionalDrawCount(label, "DrawCallOptions.instances", callOpts.instances);
  validateOptionalGeometryRange(label, "DrawCallOptions.vertices", callOpts.vertices);
  validateOptionalGeometryRange(label, "DrawCallOptions.indices", callOpts.indices);
  validateOptionalGeometryRange(label, "DrawCallOptions.firstVertex", callOpts.firstVertex);
  validateOptionalGeometryRange(label, "DrawCallOptions.firstIndex", callOpts.firstIndex);
  validateOptionalGeometryRange(label, "DrawCallOptions.baseVertex", callOpts.baseVertex);
  validateOptionalDrawCount(label, "DrawCallOptions.firstInstance", callOpts.firstInstance);
  validateOptionalDrawCount(label, "GeometryLike.vertexCount", geometry2?.vertexCount);
  validateOptionalDrawCount(label, "GeometryLike.indexCount", geometry2?.indexCount);
  validateOptionalDrawCount(label, "GeometryLike.instanceCount", geometry2?.instanceCount);
  validateOptionalGeometryRange(label, "GeometryLike.firstVertex", geometry2?.firstVertex);
  validateOptionalGeometryRange(label, "GeometryLike.firstIndex", geometry2?.firstIndex);
  validateOptionalGeometryRange(label, "GeometryLike.baseVertex", geometry2?.baseVertex);
  const indexed = !!geometry2?.indexBuffer;
  const sliceParent = geometry2?.geometry;
  const parent = sliceParent ?? (geometry2 && geometryLayoutResolver in geometry2 ? geometry2 : void 0);
  const firstVertex = callOpts.firstVertex ?? geometry2?.firstVertex ?? 0;
  const vertexCount = callOpts.vertices ?? geometry2?.vertexCount ?? drawOpts.vertices ?? 3;
  const firstIndex = callOpts.firstIndex ?? geometry2?.firstIndex ?? 0;
  const indexCount = callOpts.indices ?? geometry2?.indexCount ?? 0;
  const baseVertex = callOpts.baseVertex ?? geometry2?.baseVertex ?? 0;
  if (indexed)
    validateDrawInterval(label, "index", firstIndex, indexCount, parent?.indexCount);
  else if (callOpts.indices !== void 0 || callOpts.firstIndex !== void 0 || callOpts.baseVertex !== void 0)
    throw meshRangeInvalidError(`${label}.draw`, "Index range needs an indexed geometry.");
  if (!indexed)
    validateDrawInterval(label, "vertex", firstVertex, vertexCount, parent?.vertexCount);
  return {
    instanceCount: callOpts.instances ?? drawOpts.instances ?? geometry2?.instanceCount ?? 1,
    firstInstance: callOpts.firstInstance ?? drawOpts.firstInstance ?? 0,
    vertexCount,
    firstVertex,
    indexCount,
    firstIndex,
    baseVertex
  };
}
function sameSignature(target2, signature) {
  const configured = targetSignatureOf(target2);
  const source = configured ?? target2;
  const textures = !configured && isTarget(target2);
  const colors = source.colors;
  if (!Array.isArray(colors) || colors.length !== signature.colors.length)
    return false;
  for (let index = 0; index < colors.length; index++)
    if ((textures ? colors[index]?.format : colors[index]) !== signature.colors[index])
      return false;
  return (textures ? source.depth?.format : source.depth) === signature.depth && (textures ? source.sampleCount : source.sampleCount ?? 1) === signature.sampleCount;
}
function stripIndexFormatFor(geometry2) {
  const topology = geometry2?.topology ?? "triangle-list";
  return geometry2?.stripIndexFormat ?? (topology.endsWith("strip") ? geometry2?.indexFormat : void 0);
}
function primitiveState(geometry2, cullMode, frontFace, unclippedDepth) {
  const topology = geometry2?.topology ?? "triangle-list";
  const stripIndexFormat = stripIndexFormatFor(geometry2);
  const state = stripIndexFormat ? { topology, stripIndexFormat } : { topology };
  if (cullMode !== void 0)
    state.cullMode = cullMode;
  if (frontFace !== void 0)
    state.frontFace = frontFace;
  if (unclippedDepth)
    state.unclippedDepth = true;
  return state;
}
function validateDrawInterval(label, kind, first, count, max) {
  if (max === void 0 || first + count <= max)
    return;
  throw meshRangeInvalidError(`${label}.draw`, `${kind} range [${first}, ${first + count}) exceeds parent geometry ${kind} count ${max}.`);
}
function validateOptionalGeometryRange(label, field, value) {
  if (value === void 0 || Number.isInteger(value) && value >= 0)
    return;
  throw meshRangeInvalidError(`${label}.draw`, `${field} must be an integer >= 0; received ${String(value)}.`);
}
function validateOptionalDrawCount(label, field, value) {
  if (value === void 0)
    return;
  if (Number.isInteger(value) && value >= 0)
    return;
  throw new VGPUError2({
    code: "VGPU-R1-DRAW-COUNT",
    message: `${field} of '${label}' must be an integer >= 0; received ${String(value)}. Use 0 only when you want to issue a valid draw with no vertices/instances.`,
    where: `${label}.draw`
  });
}
function normalizeFragmentState(label, opts) {
  const blendState2 = opts.blend === void 0 ? void 0 : normalizeBlend(label, opts.blend);
  const writeMask = opts.writeMask === void 0 ? void 0 : normalizeWriteMask(label, opts.writeMask);
  const colorStates = opts.colors === void 0 ? void 0 : normalizeColorStates(label, opts.colors);
  const fragmentKey = colorStates ? `${fragmentKeyFor(blendState2, writeMask)}@${colorStates.map(colorStateKeyFor).join("@")}` : blendState2 || writeMask !== void 0 ? fragmentKeyFor(blendState2, writeMask) : void 0;
  return { blendState: blendState2, writeMask, colorStates, fragmentKey };
}
function normalizeColorStates(label, value) {
  if (!Array.isArray(value))
    throw colorsInvalidError(label, `colors must be an array; received ${preview(value)}.`);
  return value.map((entry, index) => {
    if (entry === null || entry === void 0)
      return null;
    if (typeof entry !== "object" || Array.isArray(entry))
      throw colorsInvalidError(label, `colors[${index}] must be null or { blend?, writeMask? }; received ${preview(entry)}.`);
    const blendState2 = entry.blend === void 0 ? void 0 : normalizeBlend(`${label}.colors[${index}]`, entry.blend);
    const writeMask = entry.writeMask === void 0 ? void 0 : normalizeWriteMask(`${label}.colors[${index}]`, entry.writeMask);
    if (!blendState2 && writeMask === void 0)
      return null;
    return { blendState: blendState2, writeMask };
  });
}
function normalizeBlend(label, value) {
  if (value === "alpha")
    return blendState({ src: "src-alpha", dst: "one-minus-src-alpha" }, { src: "one", dst: "one-minus-src-alpha" });
  if (value === "premultiplied")
    return blendState({ src: "one", dst: "one-minus-src-alpha" }, { src: "one", dst: "one-minus-src-alpha" });
  if (value === "additive")
    return blendState({ src: "one", dst: "one" }, { src: "one", dst: "one" });
  if (typeof value !== "object" || value === null || !validBlendComponent(value.color))
    throw blendInvalidError(label, value);
  const color = value.color;
  const alpha = value.alpha;
  if (alpha !== void 0 && !validBlendComponent(alpha))
    throw blendInvalidError(label, value);
  return blendState(color, alpha ?? color);
}
function validBlendComponent(value) {
  return typeof value === "object" && value !== null && typeof value.src === "string" && typeof value.dst === "string";
}
function blendState(color, alpha) {
  return { color: blendComponent(color), alpha: blendComponent(alpha) };
}
function blendComponent(component) {
  return { srcFactor: component.src, dstFactor: component.dst, operation: component.op ?? "add" };
}
function normalizeBlendConstantOptions(label, opts, fragmentState) {
  if (opts.blendConstant === void 0)
    return {};
  const value = opts.blendConstant;
  if (!Array.isArray(value) || value.length !== 4 || value.some((component) => typeof component !== "number" || !Number.isFinite(component))) {
    throw blendConstantInvalidError(label, `received ${preview(value)}; expected [r, g, b, a] finite numbers.`);
  }
  if (!effectiveBlendStates(fragmentState).some((blend) => blend && usesConstantBlendFactor(blend))) {
    throw blendConstantInvalidError(label, `no color target's effective blend uses a "constant"/"one-minus-constant" factor (colors[i].blend replaces the top-level blend for that target), so blendConstant would have no effect.`);
  }
  return { blendConstant: { r: value[0], g: value[1], b: value[2], a: value[3] } };
}
function effectiveBlendStates(fragmentState) {
  if (!fragmentState.colorStates)
    return [fragmentState.blendState];
  return fragmentState.colorStates.map((entry) => entry?.blendState ?? fragmentState.blendState);
}
function usesConstantBlendFactor(blend) {
  return [blend.color.srcFactor, blend.color.dstFactor, blend.alpha.srcFactor, blend.alpha.dstFactor].some((factor) => factor === "constant" || factor === "one-minus-constant");
}
function normalizeEntryOptions(label, value) {
  if (value === void 0)
    return {};
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw entryInvalidError(label, `received ${preview(value)}; expected { vertex?, fragment? } entry point names.`);
  return value;
}
function entryKeyFor(vertexEntry, fragmentEntry) {
  return `en~${vertexEntry?.name ?? ""}~${fragmentEntry?.name ?? ""}`;
}
function pipelineDependencies(state) {
  return state.vertexShaderModule === state.fragmentShaderModule ? [state.vertexShaderModule, state.pipelineLayout] : [state.vertexShaderModule, state.fragmentShaderModule, state.pipelineLayout];
}
function normalizePrimitiveOptions(device, label, opts) {
  const cullMode = opts.cull === void 0 ? void 0 : normalizeCull(label, opts.cull);
  const frontFace = opts.frontFace === void 0 ? void 0 : normalizeFrontFace(label, opts.frontFace);
  const unclippedDepth = opts.unclippedDepth === void 0 ? void 0 : normalizeUnclippedDepth(device, label, opts.unclippedDepth);
  return { cullMode, frontFace, unclippedDepth };
}
function normalizeUnclippedDepth(device, label, value) {
  if (typeof value !== "boolean")
    throw unclippedDepthInvalidError(label, `received ${preview(value)}; expected a boolean.`);
  if (!value)
    return void 0;
  if (!device.features.has("depth-clip-control")) {
    throw unclippedDepthInvalidError(label, `the device lacks the "depth-clip-control" feature; request it at init: init({ requiredFeatures: ["depth-clip-control"] }) on an adapter that supports it.`);
  }
  return true;
}
function normalizeCull(label, value) {
  if (value === "none" || value === "front" || value === "back")
    return value;
  throw cullInvalidError(label, value);
}
function normalizeFrontFace(label, value) {
  if (value === "ccw" || value === "cw")
    return value;
  throw frontFaceInvalidError(label, value);
}
var DEFAULT_DEPTH_STATE = { depthWriteEnabled: true, depthCompare: "less-equal" };
var DEPTH_COMPARE_FUNCTIONS = ["never", "less", "equal", "less-equal", "greater", "not-equal", "greater-equal", "always"];
var I32_MIN = -2147483648;
var I32_MAX = 2147483647;
function depthStencilState(signature, state) {
  if (!signature.depth)
    return void 0;
  return { format: signature.depth, ...state.depthState ?? DEFAULT_DEPTH_STATE, ...state.stencilState ?? {} };
}
function normalizeDepthOptions(device, label, opts) {
  if (opts.depth === void 0)
    return {};
  const depthState = normalizeDepth(device, label, opts.depth, opts.geometry?.topology ?? "triangle-list");
  return { depthState, depthKey: depthKeyFor(depthState) };
}
function normalizeDepth(device, label, value, topology) {
  if (value === false)
    return { depthWriteEnabled: false, depthCompare: "always" };
  if (typeof value !== "object" || value === null)
    throw depthInvalidError(label, `received ${preview(value)}.`);
  if (value.write !== void 0 && typeof value.write !== "boolean")
    throw depthInvalidError(label, `write must be a boolean; received ${preview(value.write)}.`);
  if (value.compare !== void 0 && !DEPTH_COMPARE_FUNCTIONS.includes(value.compare))
    throw depthInvalidError(label, `compare must be a GPUCompareFunction; received ${preview(value.compare)}.`);
  if (value.bias !== void 0 && !Number.isInteger(value.bias))
    throw depthInvalidError(label, `bias must be an integer (WebGPU depthBias is i32); received ${preview(value.bias)}.`);
  if (value.bias !== void 0 && (value.bias < I32_MIN || value.bias > I32_MAX))
    throw depthInvalidError(label, `bias must fit in the i32 range [${I32_MIN}, ${I32_MAX}] (WebGPU depthBias is i32); received ${preview(value.bias)}.`);
  if (value.biasSlopeScale !== void 0 && !Number.isFinite(value.biasSlopeScale))
    throw depthInvalidError(label, `biasSlopeScale must be a finite number; received ${preview(value.biasSlopeScale)}.`);
  if (value.biasClamp !== void 0 && !Number.isFinite(value.biasClamp))
    throw depthInvalidError(label, `biasClamp must be a finite number; received ${preview(value.biasClamp)}.`);
  const bias = value.bias ?? 0;
  const biasSlopeScale = value.biasSlopeScale ?? 0;
  const biasClamp = value.biasClamp ?? 0;
  if ((bias !== 0 || biasSlopeScale !== 0 || biasClamp !== 0) && !topology.startsWith("triangle"))
    throw depthInvalidError(label, `bias, biasSlopeScale, and biasClamp must be 0 for "${topology}" topology.`);
  if (biasClamp !== 0 && device.isCompatibilityMode)
    throw depthInvalidError(label, `biasClamp must be 0 on a compatibility-mode device; received ${preview(value.biasClamp)}.`);
  return {
    depthWriteEnabled: value.write ?? true,
    depthCompare: value.compare ?? "less-equal",
    ...bias !== 0 ? { depthBias: bias } : {},
    ...biasSlopeScale !== 0 ? { depthBiasSlopeScale: biasSlopeScale } : {},
    ...biasClamp !== 0 ? { depthBiasClamp: biasClamp } : {}
  };
}
function depthKeyFor(state) {
  return `${state.depthWriteEnabled ? 1 : 0}~${state.depthCompare}~${state.depthBias ?? 0}~${state.depthBiasSlopeScale ?? 0}~${state.depthBiasClamp ?? 0}`;
}
var STENCIL_OPERATIONS = ["keep", "zero", "replace", "invert", "increment-clamp", "decrement-clamp", "increment-wrap", "decrement-wrap"];
function normalizeStencilOptions(label, opts) {
  if (opts.stencil === void 0)
    return {};
  const value = opts.stencil;
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw stencilInvalidError(label, `received ${preview(value)}; expected { front?, back?, readMask?, writeMask?, ref? }.`);
  const front = value.front === void 0 ? void 0 : normalizeStencilFace(label, "front", value.front);
  const back = value.back === void 0 ? void 0 : normalizeStencilFace(label, "back", value.back);
  validateStencilValue(label, "readMask", value.readMask);
  validateStencilValue(label, "writeMask", value.writeMask);
  validateStencilValue(label, "ref", value.ref);
  const stencilState = {
    ...front ? { stencilFront: front } : {},
    // Omitted back mirrors the normalized front so both faces behave the same; with neither given, both keep the WebGPU defaults.
    ...back ?? front ? { stencilBack: back ?? { ...front } } : {},
    ...value.readMask !== void 0 ? { stencilReadMask: value.readMask } : {},
    ...value.writeMask !== void 0 ? { stencilWriteMask: value.writeMask } : {}
  };
  const hasPipelineState = stencilState.stencilFront !== void 0 || stencilState.stencilBack !== void 0 || stencilState.stencilReadMask !== void 0 || stencilState.stencilWriteMask !== void 0;
  if (!hasPipelineState && value.ref === void 0)
    return {};
  return {
    ...hasPipelineState ? { stencilState, stencilKey: stencilKeyFor(stencilState) } : {},
    // The reference is encoder state (setStencilReference), not pipeline state; it stays out of the pipeline key.
    ...value.ref !== void 0 ? { stencilRef: value.ref } : {}
  };
}
function normalizeStencilFace(label, field, value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw stencilInvalidError(label, `${field} must be a { compare?, fail?, depthFail?, pass? } object; received ${preview(value)}.`);
  if (value.compare !== void 0 && !DEPTH_COMPARE_FUNCTIONS.includes(value.compare))
    throw stencilInvalidError(label, `${field}.compare must be a GPUCompareFunction; received ${preview(value.compare)}.`);
  for (const [name, op] of [["fail", value.fail], ["depthFail", value.depthFail], ["pass", value.pass]]) {
    if (op !== void 0 && !STENCIL_OPERATIONS.includes(op))
      throw stencilInvalidError(label, `${field}.${name} must be a GPUStencilOperation; received ${preview(op)}.`);
  }
  return { compare: value.compare ?? "always", failOp: value.fail ?? "keep", depthFailOp: value.depthFail ?? "keep", passOp: value.pass ?? "keep" };
}
function validateStencilValue(label, field, value) {
  if (value === void 0)
    return;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 4294967295) {
    throw stencilInvalidError(label, `${field} must be an integer in [0, 0xFFFFFFFF] (WebGPU GPUStencilValue is u32); received ${preview(value)}.`);
  }
}
function stencilKeyFor(state) {
  return `st~${stencilFaceKeyFor(state.stencilFront)}~${stencilFaceKeyFor(state.stencilBack)}~${state.stencilReadMask ?? 4294967295}~${state.stencilWriteMask ?? 4294967295}`;
}
function stencilFaceKeyFor(face) {
  if (!face)
    return "default";
  return `${face.compare},${face.failOp},${face.depthFailOp},${face.passOp}`;
}
function multisampleStateFor(signature, state) {
  return { count: signature.sampleCount ?? 1, ...state.multisampleState ?? {} };
}
function normalizeMultisampleOptions(label, opts) {
  if (opts.multisample === void 0)
    return {};
  const value = opts.multisample;
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw multisampleInvalidError(label, `received ${preview(value)}; expected { alphaToCoverage?, mask? }.`);
  if (value.alphaToCoverage !== void 0 && typeof value.alphaToCoverage !== "boolean")
    throw multisampleInvalidError(label, `alphaToCoverage must be a boolean; received ${preview(value.alphaToCoverage)}.`);
  if (value.mask !== void 0 && (typeof value.mask !== "number" || !Number.isInteger(value.mask) || value.mask < 0 || value.mask > 4294967295)) {
    throw multisampleInvalidError(label, `mask must be an integer in [0, 0xFFFFFFFF] (WebGPU GPUSampleMask is u32); received ${preview(value.mask)}.`);
  }
  const multisampleState = {
    ...value.alphaToCoverage !== void 0 ? { alphaToCoverageEnabled: value.alphaToCoverage } : {},
    ...value.mask !== void 0 ? { mask: value.mask } : {}
  };
  if (multisampleState.alphaToCoverageEnabled === void 0 && multisampleState.mask === void 0)
    return {};
  return { multisampleState, multisampleKey: multisampleKeyFor(multisampleState) };
}
function multisampleKeyFor(state) {
  return `ms~${state.alphaToCoverageEnabled ? 1 : 0}~${state.mask ?? 4294967295}`;
}
function normalizeWriteMask(label, value) {
  if (!Array.isArray(value))
    throw writeMaskInvalidError(label, preview(value));
  let mask = 0;
  for (const channel of value) {
    if (channel === "r")
      mask |= 1;
    else if (channel === "g")
      mask |= 2;
    else if (channel === "b")
      mask |= 4;
    else if (channel === "a")
      mask |= 8;
    else
      throw writeMaskInvalidError(label, preview(channel));
  }
  return mask;
}
function fragmentKeyFor(blend, mask) {
  return `${blendKeyFor(blend)};${mask ?? 15}`;
}
function blendKeyFor(blend) {
  if (!blend)
    return "none;none";
  const c = blend.color;
  const a = blend.alpha;
  return `${c.srcFactor},${c.dstFactor},${c.operation};${a.srcFactor},${a.dstFactor},${a.operation}`;
}
function colorStateKeyFor(state) {
  if (!state)
    return "inherit";
  return `${state.blendState ? blendKeyFor(state.blendState) : "inherit"};${state.writeMask ?? "inherit"}`;
}
function preview(value) {
  if (typeof value === "string")
    return `"${value}"`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
function drawResourceSnapshots(draw3) {
  return drawState(draw3, "resourceSnapshots").setCore.captureResources();
}
function drawLifecycleToken(draw3) {
  return drawState(draw3, "lifecycle").lifecycle;
}
function drawGeometrySnapshot(draw3) {
  return geometryLivenessOf(drawState(draw3, "geometry").opts.geometry);
}
function assertDrawUsable(draw3, operation) {
  drawState(draw3, operation);
}
function drawUsesBlendConstant(draw3) {
  return drawState(draw3, "blendConstant").blendConstant !== void 0;
}
function drawUsesStencilReference(draw3) {
  return drawState(draw3, "stencilReference").stencilRef !== void 0;
}
function drawWritesDepth(draw3) {
  return (drawState(draw3, "writesDepth").depthState ?? DEFAULT_DEPTH_STATE).depthWriteEnabled;
}
function drawStencilWritingOps(draw3) {
  const state = drawState(draw3, "stencilWritingOps");
  const stencil = state.stencilState;
  if (!stencil || stencil.stencilWriteMask === 0)
    return [];
  const cullMode = state.cullMode ?? "none";
  const ops = [];
  const collect = (faceName, face) => {
    if (!face)
      return;
    for (const [name, op] of [["fail", face.failOp], ["depthFail", face.depthFailOp], ["pass", face.passOp]]) {
      if (op !== void 0 && op !== "keep")
        ops.push(`${faceName}.${name}: "${op}"`);
    }
  };
  if (cullMode !== "front")
    collect("front", stencil.stencilFront);
  if (cullMode !== "back")
    collect("back", stencil.stencilBack);
  return ops;
}
function encodeDraw(draw3, pass2, target2, opts = {}, claimValidation, capture) {
  draw3.encode(pass2, target2, opts, claimValidation, capture);
}
function drawStateRecord(draw3) {
  const state = drawStates.get(draw3);
  if (!state)
    throw new TypeError("Invalid Draw instance");
  return state;
}
function drawState(draw3, operation = "access") {
  const state = drawStateRecord(draw3);
  if ("disposed" in state)
    throw drawDisposedError(state.label, operation);
  return state;
}
function reportDrawValidationError(state, label, group, cause) {
  const delivery = (async () => {
    await submittedWorkDone(state.device);
    assertDeviceUsable(state.device, `${label}.validation`);
    const error = claimedGroupNativeValidationError(label, group, cause);
    if (state.errorSink)
      await state.errorSink(error);
    else
      console.error(error);
  })();
  state.trackSettled?.(delivery);
  return delivery;
}
function createBundleRegistry() {
  const refs = /* @__PURE__ */ new Set();
  const byBundle = /* @__PURE__ */ new WeakMap();
  let pruneCursor;
  function pruneSome(limit = 16) {
    for (let index = 0; index < limit; index += 1) {
      pruneCursor ??= refs.values();
      let next = pruneCursor.next();
      if (next.done) {
        pruneCursor = refs.values();
        next = pruneCursor.next();
        if (next.done)
          return;
      }
      if (!next.value.deref())
        refs.delete(next.value);
    }
  }
  function list() {
    const live = [];
    for (const ref of refs) {
      const bundle2 = ref.deref();
      if (bundle2)
        live.push(bundle2);
      else
        refs.delete(ref);
    }
    pruneCursor = void 0;
    return live;
  }
  return {
    add(bundle2) {
      pruneSome();
      if (byBundle.has(bundle2))
        return;
      const ref = new WeakRef(bundle2);
      byBundle.set(bundle2, ref);
      refs.add(ref);
    },
    delete(bundle2) {
      const ref = byBundle.get(bundle2);
      if (ref)
        refs.delete(ref);
      byBundle.delete(bundle2);
    },
    list,
    markStale(event) {
      let failure = noCleanupFailure2;
      for (const bundle2 of list()) {
        try {
          bundle2.markStale(event);
        } catch (error) {
          if (failure === noCleanupFailure2)
            failure = error;
        }
      }
      if (failure !== noCleanupFailure2)
        throw failure;
    }
  };
}
function offsetsForGroup(offsets, group, fallback) {
  if (!offsets)
    return fallback;
  if (Array.isArray(offsets))
    return offsets;
  const byGroup = offsets;
  return byGroup[group] ?? fallback;
}
function dynamicEntries(draw3, group) {
  const state = drawState(draw3);
  return bindGroupLayoutEntriesForGroup(state.reflection.bindings, group, state.visibility).map(dynamicEntry);
}
function dynamicEntry(entry) {
  if (!entry.buffer)
    return entry;
  return { ...entry, buffer: { ...entry.buffer, hasDynamicOffset: true } };
}
function assertSurfaceTargetInFrame(target2, where) {
  if (isSurface(target2) && !isFrameActive())
    throw surfaceNotInFrameError(where);
}

// node_modules/vgpu/dist/fullscreen-stage.js
var FULLSCREEN_VERTEX_SOURCE = `
struct VgpuFullscreenVertexOut {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
};
@vertex fn vgpu_fullscreen_vs(@builtin(vertex_index) vi: u32) -> VgpuFullscreenVertexOut {
  var pos = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var uv = array<vec2f, 3>(vec2f(0.0, 1.0), vec2f(2.0, 1.0), vec2f(0.0, -1.0));
  var out: VgpuFullscreenVertexOut;
  out.position = vec4f(pos[vi], 0.0, 1.0);
  out.uv = uv[vi];
  return out;
}
`;
var FULLSCREEN_VERTEX_ENTRY = deepFreeze2({
  name: "vgpu_fullscreen_vs",
  mangledName: "vgpu_fullscreen_vs",
  stage: "vertex",
  bindings: [],
  samplingPairs: [],
  inputs: []
});
function deepFreeze2(value) {
  if (typeof value !== "object" || value === null || Object.isFrozen(value))
    return value;
  for (const nested of Object.values(value))
    deepFreeze2(nested);
  return Object.freeze(value);
}

// node_modules/vgpu/dist/effect.js
function effect(gpu2, source, opts = {}) {
  if ("geometry" in opts)
    throw unsupportedError("effect", "effect() never accepts vertex buffers; use draw(gpu, { shader, geometry: geometry(gpu, descriptor) }).");
  const kernel = liveKernel(gpu2, "effect");
  const render = renderService(kernel);
  return new InternalEffect(kernel.device, snapshotShaderSource(source), opts, render.binds, void 0, render.pipelines, render.shaderModules, render.pipelineLayouts, (error) => kernel.reportError(error), (promise) => {
    void kernel.trackDelivery(promise);
  });
}
var effectImpls = /* @__PURE__ */ new WeakMap();
var InternalEffect = class {
  get gpu() {
    return effectImpl(this).gpu;
  }
  dispose() {
    effectImpl(this).dispose();
  }
  constructor(device, shader, opts = {}, cache, defaultTarget, pipelineStore, shaderModules, pipelineLayouts, errorSink, trackSettled) {
    const entry = opts.entry;
    if (entry && typeof entry === "object" && "vertex" in entry) {
      throw entryInvalidError(opts.label ?? "effect", "effect does not support vertex entry overrides.", "effect");
    }
    const builtinVertex = shader.reflection.entryPoints.some((item) => item.stage === "vertex") ? void 0 : { source: FULLSCREEN_VERTEX_SOURCE, entry: FULLSCREEN_VERTEX_ENTRY };
    const impl = new InternalDraw(device, shader, { entry, set: opts.set, label: opts.label ?? "effect", blend: opts.blend, writeMask: opts.writeMask }, cache, defaultTarget, pipelineStore, shaderModules, pipelineLayouts, errorSink, trackSettled, builtinVertex);
    effectImpls.set(this, impl);
  }
  set(values) {
    effectImpl(this).set(values);
    return this;
  }
  draw(target2 = {}) {
    effectImpl(this).draw(target2);
  }
  compile(target2) {
    return effectImpl(this).compile(target2).then(() => this);
  }
  compileSync(target2) {
    effectImpl(this).compileSync(target2);
    return this;
  }
  /** @internal FramePass delegates here; not part of the frozen public Effect surface. */
  encode(pass2, target2, opts = {}, claimValidation) {
    encodeDraw(effectImpl(this), pass2, target2, opts, claimValidation);
  }
  /**
   * Frame drawable protocol: an effect is encoded as its underlying draw, so it reuses that draw's
   * protocol object — same encode path, same depth/stencil metadata for read-only passes.
   */
  get [FRAME_DRAWABLE]() {
    return effectImpl(this)[FRAME_DRAWABLE];
  }
};
function effectDraw(effect2) {
  const impl = effectImpl(effect2);
  impl.assertUsable("draw");
  return impl;
}
function effectImpl(effect2) {
  const impl = effectImpls.get(effect2);
  if (!impl)
    throw new TypeError("Invalid Effect instance");
  return impl;
}

// node_modules/vgpu/dist/bundle.js
function bundle(gpu2, opts, record) {
  return createBundle(liveKernel(gpu2, "bundle").device, opts, record);
}
var nextBundleId = 1;
function createBundle(device, opts, record) {
  const id = opts.label ?? `bundle${nextBundleId++}`;
  const signature = normalizeBundleSignature(opts.target);
  const bundle2 = new RecordedBundle(device, id, signature);
  bundle2.record(record);
  return bundle2;
}
var RecordedBundle = class {
  device;
  id;
  signature;
  #gpu;
  #disposed = false;
  #recording = false;
  #staleEvent;
  #signatureKey;
  #drawTokens = /* @__PURE__ */ new Set();
  #geometries = /* @__PURE__ */ new Set();
  #snapshots = /* @__PURE__ */ new Set();
  #snapshotKeys = /* @__PURE__ */ new Map();
  constructor(device, id, signature) {
    this.device = device;
    this.id = id;
    this.signature = signature;
    this.#signatureKey = signatureKeyOf(signature);
  }
  get gpu() {
    if (this.#disposed)
      throw bundleDisposedError(this.id);
    return this.#gpu;
  }
  record(record) {
    try {
      this.#gpu = createRenderBundle(this.device, {
        label: this.id,
        colorFormats: this.signature.colors,
        depthStencilFormat: this.signature.depth,
        sampleCount: this.signature.sampleCount ?? 1,
        record: (recorder) => this.#recordCommands(record, recorder.gpu)
      });
    } catch (error) {
      this.#detach();
      throw error;
    }
  }
  /**
   * Frame bundle protocol: `pass.bundles()` replays through this, so `frame.ts` never imports
   * bundle.ts. The recorded bundle is its own protocol object — `gpu` and the staleness check.
   */
  get [FRAME_BUNDLE]() {
    return this;
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#gpu = void 0;
    this.#detach();
  }
  markStale(event) {
    if (this.#recording && event.kind !== "draw-disposed" && !(event.kind === "binding-identity" && event.newIdentity.startsWith("destroyed:")))
      return;
    if (this.#staleEvent)
      return;
    this.#staleEvent = event;
    this.#detach();
  }
  assertReplayable(target2) {
    if (this.#disposed)
      throw bundleDisposedError(this.id);
    const actual = normalizeBundleSignature(target2);
    const actualKey = signatureKeyOf(actual);
    if (this.#signatureKey !== actualKey)
      throw bundleStaleError(this.id, targetSignatureStaleMessage(this.id, this.#signatureKey, actualKey));
    if (this.#staleEvent)
      throw bundleStaleError(this.id, staleEventMessage(this.id, this.#staleEvent));
    for (const snapshot of this.#snapshots)
      snapshot.assertCurrent();
    if (this.#staleEvent)
      throw bundleStaleError(this.id, staleEventMessage(this.id, this.#staleEvent));
    for (const geometry2 of this.#geometries)
      geometry2[geometryLiveness](`bundle '${this.id}' replay geometry`);
  }
  remember(draw3) {
    if (this.#staleEvent || this.#disposed)
      return;
    const token = drawLifecycleToken(draw3);
    if (!this.#drawTokens.has(token)) {
      this.#drawTokens.add(token);
      token.recordedIn.add(this);
    }
    const geometry2 = drawGeometrySnapshot(draw3);
    if (geometry2)
      this.#geometries.add(geometry2);
    let keysByLifetime = this.#snapshotKeys.get(token);
    if (!keysByLifetime)
      this.#snapshotKeys.set(token, keysByLifetime = /* @__PURE__ */ new Map());
    for (const captured of drawResourceSnapshots(draw3)) {
      let keys2 = keysByLifetime.get(captured.lifetime);
      if (!keys2)
        keysByLifetime.set(captured.lifetime, keys2 = /* @__PURE__ */ new Set());
      const key = `${captured.group}:${captured.binding}:${captured.capturedIdentity}`;
      if (keys2.has(key))
        continue;
      keys2.add(key);
      this.#snapshots.add(new CapturedBindingSnapshot(this, token.label, captured));
    }
  }
  #detach() {
    for (const token of this.#drawTokens)
      token.recordedIn.delete(this);
    this.#drawTokens.clear();
    this.#geometries.clear();
    releaseSnapshots(this.#snapshots);
    this.#snapshotKeys.clear();
  }
  #recordCommands(record, encoder) {
    this.#recording = true;
    try {
      record(new ExplicitBundleRecorder(this, encoder));
    } finally {
      this.#recording = false;
    }
  }
};
function releaseSnapshots(snapshots) {
  for (const snapshot of snapshots)
    snapshot.dispose();
  snapshots.clear();
}
var CapturedBindingSnapshot = class {
  drawLabel;
  captured;
  #bundle;
  #record;
  #disposed = false;
  constructor(bundle2, drawLabel, captured) {
    this.drawLabel = drawLabel;
    this.captured = captured;
    this.#bundle = new WeakRef(bundle2);
    this.#record = captured.lifetime.register(this, captured.markers.map((marker) => marker.dependency));
  }
  invalidateLifetime() {
    if (this.#disposed)
      return;
    this.#bundle.deref()?.markStale(this.#event(`destroyed:${this.captured.capturedIdentity}`));
    this.dispose();
  }
  assertCurrent() {
    if (this.#disposed)
      return;
    if (this.captured.markers.some((marker) => marker.destroyed)) {
      this.#bundle.deref()?.markStale(this.#event(`destroyed:${this.captured.capturedIdentity}`));
      return;
    }
    const followed = this.captured.followedTarget;
    if (!followed)
      return;
    const selected = followed.depth ? followed.target.depth : followed.target.color;
    if (!selected) {
      this.#bundle.deref()?.markStale(this.#event(`destroyed:${this.captured.capturedIdentity}`));
      return;
    }
    const currentIdentity = identityKey(selected.resourceIdentity);
    if (currentIdentity !== this.captured.capturedIdentity)
      this.#bundle.deref()?.markStale(this.#event(currentIdentity));
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.captured.lifetime.unregister(this.#record);
    this.#record = void 0;
  }
  #event(newIdentity) {
    return {
      kind: "binding-identity",
      drawLabel: this.drawLabel,
      group: this.captured.group,
      binding: this.captured.binding,
      bindingName: this.captured.bindingName,
      bindingKind: this.captured.bindingKind,
      previousIdentity: this.captured.capturedIdentity,
      newIdentity
    };
  }
};
var ExplicitBundleRecorder = class {
  bundle;
  encoder;
  constructor(bundle2, encoder) {
    this.bundle = bundle2;
    this.encoder = encoder;
  }
  draw(drawable, opts = {}) {
    const draw3 = drawable instanceof InternalEffect ? effectDraw(drawable) : drawable;
    assertDrawUsable(draw3, "draw");
    if (drawUsesBlendConstant(draw3))
      throw bundleBlendConstantError(this.bundle.id, draw3.label);
    if (drawUsesStencilReference(draw3))
      throw bundleStencilReferenceError(this.bundle.id, draw3.label);
    this.bundle.remember(draw3);
    encodeDraw(draw3, this.encoder, this.bundle.signature, opts);
  }
};
function normalizeBundleSignature(target2) {
  const signature = normalizeSignature(target2);
  validateTargetSignature(signature, "bundle");
  return signature;
}
function targetSignatureStaleMessage(id, recordedKey, actualKey) {
  return `bundle '${id}' is stale: the replay target signature does not match the recorded signature. Bundles freeze format/depth/sampleCount and bind groups.
  Recorded signature: ${recordedKey}
  Actual signature: ${actualKey}
  Fix: re-record the bundle for this target \u2192 ${id} = bundle(gpu, { target: scene }, ...)
  (re-recording is always your responsibility; the library only detects this).`;
}
function staleEventMessage(id, event) {
  if (event.kind === "draw-disposed") {
    return `Bundle '${id}' is stale: draw '${event.drawLabel}' was disposed. Create a new draw/effect and re-record the bundle.`;
  }
  if (event.kind === "group-claim") {
    return `bundle '${id}' is stale: group ${event.group} of draw
  '${event.drawLabel}' changed bind group after recording. Bundles freeze commands and bind groups.
  Fix: re-record it \u2192 ${id} = bundle(gpu, { target: scene }, ...)
  (re-recording is always your responsibility; the library only detects this).`;
  }
  return `bundle '${id}' is stale: binding \`${event.bindingName}\` (@group(${event.group}) @binding(${event.binding})) of draw
  '${event.drawLabel}' changed resource after recording. Bundles freeze commands and bind groups.
  Fix: re-record it \u2192 ${id} = bundle(gpu, { target: scene }, ...)
  (re-recording is always your responsibility; the library only detects this).`;
}
function bundleStaleError(id, message) {
  return new VGPUError2({ code: "VGPU-R3-BUNDLE-STALE", message, where: `bundle '${id}' replay` });
}

// node_modules/vgpu/dist/clock.js
var clockToken = serviceToken("clock");
function clock2(gpu2) {
  return createClock(liveKernel(gpu2, "clock"));
}
function createClock(kernel) {
  return kernel.service(clockToken, (self) => {
    const state = frameState(self);
    const assertLive = (where) => {
      if (self.disposed)
        throw gpuDisposedError(where);
      assertDeviceUsable(self.device, where);
    };
    return {
      get time() {
        assertLive("clock.time");
        return state.time;
      },
      get deltaTime() {
        assertLive("clock.deltaTime");
        return state.deltaTime;
      },
      get frameCount() {
        assertLive("clock.frameCount");
        return state.frameCount;
      },
      advance(dtSeconds) {
        assertLive("clock.advance");
        if (typeof dtSeconds !== "number" || !Number.isFinite(dtSeconds) || dtSeconds < 0)
          throw clockDeltaInvalidError(dtSeconds);
        state.advanceBy(dtSeconds);
      }
    };
  });
}

// node_modules/vgpu/dist/compute.js
function compute(gpu2, source, opts = {}) {
  const kernel = liveKernel(gpu2, "compute");
  const service = renderService(kernel);
  return new ComputePipeline(kernel.device, snapshotShaderSource(source), opts, service.binds, service.computePipelines, service.shaderModules, service.pipelineLayouts, (error) => kernel.reportError(error), (promise) => {
    void kernel.trackDelivery(promise);
  });
}
var nextComputeId = 1;
var computeStates = /* @__PURE__ */ new WeakMap();
var ComputePipeline = class {
  id = nextComputeId++;
  label;
  constructor(device, shader, opts = {}, cache = createBindGroupCache(), pipelines = createPipelineStore(device), shaderModules = createShaderModuleCache(device), pipelineLayouts = createPipelineLayoutCache(device), errorSink = (error) => console.error(error), trackSettled) {
    assertDeviceUsable(device, "Compute.constructor");
    this.label = opts.label ?? "compute";
    const label = this.label;
    const reflection = shader.reflection;
    const entry = computeEntryPoint(reflection, label, opts.entry);
    const entryPoint = entry.name;
    const { constants, constantsKey } = normalizeConstantsOptions(label, opts.constants, reflection.overrides, "compute");
    const bindGroupLayouts = bindGroupLayoutsForReflection(device, label, reflection, visibilityForEntries(reflection.bindings, [entry]));
    const pipelineLayout = pipelineLayouts.get(bindGroupLayouts);
    const shaderModule = shaderModules.get(shader.wgsl, `${label}.shader`);
    const descriptor = {
      label: `${label}.pipeline`,
      layout: pipelineLayout,
      compute: { module: shaderModule, entryPoint, ...constants ? { constants: { ...constants } } : {} }
    };
    const key = computePipelineKeyOf(shaderModule, pipelineLayout, entryPoint, constantsKey);
    const setCore = createSetCore({ device, label, reflection, bindGroupLayouts, cache, disposedError: (operation) => computeDisposedError(label, operation) });
    const active2 = new Set(entryMetadata(entry, "bindings", label).map((binding) => `${binding.group}:${binding.binding}`));
    const storageBindings = reflection.bindings.filter((binding) => binding.kind === "buffer" && binding.addressSpace === "storage" && active2.has(`${binding.group}:${binding.binding}`));
    computeStates.set(this, { device, reflection, entryPoint, setCore, bindGroupLayouts, pipelineLayout, shaderModule, descriptor, key, entry, storageBindings, pipelines, errorSink, trackSettled });
    if (opts.set)
      this.set(opts.set);
  }
  get device() {
    return computeState(this, "device").device;
  }
  get reflection() {
    return computeState(this, "reflection").reflection;
  }
  get entryPoint() {
    return computeState(this, "entryPoint").entryPoint;
  }
  get setCore() {
    return computeState(this, "setCore").setCore;
  }
  get bindGroupLayouts() {
    return computeState(this, "bindGroupLayouts").bindGroupLayouts;
  }
  get pipelineLayout() {
    return computeState(this, "pipelineLayout").pipelineLayout;
  }
  get shaderModule() {
    return computeState(this, "shaderModule").shaderModule;
  }
  dispose() {
    const state = computeStateRecord(this);
    if ("disposed" in state)
      return;
    computeStates.set(this, { disposed: true, label: this.label });
    state.setCore.dispose();
  }
  set(values) {
    const state = computeState(this, "set");
    assertDeviceUsable(state.device, `${this.label}.set`);
    state.setCore.set(values);
    return this;
  }
  get [FRAME_COMPUTE]() {
    computeState(this, "frame");
    return this;
  }
  get pipeline() {
    const state = computeState(this, "pipeline");
    return state.pipelines.getReady(state.key);
  }
  compile() {
    const state = computeState(this, "compile");
    assertDeviceUsable(state.device, `${this.label}.compile`);
    const workgroup = computeWorkgroupValidation(this.label, state);
    const { descriptor, device, key, pipelines } = state;
    const promise = pipelines.getAsync(key, () => {
      validateComputeWorkgroup(workgroup);
      return device.gpu.createComputePipelineAsync(descriptor);
    }, this.#context(state, "compile"));
    return promise.then(() => {
      const current = computeState(this, "compile");
      assertDeviceUsable(current.device, `${this.label}.compile`);
      return this;
    }, (error) => {
      computeState(this, "compile");
      throw error;
    });
  }
  compileSync() {
    const state = computeState(this, "compileSync");
    assertDeviceUsable(state.device, `${this.label}.compileSync`);
    validateComputeWorkgroupState(this.label, state);
    state.pipelines.getSync(state.key, () => state.device.gpu.createComputePipeline(state.descriptor), { ...this.#context(state, "compileSync"), retry: true });
    return this;
  }
  dispatch(x, y, z) {
    const state = computeState(this, "dispatch");
    assertDeviceUsable(state.device, `${this.label}.dispatch`);
    state.setCore.preflight();
    this.#preflightAliasing(state);
    const validations2 = [];
    const encoder = state.device.gpu.createCommandEncoder({ label: `${this.label}.encoder` });
    const pass2 = validateOperation(state.device, validations2, `${this.label}.begin`, () => encoder.beginComputePass({ label: `${this.label}.pass` }));
    try {
      this.encode(pass2, x, y, z, validations2);
    } catch (error) {
      try {
        validateOperation(state.device, [], `${this.label}.end`, () => pass2.end());
      } catch {
      }
      throw error;
    }
    validateOperation(state.device, validations2, `${this.label}.end`, () => pass2.end());
    const command = validateOperation(state.device, validations2, `${this.label}.finish`, () => encoder.finish());
    validateOperation(state.device, validations2, `${this.label}.submit`, () => state.device.gpu.queue.submit([command]));
    const { device, errorSink, trackSettled } = state;
    const done = Promise.all([submittedWorkDone(device), deliverOperations(validations2, errorSink)]).then(() => void 0, (cause) => errorSink(operationError(`${this.label}.completion`, cause)));
    trackSettled?.(done);
    void done.catch(() => void 0);
  }
  encode(pass2, x, y, z, validations2, capture) {
    const state = computeState(this, "encode");
    assertDeviceUsable(state.device, `${this.label}.dispatch`);
    state.setCore.preflight();
    const indirect = typeof x === "object" && x !== null ? this.#resolveIndirectDispatch(state, x, y, z) : void 0;
    if (!indirect) {
      for (const [axis, count] of [["x", x], ["y", y ?? 1], ["z", z ?? 1]]) {
        const limit = state.device.limits.maxComputeWorkgroupsPerDimension;
        if (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > limit) {
          throw new VGPUError2({ code: "VGPU-COMPUTE-DISPATCH-INVALID", message: `Dispatch ${axis} must be an integer in [0, ${limit}]; received ${String(count)}.`, where: `${this.label}.dispatch`, detail: { label: this.label, entry: this.entryPoint, axis, limit }, fix: "Pass workgroup counts within the granted device limit." });
        }
      }
    }
    this.#preflightAliasing(state);
    validateComputeWorkgroupState(this.label, state);
    const pipeline = state.pipelines.getSync(state.key, () => state.device.gpu.createComputePipeline(state.descriptor), this.#context(state, "dispatch"));
    const origin = state.pipelines.failure(state.key);
    validateOperation(state.device, validations2, `${this.label}.dispatch`, () => {
      const bindings = state.setCore.bindGroups(capture);
      pass2.setPipeline(pipeline);
      for (const binding of bindings)
        pass2.setBindGroup(binding.group, binding.bindGroup, binding.offsets);
      if (indirect)
        pass2.dispatchWorkgroupsIndirect(indirect.buffer, indirect.offset);
      else
        pass2.dispatchWorkgroups(x, y ?? 1, z ?? 1);
    }, () => origin);
  }
  #context(state, method) {
    return { where: `${this.label}.${method}`, dependencies: [state.shaderModule, state.pipelineLayout] };
  }
  /** The GPU reads the workgroup counts from the buffer, so explicit counts alongside indirect are dead options and throw. */
  #resolveIndirectDispatch(state, opts, y, z) {
    const where = `${this.label}.dispatch`;
    if (y !== void 0 || z !== void 0)
      throw indirectInvalidError(this.label, `indirect cannot be combined with explicit workgroup counts in the same call; the GPU reads the counts from the buffer, so the CPU-side values would be ignored.`, where);
    return resolveIndirect(this.label, where, opts.indirect, "dispatchWorkgroupsIndirect", state.device);
  }
  #preflightAliasing(state) {
    if (!state.storageBindings.length)
      return;
    const buckets = /* @__PURE__ */ new Map();
    for (const binding of state.storageBindings) {
      const bindingState = state.setCore.bindingState(binding.name);
      if (!bindingState)
        continue;
      const buffer = bindingState.underlyingBuffer;
      if (!buffer)
        continue;
      if (!buckets.has(buffer))
        buckets.set(buffer, []);
      buckets.get(buffer).push({ writable: binding.access !== "read" });
    }
    for (const bucket of buckets.values()) {
      if (bucket.length < 2)
        continue;
      if (!bucket.some((entry) => entry.writable))
        continue;
      throw writableStorageAliasingError(`${this.label}.dispatch`);
    }
  }
};
function computeStateRecord(pipeline) {
  const state = computeStates.get(pipeline);
  if (!state)
    throw new TypeError("Invalid Compute instance");
  return state;
}
function computeState(pipeline, operation) {
  const state = computeStateRecord(pipeline);
  if ("disposed" in state)
    throw computeDisposedError(state.label, operation);
  return state;
}
function computeWorkgroupValidation(label, state) {
  const limits = state.device.limits;
  return {
    label,
    entryPoint: state.entryPoint,
    size: state.entry.workgroupSize ? [...state.entry.workgroupSize] : void 0,
    limits: {
      maxComputeWorkgroupSizeX: limits.maxComputeWorkgroupSizeX,
      maxComputeWorkgroupSizeY: limits.maxComputeWorkgroupSizeY,
      maxComputeWorkgroupSizeZ: limits.maxComputeWorkgroupSizeZ,
      maxComputeInvocationsPerWorkgroup: limits.maxComputeInvocationsPerWorkgroup
    }
  };
}
function validateComputeWorkgroup(validation) {
  validateComputeWorkgroupValues(validation.label, validation.entryPoint, validation.size, validation.limits);
}
function validateComputeWorkgroupState(label, state) {
  validateComputeWorkgroupValues(label, state.entryPoint, state.entry.workgroupSize, state.device.limits);
}
function validateComputeWorkgroupValues(label, entryPoint, size, limits) {
  if (!size || !size.every(Number.isFinite))
    return;
  const checks = [
    ["maxComputeWorkgroupSizeX", size[0], limits.maxComputeWorkgroupSizeX],
    ["maxComputeWorkgroupSizeY", size[1], limits.maxComputeWorkgroupSizeY],
    ["maxComputeWorkgroupSizeZ", size[2], limits.maxComputeWorkgroupSizeZ],
    ["maxComputeInvocationsPerWorkgroup", size[0] * size[1] * size[2], limits.maxComputeInvocationsPerWorkgroup]
  ];
  for (const [name, value, limit] of checks)
    if (!Number.isInteger(value) || value < 1 || value > limit) {
      throw new VGPUError2({ code: "VGPU-COMPUTE-WORKGROUP-INVALID", message: `Compute workgroup requires ${value} for ${name}; granted limit is ${limit}.`, where: `${label}.compile`, detail: { label, entry: entryPoint, workgroupSize: [...size], limitName: name, limit }, fix: `Reduce @workgroup_size or request a supported ${name} using init({ requiredLimits: ... }).` });
    }
}
function computeEntryPoint(reflection, label, name) {
  const entry = selectEntryPoint(label, reflection.entryPoints, "compute", name, "compute");
  if (!entry)
    throw unsupportedError(`${label}.compute`, "The compute shader requires a @compute entry point.");
  return entry;
}

// node_modules/vgpu/dist/frame-uniforms.js
var MAX_RETAINED_UNIFORM_PAGES = 256;
var MAX_RETAINED_UNIFORM_BYTES = 16 * 1024 * 1024;
var pools = /* @__PURE__ */ new WeakMap();
var disposed = /* @__PURE__ */ new WeakSet();
var nextPage = 1;
var FrameUniforms = class {
  device;
  #pages = [];
  #latest = /* @__PURE__ */ new Map();
  #released = false;
  constructor(device) {
    this.device = device;
  }
  capture(value, cache) {
    let captured = this.#latest.get(value.owner);
    if (captured?.revision !== value.revision) {
      captured = this.#write(value);
      this.#latest.set(value.owner, captured);
    }
    captured.page.caches.add(cache);
    return captured;
  }
  flush() {
    for (const page of this.#pages)
      this.device.gpu.queue.writeBuffer(page.buffer, 0, page.bytes.buffer, 0, Math.ceil(page.used / 4) * 4);
  }
  release() {
    if (this.#released)
      return;
    this.#released = true;
    const pool = disposed.has(this.device) ? void 0 : pools.get(this.device);
    for (const page of this.#pages) {
      if (pool && pool.pages.length < MAX_RETAINED_UNIFORM_PAGES && pool.bytes + page.bytes.byteLength <= MAX_RETAINED_UNIFORM_BYTES) {
        for (const cache of page.caches)
          cache.evictIdentity(pageIdentity(page), page.taken);
        pool.pages.push(page);
        pool.bytes += page.bytes.byteLength;
      } else
        destroyPage(page);
    }
    this.#pages.length = 0;
    this.#latest.clear();
  }
  #write(value) {
    const alignment = this.device.limits.minUniformBufferOffsetAlignment || 256;
    const size = value.bytes.byteLength;
    let page = this.#pages.at(-1);
    let offset = Math.ceil((page?.used ?? 0) / alignment) * alignment;
    if (!page || offset + size > page.bytes.byteLength) {
      page = this.#take(size);
      this.#pages.push(page);
      offset = 0;
    }
    page.bytes.set(value.bytes, offset);
    page.used = offset + size;
    let range = page.ranges.get(offset);
    if (range?.identity.size !== size) {
      range = { resource: { buffer: page.buffer, offset, size }, identity: { kind: CAPTURE_PAGE_KIND, id: page.id, offset, size } };
      page.ranges.set(offset, range);
    }
    return { revision: value.revision, page, resource: range.resource, identity: range.identity };
  }
  #take(minimum) {
    let pool = pools.get(this.device);
    if (!pool && !disposed.has(this.device))
      pools.set(this.device, pool = { pages: [], bytes: 0 });
    const index = pool?.pages.findIndex((candidate) => candidate.bytes.byteLength >= minimum) ?? -1;
    const page = index >= 0 ? pool.pages.splice(index, 1)[0] : this.#createPage(minimum);
    if (index >= 0)
      pool.bytes -= page.bytes.byteLength;
    page.used = 0;
    page.taken = bindGroupClock();
    return page;
  }
  #createPage(minimum) {
    const size = Math.min(this.device.limits.maxBufferSize, Math.max(65536, Math.ceil(minimum / 4) * 4));
    const buffer = this.device.gpu.createBuffer({ label: "vgpu.frame.uniforms", size, usage: 64 | 8 });
    return { id: nextPage++, buffer, bytes: new Uint8Array(size), used: 0, taken: 0, caches: /* @__PURE__ */ new Set(), ranges: /* @__PURE__ */ new Map() };
  }
};
function pageIdentity(page) {
  return { kind: CAPTURE_PAGE_KIND, id: page.id };
}
function destroyPage(page) {
  for (const cache of page.caches)
    cache.evictIdentity(pageIdentity(page));
  page.caches.clear();
  page.buffer.destroy();
}
function disposeFrameUniforms(device) {
  disposed.add(device);
  for (const page of pools.get(device)?.pages ?? [])
    destroyPage(page);
  pools.delete(device);
}

// node_modules/vgpu/dist/frame.js
function frame(gpu2, cb) {
  return frameRunner(liveKernel(gpu2, "frame")).frame(cb);
}
function frameLoop(gpu2, cb, opts = {}) {
  return frameRunner(liveKernel(gpu2, "frameLoop")).loop(cb, opts);
}
var frameIsOpen;
var frameRunnerToken = serviceToken("frame-runner");
function frameRunner(kernel) {
  return kernel.service(frameRunnerToken, (self) => {
    const state = frameState(self);
    self.own("service", () => disposeFrameUniforms(self.device));
    return new FrameRunner(() => {
      let release = () => {
      };
      const frame2 = new Frame(self.device, void 0, (error) => self.reportError(error), (promise) => {
        void self.trackDelivery(promise);
      }, () => release());
      release = self.own("scheduler", () => frame2.cancel());
      return frame2;
    }, () => state.tick(), (handle) => {
      const releaseScheduler = self.own("scheduler", () => handle.stop());
      const releaseLoss = self.stopOnLoss(() => handle.stop());
      return () => {
        releaseScheduler();
        releaseLoss();
      };
    }, (where) => assertDeviceUsable(self.device, where));
  });
}
var Frame = class {
  device;
  defaultTarget;
  errorSink;
  trackSettled;
  releaseLifecycle;
  /**
   * Resolves after submitted GPU work completes and raw claimed-bind-group
   * validation has been delivered to `gpu.onError`.
   *
   * This is a completion/timing signal only; it never rejects and is not an error
   * channel.
   */
  done = Promise.resolve();
  #encoder;
  #validations = [];
  #computeValidations = [];
  #uniforms;
  #capture = { capture: (value, cache) => (this.#uniforms ??= new FrameUniforms(this.device)).capture(value, cache) };
  /**
   * Everything a pass of this frame attached, as opaque {@link FrameOwner}s: timers and
   * visibilities today, scene view generations later. The frame never learns what they are — it
   * only guarantees each one sees exactly one `frameSubmitted` or `frameAbandoned`.
   */
  #owners = /* @__PURE__ */ new Set();
  /**
   * Owners whose per-frame bookkeeping a failed pass invalidated: their frame is neither finalized
   * nor read back, so a throwing pass callback cannot leave a phantom result. Kept alongside the
   * live set so a later pass re-attaching the same instance in this frame stays dropped too — the
   * failed pass's span/slots are still in that instance's frame bookkeeping.
   */
  #discardedOwners = /* @__PURE__ */ new Set();
  #submitted = false;
  #canceled = false;
  #passActive = false;
  static {
    frameIsOpen = (frame2) => !(#submitted in frame2) || !frame2.#submitted && !frame2.#canceled;
  }
  constructor(device, defaultTarget, errorSink, trackSettled, releaseLifecycle) {
    this.device = device;
    this.defaultTarget = defaultTarget;
    this.errorSink = errorSink;
    this.trackSettled = trackSettled;
    this.releaseLifecycle = releaseLifecycle;
    assertDeviceUsable(device, "Frame.constructor");
    this.#encoder = device.gpu.createCommandEncoder({ label: "vgpu.frame" });
  }
  computePass(options, body2) {
    this.#assertPassAvailable("Frame.computePass");
    const callback = typeof options === "function" ? options : body2;
    if (typeof callback !== "function")
      throw new VGPUError2({ code: "VGPU-COMPUTE-PASS-INVALID", message: "computePass requires a synchronous callback.", where: "Frame.computePass" });
    const label = typeof options === "function" ? "vgpu.computePass" : options.label ?? "vgpu.computePass";
    const encoder = validateOperation(this.device, this.#computeValidations, `${label}.begin`, () => this.#encoder.beginComputePass({ label }));
    this.#passActive = true;
    let open = true;
    const pass2 = {
      dispatch: (pipeline, x, y, z) => {
        if (!open)
          throw new VGPUError2({ code: "VGPU-COMPUTE-PASS-CLOSED", message: "The compute pass callback has ended.", where: `${label}.dispatch` });
        assertDeviceUsable(this.device, `${label}.dispatch`);
        const compute2 = frameComputeOf(pipeline);
        if (!compute2 || compute2.device.gpu !== this.device.gpu)
          throw new VGPUError2({ code: "VGPU-COMPUTE-DEVICE-MISMATCH", message: "Expected a compute pipeline created for this frame's GPU device.", where: `${label}.dispatch` });
        compute2.encode(encoder, x, y, z, this.#computeValidations, this.#capture);
      }
    };
    let failed = false;
    try {
      const returned = callback(pass2);
      if (returned && typeof returned.then === "function") {
        void Promise.resolve(returned).catch(() => void 0);
        throw new VGPUError2({ code: "VGPU-COMPUTE-PASS-ASYNC", message: "computePass callbacks must be synchronous; await preparation before opening the frame.", where: "Frame.computePass" });
      }
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      open = false;
      this.#passActive = false;
      try {
        validateOperation(this.device, this.#computeValidations, `${label}.end`, () => encoder.end());
      } catch (error) {
        if (!failed)
          throw error;
      }
    }
  }
  #assertPassAvailable(where) {
    if (this.#canceled)
      throw frameCanceledError(where);
    if (this.#submitted)
      throw frameAlreadySubmittedError(where);
    assertDeviceUsable(this.device, where);
    if (this.#passActive)
      throw framePassActiveError(where);
  }
  pass(target2, body2) {
    if (this.#canceled)
      throw frameCanceledError("Frame.pass");
    assertDeviceUsable(this.device, "Frame.pass");
    if (this.#passActive)
      throw framePassActiveError("Frame.pass");
    if (this.#submitted && !isSurface(isTarget(target2) ? target2 : target2.target))
      throw frameAlreadySubmittedError("Frame.pass");
    const targetOnly = isTarget(target2);
    const cb = typeof body2 === "function" ? body2 : (p) => p.draw(body2);
    const resolvedTarget = targetOnly ? target2 : target2.target ?? this.defaultTarget;
    if (!resolvedTarget)
      throw targetRequiredError("Frame.pass");
    if (isSurface(resolvedTarget) && this.#submitted)
      throw surfaceNotInFrameError("Frame.pass");
    const clear = targetOnly ? void 0 : target2.clear;
    const preserve = clear === false;
    if (preserve && resolvedTarget.sampleCount === 4)
      throw passPreserveMsaaError();
    const clearDepth = targetOnly ? void 0 : target2.clearDepth;
    if (clearDepth !== void 0) {
      if (typeof clearDepth !== "number" || !(clearDepth >= 0 && clearDepth <= 1))
        throw passClearDepthInvalidError(clearDepth);
      if (preserve)
        throw passPreserveClearDepthError();
      if (!resolvedTarget.depth) {
        throw passClearDepthInvalidError(clearDepth, "but the target has no depth attachment, so clearDepth would have no effect.", "Create the target with depth: true (or a depth format), or drop clearDepth.");
      }
    }
    const clearStencil = targetOnly ? void 0 : target2.clearStencil;
    if (clearStencil !== void 0) {
      if (typeof clearStencil !== "number" || !Number.isInteger(clearStencil) || clearStencil < 0 || clearStencil > 4294967295) {
        throw passClearStencilInvalidError(`received ${String(clearStencil)}; expected an integer in [0, 0xFFFFFFFF] (WebGPU GPUStencilValue).`);
      }
      if (preserve)
        throw passPreserveClearStencilError();
      const depthFormat = resolvedTarget.depth?.format;
      if (!hasStencilAspect(depthFormat))
        throw passClearStencilInvalidError(`received ${String(clearStencil)}, but the target's depth format ${depthFormat ? `"${depthFormat}"` : "(none)"} has no stencil aspect, so clearStencil would have no effect.`);
    }
    const depthReadOnly = targetOnly ? void 0 : target2.depthReadOnly;
    if (depthReadOnly !== void 0 && typeof depthReadOnly !== "boolean") {
      throw passDepthReadOnlyError(`received ${previewValue(depthReadOnly)}; expected a boolean.`, "Pass depthReadOnly: true to open the pass with a read-only depth attachment, or omit it.");
    }
    if (depthReadOnly) {
      if (!resolvedTarget.depth)
        throw passDepthReadOnlyError("is set, but the target has no depth attachment, so there is nothing to make read-only.", "Create the target with depth: true (or a depth format), or drop depthReadOnly.");
      if (resolvedTarget.sampleCount === 4)
        throw passDepthReadOnlyMsaaError();
      if (clearDepth !== void 0)
        throw passDepthReadOnlyError("cannot be combined with clearDepth; a read-only depth aspect omits its load/store ops and is never cleared.", "Remove clearDepth, or drop depthReadOnly.");
      if (clearStencil !== void 0)
        throw passDepthReadOnlyError("cannot be combined with clearStencil; a read-only stencil aspect omits its load/store ops and is never cleared.", "Remove clearStencil, or drop depthReadOnly.");
    }
    const viewport = targetOnly ? void 0 : validatedViewport(target2.viewport, this.device.gpu.limits, resolvedTarget.size);
    const scissor = targetOnly ? void 0 : validatedScissor(target2.scissor, resolvedTarget.size);
    const attached = [];
    let encoder;
    try {
      const timer2 = targetOnly || target2.timer === void 0 ? void 0 : this.#attach(target2.timer, resolvedTarget, attached, timerAttachmentInvalidError);
      const visibility2 = targetOnly || target2.visibility === void 0 ? void 0 : this.#attach(target2.visibility, resolvedTarget, attached, visibilityAttachmentInvalidError);
      const occlusion = visibility2?.occlusion;
      let descriptor = resolvedTarget.renderPassDescriptor({ clear: clear === void 0 || clear === true || clear === false ? resolvedTarget.clearColor ?? BUILT_IN_CLEAR_COLOR : clear, preserve, clearDepth, clearStencil, depthReadOnly });
      if (timer2?.timestampWrites)
        descriptor = { ...descriptor, timestampWrites: timer2.timestampWrites };
      if (occlusion)
        descriptor = { ...descriptor, occlusionQuerySet: occlusion.querySet };
      encoder = this.#encoder.beginRenderPass(descriptor);
      if (viewport)
        encoder.setViewport(viewport.x, viewport.y, viewport.width, viewport.height, viewport.minDepth, viewport.maxDepth);
      if (scissor)
        encoder.setScissorRect(scissor[0], scissor[1], scissor[2], scissor[3]);
      this.#passActive = true;
      try {
        cb(new FramePass(encoder, resolvedTarget, this.#validations, depthReadOnly === true, occlusion, this, (where) => {
          assertDeviceUsable(this.device, where);
          if (this.#canceled)
            throw frameCanceledError(where);
          if (!this.#passActive)
            throw framePassActiveError(where);
        }, this.#capture));
      } finally {
        this.#passActive = false;
      }
    } catch (error) {
      this.#discardOwners(attached);
      discardClaimedGroupValidationResults(this.#validations);
      this.#validations.length = 0;
      discardClaimedGroupValidationScopes(this.device);
      try {
        encoder?.end();
      } catch {
      }
      throw error;
    }
    endRenderPassWithClaimValidation(this.device, encoder, this.#validations);
  }
  submit() {
    if (this.#submitted || this.#canceled)
      return;
    assertDeviceUsable(this.device, "Frame.submit");
    if (this.#passActive)
      throw framePassActiveError("Frame.submit");
    this.#submitted = true;
    this.releaseLifecycle?.();
    try {
      for (const owner of this.#liveOwners())
        owner.finalizeFrame(this, this.#encoder);
    } catch (error) {
      this.#uniforms?.release();
      this.#abandonOwners(this.#frameOwners());
      throw error;
    }
    try {
      this.#uniforms?.flush();
    } catch (error) {
      this.#uniforms?.release();
      this.#abandonOwners(this.#frameOwners());
      throw error;
    }
    let commandBuffer;
    const finishContext = this.#validations[0]?.context;
    if (finishContext)
      pushClaimedGroupValidationScope(this.device, finishContext);
    try {
      commandBuffer = this.#computeValidations.length ? validateOperation(this.device, this.#computeValidations, "Frame.finish", () => this.#encoder.finish()) : this.#encoder.finish();
    } catch (error) {
      this.#abandonOwners(this.#frameOwners());
      const result = finishContext ? popLastClaimedGroupValidationScope(this.device) : void 0;
      discardClaimedGroupValidationResults(this.#validations);
      if (result)
        discardClaimedGroupValidationResults([result]);
      const context = result?.context ?? finishContext;
      if (!context) {
        this.#uniforms?.release();
        throw error;
      }
      this.done = this.#trackDone(this.#deliverValidationError(context.label, context.group, error));
      return;
    }
    if (finishContext) {
      const result = popLastClaimedGroupValidationScope(this.device);
      if (result)
        this.#validations[0] = this.#validations[0] ? preferClaimedGroupValidationResult(result, this.#validations[0]) : result;
    }
    const submitContext = this.#validations[0]?.context;
    if (submitContext)
      pushClaimedGroupValidationScope(this.device, submitContext);
    try {
      if (this.#computeValidations.length)
        validateOperation(this.device, this.#computeValidations, "Frame.submit", () => this.device.gpu.queue.submit([commandBuffer]));
      else
        this.device.gpu.queue.submit([commandBuffer]);
    } catch (error) {
      this.#abandonOwners(this.#frameOwners());
      const result = submitContext ? popLastClaimedGroupValidationScope(this.device) : void 0;
      discardClaimedGroupValidationResults(this.#validations);
      if (result)
        discardClaimedGroupValidationResults([result]);
      const context = result?.context ?? submitContext;
      if (!context) {
        this.#uniforms?.release();
        throw error;
      }
      this.done = this.#trackDone(this.#deliverValidationError(context.label, context.group, error));
      return;
    }
    if (submitContext) {
      const result = popLastClaimedGroupValidationScope(this.device);
      if (result)
        this.#validations[0] = this.#validations[0] ? preferClaimedGroupValidationResult(result, this.#validations[0]) : result;
    }
    for (const owner of this.#liveOwners())
      owner.frameSubmitted(this);
    this.#abandonOwners(this.#discardedOwners);
    this.done = this.#trackDone(Promise.all([claimedGroupValidationDone(this.device, this.#validations, { errorSink: this.errorSink }), deliverOperations(this.#computeValidations, this.errorSink ?? ((error) => console.error(error)))]).then(() => void 0));
  }
  /**
   * Discards the frame without submitting it: the command encoder is dropped (nothing this frame
   * encoded ever runs) and every telemetry instance it attached releases the retain it took on its
   * query ring, so a `timer(gpu)` / `visibility(gpu)` can be disposed for good without waiting for
   * `gpu.dispose()`. This is the explicit way out of the leak a manual `frame(gpu)` would otherwise
   * hold: a frame is never assumed abandoned, because an old frame can still be submitted.
   *
   * Idempotent, like `submit()`: cancelling twice is a no-op, and `submit()` after `cancel()` does
   * nothing. Cancelling a frame that was already submitted throws `VGPU-FRAME-SUBMITTED` — its work
   * is on the queue and cannot be taken back, so silently accepting the call would hide a real
   * lifecycle bug.
   */
  cancel() {
    if (this.#canceled)
      return;
    if (this.#submitted)
      throw frameAlreadySubmittedError("Frame.cancel");
    if (this.#passActive)
      throw framePassActiveError("Frame.cancel");
    this.#canceled = true;
    this.#uniforms?.release();
    this.#computeValidations.length = 0;
    this.releaseLifecycle?.();
    this.#abandonOwners(this.#frameOwners());
    this.#owners.clear();
    this.#discardedOwners.clear();
    discardClaimedGroupValidationResults(this.#validations);
    this.#validations.length = 0;
  }
  /**
   * Ends the frame for telemetry instances that will never see a real frameSubmitted: a pass whose
   * callback threw, a frame whose finish/submit failed, or a canceled frame. Each one took a retain
   * on its query ring when it was attached to a pass descriptor (so a mid-frame dispose() cannot
   * destroy a set the frame still points at); without the matching release, a dispose() after the
   * failure leaves the ring alive forever. frameAbandoned() drops the instance's pending encoded
   * state as it releases: a resolve that never reached the queue must not be decoded — its staging
   * buffer holds stale bytes, which would surface as a phantom duration or a phantom "hidden".
   */
  #abandonOwners(owners) {
    for (const owner of [...owners])
      owner.frameAbandoned(this);
  }
  /** Every owner this frame attached, discarded ones included. */
  #frameOwners() {
    return [...this.#owners, ...this.#discardedOwners];
  }
  /** Moves owners out of this frame's live set: they are neither finalized nor read back. */
  #discardOwners(owners) {
    for (const owner of [...owners]) {
      this.#owners.delete(owner);
      this.#discardedOwners.add(owner);
    }
  }
  #liveOwners() {
    return [...this.#owners].filter((owner) => !this.#discardedOwners.has(owner));
  }
  /**
   * Attaches one `FramePassOptions` telemetry value to this pass through the nominal attachment
   * protocol, so the frame never learns whether it is a timer span, a visibility or a future
   * scene-view generation: it only records the owner it must settle exactly once.
   */
  #attach(value, target2, attached, invalid) {
    const attachment = framePassAttachmentOf(value);
    if (!attachment)
      throw invalid(value);
    let result;
    try {
      result = attachment[FRAME_PASS_ATTACHMENT]({ frame: this, device: this.device, target: target2 });
    } catch (error) {
      this.#discardOwners(this.#owners);
      throw error;
    }
    this.#owners.add(result.owner);
    attached.push(result.owner);
    return result;
  }
  async #deliverValidationError(label, group, cause) {
    await submittedWorkDone(this.device);
    assertDeviceUsable(this.device, "Frame.validation");
    const error = claimedGroupNativeValidationError(label, group, cause);
    if (this.errorSink)
      await this.errorSink(error);
    else
      console.error(error);
  }
  #trackDone(promise) {
    const done = promise.catch((cause) => {
      const error = cause instanceof VGPUError2 ? cause : new VGPUError2({ code: "VGPU-FRAME-COMPLETION", message: "GPU frame completion failed.", where: "Frame.done", cause });
      return this.errorSink ? this.errorSink(error) : console.error(error);
    }).finally(() => this.#uniforms?.release());
    this.trackSettled?.(done);
    return done;
  }
};
var FramePass = class {
  encoder;
  target;
  validations;
  depthReadOnly;
  occlusionSource;
  frame;
  assertFrameOpen;
  capture;
  #occlusionActive = false;
  constructor(encoder, target2, validations2, depthReadOnly = false, occlusionSource, frame2, assertFrameOpen, capture) {
    this.encoder = encoder;
    this.target = target2;
    this.validations = validations2;
    this.depthReadOnly = depthReadOnly;
    this.occlusionSource = occlusionSource;
    this.frame = frame2;
    this.assertFrameOpen = assertFrameOpen;
    this.capture = capture;
  }
  draw(drawable, opts = {}) {
    this.assertFrameOpen?.("FramePass.draw");
    const encodable = frameDrawable(drawable);
    if (this.depthReadOnly)
      assertDrawableAllowedInReadOnlyPass(encodable, this.target);
    encodable.encode(this.encoder, this.target, opts, (result) => this.validations.push(result), this.capture);
  }
  /**
   * Wraps one or more draws in begin/endOcclusionQuery. The body ALWAYS executes; condition your
   * real draws on `q.hidden` outside.
   */
  occlusion(query, body2) {
    this.assertFrameOpen?.("FramePass.occlusion");
    if (!this.occlusionSource)
      throw queryNoVisibilityError();
    if (this.#occlusionActive)
      throw queryNestedError();
    const index = this.occlusionSource.beginQuery(query, this.frame);
    this.encoder.beginOcclusionQuery(index);
    this.#occlusionActive = true;
    try {
      if (typeof body2 === "function")
        body2();
      else
        this.draw(body2);
    } finally {
      this.#occlusionActive = false;
      this.encoder.endOcclusionQuery();
    }
  }
  bundles(...bundles) {
    this.assertFrameOpen?.("FramePass.bundles");
    if (this.depthReadOnly)
      throw passDepthReadOnlyError("pass cannot replay bundles: bundle records bundles with writable depth/stencil, and WebGPU only executes read-only-recorded bundles in a read-only pass.", "Encode the draws directly with pass.draw(...) inside the depthReadOnly pass.", "FramePass.bundles");
    const recorded = bundles.map((entry) => frameBundleOf(entry) ?? invalidBundle());
    for (const entry of recorded)
      entry.assertReplayable(this.target);
    this.encoder.executeBundles(recorded.map((entry) => entry.gpu));
  }
};
function assertDrawableAllowedInReadOnlyPass(drawable, target2) {
  if (drawable.writesDepth()) {
    throw passDepthReadOnlyError(`pass cannot encode draw '${drawable.label}': its depth state writes depth (the default is write: true). Give the draw depth: { write: false } (or depth: false to disable depth testing).`, "Use depth: { write: false } on the draw, or open the pass without depthReadOnly.", "FramePass.draw");
  }
  if (hasStencilAspect(target2.depth?.format)) {
    const ops = drawable.stencilWritingOps();
    if (ops.length) {
      throw passDepthReadOnlyError(`pass cannot encode draw '${drawable.label}': its stencil ops can write (${ops.join(", ")}), and the pass's stencil aspect is read-only too.`, `Use "keep" for those ops or stencil writeMask: 0, or open the pass without depthReadOnly.`, "FramePass.draw");
    }
  }
}
function frameDrawable(drawable) {
  const encodable = frameDrawableOf(drawable);
  if (!encodable)
    throw new TypeError("Invalid Effect instance: pass.draw() expects a Draw or an Effect created by this library.");
  return encodable;
}
function invalidBundle() {
  throw new VGPUError2({ code: "VGPU-R3-BUNDLE-INVALID", message: "p.bundles() expected bundles created by bundle(gpu, { target }, cb).", where: "FramePass.bundles" });
}
function timerAttachmentInvalidError(value) {
  return timerInvalidError(`FramePassOptions.timer received ${previewValue(value)}; expected a TimerSpan from timer.span(name).`, `Create const passTimer = timer(gpu) once, then pass passTimer.span("name") per pass.`, "Frame.pass");
}
function visibilityAttachmentInvalidError(value) {
  return visibilityInvalidError(`FramePassOptions.visibility received ${previewValue(value)}; expected a Visibility from visibility(gpu).`, "Create const vis = visibility(gpu) once, then pass { target, visibility: vis } per pass.", "Frame.pass");
}
function validatedViewport(viewport, limits, targetSize) {
  if (viewport === void 0)
    return void 0;
  if (typeof viewport !== "object" || viewport === null || Array.isArray(viewport))
    throw passViewportInvalidError(`received ${previewValue(viewport)}; expected { x?, y?, width, height, minDepth?, maxDepth? }.`);
  const { x = 0, y = 0, width, height, minDepth = 0, maxDepth = 1 } = viewport;
  for (const [name, value] of [["x", x], ["y", y], ["width", width], ["height", height], ["minDepth", minDepth], ["maxDepth", maxDepth]]) {
    if (typeof value !== "number" || !Number.isFinite(value))
      throw passViewportInvalidError(`${name} received ${previewValue(value)}; expected a finite number.`);
  }
  const max = limits.maxTextureDimension2D;
  const maxViewportRange = max * 2;
  const sizeNote = `target is ${targetSize[0]}x${targetSize[1]}px, device maxTextureDimension2D is ${max}`;
  if (!(width >= 0 && width <= max))
    throw passViewportInvalidError(`width ${width} is outside [0, ${max}] (${sizeNote}).`);
  if (!(height >= 0 && height <= max))
    throw passViewportInvalidError(`height ${height} is outside [0, ${max}] (${sizeNote}).`);
  if (!(x >= -maxViewportRange && x + width <= maxViewportRange - 1))
    throw passViewportInvalidError(`x ${x} with width ${width} is outside [${-maxViewportRange}, ${maxViewportRange - 1}] (${sizeNote}).`);
  if (!(y >= -maxViewportRange && y + height <= maxViewportRange - 1))
    throw passViewportInvalidError(`y ${y} with height ${height} is outside [${-maxViewportRange}, ${maxViewportRange - 1}] (${sizeNote}).`);
  if (!(minDepth >= 0 && minDepth <= 1))
    throw passViewportInvalidError(`minDepth ${minDepth} is outside [0, 1].`);
  if (!(maxDepth >= 0 && maxDepth <= 1))
    throw passViewportInvalidError(`maxDepth ${maxDepth} is outside [0, 1].`);
  if (!(minDepth <= maxDepth))
    throw passViewportInvalidError(`minDepth ${minDepth} exceeds maxDepth ${maxDepth}.`);
  return { x, y, width, height, minDepth, maxDepth };
}
function validatedScissor(scissor, targetSize) {
  if (scissor === void 0)
    return void 0;
  if (!Array.isArray(scissor) || scissor.length !== 4)
    throw passScissorInvalidError(`received ${previewValue(scissor)}; expected [x, y, width, height].`);
  const [x, y, width, height] = scissor;
  for (const [name, value] of [["x", x], ["y", y], ["width", width], ["height", height]]) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
      throw passScissorInvalidError(`${name} received ${previewValue(value)}; expected a non-negative integer.`);
  }
  const [targetWidth, targetHeight] = targetSize;
  if (x + width > targetWidth || y + height > targetHeight) {
    throw passScissorInvalidError(`[${x}, ${y}, ${width}, ${height}] exceeds the target's current size ${targetWidth}x${targetHeight}px (x + width <= ${targetWidth}, y + height <= ${targetHeight}).`);
  }
  return [x, y, width, height];
}
function previewValue(value) {
  if (typeof value === "string")
    return `'${value}'`;
  if (Array.isArray(value))
    return `[${value.map((entry) => previewValue(entry)).join(", ")}]`;
  if (typeof value === "object" && value !== null)
    return "an object";
  return String(value);
}
function isThenable(value) {
  return value !== null && (typeof value === "object" || typeof value === "function") && typeof value.then === "function";
}
var FrameRunner = class {
  createFrame;
  advance;
  trackLoop;
  assertActive;
  #running = false;
  /**
   * @param trackLoop Lifecycle hook for the owning gpu: called with each started loop handle and
   * returns the untrack function the handle runs when it stops on its own, so `gpu.dispose()` can
   * stop the loops still running without holding on to the ones already stopped.
   */
  constructor(createFrame, advance, trackLoop, assertActive) {
    this.createFrame = createFrame;
    this.advance = advance;
    this.trackLoop = trackLoop;
    this.assertActive = assertActive;
  }
  frame(cb) {
    return this.#runFrame(cb, "frame");
  }
  #runFrame(cb, where) {
    if (this.#running || isSurfaceResizeCallbackActive())
      throw frameReentrantError();
    this.assertActive?.(where);
    this.#running = true;
    enterFrame();
    try {
      this.advance();
      const frame2 = this.createFrame();
      if (cb) {
        try {
          const returned = cb(frame2);
          if (isThenable(returned)) {
            void Promise.resolve(returned).catch(() => void 0);
            throw asyncFrameCallbackError(where);
          }
        } catch (error) {
          if (frameIsOpen(frame2)) {
            try {
              frame2.cancel();
            } catch {
            }
          }
          throw error;
        }
        frame2.submit();
      }
      return frame2;
    } finally {
      leaveFrame();
      this.#running = false;
    }
  }
  loop(cb, opts = {}) {
    let stopped = false;
    const request = globalThis.requestAnimationFrame ?? ((fn) => setTimeout(() => fn(performance.now()), 16));
    const cancel = globalThis.cancelAnimationFrame ?? ((id2) => clearTimeout(id2));
    const minIntervalMs = opts.fps && opts.fps > 0 ? 1e3 / opts.fps : 0;
    let lastFrameMs;
    let id = 0;
    let untrack;
    const stop = () => {
      stopped = true;
      cancel(id);
      untrack?.();
      untrack = void 0;
    };
    const tick = (timestamp) => {
      if (stopped)
        return;
      if (shouldRunFrame(timestamp, lastFrameMs, minIntervalMs)) {
        lastFrameMs = timestamp;
        try {
          this.#runFrame(cb, "frameLoop");
        } catch (error) {
          stop();
          throw error;
        }
      }
      if (!stopped)
        id = request(tick);
    };
    id = request(tick);
    const handle = { stop };
    untrack = this.trackLoop?.(handle);
    return handle;
  }
};
var FRAME_INTERVAL_SLACK_MS = 1;
function shouldRunFrame(timestamp, lastFrameMs, minIntervalMs) {
  if (lastFrameMs === void 0)
    return true;
  if (minIntervalMs <= 0)
    return true;
  return timestamp - lastFrameMs >= minIntervalMs - FRAME_INTERVAL_SLACK_MS;
}

// node_modules/vgpu/dist/target-offscreen.js
function destroyTextures2(textures) {
  const errors = [];
  for (const texture3 of textures) {
    try {
      texture3.destroy();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length)
    throw errors[0];
}
function target(gpu2, opts) {
  return new OffscreenTarget(liveKernel(gpu2, "target").device, opts);
}
var OffscreenTarget = class {
  device;
  resourceIdentity = createResourceIdentity("render-target");
  #destroySignal = new DestroySignal();
  #texturesRecreatedCallbacks = /* @__PURE__ */ new Set();
  #currentSize;
  #attachments;
  #clearColor;
  #destroyed = false;
  #replacing = false;
  options;
  constructor(device, options) {
    this.device = device;
    validateTargetOptions(options, device);
    this.options = Object.freeze({
      ...options,
      size: Object.freeze([...options.size]),
      ...options.colors ? { colors: Object.freeze(options.colors.map((color) => Object.freeze({ ...color }))) } : {}
    });
    this.#clearColor = options.clearColor === void 0 ? BUILT_IN_CLEAR_COLOR : validateClearColor(options.clearColor, "target.clearColor");
    this.#currentSize = this.options.size;
    this.#attachments = this.#allocateTextures(this.#currentSize);
  }
  get gpu() {
    return this.color.gpu;
  }
  get size() {
    return this.#currentSize;
  }
  get texelSize() {
    return [1 / this.#currentSize[0], 1 / this.#currentSize[1]];
  }
  /** Resolved, sampleable color texture. For MSAA targets, render passes resolve into this texture. */
  get color() {
    return this.#attachments.colors[0];
  }
  /** Resolved, sampleable color textures. For MSAA targets, render passes resolve into these textures. */
  get colors() {
    return this.#attachments.colors;
  }
  get depth() {
    return this.#attachments.depth;
  }
  get format() {
    return colorSpecsFor(this.options)[0]?.format ?? "rgba8unorm";
  }
  /** Default clear color of this target; passes that clear without naming a color use it. */
  get clearColor() {
    return copyClearColor(this.#clearColor);
  }
  set clearColor(value) {
    this.#clearColor = validateClearColor(value, "target.clearColor");
  }
  get sampleCount() {
    return sampleCountFor(this.options);
  }
  resize(size) {
    this.#assertAlive("Target.resize");
    if (this.#replacing)
      throw new VGPUError2({ code: "VGPU-TARGET-RESIZE-REENTRANT", message: "Cannot resize a target from its replacement callbacks.", where: "Target.resize" });
    validateTargetOptions({ ...this.options, size }, this.device);
    if (sameSize(this.#currentSize, size))
      return;
    this.#replacing = true;
    try {
      const nextSize = Object.freeze([...size]);
      const next = this.#allocateTextures(nextSize);
      const previous = this.#attachments;
      this.#currentSize = nextSize;
      this.#attachments = next;
      try {
        this.#emitTexturesRecreated();
      } finally {
        destroyTextures2(previous.all);
      }
    } finally {
      this.#replacing = false;
    }
  }
  onDestroy(cb) {
    return this.#destroySignal.onDestroy(this, cb);
  }
  onTexturesRecreated(cb) {
    this.#assertAlive("Target.onTexturesRecreated");
    this.#texturesRecreatedCallbacks.add(cb);
    return () => {
      this.#texturesRecreatedCallbacks.delete(cb);
    };
  }
  destroy() {
    if (this.#destroyed)
      return;
    this.#destroyed = true;
    try {
      this.#destroySignal.emit(this);
    } finally {
      this.#texturesRecreatedCallbacks.clear();
      destroyTextures2(this.#attachments.all);
    }
  }
  renderPassDescriptor(opts = {}) {
    this.#assertAlive("Target.renderPassDescriptor");
    const { clear = [0, 0, 0, 1], preserve, clearDepth, clearStencil, depthReadOnly } = opts;
    return {
      colorAttachments: this.colors.map((resolved, index) => colorAttachment(resolved, this.#attachments.msaaColors?.[index], clear, preserve)),
      depthStencilAttachment: this.depth ? depthAttachment(this.depth, preserve, clearDepth, clearStencil, depthReadOnly) : void 0
    };
  }
  #assertAlive(where) {
    if (this.#destroyed)
      throw new VGPUError2({ code: "VGPU-TARGET-DESTROYED", message: `Target '${this.options.label ?? "target"}' is destroyed.`, where, fix: "Create a new target; destroyed targets cannot be resized or rendered." });
    assertDeviceUsable(this.device, where);
  }
  #emitTexturesRecreated() {
    const errors = [];
    for (const cb of [...this.#texturesRecreatedCallbacks]) {
      try {
        cb();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw errors[0];
  }
  #allocateTextures(size) {
    const allocated = [];
    const create = (opts) => {
      const texture3 = this.device.createTexture(opts);
      allocated.push(texture3);
      return texture3;
    };
    try {
      const colors = this.#createResolvedColors(size, create);
      const msaaColors = this.sampleCount === 4 ? this.#createMsaaColors(size, create) : void 0;
      const depth = this.#createDepth(size, create);
      return { colors: Object.freeze(colors), msaaColors: msaaColors && Object.freeze(msaaColors), depth, all: allocated };
    } catch (error) {
      try {
        destroyTextures2(allocated);
      } catch {
      }
      throw error;
    }
  }
  #createResolvedColors(size, create) {
    return colorSpecsFor(this.options).map((spec, index) => create({
      kind: "2d",
      size,
      format: spec.format,
      usage: ["render_attachment", "texture_binding", "copy_src"],
      sampleCount: 1,
      label: this.options.label ? `${this.options.label}.color${index}.resolve` : void 0
    }));
  }
  #createMsaaColors(size, create) {
    return colorSpecsFor(this.options).map((spec, index) => create({
      kind: "2d",
      size,
      format: spec.format,
      usage: ["render_attachment"],
      sampleCount: 4,
      label: this.options.label ? `${this.options.label}.color${index}` : void 0
    }));
  }
  #createDepth(size, create) {
    const format = depthFormatFor(this.options);
    return format ? create({
      kind: "2d",
      size,
      format,
      // texture_binding lets later passes read the depth (fog, occlusion, SSAO) without a copy.
      usage: ["render_attachment", "texture_binding"],
      sampleCount: this.sampleCount,
      label: this.options.label ? `${this.options.label}.depth` : void 0
    }) : void 0;
  }
};

// node_modules/vgpu/dist/storage.js
function storage2(gpu2, bytes2, access = "read-write") {
  const kernel = liveKernel(gpu2, "storage");
  const opts = typeof access === "string" ? { access } : access;
  const buffer = createStorageBuffer(kernel.device, bytes2, opts.access ?? "read-write", void 0, opts.indirect ?? false);
  return ownResource(kernel, buffer, (owned) => owned.destroy(), (cb) => {
    buffer.onDestroy(cb);
  });
}
var RingStorageBuffer = class _RingStorageBuffer {
  size;
  access;
  buffer;
  constructor(buffer, access) {
    this.buffer = buffer;
    this.access = access;
    this.size = buffer.options.size;
  }
  static create(device, bytes2, access, label, indirect = false) {
    const usage = indirect ? ["storage", "copy_dst", "copy_src", "indirect"] : ["storage", "copy_dst", "copy_src"];
    const buffer = device.createBuffer({
      size: bytes2,
      usage,
      label
    });
    return new _RingStorageBuffer(buffer, access);
  }
  read() {
    return this.buffer.read(this.size);
  }
  write(data, offset = 0) {
    this.buffer.write(asWriteData(data), offset);
  }
  get gpu() {
    return this.buffer.gpu;
  }
  get resourceIdentity() {
    return this.buffer.resourceIdentity;
  }
  onDestroy(cb) {
    return this.buffer.onDestroy(cb);
  }
  /** Frees the GPU allocation. Idempotent; bind groups holding it are invalidated through the buffer's destroy signal. */
  destroy() {
    this.buffer.destroy();
  }
};
function createStorageBuffer(device, bytes2, access, label, indirect = false) {
  return RingStorageBuffer.create(device, bytes2, access, label, indirect);
}
function asWriteData(data) {
  if (data instanceof ArrayBuffer)
    return data;
  if (ArrayBuffer.isView(data))
    return data;
  throw new TypeError("StorageBuffer.write() requires ArrayBuffer or ArrayBufferView.");
}

// node_modules/vgpu/dist/ping-pong.js
function pingPong(gpu2, width, height, opts = {}) {
  const kernel = liveKernel(gpu2, "pingPong");
  return createPingPongTargets(kernel.device, width, height, opts, (target2) => ownTarget(kernel, target2));
}
function pingPongStorage(gpu2, bytes2) {
  const kernel = liveKernel(gpu2, "pingPongStorage");
  return createPingPongStorage(kernel.device, bytes2, "read-write", (buffer) => ownBuffer(kernel, buffer));
}
function ownTarget(kernel, target2) {
  return ownResource(kernel, target2, (owned) => owned.destroy(), (cb) => {
    target2.onDestroy(cb);
  });
}
function ownBuffer(kernel, buffer) {
  return ownResource(kernel, buffer, (owned) => owned.destroy(), (cb) => {
    buffer.onDestroy(cb);
  });
}
function createPingPongTargets(device, width, height, opts = {}, own = identity) {
  const size = [clampDimension(width), clampDimension(height)];
  const baseOptions = { ...opts, size };
  const ping = own(new OffscreenTarget(device, labelOption(baseOptions, opts.label, "ping")));
  try {
    const pong = own(new OffscreenTarget(device, labelOption(baseOptions, opts.label, "pong")));
    return new TargetPingPong([ping, pong]);
  } catch (error) {
    try {
      ping.destroy();
    } catch {
    }
    throw error;
  }
}
function createPingPongStorage(device, bytes2, access = "read-write", own = identity) {
  const ping = own(createStorageBuffer(device, bytes2, access, void 0));
  const pong = own(createStorageBuffer(device, bytes2, access, void 0));
  return new StoragePingPong([ping, pong]);
}
function identity(value) {
  return value;
}
var TargetPingPong = class {
  halves;
  #parity = 0;
  constructor(halves) {
    this.halves = halves;
  }
  get read() {
    return this.halves[this.#parity];
  }
  get write() {
    return this.halves[this.#parity ^ 1];
  }
  swap() {
    this.#parity ^= 1;
  }
};
var StoragePingPong = class {
  halves;
  #parity = 0;
  constructor(halves) {
    this.halves = halves;
  }
  get read() {
    return this.halves[this.#parity];
  }
  get write() {
    return this.halves[this.#parity ^ 1];
  }
  swap() {
    this.#parity ^= 1;
  }
};
function clampDimension(value) {
  return Math.max(1, Math.floor(value));
}
function labelOption(opts, label, suffix) {
  if (!label)
    return opts;
  return { ...opts, label: `${label}.${suffix}` };
}

// node_modules/vgpu/dist/texture.js
function texture2(gpu2, opts) {
  const kernel = liveKernel(gpu2, "texture");
  const created = kernel.device.createTexture(opts);
  return ownResource(kernel, created, (owned) => owned.destroy(), (cb) => {
    created.onDestroy(cb);
  });
}

// node_modules/vgpu/dist/query-ring.js
var QUERY_RESULT_BYTES = 8;
var MAP_READ = globalThis.GPUMapMode?.READ ?? 1;
function createQueryRing(device, options) {
  return new InternalQueryRing(device, options);
}
var InternalQueryRing = class {
  querySet;
  capacity;
  #label;
  #resolve;
  #stagings;
  #trackSettled;
  #errorSink;
  #cursor = 0;
  #nextSeq = 0;
  #appliedSeq = -1;
  #pendingEncode;
  #inFlight = 0;
  /** Frames that bound querySet into a pass descriptor and have not been submitted/abandoned yet. */
  #retained = 0;
  #disposed = false;
  #destroyed = false;
  constructor(device, options) {
    this.capacity = options.capacity;
    const label = options.label ?? "vgpu.query-ring";
    this.#label = label;
    const byteSize = options.capacity * QUERY_RESULT_BYTES;
    this.querySet = device.gpu.createQuerySet({ type: options.type, count: options.capacity, label });
    this.#resolve = device.createBuffer({ size: byteSize, usage: ["query_resolve", "copy_src"], label: `${label}.resolve` });
    this.#stagings = Array.from({ length: options.depth ?? 3 }, (_, index) => ({
      buffer: device.createBuffer({ size: byteSize, usage: ["map_read", "copy_dst"], label: `${label}.staging${index}` }),
      mapPending: false,
      retired: false
    }));
    this.#trackSettled = options.trackSettled;
    this.#errorSink = options.errorSink;
  }
  encodeResolve(encoder, usedCount) {
    this.#pendingEncode = void 0;
    if (this.#disposed || usedCount <= 0)
      return false;
    const staging = this.#claimStaging();
    if (!staging)
      return false;
    const count = Math.min(usedCount, this.capacity);
    encoder.resolveQuerySet(this.querySet, 0, count, this.#resolve.gpu, 0);
    encoder.copyBufferToBuffer(this.#resolve.gpu, 0, staging.buffer.gpu, 0, count * QUERY_RESULT_BYTES);
    this.#pendingEncode = { staging, usedCount: count, seq: this.#nextSeq };
    this.#nextSeq += 1;
    this.#cursor += 1;
    return true;
  }
  onSubmitted(apply) {
    const pending = this.#pendingEncode;
    this.#pendingEncode = void 0;
    if (!pending)
      return;
    pending.staging.mapPending = true;
    this.#inFlight += 1;
    const readback = pending.staging.buffer.gpu.mapAsync(MAP_READ).then(() => {
      const values = this.#decodeMapped(pending);
      if (pending.seq <= this.#appliedSeq)
        return;
      this.#appliedSeq = pending.seq;
      apply(values);
    }).catch((cause) => {
      this.#reportDroppedReadback(cause);
    }).finally(() => {
      pending.staging.mapPending = false;
      this.#inFlight -= 1;
      this.#destroyWhenIdle();
    });
    this.#trackSettled?.(readback);
  }
  /**
   * Next staging buffer in rotation, skipping retired slots. Undefined means "drop this resolve":
   * the slot is still map-pending (readbacks lag the ring depth) or every slot is retired.
   */
  #claimStaging() {
    for (let checked = 0; checked < this.#stagings.length; checked += 1) {
      const slot = this.#stagings[this.#cursor % this.#stagings.length];
      if (!slot.retired)
        return slot.mapPending ? void 0 : slot;
      this.#cursor += 1;
    }
    return void 0;
  }
  /**
   * Copies the mapped range out and unmaps, keeping the slot reusable. A failure here (a lost device
   * mid-map) still unmaps best-effort; if that fails too the buffer may stay mapped forever, so the
   * slot is retired instead of being handed back to encodeResolve. Throws so the readback is dropped
   * and reported like any other failure.
   */
  #decodeMapped(pending) {
    let values;
    try {
      values = new BigUint64Array(pending.staging.buffer.gpu.getMappedRange().slice(0, pending.usedCount * QUERY_RESULT_BYTES));
    } catch (error) {
      this.#unmapOrRetire(pending.staging);
      throw error;
    }
    try {
      pending.staging.buffer.gpu.unmap();
    } catch (error) {
      pending.staging.retired = true;
      throw error;
    }
    return values;
  }
  #unmapOrRetire(staging) {
    try {
      staging.buffer.gpu.unmap();
    } catch {
      staging.retired = true;
    }
  }
  retain() {
    this.#retained += 1;
  }
  release() {
    if (this.#retained > 0)
      this.#retained -= 1;
    this.#destroyWhenIdle();
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#pendingEncode = void 0;
    this.#destroyWhenIdle();
  }
  /** Destroys once disposed and idle: no in-flight map and no frame still referencing the query set. */
  #destroyWhenIdle() {
    if (!this.#disposed || this.#destroyed || this.#inFlight > 0 || this.#retained > 0)
      return;
    this.#destroyed = true;
    this.querySet.destroy();
    this.#resolve.dispose();
    for (const staging of this.#stagings)
      staging.buffer.dispose();
  }
  #reportDroppedReadback(cause) {
    const error = queryReadbackError(this.#label, cause);
    const sink = this.#errorSink;
    if (!sink) {
      console.error(error);
      return;
    }
    try {
      void Promise.resolve(sink(error)).catch((sinkError) => {
        console.error(sinkError);
      });
    } catch (sinkError) {
      console.error(sinkError);
    }
  }
};

// node_modules/vgpu/dist/timer.js
var INITIAL_SPAN_CAPACITY = 32;
var MAX_QUERIES = 4096;
var MAX_SPANS_PER_FRAME = MAX_QUERIES / 2;
var MS_PER_NS = 1 / 1e6;
var InternalTimerSpan = class {
  name;
  owner;
  constructor(name, owner) {
    this.name = name;
    this.owner = owner;
  }
  /**
   * Frame pass attachment: registering the span is what returns the descriptor's `timestampWrites`
   * (undefined when the span is dropped this frame because the query set is full). The owner is the
   * timer, not the span, so a frame that attaches two spans of the same timer bookkeeps one owner.
   */
  [FRAME_PASS_ATTACHMENT](ctx) {
    return { owner: this.owner, timestampWrites: this.owner.attachSpan(this, ctx.frame, ctx.device) };
  }
};
function timer(gpu2) {
  const kernel = liveKernel(gpu2, "timer");
  return ownQueryFeature(kernel, (host) => new InternalTimer(kernel.device, host));
}
var InternalTimer = class {
  #device;
  #host;
  #spans = /* @__PURE__ */ new Map();
  #listeners = /* @__PURE__ */ new Set();
  #ring;
  #capacity = INITIAL_SPAN_CAPACITY * 2;
  /** High-water query demand; capacity grows to cover it at the next frame boundary. */
  #demand = INITIAL_SPAN_CAPACITY * 2;
  #frame;
  #frameSpans = [];
  #frameNames = /* @__PURE__ */ new Set();
  #usedQueries = 0;
  #encodedSpans;
  #resultSeq = 0;
  #appliedSeq = -1;
  /**
   * One retain per open frame whose pass descriptors reference a ring's query set, keyed by frame
   * identity and remembering *which* ring it pinned (capacity growth swaps the ring mid-life).
   * Released only when that frame reports back — submitted, failed or abandoned — because nothing
   * else proves the frame's encoder is done with the query set: age does not (a Frame held for many
   * frames can still be submitted), so a Frame the caller drops without submit() keeps its retain
   * until gpu.dispose() or device loss, exactly like a native GPUCommandEncoder that never finishes.
   */
  #frameRetains = /* @__PURE__ */ new Map();
  #disposed = false;
  constructor(device, host = {}) {
    if (!device.features.has("timestamp-query")) {
      throw timerInvalidError(`timer(gpu) needs the "timestamp-query" device feature \u2014 request it at init: init({ requiredFeatures: ["timestamp-query"] }).`, `Pass init({ requiredFeatures: ["timestamp-query"] }) on an adapter that supports it; gate optional timing on gpu.device.features.has("timestamp-query").`);
    }
    this.#device = device;
    this.#host = host;
    this.#ring = this.#createRing();
  }
  span(name) {
    this.#assertUsable("Timer.span");
    if (typeof name !== "string" || name.length === 0) {
      throw timerInvalidError(`span name received ${previewName(name)}; expected a non-empty string.`, `Name each timed pass, e.g. timer.span("shadows").`, "Timer.span");
    }
    let span = this.#spans.get(name);
    if (!span) {
      span = new InternalTimerSpan(name, this);
      this.#spans.set(name, span);
    }
    return span;
  }
  onResults(cb) {
    this.#assertUsable("Timer.onResults");
    this.#listeners.add(cb);
    return () => {
      this.#listeners.delete(cb);
    };
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#listeners.clear();
    this.#spans.clear();
    this.#frameNames.clear();
    this.#frameSpans = [];
    this.#encodedSpans = void 0;
    this.#ring.dispose();
    this.#host.onDispose?.();
  }
  /**
   * @internal Frame.pass hook: registers the span for the current frame and returns the pass
   * descriptor's timestampWrites, or undefined when the span is dropped for this frame because
   * the query set is full (capacity grows at the next frame boundary — never mid-frame, since
   * earlier passes already reference the current set).
   */
  attachSpan(span, frame2, frameDevice) {
    this.#assertUsable("Frame.pass");
    if (frameDevice !== this.#device) {
      throw timerInvalidError(`span '${span.name}' belongs to a timer created on a different gpu; timestamp queries cannot cross devices.`, "Create one timer(gpu) per gpu and use its spans only with that gpu's frames.", "Frame.pass");
    }
    if (frame2 !== this.#frame)
      this.#beginFrame(frame2);
    if (this.#frameNames.has(span.name)) {
      throw timerInvalidError(`duplicate span '${span.name}' in one frame; each result key holds a single begin/end pair per frame.`, `Use one timer.span(name) per pass per frame, e.g. timer.span("${span.name}-2") for the second pass.`, "Frame.pass");
    }
    if (this.#frameNames.size >= MAX_SPANS_PER_FRAME) {
      throw timerCapacityError(MAX_SPANS_PER_FRAME, MAX_QUERIES);
    }
    this.#frameNames.add(span.name);
    const begin = this.#frameNames.size * 2 - 2;
    if (this.#demand < begin + 2)
      this.#demand = begin + 2;
    if (begin + 2 > this.#ring.capacity)
      return void 0;
    this.#usedQueries = begin + 2;
    this.#frameSpans.push({ name: span.name, begin });
    this.#retainRing(frame2);
    return { querySet: this.#ring.querySet, beginningOfPassWriteIndex: begin, endOfPassWriteIndex: begin + 1 };
  }
  /** @internal Frame.submit hook, before encoder.finish(): appends this frame's single resolve to the frame encoder. */
  finalizeFrame(frame2, encoder) {
    this.#encodedSpans = void 0;
    if (this.#disposed || frame2 !== this.#frame || this.#usedQueries === 0)
      return;
    if (this.#ring.encodeResolve(encoder, this.#usedQueries))
      this.#encodedSpans = [...this.#frameSpans];
  }
  /** @internal Frame.submit hook, after queue.submit succeeds: starts the non-blocking readback. */
  frameSubmitted(frame2) {
    this.#releaseRing(frame2);
    if (frame2 !== this.#frame)
      return;
    if (this.#disposed)
      return;
    const spans = this.#encodedSpans;
    this.#encodedSpans = void 0;
    if (!spans || spans.length === 0)
      return;
    const seq = this.#resultSeq;
    this.#resultSeq += 1;
    this.#ring.onSubmitted((values) => {
      if (seq <= this.#appliedSeq)
        return;
      this.#appliedSeq = seq;
      this.#dispatch(spans, values);
    });
  }
  /**
   * @internal Frame abandon hook (a failed pass, a failed finish/submit, or Frame.cancel()): the
   * frame ends without ever reaching the queue. Drops the pending encoded state so no readback can
   * decode stale staging bytes as a phantom duration, and releases the retain this frame took when
   * it attached a span — the counterpart of frameSubmitted() for frames that never submit.
   */
  frameAbandoned(frame2) {
    if (frame2 === this.#frame)
      this.#encodedSpans = void 0;
    this.#releaseRing(frame2);
  }
  #beginFrame(frame2) {
    if (this.#demand > this.#ring.capacity) {
      this.#ring.dispose();
      this.#capacity = Math.min(MAX_QUERIES, nextPowerOfTwo(this.#demand));
      this.#ring = this.#createRing();
    }
    this.#demand = this.#capacity;
    this.#frame = frame2;
    this.#frameSpans = [];
    this.#frameNames.clear();
    this.#usedQueries = 0;
  }
  #dispatch(spans, values) {
    const results = {};
    for (const { name, begin } of spans) {
      const start2 = values[begin] ?? 0n;
      const end2 = values[begin + 1] ?? 0n;
      results[name] = end2 > start2 ? Number(end2 - start2) * MS_PER_NS : 0;
    }
    const frozen = Object.freeze(results);
    for (const listener of [...this.#listeners]) {
      try {
        listener(frozen);
      } catch (error) {
        console.error(error);
      }
    }
  }
  #retainRing(frame2) {
    if (this.#frameRetains.has(frame2))
      return;
    this.#frameRetains.set(frame2, this.#ring);
    this.#ring.retain();
  }
  #releaseRing(frame2) {
    const ring = this.#frameRetains.get(frame2);
    if (!ring)
      return;
    this.#frameRetains.delete(frame2);
    ring.release();
  }
  #createRing() {
    return createQueryRing(this.#device, { type: "timestamp", capacity: this.#capacity, label: "vgpu.timer", trackSettled: this.#host.trackSettled, errorSink: this.#host.errorSink });
  }
  #assertUsable(where) {
    if (this.#disposed)
      throw timerInvalidError("the timer is disposed.", "Create a new timer with timer(gpu).", where);
  }
};
function nextPowerOfTwo(value) {
  let result = 1;
  while (result < value)
    result *= 2;
  return result;
}
function previewName(value) {
  return typeof value === "string" ? `'${value}'` : String(value);
}

// node_modules/vgpu/dist/uniforms-layout.js
function sharedUniformLayoutSignature(layout2) {
  return JSON.stringify(signatureNode(layout2));
}
function formatSharedUniformLayout(layout2, opts = {}) {
  if (layout2.members?.length)
    return formatStructLayout(layout2.members, opts.abbreviated === true);
  if (layout2.element)
    return formatArrayLayout(layout2);
  return formatType(layout2.type);
}
function signatureNode(layout2) {
  return {
    type: typeSignature(layout2.type),
    align: layout2.align,
    size: layout2.size,
    stride: layout2.stride,
    members: layout2.members?.map(memberSignature),
    element: layout2.element ? signatureNode(layout2.element) : void 0
  };
}
function memberSignature(member) {
  return {
    name: member.name,
    offset: member.offset,
    align: member.align,
    size: member.size,
    explicitAlign: member.explicitAlign,
    explicitSize: member.explicitSize,
    type: typeSignature(member.type),
    layout: signatureNode(member.layout)
  };
}
function typeSignature(type) {
  switch (type.kind) {
    case "scalar":
      return { scalar: type.name };
    case "vector":
      return { vector: type.width, element: typeSignature(type.element) };
    case "matrix":
      return { matrix: [type.columns, type.rows], element: typeSignature(type.element) };
    case "array":
      return { array: typeSignature(type.element), count: type.count ?? type.countExpression };
    case "atomic":
      return { atomic: typeSignature(type.element) };
    default:
      return type.kind;
  }
}
function formatStructLayout(members, abbreviated) {
  const shown2 = abbreviated ? members.slice(0, 1) : members;
  const suffix = abbreviated && members.length > 1 ? ", ..." : "";
  return `{ ${shown2.map(formatMember).join(", ")}${suffix} }`;
}
function formatArrayLayout(layout2) {
  const count = arrayCount(layout2.type);
  const suffix = count === void 0 ? "" : `, ${count}`;
  return `array<${formatSharedUniformLayout(layout2.element)}${suffix}>`;
}
function formatMember(member) {
  return `${member.name}: ${formatSharedUniformLayout(member.layout)}`;
}
function formatType(type) {
  switch (type.kind) {
    case "scalar":
      return type.name;
    case "vector":
      return `vec${type.width}${scalarSuffix(type.element)}`;
    case "matrix":
      return `mat${type.columns}x${type.rows}${scalarSuffix(type.element)}`;
    case "array":
      return formatArrayType(type);
    case "identifier":
      return type.name;
    case "atomic":
      return `atomic<${formatType(type.element)}>`;
    default:
      return type.kind;
  }
}
function formatArrayType(type) {
  const count = type.count ?? type.countExpression;
  const suffix = count === void 0 ? "" : `, ${count}`;
  return `array<${formatType(type.element)}${suffix}>`;
}
function scalarSuffix(type) {
  if (type.kind !== "scalar")
    return "";
  if (type.name === "bool")
    return "b";
  return type.name.slice(0, 1);
}
function arrayCount(type) {
  return type.kind === "array" ? type.count ?? type.countExpression : void 0;
}

// node_modules/vgpu/dist/uniforms.js
var SharedUniformsImpl = class {
  device;
  #values;
  #revision = 0;
  #bytes;
  #state;
  #bufferRef;
  #dirty = false;
  #liveUniform = false;
  #captureToken = {};
  #uniformValue;
  constructor(device, initialValues) {
    this.device = device;
    this.#values = cloneRecord(initialValues);
  }
  get buffer() {
    this.#prepareUniform(true);
    return this.#bufferRef;
  }
  get gpu() {
    this.#prepareUniform(true);
    return this.#bufferRef?.gpu;
  }
  get size() {
    return this.#state?.layout.size;
  }
  set(values) {
    const next = cloneRecord(this.#values);
    mergeInto(next, values);
    if (this.#state && this.#bufferRef) {
      assertBufferUsable(this.#bufferRef, "uniforms.set");
      const bytes2 = writeLayoutValue(this.#state.layout, next);
      const live = this.#liveUniform || this.#state.addressSpace === "storage";
      if (live)
        this.#bufferRef.write(bytes2, 0);
      if (!this.#bytes || !bytesEqual(this.#bytes, bytes2)) {
        this.#bytes = new Uint8Array(bytes2);
        this.#revision += 1;
        this.#dirty = !live;
      } else if (live)
        this.#dirty = false;
    } else
      this.#revision += 1;
    this.#values = next;
  }
  /**
   * Adopts or validates the reflected binding layout, then returns a user-owned resource.
   *
   * Keyed by the nominal protocol symbol so `set-resources.ts` recognizes a shared uniforms block
   * without importing this module: binding a plain buffer must not link the layout machinery.
   */
  [BINDING_RESOURCE](binding, sourceHint) {
    ensureBufferBinding(binding);
    const adopted = this.#ensureLayout(binding, sourceHint);
    const buffer = this.#requiredBuffer();
    assertBufferUsable(buffer, `${sourceHint}.set`);
    return {
      resourceLabel: buffer.options.label ?? buffer.gpu.label,
      resource: { buffer: buffer.gpu, offset: 0, size: adopted.layout.size },
      ...adopted.addressSpace === "uniform" ? {
        uniformValue: () => this.#currentUniformValue(),
        prepareUniform: (retain) => this.#prepareUniform(retain)
      } : {},
      identity: buffer.resourceIdentity,
      tracked: [{ resource: buffer, identity: buffer.resourceIdentity, subscribe: (cb) => buffer.onDestroy(cb) }]
    };
  }
  #currentUniformValue() {
    const value = this.#uniformValue;
    if (value?.revision === this.#revision && value.bytes === this.#bytes)
      return value;
    return this.#uniformValue = { owner: this.#captureToken, revision: this.#revision, bytes: this.#bytes };
  }
  #ensureLayout(binding, sourceHint) {
    const layout2 = staticBindingLayout(binding);
    const addressSpace = normalizeAddressSpace(binding.addressSpace);
    if (!this.#state)
      return this.#adoptLayout(binding, layout2, addressSpace, sourceHint);
    this.#assertCompatibleLayout(binding, layout2, addressSpace, sourceHint);
    return this.#state;
  }
  #adoptLayout(binding, layout2, addressSpace, sourceHint) {
    const bytes2 = writeLayoutValue(layout2, this.#values);
    const state = {
      layout: layout2,
      layoutSignature: sharedUniformLayoutSignature(layout2),
      layoutText: formatSharedUniformLayout(layout2),
      sourceHint,
      bindingName: binding.name,
      addressSpace
    };
    const buffer = this.device.createBuffer({
      size: layout2.size,
      usage: addressSpace === "storage" ? ["storage", "copy_dst"] : ["uniform", "copy_dst"],
      label: `${binding.name}.sharedUniform`
    });
    try {
      if (addressSpace === "storage")
        buffer.write(bytes2, 0);
    } catch (error) {
      buffer.destroy();
      throw error;
    }
    this.#bytes = new Uint8Array(bytes2);
    this.#state = state;
    this.#bufferRef = buffer;
    this.#dirty = addressSpace === "uniform";
    return state;
  }
  // Accessors and bundle recording expose a buffer that can be submitted without our hooks.
  // Keep it current from that point on; ordinary managed frame consumers only need CPU bytes.
  #prepareUniform(retain) {
    if (!this.#bufferRef)
      return;
    if (this.#dirty) {
      this.#bufferRef.write(this.#bytes, 0);
      this.#dirty = false;
    }
    if (retain)
      this.#liveUniform = true;
  }
  #assertCompatibleLayout(binding, layout2, addressSpace, sourceHint) {
    const state = this.#state;
    if (state.addressSpace !== addressSpace) {
      throw unsupportedError("uniforms", `shared uniforms '${state.bindingName}' already adopted address space ${state.addressSpace}; '${binding.name}' uses ${addressSpace}.`);
    }
    if (sharedUniformLayoutSignature(layout2) === state.layoutSignature)
      return;
    throw sharedUniformLayoutMismatchError({
      bindingName: state.bindingName,
      adoptedLayout: state.layoutText,
      adoptedSource: state.sourceHint,
      incomingLayout: formatSharedUniformLayout(layout2, { abbreviated: true }),
      incomingSource: sourceHint
    });
  }
  #requiredBuffer() {
    if (!this.#bufferRef)
      throw unsupportedError("uniforms", "shared uniforms have not adopted a layout yet.");
    return this.#bufferRef;
  }
  /**
   * Frees the backing buffer, if the layout was already adopted. Idempotent, and a no-op for an
   * object that no shader ever bound — the buffer only exists after adoption.
   *
   * @internal Lifetime is the gpu's: `gpu.dispose()` runs this in the resource phase.
   */
  destroy() {
    this.#bufferRef?.destroy();
  }
};
function uniforms(gpu2, values) {
  const kernel = liveKernel(gpu2, "uniforms");
  return ownResource(kernel, new SharedUniformsImpl(kernel.device, values), (shared) => shared.destroy());
}
function ensureBufferBinding(binding) {
  if (binding.bindingLayout?.kind === "buffer")
    return;
  throw unsupportedError("uniforms", `Binding '${binding.name}' does not accept shared uniforms; the shader reflected ${binding.bindingLayout?.kind ?? "none"}.`);
}
function staticBindingLayout(binding) {
  if (!binding.layout)
    throw unsupportedError("uniforms", `Binding '${binding.name}' does not expose a host-shareable layout.`);
  if (binding.layout.size === void 0)
    throw unsupportedError("uniforms", `Binding '${binding.name}' has a runtime-sized layout; it cannot be shared.`);
  return binding.layout;
}
function mergeInto(target2, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (isUnsafeKey(key))
      continue;
    if (isPlainObject2(value) && isPlainObject2(target2[key]))
      mergeInto(target2[key], value);
    else
      target2[key] = cloneValue(value);
  }
}
function cloneRecord(value) {
  const next = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isUnsafeKey(key))
      continue;
    next[key] = cloneValue(entry);
  }
  return next;
}
function isUnsafeKey(key) {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}
function cloneValue(value) {
  if (Array.isArray(value))
    return value.map(cloneValue);
  if (ArrayBuffer.isView(value))
    return cloneTypedArray(value);
  if (isPlainObject2(value))
    return cloneRecord(value);
  return value;
}
function cloneTypedArray(value) {
  if (value instanceof Float32Array)
    return value.slice();
  if (value instanceof Uint32Array)
    return value.slice();
  if (value instanceof Int32Array)
    return value.slice();
  return value;
}
function isPlainObject2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !ArrayBuffer.isView(value);
}
function normalizeAddressSpace(addressSpace) {
  return addressSpace === "storage" ? "storage" : "uniform";
}

// node_modules/vgpu/dist/visibility.js
var MAX_QUERIES2 = 4096;
var DEFAULT_CAPACITY = 64;
function visibility(gpu2, options = {}) {
  const kernel = liveKernel(gpu2, "visibility");
  return ownQueryFeature(kernel, (host) => new InternalVisibility(kernel.device, options, () => frameState(kernel).frameCount, host));
}
var InternalVisibilityQuery = class {
  label;
  owner;
  #state = "unknown";
  /** clock(gpu).frameCount stamped when the last result applied; age = frameCount - stamp. */
  #resultFrame;
  /** Reset generation: results captured before a reset() carry a stale generation and are discarded at apply. */
  #generation = 0;
  #disposed = false;
  constructor(label, owner) {
    this.label = label;
    this.owner = owner;
  }
  get hidden() {
    return this.#state === "hidden";
  }
  get state() {
    return this.#state;
  }
  get age() {
    return this.#resultFrame === void 0 ? Infinity : this.owner.currentFrame() - this.#resultFrame;
  }
  reset() {
    if (this.#disposed)
      throw visibilityDisposedError("query handle", "VisibilityQuery.reset");
    this.#state = "unknown";
    this.#resultFrame = void 0;
    this.#generation += 1;
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#state = "unknown";
    this.#resultFrame = void 0;
    this.owner.releaseLabel(this);
  }
  /** @internal */
  get disposed() {
    return this.#disposed;
  }
  /** @internal Generation captured at slot allocation; results only apply when it still matches. */
  get generation() {
    return this.#generation;
  }
  /** @internal Called from the ring's apply closure, async between frames — the only state write besides reset(). */
  applyResult(value, generation, frame2) {
    if (this.#disposed || generation !== this.#generation)
      return;
    this.#state = value !== 0n ? "visible" : "hidden";
    this.#resultFrame = frame2;
  }
};
var InternalVisibility = class {
  #device;
  #frameCounter;
  #host;
  #ring;
  capacity;
  /** Live (not disposed) handles by label. */
  #queries = /* @__PURE__ */ new Map();
  #frame;
  #frameEntries = [];
  #frameUsed = /* @__PURE__ */ new Set();
  #encodedEntries;
  /**
   * One retain per open frame whose pass descriptors reference the ring's query set, keyed by frame
   * identity. Released only when that frame reports back — submitted, failed or abandoned — because
   * nothing else proves the frame's encoder is done with the query set: age does not (a Frame held
   * for many frames can still be submitted), so a Frame the caller drops without submit() keeps its
   * retain until gpu.dispose() or device loss, like a native encoder that never finishes.
   */
  #frameRetains = /* @__PURE__ */ new Map();
  #disposed = false;
  constructor(device, options, frameCounter, host = {}) {
    const capacity = options.capacity ?? DEFAULT_CAPACITY;
    if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > MAX_QUERIES2) {
      throw visibilityCapacityLimitError(capacity, MAX_QUERIES2);
    }
    this.#device = device;
    this.#frameCounter = frameCounter;
    this.#host = host;
    this.capacity = capacity;
    this.#ring = createQueryRing(device, { type: "occlusion", capacity, label: "vgpu.visibility", trackSettled: host.trackSettled, errorSink: host.errorSink });
  }
  query(label) {
    this.#assertUsable("Visibility.query");
    if (typeof label !== "string" || label.length === 0) {
      throw visibilityInvalidError(`query label received ${previewLabel(label)}; expected a non-empty string.`, `Label each queried object, e.g. vis.query("statue").`, "Visibility.query");
    }
    if (this.#queries.has(label))
      throw visibilityLabelDuplicateError(label);
    const query = new InternalVisibilityQuery(label, this);
    this.#queries.set(label, query);
    return query;
  }
  reset() {
    this.#assertUsable("Visibility.reset");
    for (const query of this.#queries.values())
      query.reset();
  }
  dispose() {
    if (this.#disposed)
      return;
    this.#disposed = true;
    this.#queries.clear();
    this.#frameEntries = [];
    this.#frameUsed.clear();
    this.#encodedEntries = void 0;
    this.#ring.dispose();
    this.#host.onDispose?.();
  }
  /** @internal */
  get disposed() {
    return this.#disposed;
  }
  /** @internal */
  currentFrame() {
    return this.#frameCounter();
  }
  /**
   * @internal Label-reuse rule: a disposed handle's label is freed immediately. This is safe
   * because in-flight readbacks resolve results through handle *object references* captured
   * per frame — never by label lookup — and a disposed handle's applyResult is a no-op, so a
   * new same-label handle can never observe the old handle's stale results.
   */
  releaseLabel(query) {
    if (this.#queries.get(query.label) === query)
      this.#queries.delete(query.label);
  }
  /** @internal Pass descriptor's occlusionQuerySet: one "occlusion"-type set owned by the shared ring. */
  get querySet() {
    return this.#ring.querySet;
  }
  /**
   * Frame pass attachment: validates that the pass can host occlusion queries at all, joins the
   * frame's bookkeeping and hands back the query source `FramePass.occlusion()` allocates from.
   *
   * The depth check lives here, not in the frame: without depth testing an occlusion query passes
   * for anything rasterized, so it always reports "visible" — useless for culling, and only this
   * attachment knows that rule.
   */
  [FRAME_PASS_ATTACHMENT](ctx) {
    if (!ctx.target.depth)
      throw visibilityNoDepthError();
    this.attachFrame(ctx.frame, ctx.device);
    return {
      owner: this,
      occlusion: { querySet: this.querySet, beginQuery: (query, frame2) => this.beginQuery(query, frame2) }
    };
  }
  /** @internal Frame.pass hook: validates the gpu match and (re)starts per-frame slot allocation. */
  attachFrame(frame2, frameDevice) {
    this.#assertUsable("Frame.pass");
    if (frameDevice !== this.#device) {
      throw visibilityInvalidError("the visibility instance belongs to a different gpu; occlusion queries cannot cross devices.", "Create one visibility(gpu) per gpu and use it only with that gpu's frames.", "Frame.pass");
    }
    if (frame2 !== this.#frame)
      this.#beginFrame(frame2);
    this.#retainRing(frame2);
  }
  /** @internal FramePass.occlusion hook: validates the handle and allocates this frame's next contiguous slot. */
  beginQuery(query, frame2) {
    this.#assertUsable("FramePass.occlusion");
    if (!(query instanceof InternalVisibilityQuery)) {
      throw visibilityInvalidError(`occlusion() received ${previewLabel(query)}; expected a VisibilityQuery from vis.query(label).`, `Create const q = vis.query("label") once from the pass's visibility instance, then p.occlusion(q, body).`, "FramePass.occlusion");
    }
    if (query.owner !== this) {
      throw visibilityInvalidError(`query '${query.label}' belongs to a different visibility instance than the one this pass was opened with.`, "Use handles from the same visibility(gpu) instance passed as the pass's visibility option.", "FramePass.occlusion");
    }
    if (query.disposed)
      throw visibilityDisposedError("query handle", "FramePass.occlusion");
    if (frame2 !== this.#frame) {
      throw visibilityInvalidError("the pass is not part of the current frame; occlusion() must run inside the frame that opened the pass.", "Encode occlusion scopes inside the pass callback of the current frame(gpu).", "FramePass.occlusion");
    }
    if (this.#frameUsed.has(query))
      throw queryDuplicateError(query.label);
    const index = this.#frameEntries.length;
    if (index >= this.capacity)
      throw visibilityCapacityError(this.capacity);
    this.#frameUsed.add(query);
    this.#frameEntries.push({ query, generation: query.generation });
    return index;
  }
  /** @internal Frame.submit hook, before encoder.finish(): appends this frame's single resolve to the frame encoder. */
  finalizeFrame(frame2, encoder) {
    this.#encodedEntries = void 0;
    if (this.#disposed || frame2 !== this.#frame || this.#frameEntries.length === 0)
      return;
    if (this.#ring.encodeResolve(encoder, this.#frameEntries.length))
      this.#encodedEntries = [...this.#frameEntries];
  }
  /** @internal Frame.submit hook, after queue.submit succeeds: starts the non-blocking readback. */
  frameSubmitted(frame2) {
    this.#releaseRing(frame2);
    if (frame2 !== this.#frame)
      return;
    if (this.#disposed)
      return;
    const entries = this.#encodedEntries;
    this.#encodedEntries = void 0;
    if (!entries || entries.length === 0)
      return;
    this.#ring.onSubmitted((values) => {
      if (this.#disposed)
        return;
      const frameStamp = this.#frameCounter();
      for (let index = 0; index < entries.length; index++) {
        const entry = entries[index];
        const value = values[index];
        if (value !== void 0)
          entry.query.applyResult(value, entry.generation, frameStamp);
      }
    });
  }
  /**
   * @internal Frame abandon hook (a failed pass, a failed finish/submit, or Frame.cancel()): the
   * frame ends without ever reaching the queue. Drops the pending encoded state so no readback can
   * decode stale staging bytes as a phantom "hidden", and releases the retain this frame took when
   * it opened a visibility pass — the counterpart of frameSubmitted() for frames that never submit.
   */
  frameAbandoned(frame2) {
    if (frame2 === this.#frame)
      this.#encodedEntries = void 0;
    this.#releaseRing(frame2);
  }
  #beginFrame(frame2) {
    this.#frame = frame2;
    this.#frameEntries = [];
    this.#frameUsed.clear();
  }
  #retainRing(frame2) {
    if (this.#frameRetains.has(frame2))
      return;
    this.#frameRetains.set(frame2, this.#ring);
    this.#ring.retain();
  }
  #releaseRing(frame2) {
    const ring = this.#frameRetains.get(frame2);
    if (!ring)
      return;
    this.#frameRetains.delete(frame2);
    ring.release();
  }
  #assertUsable(where) {
    if (this.#disposed)
      throw visibilityDisposedError("visibility", where);
  }
};
function previewLabel(value) {
  return typeof value === "string" ? `'${value}'` : String(value);
}

// node_modules/vgpu/dist/index.js
function init(options) {
  return createCoreGpu("browser", options);
}

// src/params.js
var rad = Math.PI / 180;
var P = {
  EYE: { dist: 750.7, fov: 20 },
  // HIGH  the glove's own hero camera
  ASPECT: 0.8,
  // HIGH  the picture is 4:5
  Z0: 75,
  // HIGH  lamp side of the glass. The hand reaches z = 57, so 18 mm of air stays between the two
  GLASS: 4,
  // MED   thickness of the pane, towards the eye
  GX: 12,
  GY: 15,
  // HIGH  the light bake knows the screen as 12 x 15 tents (15.9 mm). data/light.json is made for these
  RANK: 32,
  // HIGH  numbers per vertex side that the bake keeps
  LOOP: 10,
  // HIGH  seconds in one cycle of the hand's movement
  LAMP: 8,
  // MED   how much brighter the pane burns than the picture it shows, so that the loop gain is about 1
  WHITE: [1, 0.86, 0.72],
  // HIGH  the white the exposure aims at (linear), one value per colour loop
  EYE_RES: [432, 540]
  // MED   size of the picture that feeds the loop
};
var D = {};
D.hh = Math.tan(P.EYE.fov / 2 * rad) * (P.EYE.dist - P.Z0);
D.hw = D.hh * P.ASPECT;
D.tent = 2 * D.hw / P.GX;
D.zFlat = P.Z0 - 0.4;
D.paneFront = P.Z0 + P.GLASS;

// src/data.js
var T = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array };
var b64 = (s) => {
  if (typeof Buffer !== "undefined") {
    const b = Buffer.from(s, "base64");
    return new Uint8Array(b.buffer, b.byteOffset, b.length);
  }
  const t = atob(s), a = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
  return a;
};
async function gunzip(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
var half = (h) => {
  const s = h & 32768 ? -1 : 1, e = h >> 10 & 31, f = h & 1023;
  return e === 0 ? s * f * 2 ** -24 : e === 31 ? f ? NaN : s * Infinity : s * (1 + f / 1024) * 2 ** (e - 15);
};
async function openGeo(json2) {
  const raw = await gunzip(b64(json2.gz)), out = {}, tab = json2.meta.streams;
  return { meta: json2.meta, get(name) {
    if (out[name]) return out[name];
    const { o, len, w, b, t } = tab[name], n = len / b, rows = n / w, a = new (T[t].BYTES_PER_ELEMENT === 1 ? Uint8Array : b === 2 ? Uint16Array : Uint32Array)(n);
    for (let c = 0; c < w; c++) {
      let acc = 0;
      const base = o + c * rows;
      for (let r = 0; r < rows; r++) {
        let v = 0;
        for (let k = 0; k < b; k++) v |= raw[base + r + k * n] << 8 * k;
        if (b === 4) {
          v >>>= 0;
          v = v >>> 1 ^ -(v & 1);
          acc = acc + v | 0;
        } else acc = acc + v & (b === 2 ? 65535 : 255);
        a[r * w + c] = acc;
      }
    }
    return out[name] = new T[t](a.buffer);
  } };
}
async function openLight(j) {
  const raw = await gunzip(b64(j.gz)), { rows, rank: R } = j, N2 = j.tents[0] * j.tents[1], K = j.keys, coef = new Int8Array(rows * R);
  for (let c = 0; c < R; c++) {
    let acc = 0;
    const o = c * rows;
    for (let r = 0; r < rows; r++) {
      acc = acc + raw[o + r] & 255;
      coef[r * R + c] = acc;
    }
  }
  let q = rows * R;
  const scale2 = new Float32Array(rows).fill(1);
  if (j.scaled) {
    let a = 0;
    for (let r = 0; r < rows; r++) {
      a = a + raw[q + r] + (raw[q + rows + r] << 8) & 65535;
      scale2[r] = 2 ** (a / 2048 - 24);
    }
    q += 2 * rows;
  }
  const h = new Uint16Array(raw.slice(q).buffer), basis = new Float32Array(K * R * N2 * 8);
  for (let i = 0, n = K * R * N2; i < n; i++) for (let c = 0; c < 6; c++) basis[8 * i + c] = half(h[6 * i + c]);
  return { rows, rank: R, tents: N2, keys: K, pools: j.pools, coef, scale: scale2, basis };
}

// src/mat.js
var mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
};
var perspective = (fovy, aspect, n, f) => {
  const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
  o[0] = t / aspect;
  o[5] = t;
  o[10] = f / (n - f);
  o[11] = -1;
  o[14] = n * f / (n - f);
  return o;
};
var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((x) => x / l);
};
function look(eye, at, up = [0, 1, 0]) {
  const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x), m = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
  return { m, right: x, up: y, fwd: z.map((q) => -q) };
}
function camera({ eye, at, up, fov = 20, aspect = 0.8, near = 5, far = 4e3, focus, aperture = 0, res = [1, 1], isEye = 0, zoom = 1, shift = [0, 0], roll = 0 }) {
  let v = look(eye, at, up);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll), u = v.up.map((q, i) => q * c + v.right[i] * s);
    v = look(eye, at, u);
  }
  const f = fov * Math.PI / 180, p = perspective(f, aspect, near, far);
  p[0] *= zoom;
  p[5] *= zoom;
  p[8] = shift[0] * zoom;
  p[9] = shift[1] * zoom;
  return { vp: mul(p, v.m), eye, fovy: f / zoom, fwd: v.fwd, focus: focus ?? Math.hypot(...sub(eye, at)), right: v.right, aperture, up: v.up, aspect, res, near, isEye };
}

// src/engine.js
async function createEngine({ V, gpu: gpu2, shader, json: json2, image: image2, size, quality = {}, modules = [], onStage = () => {
} }) {
  const dev = gpu2.gpu, Q = { msaa: true, eyeRes: P.EYE_RES, hq: false, ...quality };
  const { draw: draw3, compute: compute2, effect: effect2, target: target2, texture: texture3, storage: storage3, uniforms: uniforms2, sampler: sampler3, geometry: geometry2 } = V;
  onStage("geometry");
  const geo = await openGeo(await json2("geo")), M2 = geo.meta;
  onStage("light");
  const light = await openLight(await json2("light"));
  const flat = await json2("flat");
  const pools2 = {};
  let words = 0;
  for (const [n, p] of Object.entries(M2.pools)) {
    const pr = 2 + 3 * p.rank / 2, nr = Math.ceil(3 * (p.nrank + 1) / 4);
    pools2[n] = { ...p, bits: words, stride: pr + nr, nofs: pr };
    words += p.count * (pr + nr);
  }
  const bits = new Uint32Array(words), bytes2 = new Uint8Array(bits.buffer);
  for (const [n, p] of Object.entries(pools2)) {
    const m = geo.get(n + ".m"), b = geo.get(n + ".b"), nm = geo.get(n + ".nm"), nb = geo.get(n + ".nb"), R3 = 3 * p.rank, N3 = 3 * p.nrank;
    const sh = new Uint16Array(bits.buffer), bi = new Uint16Array(b.buffer, b.byteOffset, b.length);
    for (let v = 0; v < p.count; v++) {
      const o = p.bits + v * p.stride;
      bits[o] = m[3 * v] | m[3 * v + 1] << 16;
      bits[o + 1] = m[3 * v + 2];
      const h = 2 * (o + 2);
      for (let i = 0; i < R3; i++) sh[h + i] = bi[v * R3 + i];
      const q = 4 * (o + p.nofs);
      for (let i = 0; i < 3; i++) bytes2[q + i] = nm[3 * v + i];
      for (let i = 0; i < N3; i++) bytes2[q + 3 + i] = nb[v * N3 + i];
    }
  }
  const buf = (data, access = "read") => {
    const s = storage3(gpu2, Math.max(16, Math.ceil(data.byteLength / 16) * 16), access);
    s.write(data);
    return s;
  };
  const R = { bits: buf(bits), vtx: storage3(gpu2, M2.verts * 16, "read-write"), lit: storage3(gpu2, light.rows * 16, "read-write"), coef: buf(light.coef), scale: buf(light.scale), basis: buf(light.basis), w: storage3(gpu2, 64 * 16, "read-write"), lamp: storage3(gpu2, 560 * 16, "read-write"), tmp: storage3(gpu2, 540 * 16, "read-write") };
  R.lamp.write(new Float32Array(2240).fill(1e-6));
  geo.bits = null;
  const S2 = { lin: sampler3(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear" }), rep: sampler3(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" }), aniso: sampler3(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 12, addressModeU: "repeat" }), cmp: sampler3(gpu2, { compare: "less", minFilter: "linear", magFilter: "linear" }) };
  const upload = (im, format = "rgba8unorm") => {
    const t = texture3(gpu2, { kind: "2d", size: [im.width, im.height], format, usage: ["copy_dst", "texture_binding", "render_attachment"] });
    if (im.bitmap) dev.queue.copyExternalImageToTexture({ source: im.bitmap }, { texture: t.gpu }, [im.width, im.height]);
    else dev.queue.writeTexture({ texture: t.gpu }, im.data, { bytesPerRow: im.width * 4 }, [im.width, im.height]);
    return t;
  };
  const mapsFx = await shader("maps"), chain = (src, w, h, first, format) => {
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1, t = texture3(gpu2, { kind: "2d", size: [w, h], format, mipLevelCount: levels, usage: ["texture_binding", "copy_dst", "copy_src", "render_attachment"] });
    let from = src;
    for (let l = 0; l < levels; l++) {
      const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), tg = target2(gpu2, { size: [lw, lh], format });
      const e = effect2(gpu2, mapsFx, { set: { m: { first: l === 0 ? first ? 1 : 2 : 0, pad: 0 }, src: from } });
      e.draw(tg);
      const enc = dev.createCommandEncoder();
      enc.copyTextureToTexture({ texture: tg.color.gpu }, { texture: t.gpu, mipLevel: l }, [lw, lh]);
      dev.queue.submit([enc.finish()]);
      from = tg;
    }
    return t;
  };
  onStage("lace");
  const maps = {};
  const hq = Q.hq ? "_hq" : "";
  for (const [k, n] of [["dorsal", "lace_dorsal" + hq], ["palmar", "lace_palmar" + hq], ["ruffle", "lace_ruffle"], ["band", "lace_band"]]) {
    const im = await image2(n + ".webp"), s = upload(im);
    maps[k] = chain(s, im.width, im.height / 2, 1, "rg8unorm");
  }
  {
    const im = await image2("skin.webp"), s = upload(im);
    maps.micro = chain(s, im.width, im.height, 0, "rgba8unorm");
  }
  const layers = [{ format: "rgba16float" }, { format: "rg16float" }], eyeT = target2(gpu2, { label: "eye", size: Q.eyeRes, colors: layers, depth: true, msaa: Q.msaa }), pic0 = target2(gpu2, { label: "picture", size: Q.eyeRes, format: "rgba16float" }), PL = 8;
  const picture = texture3(gpu2, { kind: "2d", size: Q.eyeRes, format: "rgba16float", mipLevelCount: PL, usage: ["texture_binding", "copy_dst", "copy_src"] }), half2 = [];
  for (let l = 1; l < PL; l++) half2.push(target2(gpu2, { size: [Math.max(1, Q.eyeRes[0] >> l), Math.max(1, Q.eyeRes[1] >> l)], format: "rgba16float" }));
  const airN = Q.airN ?? 512, fluence = texture3(gpu2, { kind: "2d", size: [airN, airN], format: "rgba16float", usage: ["texture_binding", "copy_dst", "copy_src", "storage_binding"], label: "fluence" });
  const seedTex = texture3(gpu2, { kind: "2d", size: [216, 270], format: "rgba16float", usage: ["texture_binding", "copy_dst"] });
  const shadowT = target2(gpu2, { size: [1024, 1024], format: "r8unorm", depth: "depth32float" });
  const viewT = target2(gpu2, { label: "view", size: size ?? Q.eyeRes, colors: layers, depth: true, msaa: Q.msaa });
  const poseSh = await shader("pose");
  for (const [n, p] of Object.entries(pools2)) p.job = compute2(gpu2, poseSh, { label: "pose " + n, set: { bits: R.bits, vtx: R.vtx } });
  const reduceSh = await shader("reduce"), jBlocks = compute2(gpu2, reduceSh, { entry: "blocks", set: { picture: half2[1], seedTex, tmp: R.tmp, lamp: R.lamp } }), jClose = compute2(gpu2, reduceSh, { entry: "close", set: { lamp: R.lamp, tmp: R.tmp } });
  const jW = compute2(gpu2, await shader("weights"), { set: { basis: R.basis, lamp: R.lamp, w: R.w } }), jGlow = compute2(gpu2, await shader("glow"), { set: { coef: R.coef, scale: R.scale, w: R.w, lit: R.lit, n: [light.rows, 0, 0, 0] } });
  const copySh = await shader("copy"), halve = half2.map((t, i) => effect2(gpu2, copySh, { set: { src: i ? half2[i - 1] : pic0, lin: S2.lin } })), fitSh = await shader("fit"), fit2 = effect2(gpu2, fitSh, { set: { src: eyeT, lin: S2.lin } });
  const zero = [0, 0, 0, 0], camU = { eye: uniforms2(gpu2, camera({ eye: [0, 0, P.EYE.dist], at: [0, 0, 0] })), view: uniforms2(gpu2, camera({ eye: [0, 0, P.EYE.dist], at: [0, 0, 0] })) };
  const fl = (k) => [[...flat[k][0][0], ...flat[k][0][1]], [...flat[k][1], flat[k][2], 0]], [fd, fdt] = fl("D"), [fp, fpt] = fl("P");
  const state = {
    time: 0,
    morph: 1,
    skinOn: 1,
    glassOn: 0,
    key: [0, 0, 0.4, 0],
    keyCol: [1, 1, 1, 0.3],
    picOn: 1,
    exposure: 0.92,
    closed: 1,
    seed: 0,
    rate: 1,
    keep: 0,
    grab: 1,
    shadow: true,
    win: [0, 0, 12],
    onPane: 0,
    inGlass: 0,
    haze: 1,
    macro: 0,
    sub: 0.11,
    // the flatland stage
    dive: 0,
    diveAt: [0.5, 0.5],
    fade: 1,
    grain: 1,
    focus: null,
    aperture: 0
  };
  const scU = uniforms2(gpu2, { time: 0, morph: 1, skinOn: 1, glassOn: 0, pane: [D.hw, D.hh, P.Z0, P.GLASS], key: zero, keyCol: zero, flatD: fd, flatDt: fdt, flatP: fp, flatPt: fpt, picOn: 1, exposure: 1, closed: 1, spare: 0, tendons: zero, win: [0, 0, 12, 0], inGlass: 0, haze: 1, macro_: 0, sub_: 0.11 });
  const E2 = {
    V,
    gpu: gpu2,
    dev,
    P,
    D,
    M: M2,
    R,
    S: S2,
    maps,
    geo,
    light,
    pools: pools2,
    camU,
    scU,
    state,
    eyeT,
    viewT,
    pic0,
    picture,
    half: half2,
    shadowT,
    seedTex,
    fluence,
    airN,
    shader,
    quality: Q,
    image: image2,
    json: json2,
    upload,
    chain,
    shared: { cam: camU.view, sc: scU, vtx: R.vtx, lit: R.lit, lamp: R.lamp, picture, lin: S2.lin, keyShadow: shadowT.depth, cmp: S2.cmp, fluence },
    row: (pool, side = 0) => light.pools[pool][side]
  };
  E2.bind = (d, sh, over = {}) => {
    const names = new Set(sh.reflection.bindings.map((b) => b.name)), s = {};
    for (const [k, v] of Object.entries({ ...E2.shared, ...over })) if (names.has(k)) s[k] = v;
    d.set(s);
    return d;
  };
  E2.geometry = (name, extra = [], uv = true) => {
    const m = M2.meshes[name];
    if (!m) throw new Error("no mesh " + name);
    const buffers = [];
    const pad4 = (a, w) => {
      const n = a.length / w, o = new Uint16Array(n * 4);
      for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) o[4 * i + c] = a[w * i + c];
      return o;
    };
    if (m.vid) {
      buffers.push({ data: geo.get(name + ".v").map((v) => v + pools2[m.pool].base), attributes: { vid: "uint32" } });
      if (uv) buffers.push({ data: geo.get(name + ".uv"), attributes: { uv: "unorm16x2" } });
    }
    for (const k of extra) {
      if (k === "flat") {
        const has = /(skin|glove)[DP]$/.test(name), b = has ? b64(flat[/P$/.test(name) ? "vP" : "vD"]) : new Uint8Array(m.verts * 4);
        buffers.push({ data: new Uint16Array(b.slice().buffer), attributes: { flat_: "unorm16x2" } });
      } else if (k === "tan") {
        const t = geo.get(name + ".tan"), o = new Int8Array(t.length * 2);
        for (let i = 0; i < t.length / 2; i++) {
          o[4 * i] = t[2 * i];
          o[4 * i + 1] = t[2 * i + 1];
        }
        buffers.push({ data: o, stride: 4, attributes: { tan: "snorm8x2" } });
      } else if (k === "position") buffers.push({ data: pad4(geo.get(name + ".p"), 3), attributes: { position: "unorm16x4" } });
      else if (k === "normal") {
        const t = geo.get(name + ".n"), o = new Int8Array(t.length * 2);
        for (let i = 0; i < t.length / 2; i++) {
          o[4 * i] = t[2 * i];
          o[4 * i + 1] = t[2 * i + 1];
        }
        buffers.push({ data: o, stride: 4, attributes: { normal: "snorm8x2" } });
      } else buffers.push({ data: pad4(geo.get(name + "." + k), m[k].dim), attributes: { [k]: "unorm16x4" } });
    }
    return geometry2(gpu2, { label: name, buffers, indices: new Uint32Array(geo.get(name + ".i")) });
  };
  const NK = M2.keys, cat = (t) => {
    const k = (t / P.LOOP % 1 + 1) % 1 * NK, i = Math.floor(k), f = k - i, a = [-1, 0, 1, 2].map((d) => (i + d + NK) % NK), w = [0.5 * (-f + 2 * f * f - f ** 3), 0.5 * (2 - 5 * f * f + 3 * f ** 3), 0.5 * (f + 4 * f * f - 3 * f ** 3), 0.5 * (f ** 3 - f * f)];
    return { i, f, a, w };
  };
  E2.cat = cat;
  E2.weightsAt = (n, t) => {
    const { a, w } = cat(t), p = pools2[n], o = new Float32Array(p.rank);
    for (let j = 0; j < p.rank; j++) for (let q = 0; q < 4; q++) o[j] += w[q] * p.w[a[q]][j];
    return o;
  };
  const v4 = (a, n) => {
    const o = [];
    for (let i = 0; i < n; i++) o.push([a[4 * i] ?? 0, a[4 * i + 1] ?? 0, a[4 * i + 2] ?? 0, a[4 * i + 3] ?? 0]);
    return o;
  };
  E2.ringAt = (t) => {
    const { a, w } = cat(t), m = new Float32Array(16);
    for (let e = 0; e < 16; e++) for (let q = 0; q < 4; q++) m[e] += w[q] * M2.ring[a[q]][e];
    for (let c = 0; c < 3; c++) {
      const l = Math.hypot(m[4 * c], m[4 * c + 1], m[4 * c + 2]);
      for (let r = 0; r < 3; r++) m[4 * c + r] /= l;
    }
    return m;
  };
  const mods = E2.mods = [];
  for (const m of modules) {
    onStage(m.name ?? "module");
    const o = await m(E2);
    mods.push(o);
    E2[o.name] = o;
  }
  const orders = ["opaque", "cloth", "late"];
  const flatland = () => state.macro >= 1, needs = (m) => !flatland() || m.name === "thread" || m.name === "air" || m.name === "lens";
  const scene = (f, tg, view, cam) => {
    f.pass({ target: tg, clear: [0, 0, 0, 0] }, (p) => {
      for (const o of orders) for (const m of mods) if (needs(m)) m[o]?.(p, view, cam);
    });
  };
  E2.view = null;
  const EYE = { eye: [0, 0, P.EYE.dist], at: [0, 0, 0], fov: P.EYE.fov, aspect: P.ASPECT };
  E2.encode = (f, over = {}) => {
    const s = Object.assign(state, over), t = s.time, c = cat(t), own = !!E2.view;
    scU.set({ time: t, morph: s.morph, skinOn: s.skinOn, glassOn: s.glassOn, key: s.key, keyCol: s.keyCol, picOn: s.picOn, exposure: s.exposure, closed: s.closed, win: [...s.win, s.onPane], inGlass: s.inGlass, haze: s.haze, macro_: s.macro, sub_: s.sub });
    E2.eyeCam = camera({ ...EYE, res: Q.eyeRes, isEye: 1 });
    camU.eye.set(E2.eyeCam);
    E2.viewCam = camera({ ...EYE, ...own ? { aspect: viewT.size[0] / viewT.size[1], ...E2.view } : {}, res: viewT.size, isEye: own ? 0 : 1 });
    camU.view.set(E2.viewCam);
    for (const m of mods) m.update?.(t, s, E2.viewCam);
    const k = (t / P.LOOP % 1 + 1) % 1 * 12, k0 = Math.floor(k) % 12;
    if (!flatland()) f.computePass((p) => {
      for (const [n, q] of Object.entries(pools2)) {
        const wn = new Float32Array(q.nrank);
        for (let j = 0; j < q.nrank; j++) for (let z = 0; z < 4; z++) wn[j] += c.w[z] * q.wn[c.a[z]][j];
        q.job.set({ pool: { base: q.base, count: q.count, bits: q.bits, stride: q.stride, rank: q.rank, nrank: q.nrank, nofs: q.nofs, pad: 0, lo: [...q.lo, 0], size: [...q.size, 0], w: v4(E2.weightsAt(n, t), 4), wn: v4(wn, 4) } });
        p.dispatch(q.job, Math.ceil(q.count / 128));
      }
      jW.set({ at: { k0, k1: (k0 + 1) % 12, f: k - Math.floor(k), pad: 0 } });
      p.dispatch(jW, 4);
      const g = Math.ceil(light.rows / 128);
      p.dispatch(jGlow, Math.min(g, 8192), Math.ceil(g / 8192));
      for (const m of mods) m.compute?.(p, s);
    });
    for (const m of mods) if (needs(m)) m.pre?.(f, s);
    if (own) scene(f, eyeT, "eye", camU.eye);
    scene(f, viewT, "view", camU.view);
    fit2.set({ src: own ? eyeT : viewT });
    f.pass(pic0, fit2);
    halve.forEach((e, i) => f.pass(half2[i], e));
    const hat = s.keyCol.slice(0, 3).map((q) => q * s.key[3] * s.keyCol[3] * Math.PI / (D.tent * D.tent));
    const lp = { rate: s.rate, closed: s.closed, seed: s.seed, keep: s.keep, grab: s.grab, p0: 0, p1: 0, p2: 0, white: [...P.WHITE, P.LAMP], key: s.key, keyHat: [...hat, 0], pane: [D.hw, D.hh, P.Z0, 0] };
    jBlocks.set({ lp });
    jClose.set({ lp });
    f.computePass((p) => {
      p.dispatch(jBlocks, 45);
      p.dispatch(jClose, 1);
    });
    for (const m of mods) m.post?.(f, s);
  };
  E2.after = () => {
    const enc = dev.createCommandEncoder();
    [pic0, ...half2].forEach((t, i) => enc.copyTextureToTexture({ texture: t.color.gpu }, { texture: picture.gpu, mipLevel: i }, t.size));
    dev.queue.submit([enc.finish()]);
  };
  E2.turn = (over = {}, extra) => {
    const f = V.frame(gpu2, (q) => {
      E2.encode(q, over);
      extra?.(q);
    });
    E2.after();
    return f;
  };
  E2.setLamp = (a) => R.lamp.write(a);
  E2.resize = (w, h) => {
    if (viewT.size[0] !== w || viewT.size[1] !== h) viewT.resize([w, h]);
  };
  E2.readLamp = async () => new Float32Array(await R.lamp.read());
  return E2;
}

// src/clock.js
var LENGTH = 130;
var BEATS = {
  dark: [0, 2],
  // black
  pixel: [2, 6],
  // one pixel, far away, in the middle of nothing
  closer: [6, 14],
  // we go to it; white opens into red, green, blue
  threads: [14, 30],
  // light running through the glass among the threads; the lamp drifts
  pattern: [30, 40],
  // pull back: a whole glove, lying flat
  depth: [40, 54],
  // one more number: it fills, curls, becomes a hand (skin from 46)
  alone: [54, 58],
  // the hand, lit by the one pixel. Hard shadows
  rule: [58, 72],
  // what the screen shows, lights. Passes at PASS below
  alive: [66, 82],
  // the hand moves; the picture holds
  side: [82, 106],
  // walk round: the photograph is a sheet of light. 94..98 from behind, against the lamp
  pearl: [106, 116],
  // the picture is in the pearl
  dive: [116, 128],
  // a digital zoom into that highlight: squares, one square, three lamps
  end: [128, 130]
  // one pixel, black. = 0
};
var PASS = [58, 60.4, 62.4, 64, 65.3, 66.4, 67.3, 68, 68.6, 69.1, 69.5, 69.9, 70.2, 70.5, 70.8, 71];

// src/film.js
var sat = (x) => Math.min(1, Math.max(0, x));
var lin = (a, b, t) => sat((t - a) / (b - a));
var S = (a, b, t) => {
  const q = lin(a, b, t);
  return q * q * (3 - 2 * q);
};
var SS = (a, b, t) => {
  const q = lin(a, b, t);
  return q ** 3 * (q * (q * 6 - 15) + 10);
};
var mix = (a, b, q) => a + (b - a) * q;
function curve(knots) {
  const n = knots.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((knots[i + 1][1] - knots[i][1]) / (knots[i + 1][0] - knots[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? 0 : i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (t) => {
    if (t <= knots[0][0]) return knots[0][1];
    if (t >= knots[n - 1][0]) return knots[n - 1][1];
    let i = 0;
    while (t > knots[i + 1][0]) i++;
    const h = knots[i + 1][0] - knots[i][0], q = (t - knots[i][0]) / h, q2 = q * q, q3 = q2 * q;
    return (2 * q3 - 3 * q2 + 1) * knots[i][1] + (q3 - 2 * q2 + q) * h * m[i] + (-2 * q3 + 3 * q2) * knots[i + 1][1] + (q3 - q2) * h * m[i + 1];
  };
}
var orbit = (az, el, d, at) => {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d];
};
var AZ = curve([[82, 0], [86.2, -34], [90.6, -66], [93.6, -84], [96.6, -128], [100.2, -188], [102.6, -254], [104.4, -318], [106.6, -360]]);
var EL = curve([[82, 0], [88, 7], [93.5, 4], [98, 8], [102, 5], [106.6, 0]]);
var DIST = curve([[82, 730.7], [89, 880], [94, 860], [98.5, 800], [102.5, 860], [106.6, 730.7]]);
var ATZ = curve([[82, 20], [90, 26], [98, 6], [106.6, 20]]);
var PUSH = curve([[106.6, 0], [111.6, 1], [113.4, 1], [116.6, 0]]);
var PEARL = { at: [44.5, 26, 34], from: [70, 38, 300], uv: [0.755, 0.41] };
var WARM = [1, 0.86, 0.72];
var HAND = curve([[0, 0], [66, 0], [70, 1.2], [80, 10.6], [116, 40], [130, 40]]);
function film(t02, { start: start2 = [-52, 26], thread: thread2 } = {}) {
  const t = (t02 % LENGTH + LENGTH) % LENGTH, s = { t, time: HAND(t) % P.LOOP, closed: 0, picOn: 0, speed: 1e3, seed: 0, keep: 0, glassOn: 0, haze: 0, exposure: 0.92, dive: 0, diveAt: PEARL.uv, fade: 1, grain: 1, focus: null, aperture: 0, macro: 0, onPane: 0, inGlass: 0, numbers: 0, alone: 0, glow: 1, warm: 0, morph: 0, skinOn: 0, sub: 0.11, win: [0, 0, D.hh] };
  let view = null;
  let key = [...start2, 0.3, 1];
  const LIFT = 45.8;
  if (t < LIFT) {
    const p = thread2?.path?.(t, { start: start2 });
    if (p) Object.assign(s, { win: p.win, sub: p.sub, macro: p.macro, inGlass: p.inGlass, glow: p.glow }), key = p.key;
    else {
      s.macro = 1;
      s.win = [start2[0], start2[1], Math.exp(mix(Math.log(D.hh), Math.log(10), SS(6, 16, t) - SS(30, 40, t)))];
      s.inGlass = 1;
    }
    s.onPane = 1;
    s.haze = 1;
    s.macro *= 1 - S(43.2, LIFT, t);
    s.inGlass *= 1 - S(43.4, LIFT, t);
  } else {
    const p = thread2?.path?.(LIFT, { start: start2 });
    if (p) key = p.key;
    s.haze = 0.9 * S(LIFT, 49, t);
  }
  s.morph = SS(BEATS.depth[0], BEATS.depth[1] - 1, t);
  s.skinOn = S(45.5, 51, t);
  const kx = mix(key[0], start2[0], S(LIFT, 53, t)), ky = mix(key[1], start2[1], S(LIFT, 53, t));
  key = [kx, ky, 0.3, 1 - S(PASS[0] + 0.05, PASS[0] + 1.2, t)];
  let passes = 0;
  s.speed = 1e3;
  if (t >= PASS[0] - 0.1) {
    s.closed = 1;
    s.picOn = S(PASS[0], PASS[0] + 1, t);
    for (const [i, p] of PASS.entries()) if (t >= p) {
      passes = i + 1;
      s.speed = i === PASS.length - 1 ? 1e3 : 4.6 / Math.min(0.62, PASS[i + 1] - p);
    }
    if (t < PASS[0]) s.speed = 0;
    if (passes === 1) {
      const T2 = 1.2, w2 = Math.exp(-6 * (1 - lin(PASS[0], PASS[0] + T2, t)));
      s.speed = Math.min(60, 6 / T2 * w2 / (1 - w2 + 1e-4));
      s.picOn = w2;
    }
    if (t > PASS.at(-1)) passes = PASS.length + Math.floor((t - PASS.at(-1)) * 60);
  }
  s.passes = passes;
  if (t >= 56) s.haze = 0.9;
  const w = t >= BEATS.side[0] && t < 106.6;
  if (w) {
    const at = [0, 0, ATZ(t)], az = AZ(t);
    view = { eye: orbit(az, EL(t), DIST(t), at), at, fov: 20, near: 20 };
    const back = S(88, 126, -az) * (1 - S(236, 282, -az));
    s.warm = back;
    s.exposure = 0.92 - 0.2 * back;
    s.az = az;
    s.glassOn = Math.min(S(82, 83.2, t), 1 - S(105.8, 106.6, t));
    if (Math.abs(az) < 0.02 || Math.abs(az + 360) < 0.02) view = null;
  }
  if (t >= 106.6 && t < 116.6) {
    const q = PUSH(t);
    if (q > 1e-4) {
      const e = [0, 1, 2].map((i) => mix([0, 0, P.EYE.dist][i], PEARL.from[i], q)), a = [0, 1, 2].map((i) => mix(0, PEARL.at[i], Math.min(1, q * 1.25)));
      view = { eye: e, at: a, fov: mix(20, 7.5, q), near: 20 };
      s.aperture = 0.01 * q;
      s.focus = Math.hypot(...e.map((x, i) => x - PEARL.at[i]));
    }
  }
  if (t >= BEATS.dive[0]) {
    const q = (t - 116.6) / (127 - 116.6);
    const g = sat(q), a = 0.12;
    s.dive = 13.2 * (g < a ? g * g / (2 * a) : g - a / 2) / (1 - a / 2);
    s.numbers = S(121.6, 122.6, t) * (1 - S(124.2, 125.2, t));
    s.alone = S(126.2, 128, t);
    s.haze = 0.9 * (1 - S(117, 119, t));
    s.grain = 1 - S(118, 121, t);
  }
  const flick = 1;
  s.key = key;
  s.keyCol = [...WARM.map((c) => c * 900 * flick), 0.35];
  s.fade = S(1.9, 2.5, t) * (1 - S(128, 129.1, t));
  if (t < 2) s.key[3] = 0;
  return { s, view, passes };
}
var LINES = [
  { t: [2.6, 6.2], math: "one", text: "One pixel." },
  { t: [8.6, 13.4], math: "rgb", text: "White is three lamps,\nstanding close together." },
  { t: [15.2, 20.4], math: "join", text: "Light goes wherever\nnothing stops it." },
  { t: [22.2, 28.6], math: "pairs", text: "Every point of the glass\nlights every other point." },
  { t: [32.6, 38.4], math: "flat", text: "A glove, lying flat.\nIt has no thickness at all." },
  { t: [41.2, 47], math: "depth", text: "Give each point\none more number." },
  { t: [58.2, 63], math: "rule", text: "Whatever the screen lights,\nthe screen shows." },
  { t: [63.8, 68.4], math: "loop", text: "Whatever it shows, lights." },
  { t: [69.4, 74], math: "eigen", text: "Nobody painted this picture.\nIt is its own lamp." },
  { t: [74.6, 77.6], math: "modes", text: "Eight numbers a moment\nmove the hand." },
  { t: [78.2, 82.6], math: "any", text: "You began with one pixel.\nAny other would have ended here." },
  { t: [87.6, 93.4], math: "surface", text: "This is the picture.\nThat is what it lights." },
  { t: [108.8, 114.2], math: "mirror", text: "The picture is in the pearl, too." },
  { t: [117.6, 121], math: "crop", text: "Closer." },
  { t: [122, 126], math: "numbers", text: "There is no hand in here." }
];

// src/math.json
var math_default = { one: { tex: "I_0=\\delta_p", svg: '<svg style="vertical-align: -0.65ex;" xmlns="http://www.w3.org/2000/svg" width="6.997ex" height="2.272ex" viewBox="0 -717 3092.8 1004.2"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(473,-150) scale(0.707)"><path d="M96 585Q152 666 249 666Q297 666 345 640T423 548Q460 465 460 320Q460 165 417 83Q397 41 362 16T301 -15T250 -22Q224 -22 198 -16T137 16T82 83Q39 165 39 320Q39 494 96 585ZM321 597Q291 629 250 629Q208 629 178 597Q153 571 145 525T137 333Q137 175 145 125T181 46Q209 16 250 16Q290 16 318 46Q347 76 354 130T362 333Q362 478 354 524T321 597Z"></path></g></g><g transform="translate(1154.3,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(2210.1,0)"><g><path d="M195 609Q195 656 227 686T302 717Q319 716 351 709T407 697T433 690Q451 682 451 662Q451 644 438 628T403 612Q382 612 348 641T288 671T249 657T235 628Q235 584 334 463Q401 379 401 292Q401 169 340 80T205 -10H198Q127 -10 83 36T36 153Q36 286 151 382Q191 413 252 434Q252 435 245 449T230 481T214 521T201 566T195 609ZM112 130Q112 83 136 55T204 27Q233 27 256 51T291 111T309 178T316 232Q316 267 309 298T295 344T269 400L259 396Q215 381 183 342T137 256T118 179T112 130Z"></path></g><g transform="translate(477,-150) scale(0.707)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g></g></g></svg>' }, rgb: { tex: "\\delta_p=\\class{r}{r}+\\class{g}{g}+\\class{b}{b}", svg: '<svg style="vertical-align: -0.65ex;" xmlns="http://www.w3.org/2000/svg" width="13.616ex" height="2.272ex" viewBox="0 -717 6018.1 1004.2"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><g><path d="M195 609Q195 656 227 686T302 717Q319 716 351 709T407 697T433 690Q451 682 451 662Q451 644 438 628T403 612Q382 612 348 641T288 671T249 657T235 628Q235 584 334 463Q401 379 401 292Q401 169 340 80T205 -10H198Q127 -10 83 36T36 153Q36 286 151 382Q191 413 252 434Q252 435 245 449T230 481T214 521T201 566T195 609ZM112 130Q112 83 136 55T204 27Q233 27 256 51T291 111T309 178T316 232Q316 267 309 298T295 344T269 400L259 396Q215 381 183 342T137 256T118 179T112 130Z"></path></g><g transform="translate(477,-150) scale(0.707)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g><g transform="translate(1160.5,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g class=" r" transform="translate(2216.2,0)"><path d="M21 287Q22 290 23 295T28 317T38 348T53 381T73 411T99 433T132 442Q161 442 183 430T214 408T225 388Q227 382 228 382T236 389Q284 441 347 441H350Q398 441 422 400Q430 381 430 363Q430 333 417 315T391 292T366 288Q346 288 334 299T322 328Q322 376 378 392Q356 405 342 405Q286 405 239 331Q229 315 224 298T190 165Q156 25 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 114 189T154 366Q154 405 128 405Q107 405 92 377T68 316T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(2889.5,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g class=" g" transform="translate(3889.7,0)"><path d="M311 43Q296 30 267 15T206 0Q143 0 105 45T66 160Q66 265 143 353T314 442Q361 442 401 394L404 398Q406 401 409 404T418 412T431 419T447 422Q461 422 470 413T480 394Q480 379 423 152T363 -80Q345 -134 286 -169T151 -205Q10 -205 10 -137Q10 -111 28 -91T74 -71Q89 -71 102 -80T116 -111Q116 -121 114 -130T107 -144T99 -154T92 -162L90 -164H91Q101 -167 151 -167Q189 -167 211 -155Q234 -144 254 -122T282 -75Q288 -56 298 -13Q311 35 311 43ZM384 328L380 339Q377 350 375 354T369 368T359 382T346 393T328 402T306 405Q262 405 221 352Q191 313 171 233T151 117Q151 38 213 38Q269 38 323 108L331 118L384 328Z"></path></g><g transform="translate(4588.9,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g class=" b" transform="translate(5589.1,0)"><path d="M73 647Q73 657 77 670T89 683Q90 683 161 688T234 694Q246 694 246 685T212 542Q204 508 195 472T180 418L176 399Q176 396 182 402Q231 442 283 442Q345 442 383 396T422 280Q422 169 343 79T173 -11Q123 -11 82 27T40 150V159Q40 180 48 217T97 414Q147 611 147 623T109 637Q104 637 101 637H96Q86 637 83 637T76 640T73 647ZM336 325V331Q336 405 275 405Q258 405 240 397T207 376T181 352T163 330L157 322L136 236Q114 150 114 114Q114 66 138 42Q154 26 178 26Q211 26 245 58Q270 81 285 114T318 219Q336 291 336 325Z"></path></g></g></g></svg>' }, join: { tex: "F=F_2+T_2F_1\\qquad B=B_1+T_1B_2\\qquad T=T_1T_2", svg: '<svg style="vertical-align: -0.339ex;" xmlns="http://www.w3.org/2000/svg" width="48.167ex" height="1.885ex" viewBox="0 -683 21290 833"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M48 1Q31 1 31 11Q31 13 34 25Q38 41 42 43T65 46Q92 46 125 49Q139 52 144 61Q146 66 215 342T285 622Q285 629 281 629Q273 632 228 634H197Q191 640 191 642T193 659Q197 676 203 680H742Q749 676 749 669Q749 664 736 557T722 447Q720 440 702 440H690Q683 445 683 453Q683 454 686 477T689 530Q689 560 682 579T663 610T626 626T575 633T503 634H480Q398 633 393 631Q388 629 386 623Q385 622 352 492L320 363H375Q378 363 398 363T426 364T448 367T472 374T489 386Q502 398 511 419T524 457T529 475Q532 480 548 480H560Q567 475 567 470Q567 467 536 339T502 207Q500 200 482 200H470Q463 206 463 212Q463 215 468 234T473 274Q473 303 453 310T364 317H309L277 190Q245 66 245 60Q245 46 334 46H359Q365 40 365 39T363 19Q359 6 353 0H336Q295 2 185 2Q120 2 86 2T48 1Z"></path></g><g transform="translate(1026.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(2082.6,0)"><g><path d="M48 1Q31 1 31 11Q31 13 34 25Q38 41 42 43T65 46Q92 46 125 49Q139 52 144 61Q146 66 215 342T285 622Q285 629 281 629Q273 632 228 634H197Q191 640 191 642T193 659Q197 676 203 680H742Q749 676 749 669Q749 664 736 557T722 447Q720 440 702 440H690Q683 445 683 453Q683 454 686 477T689 530Q689 560 682 579T663 610T626 626T575 633T503 634H480Q398 633 393 631Q388 629 386 623Q385 622 352 492L320 363H375Q378 363 398 363T426 364T448 367T472 374T489 386Q502 398 511 419T524 457T529 475Q532 480 548 480H560Q567 475 567 470Q567 467 536 339T502 207Q500 200 482 200H470Q463 206 463 212Q463 215 468 234T473 274Q473 303 453 310T364 317H309L277 190Q245 66 245 60Q245 46 334 46H359Q365 40 365 39T363 19Q359 6 353 0H336Q295 2 185 2Q120 2 86 2T48 1Z"></path></g><g transform="translate(676,-150) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><g transform="translate(3384.3,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g transform="translate(4384.6,0)"><g><path d="M40 437Q21 437 21 445Q21 450 37 501T71 602L88 651Q93 669 101 677H569H659Q691 677 697 676T704 667Q704 661 687 553T668 444Q668 437 649 437Q640 437 637 437T631 442L629 445Q629 451 635 490T641 551Q641 586 628 604T573 629Q568 630 515 631Q469 631 457 630T439 622Q438 621 368 343T298 60Q298 48 386 46Q418 46 427 45T436 36Q436 31 433 22Q429 4 424 1L422 0Q419 0 415 0Q410 0 363 1T228 2Q99 2 64 0H49Q43 6 43 9T45 27Q49 40 55 46H83H94Q174 46 189 55Q190 56 191 56Q196 59 201 76T241 233Q258 301 269 344Q339 619 339 625Q339 630 310 630H279Q212 630 191 624Q146 614 121 583T67 467Q60 445 57 441T43 437H40Z"></path></g><g transform="translate(617,-150) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><g transform="translate(5405.1,0)"><g><path d="M48 1Q31 1 31 11Q31 13 34 25Q38 41 42 43T65 46Q92 46 125 49Q139 52 144 61Q146 66 215 342T285 622Q285 629 281 629Q273 632 228 634H197Q191 640 191 642T193 659Q197 676 203 680H742Q749 676 749 669Q749 664 736 557T722 447Q720 440 702 440H690Q683 445 683 453Q683 454 686 477T689 530Q689 560 682 579T663 610T626 626T575 633T503 634H480Q398 633 393 631Q388 629 386 623Q385 622 352 492L320 363H375Q378 363 398 363T426 364T448 367T472 374T489 386Q502 398 511 419T524 457T529 475Q532 480 548 480H560Q567 475 567 470Q567 467 536 339T502 207Q500 200 482 200H470Q463 206 463 212Q463 215 468 234T473 274Q473 303 453 310T364 317H309L277 190Q245 66 245 60Q245 46 334 46H359Q365 40 365 39T363 19Q359 6 353 0H336Q295 2 185 2Q120 2 86 2T48 1Z"></path></g><g transform="translate(676,-150) scale(0.707)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g><g transform="translate(6484.7,0)"><g></g></g><g transform="translate(8484.7,0)"><path d="M231 637Q204 637 199 638T194 649Q194 676 205 682Q206 683 335 683Q594 683 608 681Q671 671 713 636T756 544Q756 480 698 429T565 360L555 357Q619 348 660 311T702 219Q702 146 630 78T453 1Q446 0 242 0Q42 0 39 2Q35 5 35 10Q35 17 37 24Q42 43 47 45Q51 46 62 46H68Q95 46 128 49Q142 52 147 61Q150 65 219 339T288 628Q288 635 231 637ZM649 544Q649 574 634 600T585 634Q578 636 493 637Q473 637 451 637T416 636H403Q388 635 384 626Q382 622 352 506Q352 503 351 500L320 374H401Q482 374 494 376Q554 386 601 434T649 544ZM595 229Q595 273 572 302T512 336Q506 337 429 337Q311 337 310 336Q310 334 293 263T258 122L240 52Q240 48 252 48T333 46Q422 46 429 47Q491 54 543 105T595 229Z"></path></g><g transform="translate(9521.4,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(10577.2,0)"><g><path d="M231 637Q204 637 199 638T194 649Q194 676 205 682Q206 683 335 683Q594 683 608 681Q671 671 713 636T756 544Q756 480 698 429T565 360L555 357Q619 348 660 311T702 219Q702 146 630 78T453 1Q446 0 242 0Q42 0 39 2Q35 5 35 10Q35 17 37 24Q42 43 47 45Q51 46 62 46H68Q95 46 128 49Q142 52 147 61Q150 65 219 339T288 628Q288 635 231 637ZM649 544Q649 574 634 600T585 634Q578 636 493 637Q473 637 451 637T416 636H403Q388 635 384 626Q382 622 352 506Q352 503 351 500L320 374H401Q482 374 494 376Q554 386 601 434T649 544ZM595 229Q595 273 572 302T512 336Q506 337 429 337Q311 337 310 336Q310 334 293 263T258 122L240 52Q240 48 252 48T333 46Q422 46 429 47Q491 54 543 105T595 229Z"></path></g><g transform="translate(792,-150) scale(0.707)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g><g transform="translate(11995,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g transform="translate(12995.2,0)"><g><path d="M40 437Q21 437 21 445Q21 450 37 501T71 602L88 651Q93 669 101 677H569H659Q691 677 697 676T704 667Q704 661 687 553T668 444Q668 437 649 437Q640 437 637 437T631 442L629 445Q629 451 635 490T641 551Q641 586 628 604T573 629Q568 630 515 631Q469 631 457 630T439 622Q438 621 368 343T298 60Q298 48 386 46Q418 46 427 45T436 36Q436 31 433 22Q429 4 424 1L422 0Q419 0 415 0Q410 0 363 1T228 2Q99 2 64 0H49Q43 6 43 9T45 27Q49 40 55 46H83H94Q174 46 189 55Q190 56 191 56Q196 59 201 76T241 233Q258 301 269 344Q339 619 339 625Q339 630 310 630H279Q212 630 191 624Q146 614 121 583T67 467Q60 445 57 441T43 437H40Z"></path></g><g transform="translate(617,-150) scale(0.707)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g><g transform="translate(14015.8,0)"><g><path d="M231 637Q204 637 199 638T194 649Q194 676 205 682Q206 683 335 683Q594 683 608 681Q671 671 713 636T756 544Q756 480 698 429T565 360L555 357Q619 348 660 311T702 219Q702 146 630 78T453 1Q446 0 242 0Q42 0 39 2Q35 5 35 10Q35 17 37 24Q42 43 47 45Q51 46 62 46H68Q95 46 128 49Q142 52 147 61Q150 65 219 339T288 628Q288 635 231 637ZM649 544Q649 574 634 600T585 634Q578 636 493 637Q473 637 451 637T416 636H403Q388 635 384 626Q382 622 352 506Q352 503 351 500L320 374H401Q482 374 494 376Q554 386 601 434T649 544ZM595 229Q595 273 572 302T512 336Q506 337 429 337Q311 337 310 336Q310 334 293 263T258 122L240 52Q240 48 252 48T333 46Q422 46 429 47Q491 54 543 105T595 229Z"></path></g><g transform="translate(792,-150) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><g transform="translate(15211.3,0)"><g></g></g><g transform="translate(17211.3,0)"><path d="M40 437Q21 437 21 445Q21 450 37 501T71 602L88 651Q93 669 101 677H569H659Q691 677 697 676T704 667Q704 661 687 553T668 444Q668 437 649 437Q640 437 637 437T631 442L629 445Q629 451 635 490T641 551Q641 586 628 604T573 629Q568 630 515 631Q469 631 457 630T439 622Q438 621 368 343T298 60Q298 48 386 46Q418 46 427 45T436 36Q436 31 433 22Q429 4 424 1L422 0Q419 0 415 0Q410 0 363 1T228 2Q99 2 64 0H49Q43 6 43 9T45 27Q49 40 55 46H83H94Q174 46 189 55Q190 56 191 56Q196 59 201 76T241 233Q258 301 269 344Q339 619 339 625Q339 630 310 630H279Q212 630 191 624Q146 614 121 583T67 467Q60 445 57 441T43 437H40Z"></path></g><g transform="translate(18193.1,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(19248.9,0)"><g><path d="M40 437Q21 437 21 445Q21 450 37 501T71 602L88 651Q93 669 101 677H569H659Q691 677 697 676T704 667Q704 661 687 553T668 444Q668 437 649 437Q640 437 637 437T631 442L629 445Q629 451 635 490T641 551Q641 586 628 604T573 629Q568 630 515 631Q469 631 457 630T439 622Q438 621 368 343T298 60Q298 48 386 46Q418 46 427 45T436 36Q436 31 433 22Q429 4 424 1L422 0Q419 0 415 0Q410 0 363 1T228 2Q99 2 64 0H49Q43 6 43 9T45 27Q49 40 55 46H83H94Q174 46 189 55Q190 56 191 56Q196 59 201 76T241 233Q258 301 269 344Q339 619 339 625Q339 630 310 630H279Q212 630 191 624Q146 614 121 583T67 467Q60 445 57 441T43 437H40Z"></path></g><g transform="translate(617,-150) scale(0.707)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g><g transform="translate(20269.4,0)"><g><path d="M40 437Q21 437 21 445Q21 450 37 501T71 602L88 651Q93 669 101 677H569H659Q691 677 697 676T704 667Q704 661 687 553T668 444Q668 437 649 437Q640 437 637 437T631 442L629 445Q629 451 635 490T641 551Q641 586 628 604T573 629Q568 630 515 631Q469 631 457 630T439 622Q438 621 368 343T298 60Q298 48 386 46Q418 46 427 45T436 36Q436 31 433 22Q429 4 424 1L422 0Q419 0 415 0Q410 0 363 1T228 2Q99 2 64 0H49Q43 6 43 9T45 27Q49 40 55 46H83H94Q174 46 189 55Q190 56 191 56Q196 59 201 76T241 233Q258 301 269 344Q339 619 339 625Q339 630 310 630H279Q212 630 191 624Q146 614 121 583T67 467Q60 445 57 441T43 437H40Z"></path></g><g transform="translate(617,-150) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g></g></g></svg>' }, pairs: { tex: "\\Phi=\\frac{\\partial E}{\\partial\\eta}\\qquad 512^2\\times512^2=68\\,719\\,476\\,736", svg: '<svg style="vertical-align: -2.041ex;" xmlns="http://www.w3.org/2000/svg" width="41.302ex" height="5.188ex" viewBox="0 -1391 18255.7 2293"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M312 622Q310 623 307 625T303 629T297 631T286 634T270 635T246 636T211 637H184V683H196Q220 680 361 680T526 683H538V637H511Q468 637 447 635T422 631T411 622V533L425 531Q525 519 595 466T665 342Q665 301 642 267T583 209T506 172T425 152L411 150V61Q417 55 421 53T447 48T511 46H538V0H526Q502 3 361 3T196 0H184V46H211Q231 46 245 46T270 47T286 48T297 51T303 54T307 57T312 61V150H310Q309 151 289 153T232 166T160 195Q149 201 136 210T103 238T69 284T56 342Q56 414 128 467T294 530Q309 532 310 533H312V622ZM170 342Q170 207 307 188H312V495H309Q301 495 282 491T231 469T186 423Q170 389 170 342ZM415 188Q487 199 519 236T551 342Q551 384 539 414T507 459T470 481T434 491T415 495H410V188H415Z"></path></g><g transform="translate(999.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(2055.6,0)"><g transform="translate(220,676)"><g><path d="M202 508Q179 508 169 520T158 547Q158 557 164 577T185 624T230 675T301 710L333 715H345Q378 715 384 714Q447 703 489 661T549 568T566 457Q566 362 519 240T402 53Q321 -22 223 -22Q123 -22 73 56Q42 102 42 148V159Q42 276 129 370T322 465Q383 465 414 434T455 367L458 378Q478 461 478 515Q478 603 437 639T344 676Q266 676 223 612Q264 606 264 572Q264 547 246 528T202 508ZM430 306Q430 372 401 400T333 428Q270 428 222 382Q197 354 183 323T150 221Q132 149 132 116Q132 21 232 21Q244 21 250 22Q327 35 374 112Q389 137 409 196T430 306Z"></path></g><g transform="translate(566,0)"><path d="M492 213Q472 213 472 226Q472 230 477 250T482 285Q482 316 461 323T364 330H312Q311 328 277 192T243 52Q243 48 254 48T334 46Q428 46 458 48T518 61Q567 77 599 117T670 248Q680 270 683 272Q690 274 698 274Q718 274 718 261Q613 7 608 2Q605 0 322 0H133Q31 0 31 11Q31 13 34 25Q38 41 42 43T65 46Q92 46 125 49Q139 52 144 61Q146 66 215 342T285 622Q285 629 281 629Q273 632 228 634H197Q191 640 191 642T193 659Q197 676 203 680H757Q764 676 764 669Q764 664 751 557T737 447Q735 440 717 440H705Q698 445 698 453L701 476Q704 500 704 528Q704 558 697 578T678 609T643 625T596 632T532 634H485Q397 633 392 631Q388 629 386 622Q385 619 355 499T324 377Q347 376 372 376H398Q464 376 489 391T534 472Q538 488 540 490T557 493Q562 493 565 493T570 492T572 491T574 487T577 483L544 351Q511 218 508 216Q505 213 492 213Z"></path></g></g><g transform="translate(353.5,-686)"><g><path d="M202 508Q179 508 169 520T158 547Q158 557 164 577T185 624T230 675T301 710L333 715H345Q378 715 384 714Q447 703 489 661T549 568T566 457Q566 362 519 240T402 53Q321 -22 223 -22Q123 -22 73 56Q42 102 42 148V159Q42 276 129 370T322 465Q383 465 414 434T455 367L458 378Q478 461 478 515Q478 603 437 639T344 676Q266 676 223 612Q264 606 264 572Q264 547 246 528T202 508ZM430 306Q430 372 401 400T333 428Q270 428 222 382Q197 354 183 323T150 221Q132 149 132 116Q132 21 232 21Q244 21 250 22Q327 35 374 112Q389 137 409 196T430 306Z"></path></g><g transform="translate(566,0)"><path d="M21 287Q22 290 23 295T28 317T38 348T53 381T73 411T99 433T132 442Q156 442 175 435T205 417T221 395T229 376L231 369Q231 367 232 367L243 378Q304 442 382 442Q436 442 469 415T503 336V326Q503 302 439 53Q381 -182 377 -189Q364 -216 332 -216Q319 -216 310 -208T299 -186Q299 -177 358 57L420 307Q423 322 423 345Q423 404 379 404H374Q288 404 229 303L222 291L189 157Q156 26 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 114 189T154 366Q154 405 128 405Q107 405 92 377T68 316T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g></g><rect width="1530" height="60" x="120" y="220"></rect></g><g transform="translate(3825.6,0)"><g></g></g><g transform="translate(5825.6,0)"><g><path d="M164 157Q164 133 148 117T109 101H102Q148 22 224 22Q294 22 326 82Q345 115 345 210Q345 313 318 349Q292 382 260 382H254Q176 382 136 314Q132 307 129 306T114 304Q97 304 95 310Q93 314 93 485V614Q93 664 98 664Q100 666 102 666Q103 666 123 658T178 642T253 634Q324 634 389 662Q397 666 402 666Q410 666 410 648V635Q328 538 205 538Q174 538 149 544L139 546V374Q158 388 169 396T205 412T256 420Q337 420 393 355T449 201Q449 109 385 44T229 -22Q148 -22 99 32T50 154Q50 178 61 192T84 210T107 214Q132 214 148 197T164 157Z"></path><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z" transform="translate(500,0)"></path><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z" transform="translate(1000,0)"></path></g><g transform="translate(1533,413) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><g transform="translate(7984.3,0)"><path d="M630 29Q630 9 609 9Q604 9 587 25T493 118L389 222L284 117Q178 13 175 11Q171 9 168 9Q160 9 154 15T147 29Q147 36 161 51T255 146L359 250L255 354Q174 435 161 449T147 471Q147 480 153 485T168 490Q173 490 175 489Q178 487 284 383L389 278L493 382Q570 459 587 475T609 491Q630 491 630 471Q630 464 620 453T522 355L418 250L522 145Q606 61 618 48T630 29Z"></path></g><g transform="translate(8984.6,0)"><g><path d="M164 157Q164 133 148 117T109 101H102Q148 22 224 22Q294 22 326 82Q345 115 345 210Q345 313 318 349Q292 382 260 382H254Q176 382 136 314Q132 307 129 306T114 304Q97 304 95 310Q93 314 93 485V614Q93 664 98 664Q100 666 102 666Q103 666 123 658T178 642T253 634Q324 634 389 662Q397 666 402 666Q410 666 410 648V635Q328 538 205 538Q174 538 149 544L139 546V374Q158 388 169 396T205 412T256 420Q337 420 393 355T449 201Q449 109 385 44T229 -22Q148 -22 99 32T50 154Q50 178 61 192T84 210T107 214Q132 214 148 197T164 157Z"></path><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z" transform="translate(500,0)"></path><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z" transform="translate(1000,0)"></path></g><g transform="translate(1533,413) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><g transform="translate(11198.9,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(12254.7,0)"><path d="M42 313Q42 476 123 571T303 666Q372 666 402 630T432 550Q432 525 418 510T379 495Q356 495 341 509T326 548Q326 592 373 601Q351 623 311 626Q240 626 194 566Q147 500 147 364L148 360Q153 366 156 373Q197 433 263 433H267Q313 433 348 414Q372 400 396 374T435 317Q456 268 456 210V192Q456 169 451 149Q440 90 387 34T253 -22Q225 -22 199 -14T143 16T92 75T56 172T42 313ZM257 397Q227 397 205 380T171 335T154 278T148 216Q148 133 160 97T198 39Q222 21 251 21Q302 21 329 59Q342 77 347 104T352 209Q352 289 347 316T329 361Q302 397 257 397Z"></path><path d="M70 417T70 494T124 618T248 666Q319 666 374 624T429 515Q429 485 418 459T392 417T361 389T335 371T324 363L338 354Q352 344 366 334T382 323Q457 264 457 174Q457 95 399 37T249 -22Q159 -22 101 29T43 155Q43 263 172 335L154 348Q133 361 127 368Q70 417 70 494ZM286 386L292 390Q298 394 301 396T311 403T323 413T334 425T345 438T355 454T364 471T369 491T371 513Q371 556 342 586T275 624Q268 625 242 625Q201 625 165 599T128 534Q128 511 141 492T167 463T217 431Q224 426 228 424L286 386ZM250 21Q308 21 350 55T392 137Q392 154 387 169T375 194T353 216T330 234T301 253T274 270Q260 279 244 289T218 306L210 311Q204 311 181 294T133 239T107 157Q107 98 150 60T250 21Z" transform="translate(500,0)"></path></g><g transform="translate(13254.7,0)"><g></g></g><g transform="translate(13421.7,0)"><path d="M55 458Q56 460 72 567L88 674Q88 676 108 676H128V672Q128 662 143 655T195 646T364 644H485V605L417 512Q408 500 387 472T360 435T339 403T319 367T305 330T292 284T284 230T278 162T275 80Q275 66 275 52T274 28V19Q270 2 255 -10T221 -22Q210 -22 200 -19T179 0T168 40Q168 198 265 368Q285 400 349 489L395 552H302Q128 552 119 546Q113 543 108 522T98 479L95 458V455H55V458Z"></path><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z" transform="translate(500,0)"></path><path d="M352 287Q304 211 232 211Q154 211 104 270T44 396Q42 412 42 436V444Q42 537 111 606Q171 666 243 666Q245 666 249 666T257 665H261Q273 665 286 663T323 651T370 619T413 560Q456 472 456 334Q456 194 396 97Q361 41 312 10T208 -22Q147 -22 108 7T68 93T121 149Q143 149 158 135T173 96Q173 78 164 65T148 49T135 44L131 43Q131 41 138 37T164 27T206 22H212Q272 22 313 86Q352 142 352 280V287ZM244 248Q292 248 321 297T351 430Q351 508 343 542Q341 552 337 562T323 588T293 615T246 625Q208 625 181 598Q160 576 154 546T147 441Q147 358 152 329T172 282Q197 248 244 248Z" transform="translate(1000,0)"></path></g><g transform="translate(14921.7,0)"><g></g></g><g transform="translate(15088.7,0)"><path d="M462 0Q444 3 333 3Q217 3 199 0H190V46H221Q241 46 248 46T265 48T279 53T286 61Q287 63 287 115V165H28V211L179 442Q332 674 334 675Q336 677 355 677H373L379 671V211H471V165H379V114Q379 73 379 66T385 54Q393 47 442 46H471V0H462ZM293 211V545L74 212L183 211H293Z"></path><path d="M55 458Q56 460 72 567L88 674Q88 676 108 676H128V672Q128 662 143 655T195 646T364 644H485V605L417 512Q408 500 387 472T360 435T339 403T319 367T305 330T292 284T284 230T278 162T275 80Q275 66 275 52T274 28V19Q270 2 255 -10T221 -22Q210 -22 200 -19T179 0T168 40Q168 198 265 368Q285 400 349 489L395 552H302Q128 552 119 546Q113 543 108 522T98 479L95 458V455H55V458Z" transform="translate(500,0)"></path><path d="M42 313Q42 476 123 571T303 666Q372 666 402 630T432 550Q432 525 418 510T379 495Q356 495 341 509T326 548Q326 592 373 601Q351 623 311 626Q240 626 194 566Q147 500 147 364L148 360Q153 366 156 373Q197 433 263 433H267Q313 433 348 414Q372 400 396 374T435 317Q456 268 456 210V192Q456 169 451 149Q440 90 387 34T253 -22Q225 -22 199 -14T143 16T92 75T56 172T42 313ZM257 397Q227 397 205 380T171 335T154 278T148 216Q148 133 160 97T198 39Q222 21 251 21Q302 21 329 59Q342 77 347 104T352 209Q352 289 347 316T329 361Q302 397 257 397Z" transform="translate(1000,0)"></path></g><g transform="translate(16588.7,0)"><g></g></g><g transform="translate(16755.7,0)"><path d="M55 458Q56 460 72 567L88 674Q88 676 108 676H128V672Q128 662 143 655T195 646T364 644H485V605L417 512Q408 500 387 472T360 435T339 403T319 367T305 330T292 284T284 230T278 162T275 80Q275 66 275 52T274 28V19Q270 2 255 -10T221 -22Q210 -22 200 -19T179 0T168 40Q168 198 265 368Q285 400 349 489L395 552H302Q128 552 119 546Q113 543 108 522T98 479L95 458V455H55V458Z"></path><path d="M127 463Q100 463 85 480T69 524Q69 579 117 622T233 665Q268 665 277 664Q351 652 390 611T430 522Q430 470 396 421T302 350L299 348Q299 347 308 345T337 336T375 315Q457 262 457 175Q457 96 395 37T238 -22Q158 -22 100 21T42 130Q42 158 60 175T105 193Q133 193 151 175T169 130Q169 119 166 110T159 94T148 82T136 74T126 70T118 67L114 66Q165 21 238 21Q293 21 321 74Q338 107 338 175V195Q338 290 274 322Q259 328 213 329L171 330L168 332Q166 335 166 348Q166 366 174 366Q202 366 232 371Q266 376 294 413T322 525V533Q322 590 287 612Q265 626 240 626Q208 626 181 615T143 592T132 580H135Q138 579 143 578T153 573T165 566T175 555T183 540T186 520Q186 498 172 481T127 463Z" transform="translate(500,0)"></path><path d="M42 313Q42 476 123 571T303 666Q372 666 402 630T432 550Q432 525 418 510T379 495Q356 495 341 509T326 548Q326 592 373 601Q351 623 311 626Q240 626 194 566Q147 500 147 364L148 360Q153 366 156 373Q197 433 263 433H267Q313 433 348 414Q372 400 396 374T435 317Q456 268 456 210V192Q456 169 451 149Q440 90 387 34T253 -22Q225 -22 199 -14T143 16T92 75T56 172T42 313ZM257 397Q227 397 205 380T171 335T154 278T148 216Q148 133 160 97T198 39Q222 21 251 21Q302 21 329 59Q342 77 347 104T352 209Q352 289 347 316T329 361Q302 397 257 397Z" transform="translate(1000,0)"></path></g></g></g></svg>' }, flat: { tex: "z=0", svg: '<svg style="vertical-align: -0.186ex;" xmlns="http://www.w3.org/2000/svg" width="5.2ex" height="1.692ex" viewBox="0 -666 2298.6 748"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M347 338Q337 338 294 349T231 360Q211 360 197 356T174 346T162 335T155 324L153 320Q150 317 138 317Q117 317 117 325Q117 330 120 339Q133 378 163 406T229 440Q241 442 246 442Q271 442 291 425T329 392T367 375Q389 375 411 408T434 441Q435 442 449 442H462Q468 436 468 434Q468 430 463 420T449 399T432 377T418 358L411 349Q368 298 275 214T160 106L148 94L163 93Q185 93 227 82T290 71Q328 71 360 90T402 140Q406 149 409 151T424 153Q443 153 443 143Q443 138 442 134Q425 72 376 31T278 -11Q252 -11 232 6T193 40T155 57Q111 57 76 -3Q70 -11 59 -11H54H41Q35 -5 35 -2Q35 13 93 84Q132 129 225 214T340 322Q352 338 347 338Z"></path></g><g transform="translate(742.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(1798.6,0)"><path d="M96 585Q152 666 249 666Q297 666 345 640T423 548Q460 465 460 320Q460 165 417 83Q397 41 362 16T301 -15T250 -22Q224 -22 198 -16T137 16T82 83Q39 165 39 320Q39 494 96 585ZM321 597Q291 629 250 629Q208 629 178 597Q153 571 145 525T137 333Q137 175 145 125T181 46Q209 16 250 16Q290 16 318 46Q347 76 354 130T362 333Q362 478 354 524T321 597Z"></path></g></g></g></svg>' }, depth: { tex: "(x,\\,y)\\;\\mapsto\\;(x,\\,y,\\,z)", svg: '<svg style="vertical-align: -0.566ex;" xmlns="http://www.w3.org/2000/svg" width="18.307ex" height="2.262ex" viewBox="0 -750 8091.6 1000"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(389,0)"><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g><g transform="translate(961,0)"><path d="M78 35T78 60T94 103T137 121Q165 121 187 96T210 8Q210 -27 201 -60T180 -117T154 -158T130 -185T117 -194Q113 -194 104 -185T95 -172Q95 -168 106 -156T131 -126T157 -76T173 -3V9L172 8Q170 7 167 6T161 3T152 1T140 0Q113 0 96 17Z"></path></g><g transform="translate(1239,0)"><g></g></g><g transform="translate(1572.7,0)"><path d="M21 287Q21 301 36 335T84 406T158 442Q199 442 224 419T250 355Q248 336 247 334Q247 331 231 288T198 191T182 105Q182 62 196 45T238 27Q261 27 281 38T312 61T339 94Q339 95 344 114T358 173T377 247Q415 397 419 404Q432 431 462 431Q475 431 483 424T494 412T496 403Q496 390 447 193T391 -23Q363 -106 294 -155T156 -205Q111 -205 77 -183T43 -117Q43 -95 50 -80T69 -58T89 -48T106 -45Q150 -45 150 -87Q150 -107 138 -122T115 -142T102 -147L99 -148Q101 -153 118 -160T152 -167H160Q177 -167 186 -165Q219 -156 247 -127T290 -65T313 -9T321 21L315 17Q309 13 296 6T270 -6Q250 -11 231 -11Q185 -11 150 11T104 82Q103 89 103 113Q103 170 138 262T173 379Q173 380 173 381Q173 390 173 393T169 400T158 404H154Q131 404 112 385T82 344T65 302T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(2062.7,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(2451.7,0)"><g></g></g><g transform="translate(3007.4,0)"><path d="M95 155V109Q95 83 92 73T75 63Q61 63 58 74T54 130Q54 140 54 180T55 250Q55 421 57 425Q61 437 75 437Q88 437 91 428T95 393V345V270H835Q719 357 692 493Q692 494 692 496T691 499Q691 511 708 511H711Q720 511 723 510T729 506T732 497T735 481T743 456Q765 389 816 336T935 261Q944 258 944 250Q944 244 939 241T915 231T877 212Q836 186 806 152T761 85T740 35T732 4Q730 -6 727 -8T711 -11Q691 -11 691 0Q691 7 696 25Q728 151 835 230H95V155Z"></path></g><g transform="translate(4007.4,0)"><g></g></g><g transform="translate(4563.2,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(4952.2,0)"><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g><g transform="translate(5524.2,0)"><path d="M78 35T78 60T94 103T137 121Q165 121 187 96T210 8Q210 -27 201 -60T180 -117T154 -158T130 -185T117 -194Q113 -194 104 -185T95 -172Q95 -168 106 -156T131 -126T157 -76T173 -3V9L172 8Q170 7 167 6T161 3T152 1T140 0Q113 0 96 17Z"></path></g><g transform="translate(5802.2,0)"><g></g></g><g transform="translate(6135.9,0)"><path d="M21 287Q21 301 36 335T84 406T158 442Q199 442 224 419T250 355Q248 336 247 334Q247 331 231 288T198 191T182 105Q182 62 196 45T238 27Q261 27 281 38T312 61T339 94Q339 95 344 114T358 173T377 247Q415 397 419 404Q432 431 462 431Q475 431 483 424T494 412T496 403Q496 390 447 193T391 -23Q363 -106 294 -155T156 -205Q111 -205 77 -183T43 -117Q43 -95 50 -80T69 -58T89 -48T106 -45Q150 -45 150 -87Q150 -107 138 -122T115 -142T102 -147L99 -148Q101 -153 118 -160T152 -167H160Q177 -167 186 -165Q219 -156 247 -127T290 -65T313 -9T321 21L315 17Q309 13 296 6T270 -6Q250 -11 231 -11Q185 -11 150 11T104 82Q103 89 103 113Q103 170 138 262T173 379Q173 380 173 381Q173 390 173 393T169 400T158 404H154Q131 404 112 385T82 344T65 302T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(6625.9,0)"><path d="M78 35T78 60T94 103T137 121Q165 121 187 96T210 8Q210 -27 201 -60T180 -117T154 -158T130 -185T117 -194Q113 -194 104 -185T95 -172Q95 -168 106 -156T131 -126T157 -76T173 -3V9L172 8Q170 7 167 6T161 3T152 1T140 0Q113 0 96 17Z"></path></g><g transform="translate(6903.9,0)"><g></g></g><g transform="translate(7237.6,0)"><path d="M347 338Q337 338 294 349T231 360Q211 360 197 356T174 346T162 335T155 324L153 320Q150 317 138 317Q117 317 117 325Q117 330 120 339Q133 378 163 406T229 440Q241 442 246 442Q271 442 291 425T329 392T367 375Q389 375 411 408T434 441Q435 442 449 442H462Q468 436 468 434Q468 430 463 420T449 399T432 377T418 358L411 349Q368 298 275 214T160 106L148 94L163 93Q185 93 227 82T290 71Q328 71 360 90T402 140Q406 149 409 151T424 153Q443 153 443 143Q443 138 442 134Q425 72 376 31T278 -11Q252 -11 232 6T193 40T155 57Q111 57 76 -3Q70 -11 59 -11H54H41Q35 -5 35 -2Q35 13 93 84Q132 129 225 214T340 322Q352 338 347 338Z"></path></g><g transform="translate(7702.6,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g></g></g></svg>' }, modes: { tex: "x(t)=\\bar x+\\sum_{j=1}^{8}w_j(t)\\,b_j", svg: '<svg style="vertical-align: -3.014ex;" xmlns="http://www.w3.org/2000/svg" width="21.831ex" height="6.908ex" viewBox="0 -1720.9 9649.3 3053.1"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g><g transform="translate(572,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(961,0)"><path d="M26 385Q19 392 19 395Q19 399 22 411T27 425Q29 430 36 430T87 431H140L159 511Q162 522 166 540T173 566T179 586T187 603T197 615T211 624T229 626Q247 625 254 615T261 596Q261 589 252 549T232 470L222 433Q222 431 272 431H323Q330 424 330 420Q330 398 317 385H210L174 240Q135 80 135 68Q135 26 162 26Q197 26 230 60T283 144Q285 150 288 151T303 153H307Q322 153 322 145Q322 142 319 133Q314 117 301 95T267 48T216 6T155 -11Q125 -11 98 4T59 56Q57 64 57 83V101L92 241Q127 382 128 383Q128 385 77 385H26Z"></path></g><g transform="translate(1322,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(1988.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g data-mjx-texclass="ORD" transform="translate(3044.6,0)"><g><g><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g><g transform="translate(313.8,3) translate(-250 0)"><path d="M69 544V590H430V544H69Z"></path></g></g></g><g transform="translate(3838.8,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g transform="translate(4839,0)"><g><path d="M60 948Q63 950 665 950H1267L1325 815Q1384 677 1388 669H1348L1341 683Q1320 724 1285 761Q1235 809 1174 838T1033 881T882 898T699 902H574H543H251L259 891Q722 258 724 252Q725 250 724 246Q721 243 460 -56L196 -356Q196 -357 407 -357Q459 -357 548 -357T676 -358Q812 -358 896 -353T1063 -332T1204 -283T1307 -196Q1328 -170 1348 -124H1388Q1388 -125 1381 -145T1356 -210T1325 -294L1267 -449L666 -450Q64 -450 61 -448Q55 -446 55 -439Q55 -437 57 -433L590 177Q590 178 557 222T452 366T322 544L56 909L55 924Q55 945 60 948Z"></path></g><g transform="translate(124.5,-1087.9) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M297 596Q297 627 318 644T361 661Q378 661 389 651T403 623Q403 595 384 576T340 557Q322 557 310 567T297 596ZM288 376Q288 405 262 405Q240 405 220 393T185 362T161 325T144 293L137 279Q135 278 121 278H107Q101 284 101 286T105 299Q126 348 164 391T252 441Q253 441 260 441T272 442Q296 441 316 432Q341 418 354 401T367 348V332L318 133Q267 -67 264 -75Q246 -125 194 -164T75 -204Q25 -204 7 -183T-12 -137Q-12 -110 7 -91T53 -71Q70 -71 82 -81T95 -112Q95 -148 63 -167Q69 -168 77 -168Q111 -168 139 -140T182 -74L193 -32Q204 11 219 72T251 197T278 308T289 365Q289 372 288 376Z"></path></g><g transform="translate(412,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(1190,0)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g><g transform="translate(545.2,1150) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M70 417T70 494T124 618T248 666Q319 666 374 624T429 515Q429 485 418 459T392 417T361 389T335 371T324 363L338 354Q352 344 366 334T382 323Q457 264 457 174Q457 95 399 37T249 -22Q159 -22 101 29T43 155Q43 263 172 335L154 348Q133 361 127 368Q70 417 70 494ZM286 386L292 390Q298 394 301 396T311 403T323 413T334 425T345 438T355 454T364 471T369 491T371 513Q371 556 342 586T275 624Q268 625 242 625Q201 625 165 599T128 534Q128 511 141 492T167 463T217 431Q224 426 228 424L286 386ZM250 21Q308 21 350 55T392 137Q392 154 387 169T375 194T353 216T330 234T301 253T274 270Q260 279 244 289T218 306L210 311Q204 311 181 294T133 239T107 157Q107 98 150 60T250 21Z"></path></g></g></g><g transform="translate(6449.7,0)"><g><path d="M580 385Q580 406 599 424T641 443Q659 443 674 425T690 368Q690 339 671 253Q656 197 644 161T609 80T554 12T482 -11Q438 -11 404 5T355 48Q354 47 352 44Q311 -11 252 -11Q226 -11 202 -5T155 14T118 53T104 116Q104 170 138 262T173 379Q173 380 173 381Q173 390 173 393T169 400T158 404H154Q131 404 112 385T82 344T65 302T57 280Q55 278 41 278H27Q21 284 21 287Q21 293 29 315T52 366T96 418T161 441Q204 441 227 416T250 358Q250 340 217 250T184 111Q184 65 205 46T258 26Q301 26 334 87L339 96V119Q339 122 339 128T340 136T341 143T342 152T345 165T348 182T354 206T362 238T373 281Q402 395 406 404Q419 431 449 431Q468 431 475 421T483 402Q483 389 454 274T422 142Q420 131 420 107V100Q420 85 423 71T442 42T487 26Q558 26 600 148Q609 171 620 213T632 273Q632 306 619 325T593 357T580 385Z"></path></g><g transform="translate(749,-150) scale(0.707)"><path d="M297 596Q297 627 318 644T361 661Q378 661 389 651T403 623Q403 595 384 576T340 557Q322 557 310 567T297 596ZM288 376Q288 405 262 405Q240 405 220 393T185 362T161 325T144 293L137 279Q135 278 121 278H107Q101 284 101 286T105 299Q126 348 164 391T252 441Q253 441 260 441T272 442Q296 441 316 432Q341 418 354 401T367 348V332L318 133Q267 -67 264 -75Q246 -125 194 -164T75 -204Q25 -204 7 -183T-12 -137Q-12 -110 7 -91T53 -71Q70 -71 82 -81T95 -112Q95 -148 63 -167Q69 -168 77 -168Q111 -168 139 -140T182 -74L193 -32Q204 11 219 72T251 197T278 308T289 365Q289 372 288 376Z"></path></g></g><g transform="translate(7540,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(7929,0)"><path d="M26 385Q19 392 19 395Q19 399 22 411T27 425Q29 430 36 430T87 431H140L159 511Q162 522 166 540T173 566T179 586T187 603T197 615T211 624T229 626Q247 625 254 615T261 596Q261 589 252 549T232 470L222 433Q222 431 272 431H323Q330 424 330 420Q330 398 317 385H210L174 240Q135 80 135 68Q135 26 162 26Q197 26 230 60T283 144Q285 150 288 151T303 153H307Q322 153 322 145Q322 142 319 133Q314 117 301 95T267 48T216 6T155 -11Q125 -11 98 4T59 56Q57 64 57 83V101L92 241Q127 382 128 383Q128 385 77 385H26Z"></path></g><g transform="translate(8290,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(8679,0)"><g></g></g><g transform="translate(8846,0)"><g><path d="M73 647Q73 657 77 670T89 683Q90 683 161 688T234 694Q246 694 246 685T212 542Q204 508 195 472T180 418L176 399Q176 396 182 402Q231 442 283 442Q345 442 383 396T422 280Q422 169 343 79T173 -11Q123 -11 82 27T40 150V159Q40 180 48 217T97 414Q147 611 147 623T109 637Q104 637 101 637H96Q86 637 83 637T76 640T73 647ZM336 325V331Q336 405 275 405Q258 405 240 397T207 376T181 352T163 330L157 322L136 236Q114 150 114 114Q114 66 138 42Q154 26 178 26Q211 26 245 58Q270 81 285 114T318 219Q336 291 336 325Z"></path></g><g transform="translate(462,-150) scale(0.707)"><path d="M297 596Q297 627 318 644T361 661Q378 661 389 651T403 623Q403 595 384 576T340 557Q322 557 310 567T297 596ZM288 376Q288 405 262 405Q240 405 220 393T185 362T161 325T144 293L137 279Q135 278 121 278H107Q101 284 101 286T105 299Q126 348 164 391T252 441Q253 441 260 441T272 442Q296 441 316 432Q341 418 354 401T367 348V332L318 133Q267 -67 264 -75Q246 -125 194 -164T75 -204Q25 -204 7 -183T-12 -137Q-12 -110 7 -91T53 -71Q70 -71 82 -81T95 -112Q95 -148 63 -167Q69 -168 77 -168Q111 -168 139 -140T182 -74L193 -32Q204 11 219 72T251 197T278 308T289 365Q289 372 288 376Z"></path></g></g></g></g></svg>' }, rule: { tex: "I\\;\\leftarrow\\;A\\,I", svg: '<svg style="vertical-align: -0.025ex;" xmlns="http://www.w3.org/2000/svg" width="9.132ex" height="1.645ex" viewBox="0 -716 4036.6 727"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(504,0)"><g></g></g><g transform="translate(1059.8,0)"><path d="M944 261T944 250T929 230H165Q167 228 182 216T211 189T244 152T277 96T303 25Q308 7 308 0Q308 -11 288 -11Q281 -11 278 -11T272 -7T267 2T263 21Q245 94 195 151T73 236Q58 242 55 247Q55 254 59 257T73 264Q121 283 158 314T215 375T247 434T264 480L267 497Q269 503 270 505T275 509T288 511Q308 511 308 500Q308 493 303 475Q293 438 278 406T246 352T215 315T185 287T165 270H929Q944 261 944 250Z"></path></g><g transform="translate(2059.8,0)"><g></g></g><g transform="translate(2615.6,0)"><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(3365.6,0)"><g></g></g><g transform="translate(3532.6,0)"><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g></g></g></svg>' }, loop: { tex: "I_{k+1}=\\frac{A\\,I_k}{\\lVert A\\,I_k\\rVert}", svg: '<svg style="vertical-align: -2.172ex;" xmlns="http://www.w3.org/2000/svg" width="14.428ex" height="5.321ex" viewBox="0 -1392 6377 2352"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(473,-150) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g><g transform="translate(521,0)"><path d="M56 237T56 250T70 270H369V420L370 570Q380 583 389 583Q402 583 409 568V270H707Q722 262 722 250T707 230H409V-68Q401 -82 391 -82H389H387Q375 -82 369 -68V230H70Q56 237 56 250Z"></path></g><g transform="translate(1299,0)"><path d="M213 578L200 573Q186 568 160 563T102 556H83V602H102Q149 604 189 617T245 641T273 663Q275 666 285 666Q294 666 302 660V361L303 61Q310 54 315 52T339 48T401 46H427V0H416Q395 3 257 3Q121 3 100 0H88V46H114Q136 46 152 46T177 47T193 50T201 52T207 57T213 61V578Z"></path></g></g></g><g transform="translate(2072.9,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(3128.6,0)"><g transform="translate(720,676)"><g><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(750,0)"><g></g></g><g transform="translate(917,0)"><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(473,-150) scale(0.707)"><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g></g></g><g transform="translate(220,-710)"><g><path d="M133 736Q138 750 153 750Q164 750 170 739Q172 735 172 250T170 -239Q164 -250 152 -250Q144 -250 138 -244L137 -243Q133 -241 133 -179T132 250Q132 731 133 736ZM329 739Q334 750 346 750Q353 750 361 744L362 743Q366 741 366 679T367 250T367 -178T362 -243L361 -244Q355 -250 347 -250Q335 -250 329 -239Q327 -235 327 250T329 739Z"></path></g><g transform="translate(500,0)"><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(1250,0)"><g></g></g><g transform="translate(1417,0)"><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(473,-150) scale(0.707)"><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g></g><g transform="translate(2308.4,0)"><path d="M133 736Q138 750 153 750Q164 750 170 739Q172 735 172 250T170 -239Q164 -250 152 -250Q144 -250 138 -244L137 -243Q133 -241 133 -179T132 250Q132 731 133 736ZM329 739Q334 750 346 750Q353 750 361 744L362 743Q366 741 366 679T367 250T367 -178T362 -243L361 -244Q355 -250 347 -250Q335 -250 329 -239Q327 -235 327 250T329 739Z"></path></g></g><rect width="3008.4" height="60" x="120" y="220"></rect></g></g></g></svg>' }, eigen: { tex: "A\\,I=\\lambda\\,I", svg: '<svg style="vertical-align: -0.186ex;" xmlns="http://www.w3.org/2000/svg" width="9.069ex" height="1.805ex" viewBox="0 -716 4008.6 798"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(750,0)"><g></g></g><g transform="translate(917,0)"><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(1698.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(2754.6,0)"><path d="M166 673Q166 685 183 694H202Q292 691 316 644Q322 629 373 486T474 207T524 67Q531 47 537 34T546 15T551 6T555 2T556 -2T550 -11H482Q457 3 450 18T399 152L354 277L340 262Q327 246 293 207T236 141Q211 112 174 69Q123 9 111 -1T83 -12Q47 -12 47 20Q47 37 61 52T199 187Q229 216 266 252T321 306L338 322Q338 323 288 462T234 612Q214 657 183 657Q166 657 166 673Z"></path></g><g transform="translate(3337.6,0)"><g></g></g><g transform="translate(3504.6,0)"><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g></g></g></svg>' }, any: { tex: "\\lim_{k\\to\\infty}\\frac{A^k\\delta_p}{\\lVert A^k\\delta_p\\rVert}=I\\quad\\text{for every }p", svg: '<svg style="vertical-align: -2.323ex;" xmlns="http://www.w3.org/2000/svg" width="29.068ex" height="5.945ex" viewBox="0 -1600.9 12847.9 2627.8"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><g transform="translate(196.8,0)"><path d="M42 46H56Q95 46 103 60V68Q103 77 103 91T103 124T104 167T104 217T104 272T104 329Q104 366 104 407T104 482T104 542T103 586T103 603Q100 622 89 628T44 637H26V660Q26 683 28 683L38 684Q48 685 67 686T104 688Q121 689 141 690T171 693T182 694H185V379Q185 62 186 60Q190 52 198 49Q219 46 247 46H263V0H255L232 1Q209 2 183 2T145 3T107 3T57 1L34 0H26V46H42Z"></path><path d="M69 609Q69 637 87 653T131 669Q154 667 171 652T188 609Q188 579 171 564T129 549Q104 549 87 564T69 609ZM247 0Q232 3 143 3Q132 3 106 3T56 1L34 0H26V46H42Q70 46 91 49Q100 53 102 60T104 102V205V293Q104 345 102 359T88 378Q74 385 41 385H30V408Q30 431 32 431L42 432Q52 433 70 434T106 436Q123 437 142 438T171 441T182 442H185V62Q190 52 197 50T232 46H255V0H247Z" transform="translate(278,0)"></path><path d="M41 46H55Q94 46 102 60V68Q102 77 102 91T102 122T103 161T103 203Q103 234 103 269T102 328V351Q99 370 88 376T43 385H25V408Q25 431 27 431L37 432Q47 433 65 434T102 436Q119 437 138 438T167 441T178 442H181V402Q181 364 182 364T187 369T199 384T218 402T247 421T285 437Q305 442 336 442Q351 442 364 440T387 434T406 426T421 417T432 406T441 395T448 384T452 374T455 366L457 361L460 365Q463 369 466 373T475 384T488 397T503 410T523 422T546 432T572 439T603 442Q729 442 740 329Q741 322 741 190V104Q741 66 743 59T754 49Q775 46 803 46H819V0H811L788 1Q764 2 737 2T699 3Q596 3 587 0H579V46H595Q656 46 656 62Q657 64 657 200Q656 335 655 343Q649 371 635 385T611 402T585 404Q540 404 506 370Q479 343 472 315T464 232V168V108Q464 78 465 68T468 55T477 49Q498 46 526 46H542V0H534L510 1Q487 2 460 2T422 3Q319 3 310 0H302V46H318Q379 46 379 62Q380 64 380 200Q379 335 378 343Q372 371 358 385T334 402T308 404Q263 404 229 370Q202 343 195 315T187 232V168V108Q187 78 188 68T191 55T200 49Q221 46 249 46H265V0H257L234 1Q210 2 183 2T145 3Q42 3 33 0H25V46H41Z" transform="translate(556,0)"></path></g><g transform="translate(0,-657.7) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g><g transform="translate(521,0)"><path d="M56 237T56 250T70 270H835Q719 357 692 493Q692 494 692 496T691 499Q691 511 708 511H711Q720 511 723 510T729 506T732 497T735 481T743 456Q765 389 816 336T935 261Q944 258 944 250Q944 244 939 241T915 231T877 212Q836 186 806 152T761 85T740 35T732 4Q730 -6 727 -8T711 -11Q691 -11 691 0Q691 7 696 25Q728 151 835 230H70Q56 237 56 250Z"></path></g><g transform="translate(1521,0)"><path d="M55 217Q55 305 111 373T254 442Q342 442 419 381Q457 350 493 303L507 284L514 294Q618 442 747 442Q833 442 888 374T944 214Q944 128 889 59T743 -11Q657 -11 580 50Q542 81 506 128L492 147L485 137Q381 -11 252 -11Q166 -11 111 57T55 217ZM907 217Q907 285 869 341T761 397Q740 397 720 392T682 378T648 359T619 335T594 310T574 285T559 263T548 246L543 238L574 198Q605 158 622 138T664 94T714 61T765 51Q827 51 867 100T907 217ZM92 214Q92 145 131 89T239 33Q357 33 456 193L425 233Q364 312 334 337Q285 380 233 380Q171 380 132 331T92 214Z"></path></g></g></g><g transform="translate(1949.3,0)"><g transform="translate(720,747.2)"><g><g><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(783,363) scale(0.707)"><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g></g><g transform="translate(1201.4,0)"><g><path d="M195 609Q195 656 227 686T302 717Q319 716 351 709T407 697T433 690Q451 682 451 662Q451 644 438 628T403 612Q382 612 348 641T288 671T249 657T235 628Q235 584 334 463Q401 379 401 292Q401 169 340 80T205 -10H198Q127 -10 83 36T36 153Q36 286 151 382Q191 413 252 434Q252 435 245 449T230 481T214 521T201 566T195 609ZM112 130Q112 83 136 55T204 27Q233 27 256 51T291 111T309 178T316 232Q316 267 309 298T295 344T269 400L259 396Q215 381 183 342T137 256T118 179T112 130Z"></path></g><g transform="translate(477,-150) scale(0.707)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g></g><g transform="translate(220,-739.7)"><g><path d="M133 736Q138 750 153 750Q164 750 170 739Q172 735 172 250T170 -239Q164 -250 152 -250Q144 -250 138 -244L137 -243Q133 -241 133 -179T132 250Q132 731 133 736ZM329 739Q334 750 346 750Q353 750 361 744L362 743Q366 741 366 679T367 250T367 -178T362 -243L361 -244Q355 -250 347 -250Q335 -250 329 -239Q327 -235 327 250T329 739Z"></path></g><g transform="translate(500,0)"><g><path d="M208 74Q208 50 254 46Q272 46 272 35Q272 34 270 22Q267 8 264 4T251 0Q249 0 239 0T205 1T141 2Q70 2 50 0H42Q35 7 35 11Q37 38 48 46H62Q132 49 164 96Q170 102 345 401T523 704Q530 716 547 716H555H572Q578 707 578 706L606 383Q634 60 636 57Q641 46 701 46Q726 46 726 36Q726 34 723 22Q720 7 718 4T704 0Q701 0 690 0T651 1T578 2Q484 2 455 0H443Q437 6 437 9T439 27Q443 40 445 43L449 46H469Q523 49 533 63L521 213H283L249 155Q208 86 208 74ZM516 260Q516 271 504 416T490 562L463 519Q447 492 400 412L310 260L413 259Q516 259 516 260Z"></path></g><g transform="translate(783,289) scale(0.707)"><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g></g><g transform="translate(1701.4,0)"><g><path d="M195 609Q195 656 227 686T302 717Q319 716 351 709T407 697T433 690Q451 682 451 662Q451 644 438 628T403 612Q382 612 348 641T288 671T249 657T235 628Q235 584 334 463Q401 379 401 292Q401 169 340 80T205 -10H198Q127 -10 83 36T36 153Q36 286 151 382Q191 413 252 434Q252 435 245 449T230 481T214 521T201 566T195 609ZM112 130Q112 83 136 55T204 27Q233 27 256 51T291 111T309 178T316 232Q316 267 309 298T295 344T269 400L259 396Q215 381 183 342T137 256T118 179T112 130Z"></path></g><g transform="translate(477,-150) scale(0.707)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g><g transform="translate(2584.1,0)"><path d="M133 736Q138 750 153 750Q164 750 170 739Q172 735 172 250T170 -239Q164 -250 152 -250Q144 -250 138 -244L137 -243Q133 -241 133 -179T132 250Q132 731 133 736ZM329 739Q334 750 346 750Q353 750 361 744L362 743Q366 741 366 679T367 250T367 -178T362 -243L361 -244Q355 -250 347 -250Q335 -250 329 -239Q327 -235 327 250T329 739Z"></path></g></g><rect width="3284.1" height="60" x="120" y="220"></rect></g><g transform="translate(5751.1,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(6806.9,0)"><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(7310.9,0)"><g></g></g><g transform="translate(8310.9,0)"><path d="M273 0Q255 3 146 3Q43 3 34 0H26V46H42Q70 46 91 49Q99 52 103 60Q104 62 104 224V385H33V431H104V497L105 564L107 574Q126 639 171 668T266 704Q267 704 275 704T289 705Q330 702 351 679T372 627Q372 604 358 590T321 576T284 590T270 627Q270 647 288 667H284Q280 668 273 668Q245 668 223 647T189 592Q183 572 182 497V431H293V385H185V225Q185 63 186 61T189 57T194 54T199 51T206 49T213 48T222 47T231 47T241 46T251 46H282V0H273Z"></path><path d="M28 214Q28 309 93 378T250 448Q340 448 405 380T471 215Q471 120 407 55T250 -10Q153 -10 91 57T28 214ZM250 30Q372 30 372 193V225V250Q372 272 371 288T364 326T348 362T317 390T268 410Q263 411 252 411Q222 411 195 399Q152 377 139 338T126 246V226Q126 130 145 91Q177 30 250 30Z" transform="translate(306,0)"></path><path d="M36 46H50Q89 46 97 60V68Q97 77 97 91T98 122T98 161T98 203Q98 234 98 269T98 328L97 351Q94 370 83 376T38 385H20V408Q20 431 22 431L32 432Q42 433 60 434T96 436Q112 437 131 438T160 441T171 442H174V373Q213 441 271 441H277Q322 441 343 419T364 373Q364 352 351 337T313 322Q288 322 276 338T263 372Q263 381 265 388T270 400T273 405Q271 407 250 401Q234 393 226 386Q179 341 179 207V154Q179 141 179 127T179 101T180 81T180 66V61Q181 59 183 57T188 54T193 51T200 49T207 48T216 47T225 47T235 46T245 46H276V0H267Q249 3 140 3Q37 3 28 0H20V46H36Z" transform="translate(806,0)"></path><path d="" transform="translate(1198,0)"></path><path d="M28 218Q28 273 48 318T98 391T163 433T229 448Q282 448 320 430T378 380T406 316T415 245Q415 238 408 231H126V216Q126 68 226 36Q246 30 270 30Q312 30 342 62Q359 79 369 104L379 128Q382 131 395 131H398Q415 131 415 121Q415 117 412 108Q393 53 349 21T250 -11Q155 -11 92 58T28 218ZM333 275Q322 403 238 411H236Q228 411 220 410T195 402T166 381T143 340T127 274V267H333V275Z" transform="translate(1448,0)"></path><path d="M338 431Q344 429 422 429Q479 429 503 431H508V385H497Q439 381 423 345Q421 341 356 172T288 -2Q283 -11 263 -11Q244 -11 239 -2Q99 359 98 364Q93 378 82 381T43 385H19V431H25L33 430Q41 430 53 430T79 430T104 429T122 428Q217 428 232 431H240V385H226Q187 384 184 370Q184 366 235 234L286 102L377 341V349Q377 363 367 372T349 383T335 385H331V431H338Z" transform="translate(1892,0)"></path><path d="M28 218Q28 273 48 318T98 391T163 433T229 448Q282 448 320 430T378 380T406 316T415 245Q415 238 408 231H126V216Q126 68 226 36Q246 30 270 30Q312 30 342 62Q359 79 369 104L379 128Q382 131 395 131H398Q415 131 415 121Q415 117 412 108Q393 53 349 21T250 -11Q155 -11 92 58T28 218ZM333 275Q322 403 238 411H236Q228 411 220 410T195 402T166 381T143 340T127 274V267H333V275Z" transform="translate(2420,0)"></path><path d="M36 46H50Q89 46 97 60V68Q97 77 97 91T98 122T98 161T98 203Q98 234 98 269T98 328L97 351Q94 370 83 376T38 385H20V408Q20 431 22 431L32 432Q42 433 60 434T96 436Q112 437 131 438T160 441T171 442H174V373Q213 441 271 441H277Q322 441 343 419T364 373Q364 352 351 337T313 322Q288 322 276 338T263 372Q263 381 265 388T270 400T273 405Q271 407 250 401Q234 393 226 386Q179 341 179 207V154Q179 141 179 127T179 101T180 81T180 66V61Q181 59 183 57T188 54T193 51T200 49T207 48T216 47T225 47T235 46T245 46H276V0H267Q249 3 140 3Q37 3 28 0H20V46H36Z" transform="translate(2864,0)"></path><path d="M69 -66Q91 -66 104 -80T118 -116Q118 -134 109 -145T91 -160Q84 -163 97 -166Q104 -168 111 -168Q131 -168 148 -159T175 -138T197 -106T213 -75T225 -43L242 0L170 183Q150 233 125 297Q101 358 96 368T80 381Q79 382 78 382Q66 385 34 385H19V431H26L46 430Q65 430 88 429T122 428Q129 428 142 428T171 429T200 430T224 430L233 431H241V385H232Q183 385 185 366L286 112Q286 113 332 227L376 341V350Q376 365 366 373T348 383T334 385H331V431H337H344Q351 431 361 431T382 430T405 429T422 429Q477 429 503 431H508V385H497Q441 380 422 345Q420 343 378 235T289 9T227 -131Q180 -204 113 -204Q69 -204 44 -177T19 -116Q19 -89 35 -78T69 -66Z" transform="translate(3256,0)"></path><path d="" transform="translate(3784,0)"></path></g><g transform="translate(12344.9,0)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g></g></svg>' }, surface: { tex: "L(x)=\\frac{\\varrho}{\\pi}\\int I(p)\\,\\frac{\\cos\\theta_x\\cos\\theta_p}{r^2}\\,V\\,dp", svg: '<svg style="vertical-align: -1.948ex;" xmlns="http://www.w3.org/2000/svg" width="34.412ex" height="5.233ex" viewBox="0 -1452.2 15210 2313.2"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M228 637Q194 637 192 641Q191 643 191 649Q191 673 202 682Q204 683 217 683Q271 680 344 680Q485 680 506 683H518Q524 677 524 674T522 656Q517 641 513 637H475Q406 636 394 628Q387 624 380 600T313 336Q297 271 279 198T252 88L243 52Q243 48 252 48T311 46H328Q360 46 379 47T428 54T478 72T522 106T564 161Q580 191 594 228T611 270Q616 273 628 273H641Q647 264 647 262T627 203T583 83T557 9Q555 4 553 3T537 0T494 -1Q483 -1 418 -1T294 0H116Q32 0 32 10Q32 17 34 24Q39 43 44 45Q48 46 59 46H65Q92 46 125 49Q139 52 144 61Q147 65 216 339T285 628Q285 635 228 637Z"></path></g><g transform="translate(681,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(1070,0)"><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g><g transform="translate(1642,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(2308.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(3364.6,0)"><g transform="translate(246.5,676)"><path d="M205 -174Q136 -174 102 -153T67 -76Q67 -25 91 85T127 234Q143 289 182 341Q252 427 341 441Q343 441 349 441T359 442Q432 442 471 394T510 276Q510 169 431 80T253 -10Q226 -10 204 -2T169 19T146 44T132 64L128 73Q128 72 124 53T116 5T112 -44Q112 -68 117 -78T150 -95T236 -102Q327 -102 356 -111T386 -154Q386 -166 384 -178Q381 -190 378 -192T361 -194H348Q342 -188 342 -179Q342 -169 315 -169Q294 -169 264 -171T205 -174ZM424 322Q424 359 407 382T357 405Q322 405 287 376T231 300Q221 276 204 217Q188 152 188 116Q188 68 210 47T259 26Q297 26 334 62Q367 92 389 158T418 266T424 322Z"></path></g><g transform="translate(220,-686)"><path d="M132 -11Q98 -11 98 22V33L111 61Q186 219 220 334L228 358H196Q158 358 142 355T103 336Q92 329 81 318T62 297T53 285Q51 284 38 284Q19 284 19 294Q19 300 38 329T93 391T164 429Q171 431 389 431Q549 431 553 430Q573 423 573 402Q573 371 541 360Q535 358 472 358H408L405 341Q393 269 393 222Q393 170 402 129T421 65T431 37Q431 20 417 5T381 -10Q370 -10 363 -7T347 17T331 77Q330 86 330 121Q330 170 339 226T357 318T367 358H269L268 354Q268 351 249 275T206 114T175 17Q164 -11 132 -11Z"></path></g><rect width="770" height="60" x="120" y="220"></rect></g><g transform="translate(4541.2,0) translate(0 1)"><path d="M114 -798Q132 -824 165 -824H167Q195 -824 223 -764T275 -600T320 -391T362 -164Q365 -143 367 -133Q439 292 523 655T645 1127Q651 1145 655 1157T672 1201T699 1257T733 1306T777 1346T828 1360Q884 1360 912 1325T944 1245Q944 1220 932 1205T909 1186T887 1183Q866 1183 849 1198T832 1239Q832 1287 885 1296L882 1300Q879 1303 874 1307T866 1313Q851 1323 833 1323Q819 1323 807 1311T775 1255T736 1139T689 936T633 628Q574 293 510 -5T410 -437T355 -629Q278 -862 165 -862Q125 -862 92 -831T55 -746Q55 -711 74 -698T112 -685Q133 -685 150 -700T167 -741Q167 -789 114 -798Z"></path></g><g transform="translate(5651.9,0)"><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(6155.9,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(6544.9,0)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g><g transform="translate(7047.9,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(7436.9,0)"><g></g></g><g transform="translate(7603.9,0)"><g transform="translate(220,747.2)"><g><path d="M370 305T349 305T313 320T297 358Q297 381 312 396Q317 401 317 402T307 404Q281 408 258 408Q209 408 178 376Q131 329 131 219Q131 137 162 90Q203 29 272 29Q313 29 338 55T374 117Q376 125 379 127T395 129H409Q415 123 415 120Q415 116 411 104T395 71T366 33T318 2T249 -11Q163 -11 99 53T34 214Q34 318 99 383T250 448T370 421T404 357Q404 334 387 320Z"></path><path d="M28 214Q28 309 93 378T250 448Q340 448 405 380T471 215Q471 120 407 55T250 -10Q153 -10 91 57T28 214ZM250 30Q372 30 372 193V225V250Q372 272 371 288T364 326T348 362T317 390T268 410Q263 411 252 411Q222 411 195 399Q152 377 139 338T126 246V226Q126 130 145 91Q177 30 250 30Z" transform="translate(444,0)"></path><path d="M295 316Q295 356 268 385T190 414Q154 414 128 401Q98 382 98 349Q97 344 98 336T114 312T157 287Q175 282 201 278T245 269T277 256Q294 248 310 236T342 195T359 133Q359 71 321 31T198 -10H190Q138 -10 94 26L86 19L77 10Q71 4 65 -1L54 -11H46H42Q39 -11 33 -5V74V132Q33 153 35 157T45 162H54Q66 162 70 158T75 146T82 119T101 77Q136 26 198 26Q295 26 295 104Q295 133 277 151Q257 175 194 187T111 210Q75 227 54 256T33 318Q33 357 50 384T93 424T143 442T187 447H198Q238 447 268 432L283 424L292 431Q302 440 314 448H322H326Q329 448 335 442V310L329 304H301Q295 310 295 316Z" transform="translate(944,0)"></path></g><g transform="translate(1338,0)"><path d=""></path></g><g transform="translate(1504.7,0)"><g><path d="M35 200Q35 302 74 415T180 610T319 704Q320 704 327 704T339 705Q393 701 423 656Q462 596 462 495Q462 380 417 261T302 66T168 -10H161Q125 -10 99 10T60 63T41 130T35 200ZM383 566Q383 668 330 668Q294 668 260 623T204 521T170 421T157 371Q206 370 254 370L351 371Q352 372 359 404T375 484T383 566ZM113 132Q113 26 166 26Q181 26 198 36T239 74T287 161T335 307L340 324H145Q145 321 136 286T120 208T113 132Z"></path></g><g transform="translate(502,-150) scale(0.707)"><path d="M52 289Q59 331 106 386T222 442Q257 442 286 424T329 379Q371 442 430 442Q467 442 494 420T522 361Q522 332 508 314T481 292T458 288Q439 288 427 299T415 328Q415 374 465 391Q454 404 425 404Q412 404 406 402Q368 386 350 336Q290 115 290 78Q290 50 306 38T341 26Q378 26 414 59T463 140Q466 150 469 151T485 153H489Q504 153 504 145Q504 144 502 134Q486 77 440 33T333 -11Q263 -11 227 52Q186 -10 133 -10H127Q78 -10 57 16T35 71Q35 103 54 123T99 143Q142 143 142 101Q142 81 130 66T107 46T94 41L91 40Q91 39 97 36T113 29T132 26Q168 26 194 71Q203 87 217 139T245 247T261 313Q266 340 266 352Q266 380 251 392T217 404Q177 404 142 372T93 290Q91 281 88 280T72 278H58Q52 284 52 289Z"></path></g></g><g transform="translate(2627.8,0)"><path d="M370 305T349 305T313 320T297 358Q297 381 312 396Q317 401 317 402T307 404Q281 408 258 408Q209 408 178 376Q131 329 131 219Q131 137 162 90Q203 29 272 29Q313 29 338 55T374 117Q376 125 379 127T395 129H409Q415 123 415 120Q415 116 411 104T395 71T366 33T318 2T249 -11Q163 -11 99 53T34 214Q34 318 99 383T250 448T370 421T404 357Q404 334 387 320Z"></path><path d="M28 214Q28 309 93 378T250 448Q340 448 405 380T471 215Q471 120 407 55T250 -10Q153 -10 91 57T28 214ZM250 30Q372 30 372 193V225V250Q372 272 371 288T364 326T348 362T317 390T268 410Q263 411 252 411Q222 411 195 399Q152 377 139 338T126 246V226Q126 130 145 91Q177 30 250 30Z" transform="translate(444,0)"></path><path d="M295 316Q295 356 268 385T190 414Q154 414 128 401Q98 382 98 349Q97 344 98 336T114 312T157 287Q175 282 201 278T245 269T277 256Q294 248 310 236T342 195T359 133Q359 71 321 31T198 -10H190Q138 -10 94 26L86 19L77 10Q71 4 65 -1L54 -11H46H42Q39 -11 33 -5V74V132Q33 153 35 157T45 162H54Q66 162 70 158T75 146T82 119T101 77Q136 26 198 26Q295 26 295 104Q295 133 277 151Q257 175 194 187T111 210Q75 227 54 256T33 318Q33 357 50 384T93 424T143 442T187 447H198Q238 447 268 432L283 424L292 431Q302 440 314 448H322H326Q329 448 335 442V310L329 304H301Q295 310 295 316Z" transform="translate(944,0)"></path></g><g transform="translate(3965.8,0)"><path d=""></path></g><g transform="translate(4132.5,0)"><g><path d="M35 200Q35 302 74 415T180 610T319 704Q320 704 327 704T339 705Q393 701 423 656Q462 596 462 495Q462 380 417 261T302 66T168 -10H161Q125 -10 99 10T60 63T41 130T35 200ZM383 566Q383 668 330 668Q294 668 260 623T204 521T170 421T157 371Q206 370 254 370L351 371Q352 372 359 404T375 484T383 566ZM113 132Q113 26 166 26Q181 26 198 36T239 74T287 161T335 307L340 324H145Q145 321 136 286T120 208T113 132Z"></path></g><g transform="translate(502,-150) scale(0.707)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g></g><g transform="translate(2296.3,-719.9)"><g><path d="M21 287Q22 290 23 295T28 317T38 348T53 381T73 411T99 433T132 442Q161 442 183 430T214 408T225 388Q227 382 228 382T236 389Q284 441 347 441H350Q398 441 422 400Q430 381 430 363Q430 333 417 315T391 292T366 288Q346 288 334 299T322 328Q322 376 378 392Q356 405 342 405Q286 405 239 331Q229 315 224 298T190 165Q156 25 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 114 189T154 366Q154 405 128 405Q107 405 92 377T68 316T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(484,289) scale(0.707)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g></g><rect width="5240.1" height="60" x="120" y="220"></rect></g><g transform="translate(13084,0)"><g></g></g><g transform="translate(13251,0)"><path d="M52 648Q52 670 65 683H76Q118 680 181 680Q299 680 320 683H330Q336 677 336 674T334 656Q329 641 325 637H304Q282 635 274 635Q245 630 242 620Q242 618 271 369T301 118L374 235Q447 352 520 471T595 594Q599 601 599 609Q599 633 555 637Q537 637 537 648Q537 649 539 661Q542 675 545 679T558 683Q560 683 570 683T604 682T668 681Q737 681 755 683H762Q769 676 769 672Q769 655 760 640Q757 637 743 637Q730 636 719 635T698 630T682 623T670 615T660 608T652 599T645 592L452 282Q272 -9 266 -16Q263 -18 259 -21L241 -22H234Q216 -22 216 -15Q213 -9 177 305Q139 623 138 626Q133 637 76 637H59Q52 642 52 648Z"></path></g><g transform="translate(14020,0)"><g></g></g><g transform="translate(14187,0)"><path d="M366 683Q367 683 438 688T511 694Q523 694 523 686Q523 679 450 384T375 83T374 68Q374 26 402 26Q411 27 422 35Q443 55 463 131Q469 151 473 152Q475 153 483 153H487H491Q506 153 506 145Q506 140 503 129Q490 79 473 48T445 8T417 -8Q409 -10 393 -10Q359 -10 336 5T306 36L300 51Q299 52 296 50Q294 48 292 46Q233 -10 172 -10Q117 -10 75 30T33 157Q33 205 53 255T101 341Q148 398 195 420T280 442Q336 442 364 400Q369 394 369 396Q370 400 396 505T424 616Q424 629 417 632T378 637H357Q351 643 351 645T353 664Q358 683 366 683ZM352 326Q329 405 277 405Q242 405 210 374T160 293Q131 214 119 129Q119 126 119 118T118 106Q118 61 136 44T179 26Q233 26 290 98L298 109L352 326Z"></path></g><g transform="translate(14707,0)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g></g></g></svg>' }, mirror: { tex: "r=d-2\\,(d\\cdot n)\\,n", svg: '<svg style="vertical-align: -0.566ex;" xmlns="http://www.w3.org/2000/svg" width="17.153ex" height="2.262ex" viewBox="0 -750 7581.4 1000"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M21 287Q22 290 23 295T28 317T38 348T53 381T73 411T99 433T132 442Q161 442 183 430T214 408T225 388Q227 382 228 382T236 389Q284 441 347 441H350Q398 441 422 400Q430 381 430 363Q430 333 417 315T391 292T366 288Q346 288 334 299T322 328Q322 376 378 392Q356 405 342 405Q286 405 239 331Q229 315 224 298T190 165Q156 25 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 114 189T154 366Q154 405 128 405Q107 405 92 377T68 316T57 280Q55 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(728.8,0)"><path d="M56 347Q56 360 70 367H707Q722 359 722 347Q722 336 708 328L390 327H72Q56 332 56 347ZM56 153Q56 168 72 173H708Q722 163 722 153Q722 140 707 133H70Q56 140 56 153Z"></path></g><g transform="translate(1784.6,0)"><path d="M366 683Q367 683 438 688T511 694Q523 694 523 686Q523 679 450 384T375 83T374 68Q374 26 402 26Q411 27 422 35Q443 55 463 131Q469 151 473 152Q475 153 483 153H487H491Q506 153 506 145Q506 140 503 129Q490 79 473 48T445 8T417 -8Q409 -10 393 -10Q359 -10 336 5T306 36L300 51Q299 52 296 50Q294 48 292 46Q233 -10 172 -10Q117 -10 75 30T33 157Q33 205 53 255T101 341Q148 398 195 420T280 442Q336 442 364 400Q369 394 369 396Q370 400 396 505T424 616Q424 629 417 632T378 637H357Q351 643 351 645T353 664Q358 683 366 683ZM352 326Q329 405 277 405Q242 405 210 374T160 293Q131 214 119 129Q119 126 119 118T118 106Q118 61 136 44T179 26Q233 26 290 98L298 109L352 326Z"></path></g><g transform="translate(2526.8,0)"><path d="M84 237T84 250T98 270H679Q694 262 694 250T679 230H98Q84 237 84 250Z"></path></g><g transform="translate(3527,0)"><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g><g transform="translate(4027,0)"><g></g></g><g transform="translate(4194,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(4583,0)"><path d="M366 683Q367 683 438 688T511 694Q523 694 523 686Q523 679 450 384T375 83T374 68Q374 26 402 26Q411 27 422 35Q443 55 463 131Q469 151 473 152Q475 153 483 153H487H491Q506 153 506 145Q506 140 503 129Q490 79 473 48T445 8T417 -8Q409 -10 393 -10Q359 -10 336 5T306 36L300 51Q299 52 296 50Q294 48 292 46Q233 -10 172 -10Q117 -10 75 30T33 157Q33 205 53 255T101 341Q148 398 195 420T280 442Q336 442 364 400Q369 394 369 396Q370 400 396 505T424 616Q424 629 417 632T378 637H357Q351 643 351 645T353 664Q358 683 366 683ZM352 326Q329 405 277 405Q242 405 210 374T160 293Q131 214 119 129Q119 126 119 118T118 106Q118 61 136 44T179 26Q233 26 290 98L298 109L352 326Z"></path></g><g transform="translate(5325.2,0)"><path d="M78 250Q78 274 95 292T138 310Q162 310 180 294T199 251Q199 226 182 208T139 190T96 207T78 250Z"></path></g><g transform="translate(5825.4,0)"><path d="M21 287Q22 293 24 303T36 341T56 388T89 425T135 442Q171 442 195 424T225 390T231 369Q231 367 232 367L243 378Q304 442 382 442Q436 442 469 415T503 336T465 179T427 52Q427 26 444 26Q450 26 453 27Q482 32 505 65T540 145Q542 153 560 153Q580 153 580 145Q580 144 576 130Q568 101 554 73T508 17T439 -10Q392 -10 371 17T350 73Q350 92 386 193T423 345Q423 404 379 404H374Q288 404 229 303L222 291L189 157Q156 26 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 112 180T152 343Q153 348 153 366Q153 405 129 405Q91 405 66 305Q60 285 60 284Q58 278 41 278H27Q21 284 21 287Z"></path></g><g transform="translate(6425.4,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g><g transform="translate(6814.4,0)"><g></g></g><g transform="translate(6981.4,0)"><path d="M21 287Q22 293 24 303T36 341T56 388T89 425T135 442Q171 442 195 424T225 390T231 369Q231 367 232 367L243 378Q304 442 382 442Q436 442 469 415T503 336T465 179T427 52Q427 26 444 26Q450 26 453 27Q482 32 505 65T540 145Q542 153 560 153Q580 153 580 145Q580 144 576 130Q568 101 554 73T508 17T439 -10Q392 -10 371 17T350 73Q350 92 386 193T423 345Q423 404 379 404H374Q288 404 229 303L222 291L189 157Q156 26 151 16Q138 -11 108 -11Q95 -11 87 -5T76 7T74 17Q74 30 112 180T152 343Q153 348 153 366Q153 405 129 405Q91 405 66 305Q60 285 60 284Q58 278 41 278H27Q21 284 21 287Z"></path></g></g></g></svg>' }, crop: { tex: "I(2^{-k}p)", svg: '<svg style="vertical-align: -0.566ex;" xmlns="http://www.w3.org/2000/svg" width="7.436ex" height="2.61ex" viewBox="0 -903.7 3286.5 1153.7"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(504,0)"><path d="M94 250Q94 319 104 381T127 488T164 576T202 643T244 695T277 729T302 750H315H319Q333 750 333 741Q333 738 316 720T275 667T226 581T184 443T167 250T184 58T225 -81T274 -167T316 -220T333 -241Q333 -250 318 -250H315H302L274 -226Q180 -141 137 -14T94 250Z"></path></g><g transform="translate(893,0)"><g><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z"></path></g><g transform="translate(533,413) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M84 237T84 250T98 270H679Q694 262 694 250T679 230H98Q84 237 84 250Z"></path></g><g transform="translate(778,0)"><path d="M121 647Q121 657 125 670T137 683Q138 683 209 688T282 694Q294 694 294 686Q294 679 244 477Q194 279 194 272Q213 282 223 291Q247 309 292 354T362 415Q402 442 438 442Q468 442 485 423T503 369Q503 344 496 327T477 302T456 291T438 288Q418 288 406 299T394 328Q394 353 410 369T442 390L458 393Q446 405 434 405H430Q398 402 367 380T294 316T228 255Q230 254 243 252T267 246T293 238T320 224T342 206T359 180T365 147Q365 130 360 106T354 66Q354 26 381 26Q429 26 459 145Q461 153 479 153H483Q499 153 499 144Q499 139 496 130Q455 -11 378 -11Q333 -11 305 15T277 90Q277 108 280 121T283 145Q283 167 269 183T234 206T200 217T182 220H180Q168 178 159 139T145 81T136 44T129 20T122 7T111 -2Q98 -11 83 -11Q66 -11 57 -1T48 16Q48 26 85 176T158 471L195 616Q196 629 188 632T149 637H144Q134 637 131 637T124 640T121 647Z"></path></g></g></g><g transform="translate(2394.5,0)"><path d="M23 287Q24 290 25 295T30 317T40 348T55 381T75 411T101 433T134 442Q209 442 230 378L240 387Q302 442 358 442Q423 442 460 395T497 281Q497 173 421 82T249 -10Q227 -10 210 -4Q199 1 187 11T168 28L161 36Q160 35 139 -51T118 -138Q118 -144 126 -145T163 -148H188Q194 -155 194 -157T191 -175Q188 -187 185 -190T172 -194Q170 -194 161 -194T127 -193T65 -192Q-5 -192 -24 -194H-32Q-39 -187 -39 -183Q-37 -156 -26 -148H-6Q28 -147 33 -136Q36 -130 94 103T155 350Q156 355 156 364Q156 405 131 405Q109 405 94 377T71 316T59 280Q57 278 43 278H29Q23 284 23 287ZM178 102Q200 26 252 26Q282 26 310 49T356 107Q374 141 392 215T411 325V331Q411 405 350 405Q339 405 328 402T306 393T286 380T269 365T254 350T243 336T235 326L232 322Q232 321 229 308T218 264T204 212Q178 106 178 102Z"></path></g><g transform="translate(2897.5,0)"><path d="M60 749L64 750Q69 750 74 750H86L114 726Q208 641 251 514T294 250Q294 182 284 119T261 12T224 -76T186 -143T145 -194T113 -227T90 -246Q87 -249 86 -250H74Q66 -250 63 -250T58 -247T55 -238Q56 -237 66 -225Q221 -64 221 250T66 725Q56 737 55 738Q55 746 60 749Z"></path></g></g></g></svg>' }, numbers: { tex: "I\\in\\mathbb{R}^{432\\times540\\times3}", svg: '<svg style="vertical-align: -0.09ex;" xmlns="http://www.w3.org/2000/svg" width="13.816ex" height="2.108ex" viewBox="0 -891.7 6106.7 931.7"><g stroke="currentColor" fill="currentColor" stroke-width="0" transform="scale(1,-1)"><g><g><path d="M43 1Q26 1 26 10Q26 12 29 24Q34 43 39 45Q42 46 54 46H60Q120 46 136 53Q137 53 138 54Q143 56 149 77T198 273Q210 318 216 344Q286 624 286 626Q284 630 284 631Q274 637 213 637H193Q184 643 189 662Q193 677 195 680T209 683H213Q285 681 359 681Q481 681 487 683H497Q504 676 504 672T501 655T494 639Q491 637 471 637Q440 637 407 634Q393 631 388 623Q381 609 337 432Q326 385 315 341Q245 65 245 59Q245 52 255 50T307 46H339Q345 38 345 37T342 19Q338 6 332 0H316Q279 2 179 2Q143 2 113 2T65 2T43 1Z"></path></g><g transform="translate(781.8,0)"><path d="M84 250Q84 372 166 450T360 539Q361 539 377 539T419 540T469 540H568Q583 532 583 520Q583 511 570 501L466 500Q355 499 329 494Q280 482 242 458T183 409T147 354T129 306T124 272V270H568Q583 262 583 250T568 230H124V228Q124 207 134 177T167 112T231 48T328 7Q355 1 466 0H570Q583 -10 583 -20Q583 -32 568 -40H471Q464 -40 446 -40T417 -41Q262 -41 172 45Q84 127 84 250Z"></path></g><g transform="translate(1726.6,0)"><g data-mjx-texclass="ORD"><g><path d="M17 665Q17 672 28 683H221Q415 681 439 677Q461 673 481 667T516 654T544 639T566 623T584 607T597 592T607 578T614 565T618 554L621 548Q626 530 626 497Q626 447 613 419Q578 348 473 326L455 321Q462 310 473 292T517 226T578 141T637 72T686 35Q705 30 705 16Q705 7 693 -1H510Q503 6 404 159L306 310H268V183Q270 67 271 59Q274 42 291 38Q295 37 319 35Q344 35 353 28Q362 17 353 3L346 -1H28Q16 5 16 16Q16 35 55 35Q96 38 101 52Q106 60 106 341T101 632Q95 645 55 648Q17 648 17 665ZM241 35Q238 42 237 45T235 78T233 163T233 337V621L237 635L244 648H133Q136 641 137 638T139 603T141 517T141 341Q141 131 140 89T134 37Q133 36 133 35H241ZM457 496Q457 540 449 570T425 615T400 634T377 643Q374 643 339 648Q300 648 281 635Q271 628 270 610T268 481V346H284Q327 346 375 352Q421 364 439 392T457 496ZM492 537T492 496T488 427T478 389T469 371T464 361Q464 360 465 360Q469 360 497 370Q593 400 593 495Q593 592 477 630L457 637L461 626Q474 611 488 561Q492 537 492 496ZM464 243Q411 317 410 317Q404 317 401 315Q384 315 370 312H346L526 35H619L606 50Q553 109 464 243Z"></path></g></g><g transform="translate(755,413) scale(0.707)" data-mjx-texclass="ORD"><g><path d="M462 0Q444 3 333 3Q217 3 199 0H190V46H221Q241 46 248 46T265 48T279 53T286 61Q287 63 287 115V165H28V211L179 442Q332 674 334 675Q336 677 355 677H373L379 671V211H471V165H379V114Q379 73 379 66T385 54Q393 47 442 46H471V0H462ZM293 211V545L74 212L183 211H293Z"></path><path d="M127 463Q100 463 85 480T69 524Q69 579 117 622T233 665Q268 665 277 664Q351 652 390 611T430 522Q430 470 396 421T302 350L299 348Q299 347 308 345T337 336T375 315Q457 262 457 175Q457 96 395 37T238 -22Q158 -22 100 21T42 130Q42 158 60 175T105 193Q133 193 151 175T169 130Q169 119 166 110T159 94T148 82T136 74T126 70T118 67L114 66Q165 21 238 21Q293 21 321 74Q338 107 338 175V195Q338 290 274 322Q259 328 213 329L171 330L168 332Q166 335 166 348Q166 366 174 366Q202 366 232 371Q266 376 294 413T322 525V533Q322 590 287 612Q265 626 240 626Q208 626 181 615T143 592T132 580H135Q138 579 143 578T153 573T165 566T175 555T183 540T186 520Q186 498 172 481T127 463Z" transform="translate(500,0)"></path><path d="M109 429Q82 429 66 447T50 491Q50 562 103 614T235 666Q326 666 387 610T449 465Q449 422 429 383T381 315T301 241Q265 210 201 149L142 93L218 92Q375 92 385 97Q392 99 409 186V189H449V186Q448 183 436 95T421 3V0H50V19V31Q50 38 56 46T86 81Q115 113 136 137Q145 147 170 174T204 211T233 244T261 278T284 308T305 340T320 369T333 401T340 431T343 464Q343 527 309 573T212 619Q179 619 154 602T119 569T109 550Q109 549 114 549Q132 549 151 535T170 489Q170 464 154 447T109 429Z" transform="translate(1000,0)"></path></g><g transform="translate(1500,0)"><path d="M630 29Q630 9 609 9Q604 9 587 25T493 118L389 222L284 117Q178 13 175 11Q171 9 168 9Q160 9 154 15T147 29Q147 36 161 51T255 146L359 250L255 354Q174 435 161 449T147 471Q147 480 153 485T168 490Q173 490 175 489Q178 487 284 383L389 278L493 382Q570 459 587 475T609 491Q630 491 630 471Q630 464 620 453T522 355L418 250L522 145Q606 61 618 48T630 29Z"></path></g><g transform="translate(2278,0)"><path d="M164 157Q164 133 148 117T109 101H102Q148 22 224 22Q294 22 326 82Q345 115 345 210Q345 313 318 349Q292 382 260 382H254Q176 382 136 314Q132 307 129 306T114 304Q97 304 95 310Q93 314 93 485V614Q93 664 98 664Q100 666 102 666Q103 666 123 658T178 642T253 634Q324 634 389 662Q397 666 402 666Q410 666 410 648V635Q328 538 205 538Q174 538 149 544L139 546V374Q158 388 169 396T205 412T256 420Q337 420 393 355T449 201Q449 109 385 44T229 -22Q148 -22 99 32T50 154Q50 178 61 192T84 210T107 214Q132 214 148 197T164 157Z"></path><path d="M462 0Q444 3 333 3Q217 3 199 0H190V46H221Q241 46 248 46T265 48T279 53T286 61Q287 63 287 115V165H28V211L179 442Q332 674 334 675Q336 677 355 677H373L379 671V211H471V165H379V114Q379 73 379 66T385 54Q393 47 442 46H471V0H462ZM293 211V545L74 212L183 211H293Z" transform="translate(500,0)"></path><path d="M96 585Q152 666 249 666Q297 666 345 640T423 548Q460 465 460 320Q460 165 417 83Q397 41 362 16T301 -15T250 -22Q224 -22 198 -16T137 16T82 83Q39 165 39 320Q39 494 96 585ZM321 597Q291 629 250 629Q208 629 178 597Q153 571 145 525T137 333Q137 175 145 125T181 46Q209 16 250 16Q290 16 318 46Q347 76 354 130T362 333Q362 478 354 524T321 597Z" transform="translate(1000,0)"></path></g><g transform="translate(3778,0)"><path d="M630 29Q630 9 609 9Q604 9 587 25T493 118L389 222L284 117Q178 13 175 11Q171 9 168 9Q160 9 154 15T147 29Q147 36 161 51T255 146L359 250L255 354Q174 435 161 449T147 471Q147 480 153 485T168 490Q173 490 175 489Q178 487 284 383L389 278L493 382Q570 459 587 475T609 491Q630 491 630 471Q630 464 620 453T522 355L418 250L522 145Q606 61 618 48T630 29Z"></path></g><g transform="translate(4556,0)"><path d="M127 463Q100 463 85 480T69 524Q69 579 117 622T233 665Q268 665 277 664Q351 652 390 611T430 522Q430 470 396 421T302 350L299 348Q299 347 308 345T337 336T375 315Q457 262 457 175Q457 96 395 37T238 -22Q158 -22 100 21T42 130Q42 158 60 175T105 193Q133 193 151 175T169 130Q169 119 166 110T159 94T148 82T136 74T126 70T118 67L114 66Q165 21 238 21Q293 21 321 74Q338 107 338 175V195Q338 290 274 322Q259 328 213 329L171 330L168 332Q166 335 166 348Q166 366 174 366Q202 366 232 371Q266 376 294 413T322 525V533Q322 590 287 612Q265 626 240 626Q208 626 181 615T143 592T132 580H135Q138 579 143 578T153 573T165 566T175 555T183 540T186 520Q186 498 172 481T127 463Z"></path></g></g></g></g></g></svg>' } };

// src/modules/skin.js
var CLAMP = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
function anatomy(E2) {
  const { M: M2, geo, pools: pools2 } = E2, pl = pools2.skin, n = pl.count, m = geo.get("skin.m"), nm = geo.get("skin.nm"), P2 = new Float32Array(3 * n), N2 = new Float32Array(3 * n);
  for (let v = 0; v < n; v++) {
    const l = Math.hypot(nm[3 * v], nm[3 * v + 1], nm[3 * v + 2]) || 1;
    for (let a = 0; a < 3; a++) {
      P2[3 * v + a] = pl.lo[a] + pl.size[a] * m[3 * v + a] / 65535;
      N2[3 * v + a] = nm[3 * v + a] / l;
    }
  }
  const tri = {}, of = { skinD: [], skinP: [], skinA: [] }, isHand = new Uint8Array(n), isArm = new Uint8Array(n);
  for (const k in of) {
    const v = geo.get(k + ".v"), i = geo.get(k + ".i");
    tri[k] = Uint32Array.from(i, (q) => v[q]);
    for (const q of v) (k === "skinA" ? isArm : isHand)[q] = 1;
  }
  const at = new Uint32Array(n + 1);
  for (const k in tri) for (const q of tri[k]) at[q + 1] += 2;
  for (let v = 0; v < n; v++) at[v + 1] += at[v];
  const fill = at.slice(), adj = new Uint32Array(at[n]);
  for (const k in tri) {
    const I = tri[k];
    for (let q = 0; q < I.length; q += 3) for (let e = 0; e < 3; e++) {
      const a = I[q + e];
      adj[fill[a]++] = I[q + (e + 1) % 3];
      adj[fill[a]++] = I[q + (e + 2) % 3];
    }
  }
  let bend = new Float32Array(n);
  for (let v = 0; v < n; v++) {
    let s = 0, c = 0;
    for (let e = at[v]; e < at[v + 1]; e++) {
      const j = 3 * adj[e], i = 3 * v;
      let a = 0, b = 0;
      for (let q = 0; q < 3; q++) {
        const d = P2[j + q] - P2[i + q];
        a += d * (N2[j + q] - N2[i + q]);
        b += d * d;
      }
      if (b > 0.01) {
        s += a / b;
        c++;
      }
    }
    bend[v] = c ? s / c : 0;
  }
  for (let r = 0; r < 3; r++) {
    const o = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      let s = bend[v], c = 1;
      for (let e = at[v]; e < at[v + 1]; e++) {
        s += bend[adj[e]];
        c++;
      }
      o[v] = s / c;
    }
    bend = o;
  }
  let seed = 5;
  const rnd = () => {
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const near = new Uint32Array(8 * n);
  for (let v = 0; v < n; v++) for (let i = 0; i < 8; i++) {
    let q = v;
    for (let s = 3 + i % 3 * 2; s > 0; s--) {
      const d = at[q + 1] - at[q];
      if (d) q = adj[at[q] + (rnd() * d | 0)];
    }
    near[8 * v + i] = q;
  }
  const H = 2, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], P2[3 * v + a]);
    hi[a] = Math.max(hi[a], P2[3 * v + a]);
  }
  const G = lo.map((l, a) => Math.floor((hi[a] - l) / H) + 1), cell = (x, y, z) => {
    const i = Math.floor((x - lo[0]) / H), j = Math.floor((y - lo[1]) / H), k = Math.floor((z - lo[2]) / H);
    return i < 0 || j < 0 || k < 0 || i >= G[0] || j >= G[1] || k >= G[2] ? -1 : (k * G[1] + j) * G[0] + i;
  };
  const st = new Uint32Array(G[0] * G[1] * G[2] + 1), ce = new Uint32Array(n);
  for (let v = 0; v < n; v++) {
    ce[v] = cell(P2[3 * v], P2[3 * v + 1], P2[3 * v + 2]);
    st[ce[v] + 1]++;
  }
  for (let c = 0; c < st.length - 1; c++) st[c + 1] += st[c];
  const po = st.slice(), items = new Uint32Array(n);
  for (let v = 0; v < n; v++) items[po[ce[v]]++] = v;
  const out = (v, dx, dy, dz, max) => {
    const x = P2[3 * v], y = P2[3 * v + 1], z = P2[3 * v + 2];
    let last2 = -1;
    for (let s = 2; s < max; s += 0.9) {
      const c = cell(x + dx * s, y + dy * s, z + dz * s);
      if (c < 0) return -1;
      if (c === last2) continue;
      last2 = c;
      for (let e = st[c]; e < st[c + 1]; e++) {
        const q = 3 * items[e];
        if (N2[q] * dx + N2[q + 1] * dy + N2[q + 2] * dz > 0.2) return q / 3;
      }
    }
    return -1;
  };
  const dist = (a, b) => Math.hypot(P2[3 * a] - P2[3 * b], P2[3 * a + 1] - P2[3 * b + 1], P2[3 * a + 2] - P2[3 * b + 2]);
  const core = new Float32Array(n);
  let first = n;
  for (let v = 0; v < n; v++) {
    if (isHand[v]) first = Math.min(first, v);
    if (!isHand[v] && !isArm[v]) continue;
    const q = out(v, -N2[3 * v], -N2[3 * v + 1], -N2[3 * v + 2], 46);
    core[v] = q < 0 ? 20 : dist(v, q) / 2;
  }
  for (let r = 0; r < 12; r++) {
    const o = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      let s = core[v], c = 1;
      for (let e = at[v]; e < at[v + 1]; e++) {
        const q = core[adj[e]];
        if (r < 7) s = Math.min(s, q);
        else {
          s += q;
          c++;
        }
      }
      o[v] = s / c;
    }
    core.set(o);
  }
  const K = 8, dirs = Array.from({ length: K }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / K), f = i * 2.39996;
    return [r * Math.cos(f), r * Math.sin(f), Math.sqrt(1 - r * r)];
  }), thru = new Uint32Array((n - first) * K), step = (a, b, x) => {
    const t = CLAMP((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  for (let v = first; v < n; v++) {
    if (!isHand[v]) continue;
    const nx = -N2[3 * v], ny = -N2[3 * v + 1], nz = -N2[3 * v + 2], g = nz >= 0 ? 1 : -1, a = -1 / (g + nz), b = nx * ny * a, turn = rnd() * 6.2832, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < K; i++) {
      const d0 = dirs[i], u = d0[0] * c - d0[1] * s, w = d0[0] * s + d0[1] * c, dx = (1 + g * nx * nx * a) * u + b * w + nx * d0[2], dy = g * b * u + (g + ny * ny * a) * w + ny * d0[2], dz = -g * nx * u - ny * w + nz * d0[2], q = out(v, dx, dy, dz, 24);
      if (q < first) continue;
      const L2 = dist(v, q), k = L2 / (2 * d0[2] * Math.max(N2[3 * q] * dx + N2[3 * q + 1] * dy + N2[3 * q + 2] * dz, 0.3)), red = k * Math.max(0.45 * Math.exp(-L2 / 3.2) / 3.2 + 0.32 * Math.exp(-L2 / 8) / 8 - 0.25 * Math.exp(-L2 / 3) * (1 - step(9, 12.5, L2)), 0), green = k * 0.5 * Math.exp(-L2 / 1.5) * step(4.5, 7, L2);
      thru[(v - first) * K + i] = q - first | Math.round(255 * Math.sqrt(CLAMP(red))) << 16 | Math.round(255 * Math.sqrt(CLAMP(green))) << 24;
    }
  }
  const nearest = (x, y, z, ok) => {
    let b = -1, bd = 1e9;
    for (let k = -2; k < 3; k++) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) {
      const c = cell(x + i * H, y + j * H, z + k * H);
      if (c < 0) continue;
      for (let e = st[c]; e < st[c + 1]; e++) {
        const q = items[e];
        if (!ok[q]) continue;
        const d = (P2[3 * q] - x) ** 2 + (P2[3 * q + 1] - y) ** 2 + (P2[3 * q + 2] - z) ** 2;
        if (d < bd) {
          bd = d;
          b = q;
        }
      }
    }
    return b;
  };
  const uvD = new Float32Array(2 * n).fill(-1), dv = geo.get("skinD.v"), du = geo.get("skinD.uv");
  dv.forEach((q, i) => {
    uvD[2 * q] = du[2 * i];
    uvD[2 * q + 1] = du[2 * i + 1];
  });
  const laceOver = (x, y, z) => {
    let a = 0, b = 0, w = 0;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const c = cell(x + i * H, y + j * H, z + k * H);
      if (c < 0) continue;
      for (let e = st[c]; e < st[c + 1]; e++) {
        const q = items[e];
        if (uvD[2 * q] < 0) continue;
        const d = (P2[3 * q] - x) ** 2 + (P2[3 * q + 1] - y) ** 2 + (P2[3 * q + 2] - z) ** 2, u = Math.exp(-d / 0.9);
        a += u * uvD[2 * q];
        b += u * uvD[2 * q + 1];
        w += u;
      }
    }
    return w > 0 ? [a / w, b / w] : [0, 0];
  };
  const seam = [];
  for (let v = 0; v < n; v++) if (isHand[v] && isArm[v]) seam.push(v);
  return { n, P: P2, N: N2, tri, near, bend, core, thru, first, nearest, laceOver, isHand, seam, rnd };
}
async function skin(E2) {
  const { V, gpu: gpu2, M: M2, maps, S: S2, geo, R, pools: pools2, dev } = E2, A = anatomy(E2), flat = await E2.json("flat"), four = (a) => [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0, a[3] ?? 0];
  const store = (d, access = "read") => {
    const s = V.storage(gpu2, Math.max(16, Math.ceil((d.byteLength ?? d) / 16) * 16), access);
    if (d.byteLength) s.write(d);
    return s;
  };
  const rep = V.sampler(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", maxAnisotropy: 8 });
  const under = store(A.n * 16, "read-write"), mid = store(A.n * 16, "read-write"), fs = await E2.shader("skin_flesh"), fset = { u: { count: A.n, first: A.first, step: 0.01, thin: 1 }, lit: R.lit, lamp: R.lamp, near: store(A.near), thru: store(A.thru), mid, under };
  const only = (sh2, o) => {
    const k = new Set(sh2.reflection.bindings.map((b) => b.name));
    return Object.fromEntries(Object.entries(o).filter(([q2]) => k.has(q2)));
  }, calm = V.compute(gpu2, fs, { entry: "calm", set: only(fs, fset) }), glow = V.compute(gpu2, fs, { entry: "glow", set: only(fs, fset) });
  const flatOf = /* @__PURE__ */ new Map();
  for (const k of ["D", "P"]) {
    const f = new Uint16Array(b64(flat["v" + k]).slice().buffer), v = geo.get(`skin${k}.v`);
    v.forEach((q2, i) => flatOf.set(q2, [f[2 * i], f[2 * i + 1]]));
  }
  const FMT = { ids: ["uint32x2", 0], uv: ["unorm16x2", 8], flat_: ["unorm16x2", 12], rest: ["unorm16x4", 16], info: ["unorm16x4", 24], palm: ["unorm16x4", 32], nail: ["unorm16x2", 40], tan: ["snorm8x4", 44] };
  const mesh = (name) => {
    const m = M2.meshes[name], c = m.verts, B = new ArrayBuffer(c * 48), u32 = new Uint32Array(B), u16 = new Uint16Array(B), i8 = new Int8Array(B), get = (k) => geo.get(`${name}.${k}`), vid = get("v"), uv = get("uv"), isNail = name === "nail", gl = /[DP]$/.test(name) ? geo.get(name.replace("skin", "glove") + ".v") : null, base = pools2[m.pool].base;
    const f = gl ? new Uint16Array(b64(flat["v" + name.slice(-1)]).slice().buffer) : null, [rest, info, palm, nail, tan] = isNail ? [] : ["rest", "info", "palm", "nail", "tan"].map(get), np = pools2.nail, nm = geo.get("nail.m");
    for (let i = 0; i < c; i++) {
      const v = vid[i];
      let w = v, s = v;
      if (gl) w = gl[i] + pools2.glove.base;
      else if (isNail) {
        const p = [0, 1, 2].map((a) => np.lo[a] + np.size[a] * nm[3 * v + a] / 65535), l = A.laceOver(...p);
        s = w = A.nearest(...p, A.isHand);
        u16[24 * i + 20] = Math.round(l[0]);
        u16[24 * i + 21] = Math.round(l[1]);
      } else {
        let bd = 1e9;
        const x = A.P[3 * v], y = A.P[3 * v + 1], z = A.P[3 * v + 2];
        if (y > -150) for (const q2 of A.seam) {
          const d = (A.P[3 * q2] - x) ** 2 + (A.P[3 * q2 + 1] - y) ** 2 + (A.P[3 * q2 + 2] - z) ** 2;
          if (d < bd) {
            bd = d;
            w = q2;
          }
        }
        else w = A.seam[0];
      }
      const o = 12 * i, h = 24 * i;
      u32[o] = v + base;
      u32[o + 1] = w;
      u16[h + 4] = uv[2 * i];
      u16[h + 5] = uv[2 * i + 1];
      const fl = gl ? [f[2 * i], f[2 * i + 1]] : flatOf.get(isNail ? s : w);
      u16[h + 6] = fl[0];
      u16[h + 7] = fl[1];
      u16[h + 11] = Math.round(65535 * CLAMP(A.core[s] / 25));
      if (isNail) continue;
      for (let a = 0; a < 3; a++) {
        u16[h + 8 + a] = rest[3 * i + a];
        u16[h + 16 + a] = palm[3 * i + a];
      }
      for (let a = 0; a < 4; a++) u16[h + 12 + a] = info[4 * i + a];
      u16[h + 19] = Math.round(65535 * CLAMP(A.bend[v] + 0.5));
      u16[h + 20] = nail[2 * i];
      u16[h + 21] = nail[2 * i + 1];
      i8[48 * i + 44] = tan[2 * i];
      i8[48 * i + 45] = tan[2 * i + 1];
    }
    const make = (d, usage) => {
      const b = dev.createBuffer({ size: d.byteLength + 3 & ~3, usage: usage | 8 });
      dev.queue.writeBuffer(b, 0, d);
      return b;
    }, vb = make(new Uint8Array(B), 32), I = new Uint32Array(get("i")), ib = make(I, 16);
    return (...names) => V.geometry(gpu2, { label: name, buffers: [{ buffer: vb, stride: 48, attributes: Object.fromEntries(names.map((k) => [k, { format: FMT[k][0], offset: FMT[k][1] }])) }], vertexCount: c, indexBuffer: ib, indexFormat: "uint32", indexCount: I.length });
  };
  const sh = await E2.shader("skin"), ns = await E2.shader("skin_nail"), cs = await E2.shader("shadow"), q = (m, k) => [four(m[k].lo), four(m[k].size)], none = { writeMask: [] }, cast = [], worn = [], grow = [], growing = (s) => s.morph < 1 || s.skinOn < 1;
  for (const [name, kind, map, mm, hand] of [["skinD", 0, maps.dorsal, M2.uvsizeD, 1], ["skinP", 1, maps.palmar, M2.uvsizeP, 1], ["skinA", 2, maps.dorsal, 17.8, -1]]) {
    const m = M2.meshes[name], g = mesh(name), all = g(...Object.keys(FMT)), [restLo, restSize] = q(m, "rest"), [infoLo, infoSize] = q(m, "info"), [palmLo, palmSize] = q(m, "palm");
    const mat = { uvLo: m.uv.lo, uvSize: m.uv.size, restLo, restSize, infoLo, infoSize, palmLo, palmSize, nailLo: m.nail.lo, nailSize: m.nail.size, kind, mm, hand, texel: map.size[0] / mm };
    for (const [list, GROW] of [[worn, false], [grow, true]]) {
      const d = V.draw(gpu2, { label: name, shader: sh, geometry: all, cull: "back", constants: { GROW } });
      E2.bind(d, sh);
      d.set({ mat, laceMap: map, micro: maps.micro, rep, under, pose: [0, 0, 0, 0], parts: [1, 1, 1, 1] });
      list.push(d);
    }
    for (const GROW of [false, true]) {
      const c = V.draw(gpu2, { label: "cast " + name, shader: cs, geometry: g("ids", "flat_", "rest"), cull: GROW ? "none" : "back", constants: { GROW }, ...none });
      E2.bind(c, cs);
      c.set({ c: { restLo, restSize, kind, a: 0, b: 0, c: 0 } });
      cast.push({ d: c, on: (s) => growing(s) === GROW });
    }
  }
  {
    const g = mesh("nail"), d = V.draw(gpu2, { label: "nail", shader: ns, geometry: g("ids", "uv", "flat_", "rest", "nail"), blend: "alpha" }), D2 = M2.meshes.skinD.uv;
    E2.bind(d, ns);
    d.set({ under, laceMap: maps.dorsal, rep, mat: { uvLo: D2.lo, uvSize: D2.size, mm: M2.uvsizeD, texel: maps.dorsal.size[0] / M2.uvsizeD, a: 0, b: 0 } });
    worn.push(d);
    grow.push(d);
    const c = V.draw(gpu2, { label: "cast nail", shader: cs, geometry: g("ids", "flat_", "rest"), ...none });
    E2.bind(c, cs);
    c.set({ c: { restLo: [0, 0, 0, 0], restSize: [0, 0, 0, 0], kind: 3, a: 0, b: 0, c: 0 } });
    cast.push({ d: c, on: (s) => !growing(s) });
  }
  {
    const ss = await E2.shader("skin_cast_ring");
    for (const n of ["gold", "pearl"]) {
      const m = M2.meshes[n], d = V.draw(gpu2, { label: "cast " + n, shader: ss, geometry: E2.geometry(n, ["position"]), cull: "back", ...none });
      E2.bind(d, ss);
      cast.push({ d, on: (s) => {
        if ((E2.jewel?.arrival?.(s) ?? s.morph) < 0.5) return false;
        d.set({ c: { m: E2.ringAt(s.time), lo: four(m.position.lo), size: four(m.position.size) } });
        return true;
      } });
    }
  }
  {
    const ss = await E2.shader("skin_cast_cloth");
    for (const n of ["ruffle", "band"]) {
      const m = M2.meshes[n], d = V.draw(gpu2, { label: "cast " + n, shader: ss, geometry: E2.geometry(n), cull: "none", ...none });
      E2.bind(d, ss);
      const p = pools2[n], cols = n === "band" ? 841 : M2.ruffleCols;
      d.set({ c: { uvLo: m.uv.lo, uvSize: m.uv.size, base: p.base, cols, rows: p.count / cols, kind: n === "band" ? 1 : 0 }, laceMap: maps[n], rep: S2.rep });
      cast.push({ d, on: (s) => s.morph > (n === "band" ? 0.62 : 0.7) });
    }
  }
  const down = await (async () => {
    const hs = await E2.shader("skin_hair"), v = geo.get("skinA.v"), I = geo.get("skinA.i"), m = M2.meshes.skinA.rest, r = geo.get("skinA.rest"), at = (i, a) => m.lo[a] + m.size[a] * r[3 * i + a] / 65535, D2 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => {
      const l = Math.hypot(...a);
      return a.map((q2) => q2 / l);
    }, ss = (a, b, x) => {
      const t = CLAMP((x - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    const ax = [0.398, 0.8978, 0.1884], org = [-18.352, -50.757, 2.215], xa = unit([1 - ax[0] * ax[0], -ax[0] * ax[1], -ax[0] * ax[2]]), za = unit(X(xa, ax)), pd = [-0.9798, 0.2], ud = [pd[1], -pd[0]], across = xa.map((q2, a) => q2 * ud[0] + za[a] * ud[1]), tri = [], sum = [];
    let total = 0;
    for (let t = 0; t < I.length; t += 3) {
      const c = [0, 1, 2].map((a) => (at(I[t], a) + at(I[t + 1], a) + at(I[t + 2], a)) / 3 - org[a]), dn = -D2(c, ax);
      if (dn < 26 || dn > 172) continue;
      const x = D2(c, xa) + 1, y = D2(c, za) - 1.4, l = Math.hypot(x, y) || 1, inner = (x * pd[0] + y * pd[1]) / l, outer = (x * ud[0] + y * ud[1]) / l, back = ss(0.5, -0.35, inner), rim = ss(-0.15, 0.72, outer);
      const e = [1, 2].map((q2) => [0, 1, 2].map((a) => at(I[t + q2], a) - at(I[t], a))), area = Math.hypot(...X(e[0], e[1])) / 2, w = area * (0.05 + 0.85 * back + 0.36 * rim * (1 - back)) * ss(26, 40, dn) * ss(172, 150, dn);
      if (w <= 0) continue;
      total += w;
      tri.push(t);
      sum.push(total);
    }
    const n = 7e3, u32 = new Uint32Array(n * 4), u8 = new Uint8Array(u32.buffer);
    for (let i = 0; i < n; i++) {
      const x = A.rnd() * total;
      let lo = 0, hi = sum.length - 1;
      while (lo < hi) {
        const c = lo + hi >> 1;
        if (sum[c] < x) lo = c + 1;
        else hi = c;
      }
      const t = tri[lo], e = A.rnd() * 3 | 0;
      u32[4 * i] = v[I[t + e]];
      u32[4 * i + 1] = v[I[t + (e + 1) % 3]];
      for (let k = 0; k < 8; k++) u8[16 * i + 8 + k] = A.rnd() * 256;
    }
    const d = V.draw(gpu2, { label: "down", shader: hs, blend: "alpha", depth: { write: false }, vertices: 8, geometry: V.geometry(gpu2, { label: "down", topology: "triangle-strip", vertexCount: 8, buffers: [{ data: u32, stride: 16, stepMode: "instance", attributes: { ids: { format: "uint32x2", offset: 0 }, a: { format: "unorm8x4", offset: 8 }, b: { format: "unorm8x4", offset: 12 } } }] }) });
    E2.bind(d, hs);
    d.set({ under, hair: { across: four(across), len: 4.2, thick: 0.02, on: 1, pad: 0 } });
    return d;
  })();
  return {
    name: "skin",
    under,
    cloth(p, view, cam) {
      const s = E2.state;
      if (view === "eye" && E2.view || s.skinOn < 0.35) return;
      down.set({ cam, hair: { on: CLAMP((s.skinOn - 0.35) / 0.4) } });
      p.draw(down);
    },
    update(t) {
      const { a, w } = E2.cat(t), o = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j] += w[i] * M2.tendons[a[i]][j];
      for (const d of [...worn.slice(0, 3), ...grow.slice(0, 3)]) d.set({ pose: o, parts: E2.state.skinParts ?? [1, 1, 1, 1] });
    },
    compute(p, s) {
      if (s.skinOn <= 0) return;
      const g = Math.ceil(A.n / 128);
      p.dispatch(calm, g);
      p.dispatch(glow, g);
    },
    pre(f, s) {
      if (s.key[3] <= 0 || s.shadow === false) return;
      f.pass({ target: E2.shadowT, clear: [0, 0, 0, 0] }, (p) => {
        if (s.skinOn > 0) {
          for (const c of cast) if (c.on(s)) p.draw(c.d);
        }
      });
    },
    opaque(p, view, cam) {
      const s = E2.state;
      if (s.skinOn <= 0) return;
      for (const d of growing(s) ? grow : worn) {
        d.set({ cam });
        p.draw(d);
      }
    }
  };
}

// src/modules/jewel.js
var BOX = { lo: [-10.2, -10.8, -12.8], size: [20.4, 21.7, 32], n: [64, 68, 100] };
var CAPS = [[18, 21], [21, 24], [27, 30], [30, 33], [33, 35], [9, 12], [12, 15], [46, 49]];
var RANK = 12;
var SCALE = [0.034973, 0.010146, 0.012479, 31769e-7, 31025e-7, 2951e-6, 22354e-7, 89058e-8, 14305e-7, 7752e-7, 14133e-7, 7545e-7];
var sat2 = (x) => Math.min(1, Math.max(0, x));
var S01 = (a, b, x) => {
  const q = sat2((x - a) / (b - a));
  return q * q * (3 - 2 * q);
};
var arrival = (s) => S01(0.8, 0.97, s.morph) * S01(0.35, 1, s.skinOn);
function sphere(n) {
  let V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], F = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  for (let k = 0; k < n; k++) {
    const seen = /* @__PURE__ */ new Map(), N2 = [], mid = (a, b) => {
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (!seen.has(key)) {
        const v = V[a].map((x, i) => x + V[b][i]), l = Math.hypot(...v);
        seen.set(key, V.length);
        V.push(v.map((x) => x / l));
      }
      return seen.get(key);
    };
    for (const [a, b, c] of F) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      N2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    F = N2;
  }
  return { V, F };
}
async function jewel(E2) {
  const { V, gpu: gpu2, M: M2, P: P2, S: S2 } = E2, N2 = E2.quality.relief ?? 1024, raw = await gunzip(b64(DATA));
  const rt = V.target(gpu2, { size: [N2, N2], format: "rgba16float" });
  V.effect(gpu2, await E2.shader("jewel_relief")).draw(rt);
  const relief = E2.chain(rt, N2, N2, 0, "rgba16float");
  const vol = V.texture(gpu2, { kind: "3d", size: BOX.n, format: "rgba16float", usage: ["storage_binding", "texture_binding"], label: "ring field" });
  V.compute(gpu2, await E2.shader("jewel_sdf"), { set: { box: { lo: [...BOX.lo, 0], size: [...BOX.size, 0], n: [...BOX.n, 0] }, vol } }).dispatch(...BOX.n.map((n) => Math.ceil(n / 4)));
  const sharp = V.sampler(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 8 });
  const mg = M2.meshes.gold, q = E2.geo.get("gold.p"), P0 = [], tri = [], cut = /* @__PURE__ */ new Map(), gi = E2.geo.get("gold.i");
  for (let i = 0; i < mg.verts; i++) P0.push(...[0, 1, 2].map((a) => mg.position.lo[a] + mg.position.size[a] * q[3 * i + a] / 65535), 0);
  const half2 = (a, b) => {
    const k = Math.min(a, b) * 65536 + Math.max(a, b);
    if (!cut.has(k)) {
      cut.set(k, P0.length / 4);
      P0.push((P0[4 * a] + P0[4 * b]) / 2, (P0[4 * a + 1] + P0[4 * b + 1]) / 2, (P0[4 * a + 2] + P0[4 * b + 2]) / 2, 0);
    }
    return cut.get(k);
  };
  for (let i = 0; i < gi.length; i += 3) {
    const [x, y, z] = [gi[i], gi[i + 1], gi[i + 2]], u = half2(x, y), v = half2(y, z), w = half2(z, x);
    tri.push(x, u, w, y, v, u, z, w, v, u, v, w);
  }
  const metal = V.storage(gpu2, P0.length * 4, "read-write");
  metal.write(new Float32Array(P0));
  V.compute(gpu2, await E2.shader("jewel_metal"), { set: { metal } }).dispatch(Math.ceil(P0.length / 256));
  const ball = sphere(5), np = ball.V.length, dir = new Int16Array(np * 4), mix3 = new Uint8Array(np * RANK);
  ball.V.forEach((v, i) => {
    for (let a = 0; a < 3; a++) dir[4 * i + a] = Math.round(v[a] * 32767);
  });
  let o = 0;
  for (let r = 0; r < RANK; r++) {
    let s = 0;
    for (let i = 0; i < np; i++) {
      s = s + raw[o + r * np + i] & 255;
      mix3[i * RANK + r] = s;
    }
  }
  o += np * RANK;
  const basis = new Uint8Array(12 * RANK * 180 * 4);
  for (let r = 0; r < RANK; r++) for (let k = 0; k < 12; k++) for (let c = 0; c < 3; c++) for (let b = 0; b < 180; b++) basis[4 * ((k * RANK + r) * 180 + b) + c] = raw[o + ((r * 12 + k) * 3 + c) * 180 + b];
  const bb = V.storage(gpu2, basis.length, "read"), glow = V.storage(gpu2, RANK * 16, "read-write");
  bb.write(basis);
  const light = V.compute(gpu2, await E2.shader("jewel_light"), { set: { basis: bb, lamp: E2.R.lamp, mix_: glow, sc: E2.scU } });
  const geo = {
    gold: V.geometry(gpu2, { label: "gold", buffers: [], indices: new Uint32Array(tri) }),
    pearl: V.geometry(gpu2, { label: "pearl", buffers: [{ data: dir, attributes: { dir: "snorm16x4" } }, { data: mix3, attributes: { u0: "snorm8x4", u1: "snorm8x4", u2: "snorm8x4" } }], indices: new Uint32Array(ball.F.flat()) })
  };
  const ring = V.uniforms(gpu2, { m: new Float32Array(16), boxLo: [...BOX.lo, 0], boxSize: [...BOX.size, 0], eyeZ: P2.EYE.dist, glint: 1, solid: 1, dbg: 0, caps: CAPS.flatMap(() => [[0, 0, 0, 1], [0, 0, 0, 1]]) });
  const sh = await E2.shader("jewel"), make = (n, opt) => {
    const d = V.draw(gpu2, { label: n, shader: sh, geometry: geo[n], cull: "back", entry: { vertex: "vs_" + n, fragment: "fs_" + n }, ...opt });
    E2.bind(d, sh);
    d.set({ vol, relief, sharp, glow, metal, ring });
    return d;
  };
  const there = [make("gold", {}), make("pearl", {})], coming = [make("pearl", { blend: "premultiplied" }), make("gold", { blend: "premultiplied" })], paint = (list, p, cam) => {
    for (const d of list) {
      d.set({ cam });
      p.draw(d);
    }
  };
  let here = 1;
  const place3 = (t, l) => {
    const m = E2.ringAt(t);
    return [0, 1, 2].map((r) => m[r] * l[0] + m[4 + r] * l[1] + m[8 + r] * l[2] + m[12 + r]);
  };
  return {
    name: "jewel",
    arrival,
    centre: (t) => place3(t, [0, 0, 12.35]),
    mirrored: (t) => place3(t, [-6.34, -1.04, 13.77]),
    // for the camera: the middle of the pearl; the spot on it where the picture is, seen from about the eye
    update(t, s) {
      here = arrival(s);
      if (here <= 0) return;
      const { a, w } = E2.cat(t), f = (i) => [0, 1, 2, 3].map((c) => a.reduce((q2, k, j) => q2 + w[j] * M2.focus[k][i][c], 0));
      ring.set({ m: E2.ringAt(t), glint: S01(0, 0.6, here), solid: S01(0.25, 1, here), dbg: s.jewelDbg ?? 0, caps: CAPS.flatMap(([i, j]) => [f(i), f(j)]) });
    },
    compute(p, s) {
      if (here <= 0) return;
      const k = (s.time / P2.LOOP % 1 + 1) % 1 * 12, k0 = Math.floor(k) % 12;
      light.set({ at: { k0, k1: (k0 + 1) % 12, f: k - Math.floor(k), pad: 0, scale: [SCALE.slice(0, 4), SCALE.slice(4, 8), SCALE.slice(8, 12)] } });
      p.dispatch(light, 1);
    },
    opaque(p, view, cam) {
      if (here >= 1) paint(there, p, cam);
    },
    late(p, view, cam) {
      if (here > 0 && here < 1) paint(coming, p, cam);
    }
  };
}
var DATA = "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";

// src/modules/lace.js
var MAX = { src: "one", dst: "one", op: "max" };
async function lace(E2) {
  const { V, gpu: gpu2, M: M2, maps, S: S2 } = E2, sh = await E2.shader("lace"), RP = E2.pools.ruffle, NC = M2.ruffleCols, NR = RP.count / NC, PW = 8, PH = 4, PC = (NC - 1) / PW, NB = PC * Math.ceil((NR - 1) / PH);
  const sheer = { colors: [{ blend: "alpha" }, { blend: { color: MAX, alpha: MAX } }] };
  const F = await E2.json("flat"), aff = { gloveD: F.D[0], gloveP: F.P[0] };
  const buffer = (n) => V.storage(gpu2, n * 4, "read"), idle2 = buffer(4);
  const skinUnder = E2.skin?.under, fleshOf = (() => {
    if (!skinUnder) return idle2;
    const o = new Uint32Array(E2.pools.glove.count);
    for (const k of ["D", "P"]) {
      const g = E2.geo.get(`glove${k}.v`), s = E2.geo.get(`skin${k}.v`);
      g.forEach((v, i) => {
        o[v] = s[i];
      });
    }
    const b = buffer(o.length);
    b.write(o);
    return b;
  })();
  const make = (n, kind, map, mm, opt, extra = {}) => {
    const m = M2.meshes[n], t = maps[map], d = V.draw(gpu2, { label: "lace " + n, shader: sh, ...sheer, ...opt }), [w, h] = t.size;
    E2.bind(d, sh);
    const out = n === "ruffle" ? 1 : 0, a = aff[n] ?? [[1, 0], [0, 1]], k = F.scale ?? 1;
    d.set({ mat: { uvLo: m.uv.lo, uvSize: m.uv.size, size: [w, h], mm: Array.isArray(mm) ? mm : [mm, mm * h / w], kind, wide: Math.max(0, Math.log2(0.9 / ((Array.isArray(mm) ? mm[0] : mm) / w))), flatZ: n === "gloveD" ? 0.6 : 0.4, proud: 1, row: E2.row(m.pool, out), back: E2.row(m.pool, 1 - out), base: E2.pools[m.pool].base, flesh: kind < 1.5 && skinUnder ? 1 : 0, flat_: [...a[0], ...a[1]].map((q) => q / k), ...extra }, laceMap: t, aniso: S2.aniso, texels: kind > 2 ? S2.rep : S2.lin, order: idle2, fleshOf, under: skinUnder ?? idle2 });
    return d;
  };
  const wall = (n, kind, map, mm) => {
    const geometry2 = E2.geometry(n, ["tan", "flat"]);
    return ["front", "back"].map((cull) => make(n, kind, map, mm, { geometry: geometry2, cull, depth: { write: false } }));
  };
  const [d0, d1] = wall("gloveD", 0, "dorsal", M2.uvsizeD), [p0, p1] = wall("gloveP", 1, "palmar", M2.uvsizeP);
  const fold = make("fold", 2, "palmar", M2.uvsizeP, { geometry: E2.geometry("fold", ["tan", "flat"]), depth: { write: false } }), band = make("band", 4, "band", [34, 9.5], { geometry: E2.geometry("band", ["tan", "flat"]) });
  const patch = [];
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    const a = j * (PW + 1) + i, b = a + PW + 1;
    patch.push(a, b, b + 1, a, b + 1, a + 1);
  }
  const pg = V.geometry(gpu2, { label: "ruffle patch", buffers: [], vertexCount: (PW + 1) * (PH + 1), indices: new Uint32Array(patch) });
  const m0 = E2.geo.get("ruffle.m"), mb = E2.geo.get("ruffle.b"), R3 = 3 * RP.rank, mid = Array.from({ length: NB }, (_, b) => (Math.min((Math.floor(b / PC) + 0.5) * PH, NR - 1) | 0) * NC + ((b % PC + 0.5) * PW | 0));
  const sorted = { eye: null, view: null };
  for (const k of ["eye", "view"]) {
    const list = buffer(NB), d = make("ruffle", 3, "ruffle", 99, { geometry: pg, instances: NB, entry: { vertex: "vs_ruffle" }, depth: { write: false } });
    d.set({ order: list });
    sorted[k] = { d, list, last: "" };
  }
  const at = new Float32Array(3 * NB), dep = new Float32Array(NB), ord = new Uint32Array(NB);
  let atT = NaN;
  const sort = (q, t, c) => {
    const key = `${t.toFixed(3)},${c.fwd.map((x) => x.toFixed(3))}`;
    if (key === q.last) return;
    q.last = key;
    if (atT !== t) {
      atT = t;
      const w = E2.weightsAt("ruffle", t);
      for (let b = 0; b < NB; b++) {
        const v = mid[b];
        for (let a = 0; a < 3; a++) {
          let p = RP.lo[a] + RP.size[a] * m0[3 * v + a] / 65535;
          for (let j = 0; j < RP.rank; j++) p += w[j] * mb[v * R3 + 3 * j + a];
          at[3 * b + a] = p;
        }
      }
    }
    const f = c.fwd;
    for (let b = 0; b < NB; b++) {
      dep[b] = at[3 * b] * f[0] + at[3 * b + 1] * f[1] + at[3 * b + 2] * f[2];
      ord[b] = b;
    }
    ord.sort((x, y) => dep[y] - dep[x]);
    q.list.write(ord);
  };
  const NF = E2.quality.fibres ?? 24e3, fibre = NF && await (async () => {
    let seed = 7;
    const rnd = () => {
      seed = seed + 1831565813 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    const rec = new Uint32Array(NF * 8), u16 = (x) => Math.max(0, Math.min(65535, Math.round(x * 65535))), GP = E2.pools.glove, gm = E2.geo.get("glove.m"), at3 = (v) => [0, 1, 2].map((c) => GP.lo[c] + GP.size[c] * gm[3 * v + c] / 65535);
    const tri = [], cdf = [];
    let sum = 0;
    const mesh = ["gloveD", "gloveP"].map((n) => ({ v: E2.geo.get(n + ".v"), uv: E2.geo.get(n + ".uv"), i: E2.geo.get(n + ".i"), q: M2.meshes[n].uv, flat: new Uint16Array(b64(F[n === "gloveD" ? "vD" : "vP"]).slice().buffer) }));
    mesh.forEach((m, k) => {
      for (let i = 0; i < m.i.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => at3(m.v[m.i[i + j]])), u = b.map((x, j) => x - a[j]), w = c.map((x, j) => x - a[j]);
        sum += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
        tri.push(k, i);
        cdf.push(sum);
      }
    });
    const NB_ = 841, bandV = M2.meshes.band.uv, rufV = M2.meshes.ruffle.uv;
    for (let f = 0; f < NF; f++) {
      const o = 8 * f, z = rnd();
      let kind, a, b, ua, ub, fa = 0, fb = 0, len = Math.min(0.16 - 0.3 * Math.log(1 - rnd() * 0.985), 1.6);
      if (z < 0.76) {
        const t = rnd() * sum;
        let lo = 0, hi = cdf.length - 1;
        while (lo < hi) {
          const c = lo + hi >> 1;
          if (cdf[c] < t) lo = c + 1;
          else hi = c;
        }
        const m = mesh[kind = tri[2 * lo]], j = Math.floor(rnd() * 3), i = m.i[tri[2 * lo + 1] + j], k = m.i[tri[2 * lo + 1] + (j + 1) % 3];
        const pu = (i2) => u16(m.q.lo[0] + m.q.size[0] * m.uv[2 * i2] / 65535) | u16(m.q.lo[1] + m.q.size[1] * m.uv[2 * i2 + 1] / 65535) << 16, pf = (i2) => m.flat[2 * i2] | m.flat[2 * i2 + 1] << 16;
        a = GP.base + m.v[i];
        b = GP.base + m.v[k];
        ua = pu(i);
        ub = pu(k);
        fa = pf(i);
        fb = pf(k);
      } else if (z < 0.95) {
        kind = 2;
        const c = Math.floor(rnd() * (NC - 3)), r = rnd() < 0.5 ? NR - 6 + Math.floor(rnd() * 5) : 2 + Math.floor(rnd() * (NR - 4)), pu = (r2, c2) => u16(c2 / (NC - 1)) | u16(rufV.lo[1] + rufV.size[1] * r2 / (NR - 1)) << 16;
        a = RP.base + r * NC + c;
        b = a + NC + 1;
        ua = pu(r, c);
        ub = pu(r + 1, c + 1);
        len *= 0.85;
      } else {
        kind = 3;
        const B = E2.pools.band, c = Math.floor(rnd() * (NB_ - 3)), r = Math.floor(rnd() * 10), pu = (r2, c2) => u16(c2 / (NB_ - 1)) | u16(bandV.lo[1] + bandV.size[1] * r2 / 10) << 16;
        a = B.base + r * NB_ + c;
        b = a + NB_ + 2;
        ua = pu(r, c);
        ub = pu(r + 1, c + 2);
      }
      rec.set([a, b, ua, ub, fa, fb, (Math.floor(rnd() * 255) | Math.min(255, Math.round(len / 2 * 255)) << 8 | Math.round((0.1 + 0.75 * rnd() * rnd()) * 255) << 16) >>> 0, (Math.floor(rnd() * 536870911) << 3 | kind) >>> 0], o);
    }
    const fib = V.storage(gpu2, rec.byteLength, "read-write");
    fib.write(rec);
    V.compute(gpu2, await E2.shader("lace_seat"), { set: { fib, m0: maps.dorsal, m1: maps.palmar, m2: maps.ruffle, m3: maps.band, rep: S2.rep } }).dispatch(Math.ceil(NF / 64));
    const fs = await E2.shader("lace_fibre"), hairs = V.geometry(gpu2, { label: "fibre", buffers: [], vertexCount: 10, topology: "triangle-strip" }), pool = [["glove", 0], ["glove", 0], ["ruffle", 0], ["band", 0]].map(([n]) => [E2.pools[n].base, E2.row(n, 0), E2.row(n, 1), 0]);
    const one = (gain, instances) => {
      const d = V.draw(gpu2, { label: "loose fibres", shader: fs, geometry: hairs, instances, ...sheer, depth: { write: false } });
      E2.bind(d, fs);
      d.set({ fib, set_: { pool, gain, grow: 0, face: 0.22, pad: 0 } });
      return d;
    };
    const tuft = 2.6 * 24e3 / NF;
    return { view: one(tuft, NF), eye: one(3 * tuft, Math.floor(NF / 3)) };
  })();
  return {
    name: "lace",
    fold,
    band,
    sorted,
    fibre,
    update(t, s, c) {
      if (s.morph <= 0.68) return;
      sort(sorted.view, t, c);
      if (E2.view) sort(sorted.eye, t, E2.eyeCam);
    },
    cloth(p, view, cam) {
      const m = E2.state.morph, draw3 = (d) => {
        d.set({ cam });
        p.draw(d);
      };
      [d0, p0, d1, p1].forEach(draw3);
      if (m > 0.8) draw3(fold);
      if (m > 0.6) draw3(band);
      if (m > 0.68) draw3(sorted[view].d);
      if (fibre) draw3(fibre[view]);
    }
  };
}

// src/modules/thread.js
var mix2 = (a, b, q) => a + (b - a) * q;
var sat3 = (x) => Math.min(1, Math.max(0, x));
var ramp = (a, b, x) => {
  const t = sat3((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
async function thread(E2) {
  const { V, gpu: gpu2, maps, M: M2, S: S2 } = E2, J = await E2.json("thread"), [HW, HH] = J.pane;
  const u16 = (b, o, n) => {
    const a = new Uint16Array(n);
    for (let i = 0; i < n; i++) a[i] = b[o + i] | b[o + n + i] << 8;
    return a;
  }, run = (a) => {
    for (let i = 1; i < a.length; i++) a[i] = a[i] + a[i - 1];
    return a;
  };
  const X = (q2) => (q2 / 65535 * 2 - 1) * HW, Y = (q2) => (q2 / 65535 * 2 - 1) * HH, stor = (data) => {
    const s = V.storage(gpu2, Math.ceil(data.byteLength / 16) * 16, "read");
    s.write(data);
    return s;
  };
  const TX = Math.ceil(2 * HW / J.tile), TY = Math.ceil(2 * HH / J.tile), cell = (x, y) => Math.min(TY - 1, Math.floor((y + HH) / J.tile)) * TX + Math.min(TX - 1, Math.floor((x + HW) / J.tile));
  const net = await (async () => {
    const { verts: nv, walls: nw } = J.net, b = await gunzip(b64(J.net.gz)), x = run(u16(b, 0, nv)), y = run(u16(b, 2 * nv, nv)), a = run(u16(b, 4 * nv, nw)), c = u16(b, 4 * nv + 2 * nw, nw), px = Float32Array.from(x, X), py = Float32Array.from(y, Y), B = Uint16Array.from(c, (d, i) => a[i] + d), at = Array.from({ length: nv }, () => []);
    for (let i = 0; i < nw; i++) {
      at[a[i]].push(B[i]);
      at[B[i]].push(a[i]);
    }
    const half2 = (v, w) => {
      const t = Math.atan2(py[w] - py[v], px[w] - px[v]);
      let l = 7, r = 7;
      for (const u of at[v]) {
        if (u === w) continue;
        const q2 = ((Math.atan2(py[u] - py[v], px[u] - px[v]) - t) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        l = Math.min(l, q2);
        r = Math.min(r, 2 * Math.PI - q2);
      }
      const cot = (q2) => q2 > 6.9 ? -9 : Math.max(-9, Math.min(4, 1 / Math.tan(q2 / 2)));
      return [cot(l), cot(r)];
    };
    const order = Array.from({ length: nw }, (_, i) => i), key = order.map((i) => cell((px[a[i]] + px[B[i]]) / 2, (py[a[i]] + py[B[i]]) / 2));
    order.sort((i, j) => key[i] - key[j] || i - j);
    const out = new Float32Array(nw * 8), first = new Uint32Array(TX * TY + 1);
    order.forEach((i, k) => {
      const v = a[i], w = B[i], A = half2(v, w), Z = half2(w, v);
      out.set([px[v], py[v], px[w], py[w], A[0], A[1], Z[1], Z[0]], 8 * k);
      first[key[i] + 1]++;
    });
    for (let i = 0; i < TX * TY; i++) first[i + 1] += first[i];
    return { buf: stor(out), first, count: nw };
  })();
  const yarn = await (async () => {
    const { strands: ns, points: np } = J.yarn, b = await gunzip(b64(J.yarn.gz)), kind = b.subarray(0, ns), n = b.subarray(ns, 2 * ns);
    let o = 2 * ns;
    const sx = run(u16(b, o, ns)), sy = run(u16(b, o + 2 * ns, ns));
    o += 4 * ns;
    const nd = np - ns, dx = new Int8Array(b.buffer, b.byteOffset + o, nd), dy = new Int8Array(b.buffer, b.byteOffset + o + nd, nd), dr = new Int8Array(b.buffer, b.byteOffset + o + 2 * nd, np);
    const f = new Float32Array(np * 4), bits = new Uint32Array(f.buffer), first = Array.from({ length: 6 }, () => new Uint32Array(TX * TY + 1));
    let i = 0, j = 0;
    for (let s = 0; s < ns; s++) {
      let qx = sx[s], qy = sy[s], vx = 0, vy = 0, r = 0, len = 0, mx = 0, my = 0;
      const at = i;
      for (let k = 0; k < n[s]; k++, i++) {
        if (k) {
          vx = vx + dx[j] << 24 >> 24;
          vy = vy + dy[j] << 24 >> 24;
          qx += vx;
          qy += vy;
          j++;
        }
        r = r + dr[i] & 255;
        const x = X(qx), y = Y(qy);
        if (k) len += Math.hypot(x - f[4 * i - 4], y - f[4 * i - 3]);
        f[4 * i] = x;
        f[4 * i + 1] = y;
        f[4 * i + 2] = r / 1e3;
        mx += x;
        my += y;
        bits[4 * i + 3] = (kind[s] | (k === 0 ? 8 : 0) | (k === n[s] - 1 ? 16 : 0) | s * 7919 % 2048 << 5 | Math.min(65535, Math.round(len * 200)) << 16) >>> 0;
      }
      first[kind[s]][cell(mx / n[s], my / n[s]) + 1] += n[s];
    }
    let base = 0;
    for (const t of first) {
      t[0] = base;
      for (let j2 = 0; j2 < TX * TY; j2++) t[j2 + 1] += t[j2];
      base = t[TX * TY];
    }
    return { buf: stor(f), first, count: np };
  })();
  const zero = [0, 0, 0, 0], block = () => V.uniforms(gpu2, { win: [0, 0, 12, 1], lamp: zero, view: [1, 1, 1, 1], body: zero, part: zero, time: zero, tone: zero }), st = { scene: block(), view: block(), eye: block() };
  const sh = {};
  for (const n of ["net", "yarn", "glass", "lace", "hair", "dust"]) sh[n] = await E2.shader("thread_" + n);
  const add = { color: { src: "zero", dst: "one" }, alpha: { src: "one", dst: "one-minus-src-alpha" } }, put = { color: { src: "one", dst: "zero" }, alpha: { src: "one", dst: "one-minus-src-alpha" } }, flat = { depth: false, colors: [{ blend: "alpha" }, { writeMask: [] }] };
  const make = (name, label, entry, opt, set) => {
    const d = V.draw(gpu2, { label: "thread " + label, shader: sh[name], entry, ...opt });
    d.set({ fluence: E2.fluence, lin: S2.lin, ...set });
    return d;
  };
  const quad = { vertices: 6 }, piece = (n, map, mm, k) => {
    const m = M2.meshes[n], t = maps[map], g = E2.geometry(n, ["flat"]), a = E2.flatAxes?.[k];
    return { g, set: { mat: { uvLo: m.uv.lo, uvSize: m.uv.size, size: t.size, mm, mine: k, ax: a ?? [1, 0, 0, 1], pane: [D.hw, D.hh, 0, 0] }, laceMap: t, aniso: S2.aniso } };
  };
  const F = await E2.json("flat"), axes = (k) => [...F[k][0][0], ...F[k][0][1]];
  E2.flatAxes = [axes("D"), axes("P")];
  const pD = piece("gloveD", "dorsal", M2.uvsizeD, 0), pP = piece("gloveP", "palmar", M2.uvsizeP, 1);
  delete E2.flatAxes;
  const strip = (n) => V.geometry(gpu2, { label: "thread strip", buffers: [], vertexCount: n, topology: "triangle-strip" });
  const pic = {
    back: make("glass", "glass", { vertex: "vs_full", fragment: "fs_back" }, flat),
    net: make("net", "net", { fragment: "fs_main" }, { ...flat, ...quad }, { walls: net.buf }),
    yarn: make("yarn", "yarn", { fragment: "fs_main" }, { ...flat, ...quad }, { pts: yarn.buf }),
    lamp: make("glass", "lamps", { vertex: "vs_lamp", fragment: "fs_lamp" }, { ...flat, ...quad, colors: [{ blend: "premultiplied" }, { writeMask: [] }] }),
    hairN: make("hair", "fibres of the net", { vertex: "vs_wall" }, { ...flat, geometry: strip(16) }, { walls: net.buf }),
    hairY: make("hair", "fibres of the yarn", { vertex: "vs_yarn" }, { ...flat, geometry: strip(16) }, { pts: yarn.buf }),
    dust: make("dust", "dust", void 0, { ...flat, ...quad, colors: [{ blend: "premultiplied" }, { writeMask: [] }] }),
    d: make("lace", "back piece", { fragment: "fs_main" }, { ...flat, geometry: pD.g }, pD.set),
    p: make("lace", "palm piece", { fragment: "fs_main" }, { ...flat, geometry: pP.g }, pP.set)
  };
  const sc = {
    clear: make("glass", "clear glass", { vertex: "vs_full", fragment: "fs_clear" }, { depth: false, blend: add }),
    net: make("net", "net, for the solver", { fragment: "fs_scene" }, { depth: false, blend: add, ...quad }, { walls: net.buf }),
    yarn: make("yarn", "yarn, for the solver", { fragment: "fs_scene" }, { depth: false, blend: add, ...quad }, { pts: yarn.buf }),
    bars: make("glass", "bars, for the solver", { vertex: "vs_lamp", fragment: "fs_bars" }, { depth: false, blend: put, ...quad }),
    d: make("lace", "back piece, for the solver", { fragment: "fs_scene" }, { depth: false, blend: add, geometry: pD.g }, pD.set),
    p: make("lace", "palm piece, for the solver", { fragment: "fs_scene" }, { depth: false, blend: add, geometry: pP.g }, pP.set)
  };
  const ranges = (first, win, aspect) => {
    const g = 1.2, x0 = Math.max(0, Math.floor((win[0] - win[2] * aspect - g + HW) / J.tile) - 1), x1 = Math.min(TX - 1, Math.floor((win[0] + win[2] * aspect + g + HW) / J.tile) + 1), y0 = Math.max(0, Math.floor((win[1] - win[2] - g + HH) / J.tile) - 1), y1 = Math.min(TY - 1, Math.floor((win[1] + win[2] + g + HH) / J.tile) + 1), o = [];
    if (x1 < x0) return o;
    for (let y = y0; y <= y1; y++) {
      const a = first[y * TX + x0], b = first[y * TX + x1 + 1];
      if (b > a) {
        const l = o.at(-1);
        if (l && l[0] + l[1] === a) l[1] += b - a;
        else o.push([a, b - a]);
      }
    }
    return o;
  };
  const strands = (pass2, set, u, win, aspect, w) => {
    if (w <= 0) return;
    set.net.set({ st: u });
    for (const [a, n] of ranges(net.first, win, aspect)) pass2.draw(set.net, { firstInstance: a, instances: n });
    set.yarn.set({ st: u });
    for (const k of [1, 2, 3, 4, 5]) for (const [a, n] of ranges(yarn.first[k], win, aspect)) pass2.draw(set.yarn, { firstInstance: a, instances: n });
  };
  const q = { thread: 15, threadFar: 7, glass: 0.05, haze: 0.17, lit: 1.35, power: 0.8, wide: 0.56, top: 3, lamp: 900, core: [1.7, 4.5], unit: 1, near: 30, far: 44, palm: [18, 50] };
  const stage2 = (s, aspect, rows) => {
    const h = s.win[2], wide = ramp(Math.log(8), Math.log(119), Math.log(h)), draw3 = 1 - ramp(q.near, q.far, h), S0 = q.lamp, texel = 2 * h / E2.airN, sub2 = s.sub, sp = Math.max(sub2, 4 * texel), free = 1.8 * sub2 * S0 / (2 * Math.PI * 0.45 * h), power = mix2(q.power, q.wide, ramp(26, 100, h));
    const fluff = 1 - ramp(9, 20, h), octave = Math.floor(Math.log2(h / 6));
    return { win: [...s.win, 2 * h / rows], lamp: [s.key[0], s.key[1], sub2, s.key[3]], view: [aspect, s.macro, q.lit / free * (s.glow ?? 1), power], body: [mix2(q.thread, q.threadFar, wide) / h, q.glass / h, q.haze / q.lit * (1 - 0.45 * ramp(30, 100, h)), q.unit], part: [draw3, 1 - draw3, ramp(...q.palm, h), mix2(1, (P.EYE.dist - P.Z0) / (P.EYE.dist - P.Z0 + 0.6), ramp(40, 118, h))], time: [s.time, S0, sp, mix2(...q.core, ramp(Math.log(2), Math.log(20), Math.log(h)))], tone: [q.top, fluff, 2 ** octave, Math.log2(h / 6) - octave] };
  };
  const L2 = Math.log, lnH = curve([[0, L2(HH)], [5.4, L2(HH)], [7.2, L2(46)], [9.1, L2(5)], [10.9, L2(1.05)], [13.2, L2(0.5)], [15.8, L2(0.56)], [18.8, L2(1.5)], [22.6, L2(3.4)], [26.6, L2(7)], [30, L2(12.5)], [33.2, L2(33)], [36.6, L2(88)], [39.8, L2(HH)], [60, L2(HH)]]);
  const NET = [-2.2, -1.2], DT = 1 / 60, T0 = 11, way = (() => {
    const o = [[0, 0]];
    let x = 0, y = 0;
    for (let t = T0; t < 38; t += DT) {
      const h = Math.exp(lnH(t)), v = 0.085 * Math.min(h, 9) * ramp(T0, 15, t) * (1 - ramp(29.5, 36, t)), a = 2.45 - 0.115 * (t - T0) + 0.35 * Math.sin(t * 0.61);
      x += Math.cos(a) * v * DT;
      y += Math.sin(a) * v * DT;
      o.push([x, y]);
    }
    return o;
  })();
  const drift = (t) => {
    const k = Math.max(0, Math.min(way.length - 1.001, (t - T0) / DT)), i = Math.floor(k), f = k - i;
    return [0, 1].map((c) => mix2(way[i][c], way[i + 1][c], f));
  };
  const path = (t, { start: start2 = [-52, 26] } = {}) => {
    const h = Math.exp(lnH(t)), d = drift(t), go = ramp(4.2, 6.2, t), lamp = [0, 1].map((c) => mix2(start2[c], NET[c], go) + d[c]), into = 1 - ramp(5.4, 9.4, t), lean = ramp(15, 19, t) * (1 - ramp(28, 33, t)), out = ramp(31.5, 39.4, t);
    const at = [0, 1].map((c) => start2[c] / HH * into + [-0.1 * Math.cos(t * 0.21), 0.09 * Math.sin(t * 0.17 + 1)][c] * lean + lamp[c] / HH * out);
    return { win: [lamp[0] - at[0] * h, lamp[1] - at[1] * h, h], key: [...lamp, 0.3, 1], sub: 0.11, macro: 1, inGlass: 1, glow: ramp(6, 10.6, t) ** 2.4 };
  };
  const h1 = (u) => u.win[2];
  return {
    name: "thread",
    q,
    net,
    yarn,
    st,
    hearts: J.hearts,
    stage: stage2,
    path,
    airPane(pass2, s) {
      const u = stage2(s, 1, E2.airN);
      u.time[0] = -1;
      st.scene.set(u);
      const go = (d) => {
        d.set({ st: st.scene });
        pass2.draw(d);
      };
      go(sc.clear);
      if (u.part[2] > 0) go(sc.p);
      if (u.part[1] > 0) go(sc.d);
      strands(pass2, sc, st.scene, s.win, 1, u.part[0]);
      go(sc.bars);
    },
    late(pass2, view, cam) {
      const s = E2.state;
      if (!(s.macro > 0)) return;
      const T2 = view === "eye" ? E2.eyeT : E2.viewT, aspect = (view === "eye" ? E2.eyeCam : E2.viewCam).aspect, u = stage2(s, aspect, T2.size[1]), U = st[view];
      U.set(u);
      const go = (d) => {
        d.set({ st: U });
        pass2.draw(d);
      };
      go(pic.back);
      if (u.part[2] > 0) go(pic.p);
      if (u.part[1] > 0) go(pic.d);
      strands(pass2, pic, U, s.win, aspect, u.part[0]);
      if (u.tone[1] > 0) {
        pic.hairN.set({ st: U });
        for (const [a, n] of ranges(net.first, s.win, aspect)) pass2.draw(pic.hairN, { firstInstance: a, instances: n });
        pic.hairY.set({ st: U });
        for (const k of [2, 3, 4]) for (const [a, n] of ranges(yarn.first[k], s.win, aspect)) pass2.draw(pic.hairY, { firstInstance: a, instances: n });
      }
      if (h1(u) < 40) {
        pic.dust.set({ st: U });
        pass2.draw(pic.dust, { instances: 3 * 26 * 26 });
      }
      go(pic.lamp);
    }
  };
}

// src/modules/pane.js
var STENCIL = "H4sIAAAAAAACA+3ZQbarIAwAUDkMGLIElsLScCd/K+7kuQSHDjzmH6VKsIGYfvrOH8jovdbeKiQx2K57xjM+HaGxB205BX1TT9/3/NDWC+uNg0zyPADAUplp/NVmO5g4l6u31rzx6r3PgE1eYL0Jf66BN/Oeu+8FPLklz6fXArMetrGn8cnbwvqG5O3rO9dSab2ub1fzOg314M4/H/Byo2MG+oJYzxOz16ncW+oJB6Ur+9Tri/+lKbvveaFnaqt7zzMSz2UzRkXLFpb/tedwUbNkhOIvH7/nKTL4vcybmnqG98IP8lw2Px95IPPmjkkm+CPwNOspcF/0yIrWFQjS06vEU5ggk8mstq234JjjvC6/IRGenbEXuF6ruQddPZncJPLCb3t+xC8D15vjL7RU8IdB5OEbkvsND3qhNwg8BVwD7zJvIBKo+9ijkkmvuObyHpfsuze388yCPa4dau8ZJpns3NZzJU9DGj1do0hvwodkf6Yx0jckyvNjwbO8RyWT3FuqXhhknhJ5KPU+9KAveHg9BrIHopJJwfbJhfDUgS2lHVzJ06TH7zApT6+Zx7VD+zQ09WzyqOQ0i9BzKfsoz85Cz4s8th3angjUPDcJPRSNVDvk8hBjPcV4Xuhp+Kl6IffYdsig3UALz0K6IVHJFFN0ve25ta3nUbdNeOri8e3fbJp6MKdVIJJJCz0Fk655WznAdYfzNIwSj22HDAwpOwlvKwcSz0KfbkhEMlU8st9w0FW9rbwUPPL+5ld0DOH53MMVjbz/hgXt4ChvjEF409uv9fSIZApDFiWct8fKefS/e3uuhYoXXzk9XNGo9dhry8m8e6riUfGybz7OHdd7Minoil5x81bxtNDbp+4Mk3fPrPkbXDu0H+gq3iLyYuAfHpHsVubFcDrKCuG5WeTF6bVlzx9ef6sdil93eMSj/iDz4tvHRby3Q0cpu+vFSDFFz8YzTg/IQ90LmWev17tl6PRK1OmsANXw688dl7puTOLnlxczn70b++wKe9O19zu85fR67sejOG+66Ln8/HruWaK663nmelWsFvE0C94s8qb0SNG8r4fcG9OyFLzptR7TMX+1BuEVpnsV1IUfGyXjtVa+1e/3/hW3a/eMZzzjGc/4zvgL0Q2+8gAoAAA=";
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
async function pane(E2) {
  const { V, gpu: gpu2, D: D2, P: P2 } = E2, sh = await E2.shader("pane"), gsh = await E2.shader("pane_glow"), ash = await E2.shader("pane_air"), x = D2.hw, y = D2.hh, z0 = P2.Z0, z1 = D2.paneFront;
  const mirrored = V.sampler(gpu2, { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear", maxAnisotropy: 16, addressModeU: "mirror-repeat", addressModeV: "mirror-repeat" });
  const glow = V.storage(gpu2, (4 * 96 + 1) * 16, "read-write"), jGlow = V.compute(gpu2, gsh, { label: "pane glow" });
  E2.bind(jGlow, gsh);
  jGlow.set({ mirrored, glow });
  const stencil = V.texture(gpu2, { kind: "2d", size: [320, 64], format: "r8unorm", mipLevelCount: 7, usage: ["copy_dst", "texture_binding"], label: "stencil" });
  {
    const bits = await gunzip(b64(STENCIL));
    let w = 640, h = 128, a = Float32Array.from({ length: w * h }, (_, i) => bits[i >> 3] >> 7 - (i & 7) & 1);
    for (let l = -1; l < 7; l++) {
      if (l >= 0) E2.dev.queue.writeTexture({ texture: stencil.gpu, mipLevel: l }, Uint8Array.from(a, (v) => Math.round(v * 255)), { bytesPerRow: w }, [w, h]);
      const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), n = new Float32Array(W * H), sx = w > 1 ? 2 : 1, sy = h > 1 ? 2 : 1;
      for (let y2 = 0; y2 < H; y2++) for (let x2 = 0; x2 < W; x2++) {
        let s = 0;
        for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) s += a[(y2 * sy + j) * w + x2 * sx + i];
        n[y2 * W + x2] = s / sx / sy;
      }
      a = n;
      w = W;
      h = H;
    }
  }
  const mesh = (faces) => {
    const p = [], n = [];
    for (const [c, nn] of faces) for (const k of [0, 1, 2, 0, 2, 3]) {
      p.push(...c[k]);
      n.push(...nn);
    }
    return V.geometry(gpu2, { label: "pane", buffers: [{ data: new Float32Array(p), attributes: { position: "float32x3" } }, { data: new Float32Array(n), attributes: { normal: "float32x3" } }] });
  };
  const FRONT = [[[-x, -y, z1], [x, -y, z1], [x, y, z1], [-x, y, z1]], [0, 0, 1]], LAMPS = [[[x, -y, z0], [-x, -y, z0], [-x, y, z0], [x, y, z0]], [0, 0, -1]];
  const EDGES = [[[[-x, -y, z0], [-x, -y, z1], [-x, y, z1], [-x, y, z0]], [-1, 0, 0]], [[[x, -y, z1], [x, -y, z0], [x, y, z0], [x, y, z1]], [1, 0, 0]], [[[-x, -y, z0], [x, -y, z0], [x, -y, z1], [-x, -y, z1]], [0, -1, 0]], [[[-x, y, z1], [x, y, z1], [x, y, z0], [-x, y, z0]], [0, 1, 0]]];
  const add = { color: { src: "one", dst: "one" }, alpha: { src: "one", dst: "one-minus-src-alpha" } }, take = { color: { src: "zero", dst: "src" }, alpha: { src: "zero", dst: "one" } }, over = { blend: add, colors: [null, { blend: "alpha" }], depth: { write: false } };
  const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), pn = V.uniforms(gpu2, { coincide: 0, behind: 0, mirrorOn: 0, stamp: 1, mirror: I });
  const size2 = E2.eyeT.size.map((q) => Math.round(q * 0.75)), nothing = V.texture(gpu2, { kind: "2d", size: [1, 1], format: "rgba16float", usage: ["copy_dst", "texture_binding"], label: "no mirror yet" });
  let twinT = null, twin = null, mirrorM = I;
  const twinCam = (c) => {
    const m = (v2, w = 0) => [v2[0], v2[1], w - v2[2]], e = m(c.eye, 2 * z0), f = m(c.fwd), v = look(e, e.map((q2, i) => q2 + f[i]), m(c.up)), p = perspective(Math.PI / 2, 1, 5, 4e3), q = mul(p, v.m);
    let b = [1, -1, 1, -1];
    for (const [a, h] of [[-x, y], [x, y], [x, -y], [-x, -y]]) {
      const o = [0, 1, 3].map((r) => q[r] * a + q[4 + r] * h + q[8 + r] * z0 + q[12 + r]);
      if (o[2] < 5) return null;
      const X = o[0] / o[2], Y = o[1] / o[2];
      b = [Math.min(b[0], X), Math.max(b[1], X), Math.min(b[2], Y), Math.max(b[3], Y)];
    }
    b = b.map((q2) => Math.max(-1, Math.min(1, q2)));
    const sx = 2 / Math.max(b[1] - b[0], 1e-3), sy = 2 / Math.max(b[3] - b[2], 1e-3);
    p[0] *= sx;
    p[5] *= sy;
    p[8] = sx * (b[0] + b[1]) / 2;
    p[9] = sy * (b[2] + b[3]) / 2;
    return { ...c, vp: mul(p, v.m), eye: e, fwd: v.fwd, right: v.right, up: v.up, res: size2, isEye: 0, aperture: 0 };
  };
  const face = (label, faces, fragment, opt = {}) => {
    const d = V.draw(gpu2, { label, shader: sh, geometry: mesh(faces), cull: "back", entry: { vertex: "vs_main", fragment }, ...opt });
    E2.bind(d, sh);
    d.set({ pn, mirrored, glow, stencil, reflected: nothing });
    return d;
  };
  const clear = face("pane clear", [FRONT, ...EDGES], "fs_clear", { blend: take, colors: [null, { writeMask: [] }], depth: { write: false } }), front = face("pane front", [FRONT], "fs_front", over), edge = face("pane edge", EDGES, "fs_edge", over);
  const lamps = face("pane lamps", [LAMPS], "fs_lamps"), edgeB = face("pane edge from behind", EDGES, "fs_edge");
  const strip = (label) => {
    const air2 = V.uniforms(gpu2, { texel: 2 / 512, back: 0, weight: 1, pad: 0 }), d = V.draw(gpu2, { label, shader: ash, vertices: 6, depth: false });
    E2.bind(d, ash);
    d.set({ air: air2, mirrored });
    return { d, air: air2 };
  }, dark = strip("pane dark side"), lit = strip("pane lamp side");
  let own = null;
  const nums = (c) => c && c.vp && c.eye && typeof c.set !== "function" ? c : null;
  const airWeight = (c) => {
    const n = nums(c) ?? E2.viewCam;
    if (!n || n.isEye) return 0;
    const d = [n.eye[0], n.eye[1], n.eye[2] - z0], a = Math.acos(Math.max(-1, Math.min(1, d[2] / Math.hypot(...d)))) * 180 / Math.PI;
    return smooth(12, 30, a);
  };
  const airScreen = (pass2, c, { texels = E2.airN, dark: wide = 2.5 } = {}) => {
    const w = airWeight(c) * (E2.state.glassOn > 0 ? 1 : 0);
    if (w <= 0) return false;
    let cam = c ?? E2.camU.view;
    if (nums(c)) {
      own ??= V.uniforms(gpu2, c);
      own.set(c);
      cam = own;
    }
    dark.air.set({ texel: 2 / texels, back: wide, weight: 1, pad: 0 });
    lit.air.set({ texel: 2 / texels, back: 0, weight: w, pad: 0 });
    for (const s of [dark, lit]) {
      s.d.set({ cam });
      pass2.draw(s.d);
    }
    return true;
  };
  const corners = (c = E2.viewCam) => [z1, z0].flatMap((z) => [[-x, y], [x, y], [x, -y], [-x, -y]].map(([a, b]) => {
    const m = c.vp, q = [0, 1, 3].map((r) => m[r] * a + m[4 + r] * b + m[8 + r] * z + m[12 + r]);
    return q[2] > 0 ? [0.5 + 0.5 * q[0] / q[2], 0.5 - 0.5 * q[1] / q[2]] : null;
  }));
  await Promise.all([clear, front, edge, lamps, edgeB].map((d) => d.compile(E2.viewT)));
  let show = false, behind = false, mirrors = false;
  return {
    name: "pane",
    airWeight,
    airScreen,
    corners,
    glow,
    update(t, s, c) {
      const e = c.eye, off = Math.hypot(e[0], e[1], e[2] - P2.EYE.dist) / P2.EYE.dist, coincide = E2.quality.coincide ?? 1 - smooth(6e-3, 0.045, off);
      behind = e[2] < (z0 + z1) / 2;
      show = !c.isEye && s.glassOn > 0 && coincide < 1;
      const n = show && behind && E2.quality.mirror !== false ? twinCam(c) : null;
      if (n) {
        if (!twinT) {
          twinT = V.target(gpu2, { label: "mirror", size: size2, colors: [{ format: "rgba16float" }, { format: "rg16float" }], depth: true, msaa: E2.quality.msaa });
          lamps.set({ reflected: twinT.colors[0] });
        }
        mirrorM = n.vp;
        twin ??= V.uniforms(gpu2, n);
        twin.set(n);
      }
      mirrors = !!n;
      pn.set({ coincide, behind: behind ? 1 : 0, mirrorOn: n ? 1 : 0, stamp: E2.quality.stamp === false ? 0 : 1, mirror: mirrorM });
    },
    pre(f) {
      if (!mirrors) return;
      f.pass({ target: twinT, clear: [0, 0, 0, 0] }, (p) => {
        for (const o of ["opaque", "cloth"]) for (const k of ["skin", "jewel", "lace"]) E2[k]?.[o]?.(p, "eye", twin);
      });
    },
    compute(p) {
      if (show) p.dispatch(jGlow, 25);
    },
    // from the hand's side the pane is the furthest thing there is: it goes first, so that lace can be laid over it. From the eye's side it is the nearest: it goes last
    opaque(p, view, cam) {
      if (view !== "view" || !show || !behind) return;
      for (const d of [lamps, edgeB]) {
        d.set({ cam });
        p.draw(d);
      }
    },
    late(p, view, cam) {
      if (view !== "view" || !show || behind) return;
      for (const d of [clear, front, edge]) {
        d.set({ cam });
        p.draw(d);
      }
    }
  };
}

// src/air/tables.js
var CHORDS = [0.96043387, 1.3582586];
var rayCount = (N2, L2) => N2 / L2 * (2 * L2 + 1) * (N2 + L2);
var coneOffset = (L2) => 2 * (L2 - 1) + Math.log2(L2);
function bendWeight(L2, rise, bend, tent) {
  const r = Math.abs(rise);
  if (r > L2 || (rise - bend & 1) !== 0) return 0;
  const b = Math.abs(bend), t = tent && r >= (tent === 2 ? 0 : 2) && r <= L2 - 2;
  return b === 0 ? t ? 0.75 : 1 : b === 1 ? 0.5 : b === 2 && t ? 0.125 : 0;
}
function gaussLegendre(n) {
  const nodes = [], weights = [];
  for (let i = 0; i < n; i++) {
    let x = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), d = 1;
    for (let k = 0; k < 100; k++) {
      let p0 = 1, p1 = x;
      for (let j = 2; j <= n; j++) [p0, p1] = [p1, ((2 * j - 1) * x * p1 - (j - 1) * p0) / j];
      d = n * (x * p1 - p0) / (x * x - 1);
      const s = p1 / d;
      x -= s;
      if (Math.abs(s) < 1e-16) break;
    }
    nodes.push((1 - x) / 2);
    weights.push(1 / ((1 - x * x) * d * d));
  }
  return { nodes, weights };
}
function meanChords(N2, tent) {
  let c = [CHORDS[1], CHORDS[0], CHORDS[1]];
  for (let L2 = 2; L2 <= N2; L2 *= 2) {
    const h = L2 / 2, o = new Array(2 * L2 + 1).fill(0);
    for (let R = -L2; R <= L2; R++) for (let b = -2; b <= 2; b++) {
      const w = bendWeight(L2, R, b, tent);
      if (w) {
        const x = (R - b) / 2;
        o[R + L2] += w * 0.5 * (c[x + h] + c[R - x + h]);
      }
    }
    c = o;
  }
  return c;
}
function topCones(N2, tent) {
  const { nodes, weights } = gaussLegendre(16), ch = meanChords(N2, tent);
  const integrate = (a, b, rise, other) => {
    let sum = 0;
    for (let i = 0; i < 16; i++) {
      const s = a + (b - a) * nodes[i], f = Math.abs(N2 * s - rise), c = ch[rise + N2] * (1 - f) + ch[other + N2] * f;
      sum += weights[i] * Math.max(0, 1 - f) / ((1 + s * s) * c);
    }
    return sum * (b - a);
  };
  const cones = new Float64Array(2 * N2 + 1);
  for (let R = -N2; R <= N2; R++) cones[R + N2] = (R > -N2 ? integrate((R - 1) / N2, R / N2, R, R - 1) : 0) + (R < N2 ? integrate(R / N2, (R + 1) / N2, R, R + 1) : 0);
  return cones;
}
function coneTable(N2, tent = 0) {
  const lv = /* @__PURE__ */ new Map([[N2, topCones(N2, tent)]]);
  for (let L2 = N2; L2 > 1; L2 /= 2) {
    const up = lv.get(L2), h = L2 / 2, o = new Float64Array(2 * h + 1);
    for (let a = -h; a <= h; a++) for (let b = -2; b <= 2; b++) {
      const R = 2 * a + b;
      if (Math.abs(R) <= L2) o[a + h] += bendWeight(L2, R, b, tent) * up[R + L2];
    }
    lv.set(h, o);
  }
  const t = new Float32Array(coneOffset(N2) + 2 * N2 + 1);
  for (let L2 = 1; L2 <= N2; L2 *= 2) t.set(lv.get(L2), coneOffset(L2));
  return t;
}

// src/air/solver.js
var STRIDE = 256;
async function createSolver(E2, N2 = E2.airN, { out = E2.fluence, tent = 0, tents = [tent], split = false, scene, sky = [0, 0, 0], label = "air" } = {}) {
  if (N2 < 64 || N2 & N2 - 1) throw new RangeError(`air: size must be a power of two >= 64, got ${N2}`);
  const { V, gpu: gpu2, dev } = E2, sh = await E2.shader("air_rhrc"), k = split ? 2 : 1;
  let bytes2 = N2 * N2 * 24;
  const buf = (n) => {
    const s = Math.max(16, Math.ceil(n / 16) * 16);
    bytes2 += s;
    return V.storage(gpu2, s, "read-write");
  };
  scene ??= V.target(gpu2, { label: label + " scene", size: [N2, N2], format: "rgba16float" });
  const flux = V.texture(gpu2, { kind: "2d", size: [N2, N2], format: "rgba16float", usage: ["texture_binding", "storage_binding", "copy_src"], label: label + " flux" });
  const halves = buf(k * 2 * N2 * N2 * 8), acc = buf(N2 * N2 * 16), keep = {}, need = [0, 0], par = (L2) => Math.log2(L2) & 1;
  for (let L2 = 2; L2 < N2; L2 *= 2) {
    keep[L2] = buf(k * rayCount(N2, L2) * 8);
    need[par(L2)] = Math.max(need[par(L2)], k * rayCount(N2, L2) * 12);
  }
  const spare = need.map(buf), none = buf(16), nowhere = buf(16), cones = null;
  const jobs = [], groups = (n) => Math.ceil(n / 256), Z = split ? 2 : 1;
  const add = (entry, level, count, orient, top, at, set) => jobs.push({ entry, at, set, ints: [level, count, orient, top] });
  const program = (o) => {
    add("halve", 0, 2 * N2 * N2, o, 0, [groups(2 * N2 * N2), 1, Z], { scene, halvesOut: halves });
    for (let L2 = 2; L2 < N2; L2 *= 2) {
      const top = L2 === N2 / 2 ? 1 : 0, n = rayCount(N2, L2);
      add("up", L2, n, o, top, [groups(n), 1, Z], { halves, keepIn: L2 === 2 ? none : keep[L2 / 2], spareIn: L2 === 2 ? none : spare[par(L2 / 2)], keepOut: keep[L2], spareOut: top ? nowhere : spare[par(L2)] });
    }
    for (let L2 = N2 / 2; L2 >= 2; L2 /= 2) {
      const top = L2 === N2 / 2 ? 1 : 0, n = rayCount(N2, L2);
      add("down", L2, n, o, top, [groups(n), 1, Z], { cones, keepIn: keep[L2], adjIn: top ? none : spare[par(2 * L2)], adjOut: spare[par(L2)] });
    }
    if (!split) gather(o);
  };
  const gather = (o) => add("gather", 1, N2 * N2, o, 0, [N2 / 64, N2 / 4, 1], { halves, cones, adjIn: spare[1], scene, acc, outTex: out, fluxTex: flux });
  program(0);
  if (split) {
    gather(0);
    gather(1);
  } else program(1);
  const data = new ArrayBuffer(jobs.length * STRIDE), params = dev.createBuffer({ label: label + " jobs", size: data.byteLength, usage: 64 | 8 });
  const write = (s) => {
    jobs.forEach((j, i) => {
      new Int32Array(data, i * STRIDE, 4).set(j.ints);
      new Float32Array(data, i * STRIDE + 16, 4).set([...s, 0]);
    });
    dev.queue.writeBuffer(params, 0, data);
  };
  write(sky);
  const runs = {};
  for (const t of tents) {
    const table = coneTable(N2, t), c = buf(table.byteLength);
    c.write(table);
    runs[t] = jobs.map((j, i) => V.compute(gpu2, sh, { label: `${label} ${j.entry} ${j.ints[0]} [${j.ints[2]}] tent ${t}`, entry: j.entry, constants: { N: N2, TENT: t, SPLIT: split }, set: { job: { buffer: params, offset: i * STRIDE, size: 32 }, ...j.set, ..."cones" in j.set ? { cones: c } : {} } }));
    await Promise.all(["halve", "up", "down", "gather"].map((e) => runs[t][jobs.findIndex((j) => j.entry === e)].compile()));
  }
  return {
    N: N2,
    scene,
    out,
    flux,
    tents,
    split,
    bytes: bytes2,
    dispatches: jobs.length,
    /** record one solve into a vgpu frame (its own compute pass). tent: one of the rules named in `tents` */
    encode(frame2, { tent: t = tents[0] } = {}) {
      frame2.computePass({ label }, (p) => runs[t].forEach((r, i) => p.dispatch(r, ...jobs[i].at)));
    },
    /** light from outside the square, the same from every direction. Only for tests. */
    setSky: write
  };
}

// src/modules/air.js
var DEPTH = 190.62;
var KAPPA = 0.08;
var THROUGH = 0.5;
var REACH = 160;
var smooth2 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
async function air(E2) {
  const { V, gpu: gpu2, M: M2, S: S2, maps, P: P2 } = E2, N2 = E2.airN, solver = await createSolver(E2, N2, { tents: [0, 2] });
  E2.flux = solver.flux;
  const T2 = (label, o = {}) => V.target(gpu2, { label, size: [N2, N2], format: "rgba16float", ...o }), lamps = T2("air lamps"), matter = T2("air matter", { depth: true, msaa: true });
  const sceneSh = await E2.shader("air_scene"), mx = V.uniforms(gpu2, { fit: [0.8, 1], n: N2, taps: 2, kappa: KAPPA, mm: 0.5, front: 1, picOn: 1, through: THROUGH, depth: DEPTH, dark: 0, spread: 2, reach: REACH, pad0: 0, pad1: 0, pad2: 0, key: [0, 0, 0, 0], keyS: [0, 0, 0, 0] });
  const both = V.effect(gpu2, sceneSh, { label: "air scene", set: { mx, seen: E2.viewT, lamps, lin: S2.lin, lamp: E2.R.lamp } }), walk = V.effect(gpu2, sceneSh, { label: "air scene, walking", set: { mx, seen: matter, lamps, lin: S2.lin, lamp: E2.R.lamp } });
  const msh = await E2.shader("air_matter"), hand = [["skinD", 0, "dorsal"], ["skinP", 0, "palmar"], ["skinA", 0, "dorsal"], ["ruffle", 3, "ruffle"]].map(([n, kind, map]) => {
    const m = M2.meshes[n], d = V.draw(gpu2, { label: "air " + n, shader: msh, geometry: E2.geometry(n, ["flat"]), entry: { vertex: "vs_main", fragment: kind ? "fs_lace" : "fs_skin" }, cull: kind ? "none" : "back", ...kind ? { blend: "alpha", depth: { write: false } } : {} });
    E2.bind(d, msh);
    const base = E2.pools[m.pool].base;
    return { d, mat: { uvLo: m.uv.lo, uvSize: m.uv.size, kind, pad: 0, row: E2.row(m.pool, 0), back: E2.row(m.pool, kind ? 1 : 0), base, pad2: 0 }, set: { laceMap: maps[map], aniso: S2.aniso } };
  });
  for (const h of hand) h.d.set({ mat: { ...h.mat, fit: [1, 1] }, ...h.mat.kind ? h.set : {} });
  const quality = { on: true, tent: 2, kappa: KAPPA, through: THROUGH, reach: REACH }, dot2 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const frameOf = (c, [w, h]) => {
    const m = Math.max(w, h), d = Math.max(20, dot2([-c.eye[0], -c.eye[1], 20 - c.eye[2]], c.fwd));
    return { fit: [w / m, h / m], taps: Math.min(6, Math.max(1, Math.ceil(m / N2 / 2))), mm: 2 * d * Math.tan(c.fovy / 2) * m / h / N2 };
  };
  const project = (c, p, [w, h]) => {
    const v = c.vp, q = [0, 1, 3].map((r) => v[r] * p[0] + v[4 + r] * p[1] + v[8 + r] * p[2] + v[12 + r]), m = Math.max(w, h);
    return q[2] > 0 ? [(0.5 + 0.5 * q[0] / q[2] * w / m) * N2, (0.5 - 0.5 * q[1] / q[2] * h / m) * N2] : null;
  };
  const lit = (f, s) => {
    const c = E2.viewCam, size = E2.viewT.size, own = !!E2.view, fr = frameOf(c, size), side = own ? E2.pane?.airWeight?.(c) ?? 0 : 0;
    const off = [c.eye[0], c.eye[1], c.eye[2] - P2.Z0], facing = off[2] / Math.hypot(...off);
    const on = s.key[3] * (s.keyCol[0] + s.keyCol[1] + s.keyCol[2] > 0 ? 1 : 0), at = on > 0 ? project(c, [s.key[0], s.key[1], P2.Z0], size) : null, depth = 0.12, spread = 2;
    const k = Math.PI / (2 * DEPTH * fr.mm) * s.key[3] / (depth * spread * spread);
    mx.set({ ...fr, n: N2, kappa: quality.kappa, front: 1 - side, picOn: s.picOn, through: quality.through, reach: quality.reach, depth: DEPTH, dark: 3 * smooth2(-0.35, -0.02, facing), spread, key: at ? [...at, depth, 1] : [0, 0, 0, 0], keyS: [...s.keyCol.slice(0, 3).map((q) => q * k), 0] });
    f.pass({ target: lamps, clear: [0, 0, 0, 0] }, (p) => {
      if (side > 0) E2.pane.airScreen(p, E2.camU.view, { texels: N2 });
    });
    if (own) f.pass({ target: matter, clear: [0, 0, 0, 0] }, (p) => {
      if (s.skinOn <= 0) return;
      for (const h of hand) {
        h.d.set({ cam: E2.camU.view, mat: { ...h.mat, fit: fr.fit } });
        p.draw(h.d);
      }
    });
    f.pass(solver.scene, own ? walk : both);
    solver.encode(f, { tent: quality.tent });
  };
  return {
    name: "air",
    solver,
    scene: solver.scene,
    flux: solver.flux,
    lamps,
    matter,
    quality,
    pre(f, s) {
      if (!s.onPane || !E2.thread?.airPane) return;
      f.pass({ target: solver.scene, clear: [0, 0, 0, 0] }, (p) => E2.thread.airPane(p, s));
      solver.encode(f, { tent: 0 });
    },
    post(f, s) {
      if (s.onPane || !(s.haze > 0) || !quality.on) return;
      lit(f, s);
    }
  };
}

// src/modules/lens.js
var PLATE = 128;
function noisePlate(n = PLATE) {
  const N2 = n * n, out = new Uint8Array(N2 * 4), m = n - 1;
  let seed = 20260 >>> 0;
  const rnd = () => {
    seed = seed + 1831565813 >>> 0;
    let t = seed;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const soft = (a2, s) => {
    const r = Math.ceil(3 * s), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), k = w.reduce((x, y) => x + y);
    let p = a2;
    for (const ax of [0, 1]) {
      const q = new Float32Array(N2);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        let v = 0;
        for (let i = -r; i <= r; i++) v += w[i + r] * (ax ? p[(y + i & m) * n + x] : p[y * n + (x + i & m)]);
        q[y * n + x] = v / k;
      }
      p = q;
    }
    return p;
  };
  const key = new Uint32Array(N2), rank = (h) => {
    for (let i = 0; i < N2; i++) key[i] = Math.max(0, Math.min(262143, Math.round((h[i] + 1.5) * 87381))) * 16384 + i >>> 0;
    key.sort();
    const o = new Float32Array(N2);
    for (let r = 0; r < N2; r++) o[key[r] & 16383] = r / N2;
    return o;
  };
  let a = Float32Array.from({ length: N2 }, rnd);
  for (let t = 0; t < 9; t++) {
    const b2 = soft(a, 1.4);
    a = rank(a.map((v, i) => v - b2[i]));
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) [[0, 0], [41, 83], [89, 29]].forEach(([dx, dy], c) => {
    out[4 * (y * n + x) + c] = Math.floor(a[(y + dy & m) * n + (x + dx & m)] * 256);
  });
  const g = Float32Array.from({ length: N2 }, () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd())), f = soft(g, 0.62), b = soft(g, 2.4), d = f.map((v, i) => v - b[i]);
  let e = 0;
  for (const v of d) e += v * v;
  e = Math.sqrt(e / N2);
  for (let i = 0; i < N2; i++) out[4 * i + 3] = Math.max(0, Math.min(255, Math.round(127.5 + 48 * d[i] / e)));
  return out;
}
function digitPlate() {
  const CW = 42, CH = 60, W = CW * 11, R = 3, out = new Uint8Array(W * CH), d2 = new Float32Array(CW * CH), turn = new Int8Array((CW + 1) * CH);
  DIGITS.split("|").forEach((g, n) => {
    d2.fill(R * R);
    turn.fill(0);
    let x = 0, y = 0, sx = 0, sy = 0;
    const line = (a, b) => {
      const x0 = x * 0.072 + R, y0 = CH - R - y * 0.072, ex = (a - x) * 0.072, ey = (y - b) * 0.072, l = ex * ex + ey * ey || 1, x1 = x0 + ex, y1 = y0 + ey;
      x = a;
      y = b;
      for (let j = Math.max(0, Math.floor(Math.min(y0, y1) - R)); j < CH && j <= Math.max(y0, y1) + R; j++) {
        const fy = j + 0.5 - y0;
        for (let i = Math.max(0, Math.floor(Math.min(x0, x1) - R)); i < CW && i <= Math.max(x0, x1) + R; i++) {
          const fx = i + 0.5 - x0, t = Math.max(0, Math.min(1, (fx * ex + fy * ey) / l)), q = (fx - ex * t) ** 2 + (fy - ey * t) ** 2, k = j * CW + i;
          if (q < d2[k]) d2[k] = q;
        }
        if (y0 <= j + 0.5 !== y1 <= j + 0.5) turn[j * (CW + 1) + Math.max(0, Math.min(CW, Math.ceil(x0 + fy / ey * ex - 0.5)))] += ey > 0 ? 1 : -1;
      }
    };
    for (const [, op, a] of g.replace(/^\d+/, "").matchAll(/([mlcz])([-\d,]*)/g)) {
      const v = (a.match(/-?\d+/g) ?? []).map(Number);
      if (op === "m") {
        [x, y] = v;
        sx = x;
        sy = y;
      } else if (op === "l") line(x + v[0], y + v[1]);
      else if (op === "z") line(sx, sy);
      else {
        const x0 = x, y0 = y;
        for (let i = 1; i <= 6; i++) {
          const t = i / 6, u = 1 - t, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
          line(x0 + b * v[0] + c * v[2] + d * v[4], y0 + b * v[1] + c * v[3] + d * v[5]);
        }
      }
    }
    for (let j = 0; j < CH; j++) for (let i = 0, w = 0; i < CW; i++) {
      w += turn[j * (CW + 1) + i];
      out[j * W + n * CW + i] = Math.round(127.5 + (w ? 1 : -1) * Math.sqrt(d2[j * CW + i]) / R * 127.5);
    }
  });
  return { W, H: CH, out };
}
var wideGamut = (tg) => {
  try {
    return tg.context?.getConfiguration?.()?.colorSpace === "display-p3";
  } catch {
    return false;
  }
};
var clamp = (x) => Math.max(0, Math.min(1, x));
var ramp2 = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var LAST = 0.58;
var FREE = 5;
var END = 13;
var octaves = (dive, rows = 540) => {
  if (dive <= FREE) return Math.max(0, dive);
  const n = END - FREE, t = Math.min(1, (dive - FREE) / n), top = Math.log2(LAST * rows);
  return FREE + n * t * (1 - t) * (1 - t) + (top - FREE) * t * t * (3 - 2 * t);
};
async function lens(E2) {
  const { V, gpu: gpu2, dev, S: S2 } = E2, R16 = "rgba16float", fx = V.effect(gpu2, await E2.shader("lens_present"), { label: "lens present" });
  const plate = V.texture(gpu2, { kind: "2d", size: [PLATE, PLATE], format: "rgba8unorm", usage: ["copy_dst", "texture_binding"], label: "noise plate" });
  dev.queue.writeTexture({ texture: plate.gpu }, noisePlate(), { bytesPerRow: PLATE * 4 }, [PLATE, PLATE]);
  const aim = V.storage(gpu2, 64, "read-write"), none = V.texture(gpu2, { kind: "2d", size: [1, 1], format: R16, usage: ["copy_dst", "texture_binding"], label: "nothing" });
  fx.set({ lin: S2.lin, lamp: E2.R.lamp, plate, aim, small: none, blur: none });
  const aimSh = await E2.shader("lens_aim"), ask = V.compute(gpu2, aimSh, { entry: "focus", set: { aim } }), dofSh = await E2.shader("lens_dof");
  let dof = null;
  const size2 = () => {
    const [w, h] = E2.viewT.size, a = [Math.max(1, w >> 1), Math.max(1, h >> 1)], b = [Math.ceil(a[0] / 8), Math.ceil(a[1] / 8)];
    return { a, b };
  };
  const openLens = () => {
    const { a, b } = size2();
    if (dof) {
      for (const k of ["small", "raw", "blur"]) dof[k].resize(a);
      dof.tile.resize(b);
      dof.reach.resize(b);
      return dof;
    }
    const T2 = (size, n) => V.target(gpu2, { label: "lens " + n, size, format: R16 });
    dof = { small: T2(a, "small"), tile: T2(b, "tile"), reach: T2(b, "reach"), blur: T2(a, "blur"), raw: T2(a, "raw") };
    const e = (entry, set) => V.effect(gpu2, dofSh, { label: "lens " + entry, entry: { fragment: entry }, set });
    dof.fx = { shrink: e("shrink", { aim }), tile: e("tile", { small: dof.small }), reach: e("reach", { tiles: dof.tile }), gather: e("gather", { small: dof.small, tiles: dof.reach }), fill: e("fill", { small: dof.small, raw: dof.raw, tiles: dof.reach }) };
    return dof;
  };
  const seek = V.compute(gpu2, aimSh, { entry: "pixel", set: { aim, lamp: E2.R.lamp } }), diveSh = await E2.shader("lens_dive");
  let dive = null;
  const openDive = () => {
    if (dive) return dive;
    const g = digitPlate(), t = V.texture(gpu2, { kind: "2d", size: [g.W, g.H], format: "r8unorm", usage: ["copy_dst", "texture_binding"], label: "digits" });
    dev.queue.writeTexture({ texture: t.gpu }, g.out, { bytesPerRow: g.W }, [g.W, g.H]);
    dive = V.effect(gpu2, diveSh, { label: "lens dive", set: { lin: S2.lin, lamp: E2.R.lamp, plate, aim, glyphs: t } });
    return dive;
  };
  let own = null;
  const print = (w, h) => {
    const g = [Math.max(1, Math.round(540 * w / h)), 540];
    if (!own) own = { full: V.target(gpu2, { label: "lens print", size: [w, h], format: R16 }), squares: V.target(gpu2, { label: "lens squares", size: g, format: R16 }) };
    else {
      own.full.resize([w, h]);
      own.squares.resize(g);
    }
    own.fit ??= V.effect(gpu2, fitSh, { label: "lens squares", set: { src: own.full, lin: S2.lin } });
    return own;
  };
  const fitSh = await E2.shader("fit");
  const open = (f, s, scene, aux) => {
    const A = s.aperture || E2.view?.aperture || 0;
    if (!(A > 0)) return { focus: 0, open: 0, most: 0, same: 1 };
    const F = s.focus ?? E2.view?.focus ?? null, H2 = E2.viewT.size[1] / 2, d = openLens(), ref = F ?? E2.viewCam?.focus ?? 750, wide = 11 * A * H2 / 2, q = { focus: F ?? 0, open: wide, most: 0.03 * H2, same: Math.max(0.35, wide * 5 / ref), near: ref, pad: [0, 0, 0] };
    if (F === null) {
      ask.set({ ask: { at: s.focusAt ?? [0.5, 0.5], radius: 0.09, fallback: ref }, scene, aux });
      f.computePass((p) => p.dispatch(ask, 1));
    }
    for (const n of ["shrink", "gather", "fill"]) d.fx[n].set({ q });
    d.fx.shrink.set({ scene, aux });
    f.pass(d.small, d.fx.shrink);
    f.pass(d.tile, d.fx.tile);
    f.pass(d.reach, d.fx.reach);
    f.pass(d.raw, d.fx.gather);
    f.pass(d.blur, d.fx.fill);
    fx.set({ small: d.small, blur: d.blur });
    return q;
  };
  let ready = typeof document === "undefined";
  function present(f, tg, set = {}) {
    if (!ready) {
      ready = true;
      warm(tg).catch(() => {
      });
    }
    const s = { ...E2.state, ...set }, [w, h] = tg.size, [sw, sh] = E2.viewT.size, k = w / h / (sw / sh), fit2 = Math.abs(k - 1) < 0.01 ? [1, 1] : k > 1 ? [k, 1] : [1, 1 / k];
    const tick = s.grain > 0 ? Math.floor((s.t ?? s.time) * 24 + 1e-4) : 0, jump = [Math.floor((tick * 0.7548776662 % 1 + 1) % 1 * PLATE), Math.floor((tick * 0.569840291 % 1 + 1) % 1 * PLATE)];
    const scene = E2.viewT.colors[0], aux = E2.viewT.colors[1], haze = s.haze * (1 - (s.onPane ?? 0)), base = { res: [w, h], src: [sw, sh], fit: fit2, jump, exposure: s.exposure, fade: s.fade, grain: s.grain, haze, p3: s.p3 ?? wideGamut(tg) ? 1 : 0, raw: s.raw ?? 0 };
    const q = open(f, s, scene, aux), last2 = { open: q.open, most: q.most, focus: q.focus, same: q.same, tight: s.tight ?? 0, warm: s.warm ?? 0 };
    if (!(s.dive > 0 || s.alone > 0)) {
      fx.set({ ln: { ...base, ...last2 }, scene, aux, fluence: E2.fluence });
      f.pass(tg, fx);
      return;
    }
    const d = openDive();
    let pic = E2.pic0.color ?? E2.pic0, photo = scene;
    if (E2.view || q.open > 0) {
      const o2 = print(sw, sh);
      fx.set({ ln: { ...base, ...last2, res: [sw, sh], fit: [1, 1], raw: 2 }, scene, aux, fluence: E2.fluence });
      f.pass(o2.full, fx);
      f.pass(o2.squares, o2.fit);
      pic = o2.squares.color;
      photo = o2.full.color;
      base.haze = 0;
    }
    const [gw, gh] = pic.size, o = octaves(s.dive, gh), Z = 2 ** o, px = Z * h / gh / fit2[1], r = Z / gh, near = clamp((r - 0.305) / 0.215), alone = s.alone ?? 0;
    seek.set({ ask: { at: s.diveAt, radius: s.snap ?? 20, fallback: 0 }, scene: pic, aux });
    f.computePass((p) => p.dispatch(seek, 1));
    d.set({ dv: {
      ...base,
      grain: s.grain * (1 - ramp2(1, 4, o)),
      inv: 1 / Z,
      pull: Z ** -1.7,
      grid: [gw, gh],
      px,
      steps: 1 + (px - 1) * ramp2(1.6, 4, o) ** 3,
      coarse: ramp2(0.5, 2.2, o),
      straight: near ** 1.9,
      rim: 0.05 - 0.028 * near,
      glow: 4e-3,
      digits: (s.numbers ?? 1) * ramp2(0.15, 0.2, r) * (1 - ramp2(0.35, 0.43, r)),
      alone,
      em: 0.088,
      halo: 8e-3 + 0.05 * ramp2(0.2, 1, alone),
      milk: [0.36, 0.34 - 0.24 * ramp2(0.35, 0.9, near)],
      gather: ramp2(0.3, 0.8, near),
      full: 0.6 * ramp2(0.4, 1, near)
    }, scene: photo, squares: pic, fluence: E2.fluence });
    f.pass(tg, d);
  }
  const warm = async (tg) => {
    const d = openDive(), o = openLens();
    await Promise.all([fx.compile(tg), fx.compile({ colors: [R16] }), d.compile(tg), ask.compile(), seek.compile(), ...Object.values(o.fx).map((e) => e.compile({ colors: [R16] }))]);
  };
  return { name: "lens", present, warm, octaves, aim, get dof() {
    return dof;
  } };
}
var DIGITS = "500m460,320c0,80-5,160-40,234c-46,96-128,112-170,112c-60,0-133-26-174-119c-32-69-37-147-37-227c0-75,4-165,45-241c43-81,116-101,165-101c54,0,130,21,174,116c32,69,37,147,37,226zm377,332c0-75,0-143-11-207c-15-95-72-125-117-125c-39,0-98,25-116,121c-11,60-11,152-11,211c0,64,0,130,8,184c19,119,94,128,119,128c33,0,99-18,118-117c10-56,10-132,10-195z|500m419,0l0,31l-32,0c-90,0-93,11-93,48l0,561c0,24,0,26-23,26c-62-64-150-64-182-64l0-31c20,0,79,0,131,26l0-518c0-36-3-48-93-48l-32,0l0-31c35,3,122,3,162,3c40,0,127,0,162-3z|500m449,174l-25,0c-5-30-12-74-22-89c-7-8-73-8-95-8l-180,0l106,103c156,138,216,192,216,292c0,114-90,194-212,194c-113,0-187-92-187-181c0-56,50-56,53-56c17,0,52,12,52,53c0,26-18,52-53,52c-8,0-10,0-13-1c23,65,77,102,135,102c91,0,134-81,134-163c0-80-50-159-105-221l-192-214c-11-11-11-13-11-37l371,0z|500m457,171c0,82-63,160-167,181c82,27,140,97,140,176c0,82-88,138-184,138c-101,0-177-60-177-136c0-33,22-52,51-52c31,0,51,22,51,51c0,50-47,50-62,50c31,49,97,62,133,62c41,0,96-22,96-112c0-12-2-70-28-114c-30-48-64-51-89-52c-8-1-32-3-39-3c-8-1-15-2-15-12c0-11,7-11,24-11l44,0c82,0,119-68,119-166c0-136-69-165-113-165c-43,0-118,17-153,76c35-5,66,17,66,55c0,36-27,56-56,56c-24,0-56-14-56-58c0-91,93-157,202-157c122,0,213,91,213,193z|500m471,165l0,31l-100,0l0,455c0,20,0,26-16,26c-9,0-12,0-20-12l-307-469l0-31l266,0l0-87c0-36-2-47-76-47l-21,0l0-31c41,3,93,3,135,3c42,0,95,0,136-3l0,31l-21,0c-74,0-76,11-76,47l0,87zm300,196l-244,0l244,373z|500m449,201c0,119-82,219-190,219c-48,0-91-16-127-51l0,195c20-6,53-13,85-13c123,0,193,91,193,104c0,6-3,11-10,11c0,0-3,0-8-3c-20-9-69-29-136-29c-40,0-86,7-133,28c-8,3-12,3-12,3c-10,0-10-8-10-24l0-296c0-18,0-26,14-26c7,0,9,3,13,9c11,16,48,70,129,70c52,0,77-46,85-64c16-37,18-76,18-126c0-35,0-95-24-137c-24-39-61-65-107-65c-73,0-130,53-147,112c3-1,6-2,17-2c33,0,50,25,50,49c0,24-17,49-50,49c-14,0-49-7-49-53c0-86,69-183,181-183c116,0,218,96,218,223z|500m457,204c0,127-89,223-200,223c-68,0-105-51-125-99l0,24c0,253,124,289,175,289c24,0,66-6,88-40c-15,0-55,0-55-45c0-31,24-46,46-46c16,0,46,9,46,48c0,60-44,108-127,108c-128,0-263-129-263-350c0-267,116-338,209-338c111,0,206,94,206,226zm367,205c0-48,0-98-17-134c-30-60-76-65-99-65c-63,0-93,60-99,75c-18,47-18,127-18,145c0,78,32,178,122,178c16,0,62,0,93-62c18-37,18-88,18-137z|500m485,644l-243,0c-122,0-124,13-128,32l-25,0l-33-206l25,0c3,16,12,79,25,91c7,6,85,6,98,6l207,0l-112-158c-90-135-123-274-123-376c0-10,0-55,46-55c46,0,46,45,46,55l0,51c0,55,3,110,11,164c4,23,18,109,62,171l135,190c9,12,9,14,9,35z|500m457,168c0,36-11,81-49,123c-19,21-35,31-99,71c72,37,121,89,121,155c0,92-89,149-180,149c-100,0-181-74-181-167c0-18,2-63,44-110c11-12,48-37,73-54c-58-29-144-85-144-184c0-106,102-173,207-173c113,0,208,83,208,190zm386,517c0-57-39-105-99-140l-124,80c-46,30-50,64-50,81c0,61,65,103,136,103c73,0,137-52,137-124zm407,132c0-74-75-126-157-126c-86,0-158,62-158,145c0,58,32,122,117,169l123-78c28-19,75-49,75-110z|500m457,329c0,269-115,337-204,337c-55,0-104-18-147-63c-41-45-64-87-64-162c0-125,88-223,200-223c61,0,102,42,125,100l0-32c0-234-104-280-162-280c-17,0-71,2-98,36c44,0,52,29,52,46c0,31-24,46-46,46c-16,0-46-9-46-48c0-67,54-108,139-108c129,0,251,136,251,351zm365,421c0-83-34-180-122-180c-16,0-62,0-93,63c-18,37-18,87-18,136c0,54,0,101,21,138c27,50,65,63,100,63c46,0,79-34,96-79c12-32,16-95,16-141z|278m192,53c0,29-24,53-53,53c-29,0-53-24-53-53c0-29,24-53,53-53c29,0,53,24,53,53z";

// src/modules/index.js
var modules_default = [skin, jewel, lace, thread, pane, air, lens];

// data/score.js
var score_default = { "note": "measured by tools/sound_room.mjs, packed by tools/sound_pack.py. room: light sent from place j of the glass that comes back to lit place i, sqrt coded", "cols": 12, "rows": 15, "lit": [18, 19, 20, 21, 22, 29, 30, 31, 32, 33, 34, 35, 41, 42, 43, 44, 45, 46, 47, 52, 53, 54, 55, 56, 57, 58, 59, 64, 65, 66, 67, 68, 69, 70, 75, 76, 77, 78, 79, 80, 81, 82, 87, 88, 89, 90, 91, 92, 93, 99, 100, 101, 102, 103, 104, 105, 110, 111, 112, 113, 114, 115, 116, 121, 122, 123, 124, 125, 126, 127, 133, 134, 135, 136, 137, 138, 139, 145, 146, 147, 148, 149, 150, 151, 157, 158, 159, 160, 161, 162, 163, 168, 169, 170, 171, 172, 173], "scale": 0.1720606644239301, "second": 0.714, "room": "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", "first": { "note": "the first tone of the film, 50 numbers a second from 2 s on: level of the three lamps (dB*3+270), spacing (log2(Hz/.05)*6000), share the room hears (dB*2.5+225), way from the middle to its place (%)", "rate": 50, "at": 2, "n": 3600, "level": "d3h4eXp7fH5/gYKEhoiKjI6QkpWXmZudnqCio6Wmp6ipqqqqqqqrq6urq6urq6urq6urrKysrKysrKysrKysrKysrK2tra2tra2tra2tra2tra2trq6urq6urq6urq6urq6urq6urq6vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vrq6urq6urq6urq6urq6ura2tra2tra2traysrKysrKysq6urq6urq6uqqqqqqqqpqampqampqKioqKiop6enp6enpqampqampqWlpaWlpaWkpKSkpKSkpKSjo6Ojo6Ojo6Ojo6KioqKioqKioqKioqKioqKioqKioqGhoaGhoaGhoaGhoaGhoaGhoaGhoqKioqKioqKio6Ojo6OkpKSkpaWlpqampqenp6ioqampqqqqq6urrKysra2trq6ur6+vsLCwsbGxsrKysrOzs7O0tLS0tLW1tbW1tra2tra2t7e3t7e3uLi4uLi4uLi5ubm5ubm5ubm6urq6urq6urq6u7u7u7u7u7u7u7u7u7u8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v8DAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAv7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7++vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vb29vb29vb29vb29vb29vb29vb29vb29vby8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy7u7u7u7u7u7u7urq6urq6urm5ubm4uLi4t7e3tra2tbW0tLSzs7KysbCwr6+ura2sq6qqqainp6alpKSjoqGhoKCfn56enp6dnZ6enp+foKChoqKjpKWmp6ipqqusra6vsLCxsrO0tLW2tre3t7a2tbW0s7KxsbCvrq2sq6qpqKalpKOioaCfnp6dnZycnJycnJ2dnp6foKGio6SlpqeoqaqrrKytrq+wsLGysrOztLS1tba2tre3t7i4uLi4uLm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm4uLi4t7e3trW1tLOysbCuraupp6WjoZ+dm5mYl5eYmZqcnqCipaepq6yur7CysrO0tbW2tra2tra2tbW1tbS0s7OzsrGxsK+vrq2sq6qop6ako6GfnpyamZeWlZWUlZWWl5mbnZ+ho6SmqKmrrK2ur7CxsbKys7OysrGxsK+vrq2sq6mop6WkoqCenZuZl5aVk5KRkZGRkZGSk5SVlpeYmZqbnJ2en6ChoaCbl5KQj5KWm5+kp6qsra6ur6+vr6+vr6+vr6+vr66urq6urq6urq6urq6urq6tra2tra2tra2tra2tra2trKysrKysrKysrKysq6uqqKWhm5SNio2Um6GlqKmqqqurq6qqqqqqqqqqqqqqqqqqqqqqqqqpqampqampqampqamop6Whm5OLh4yUm6Glp6ioqKioqKioqKioqKioqKioqKioqKioqKioqKioqKinp6empaSin5uXkYyHhomNk5icoKKkpaWlpKOioJ6cmpeUkY6LiIaFhoeJjI+TlpibnZ+gn5yZlI+Lh4WHio+TmJueoKKjo6SkpKWlpKSkpKSkpKSkpKSkpKSko6Ojo6Ojo6KioaCfnp2bmZeUkpCPjo+Pj5CRk5WXmZucnp6foKCgoaGhoaGhoaGhoaGhoaGhoKCgoKCgoKCgoKCgoKCgoKCgoKCgn5+fn56enZ2dnJycnJycnJycnJ2dnp6en5+goKCgoaGhoaKioqKioqKioqOjo6Ojo6Ojo6Ojo6OkpKSkpKSkpKSkpKSkpKWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaampqampqampqampqampqampqalpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWkpKSkpKSkpKSkpKSkpKSjo6Ojo6Ojo6Ojo6OjoqKioqKioqKioqKioqKhoaGhoaGhoaGhoaGhoaCgoKCgoKCgoKCgoKCgoKCgoKCgn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+foKCgoKCgoKCgoKCgoKCgoKCgoKGhoaGhoaGhoaGhoaGhoaKioqKioqKioqKioqKjo6Ojo6Ojo6Ojo6OjpKSkpKSkpKSkpKSlpaWlpaWlpaWlpaWmpqampqampqampqenp6enp6enp6eoqKioqKioqKioqKmpqampqampqampqqqqqqqqqqqqqqqqqqurq6urq6urq6urq6urq6ysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKyrq6urq6urq6urq6urq6urq6uqqqqqqqqqqqqqqqqqqqqqqampqampqampqampqampqaioqKioqKioqKioqKioqKinp6enp6enp6enp6enp6enp6ampqampqampqampqampqampaWlpaWlpaWlpaWlpaWlpKSkpKSkpKSkpKSkpKOjo6Ojo6Ojo6Ojo6OioqKioqKioqKioqKioaGhoaGhoaGhoaGhoaGgoKCgoKCgoKCgoKCgoKCgoJ+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+enp6enp6enp6enp6enp6enp6enp6enp6enp6enp6enp6enp+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+foKCgoKCgoKCgoKCgoKCgoKCgoKGhoaGhoaGhoaGhoaGhoaGhoaGioqKioqKioqKioqKioqKioqKioqKjo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6OkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpqampqampqampqampqampqampqanp6enp6enp6enp6enp6enp6ioqKioqKioqKioqKioqKioqampqampqampqampqampqamqqqqqqqqqqqqqqqqqqqurq6urq6urq6urq6usrKysrKysrKysrKysrK2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2srKysrKysrKysrKyrq6urq6urq6uqqqqqqqqqqqmpqampqamoqKioqKiop6enp6enpqampqampqWlpaWlpaSkpKSko6Ojo6OjoqKioqKhoaGhoKCgn5+fn56enp2dnZ2cnJybm5uampqZmZmYmJiXl5eWlpaVlZWUlJSTk5OSkpKRkZGRkJCQj4+Pj46Ojo2NjY2MjIuLioqJiIiHhoWEhIOCgH9+fXx6eXd2dHJxb21raGZjYF1aV1NOSkQ+NScVAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAmZmZmpucnZ+goqSlp6mrra+ytLa4ury+wMHDxcbHyMnKy8vLy8zMzMzMzMzMzMzMzM3Nzc3Nzc3Nzc3Nzc3Nzc7Ozs7Ozs7Ozs7Ozs7Ozs7Oz8/Pz8/Pz8/Pz8/Pz8/Pz8/Pz9DQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQz8/Pz8/Pz8/Pz8/Pz8/Ozs7Ozs7Ozs7Ozc3Nzc3Nzc3MzMzMzMzMy8vLy8vLysrKysrKysnJycnJycjIyMjIyMfHx8fHx8fGxsbGxsbGxsXFxcXFxcXFxcTExMTExMTExMTExMPDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTEw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8LCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcTExMTExMTExMTExMTExMTExMTExMTExMTExMTEw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcDAwMDAwMDAwMDBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLCwsLDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PCwsLCwsLCwcHBwcDAwMC/v76+vby7urm4trW0srCvrayqqKempaWkpaWmp6mqrK6vsbO1tri5urq7vLy9vr6/v8DAwcHBwsLCwsPDw8PDxMTExMTExMTExMTFxcXFxcXFxcXFxcXFxcXFxMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTExMTDw8PDw8LCwcHAwL++vby6ube1s7GvraqopqWko6Ojo6Ojo6SkpaanqKmqq6ytr7CxsrO1tre4ubq7vLy9vr6/wMDAwcHCwsLCwsPDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDwsLCwsLCwsLCwcHBwcDAwL+/vr69vLy7urm4uLe2tbSzsrCsp6OgoaWqr7S3ur2+v8DBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwL+/vbu4s62moJ+jqrG2ury+v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v769urawqKGeo6uzuLu9vr+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/vr69u7i1saumoZ+gpKmvtLe6vL6/v769vby7ube1s7Guq6iloqCfn6Gjpqmsr7K1t7m2sq6ppKCgoqarsLS4ury+v8DAwMDAwcHBwcHBwcHBwcHBwcHBwcHBwcHAwMDAwMC/v769vLq4trSxr6yrrLCytbi6u72+v7/AwMDAwMDAwMDAwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwMDAwMC/v769vLy7urq6u7u8vb6/v8DAwMHBwcHCwsLCwsLCwsLCw8PDw8PDw8PDw8PDw8TExMTExMTExMTExMTFxcXFxcXFxcXFxcXFxcXGxsbGxsbGxsbGxsbGxsbGxsbGx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHxsbGxsbGxsbGxsbGxsbGxsbGxsbFxcXFxcXFxcXFxcXFxcTExMTExMTExMTExMTDw8PDw8PDw8PDw8PDw8LCwsLCwsLCwsLCwsLCwsHBwcHBwcHBwcHBwcHBwcHBwcHBwcHAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMHBwcHBwcHBwcHBwcHBwcHBwcHBwcLCwsLCwsLCwsLCwsLCwsPDw8PDw8PDw8PDw8PDxMTExMTExMTExMTExMXFxcXFxcXFxcXFxcbGxsbGxsbGxsbGx8fHx8fHx8fHx8fIyMjIyMjIyMjIycnJycnJycnJycnKysrKysrKysrKysvLy8vLy8vLy8vLy8vMzMzMzMzMzMzMzMzMzM3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3Nzc3NzMzMzMzMzMzMzMzMzMzMzMzLy8vLy8vLy8vLy8vLy8vLysrKysrKysrKysrKysrKysnJycnJycnJycnJycnJycnIyMjIyMjIyMjIyMjIyMjIyMfHx8fHx8fHx8fHx8fHx8fGxsbGxsbGxsbGxsbGxsbFxcXFxcXFxcXFxcXFxMTExMTExMTExMTExMPDw8PDw8PDw8PDw8PDwsLCwsLCwsLCwsLCwsLBwcHBwcHBwcHBwcHBwcHBwcDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMC/v7+/v7+/v7+/v8DAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDBwcHBwcHBwcHBwcHBwcHBwcHBwcLCwsLCwsLCwsLCwsLCwsLCwsLDw8PDw8PDw8PDw8PDw8PDw8PDw8TExMTExMTExMTExMTExMTExMTExMTExMTExMTFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXFxcXGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbGxsbHx8fHx8fHx8fHx8fHx8fHx8fHx8fIyMjIyMjIyMjIyMjIyMjIyMnJycnJycnJycnJycnJycnJysrKysrKysrKysrKysrKysrKy8vLy8vLy8vLy8vLy8zMzMzMzMzMzMzMzMzNzc3Nzc3Nzc3Nzc3Nzc3Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs/Pz8/Pz87Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs3Nzc3Nzc3Nzc3NzczMzMzMzMzMzMvLy8vLy8vKysrKysrKysnJycnJycjIyMjIyMjHx8fHx8fGxsbGxsbFxcXFxcTExMTExMPDw8PCwsLCwcHBwcDAwMC/v7++vr69vb28vLy7u7u6urq5ubm4uLi3t7e2tra1tbW0tLS0s7OzsrKysbGxsbCwsK+vr6+urq6ura2tra2srKysrKyrq6urq6urq6qqqqqqqqqqqqqqqqqqqqqqqqqrq6urqaObkIKuub/CxMXGxsbHx8fHx8bGxsbGxsbGxsbGxsXFxcXFxcXFxcXFxMTExMTExMTExMPDw8PDw8PDw8LCwsLCwsLCwcHBwcHBwcDAwMDAwL+/v7+/v76+vr6+vb29vb28vLy8vLu7u7u6urq6urm5ubm4uLi4t7e3t7bFy87Q0dLS0tLS0tLS0dHR0dDQ0NDPz8/Ozs7Ozc3NzczMzMzLy8vLysrKysnJycnIyMjIx8fHx8bGxsbFxcXFxMTExMPDw8PCwsLCwcHBwcHAwMDAv7+/v76+vr6+vb29vby8xsvNz9DQ0NHQ0NDQ0NDPz8/Pz87Ozs7Nzc3NzMzMzMvLy8vKysrKysnJycnIyMjIx8fHx8bGxsbFxcXFxMTExMPDw8PCwsLCwcHBwcDAwMDHy83Oz8/Q0NDPz8/Pz87Ozs7Nzc3MzMzMy8vLy8rKysrJycnIyMjIx8fHx8bGxsXFxcXExMTEw8PDwsLCwsHBwcfKzM3Nzc3Nzc3NzczMzMzLy8vKysrKycnJyMjIyMfHx8bGxsbFxcXExMTDw8PDwsLCwcHBwcDFyMnKy8vLy8rKysrKycnJyMjIyMfHx8bGxsbFxcXExMTDw8PDwsLCwcHBwMDExsfIyMnIyMjIyMfHx8bGxsXFxcTExMPDw8LCwsHBwcDAwMPExcbGxsbGxcXFxMTEw8PDwsLCwcHBwMC/v7++vsDCw8PDw8PDwsLCwcHBwMDAv7++vr69vb2/wMDBwcHAwMC/v7++vr69vb28vL6+v7+/v7++vr69vb28vLy7u7u6vLy9vb28vLy8u7u7urq5uru7u7u7u7q6urm5ubi4ubm5ubm5uLi4t7e3tra1tra3tra2trW1tbW1tbW1tbS0tLOzs7KysrGxsLCwr6+vrq6tra2srKyrq6qqqqmpqaioqKenpqampaWlpKSko6OjoqKhoaGgoKCfn5+enp6dnZ2cnJybm5uampqZmZmYmJiXl5eWlpWVlZSUlJOTk5KSkpGRkJCQj4+Pjo6NjY2MjIyLi4qKiomJiIiHh4eGhoWFhYSEg4OCgoKBgYCAd3h4eXp7fH5/gYKEhoiKjI6QkpWXmZudnqCio6Wmp6ipqqqqqqqrq6urq6urq6urq6urrKysrKysrKysrKysrKysrK2tra2tra2tra2tra2tra2trq6urq6urq6urq6urq6urq6urq6vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vrq6urq6urq6urq6urq6ura2tra2tra2traysrKysrKysq6urq6urq6uqqqqqqqqpqampqampqKioqKiop6enp6enpqampqampqWlpaWlpaWkpKSkpKSkpKSjo6Ojo6Ojo6Ojo6KioqKioqKioqKioqKioqKioqKioqGhoaGhoaGhoaGhoaGhoaGhoaGhoqKioqKioqKio6Ojo6OkpKSkpaWlpqampqenp6ioqampqqqqq6urrKysra2trq6ur6+vsLCwsbGxsrKysrOzs7O0tLS0tLW1tbW1tra2tra2t7e3t7e3uLi4uLi4uLi5ubm5ubm5ubm6urq6urq6urq6u7u7u7u7u7u7u7u7u7u8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v8DAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAv7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr6+vr29vb29vb29vb29vb29vb29vb29vb29vb29vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vb29vby8vLy8u7u7urq5ubi3t7a1tLOysbCurayqqaempKOhoJ+enp6enp6foKKjpaaoqqutr7Cxs7S1tre4ubq6u7u8vLy9vb29vb6+vr6+vr6+vr6+vr6+vr6+vr69vb29vb29vb29vb29vb29vb28vLy8vLy8vLy8vLy8vLy8vLu7u7u7u7u7u7u7u7u7u7u7u7u6urq6urq6urq6urq6urq6urq6urq6urq6ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm5ubm4uLi4uLe3trW0s7GvrauopaGem5mXl5ianaCkp6qtr7GytLW1tra3t7e3t7e3t7e3t7e3t7e3t7e2tra2tra2tra2tra2tra2tra1tbW1tbW1tbW1tbW1tbW1tbS0tLS0tLS0tLS0tLS0tLSzs7Ozs7Ozs7Ozs7Ozs7KysrKysrKysrGwsK6sqqainpiUkZCTl5yhpamrra6vsLCwsLCwsLCwsLCwsK+vr6+vr6+vr6+vr6+vr66urq6urq6urq6urq6urq6tra2tra2tra2traysqqmmopyWj4uNkpmfpKepqqurq6urq6urq6urq6urq6urq6urq6qqqqqqqqqqqqqqqqqqqqmpqKekn5mRiomOl56jpqeoqampqampqampqaioqKioqKioqKioqKioqKioqKiop6empaShnpqVkIuHh4qPlZqeoaOlpqempqWlpKOioJ6cmpeVkY6LiYeGhoeKjI+TlpibnZmUj4qGhYiMkpabnqCipKSlpaampqampaWlpaWlpaWlpaWlpaWlpaSkpKSkpKSko6OioqGgnp2ZlI+MjI+UmJyen6ChoqKioqKioqKioqKioqKioqKhoaGhoaGhoaGhoaGhoaGhoaGhoaCgoKCfnp2cm5mYl5eXmJmam5ydnp+foKCgoKCgoKCgoKChoaGhoaGhoaGhoaGhoaGhoaGioqKioqKioqKioqKioqOjo6Ojo6Ojo6Ojo6Ojo6SkpKSkpKSkpKSkpKSkpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaampqampqampqampqampqampqalpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWkpKSkpKSkpKSkpKSkpKSjo6Ojo6Ojo6Ojo6OjoqKioqKioqKioqKioqKhoaGhoaGhoaGhoaGhoaCgoKCgoKCgoKCgoKCgoKCgoKCgn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+foKCgoKCgoKCgoKCgoKCgoKCgoKGhoaGhoaGhoaGhoaGhoaKioqKioqKioqKioqKjo6Ojo6Ojo6Ojo6OjpKSkpKSkpKSkpKSlpaWlpaWlpaWlpaWmpqampqampqampqenp6enp6enp6eoqKioqKioqKioqKmpqampqampqampqqqqqqqqqqqqqqqqqqurq6urq6urq6urq6urq6ysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKysrKyrq6urq6urq6urq6urq6urq6uqqqqqqqqqqqqqqqqqqqqqqampqampqampqampqampqaioqKioqKioqKioqKioqKinp6enp6enp6enp6enp6enp6ampqampqampqampqampqampaWlpaWlpaWlpaWlpaWlpKSkpKSkpKSkpKSkpKOjo6Ojo6Ojo6Ojo6OioqKioqKioqKioqKioaGhoaGhoaGhoaGhoaGgoKCgoKCgoKCgoKCgoKCgoJ+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+enp6enp6enp6enp6enp6enp6enp6enp6enp6enp6enp6enp+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+fn5+foKCgoKCgoKCgoKCgoKCgoKCgoKGhoaGhoaGhoaGhoaGhoaGhoaGioqKioqKioqKioqKioqKioqKioqKjo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6Ojo6OkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpaWlpqampqampqampqampqampqampqanp6enp6enp6enp6enp6enp6ioqKioqKioqKioqKioqKioqampqampqampqampqampqamqqqqqqqqqqqqqqqqqqqurq6urq6urq6urq6usrKysrKysrKysrKysrK2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2tra2srKysrKysrKysrKyrq6urq6urq6uqqqqqqqqqqqmpqampqamoqKioqKiop6enp6enpqampqampqWlpaWlpaSkpKSko6Ojo6OjoqKioqKhoaGhoKCgn5+fn56enp2dnZ2cnJybm5uampqZmZmYmJiXl5eWlpaVlZWUlJSTk5OSkpKRkZGRkJCQj4+Pj46Ojo2NjY2MjIuLioqJiIiHhoWEhIOCgH9+fXx6eXd2dHJxb21raGZjYF1aV1NOSkQ+NScVAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "space": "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sxueG4kbdBtfG0obNRshGw0b+BrkGtEavRqpGpYagxpwGl0aSxo4GiYaFBoCGvAZ3xnOGb0ZrBmbGYsZehlqGVoZSxk7GSwZHRkOGQAZ8hjjGNYYyBi6GK0YoBiUGIcYexhvGGMYWBhNGEIYNxgsGCIYGBgPGAUY/BfzF+sX4hfaF9IXyxfEF70XthewF6oXpBefF5oXlBeQF4wXiBeEF4EXfhd7F3gXdhd0F3MXchdxF3EXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AXcBdwF3AX", "send": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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", "side": "ZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkY2NjY2NjYmJiYmFhYWBgYF9fX15eXl1dXFxcW1taWllZWFhXV1ZWVVRUU1NSUlFQUE9OTk1NTEtLSklJSEdHRkVERENCQkFAPz8+PTw8Ozo6OTg3NzY1NDQzMjExMC8uLi0sKysqKSgoJyYlJSQjIyIhICAfHh4dHBwbGhoZGBgXFhYVFBQTExIRERAQDw8ODQ0MDAsLCgoJCQkICAcHBgYGBQUFBAQEAwMDAwICAgIBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAgICAgICAgICAgIDAwMDAwMDAwMDBAQEBAQEBAQEBAQFBQUFBQUFBQUFBgYGBgYGBgYGBgYHBwcHBwcHBwcHBwgICAgICAgICAgICQkJCQkJCQkJCQkKCgoKCgoKCgoKCgoLCwsLCwsLCwsLCwsMDAwMDAwMDAwMDAwNDQ0NDQ0NDQ0NDQ0ODg4ODg4ODg4ODg4ODw8PDw8PDw8PDw8PDw8QEBAQEBAQEBAQEBAQEBARERERERERERERERERERESEhISEhISEhISEhISEhISEhMTExMTExMTExMTExMTExMTExQUFBQUFBQUFBQUFBQUFBQUFBQUFBQVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRQUFBQUFBQUFBQUFBQUExMTExMTExMTExMSEhISEhISEhIREREREREREREQEBAQEBAQEA8PDw8PDw8ODg4ODg4ODQ0NDQ0NDQ0MDAwMDAwMCwsLCwsLCwoKCgoKCgoJCQkJCQkJCAgICAgICAcHBwcHBwcHBgYGBgYGBgYFBQUFBQUFBQQEBAQEBAQEBAMDAwMDAwMDAwMCAgICAgICAgICAgIBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAgICAgMDAwMEBAQEBQUFBgYGBwcHBwgICAkJCQoKCgsLCwwMDA0NDQ4ODg8PEBAQEREREhITExMUFBQVFRYWFhcXGBgYGRkaGhsbGxwcHR0dHh4fHyAgICEhIiIjIyMkJCUlJiYnJycoKCkpKioqKyssLC0tLi4uLy8wMDExMjIyMzM0NDU1NjY2Nzc4ODk5OTo6Ozs8PD09PT4+Pz8/QEBBQUJCQkNDRERERUVGRkdHR0hISUlJSkpKS0tMTExNTU1OTk9PT1BQUFFRUVJSUlNTU1RUVFVVVVZWVldXV1hYWFhZWVlaWlpaW1tbW1xcXFxdXV1dXl5eXl9fX19fYGBgYGBgYWFhYWFhYmJiYmJiYmNjY2NjY2NjY2NjZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRk" } };

// src/modules/sound.js
var LENGTH2 = 130;
var F0 = 440 / 36;
var COLS = score_default.cols;
var ROWS = score_default.rows;
var N = COLS * ROWS;
var LIT = score_default.lit;
var L = LIT.length;
var TAU = 2 * Math.PI;
var STRINGS = [96, 72, 54, 48, 36, 27, 24, 21, 18, 14, 12, 9, 6, 4.5, 3].map((n) => n * F0);
var REG = [4, 5, 5, 3.5, 0.5, 3, 2.5, 2.5, -1, 3.5, 0, -1.5, 0, -2.5, -2].map((d) => 10 ** (d / 20));
var tilt = (r) => (STRINGS[r] / 220) ** -0.55 * REG[r];
var sat4 = (x) => Math.min(1, Math.max(0, x));
var ramp3 = (a, b, x) => {
  const q = sat4((x - a) / (b - a));
  return q * q * (3 - 2 * q);
};
var bytes = (s) => {
  const b = atob(s), a = new Uint8Array(b.length);
  for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i);
  return a;
};
var M = (() => {
  const q = bytes(score_default.room), m = new Float32Array(q.length);
  for (let i = 0; i < m.length; i++) m[i] = (q[i] / 255) ** 2 * score_default.scale;
  return m;
})();
var KEEP = score_default.second;
function pass(x) {
  const y = new Float32Array(N);
  let t = 0;
  for (let i = 0; i < L; i++) {
    let s = 0;
    const o = i * N;
    for (let j = 0; j < N; j++) s += M[o + j] * x[j];
    y[LIT[i]] = s;
    t += s;
  }
  if (t < 1e-12) return x;
  for (let j = 0; j < N; j++) y[j] /= t;
  return y;
}
function place(x, y) {
  const gx = Math.min(COLS - 1, Math.max(0, sat4(x * 0.5 + 0.5) * COLS - 0.5)), gy = Math.min(ROWS - 1, Math.max(0, sat4(0.5 - y * 0.5) * ROWS - 0.5)), p = new Float32Array(N), cx = Math.floor(gx), cy = Math.floor(gy), fx = gx - cx, fy = ramp3(0.36, 0.64, gy - cy);
  for (const [c, w] of [[cx, 1 - fx], [cx + 1, fx]]) for (const [r, v] of [[cy, 1 - fy], [cy + 1, fy]]) if (c < COLS && r < ROWS && w * v > 0) p[r * COLS + c] += w * v;
  return { p, gx, gy };
}
var WET = 0.42;
var STAND = (() => {
  let x = new Float32Array(N).fill(1 / N);
  for (let k = 0; k < 60; k++) x = pass(x);
  return x;
})();
function plainWave(ctx, F, turn = 0) {
  const H = F > 250 ? 1 : Math.max(2, Math.min(16, Math.ceil(700 / F))), re = new Float32Array(H + 1), im = new Float32Array(H + 1);
  let p = 0;
  for (let h = 1; h <= H; h++) {
    im[h] = H === 1 ? 1 : h ** -0.4 / (1 + (h * F / 360) ** 4);
    p += im[h] ** 2;
  }
  for (let h = 1; h <= H; h++) {
    const b = im[h] / Math.sqrt(p);
    re[h] = b * Math.sin(TAU * h * turn);
    im[h] = b * Math.cos(TAU * h * turn);
  }
  return ctx.createPeriodicWave(re, im, { disableNormalization: true });
}
var plainLevel = (F) => Math.min(1.25, (F / 330) ** -0.3);
var FIRST = (() => {
  const f = score_default.first;
  if (!f) return null;
  const n = f.n, l = bytes(f.level), sp = bytes(f.space), se = bytes(f.send), si = bytes(f.side), o = { rate: f.rate, at: f.at, n, level: [0, 1, 2].map((s) => Float32Array.from({ length: n }, (_, i) => l[s * n + i] ? 10 ** ((l[s * n + i] / 3 - 90) / 20) : 0)), space: Float32Array.from({ length: n }, (_, i) => 0.05 * 2 ** ((sp[2 * i] | sp[2 * i + 1] << 8) / 6e3)), send: Float32Array.from(se, (v) => v ? 10 ** ((v / 2.5 - 90) / 20) : 0), side: Float32Array.from(si, (v) => v / 100) };
  return o;
})();
var rand = (s) => () => {
  s = s + 1831565813 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
var body = (f) => 10 ** ((3 * Math.exp(-((Math.log2(f / 118) / 0.28) ** 2)) + 2.5 * Math.exp(-((Math.log2(f / 235) / 0.25) ** 2)) - 2 * Math.exp(-((Math.log2(f / 330) / 0.2) ** 2)) + 2.5 * Math.exp(-((Math.log2(f / 470) / 0.3) ** 2)) - 3 * Math.exp(-((Math.log2(f / 780) / 0.3) ** 2)) + 1.5 * Math.exp(-((Math.log2(f / 1250) / 0.35) ** 2))) / 20);
function tail(rate) {
  const n = Math.floor(rate * 4.6), r = rand(77), out = [new Float32Array(n), new Float32Array(n)], lp = [0, 0], l2 = [0, 0], hp = [0, 0];
  const g = () => r() + r() + r() - 1.5;
  for (let i = 0; i < n; i++) {
    const t = i / rate, a = 1 - Math.exp(-TAU * (420 + 3600 * Math.exp(-t / 0.55)) / rate), e = Math.exp(-t * 6.908 / 4.4) * (1 - Math.exp(-t / 0.045)), m = g();
    for (let c = 0; c < 2; c++) {
      const x = m * 0.35 + g();
      lp[c] += a * (x - lp[c]);
      l2[c] += a * (lp[c] - l2[c]);
      hp[c] += 6e-3 * (l2[c] - hp[c]);
      out[c][i] = (l2[c] - hp[c]) * e;
    }
  }
  let p = 0;
  const F = STRINGS.slice(3, 12);
  for (const f of F) for (const o of out) {
    let a = 0, b = 0;
    const c = Math.cos(TAU * f / rate), s = Math.sin(TAU * f / rate);
    let u = 1, v = 0;
    for (let i = 0; i < n; i++) {
      a += o[i] * u;
      b += o[i] * v;
      const w = u * c - v * s;
      v = u * s + v * c;
      u = w;
    }
    p += a * a + b * b;
  }
  const k = 1 / Math.sqrt(p / (F.length * 2));
  for (const o of out) for (let i = 0; i < n; i++) o[i] *= k;
  return out;
}
var IR = null;
var stone = () => IR ??= tail(48e3);
function createSound({ base = "", load: load2, context = null } = {}) {
  const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext, url = base + "data/score.mp3", clock3 = () => (globalThis.performance ?? Date).now() / 1e3;
  let first = { r: 5, x: -0.545 }, again = 0, ctx = context, master = null, muted = false, score = null, offset = 0, loading = null, wanted = null, film2 = null, room = null, wet = null, toyBus = null, V = null, explicit = false;
  const get = load2 ?? (async (u) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(u + " " + r.status);
    return r.arrayBuffer();
  });
  function ready() {
    return loading ??= (async () => {
      const raw = await get(url), data = raw instanceof ArrayBuffer ? raw : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), OC = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext, dec = ctx ?? new OC(2, 1, 48e3), b = await new Promise((ok, no) => {
        const p = dec.decodeAudioData(data, ok, no);
        p?.then?.(ok, no);
      });
      const d = b.getChannelData(0), s = b.sampleRate;
      let at = 2 * s, top = 0;
      for (let i = Math.floor(1.9 * s); i < Math.min(d.length, 2.2 * s); i++) {
        const v = Math.abs(d[i]);
        if (v > top) {
          top = v;
          at = i;
        }
      }
      offset = top > 0.02 ? Math.max(0, at / s - 2) : 0;
      score = b;
      return b;
    })().catch((e) => {
      console.warn("score:", e?.message ?? e);
      loading = null;
      return null;
    });
  }
  function make() {
    if (master) return true;
    if (!ctx) {
      if (!AC) return false;
      try {
        ctx = new AC({ latencyHint: "interactive", sampleRate: 48e3 });
      } catch {
        ctx = new AC();
      }
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    toyBus = ctx.createDynamicsCompressor();
    toyBus.threshold.value = -9;
    toyBus.knee.value = 6;
    toyBus.ratio.value = 8;
    toyBus.attack.value = 4e-3;
    toyBus.release.value = 0.3;
    toyBus.connect(master);
    ctx.onstatechange = () => {
      if (ctx.state === "running" && wanted && !film2) begin();
    };
    return true;
  }
  const wake = () => {
    if (ctx && !muted && ctx.state !== "running" && ctx.state !== "closed") return ctx.resume?.()?.catch?.(() => {
    });
  };
  const session = (type) => {
    try {
      if (navigator.audioSession) navigator.audioSession.type = type;
    } catch {
    }
  };
  async function unlock() {
    try {
      const first2 = !master;
      if (!make()) return false;
      if (first2 && ctx.createBufferSource && !context) {
        const s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(master);
        s.start(0);
      }
      const p = wake();
      ready();
      await p;
      return ctx.state === "running";
    } catch (e) {
      console.warn("sound:", e?.message ?? e);
      return false;
    }
  }
  if (globalThis.addEventListener && !context) {
    for (const n of ["pointerup", "touchend", "keydown"]) addEventListener(n, () => {
      if (master) wake();
    }, { passive: true });
    globalThis.document?.addEventListener?.("visibilitychange", () => {
      if (!master) return;
      if (document.hidden) {
        if (V && !wanted) ctx.suspend?.();
      } else if (V || wanted) wake();
    });
  }
  const lag = () => {
    const l = ctx.outputLatency || ctx.baseLatency || 0;
    return l > 0 && l < 0.5 ? l : 0;
  };
  function begin() {
    if (!wanted || !score || !master || ctx.state !== "running" && !context) return;
    const now = ctx.currentTime, t = ((wanted.t + clock3() - wanted.at + lag()) % LENGTH2 + LENGTH2) % LENGTH2;
    cut(0.05);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = score;
    src.loop = true;
    src.loopStart = offset;
    src.loopEnd = Math.min(score.duration, offset + LENGTH2);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(1, now + 0.04);
    src.connect(g).connect(master);
    src.start(now, offset + t);
    const nodes = [];
    film2 = { src, g, t, now, nodes };
    const next = (c) => {
      try {
        firstTone(c, g, nodes);
      } catch (e) {
        console.warn("first tone:", e?.message ?? e);
      }
      if (!context) again = setTimeout(() => next(c + LENGTH2), Math.max(1, (c + LENGTH2 - ctx.currentTime - 0.5) * 1e3));
    };
    next(now - t);
  }
  function cut(fade) {
    if (!film2) return;
    const { src, g, nodes } = film2, now = ctx.currentTime, d = Math.max(0.02, fade);
    film2 = null;
    clearTimeout(again);
    nodes.over = true;
    for (const o of nodes) {
      try {
        if (o.stop) o.stop(now + d + 0.05);
        else setTimeout(() => o.disconnect(), d * 1e3 + 100);
      } catch {
      }
    }
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + d);
    try {
      src.stop(now + d + 0.05);
    } catch {
    }
  }
  function playFilm2(t = 0, start2 = null) {
    try {
      if (start2) first = { r: Math.round(place(start2[0], start2[1]).gy), x: start2[0] };
      wanted = { t, at: clock3() };
      if (!master) return;
      stopToy(0.5);
      wake();
      if (score) begin();
      else ready().then(() => {
        if (wanted && !film2) begin();
      });
    } catch (e) {
      console.warn("sound:", e);
    }
  }
  function stopFilm(fade = 0.3) {
    wanted = null;
    if (master) cut(fade);
  }
  function walls() {
    if (room) return;
    const rate = ctx.sampleRate;
    room = ctx.createConvolver();
    room.normalize = false;
    const h = rate === 48e3 ? stone() : tail(rate), b = ctx.createBuffer(2, h[0].length, rate);
    h.forEach((d, c) => b.getChannelData(c).set(d));
    room.buffer = b;
    wet = ctx.createGain();
    wet.gain.value = WET;
    room.connect(wet).connect(toyBus);
  }
  function firstTone(c, out, nodes) {
    if (!FIRST) return;
    const now = ctx.currentTime + 0.01, { rate, at, n } = FIRST, i0 = Math.max(0, Math.ceil((now - c - at) * rate));
    if (i0 > n - 3) return;
    const t02 = Math.max(now, c + at + i0 / rate), d = (n - 1 - i0) / rate, F = STRINGS[first.r], loud = plainLevel(F);
    const send = ctx.createGain();
    send.gain.value = 0;
    send.gain.setValueCurveAtTime(FIRST.send.slice(i0).map((v) => v / WET), t02, d);
    nodes.push(send);
    const enter = () => {
      if (!nodes.over) {
        walls();
        send.connect(room);
      }
    };
    if (!context && c + 36 > now + 6) setTimeout(enter, 2600);
    else enter();
    for (const s of [-1, 0, 1]) {
      let turn = 0.4 / TAU + 0.1 * at;
      for (let i = 0; i < i0; i++) turn += FIRST.space[i] / rate;
      const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner?.();
      o.setPeriodicWave(plainWave(ctx, F, s * turn));
      o.frequency.value = F;
      if (s) o.frequency.setValueCurveAtTime(FIRST.space.slice(i0).map((v) => Math.max(0, F + s * v)), t02, d);
      g.gain.value = 0;
      g.gain.setValueCurveAtTime(FIRST.level[s + 1].slice(i0).map((v) => v * loud), t02, d);
      let e = o.connect(g);
      if (p) {
        p.pan.setValueCurveAtTime(FIRST.side.slice(i0).map((v, i) => {
          const z = Math.log(FIRST.space[i0 + i] / 0.1) / Math.log(366.67);
          return Math.max(-1, Math.min(1, v * first.x * 0.82 + s * 0.78 * ramp3(0.45, 1, z)));
        }), t02, d);
        e = g.connect(p);
      }
      e.connect(out);
      e.connect(send);
      o.start(t02);
      o.stop(t02 + d + 0.05);
      nodes.push(o);
    }
  }
  function build() {
    const now = ctx.currentTime;
    walls();
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(toyBus);
    out.connect(room);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.Q.value = 0.4;
    tone.frequency.value = 380;
    const chord = ctx.createGain();
    chord.gain.value = 0;
    tone.connect(chord).connect(out);
    const pan = (x2) => {
      if (ctx.createStereoPanner) {
        const p2 = ctx.createStereoPanner();
        p2.pan.value = x2;
        return { node: p2, set: (v, q) => p2.pan.setTargetAtTime(v, ctx.currentTime, q) };
      }
      const p = ctx.createGain();
      return { node: p, set() {
      } };
    };
    const cols = Array.from({ length: COLS }, (_, c) => {
      const p = pan(((c + 0.5) / COLS * 2 - 1) * 0.82);
      p.node.connect(tone);
      return p;
    }), stops = [], voices = [], r0 = rand(5);
    const start2 = (o, f, phase) => {
      o.start(now + 0.02 + (-phase / TAU % 1 + 1) % 1 / f);
      stops.push(o);
    };
    for (let r = 0; r < ROWS; r++) {
      const F = STRINGS[r], H = Math.min(24, Math.floor(4800 / F)), re = new Float32Array(H + 1), im = new Float32Array(H + 1), p = 1.05 + 0.12 * sat4((130 - F) / 60);
      for (let h = 1; h <= H; h++) {
        const f = h * F, b = h ** -p / (1 + (f / 1250) ** 2) ** 0.9 * body(f) * (h > 1 && STRINGS.some((g) => Math.abs(f / g - 1) < 4e-3) ? 0.22 : 1), a = h === 1 ? 0 : r0() * TAU;
        re[h] = b * Math.sin(a);
        im[h] = b * Math.cos(a);
      }
      let s = 0, c = 0;
      for (let q = 0; q < COLS; q++) {
        const v = STAND[r * COLS + q];
        s += v;
        c += v * (3 * q + 1);
      }
      if (s < 1e-4) continue;
      const mid = c / s, wave = ctx.createPeriodicWave(re, im, { disableNormalization: true });
      for (let q = 0; q < COLS; q++) {
        const i = r * COLS + q;
        if (STAND[i] < 12e-4) continue;
        const u = 3 * q + 1, o = ctx.createOscillator(), g = ctx.createGain(), off = (u - mid) * 0.08 + (r0() - 0.5) * 0.11;
        o.setPeriodicWave(wave);
        o.frequency.value = F + off;
        g.gain.value = 0;
        o.connect(g).connect(cols[q].node);
        start2(o, F, r0() * TAU);
        voices.push({ i, r, q, o, g, F, off, last: 0 });
      }
    }
    const rp = pan(0), rawG = ctx.createGain();
    rawG.gain.value = 0;
    rp.node.connect(rawG).connect(out);
    const raw = STRINGS.map((F) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.setPeriodicWave(plainWave(ctx, F));
      o.frequency.value = F;
      g.gain.value = 0;
      o.connect(g).connect(rp.node);
      start2(o, F, 0);
      return { o, g, F, last: 0 };
    });
    const bodyG = ctx.createGain();
    bodyG.gain.value = 0;
    bodyG.connect(out);
    for (const [n, k2, d] of [[4, 1, 0], [4, 0.8, 0.17], [8, 0.9, -0.21], [8, 0.7, 0.13]]) {
      const F = n * F0, H = 14, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
      for (let h = 1; h <= H; h++) im[h] = k2 * h ** -0.95 / (1 + (h * F / 480) ** 2) ** 0.9 * body(h * F);
      const o = ctx.createOscillator();
      o.setPeriodicWave(ctx.createPeriodicWave(re, im, { disableNormalization: true }));
      o.frequency.value = F + d;
      o.connect(bodyG);
      start2(o, F, 0);
    }
    return { out, tone, chord, cols, voices, raw, rawG, rp, bodyG, stops, az: 0, dive: 0, at: [0.51, 0.18] };
  }
  const LEVEL = 0.088, RAW = 0.085;
  let x = null, raw0 = null, share = 0, on = false, k = 0, lastSet = 0, timer2 = 0;
  const strings = () => {
    if (!master && !make()) return null;
    if (V) {
      clearTimeout(timer2);
      timer2 = 0;
      V.out.gain.setTargetAtTime(1, ctx.currentTime, 0.03);
      return V;
    }
    return V = build();
  };
  function plain(p, amp, q) {
    const w = new Float32Array(ROWS);
    for (let j = 0; j < N; j++) w[Math.floor(j / COLS)] += p[j];
    const now = ctx.currentTime;
    V.raw.forEach((s, r) => {
      const v = Math.sqrt(w[r]) * plainLevel(s.F);
      if (Math.abs(v - s.last) > 1e-4) {
        s.g.gain.setTargetAtTime(v, now, q);
        s.last = v;
      }
    });
    V.rawG.gain.setTargetAtTime(amp * RAW, now, q);
  }
  function sing(q) {
    const now = ctx.currentTime, a = V.az * Math.PI / 180, wide = Math.cos(a), z = 2 ** V.dive;
    for (const v of V.voices) {
      let w = 1;
      if (V.dive > 0) {
        const dx = ((v.q + 0.5) / COLS * 2 - 1 - V.at[0]) * z, dy = (1 - (v.r + 0.5) / ROWS * 2 - V.at[1]) * z;
        w = (1 - ramp3(1, 1.45, Math.abs(dx))) * (1 - ramp3(1, 1.45, Math.abs(dy)));
      }
      const g = Math.sqrt(x ? x[v.i] * (1 - share) : 0) * tilt(v.r) * LEVEL * w;
      if (Math.abs(g - v.last) > 2e-5 + v.last * 0.01) {
        v.g.gain.setTargetAtTime(g, now, q);
        v.last = g;
      }
    }
    return wide;
  }
  const toy2 = {
    /** x, y: -1..1 of the picture. on = the finger is down: it is the only lamp, and the only tone */
    touch(tx, ty, down) {
      try {
        if (down) {
          if (!strings()) return;
          wake();
          on = true;
          k = 0;
          const { p } = place(tx, ty), now = ctx.currentTime;
          raw0 = p;
          x = p;
          share = 1;
          V.at = [tx, ty];
          V.chord.gain.setTargetAtTime(0, now, 0.16);
          V.rp.set(tx * 0.8, 0.02);
          plain(p, 1, 0.012);
          const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(), g = ctx.createGain();
          b.getChannelData(0)[0] = 1;
          g.gain.value = 0.16;
          s.buffer = b;
          s.connect(g).connect(master);
          s.start();
        } else on = false;
      } catch (e) {
        console.warn("sound:", e);
      }
    },
    moveTo(tx, ty) {
      if (!V || !on) return;
      const { p } = place(tx, ty);
      raw0 = p;
      x = p;
      V.at = [tx, ty];
      V.rp.set(tx * 0.8, 0.03);
      plain(p, 1, 0.035);
    },
    /** the picture has become the lamp once more */
    pass(n, change = 1) {
      try {
        if (!strings()) return;
        if (on) return;
        const now = ctx.currentTime;
        if (!x || n <= 1 && !raw0) {
          x = new Float32Array(N).fill(1 / N);
          share = 0;
        }
        if (n <= 1) {
          k = 0;
          lastSet = 0;
          V.tone.frequency.setTargetAtTime(420, now, 0.05);
        }
        k++;
        x = pass(x);
        share *= KEEP;
        if (k > 6 && now - lastSet < 0.09 && k < 40) return;
        const gap = Math.min(0.5, Math.max(0.05, now - lastSet));
        lastSet = now;
        if (k > 90) return;
        const q = k === 1 ? 0.09 : Math.max(0.08, gap * 0.45);
        sing(k === 1 ? 0.02 : q);
        if (raw0) plain(raw0, Math.sqrt(share), 0.12);
        const grown = 1 - 0.72 ** k;
        V.tone.frequency.setTargetAtTime(420 + 2600 * grown ** 2, now, 0.3);
        level(q);
      } catch (e) {
        console.warn("sound:", e);
      }
    },
    settled() {
      if (!V || !ctx) return;
      const now = ctx.currentTime;
      if (raw0) plain(raw0, 0, 0.2);
      V.chord.gain.setTargetAtTime(grownLevel() * 0.55, now + 5, 7);
    },
    // it stands. After a while it steps back a little, and stays
    /** walk: 0 = in front, 90 = the photograph is a line, 180 = from behind. dive: how many times the picture has doubled */
    view(az = 0, dive = 0) {
      if (!V || Math.abs(az - V.az) < 0.2 && Math.abs(dive - V.dive) < 0.02) return;
      V.az = az;
      V.dive = dive;
      const now = ctx.currentTime, c = Math.cos(az * Math.PI / 180), s = 2 ** Math.min(6, dive);
      for (const v of V.voices) v.o.frequency.setTargetAtTime(v.F + v.off * c * s, now, 0.08);
      V.cols.forEach((p, i) => p.set(((i + 0.5) / COLS * 2 - 1) * 0.82 * c, 0.06));
      sing(0.08);
      level(0.08);
      V.bodyG.gain.setTargetAtTime(0.05 * ramp3(35, 120, Math.abs(az)), now, 0.25);
      if (x && !on) plain(place(...V.at).p, 0.9 * ramp3(3.2, 6.5, dive), 0.1);
    },
    stop(fade = 0.6) {
      stopToy(fade);
    }
  };
  const grownLevel = () => (0.55 + 0.45 * (1 - 0.8 ** k)) * Math.sqrt(Math.max(0.03, Math.abs(Math.cos(V.az * Math.PI / 180)))) * (1 - ramp3(3.6, 6.4, V.dive));
  const level = (q) => V.chord.gain.setTargetAtTime(grownLevel(), ctx.currentTime, q);
  function stopToy(fade) {
    if (!V || timer2) return;
    const v = V;
    on = false;
    x = raw0 = null;
    v.out.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    timer2 = setTimeout(() => {
      timer2 = 0;
      if (V !== v) return;
      V = null;
      for (const o of v.stops) {
        try {
          o.stop();
        } catch {
        }
        o.disconnect();
      }
      v.out.disconnect();
    }, fade * 1e3 + 300);
  }
  function setMuted(b) {
    const was = muted;
    muted = !!b;
    if (!master) return;
    if (!muted) {
      explicit = true;
      session("playback");
      wake();
      if (was && wanted) playFilm2(wanted.t + clock3() - wanted.at);
    }
    master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
  }
  if (!context && globalThis.fetch && globalThis.document) (globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 400)))(() => {
    ready();
    setTimeout(stone, 900);
  });
  return {
    unlock,
    playFilm: playFilm2,
    stopFilm,
    seek: (t) => {
      if (wanted) playFilm2(t);
    },
    setMuted,
    toy: toy2,
    ready,
    LENGTH: LENGTH2,
    /** where the ear is in the film, in seconds, or null: a page may take its clock from here */
    time: () => film2 ? ((film2.t + ctx.currentTime - film2.now - lag()) % LENGTH2 + LENGTH2) % LENGTH2 : null,
    get state() {
      return { context: ctx?.state ?? "none", loaded: !!score, offset, muted, playing: !!film2, strings: V ? V.voices.length : 0, pass: k, explicit, first: STRINGS[first.r] };
    }
  };
}

// src/main.js
var $ = (id) => document.getElementById(id);
var stage = $("stage");
var canvas = $("gl");
var sat5 = (x) => Math.min(1, Math.max(0, x));
var WARM2 = [1, 0.86, 0.72];
var E;
var gpu;
var surf;
var mode = "start";
var start = [-52, 26];
var sound = null;
var soundOn = true;
var raf = 0;
var t0 = 0;
var last = 0;
var scale = 1;
function layout() {
  const w = innerWidth, h = innerHeight, free = h - 148 - 60, over = Math.min(free, w * 1.25) < Math.min(h - 60, w * 1.25) * 0.72;
  $("room").classList.toggle("over", over);
  const H = Math.min(over ? h - 60 : free, w * 1.25), W = H * 0.8;
  stage.style.width = W + "px";
  stage.style.height = H + "px";
  return [W, H];
}
var css = layout();
addEventListener("resize", () => {
  css = layout();
  fit();
});
function fit() {
  if (!E) return;
  const d = Math.min(devicePixelRatio || 1, 3) * scale, h = Math.round(Math.min(2700, Math.max(540, css[1] * d)) / 10) * 10, w = Math.round(h * 0.8);
  if (canvas.width !== w) {
    canvas.width = w;
    canvas.height = h;
  }
  E.resize(w, h);
}
var shown = null;
function say(l) {
  if (l === shown) return;
  shown = l;
  const m = $("math"), p = $("line");
  m.classList.add("off");
  p.classList.add("off");
  setTimeout(() => {
    if (shown !== l) return;
    m.innerHTML = l?.math ? math_default[l.math].svg : l?.title ? '<h1 id="title">Eigenlicht</h1>' : "";
    p.textContent = l?.text ?? "";
    m.classList.toggle("off", !l);
    p.classList.toggle("off", !l);
  }, l && !p.textContent ? 0 : 430);
}
var small = (s) => {
  if ($("small").textContent !== s) $("small").textContent = s;
};
var got = 0;
var load = $("load");
var tick1 = (n) => {
  got += n;
  const k = Math.floor(got / 4e4);
  while (load.childElementCount < k && k < 2e3) {
    const i = document.createElement("i");
    i.style.left = load.childElementCount * 2 + "px";
    load.append(i);
  }
};
async function grab(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " " + r.status);
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), c = [];
  let n = 0;
  for (; ; ) {
    const { done, value } = await rd.read();
    if (done) break;
    c.push(value);
    n += value.length;
    tick1(value.length);
  }
  const o = new Uint8Array(n);
  let a = 0;
  for (const x of c) {
    o.set(x, a);
    a += x.length;
  }
  return o;
}
var json = async (n) => JSON.parse(new TextDecoder().decode(await grab(`data/${n}.json`)));
var image = async (n) => {
  const b = new Blob([await grab(`data/${n}`)], { type: "image/webp" }), bitmap = await createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  return { width: bitmap.width, height: bitmap.height, bitmap };
};
async function boot() {
  if (!navigator.gpu) throw new Error("no WebGPU");
  const shaders = await json("shaders");
  const freeze = (o) => {
    if (o && typeof o === "object" && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.values(o).forEach(freeze);
    }
    return o;
  };
  gpu = await init({ powerPreference: "high-performance" });
  gpu.onError?.((e) => {
    console.error(e);
    window.__err = String(e?.message ?? e);
  });
  const phone = Math.min(screen.width, screen.height) < 700, hq = !phone && (gpu.gpu.limits.maxTextureDimension2D ?? 0) >= 8192;
  E = await createEngine({ V: dist_exports, gpu, shader: async (n) => {
    if (!shaders[n]) throw new Error("shader " + n);
    return freeze(shaders[n]);
  }, json, image, size: [864, 1080], quality: { eyeRes: phone ? [432, 540] : [648, 810], airN: phone ? 256 : 512, hq }, modules: modules_default });
  fit();
  surf = surface(gpu, canvas, { size: [canvas.width, canvas.height] });
  window.__E = E;
  E.dev.lost?.then?.((i) => {
    if (i?.reason !== "destroyed") video("device lost: " + i?.message);
  });
  if (!location.search.includes("quick")) await rehearse();
  fit();
  load.remove();
}
async function rehearse() {
  const tg = target(gpu, { size: [64, 80], format: surf.format ?? navigator.gpu.getPreferredCanvasFormat() });
  E.resize(216, 270);
  for (const t of [12, 44.5, 50, 64, 90, 99, 112, 124]) {
    const { s, view } = film(t, { start, thread: E.thread });
    delete s.speed;
    Object.assign(s, { rate: 1, grab: 1 });
    E.view = view;
    E.turn(s, (f) => E.lens.present(f, tg));
    await E.dev.queue.onSubmittedWorkDone();
  }
  E.view = null;
  E.setLamp(new Float32Array(2240).fill(1e-6));
}
var lastPass = -1;
var stats = { change: 1, dist: 0 };
var reading = false;
function draw2(s, dt) {
  const o = { ...s };
  if (o.speed !== void 0) {
    o.rate = o.speed >= 200 ? 1 : 1 - Math.exp(-o.speed * dt);
    delete o.speed;
  }
  if (surf.size[0] !== canvas.width) surf.resize?.([canvas.width, canvas.height]);
  E.turn(o, (f) => E.lens.present(f, surf));
  window.__frames = (window.__frames ?? 0) + 1;
  if (!reading) {
    reading = true;
    E.readLamp().then((l) => {
      stats = { change: Math.max(l[728], l[729], l[730]), dist: l[731], gain: [...l.slice(720, 723)] };
      reading = false;
    }, () => {
      reading = false;
    });
  }
}
var hit = () => [start[0] / D.hw, start[1] / D.hh];
var filmT = 0;
var lock = null;
var awake = async (on) => {
  try {
    if (on) lock ??= await navigator.wakeLock?.request("screen");
    else {
      await lock?.release();
      lock = null;
    }
  } catch {
    lock = null;
  }
};
function playFilm(at = 0) {
  mode = "film";
  awake(true);
  t0 = performance.now() - at * 1e3;
  lastPass = -1;
  ui();
  if (soundOn) sound?.playFilm?.(at, hit());
}
function filmFrame(now, dt) {
  const t = window.__at ?? (now - t0) / 1e3;
  if (t >= LENGTH) return end();
  filmT = t;
  const { s, view, passes } = film(t, { start, thread: E.thread });
  s.grab = passes !== lastPass || passes === 0 || s.speed >= 200 ? 1 : 0;
  lastPass = passes;
  E.view = view;
  draw2(s, dt);
  say(LINES.find((l) => t >= l.t[0] && t < l.t[1]) ?? null);
  small(t > 58 && t < 69.2 ? `pass ${passes}` : t >= 69.4 && t < 74 ? `pass ${passes}, change ${(stats.change * 100).toFixed(2)} %` : t >= 78.2 && t < 82.4 ? `pixel ${Math.floor((start[0] / D.hw * 0.5 + 0.5) * (E.quality.eyeRes[0] - 1))}, ${Math.floor((0.5 - start[1] / D.hh * 0.5) * (E.quality.eyeRes[1] - 1))}` : "");
}
function end() {
  mode = "start";
  awake(false);
  $("px").style.opacity = 1;
  sound?.stopFilm?.(0.1);
  say({ title: 1, text: "Touch any pixel." });
  small("");
  idle = performance.now();
  ui();
}
var idle = performance.now();
var toy = { on: 0, key: [-52, 26, 0.3, 0], hand: 0, run: 1, k: 0, next: 0, settled: true, msg: "", walk: 0, dive: 0, at: [0.755, 0.41], keep: 0, wake: 0 };
function toyFrame(now, dt) {
  const s = { time: 0, morph: 1, skinOn: 1, glassOn: 0, closed: toy.on ? 0 : 1, picOn: toy.on ? 0 : 1, seed: 0, keep: toy.keep, grab: 1, speed: 1e3, key: [toy.key[0], toy.key[1], toy.key[2], Math.min(1, toy.key[3])], keyCol: [...WARM2.map((c) => c * 900), 0.35], exposure: 0.92, haze: 0.9, macro: 0, onPane: 0, inGlass: 0, dive: toy.dive, diveAt: toy.at, fade: 1, grain: toy.dive > 1 ? 0 : 1, focus: null, aperture: 0, numbers: sat5((toy.dive - 7) * 1.5) * sat5((10.2 - toy.dive) * 1.5), alone: 0, warm: 0 };
  toy.keep = 0;
  if (toy.on) {
    toy.run = 0;
    toy.settled = false;
    toy.k = 0;
    toy.next = now + 120;
    toy.key[3] = Math.min(1, toy.key[3] + dt * 8);
  } else if (!toy.settled) {
    toy.key[3] = Math.max(0, toy.key[3] - dt * 2.2);
    if (now >= toy.next) {
      toy.k++;
      toy.gap = toy.k === 1 ? 700 : Math.max(16, 520 * 0.78 ** toy.k);
      toy.next = now + toy.gap;
      sound?.toy?.pass?.(toy.k, stats.change);
    } else s.grab = toy.gap <= 17 ? 1 : 0;
    s.speed = toy.gap <= 17 ? 1e3 : 4600 / (toy.gap ?? 500);
    s.picOn = sat5(toy.k);
    if (toy.k === 0) s.closed = 0, s.grab = 1;
    if (toy.k === 1) {
      const T2 = toy.gap / 1e3, w = Math.exp(-6 * sat5((toy.next - now) / toy.gap));
      s.speed = Math.min(60, 6 / T2 * w / (1 - w + 1e-3));
      s.picOn = w;
    }
    if (toy.k > 24 && stats.change < 15e-4) {
      toy.settled = true;
      toy.wake = now + 2600;
      sound?.toy?.settled?.();
      small(toy.had ? `The same picture again, within ${(stats.dist * 100).toFixed(2)} %.` : `After ${toy.k} passes nothing changes any more.`);
    } else if (toy.k) small(stats.change < 1 ? `pass ${toy.k}, change ${(stats.change * 100).toFixed(stats.change < 0.01 ? 2 : 1)} %` : `pass ${toy.k}`);
  } else {
    toy.key[3] = 0;
    if (now > toy.wake) {
      toy.run = Math.min(1, toy.run + dt * 0.7);
      if (toy.wake && now > toy.wake + 3e3) {
        small("");
        toy.wake = 0;
      }
    }
  }
  toy.hand = (toy.hand + dt * toy.run * toy.run * (3 - 2 * toy.run)) % P.LOOP;
  s.time = toy.hand;
  const az = toy.walk;
  if (Math.abs(az) > 0.4) {
    const { s: q, view } = film(82 + 1e-3, {}), a = az * Math.PI / 180, el = 6 * sat5(Math.abs(az) / 40) * Math.PI / 180, d = 730.7 + 130 * sat5(Math.abs(az) / 50), at = [0, 0, 20];
    E.view = { eye: [Math.sin(a) * Math.cos(el) * d, Math.sin(el) * d, 20 + Math.cos(a) * Math.cos(el) * d], at, fov: 20, near: 20 };
    s.glassOn = sat5(Math.abs(az) / 4);
    const b = sat5((Math.abs(az) - 88) / 38);
    s.warm = b * b * (3 - 2 * b);
    s.exposure = 0.92 - 0.2 * s.warm;
  } else E.view = null;
  sound?.toy?.view?.(toy.walk, toy.dive);
  draw2(s, dt);
}
var place2 = (e) => {
  const r = canvas.getBoundingClientRect(), u = sat5((e.clientX - r.left) / r.width), v = sat5((e.clientY - r.top) / r.height);
  if (!E?.view) return [(u * 2 - 1) * D.hw, (1 - v * 2) * D.hh];
  const c = E.viewCam, tf = Math.tan(c.fovy / 2), x = (u * 2 - 1) * tf * c.aspect, y = (1 - v * 2) * tf, d = [0, 1, 2].map((i) => c.fwd[i] + c.right[i] * x + c.up[i] * y), t = (P.Z0 - c.eye[2]) / d[2];
  return [Math.max(-D.hw, Math.min(D.hw, c.eye[0] + d[0] * t)), Math.max(-D.hh, Math.min(D.hh, c.eye[1] + d[1] * t))];
};
stage.addEventListener("pointerdown", async (e) => {
  e.preventDefault();
  const p = place2(e);
  if (soundOn) {
    sound?.unlock?.();
  }
  if (mode === "start") {
    start = p;
    $("px").style.left = (p[0] / D.hw * 0.5 + 0.5) * 100 + "%";
    $("px").style.top = (0.5 - p[1] / D.hh * 0.5) * 100 + "%";
    if (!E) {
      mode = "wait";
      say({ text: "One moment." });
      return;
    }
    $("px").style.opacity = 0;
    playFilm(1.9);
  } else if (mode === "play") {
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
    }
    if (toy.settled) {
      toy.keep = 1;
      toy.had = true;
    }
    toy.on = e.pointerId;
    toy.key = [...p, 0.3, 0.2];
    toy.at = [p[0] / D.hw * 0.5 + 0.5, 0.5 - p[1] / D.hh * 0.5];
    say(null);
    small("");
    sound?.toy?.touch?.(p[0] / D.hw, p[1] / D.hh, true);
  }
});
stage.addEventListener("pointermove", (e) => {
  if (mode === "play" && toy.on === e.pointerId) {
    const p = place2(e);
    toy.key[0] = p[0];
    toy.key[1] = p[1];
    toy.at = [p[0] / D.hw * 0.5 + 0.5, 0.5 - p[1] / D.hh * 0.5];
    sound?.toy?.moveTo?.(p[0] / D.hw, p[1] / D.hh);
  }
});
for (const n of ["pointerup", "pointercancel"]) stage.addEventListener(n, (e) => {
  if (toy.on === e.pointerId) {
    toy.on = 0;
    toy.k = 0;
    toy.gap = 500;
    toy.next = (window.__now ?? performance.now()) + 380;
    sound?.toy?.touch?.(0, 0, false);
  }
});
stage.addEventListener("contextmenu", (e) => e.preventDefault());
function ui() {
  $("bPlay").hidden = !E || mode === "play";
  $("bFilm").hidden = !E || mode === "film";
  $("knobs").hidden = mode !== "play";
  $("room").classList.toggle("toy", mode === "play");
}
$("bFilm").onclick = () => {
  if (soundOn) sound?.unlock?.();
  $("px").style.opacity = 0;
  playFilm(1.9);
};
$("bPlay").onclick = () => {
  if (soundOn) sound?.unlock?.();
  sound?.stopFilm?.(0.4);
  $("px").style.opacity = 0;
  mode = "play";
  Object.assign(toy, { on: 0, settled: false, had: false, k: 0, next: performance.now() + 900, gap: 500, walk: 0, dive: 0, run: 0, hand: E.state.time ?? 0, key: [...start, 0.3, 1.8] });
  $("kWalk").value = $("kDive").value = 0;
  say({ text: "Touch the glass: you are the only lamp. Let go." });
  small("");
  ui();
};
$("kWalk").oninput = (e) => {
  toy.walk = +e.target.value;
};
$("kDive").oninput = (e) => {
  toy.dive = +e.target.value;
};
$("bSound").onclick = (e) => {
  soundOn = !soundOn;
  e.target.setAttribute("aria-pressed", soundOn);
  if (soundOn) {
    sound?.unlock?.();
    if (mode === "film") sound?.playFilm?.(filmT, hit());
  }
  sound?.setMuted?.(!soundOn);
};
var notes = (on) => {
  $("notes").classList.toggle("on", on);
  $("notes").setAttribute("aria-hidden", !on);
};
$("bNotes").onclick = () => notes(true);
$("bClose").onclick = () => notes(false);
addEventListener("keydown", (e) => {
  if (e.key === "Escape") notes(false);
});
document.querySelectorAll("[data-math]").forEach((n) => {
  n.innerHTML = math_default[n.dataset.math]?.svg ?? "";
});
window.__shot = async (t, n = 3) => {
  cancelAnimationFrame(raf);
  mode = "film";
  ui();
  for (let i = n - 1; i >= 0; i--) {
    window.__at = Math.max(0, t - i / 30);
    filmFrame(performance.now(), 1 / 30);
    await E.dev.queue.onSubmittedWorkDone();
  }
  return window.__copy();
};
window.__toy = async (n = 1, dt = 1 / 30) => {
  cancelAnimationFrame(raf);
  for (let i = 0; i < n; i++) {
    window.__now = (window.__now ?? performance.now()) + dt * 1e3;
    toyFrame(window.__now, dt);
    await E.dev.queue.onSubmittedWorkDone();
  }
  return window.__copy();
};
window.__copy = async () => {
  const w = canvas.width, h = canvas.height, tg = target(gpu, { size: [w, h], format: "rgba8unorm" });
  frame(gpu, (f) => E.lens.present(f, tg));
  const px = await tg.color.read({ mipLevel: 0, region: "all" }), c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
  return c.toDataURL("image/png");
};
var slow = 0;
var fast = 0;
var frames = 0;
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.1, Math.max(1e-3, (now - last) / 1e3));
  last = now;
  if (document.hidden) return;
  try {
    if (mode === "film") filmFrame(now, dt);
    else if (mode === "play") toyFrame(now, dt);
    else if (mode === "start" && now - idle > 45e3) {
      idle = now;
    }
  } catch (err) {
    console.error(err);
    window.__err = String(err?.stack ?? err);
  }
  frames++;
  if (mode !== "start" && frames > 40) {
    if (dt > 0.0265) slow++;
    else slow = Math.max(0, slow - 1);
    if (dt < 0.0125) fast++;
    else fast = 0;
    if (slow > 24 && scale > 0.42) {
      scale *= 0.84;
      slow = 0;
      frames = 0;
      fit();
    }
    if (fast > 240 && scale < 1) {
      scale = Math.min(1, scale * 1.1);
      fast = 0;
      fit();
    }
  }
}
var filmed = false;
function video(why) {
  if (filmed) return;
  filmed = true;
  console.warn("film instead of live:", why);
  cancelAnimationFrame(raf);
  sound?.stopFilm?.(0.1);
  mode = "video";
  $("room").classList.remove("toy");
  $("room").classList.add("video");
  canvas.style.display = "none";
  $("px")?.remove();
  load.remove();
  for (const id of ["bFilm", "bPlay", "bSound", "knobs"]) $(id).hidden = true;
  $("why").hidden = false;
  const v = document.createElement("video");
  v.id = "film";
  v.src = "film.mp4";
  v.playsInline = true;
  v.controls = true;
  v.preload = "metadata";
  v.poster = "poster.webp";
  v.setAttribute("aria-label", "Eigenlicht, a film of 130 seconds");
  v.onerror = () => {
    v.remove();
    $("room").classList.remove("video");
    $("why").hidden = true;
    say({ title: 1, text: "This needs a browser with WebGPU: Safari 26, Chrome or Edge." });
  };
  stage.append(v);
}
try {
  sound = createSound({ base: "" });
} catch (e) {
  console.warn(e);
}
boot().then(() => {
  ui();
  window.__ready = true;
  raf = requestAnimationFrame(loop);
  if (mode === "wait") {
    $("px").style.opacity = 0;
    playFilm(1.9);
  }
}, (e) => {
  window.__err = String(e?.stack ?? e);
  video(e);
});
document.addEventListener("visibilitychange", () => {
  lock = null;
  if (mode === "film") {
    if (!document.hidden) awake(true);
    if (document.hidden) sound?.stopFilm?.(0.1);
    else {
      t0 = performance.now() - filmT * 1e3;
      if (soundOn) sound?.playFilm?.(filmT, hit());
    }
  }
});
