#!/usr/bin/env python3
"""Fianco sud-est del corpo giallo del Duomo: nelle foto è coperto da alberi e auto,
quindi si ripete un modulo pulito del fianco su via Vittorio Veneto (stesso corpo).

Uso: python3 -I tools/facciate/duomo-fianco-se.py
"""
from PIL import Image

base = Image.open('assets/facciate/duomo-fianco.jpg').convert('RGB')
x0, x1 = 360, 553                        # un interasse attorno alla finestra centrale
modulo = Image.new('RGB', (x1 - x0, 440))
modulo.paste(base.crop((x0, 0, x1, 252)), (0, 0))
intonaco = base.crop((x0, 196, x1, 228))
for y in range(252, 440, 32):            # muro liscio fino a terra, a fasce riflesse
    modulo.paste(intonaco if (y // 32) % 2 else intonaco.transpose(Image.FLIP_TOP_BOTTOM), (0, y))
modulo.paste(base.crop((x0 + 55, 84, x1 - 55, 196)), (55, 262))   # seconda fila di finestre
out = Image.new('RGB', (modulo.width * 8, 440))
for i in range(8):
    out.paste(modulo, (i * modulo.width, 0))
out.save('assets/facciate/duomo-fianco-se.jpg', quality=85)
