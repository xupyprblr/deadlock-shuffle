# Нарезка арта ивента: выбранные картинки raw/sel/<ключ>.png → public/img/events/under-the-apple/<ключ>.webp
# под размеры страницы, WebP q≈85 (ниже, если не влезает в лимит веса), и вписывает пути в public/js/events/under-the-apple.art.js.
# Запуск: python -I events/under-the-apple/art/cut.py [ключ ...]
# PICK — переопределить выбранную версию без копирования: {'place-1': 'raw/place-1-v2.png'}.
import os, re, sys
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
SEL = os.path.join(HERE, 'raw', 'sel')
OUT = os.path.join(ROOT, 'public', 'img', 'events', 'under-the-apple')
ART = os.path.join(ROOT, 'public', 'js', 'events', 'under-the-apple.art.js')

PICK = {}

# ключ → (ширина, высота, лимит КБ, якорь обрезки по x: 0 лево … 1 право)
def size_of(key):
    if key == 'hero': return (1920, 640, 180, .5)
    if key == 'hero-mobile': return (900, 900, 180, .5)
    if key == 'map': return (1200, 2400, 220, 1)
    if key.startswith('place-'): return (1200, 675, 120, .5)
    if key.startswith(('comic-', 'meet-', 'outro-')): return (1200, 900, 220, .5)  # плотные кадры: q50 даёт грязь, лимит поднят (журнал)
    if key.startswith('earnest'): return (512, 512, 25, .5)
    if key.startswith('side-'): return (600, 800, 120, .5)
    if key == 'spring': return (128, 128, 25, .5)
    if key.startswith(('crest-', 'family-', 'reward-')): return (256, 256, 25, .5)
    return None

def fit(im, w, h, ax):
    """масштаб с заполнением и обрезка под w×h"""
    k = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x = round((im.width - w) * ax); y = round((im.height - h) / 2)
    return im.crop((x, y, x + w, y + h))

def contain(im, w, h):
    """прозрачные: вписать целиком по альфе, с полем"""
    bb = im.getchannel('A').getbbox() or (0, 0, im.width, im.height)
    im = im.crop(bb)
    k = min(w * .92 / im.width, h * .92 / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    c = Image.new('RGBA', (w, h), (0, 0, 0, 0)); c.paste(im, ((w - im.width) // 2, (h - im.height) // 2), im)
    return c

def save(im, path, limit_kb):
    for q in (85, 80, 75, 72, 68, 65):
        im.save(path, 'WEBP', quality=q, method=6)
        if os.path.getsize(path) <= limit_kb * 1024: return q, os.path.getsize(path)
    # очень мелкая детализация (place-4): лёгкое размытие 0.4 px вместо q ниже 65 — на глаз не видно (журнал)
    soft = im.filter(ImageFilter.GaussianBlur(0.4))
    for q in (65, 60):
        soft.save(path, 'WEBP', quality=q, method=6)
        if os.path.getsize(path) <= limit_kb * 1024: return q, os.path.getsize(path)
    return q, os.path.getsize(path)

def main(keys):
    os.makedirs(OUT, exist_ok=True)
    art = open(ART, encoding='utf-8').read()
    done = []
    files = {f[:-4]: os.path.join(SEL, f) for f in os.listdir(SEL) if f.endswith('.png')}
    files.update({k: os.path.join(HERE, v) for k, v in PICK.items()})
    for key in sorted(files):
        if keys and key not in keys: continue
        spec = size_of(key)
        if not spec: continue  # бегун и прочие служебные листы на сайт не идут
        w, h, lim, ax = spec
        im = Image.open(files[key])
        transparent = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 250 and (w <= 512 and w == h)
        im = contain(im.convert('RGBA'), w, h) if transparent else fit(im.convert('RGB'), w, h, ax)
        q, sz = save(im, os.path.join(OUT, key + '.webp'), lim)
        art2 = re.sub(r"('" + re.escape(key) + r"'|\b" + re.escape(key) + r"\b): null", lambda m: f"{m.group(1)}: DIR + '{key}.webp'", art, count=1)
        if art2 == art and f"'{key}.webp'" not in art: print('!! нет ключа в art.js:', key)
        art = art2
        done.append(key); print(f'{key:24s} {w}x{h} q{q} {sz // 1024} KB' + (' > лимит' if sz > lim * 1024 else ''))
    open(ART, 'w', encoding='utf-8', newline='\n').write(art)
    print('нарезано:', len(done))

if __name__ == '__main__':
    main(set(sys.argv[1:]))
