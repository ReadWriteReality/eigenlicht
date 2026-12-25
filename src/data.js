// data.js: unpack the two data files. Works the same in the browser and in Node.
const T = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array };
export const b64 = (s) => { if (typeof Buffer !== 'undefined') { const b = Buffer.from(s, 'base64'); return new Uint8Array(b.buffer, b.byteOffset, b.length); } const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
export async function gunzip(u8) { const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
export const half = (h) => { const s = (h & 0x8000) ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15); };
/** geo.json: byte planes of deltas -> typed arrays by name */
export async function openGeo(json) {
  const raw = await gunzip(b64(json.gz)), out = {}, tab = json.meta.streams;
  return { meta: json.meta, get(name) {
    if (out[name]) return out[name]; const { o, len, w, b, t } = tab[name], n = len / b, rows = n / w, a = new (T[t].BYTES_PER_ELEMENT === 1 ? Uint8Array : b === 2 ? Uint16Array : Uint32Array)(n);
    for (let c = 0; c < w; c++) { let acc = 0; const base = o + c * rows; // values lie column by column inside each byte plane
      for (let r = 0; r < rows; r++) { let v = 0; for (let k = 0; k < b; k++) v |= raw[base + r + k * n] << (8 * k); if (b === 4) { v >>>= 0; v = (v >>> 1) ^ -(v & 1); acc = (acc + v) | 0; } else acc = (acc + v) & (b === 2 ? 0xffff : 0xff); a[r * w + c] = acc; } }
    return (out[name] = new T[t](a.buffer)); } };
}
/** light.json: the transport matrix as (rows x 32 int8) and basis [key][rank][tent][6] */
export async function openLight(j) {
  const raw = await gunzip(b64(j.gz)), { rows, rank: R } = j, N = j.tents[0] * j.tents[1], K = j.keys, coef = new Int8Array(rows * R);
  for (let c = 0; c < R; c++) { let acc = 0; const o = c * rows; for (let r = 0; r < rows; r++) { acc = (acc + raw[o + r]) & 255; coef[r * R + c] = acc; } }
  let q = rows * R; const scale = new Float32Array(rows).fill(1); if (j.scaled) { let a = 0; for (let r = 0; r < rows; r++) { a = (a + raw[q + r] + (raw[q + rows + r] << 8)) & 65535; scale[r] = 2 ** (a / 2048 - 24); } q += 2 * rows; }   // every row has its own scale, so the dark ones keep their colour
  const h = new Uint16Array(raw.slice(q).buffer), basis = new Float32Array(K * R * N * 8);
  for (let i = 0, n = K * R * N; i < n; i++) for (let c = 0; c < 6; c++) basis[8 * i + c] = half(h[6 * i + c]);
  return { rows, rank: R, tents: N, keys: K, pools: j.pools, coef, scale, basis };
}
