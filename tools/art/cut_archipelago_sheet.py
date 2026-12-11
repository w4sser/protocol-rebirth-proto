"""Cut the painted archipelago texture sheet (ChatGPT, 2x2 with black gutters) into seamless game tiles.

Usage: python3 tools/art/cut_archipelago_sheet.py SHEET.png
Writes assets/env/surfaces/archipelago/{granite,meadow,path,forest}.jpg, mobile_atlas.png (LOW profile,
painted onto the old atlas's blob layout) and trail.png (painted path RGB + the old trail alpha).
Grade (Dec 2026, Robert): more green meadow; grey granite with moss and lichen rather than pink.
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
OUT = os.path.join(ROOT, 'assets/env/surfaces/archipelago/')
TERRAIN = os.path.join(ROOT, 'assets/env/terrain/')

def seamless(img, n=512):
    x = np.asarray(img.resize((n, n), Image.LANCZOS)).astype(np.float32)
    s = np.roll(np.roll(x, n // 2, 0), n // 2, 1)
    t = np.minimum(np.arange(n), n - 1 - np.arange(n)) / (n / 2)
    w1 = np.clip(t * 2.2, 0, 1); w = np.outer(w1, w1)[..., None]
    return x * w + s * (1 - w)

def soften(x, amount):
    # Calmer read at gameplay distance (Dec 2026, "too busy"): pull fine detail toward a blurred copy and
    # flatten local contrast, keeping the broad shapes of the painting.
    if amount <= 0: return x
    b = np.asarray(Image.fromarray(x.astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    mean = x.mean((0, 1), keepdims=True)
    y = x * (1 - amount) + b * amount
    return mean + (y - mean) * (1 - amount * 0.35)

def grade(x, sat=1.0, mul=(1, 1, 1), gain=1.0, soft=0.0):
    x = soften(x, soft)
    lum = (x * [0.299, 0.587, 0.114]).sum(2, keepdims=True)
    y = lum + (x - lum) * sat
    return np.clip(y * np.array(mul) * gain, 0, 255)

GRADES = {
    'granite': dict(sat=0.38, mul=(0.97, 1.0, 1.02), gain=1.08, soft=0.35),  # grey granite, lichen/moss stay readable
    'meadow': dict(sat=0.95, mul=(0.86, 1.06, 0.80), gain=1.04, soft=0.55),  # greener, calmer flowers
    'path': dict(sat=0.9, mul=(1.0, 1.0, 0.98), gain=1.0, soft=0.45),
    'forest': dict(sat=0.95, mul=(0.9, 1.05, 0.88), gain=1.0, soft=0.5),
}

def main(sheet):
    src = Image.open(sheet).convert('RGB')
    a = np.asarray(src).astype(np.float32); h, w, _ = a.shape; lum = a.mean(2)
    gx = w // 2 - 60 + int(np.argmin(lum[:, w // 2 - 60:w // 2 + 60].mean(0)))
    gy = h // 2 - 60 + int(np.argmin(lum[h // 2 - 60:h // 2 + 60, :].mean(1)))
    m = 14
    quads = {'granite': (m, m, gx - m, gy - m), 'meadow': (gx + m, m, w - m, gy - m),
             'path': (m, gy + m, gx - m, h - m), 'forest': (gx + m, gy + m, w - m, h - m)}
    tiles = {}
    for k, box in quads.items():
        t = grade(seamless(src.crop(box)), **GRADES[k]).astype(np.uint8)
        tiles[k] = Image.fromarray(t); tiles[k].save(OUT + k + '.jpg', quality=88)
    o = np.asarray(Image.open(TERRAIN + 'ground_mobile_nature_atlas.png').convert('RGB')).astype(np.float32)
    n = o.shape[0]; base = np.median(o.reshape(-1, 3), 0)
    mask = np.clip((np.linalg.norm(o - base, axis=2) - 10) / 30, 0, 1)[..., None]
    tile = lambda k: np.tile(np.asarray(tiles[k].resize((128, 128), Image.LANCZOS)).astype(np.float32), (n // 128, n // 128, 1))
    r, g, b = o[..., 0], o[..., 1], o[..., 2]
    grey = ((b > g - 5) & (b > r)).astype(np.float32)[..., None]
    brown = ((r > g + 10) & (r > b + 20)).astype(np.float32)[..., None]
    tan = ((r > g - 8) & (r > b + 25)).astype(np.float32)[..., None] * (1 - brown)
    light = np.clip(1 - grey - brown - tan, 0, 1)
    blob = tile('granite') * grey + tile('path') * (brown + tan) + tile('forest') * light
    Image.fromarray(np.clip(tile('meadow') * (1 - mask) + blob * mask, 0, 255).astype(np.uint8)).save(OUT + 'mobile_atlas.png')
    old = Image.open(TERRAIN + 'ground_trail_albedo.png').convert('RGBA')
    p = np.asarray(tiles['path'].resize(old.size, Image.LANCZOS))
    Image.fromarray(np.dstack([p, np.asarray(old)[..., 3]]).astype(np.uint8), 'RGBA').save(OUT + 'trail.png')

if __name__ == '__main__':
    main(sys.argv[1])
