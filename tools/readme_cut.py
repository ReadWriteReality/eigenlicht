"""readme_cut.py: the README's loops, cut from what tools/readme.mjs and tools/readme_title.mjs rendered. python3 tools/readme_cut.py <scene> [wide|tall] [--still] [--proof]
Crops, sets the words (Old Standard, as in the film), writes media/<scene>.avif (10 bit), media/<scene>_tall.avif for phones, media/<scene>.webp for browsers without AVIF, media/<scene>_still.webp for people who asked for less motion.
Needs numpy, pillow, opencv, an ffmpeg with SVT-AV1 and libwebp, and Old Standard TT installed. MASTER and MEDIA name other folders than work/readme and media."""
import os, sys, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.environ.get('MASTER', ROOT + '/work/readme'); OUT = os.environ.get('MEDIA', ROOT + '/media'); os.makedirs(OUT, exist_ok=True)
FONT = {k: subprocess.check_output(['fc-match', '-f', '%{file}', f'Old Standard TT:{v}']).decode() for k, v in {'italic': 'italic:weight=80', 'normal': 'roman:weight=80'}.items()}; CREAM = (0xef, 0xe4, 0xd6); EDGE = np.array((62, 60, 55), np.float32); GREY = (0xa9, 0x9c, 0x8c); FPS = 24
sat = lambda x: min(1., max(0., x)); ease = lambda a, b, t: (lambda q: q * q * (3 - 2 * q))(sat((t - a) / (b - a)))
def words(w, h, text, size, y, style='italic', fill=CREAM, lead=1.2):
    """one line or two, centred, as a strength 0..1 picture"""
    im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); f = ImageFont.truetype(FONT[style], size); ls = text.split('\n')
    for i, l in enumerate(ls): d.text((w / 2, y + (i - (len(ls) - 1) / 2) * size * lead), l, font=f, fill=255, anchor='mm')
    return np.asarray(im)
def paint(frame, mask, colour, k):
    ys = np.flatnonzero(mask.any(1)); a, b = ys[0], ys[-1] + 1; m = mask[a:b, :, None].astype(np.float32) * (k / 255.); frame[a:b] = np.clip(frame[a:b] * (1 - m) + np.array(colour, np.float32) * m + .5, 0, 255).astype(np.uint8)
def read(file, w, h):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE); o = []
    while (b := p.stdout.read(w * h * 3)): o.append(np.frombuffer(b, np.uint8).reshape(h, w, 3))
    return o
# ---- the film's own curve from light to screen (src/wgsl/lens_lib.wgsl), for the two scenes that are mixed as light
def curve(x):
    u = np.maximum(x * 2 - 1, 1e-4); hi = .5 + .5 * u / np.power(1 + np.power(u, 1.3), .76923); return np.where(x < .5, x, hi) * (1 - .3 * np.exp(x * -33)) * x / (x + .0012)
def candle(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; hi = np.maximum(r, np.maximum(g, b)); y = np.maximum(np.minimum(r, g) - b, 0); f = np.clip((y / (y + np.abs(r - g) + 1e-9) - .5) / .5, 0, 1); f = f * f * (3 - 2 * f); o = c.copy(); o[..., 1] = g - .5 * y * f * np.minimum(r, np.minimum(g, b)) / np.maximum(hi, 1e-9); return o
def tone(c):
    c = candle(c); q = c * c; n = np.maximum((q * c).sum(-1, keepdims=True) / np.maximum(q.sum(-1, keepdims=True), 1e-20), 1e-9); t = curve(n); pure = c.min(-1, keepdims=True) / np.maximum(c.max(-1, keepdims=True), 1e-9)
    w = .42 * (1 - np.exp(n * -.045)); w = w + (1 - np.exp(-.12 * n * np.sqrt(n)) - w) * np.power(np.maximum(pure, 1e-4), .75); return np.clip(c * (t / n) * (1 - w) + t * w, 0, 1)
_n = np.random.default_rng(1).random((512, 512, 3), np.float32)
def screen(c):
    v = tone(np.maximum(c, 0)); v = np.where(v < .0031308, 12.92 * v, 1.055 * np.power(np.maximum(v, 1e-6), 1 / 2.4) - .055); h, w = v.shape[:2]; return np.floor(v * 255 + np.tile(_n, (h // 512 + 1, w // 512 + 1, 1))[:h, :w] * (v > 0)).clip(0, 255).astype(np.uint8)
def master(name, w=1600, h=800, part=0):
    raw = f'/tmp/readme_{name}_{part}.rgb'; src = f'{SRC}/{name}_{part:03d}.mkv'
    if not os.path.exists(raw) or os.path.getmtime(raw) < os.path.getmtime(src): subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', raw])
    return np.memmap(raw, np.uint8, 'r').reshape(-1, h, w, 3)
def titled(frames, lines, tall, n):
    """picture above, words below. lines: [from, to, text] in seconds; a line may run over the seam of the loop"""
    w, h, bar, size, y = (800, 800, 150, 43, 72) if tall else (1600, 800, 100, 47, 44); ms = [(a, b, words(w, h + bar, t if tall else t.replace('\n', ' '), size, h + y)) for a, b, t in lines]; T = n / FPS
    for i, f in enumerate(frames):
        o = np.zeros((h + bar, w, 3), np.uint8); o[:h] = f[:, 400:1200] if tall else f
        for a, b, m in ms:
            k = max(ease(a, a + .35, i / FPS + s) * (1 - ease(b - .35, b, i / FPS + s)) for s in (-T, 0, T))
            if k > 0: paint(o, m, CREAM, k)
        yield o
# ---- the scenes
def walk(tall):
    m = master('walk'); n = len(m); L = [(-1.15, 1.5, 'This is the picture.'), (1.95, 5.2, 'That is what it lights.'), (6.0, 9.6, 'There is no other lamp\nin the room.')]; return n, 62, titled((m[i] for i in range(n)), L, tall, n)
def dot(f, k):
    """from afar the lamp is one pixel of 1600 and would be lost when the picture is shown smaller: a glow three pixels wide round it, while everything else is dark"""
    if k <= 0: return f
    a = f[200:600, 400:1200].sum(-1, dtype=np.int32); y, x = np.unravel_index(a.argmax(), a.shape); y += 200; x += 400; g = np.exp(-((np.mgrid[-16:17, -16:17] ** 2).sum(0)) / (2 * 2.6 ** 2))[..., None] + .10 * np.exp(-((np.mgrid[-16:17, -16:17] ** 2).sum(0)) / (2 * 6. ** 2))[..., None]
    o = f.copy(); w = o[y - 16:y + 17, x - 16:x + 17]; w[:] = (255 - (255 - w.astype(np.float32)) * (1 - np.clip(g * k * np.array([1, .97, .93]), 0, 1))).astype(np.uint8); return o
def one(tall):
    m, late = master('open'), master('open', part=228); n, x = 320, 16; at = lambda i: dot(m[i], 1 - ease(12, 30, i)) if i < 228 else late[i - 228]; seam = lambda i: at(i) if i < n - x else cross(at(i), at(0), ease(n - x - 1, n - 1, i))      # the hand goes dark and the pixel stays: the end is the beginning
    L = [(.15, 1.6, 'One pixel.'), (2.05, 4.6, 'White is three lamps,\nstanding close together.'), (4.95, 7.25, 'Every point of the glass\nlights every other point.'), (7.55, 8.95, 'A glove, lying flat.'), (9.2, 12.4, 'Give each point\none more number.')]; return n, 80, titled((seam(i) for i in range(n)), L, tall, n)
def closer(tall):
    m = master('closer'); n = len(m); L = [(.9, 2.7, 'Closer.'), (3.7, 7.7, 'There is no hand in here.')]; return n, 112, titled((m[i] for i in range(n)), L, tall, n)
def cross(a, b, k): return (a.astype(np.float32) * (1 - k) + b.astype(np.float32) * k + .5).astype(np.uint8)
def rule(tall):
    import cv2; w, h = 528, 660; pick = [0, 1, 2, 3] if tall else [0, 1, 2]; N = 31; P = [[np.fromfile(f'{SRC}/rule_{k}_{n:02d}.f32', np.float32).reshape(h, w, 3) for n in range(N)] for k in pick]
    apart = [max(np.abs(P[a][n] - P[b][n]).sum() / (P[a][n].sum() + P[b][n].sum()) for a in range(len(pick)) for b in range(a)) * 100 for n in range(N)]; print('share of the light that differs, %:', ' '.join(f'{x:.3g}' for x in apart))
    at = [2.0, 3.0, 3.85, 4.55, 5.1, 5.5, 5.8, 6.05]; at += [6.05 + .06 * (j + 1) for j in range(N - 1 - len(at))]; T = 9.0; n = int(T * FPS); W, H = (800, 1188) if tall else (1600, 816)
    pw, ph = (394, 492) if tall else (w, h); place = [(0, 0), (406, 0), (0, 504), (406, 504)] if tall else [(0, 2), (536, 2), (1072, 2)]; y0 = 1066 if tall else 710; size = 43 if tall else 47
    lines = [(words(W, H, t if tall else t.replace('\n', ' '), size, y0), a, b) for a, b, t in [(.3, 1.9, 'Four different first pixels.' if tall else 'Three different first pixels.'), (2.25, 5.3, 'Whatever the screen lights,\nthe screen shows.'), (5.85, 8.55, 'One photograph.')]]; small = {}
    def frames():
        for i in range(n):
            t = i / FPS; o = np.zeros((H, W, 3), np.uint8); p = sum(t >= a for a in at); fade = ease(0, .5, t) * (1 - ease(8.4, 8.95, t)); q = 1.
            if p: d = min(.45, (at[p] - at[p - 1]) if p < len(at) else .45); q = ease(at[p - 1], at[p - 1] + d, t)
            for k, (x, y) in enumerate(place):
                c = P[k][p] if q >= 1 or p == 0 else P[k][p - 1] * (1 - q) + P[k][p] * q; f = screen(c * fade); f = f if (pw, ph) == (w, h) else cv2.resize(f, (pw, ph), interpolation=cv2.INTER_AREA); o[y:y + ph, x:x + pw] = f; e = EDGE * fade; o[y:y + 2, x:x + pw] = o[y + ph - 2:y + ph, x:x + pw] = o[y:y + ph, x:x + 2] = o[y:y + ph, x + pw - 2:x + pw] = e      # each one is a pane of glass
            s = f'pass {p}, {apart[p]:.{0 if apart[p] >= 10 else 1 if apart[p] >= 1 else 2 if apart[p] >= .1 else 3}f} % different'
            if s not in small: small[s] = words(W, H, s, 29 if tall else 28, y0 + (88 if tall else 62), 'normal')
            if fade > 0: paint(o, small[s], GREY, fade)
            for m, a, b in lines:
                k = ease(a, a + .35, t) * (1 - ease(b - .35, b, t))
                if k > 0: paint(o, m, CREAM, k)
            yield o
    return n, 84, frames()
# ---- the title: one solve per place of the pixel, developed at 2048 and shrunk to 1600
RGB = np.array([[1, .060, .020], [.060, 1, .100], [.040, .135, 1]], np.float32)             # what our red, green and blue lamp look like (src/wgsl/thread_glass.wgsl)
def grade(l, z, power, top=3.): x = np.maximum(l, 0) * z; m = x.max(-1, keepdims=True) + 1e-7; y = np.power(m, power); y = y / np.sqrt(1 + y * y / top ** 2); return x * (y / m)
def bars(h, w, cx, cy, sp):
    """the three lamps of one pixel, as fs_lamp draws them: white-hot inside, their own colour towards the rim, a glow in the glass. light, cover, and the window they fill"""
    r = int(4 * sp) + 2; x0, y0 = int(cx) - r, int(cy) - r; y, x = np.mgrid[y0:y0 + 2 * r, x0:x0 + 2 * r].astype(np.float32) + .5; q = np.stack([x - cx, cy - y], -1); l = np.zeros((2 * r, 2 * r, 3), np.float32); a = np.zeros((2 * r, 2 * r, 1), np.float32); far = np.clip((np.maximum(np.abs(q[..., :1]) / (3.9 * sp), np.abs(q[..., 1:]) / (3.5 * sp)) - .45) / .55, 0, 1); fall = 1 - far * far * (3 - 2 * far)
    for k, core in enumerate(([1, .5, .22], [.62, 1, .44], [.4, .66, 1])):
        p = np.abs(q - np.array([(k - 1) * sp, 0], np.float32)); d = p - np.array([.29, .90], np.float32) * sp + .16 * sp; d = np.hypot(np.maximum(d[..., 0], 0), np.maximum(d[..., 1], 0)) + np.minimum(d.max(-1), 0) - .16 * sp; d = (d / sp)[..., None]; e = 1 / (1 + np.exp(np.clip(d / (.016 + .35 / sp), -30, 30)))
        ix = np.maximum(.29 - p[..., :1] / sp, 0); iy = np.maximum(.9 - p[..., 1:] / sp, 0); hot = (1 - np.exp(-11 * ix * iy / (ix + iy + 1e-3))) ** 2; l += e * (RGB[k] * 1.05 * (1 - hot) + np.array(core, np.float32) * 2.6 * hot) + (1 - e) * RGB[k] * (.62 * np.exp(-np.maximum(d, 0) * 13) + .05 * np.exp(-np.maximum(d, 0) * 2.6)) * fall; a = np.maximum(a, e)
    return l, a, (slice(y0, y0 + 2 * r), slice(x0, x0 + 2 * r))
def title_frame(n, last=96, size=(1600, 666)):
    import cv2; W = 2048; ink = np.fromfile(f'{SRC}/title_mask.u8', np.uint8).reshape(-1, W, 1) / np.float32(255); H = len(ink); L = np.fromfile(f'{SRC}/title_{n:03d}.rgb16f', np.float16).astype(np.float32); w = min((512, 1024, 2048), key=lambda v: abs(v * v * H / W * 3 - L.size)); L = L.reshape(-1, w, 3)
    if w != W: L = cv2.resize(L, (W, H), interpolation=cv2.INTER_CUBIC)
    L = np.maximum(L, 0) @ RGB; k = .74 * W / 4370; q = n / last; u = q * q * (3 - 2 * q); c = grade(L, AIR[0], AIR[1]) * AIR[2] * (1 - ink) + grade(L, .45, .60) * 1.35 * ink
    l, a, at = bars(H, W, (W - 4370 * k) / 2 + (822 + 2080 * u) * k, H / 2 + (237 - 632) * k, 38 * k); c[at] = c[at] * (1 - a) + l * 1.6
    return screen(cv2.resize(c, size, interpolation=cv2.INTER_AREA))
AIR = (.45, .74, .052)
def title(tall):
    way = [96] * 26 + list(range(95, 0, -1)) + [0] * 24 + list(range(1, 96)); n = len(way); keep = {}
    def frames():
        for i in way:
            if i not in keep: keep[i] = title_frame(i)
            yield keep[i][:, 180:1420] if tall else keep[i]
    return n, 0, frames()
# ---- files
def write(name, tall, scene):
    import itertools; n, still, frames = scene; roll = ROLL.get(name, 0); head = list(itertools.islice(frames, roll)); frames = itertools.chain(frames, head); still = (still - roll) % n      # where animations do not play by themselves, the first frame is all there is
    base = f'{OUT}/{name}'; first = next(frames); h, w = first.shape[:2]; raw = ['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-']; crf = CRF.get(name, 24)
    avif = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', *raw, '-vf', 'scale=out_color_matrix=bt709:out_range=full,format=yuv420p10le', '-c:v', 'libsvtav1', '-preset', '4', '-crf', str(crf), '-g', '600', '-color_range', 'pc', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-loop', '0', f'{base}{"_tall" if tall else ""}.avif'], stdin=subprocess.PIPE)
    webp = None if tall else subprocess.Popen(['ffmpeg', '-v', 'error', '-y', *raw, '-vf', f'scale=1200:-2:flags=area', '-c:v', 'libwebp_anim', '-quality', '66', '-compression_level', '5', '-preset', 'photo', '-loop', '0', f'{base}.webp'], stdin=subprocess.PIPE)
    for i, f in enumerate(itertools.chain([first], frames)):
        b = f.tobytes(); avif.stdin.write(b)
        if webp: webp.stdin.write(b)
        if i == still: Image.fromarray(f).save(f'{base}{"_tall" if tall else ""}_still.webp', quality=88, method=6)
    for p in (avif, webp):
        if p: p.stdin.close(); p.wait()
    for e in (['_tall.avif'] if tall else ['.avif', '.webp']) + [('_tall' if tall else '') + '_still.webp']: print(f'{name}{e}', round(os.path.getsize(base + e) / 1e6, 2), 'MB')
ROLL = {'one': 58, 'rule': 17, 'closer': 31}      # the frame each loop starts on
CRF = {'one': 30}      # quality of the AVIF, smaller is better; 24 unless named here (lace in full light is expensive)
if __name__ == '__main__':
    name = sys.argv[1]; kinds = [k for k in ('wide', 'tall') if k in sys.argv] or ['wide', 'tall']
    if '--proof' in sys.argv:      # a sheet of the cut instead of files
        for k in kinds:
            n, still, fr = globals()[name](k == 'tall'); fs = [f for i, f in enumerate(fr) if i % max(1, n // 20) == 0]; c = 4 if k == 'wide' else 7; h, w = fs[0].shape[:2]; W = 400 if k == 'wide' else 228; H = h * W // w; s = Image.new('RGB', (c * (W + 4), -(-len(fs) // c) * (H + 4)), (60, 60, 60))
            for i, f in enumerate(fs): s.paste(Image.fromarray(f).resize((W, H), Image.LANCZOS), (i % c * (W + 4), i // c * (H + 4)))
            s.save(f'/tmp/proof_{name}_{k}.png'); print(name, k, n, 'frames', s.size)
    else:
        for k in kinds: write(name, k == 'tall', globals()[name](k == 'tall'))
