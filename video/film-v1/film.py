"""Raj film, version 1: ChatGPT sprite sheets (character motion) + code (opening landscape,
rug growing day by day with gaps, camera, transitions).
usage: python3 -I film.py [out.mp4] [--stills t1,t2,...]"""
import sys, os, subprocess, numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SH = os.path.join(HERE, '..', 'sheets')
FPS, W, H = 24, 1080, 1920
PAPER = np.array([236, 231, 241], np.float32)
INK = np.array([47, 58, 122], np.float32)
CY = 0.46 * H                      # pictures sit a little above centre (room for text later)


def norm(im):
    """Bring a drawing's paper to the film's paper colour."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    p = np.percentile(a.reshape(-1, 3), 90, axis=0)
    a = a / p * PAPER
    h, w = a.shape[:2]; E = 28                          # feather the edges into the paper
    ry = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / E, 0, 1)
    rx = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / E, 0, 1)
    r = (ry[:, None] * rx[None, :])[..., None]
    a = PAPER + (a - PAPER) * r
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def frames(name):
    d = os.path.join(SH, name, 'frames')
    n = len([f for f in os.listdir(d) if f.endswith('.png')])
    return {i: norm(Image.open(f'{d}/f{i}.png')) for i in range(1, n + 1)}


def timing(fr, spec, size=None):
    """'1:8,1>2:4,2:6' -> list of images (frame:count, a>b:count = dissolve)."""
    out = []
    for part in spec.split(','):
        k, n = part.split(':'); n = int(n)
        if '>' in k:
            a, b = (fr[int(v)] for v in k.split('>'))
            if size: a, b = a.resize(size, Image.LANCZOS), b.resize(size, Image.LANCZOS)
            out += [Image.blend(a, b, (i + 1) / (n + 1)) for i in range(n)]
        else:
            im = fr[int(k)]
            out += [im.resize(size, Image.LANCZOS) if size else im] * n
    return out


def place(im, scale, cx, cy):
    """Draw im onto a paper canvas: scale = output px per source px, (cx, cy) = where its centre goes."""
    w, h = im.size
    inv = 1 / scale
    a, b, c = inv, 0, w / 2 - cx * inv
    d, e, f = 0, inv, h / 2 - cy * inv
    rgba = im.convert('RGBA')
    out = rgba.transform((W, H), Image.AFFINE, (a, b, c, d, e, f), Image.BICUBIC, fillcolor=(0, 0, 0, 0))
    o = np.asarray(out).astype(np.float32)
    al = o[..., 3:4] / 255
    return o[..., :3] * al + PAPER * (1 - al)


def ease(x):
    x = min(1, max(0, x)); return x * x * (3 - 2 * x)


class Shot:
    """A list of source images plus a camera: cam(u) -> (scale, cx, cy), u in 0..1."""
    def __init__(self, seq, cam, into='dip', overlap=12):
        self.seq, self.cam, self.into, self.overlap = seq, cam, into, overlap

    def __len__(self): return len(self.seq)

    def frame(self, i):
        item = self.seq[i]
        if callable(item): return item(i)
        s, cx, cy = self.cam(i / max(1, len(self.seq) - 1))
        return place(item, s, cx, cy)


def push(fit_w, z0=1.0, z1=1.06, ox=0, oy=0, src_w=None, fx=0.5, fy=0.5):
    """Slow push-in toward the point (fx, fy) of the picture (fractions of its size)."""
    def cam(u):
        z = z0 + (z1 - z0) * ease(u)
        s = fit_w / src_w * z
        cx = W / 2 + ox - (fx - 0.5) * src_w * (s - fit_w / src_w)
        cy = CY + oy - (fy - 0.5) * src_w * (s - fit_w / src_w)
        return s, cx, cy
    return cam


# ---------------------------------------------------------------- opening: landscape grows (weaver-test v2)
def read_v2(t0, t1):
    src = os.path.join(HERE, '..', 'weaver-test', 'out', 'weaver-test-v2.mp4')
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t0), '-t', str(t1 - t0), '-i', src,
                        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True)
    a = np.frombuffer(p.stdout, np.uint8).reshape(-1, H, W, 3)
    # v2 has a vignette; its first frame is blank paper, so use it to flatten the vignette
    from PIL import ImageFilter
    field = np.asarray(Image.fromarray(a[0]).resize((W // 8, H // 8)).filter(ImageFilter.GaussianBlur(4))
                       .resize((W, H), Image.BICUBIC)).astype(np.float32) + 0.5
    return [(f.astype(np.float32) / field * PAPER).clip(0, 255) for f in a]


def fit(dst, im, scales):
    """Find scale and centre that lay im over the same drawing in dst (frames at 1/4 res)."""
    q = 4
    g = dst.mean(axis=2)[::q, ::q]; g = g - g.mean()
    best = None
    for s in scales:
        p = place(im, s, W / 2, H / 2).mean(axis=2)[::q, ::q]; p = p - p.mean()
        F = np.fft.fft2(g) * np.conj(np.fft.fft2(p)); F /= np.abs(F) + 1e-6
        c = np.fft.ifft2(F).real; y, x = np.unravel_index(np.argmax(c), c.shape)
        if y > c.shape[0] // 2: y -= c.shape[0]
        if x > c.shape[1] // 2: x -= c.shape[1]
        if best is None or c.max() > best[0]: best = (c.max(), s, W / 2 + x * q, H / 2 + y * q)
    return best[1:]


# ---------------------------------------------------------------- the rug grows, one row a day, with gaps
def rug_shot(n_frames):
    src = norm(Image.open(os.path.join(HERE, '..', 'weaver-test', 'assets', 'rug-cut.webp')))
    S = src.size[0]
    top = int(0.66 * S)                                     # keep the loom, drop the hands and scissors
    img = np.asarray(src.crop((0, 0, S, top))).astype(np.float32)
    h, w = img.shape[:2]
    x0, x1 = int(0.212 * S), int(0.803 * S)                 # rug body
    y_top, y_bot = int(0.112 * S), int(0.622 * S)
    # an empty loom: paper with warp threads where the rug will be
    warp = img.copy()
    warp[y_top:y_bot, x0:x1] = PAPER
    for x in range(x0 + 4, x1 - 2, 9):
        warp[y_top:y_bot, x:x + 2] = PAPER * 0.45 + INK * 0.55
    ROWS = 36
    gaps = {6, 7, 13, 19, 20, 21, 28}                       # days she didn't weave
    rows_y = np.linspace(y_bot, y_top, ROWS + 1)
    cache = {}

    def at(day_f):
        # rug woven up to day_f (fractional); gap rows stay as bare warp
        out = warp.copy()
        for r in range(ROWS):
            k = min(1, max(0, day_f - r))
            if k <= 0: break
            if r in gaps: continue
            yb, yt = int(rows_y[r]), int(rows_y[r + 1])
            ym = int(yb - (yb - yt) * k)                    # the row fills upward as it's tied
            out[ym:yb, x0:x1] = img[ym:yb, x0:x1]
        return Image.fromarray(out.clip(0, 255).astype(np.uint8))

    fit_w = W * 1.02
    def make(i):
        u = i / (n_frames - 1)
        days = ROWS * ease(min(1, u / 0.85)) * 1.0
        key = round(days * 4) / 4
        if key not in cache: cache.clear(); cache[key] = at(key)
        s = fit_w / w * (1.0 + 0.05 * u)
        # the camera rises gently with the weaving
        y_now = rows_y[min(ROWS, int(days))]
        cy = CY + (h / 2 - (0.75 * h / 2 + 0.25 * y_now)) * s
        return place(cache[key], s, W / 2, cy)
    return Shot([make] * n_frames, None)


# ---------------------------------------------------------------- build the film
def build():
    shots = []
    v2 = read_v2(0, 8.6)
    shots.append(Shot([lambda i, f=f: f for f in v2], None))

    # 1. the weaver ties knots, the same drawing the landscape thread drew (matched in place)
    wv = frames('weaver')
    s, cx, cy = fit(v2[-1], wv[1], np.linspace(1.6, 2.4, 33))
    print('weaver fit', s, cx, cy)
    seq = timing(wv, '1:8,2:6,3:6,4:6,5:6,6:10,1:6,2:6,3:6,4:6,5:6,6:14')
    shots.append(Shot(seq, lambda u: (s * (1 + 0.07 * ease(u)), cx + 0.0 * u, cy + 60 * ease(u))),
                 )
    shots[-1].into, shots[-1].overlap = 'cross', 10

    # 2. close up: knot, the breeze in her hair, a blink, a smile
    ck, hr, fc, h2 = frames('closeknot'), frames('hair'), frames('face'), frames('hair2')
    side = ck[1].size
    seq = timing(ck, '1:8,2:6,3:6,4:6,5:6,6:12')
    seq += timing(hr, '1:4,1>2:4,2:6,2>3:4,3:8,3>4:4,4:6,4>1:4,1:4', side)
    seq += timing(h2, '1:6,2:6,3:3,4:8', side)
    seq += timing(fc, '1:10,2:2,3:4,2:2,1:12,1>4:6,4:30', side)
    shots.append(Shot(seq, push(W * 1.06, 1.0, 1.10, src_w=side[0], fx=0.55, fy=0.45)))

    # 3. her hands, one knot
    hd = frames('hands')
    seq = timing(hd, '1:10,2:7,3:7,4:7,5:7,6:22')
    shots.append(Shot(seq, push(W, 1.0, 1.08, src_w=hd[1].size[0], fx=0.5, fy=0.4)))

    # 4. a year passes: the rug grows a row a day, the gaps stay
    shots.append(rug_shot(8 * FPS))

    # 5. cut from the loom
    sc = frames('scissors')
    seq = timing(sc, '1:18,2:4,3:6,3>4:5,4:30')
    shots.append(Shot(seq, push(W, 1.0, 1.05, src_w=sc[1].size[0])))

    # 6. she holds it up
    hu = frames('holdrug')
    seq = timing(hu, '1:16,1>2:6,2:10,2>3:6,3:22,3>4:6,4:40')
    shots.append(Shot(seq, push(W, 1.0, 1.06, src_w=hu[1].size[0], fx=0.6, fy=0.5)))

    # 7. today: a person, a phone, a little ping
    ph = frames('phone')
    seq = timing(ph, '1:22,2:3,1:3,2:10,1:10,1>3:6,3:16,3>4:6,4:60')
    shots.append(Shot(seq, push(W, 1.0, 1.06, src_w=ph[1].size[0], fx=0.35, fy=0.45)))
    return shots


def render(shots, out, stills=None):
    paper = np.broadcast_to(PAPER, (H, W, 3))
    total = sum(len(s) for s in shots) - sum(s.overlap for s in shots[1:])
    print('frames', total, 'seconds', total / FPS)
    proc = None if stills else subprocess.Popen(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
         '-i', '-', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
        stdin=subprocess.PIPE)
    want = set(round(t * FPS) for t in stills or [])
    n = 0
    def emit(f):
        nonlocal n
        if n == total - 1 or n >= total - 18: f = f * (1 - ease((n - (total - 18)) / 17)) + paper * ease((n - (total - 18)) / 17) if n >= total - 18 else f
        if proc: proc.stdin.write(f.clip(0, 255).astype(np.uint8).tobytes())
        elif n in want: Image.fromarray(f.clip(0, 255).astype(np.uint8)).save(f'{out}-{n / FPS:05.2f}.png')
        n += 1
    tail = []
    for k, sh in enumerate(shots):
        nxt = shots[k + 1] if k + 1 < len(shots) else None
        ov_in = sh.overlap if k else 0
        ov_out = nxt.overlap if nxt else 0
        for i in range(len(sh)):
            needed = proc or any(n + d in want for d in range(1)) or i < ov_in or i >= len(sh) - ov_out
            if not needed and i >= ov_in:
                if i < len(sh) - ov_out: n += 1
                continue
            f = sh.frame(i)
            if i < ov_in:                                   # transition from the previous shot
                w = (i + 1) / (ov_in + 1); prev = tail[i]
                if sh.into == 'cross': f = prev * (1 - w) + f * w
                else: f = prev * (1 - ease(2 * w)) + paper * ease(2 * w) if w < 0.5 else paper * (1 - ease(2 * w - 1)) + f * ease(2 * w - 1)
                emit(f); continue
            if i >= len(sh) - ov_out:
                if i == len(sh) - ov_out: tail = []
                tail.append(f); continue
            emit(f)
    if proc: proc.stdin.close(); proc.wait(); print(out)


if __name__ == '__main__':
    args = sys.argv[1:]
    stills = None
    if '--stills' in args:
        i = args.index('--stills'); stills = [float(v) for v in args[i + 1].split(',')]; del args[i:i + 2]
    out = args[0] if args else os.path.join(HERE, 'out', 'raj-v1.mp4')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    render(build(), out, stills)
