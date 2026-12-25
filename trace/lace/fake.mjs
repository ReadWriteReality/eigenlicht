// a stand-in for the solver: three lamps side by side, light falling off as 1/r in flatland, with angular shafts as threads would throw them
export function fake(E, st) {
  const N = E.airN, half = (v) => { const f = new Float32Array([v]), x = new Uint32Array(f.buffer)[0]; let e = ((x >> 23) & 255) - 112, m = (x >> 13) & 1023; if (e <= 0) return 0; if (e > 30) return 0x7bff; return (e << 10) | m; };
  const [cx, cy, h] = st.win, k = [st.key[0], st.key[1]], d = new Uint16Array(N * N * 4), sub = st.sub ?? 0.11;
  const n1 = (a, s) => { const i = Math.floor(a), f = a - i, r = (i) => { const q = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return q - Math.floor(q); }; const u = f * f * (3 - 2 * f); return r(i) * (1 - u) + r(i + 1) * u; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const px = cx + ((x + .5) / N * 2 - 1) * h, py = cy - ((y + .5) / N * 2 - 1) * h;
    for (let c = 0; c < 3; c++) { const dx = px - k[0] - (c - 1) * sub * Math.max(1, h / 12), dy = py - k[1], r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) / 6.2831853 * 90 + 90; const sh = 0.25 + 0.75 * Math.pow(n1(a, 3) * 0.6 + n1(a * 2.7, 5) * 0.4, 1.5) * 1.6; d[4 * (y * N + x) + c] = half([1, .86, .72][c] * 6 / (r + 0.6) * Math.exp(-r / 160) * (r < 3 ? 1 : sh)); }
    d[4 * (y * N + x) + 3] = half(1); }
  E.dev.queue.writeTexture({ texture: E.fluence.gpu }, d, { bytesPerRow: N * 8 }, [N, N]);
}
