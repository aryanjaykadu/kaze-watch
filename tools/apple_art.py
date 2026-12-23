"""Apple Watch can't open WebP, so this turns core/art into JPEG paintings and PNG characters for it.

  python tools/apple_art.py
"""
from pathlib import Path
from shutil import copyfile
from PIL import Image

root = Path(__file__).resolve().parent.parent; out = root/'Resources'/'art'; out.mkdir(parents=True, exist_ok=True)
for file in sorted((root/'core'/'art').glob('*.webp')):
    picture = Image.open(file)
    if file.stem.startswith('scene-'): picture.convert('RGB').save(out/f'{file.stem}.jpg', quality=86, optimize=True)
    else: picture.convert('RGBA').quantize(256, method=Image.Quantize.FASTOCTREE).save(out/f'{file.stem}.png', optimize=True)
copyfile(root/'core'/'art'/'art.json', out/'art.json')
print(len(list(out.iterdir())), 'files,', sum(f.stat().st_size for f in out.iterdir())//1024, 'KB')
