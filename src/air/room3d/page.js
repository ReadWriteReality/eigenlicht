// page.js: canvas, finger, buttons, clock.
import { createRoom } from './room.js'; import { createSolver3D } from '../solver3d.js';
const $ = (id) => document.getElementById(id), canvas = $('gl'), stage = $('stage'), say = (t) => { $('out').textContent = t; };
const text = async (u) => { const r = await fetch(new URL(u, import.meta.url)); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.text(); };
const DIRS = [2, 4, 8, 16, 32], GRIDS = [32, 64, 128], FANS = { 2: 16, 4: 16, 8: 8, 16: 8, 32: 4 };
const FRAME = 10, HANG = 1200;                                             // ms of light per frame: what to aim for, what never to ask of a graphics processor
const TOUR = [[13, 17], [46, 15], [50, 44], [38, 50], [16, 47], [38, 44], [50, 22]], anyway = location.hash === '#anyway';
const set = { N: 32, angles: 8, turn: true };
let dev, ctx, code, room, name = '', clock = null, auto = !matchMedia('(prefers-reduced-motion: reduce)').matches, busy = true, dead = false, down = false, tour = 0, ms = 0;
let each = 1; const cost = (N, angles) => angles * each * (N / 64) ** 3.3;       // each: ms per direction at 64^3

function still(why) { dead = busy = true; canvas.hidden = true; $('still').hidden = false; for (const e of document.querySelectorAll('fieldset,.check,button,#drag')) e.hidden = true; for (const a of ['tabindex', 'role', 'aria-label']) stage.removeAttribute(a); stage.style.cursor = 'default'; say(why); }
const gone = () => { if (!dead) still('This is a still picture: the graphics processor gave up.'); };
function show() {
  for (const v of DIRS) { const r = $(`dirs${v}`); r.checked = v === set.angles; r.disabled = !anyway && v !== set.angles && cost(set.N, v) > HANG; }
  for (const v of GRIDS) { const r = $(`grid${v}`); r.checked = v === set.N; r.disabled = !anyway && v !== set.N && cost(v, set.angles) > HANG; }
}
function choose(id, list, pick) { $(id).innerHTML = list.map(([v, t]) => `<label><input type="radio" name="${id}" id="${id}${v}" value="${v}">${t}</label>`).join(''); $(id).onchange = (e) => { pick(+e.target.value); use(); }; }
let works = null;                                                          // the last choice that did
async function use() {
  if (dead) return; ms = 0; show(); try { await room.use({ N: set.N, angles: set.angles, fans: set.turn ? FANS[set.angles] : 1 }); works = { ...set }; } catch (e) { if (dead) return; if (!works) throw e; say(`${set.angles} directions at ${set.N}³ did not work here: ${e.message.slice(0, 200)}`); told = performance.now() + 4000; Object.assign(set, works); show(); }
}

async function boot() {
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) return still('This is a still picture. Live, it needs a browser with WebGPU.');
  const stamps = ad.features.has('timestamp-query'); name = [ad.info?.vendor, ad.info?.architecture].filter(Boolean).join(' '); dev = await ad.requestDevice({ requiredFeatures: stamps ? ['timestamp-query'] : [] });
  dev.lost.then(gone); dev.addEventListener('uncapturederror', (e) => { console.error(e.error.message); window.__err = e.error.message; if (!dead) still(`This is a still picture. WebGPU here says: ${e.error.message.slice(0, 240)}`); });
  let wgsl; [code, wgsl] = await Promise.all([text('../rhrc3d.wgsl'), text('room.wgsl')]);
  // how fast is it? The small room first: a slow device must not hang on the large one
  let small = await time(32, 1, 1); if (small > 150 && !anyway) return dead || still('This is a still picture: this graphics processor is too slow to run it live.');
  if (small < 150) small = await time(32, 4, 4); each = small * 10; if (small < 1.5) each = await time(64, 4, 3); if (dead) return;
  const most = (e) => [16, 8, 4, 2].find((n) => n * e < FRAME) ?? 2; if (most(each) >= 8) Object.assign(set, { N: 64, angles: most(each) }); else Object.assign(set, { N: 32, angles: most(small) });
  const format = navigator.gpu.getPreferredCanvasFormat(); ctx = canvas.getContext('webgpu'); ctx.configure({ device: dev, format, alphaMode: 'opaque' }); room = await createRoom(dev, format, { code, wgsl });
  if (stamps) clock = { set: dev.createQuerySet({ type: 'timestamp', count: 2 }), out: dev.createBuffer({ size: 16, usage: 0x200 | 4 }), read: dev.createBuffer({ size: 16, usage: 1 | 8 }), free: true };
  choose('dirs', DIRS.map((v) => [v, v]), (v) => { set.angles = v; }); choose('grid', GRIDS.map((v) => [v, `${v}³`]), (v) => { set.N = v; });
  $('turn').onchange = (e) => { set.turn = e.target.checked; use(); }; $('cut').onchange = (e) => { room.cut = e.target.checked ? 0.8 : 0; }; $('measure').onclick = measure;
  await use(); if (dead) return; busy = false; requestAnimationFrame(loop);
}
/** milliseconds per direction, everything waited for. n: how often; left out, about half a second's worth */
async function time(N, angles, n) {
  const a = createSolver3D(dev, { code, N, angles }); await a.ready;
  const go = async (k) => { const t = performance.now(); for (let i = 0; i < k; i++) { const e = dev.createCommandEncoder(); a.encode(e); dev.queue.submit([e.finish()]); } await dev.queue.onSubmittedWorkDone(); return (performance.now() - t) / k / angles; };
  await go(1); const t = await go(n ?? Math.max(2, Math.min(60, Math.round(500 / Math.max(await go(1), 0.05) / angles)))); a.destroy(); return t;
}
async function measure() {
  const b = $('measure'), list = $('times'), row = (k, v) => { const [t, d] = ['dt', 'dd'].map((n) => list.appendChild(document.createElement(n))); t.textContent = k; d.textContent = v; };
  b.disabled = busy = true; list.replaceChildren(); if (name) row('Graphics', name);
  for (const N of GRIDS) { const angles = N === 128 ? 2 : 4; if (cost(N, angles) > HANG) { row(`${N}³`, 'too slow to try'); continue; } say(`Measuring ${N}³…`); const t = await time(N, angles); if (dead) return; row(`${N}³, one direction`, `${t.toFixed(t < 1 ? 2 : 1)} ms`); if (N === 64) each = t; }
  b.disabled = busy = false; show();
}

let last = 0, told = 0, flying = 0; const pace = [];
function loop(now) {
  if (dead) return; requestAnimationFrame(loop); if (document.hidden || busy) { last = now; pace.length = 0; return; }
  if (flying > 1) return;                                                  // never queue more than the graphics processor can finish, or the lantern lags behind the finger
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; pace.push(now); while (pace.length > 3 && now - pace[0] > 1500) pace.shift();
  const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1, s = Math.min(1600, Math.round(r.width * Math.min(dpr, 2.5))); if (s > 0 && canvas.width !== s) canvas.width = canvas.height = s;
  room.lamp.pace = auto ? 13 : 62; if (auto && !room.lamp.path.length) room.goTo(TOUR[(tour = (tour + 1) % TOUR.length)]);
  const e = dev.createCommandEncoder(), k = clock?.free ? clock : null, a = room.air;
  room.step(e, ctx.getCurrentTexture().createView(), canvas.width, canvas.height, dt, { fine: dpr < 2 ? 2 : 1, pass: k ? { timestampWrites: { querySet: k.set, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {} });
  if (k) { e.resolveQuerySet(k.set, 0, 2, k.out, 0); e.copyBufferToBuffer(k.out, 0, k.read, 0, 16); }
  dev.queue.submit([e.finish()]); flying++; dev.queue.onSubmittedWorkDone().then(() => { flying--; }, gone);
  if (k) { k.free = false; k.read.mapAsync(1).then(() => { const [x, y] = new BigUint64Array(k.read.getMappedRange()), t = Number(y - x) / 1e6; k.read.unmap(); k.free = true; if (a === room.air && t > 0 && t < 1e5) ms = ms ? ms * 0.9 + t * 0.1 : t; }, () => {}); }
  if (now - told > 500 && pace.length > 2) { told = now; const f = (1000 * (pace.length - 1)) / (now - pace[0]); say(`${a.angles} directions at ${a.N}³: ${ms ? `light in ${ms.toFixed(ms < 10 ? 1 : 0)} ms, ` : ''}${f.toFixed(f < 10 ? 1 : 0)} frames a second, ${Math.round(a.bytes / 1e6)} MB`); }
}

function drag(e) { auto = false; const r = stage.getBoundingClientRect(), k = 67 / r.width; room?.goTo([32 + (e.clientX - r.left - r.width / 2) * k, 32 - (e.clientY - (e.pointerType === 'touch' ? 34 : 0) - r.top - r.height / 2) * k]); }
stage.addEventListener('pointerdown', (e) => { e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch {} down = true; drag(e); }); stage.addEventListener('pointermove', (e) => { if (down) drag(e); });
for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => { down = false; });
stage.addEventListener('keydown', (e) => {
  const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (!d || !room) return; e.preventDefault(); auto = false; const p = room.lamp.path.at(-1) ?? room.lamp.at;
  room.goTo(d.map((v, i) => p[i] + (Math.abs(p[i] - 32) < 8 && Math.sign(32 - p[i]) === Math.sign(v) ? 3 * v : v)));       // next to a wall or floor, a larger step carries it across
});
boot().catch((e) => { console.error(e); if (!dead) still(`This is a still picture. ${String(e.message ?? e).slice(0, 240)}`); });
