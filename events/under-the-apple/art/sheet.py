# Склейка превью для быстрой проверки: python -I sheet.py out.png file1.png file2.png ...  (по 3 в ряд, подписи — имена)
import sys, os
from PIL import Image, ImageDraw
out, files = sys.argv[1], sys.argv[2:]
W, COLS = 560, 3
tiles = []
for f in files:
    im = Image.open(f).convert('RGBA')
    bg = Image.new('RGBA', im.size, (60, 56, 54, 255)); bg.alpha_composite(im); im = bg.convert('RGB')
    im.thumbnail((W, W * 3 // 4 if im.width >= im.height else W))
    t = Image.new('RGB', (W, im.height + 22), (16, 14, 14)); t.paste(im, ((W - im.width) // 2, 0))
    ImageDraw.Draw(t).text((6, im.height + 4), os.path.basename(f), fill=(247, 233, 213))
    tiles.append(t)
rows = [tiles[i:i + COLS] for i in range(0, len(tiles), COLS)]
H = sum(max(t.height for t in r) for r in rows)
sheet = Image.new('RGB', (W * COLS, H), (16, 14, 14)); y = 0
for r in rows:
    for i, t in enumerate(r): sheet.paste(t, (i * W, y))
    y += max(t.height for t in r)
sheet.save(out)
