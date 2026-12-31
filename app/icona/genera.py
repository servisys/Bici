# Ricrea icone e schermate di avvio di iOS e Android partendo da icona.png (1024x1024).
from pathlib import Path
from PIL import Image, ImageDraw

qui = Path(__file__).resolve().parent
app = qui.parent
base = Image.open(qui / 'icona.png').convert('RGB')
CIELO = (188, 217, 238)

base.save(app / 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
for f in (app / 'android/app/src/main/res').glob('mipmap-*/ic_launcher*.png'):
    w = Image.open(f).width
    if 'foreground' in f.name:                       # icona adattiva: margine tutto intorno
        out = base.resize((w, w), Image.LANCZOS)
    else:
        out = base.resize((w, w), Image.LANCZOS).convert('RGBA')
        m = Image.new('L', (w * 4, w * 4), 0)
        d = ImageDraw.Draw(m)
        (d.ellipse if 'round' in f.name else lambda b, fill: d.rounded_rectangle(b, w * 0.8, fill))((0, 0, w * 4 - 1, w * 4 - 1), fill=255)
        out.putalpha(m.resize((w, w), Image.LANCZOS))
    out.save(f)

def avvio(f):
    w, h = Image.open(f).size
    lato = int(min(w, h) * 0.3)
    out = Image.new('RGB', (w, h), CIELO)
    m = Image.new('L', (lato * 4, lato * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, lato * 4 - 1, lato * 4 - 1), lato * 0.9, 255)
    out.paste(base.resize((lato, lato), Image.LANCZOS), ((w - lato) // 2, (h - lato) // 2), m.resize((lato, lato), Image.LANCZOS))
    out.save(f)

for f in (app / 'ios/App/App/Assets.xcassets/Splash.imageset').glob('*.png'):
    avvio(f)
for f in (app / 'android/app/src/main/res').glob('drawable*/splash.png'):
    avvio(f)
