"""Blender runs the rule by itself: look, average the picture over 12 x 15 tents, let that be the next lamp. Where does it end up?

second_opinion.py hands Blender OUR lamp and compares one look. That checks one turn of the loop, but the claim is about where the loop ends.
So here Blender starts from one lit patch in a corner and does not see our lamp until it has settled.

    npm ci && pip install bpy==5.3.1 opencv-python-headless      # Python 3.13
    python audit/own_loop.py                                     # the picture goes to audit/own_loop_0.png

    --pose 0,7       which of the 24 poses. The light table was made for the even ones; the odd ones lie in between
    --fault near     a planted fault, the screen stands 5 mm too near. The test has to fail
    --fault skin     another one, skin gives back 10 % less light. The test does NOT notice

What it can see, at pose 0 and in the worst colour: 4.6 % apart as it is. Caught: screen 5 mm too near 7.2, hand two poses on 7.3, picture mirrored 56.
Not caught: screen 5 mm too far 3.9, hand one pose on 5.7, darker skin 4.9. So it vouches for the light finding its way, not for millimetres or for the colours of materials.

The last line is JSON: how far apart the two settled lamps are, in % of their light, and two guards. Exit code 1 if a guard is false."""
import argparse, base64, contextlib, gzip, json, math, os, subprocess, sys, types
from pathlib import Path
import bpy, cv2, numpy as np

ROOT = Path(__file__).resolve().parents[1]; DATA = ROOT / 'audit/data'; TMP = DATA / 'blender'; TMP.mkdir(parents=True, exist_ok=True)
GX, GY, LIMIT = 12, 15, 6.0          # the lamp's tents; how far apart (%) the settled lamps may be. Measured at poses 0, 7, 12 and 13: 2.9 to 4.6. Another seed moves that by 0.1

# ---------- the hand, from data/geo.json (the original scene.bin is not in this repository)
J = json.load(open(ROOT / 'data/geo.json')); META = J['meta']; RAW = np.frombuffer(gzip.decompress(base64.b64decode(J['gz'])), np.uint8)
def stream(name):                    # src/data.js openGeo: byte planes of deltas, column by column
    s = META['streams'][name]; b, w = s['b'], s['w']; v = sum(p.astype(np.uint32) << 8 * k for k, p in enumerate(RAW[s['o']:s['o'] + s['len']].reshape(b, w, -1)))
    if b == 4: v = (v >> 1) ^ (0 - (v & 1))
    return np.cumsum(v, 1, dtype=np.uint32).T.astype(f'u{b}').view(s['t'])
unpack = lambda name, q: stream(name) / 65535. * np.array(q['size']) + np.array(q['lo'])
def pose(name, k):                   # mean + a few modes, as in src/wgsl/pose.wgsl
    p = META['pools'][name]; n = p['count']; P = unpack(name + '.m', p) + np.einsum('j,vjc->vc', p['w'][k], stream(name + '.b').reshape(n, -1, 3)); N = stream(name + '.nm') / 127. + np.einsum('j,vjc->vc', p['wn'][k], stream(name + '.nb').reshape(n, -1, 3))
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), None
def mesh(name):
    m = META['meshes'][name]; f = stream(name + '.i').reshape(-1, 3)
    if 'vid' in m: return dict(pool=m['pool'], vid=stream(name + '.v').ravel(), index=f, uv=unpack(name + '.uv', m['uv']))
    e = stream(name + '.n') / 127.; z = 1 - np.abs(e).sum(1); e = e - np.sign(e) * np.maximum(-z, 0)[:, None]; N = np.column_stack([e, z])      # octDecode, src/wgsl/lib/core.wgsl
    return dict(position=unpack(name + '.p', m['position']), normal=N / np.linalg.norm(N, axis=1, keepdims=True), index=f)
ring = lambda k: np.array(META['ring'][k]).reshape(4, 4).T

# ---------- the audit's own Blender scene. proto/loop_cycles.py stays as it was: it gets the hand from here and its one machine's folder is pointed at ours
def proto():
    src = (ROOT / 'audit/proto/loop_cycles.py').read_text(); here = '/home/claude/proto'; assert src.count(here) == 2, 'proto/loop_cycles.py has changed'
    d = types.ModuleType('decode'); d.pose, d.mesh, d.ring, d.D = pose, mesh, ring, ''; sys.modules['decode'] = d
    L = types.ModuleType('loop_cycles'); exec(compile(src.replace(here, TMP.as_posix()), 'loop_cycles.py', 'exec'), L.__dict__)
    for name, f in dict(dorsal='lace_dorsal_hq', palmar='lace_palmar_hq', ruffle='lace_ruffle', band='lace_band').items():      # where there is thread: the upper half of each map
        a = cv2.imread(str(ROOT / f'data/{f}.webp'), 0); a = a[:len(a) // 2]; cv2.imwrite(f'{L.OUT}{name}_2048.png', cv2.resize(a, (2048, a.shape[0] * 2048 // a.shape[1]), interpolation=cv2.INTER_AREA))
    return L
def scene(L, k, W, H, spp, fault):
    L.setup(key=k, z0=70. if fault == 'near' else 75., W=W, H=H, spp=spp); sc = bpy.context.scene; mat = lambda n: bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs
    screen = bpy.data.images.new('tents', GX, GY, alpha=False, float_buffer=True); screen.colorspace_settings.name = 'Non-Color'
    for n in bpy.data.materials['lamp'].node_tree.nodes:
        if n.type == 'TEX_IMAGE': n.image, n.interpolation, n.extension = screen, 'Linear', 'EXTEND'
    # from here on as in second_opinion.py: skin and nails as the light table was made
    a = np.array([.80, .50, .38]); s = mat('skin'); bpy.data.materials['skin'].node_tree.nodes['Principled BSDF'].subsurface_method = 'BURLEY'
    s['Subsurface Weight'].default_value, s['Subsurface Scale'].default_value, s['Specular IOR Level'].default_value, s['Roughness'].default_value = 1, .001, 0, 1
    s['Subsurface Radius'].default_value = tuple(4 * math.pi * (1.9 - a + 3.5 * (a - .8) ** 2) * [1.0, .42, .22]); mat('nail')['Subsurface Weight'].default_value = 0
    if fault == 'skin': s['Base Color'].default_value = (*(a * .9), 1)
    c = sc.cycles; c.use_denoising = c.use_adaptive_sampling = False; c.sample_clamp_indirect = c.blur_glossy = 0; c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces, c.pixel_filter_type = 6, 4, 16, 'BOX'
    sc.render.threads_mode = 'AUTO'; return sc, screen
@contextlib.contextmanager
def quiet():                         # Blender reports every frame on stdout; errors still come through on stderr
    sys.stdout.flush(); keep = os.dup(1); null = os.open(os.devnull, os.O_WRONLY); os.dup2(null, 1)
    try: yield
    finally: os.dup2(keep, 1); os.close(keep); os.close(null)
def look(sc, screen, lamp, seed):    # lamp: 180 x 3, first row on top -> the picture, linear, H x W x 3
    px = np.ones((GY, GX, 4), np.float32); px[..., :3] = lamp.reshape(GY, GX, 3)[::-1]; screen.pixels.foreach_set(px.ravel()); screen.update()
    f = TMP / 'look.exr'; f.unlink(missing_ok=True); sc.cycles.seed = seed; sc.render.filepath = str(f)
    with quiet(): bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(f), check_existing=False); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy(); bpy.data.images.remove(im); return a

# ---------- the rule, and the comparison
def hats(n, g): p = (np.arange(n) + .5) * g / n - .5; w = np.maximum(0, 1 - np.abs(p - np.arange(g)[:, None])); w[0, p < 0] = w[-1, p > g - 1] = 1; return w / w.sum(1, keepdims=True)
def tents(x): return np.einsum('ay,bx,yxc->abc', hats(x.shape[0], GY), hats(x.shape[1], GX), x.astype(float)).reshape(-1, 3)      # src/wgsl/reduce.wgsl
unit = lambda l: l / l.sum(0)        # the exposure only scales each colour, so only the shape of the lamp matters
apart = lambda a, b: 50 * np.abs(unit(a) - unit(b)).sum(0)
pct = lambda v: ' / '.join(f'{x:.1f}' for x in v)
def settle(L, k, turns, spp, seed, fault):
    sc, screen = scene(L, k, 216, 270, spp, fault); lamp = np.zeros((GX * GY, 3)); lamp[13 * GX + 1] = 1; seq = [lamp]      # one patch, low on the left
    for i in range(turns):
        x = look(sc, screen, 180 * unit(seq[-1]), seed + i); seq.append(unit(tents(x)))
        print(f'  turn {i + 1:2d}   the lamp moved by {pct(apart(*seq[-2:]))} %', flush=True)
    return unit(sum(seq[-3:])), apart(sum(seq[-6:-3]), sum(seq[-3:]))
def ours(k):                         # made anew every time, so that a lamp from older shaders cannot slip in
    f = [DATA / f'own_{k}_{x}.f32' for x in ('lamp', 'pic')]; [x.unlink(missing_ok=True) for x in f]; subprocess.run(['node', 'audit/own_loop.mjs', str(k)], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
    lamp = np.fromfile(f[0], np.float32).reshape(-1, 4)[:, :3].astype(float); return lamp[:180], lamp[180], np.fromfile(f[1], np.float32).reshape(540, 432, 4)[..., :3]
def pair(L, k, lamp, gain, a, seed): # ours left, Blender's own right; tone curve and measures as in compare.py
    b = look(*scene(L, k, 432, 540, 256, ''), lamp, seed); A, B = (x.reshape(135, 4, 108, 4, 3).mean((1, 3)) for x in (a, b)); m = B.max(2) > .02 * B.max()
    y = np.concatenate([a, b], 1) / gain * [1, .86, .72] * 1.5; y = np.clip(y / (1 + y) * 1.25, 0, 1); y = np.where(y <= .0031308, 12.92 * y, 1.055 * np.maximum(y, 1e-9) ** (1 / 2.4) - .055)
    cv2.imwrite(str(ROOT / f'audit/own_loop_{k}.png'), (y[..., ::-1] * 255 + .5).astype(np.uint8)); return [float(np.corrcoef(A[m][:, c], B[m][:, c])[0, 1]) for c in range(3)]

if __name__ == '__main__':
    o = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); o.add_argument('--pose', default='0'); o.add_argument('--fault', choices=['near', 'skin'], default='')
    o.add_argument('--turns', type=int, default=24); o.add_argument('--spp', type=int, default=64); o.add_argument('--seed', type=int, default=1); o = o.parse_args(); L, out, settled = proto(), {}, True
    for k in map(int, o.pose.split(',')):
        lamp, gain, pic = ours(k)    # first, because it fails within seconds if something is missing. Blender is not told
        print(f'pose {k}: Blender, alone' + (f', with a planted fault: {o.fault}' if o.fault else ''), flush=True); own, drift = settle(L, k, o.turns, o.spp, o.seed, o.fault); d = apart(own, lamp); settled &= bool(drift.max() < 1)
        print(f'pose {k}: Blender settled {pct(d)} % from our lamp (red / green / blue)', flush=True); out |= {f'pose {k} {c}': round(float(x), 2) for c, x in zip(('red', 'green', 'blue'), d)}
        if not o.fault: r = pair(L, k, unit(own) * lamp.sum(0), gain, pic, o.seed + 1000); print(f'pose {k}: the two photographs correlate at ' + ' / '.join(f'{x:.3f}' for x in r) + f' -> audit/own_loop_{k}.png', flush=True)
    out |= {'settled': settled, 'close enough': max(out.values()) < LIMIT}; print(json.dumps(out)); sys.exit(0 if out['settled'] and out['close enough'] else 1)
