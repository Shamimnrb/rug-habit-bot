"""Split a ChatGPT sprite sheet into frames and align them to the first frame.
usage: python3 split.py <sheet image> <cols> <rows> <out dir> [ref box x0,y0,x1,y1 in frame px]
The reference box should cover a part of the drawing that does not move (e.g. the rug)."""
import sys, os, numpy as np
from PIL import Image

sheet, cols, rows, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
im = Image.open(sheet).convert('RGB'); a = np.asarray(im).astype(np.float32)
H, W = a.shape[:2]; fw, fh = W // cols, H // rows
M = 6  # trim the separator lines
frames = [a[r*fh+M:(r+1)*fh-M, c*fw+M:(c+1)*fw-M] for r in range(rows) for c in range(cols)]
h, w = frames[0].shape[:2]
box = [int(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 else [0, 0, w, h]

def gray(f):
    g = f.mean(axis=2); x0, y0, x1, y1 = box
    g = g[y0:y1, x0:x1]; return g - g.mean()

def shift(ref, f):
    # phase correlation: the translation that best lines f up with ref
    F = np.fft.fft2(ref) * np.conj(np.fft.fft2(f)); F /= np.abs(F) + 1e-6
    c = np.fft.ifft2(F).real; y, x = np.unravel_index(np.argmax(c), c.shape)
    if y > c.shape[0] // 2: y -= c.shape[0]
    if x > c.shape[1] // 2: x -= c.shape[1]
    return int(x), int(y)

os.makedirs(out, exist_ok=True)
ref = gray(frames[0]); paper = np.median(frames[0].reshape(-1, 3), axis=0)
for i, f in enumerate(frames):
    dx, dy = shift(ref, gray(f))
    g = np.empty_like(f); g[:] = paper
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    g[yd, xd] = f[ys, xs]
    Image.fromarray(g.clip(0, 255).astype(np.uint8)).save(f'{out}/f{i+1}.png')
    print(f'frame {i+1}: moved by ({dx}, {dy})')
