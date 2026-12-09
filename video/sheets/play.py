"""Play aligned frames as a short vertical clip, held like hand animation, with a slow camera push.
usage: python3 play.py <frames dir> <out.mp4> <timing>   timing = "1:14,2:3,3:4,3>4:6,4:30" (frame:count, a>b:count = dissolve)"""
import sys, os, subprocess, numpy as np
from PIL import Image
d, out, timing = sys.argv[1], sys.argv[2], sys.argv[3]
fr = {int(f[1:-4]): np.asarray(Image.open(f'{d}/{f}').convert('RGB')).astype(np.float32) for f in os.listdir(d) if f.endswith('.png')}
paper = np.median(fr[1].reshape(-1, 3), axis=0)
seq = []
for part in timing.split(','):
    k, n = part.split(':'); n = int(n)
    if '>' in k:
        a, b = map(int, k.split('>'))
        seq += [fr[a] * (1 - (i + 1) / (n + 1)) + fr[b] * ((i + 1) / (n + 1)) for i in range(n)]
    else: seq += [fr[int(k)]] * n
W, H = 1080, 1920
tmp = out + '.d'; os.makedirs(tmp, exist_ok=True)
for i, f in enumerate(seq):
    z = 1.0 + 0.08 * i / max(1, len(seq) - 1)              # slow push in
    img = Image.fromarray(f.clip(0, 255).astype(np.uint8))
    s = W * z / img.width; img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    canvas = Image.new('RGB', (W, H), tuple(int(v) for v in paper))
    canvas.paste(img, ((W - img.width) // 2, (H - img.height) // 2))
    canvas.save(f'{tmp}/{i:04d}.png')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '24', '-i', f'{tmp}/%04d.png', '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], check=True)
print(out, len(seq) / 24, 's')
