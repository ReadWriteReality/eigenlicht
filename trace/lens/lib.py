"""lib.py: read what dump.mjs wrote; display-linear = scene / gain * white * exposure"""
import numpy as np, json
W = np.array([1, .86, .72]); ROOT = '/home/claude/eigen/work/lens/'
def load(tag, exposure=.92):
    j = json.load(open(ROOT + tag + '.json')); w, h = j['w'], j['h']
    c = np.fromfile(ROOT + tag + '.rgba.f32', 'f4').reshape(h, w, 4); a = np.fromfile(ROOT + tag + '.aux.f32', 'f4').reshape(h, w, 2); p = np.fromfile(ROOT + tag + '.pic0.f32', 'f4').reshape(540, 432, 4)
    g = np.array(j['gain']); return dict(j=j, d=c[..., :3] / g * W * exposure, a=c[..., 3], z=a[..., 0], skin=a[..., 1], p=p[..., :3] / g * W * exposure)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x < .0031308, 12.92 * x, 1.055 * x ** (1 / 2.4) - .055)
def lin(x): return np.where(x < .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def lum(c): return c @ np.array([.2126, .7152, .0722])
