# Persone realistiche per traffico e pedoni, dagli avatar Microsoft Rocketbox (licenza MIT).
#   python3 build.py <cartella del repo microsoft/Microsoft-Rocketbox> <repo del gioco>
# Serve: pip install bpy pillow numpy. Per ogni persona scrive assets/persone/<nome>.webp (una sola
# immagine: corpo, testa, capelli) e <nome>.bin (maglia vicina e lontana, ossa ridotte, pose già
# calcolate di fermo, passo, corsa, braccia in alto e pedalata).
import sys, os, json, math, glob, struct
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
import bpy
from mathutils import Vector, Matrix

RB, GIOCO = sys.argv[1], sys.argv[2]
FUORI = os.path.join(GIOCO, 'assets/persone')
PERSONE = ['Male_Adult_02', 'Female_Adult_04', 'Male_Adult_07', 'Female_Adult_07', 'Male_Adult_04', 'Female_Adult_09',
           'Male_Adult_12', 'Female_Adult_14', 'Male_Adult_03', 'Male_Adult_05']
OSSA = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {n}' for s in 'LR' for n in
        ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
PADRE = {'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for s in 'LR':
    PADRE.update({f'{s} Clavicle': 'Neck', f'{s} UpperArm': f'{s} Clavicle', f'{s} Forearm': f'{s} UpperArm', f'{s} Hand': f'{s} Forearm',
                  f'{s} Thigh': 'Pelvis', f'{s} Calf': f'{s} Thigh', f'{s} Foot': f'{s} Calf', f'{s} Toe0': f'{s} Foot'})
ORDINE = ['Pelvis']
while len(ORDINE) < len(OSSA):
    ORDINE += [o for o in OSSA if o not in ORDINE and PADRE[o] in ORDINE]
nome_osso = lambda n: n.split(' ', 1)[1] if n.startswith('Bip01 ') else n

def rigida(m):
    loc, rot, _ = m.decompose()
    return rot.to_matrix(), loc

def scheletro_riposo(arm):
    R, P = {}, {}
    for b in arm.data.bones:
        n = nome_osso(b.name)
        if n in OSSA:
            R[n], P[n] = rigida(arm.matrix_world @ b.matrix_local)
    return R, P

# la direzione in cui guarda uno scheletro (dal piede alla punta)
def davanti(P):
    v = (P['L Toe0'] - P['L Foot']) + (P['R Toe0'] - P['R Foot'])
    return math.atan2(v.y, v.x)

# ---- le animazioni: per ogni fotogramma, rotazione nel mondo di ogni osso e posizione del bacino
def leggi_anim(percorso):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=percorso)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    a0, a1 = (int(round(v)) for v in arm.animation_data.action.frame_range)
    fot = []
    for f in range(a0, a1 + 1):
        bpy.context.scene.frame_set(f)
        R, P = {}, {}
        for pb in arm.pose.bones:
            n = nome_osso(pb.name)
            if n in OSSA:
                R[n], P[n] = rigida(arm.matrix_world @ pb.matrix)
        fot.append((R, P))
    return fot

def mescola(a, b, t):
    (Ra, Pa), (Rb, Pb) = a, b
    return ({n: Ra[n].to_quaternion().slerp(Rb[n].to_quaternion(), t).to_matrix() for n in OSSA},
            {n: Pa[n].lerp(Pb[n], t) for n in OSSA})

def a_tempo(fot, x):
    i = max(0, min(len(fot) - 2, int(x)))
    return mescola(fot[i], fot[i + 1], x - i)

def ciclo(fot, n):
    a, b = 0, len(fot) - 1                              # i filmati di passo e corsa sono cicli esatti
    out = [a_tempo(fot, a + (b - a) * k / n) for k in range(n)]
    # via l'avanzamento: il bacino resta sopra l'origine
    v = a_tempo(fot, b)[1]['Pelvis'] - a_tempo(fot, a)[1]['Pelvis']
    inizio = a_tempo(fot, a)[1]['Pelvis']
    deriva = [inizio + v * (k / n) for k in range(n)]
    return out, deriva, math.hypot(v.x, v.y)

def fermo(fot, n, secondi=6.0):
    lungo = min(len(fot) - 1, int(secondi * 30))
    out = [a_tempo(fot, lungo * k / n) for k in range(n)]
    for k in range(n - n // 5, n):                       # la fine torna all'inizio
        t = (k - (n - n // 5) + 1) / (n // 5 + 1)
        out[k] = mescola(out[k], out[0], t)
    return out, [out[k][1]['Pelvis'] * 1 for k in range(n)]

# ---- la maglia
def carica_persona(nome):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f'{RB}/Assets/Avatars/Adults/{nome}/Export/{nome}.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    maglia = next(o for o in bpy.data.objects if o.type == 'MESH')
    return arm, maglia

def quadro(mat):   # dove sta ogni materiale nell'immagine unica: (u0, v0 dall'alto, larghezza, altezza)
    n = mat.name.lower()
    if 'opacity' in n: return (0.5, 0.5, 0.5, 0.5)
    if 'head' in n: return (0.5, 0.0, 0.5, 0.5)
    return (0.0, 0.0, 0.5, 1.0)

# la pelle degli originali sotto il sole caldo del gioco diventa arancione: meno colore, un filo più fredda
def correggi(im, colore, rosso=1.0, chiaro=1.0):
    a = im.getchannel('A')
    rgb = ImageEnhance.Color(im.convert('RGB')).enhance(colore)
    x = np.asarray(rgb, dtype=np.float32) / 255
    x = np.clip(np.power(x, chiaro) * np.array([rosso, 1.0, 2 - rosso], np.float32), 0, 1)
    out = Image.fromarray(np.round(x * 255).astype(np.uint8)).convert('RGBA')
    out.putalpha(a)
    return out

def immagine(nome):
    d = f'{RB}/Assets/Avatars/Adults/{nome}/Textures'
    trova = lambda k: glob.glob(f'{d}/*_{k}.tga')
    prendi = lambda k: Image.open(trova(k)[0]).convert('RGBA')
    corpo = correggi(prendi('body_color'), 0.86, 0.985, 0.94)
    testa = correggi(prendi('head_color'), 0.78, 0.975, 0.93)
    capelli = prendi('opacity_color') if trova('opacity_color') else None      # chi è calvo non ce l'ha
    if capelli:
        # il colore dei punti trasparenti (spesso chiaro) sbava sui bordi: si usa quello dei capelli
        x = np.array(capelli)
        pieni = x[..., 3] > 128
        x[x[..., 3] < 40, :3] = x[pieni, :3].mean(axis=0).astype(np.uint8)
        capelli = Image.fromarray(x)
    def unisci(S, corpo, testa, capelli, sfondo):
        out = Image.new('RGBA', (S, S), sfondo)
        out.paste(corpo.resize((S // 2, S), Image.LANCZOS), (0, 0))
        out.paste(testa.resize((S // 2, S // 2), Image.LANCZOS), (S // 2, 0))
        if capelli:
            # colore e trasparenza ridotti a parte: insieme, i punti trasparenti diventano neri
            c = capelli.convert('RGB').resize((S // 2, S // 2), Image.LANCZOS)
            c.putalpha(capelli.getchannel('A').resize((S // 2, S // 2), Image.LANCZOS))
            out.paste(c, (S // 2, S // 2))
        return out
    opaco = lambda im: (im.putalpha(255), im)[1]
    opaco(corpo); opaco(testa)
    corpo.putalpha(stoffa(corpo, testa))
    # rilievo nei tre colori, lucentezza nella trasparenza (mai sotto metà, così il rilievo non si perde)
    def rilievo(k):
        n = Image.open(trova(f'{k}_normal')[0]).convert('RGB')
        sp = Image.open(trova(f'{k}_specular')[0]).convert('L').resize(n.size, Image.LANCZOS)
        n.putalpha(sp.point(lambda v: 128 + v // 2))
        return n
    nc, nt, piatto = rilievo('body'), rilievo('head'), Image.new('RGBA', (8, 8), (128, 128, 255, 128))
    for coda, S in (('', 1024), ('-p', 2048)):          # -p: il personaggio di chi gioca, visto da vicino
        unisci(S, corpo, testa, capelli, (0, 0, 0, 255)).save(f'{FUORI}/{nome.lower()}{coda}.webp', quality=86, method=4, exact=True)
        M = S // 2
        r = unisci(M, nc, nt, None, (128, 128, 255, 150))
        r.paste(piatto.resize((M // 2, M // 2)), (M // 2, M // 2))
        r.save(f'{FUORI}/{nome.lower()}{coda}-r.webp', quality=82, alpha_quality=80, method=4, exact=True)

# dove c'è stoffa (e non pelle) la folla può cambiare colore: si segna nella trasparenza del corpo
# (255 pelle, 200 stoffa; sopra la soglia alphaTest, quindi non si vede). La pelle è chi somiglia al viso
def stoffa(corpo, testa):
    def crominanza(im):
        x = np.asarray(im.convert('YCbCr'), dtype=np.float32)
        return x[..., 1:], x[..., 0]
    w, h = testa.size
    viso, luce = crominanza(testa.crop((int(w * .35), int(h * .35), int(w * .65), int(h * .65))))
    pelle = np.median(viso[luce > np.percentile(luce, 40)], axis=0)
    c, y = crominanza(corpo)
    e_pelle = (np.hypot(*(c - pelle).transpose(2, 0, 1)) < 11) & (y > 60)
    m = Image.fromarray(np.where(e_pelle, 255, 200).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    return m

# le dita degli originali sono tese: a riposo si chiudono un poco, poi la mano resta un pezzo solo
def mani_morbide(arm, maglia):
    ordine = sorted((pb for pb in arm.pose.bones if 'Finger' in pb.name), key=lambda pb: len(pb.parent_recursive))
    for pb in ordine:
        W = arm.matrix_world @ pb.matrix
        capo = W.translation.copy()
        punta_ = arm.matrix_world @ pb.tail
        figli = [c for c in pb.children]
        verso = ((arm.matrix_world @ figli[0].matrix).translation - capo) if figli else \
            (capo - (arm.matrix_world @ pb.parent.matrix).translation)
        asse = verso.normalized().cross(Vector((0, 0, -1)))       # nella posa a T il palmo guarda in basso
        if asse.length < 0.2:
            continue
        pollice = pb.name.split('Finger')[1].startswith('0')
        G = Matrix.Translation(capo) @ Matrix.Rotation(math.radians(7 if pollice else 19), 4, asse.normalized()) @ Matrix.Translation(-capo)
        pb.matrix = arm.matrix_world.inverted() @ G @ W
        bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = maglia
    mod = next(m for m in maglia.modifiers if m.type == 'ARMATURE')
    bpy.ops.object.modifier_apply(modifier=mod.name)

def pesi_ridotti(arm, maglia):
    padre = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
    def ridotto(n):
        while n and nome_osso(n) not in OSSA:
            n = padre.get(n)
        return OSSA.index(nome_osso(n)) if n else 0
    gruppi = [ridotto(g.name) for g in maglia.vertex_groups]
    out = []
    for v in maglia.data.vertices:
        p = {}
        for g in v.groups:
            p[gruppi[g.group]] = p.get(gruppi[g.group], 0) + g.weight
        m = sorted(p.items(), key=lambda kv: -kv[1])[:4] or [(0, 1.0)]
        t = sum(w for _, w in m)
        q = [int(round(255 * w / t)) for _, w in m]
        q[0] += 255 - sum(q)
        out.append(([i for i, _ in m] + [0] * (4 - len(m)), q + [0] * (4 - len(q))))
    return out

# in coordinate del gioco: x, y in alto, z davanti
def gioco(v):
    return (v.x, v.z, -v.y)

def esporta_maglia(maglia, pesi):
    me = maglia.data
    me.calc_loop_triangles()
    normali = me.corner_normals
    M = maglia.matrix_world
    N = M.to_3x3().inverted().transposed()
    uv = me.uv_layers.active.data
    visti, pos, nor, tex, osso, peso, idx = {}, [], [], [], [], [], []
    for t in me.loop_triangles:
        q = quadro(maglia.material_slots[t.material_index].material)
        # le coordinate fuori dal quadrato si riportano dentro, a triangolo intero
        uu = [uv[l].uv.copy() for l in t.loops]
        cu, cv = math.floor(sum(u.x for u in uu) / 3), math.floor(sum(u.y for u in uu) / 3)
        for l, u in zip(t.loops, uu):
            vi = me.loops[l].vertex_index
            fu, fv = min(1, max(0, u.x - cu)), min(1, max(0, u.y - cv))
            a = (q[0] + fu * q[2], q[1] + (1 - fv) * q[3])
            n = (N @ Vector(normali[l].vector)).normalized()
            k = (vi, round(a[0], 4), round(a[1], 4), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in visti:
                visti[k] = len(pos)
                pos.append(gioco(M @ me.vertices[vi].co)); nor.append(gioco(n)); tex.append(a)
                osso.append(pesi[vi][0]); peso.append(pesi[vi][1])
            idx.append(visti[k])
    assert len(pos) < 65536
    return dict(
        pos=np.round(np.array(pos) * 10000).astype('<i2'), nor=np.round(np.array([(*n, 0) for n in nor]) * 127).astype('i1'),
        uv=np.round(np.array(tex) * 65535).astype('<u2'), osso=np.array(osso, 'u1'), peso=np.array(peso, 'u1'), idx=np.array(idx, '<u2'))

def semplifica(maglia, triangoli):
    bpy.context.view_layer.objects.active = maglia
    for m in list(maglia.modifiers):
        maglia.modifiers.remove(m)
    tot = sum(len(p.vertices) - 2 for p in maglia.data.polygons)
    mod = maglia.modifiers.new('d', 'DECIMATE')
    mod.ratio = min(1, triangoli / tot)
    bpy.ops.object.modifier_apply(modifier=mod.name)

# ---- pose per la persona: dalle rotazioni dell'animazione alle matrici delle sue ossa
def cammino(R, pelvi, RR, PR):
    P = {'Pelvis': pelvi}
    for n in ORDINE[1:]:
        u = PADRE[n]
        P[n] = P[u] + R[u] @ (RR[u].inverted() @ (PR[n] - PR[u]))
    return P

def adatta(clip, deriva, RR, PR, rapporto, giro, stretto=7.0):
    G = Matrix.Rotation(giro, 3, 'Z')
    pose = []
    for (R, P), d in zip(clip, deriva):
        Rn = {n: G @ R[n] for n in OSSA}
        for q in 'LR':                                  # i filmati tengono le braccia larghe
            lato = 1 if PR[f'{q} UpperArm'].x > 0 else -1
            D = Matrix.Rotation(math.radians(stretto * lato), 3, 'Y')
            for n in ('UpperArm', 'Forearm', 'Hand'):
                Rn[f'{q} {n}'] = D @ Rn[f'{q} {n}']
        o = G @ ((P['Pelvis'] - Vector((d.x, d.y, 0))) * rapporto)
        pose.append((Rn, cammino(Rn, o, RR, PR)))
    # i piedi a terra: il punto più basso del passo coincide con quello a riposo
    basso = min(min(P['L Foot'].z, P['R Foot'].z) for _, P in pose)
    alza = min(PR['L Foot'].z, PR['R Foot'].z) - basso
    for _, P in pose:
        for n in P:
            P[n] = P[n] + Vector((0, 0, alza))
    return pose

da_gioco = lambda x, y, z: Vector((x, -z, y))

def punta(R, RR, PR, osso, figlio, verso, sopra):
    # gira l'osso (e la sua rotazione a riposo) perché vada verso "verso"
    base = sopra @ RR[osso]
    ora = base @ (RR[osso].inverted() @ (PR[figlio] - PR[osso]))
    delta = ora.rotation_difference(verso).to_matrix()
    R[osso] = delta @ base
    return delta @ sopra

def due_ossa(a, b, l1, l2, fuori):
    d = b - a
    l = min(d.length, l1 + l2 - 1e-3)
    d.normalize()
    m = (l1 * l1 - l2 * l2 + l * l) / (2 * l)
    alto = math.sqrt(max(0, l1 * l1 - m * m))
    return a + d * m + (fuori - d * fuori.dot(d)).normalized() * alto

def piega_busto(RR, lean):
    R = {n: RR[n].copy() for n in OSSA}
    I = Matrix.Identity(3)
    avanti = lambda a: Matrix.Rotation(a, 3, 'X')        # in Blender il davanti è -Y
    for n, k in (('Pelvis', .35), ('Spine', .6), ('Spine1', .85), ('Spine2', 1), ('Neck', .55), ('Head', .12)):
        R[n] = avanti(lean * k) @ RR[n]
    for s in 'LR':
        for n in (f'{s} Clavicle', f'{s} UpperArm', f'{s} Forearm', f'{s} Hand'):
            R[n] = avanti(lean) @ RR[n]
    return R

def pedalata(RR, PR, n=24):
    pose = []
    for k in range(n):
        g = 2 * math.pi * k / n
        R = piega_busto(RR, 0.62)
        pelvi = da_gioco(0, 1.0, -0.2)
        P = cammino(R, pelvi, RR, PR)
        for i, s in enumerate('LR' if PR['L Thigh'].x < PR['R Thigh'].x else 'RL'):
            lato = 1 if i else -1
            a = g + i * math.pi
            cav = da_gioco(lato * 0.12, 0.385 + math.sin(a) * 0.17, -0.12 + math.cos(a) * 0.17)
            l1, l2 = (PR[f'{s} Calf'] - PR[f'{s} Thigh']).length, (PR[f'{s} Foot'] - PR[f'{s} Calf']).length
            gin = due_ossa(P[f'{s} Thigh'], cav, l1, l2, da_gioco(lato * 0.1, 0.3, 1))
            S = punta(R, RR, PR, f'{s} Thigh', f'{s} Calf', gin - P[f'{s} Thigh'], Matrix.Identity(3))
            punta(R, RR, PR, f'{s} Calf', f'{s} Foot', cav - gin, S)
            R[f'{s} Foot'] = RR[f'{s} Foot']; R[f'{s} Toe0'] = RR[f'{s} Toe0']
            # braccia fino al manubrio
            spalla = P[f'{s} UpperArm']
            mano = da_gioco(lato * 0.23, 1.07, 0.27)
            l1, l2 = (PR[f'{s} Forearm'] - PR[f'{s} UpperArm']).length, (PR[f'{s} Hand'] - PR[f'{s} Forearm']).length
            gom = due_ossa(spalla, mano, l1, l2, da_gioco(lato, -0.6, -0.4))
            T = Matrix.Rotation(0.62, 3, 'X')
            T = punta(R, RR, PR, f'{s} UpperArm', f'{s} Forearm', gom - spalla, T)
            T = punta(R, RR, PR, f'{s} Forearm', f'{s} Hand', mano - gom, T)
            R[f'{s} Hand'] = T @ RR[f'{s} Hand']
        pose.append((R, cammino(R, pelvi, RR, PR)))
    return pose

def braccia_su(posa, RR, PR):
    R = {n: posa[0][n].copy() for n in OSSA}
    for s in 'LR':
        lato = 1 if PR[f'{s} UpperArm'].x > 0 else -1
        S = punta(R, RR, PR, f'{s} UpperArm', f'{s} Forearm', Vector((lato * 0.55, -0.15, 0.8)), Matrix.Identity(3))
        S = punta(R, RR, PR, f'{s} Forearm', f'{s} Hand', Vector((lato * 0.1, -0.3, 1)), S)
        R[f'{s} Hand'] = S @ RR[f'{s} Hand']
    return [(R, cammino(R, posa[1]['Pelvis'], RR, PR))]

# ---- i gesti (per la modalità gioco): si parte dalla posa da fermo e si girano braccia o gambe
def braccio(R, RR, PR, s, alto, avanti_):
    S = punta(R, RR, PR, f'{s} UpperArm', f'{s} Forearm', alto, Matrix.Identity(3))
    S = punta(R, RR, PR, f'{s} Forearm', f'{s} Hand', avanti_, S)
    R[f'{s} Hand'] = S @ RR[f'{s} Hand']

def gesto(posa, RR, PR, fasi):
    # fasi: per ogni fotogramma {'L': (omero, avambraccio), 'R': (...)} in coordinate del gioco (x a sinistra, y su, z avanti)
    out = []
    for f in fasi:
        R = {n: posa[0][n].copy() for n in OSSA}
        for s, (a, b) in f.items():
            braccio(R, RR, PR, s, da_gioco(*a), da_gioco(*b))
        out.append((R, cammino(R, posa[1]['Pelvis'], RR, PR)))
    return out

def gesti(posa, RR, PR):
    D, S = 'R', 'L'                                     # a destra di chi guarda avanti: x negativa
    guardia = ((-0.25, -0.8, 0.35), (0.1, 0.5, 0.85))
    teso = ((-0.05, -0.12, 1), (0.1, 0.02, 1))
    a_meta = lambda a, b, t: tuple(tuple(x + (y - x) * t for x, y in zip(u, v)) for u, v in zip(a, b))
    specchio = lambda g: tuple((-x, y, z) for x, y, z in g)
    pugno = [{D: a_meta(guardia, teso, math.sin(math.pi * k / 8) ** 2), S: specchio(guardia)} for k in range(8)]
    su, giu = ((-0.35, 0.75, -0.1), (-0.1, 0.55, -0.7)), ((-0.1, -0.35, 0.9), (0.15, -0.5, 0.85))
    colpo = [{D: a_meta(su, giu, min(1, max(0, (k - 3) / 4)))} for k in range(10)]
    una = [{D: ((-0.12, -0.06, 1), (0.08, 0.02, 1))}]
    due = [{D: ((-0.3, -0.75, 0.45), (0.45, 0.25, 0.9)), S: ((0.2, -0.35, 0.9), (-0.25, 0.15, 0.95))}]
    return {k: gesto(posa, RR, PR, v) for k, v in (('pugno', pugno), ('colpo', colpo), ('mira', una), ('mira2', due))}

def seduto(posa, RR, PR):
    R = {n: posa[0][n].copy() for n in OSSA}
    for s in 'LR':
        lato = 1 if PR[f'{s} Thigh'].x > 0 else -1
        T = punta(R, RR, PR, f'{s} Thigh', f'{s} Calf', Vector((lato * 0.08, -1, -0.05)), Matrix.Identity(3))
        punta(R, RR, PR, f'{s} Calf', f'{s} Foot', Vector((0, -0.25, -1)), T)
        R[f'{s} Foot'] = RR[f'{s} Foot']; R[f'{s} Toe0'] = RR[f'{s} Toe0']
        braccio(R, RR, PR, s, Vector((lato * 0.15, -0.45, -0.85)), Vector((-lato * 0.1, -0.9, -0.15)))
    pelvi = posa[1]['Pelvis'].copy(); pelvi.z = 0.55
    return [(R, cammino(R, pelvi, RR, PR))]

def matrici(pose, RR, PR):
    C = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))       # da Blender al gioco
    out = np.zeros((len(pose), len(OSSA), 3, 4), '<f2')
    for f, (R, P) in enumerate(pose):
        for b, n in enumerate(OSSA):
            r = R[n] @ RR[n].inverted()
            t = P[n] - r @ PR[n]
            rg = C @ r @ C.inverted()
            tg = C @ t
            for i in range(3):
                out[f, b, i] = (*rg[i], tg[i])
    return out

# ----
os.makedirs(FUORI, exist_ok=True)
ANIM = {}
PIU = {}
for g in 'mf':
    A = f'{RB}/Assets/Animations/all_animations_max_motextr'
    ANIM[g] = (leggi_anim(f'{A}_static/{g}_idle_neutral_01.max.fbx'), leggi_anim(f'{A}_xy/{g}_walk_neutral_01.max.fbx'),
               leggi_anim(f'{A}_xy/{g}_run_neutral.max.fbx'),
               [leggi_anim(f'{A}_static/{g}_{k}.max.fbx') for k in ('idle_look_around_01', 'idle_breathe_02', 'idle_neutral_05')])
    prima = lambda *nomi: next(f for f in nomi if os.path.exists(f))
    # un secondo modo di camminare, e i gesti della gente: telefono, chiacchiera, saluto
    PIU[g] = (leggi_anim(f'{A}_xy/{g}_walk_neutral_02.max.fbx'),
              [leggi_anim(prima(f'{A}_static/{g}_cell_phone_talk_01.max.fbx', f'{A}_static/{g}_cell_phone_textmessage.max.fbx')),
               leggi_anim(f'{A}_static/{g}_gestic_talk_neutral_01.max.fbx'), leggi_anim(f'{A}_static/{g}_wave_01.max.fbx')])

elenco = []
for nome in PERSONE:
    g = 'f' if nome.startswith('Female') else 'm'
    arm, maglia = carica_persona(nome)
    RR, PR = scheletro_riposo(arm)
    assert len(RR) == len(OSSA), sorted(set(OSSA) - set(RR))
    immagine(nome)
    mani_morbide(arm, maglia)
    vicina = esporta_maglia(maglia, pesi_ridotti(arm, maglia))
    semplifica(maglia, 1400)
    lontana = esporta_maglia(maglia, pesi_ridotti(arm, maglia))

    idle, walk, run, altri = ANIM[g]
    clip, passi = {}, []
    passo2, gente = PIU[g]
    for tipo, (c, d), fonte in (('fermo', fermo(idle, 90), idle), ('passo', ciclo(walk, 32)[:2], walk), ('corsa', ciclo(run, 24)[:2], run),
                              *((f'fermo{k + 1}', fermo(a, 90), a) for k, a in enumerate(altri)),
                              ('passo2', ciclo(passo2, 32)[:2], passo2),
                              *((k, fermo(a, 60), a) for k, a in zip(('telefono', 'parla', 'saluta'), gente))):
        # lo scheletro dell'animazione: altezza del bacino e verso in cui guarda
        P0 = idle[0][1]
        rapporto = (PR['Pelvis'].z - min(PR['L Foot'].z, PR['R Foot'].z)) / (P0['Pelvis'].z - min(P0['L Foot'].z, P0['R Foot'].z))
        media = sum(math.sin(davanti(P) - davanti(PR)) for _, P in c), sum(math.cos(davanti(P) - davanti(PR)) for _, P in c)
        giro = -math.atan2(*media)
        if not tipo.startswith(('passo', 'corsa')):
            centro = sum((P['Pelvis'] for _, P in c), Vector()) / len(c)
            d = [Vector((centro.x, centro.y, 0)) - Vector((PR['Pelvis'].x, PR['Pelvis'].y, 0)) / rapporto] * len(c)
        clip[tipo] = adatta(c, d, RR, PR, rapporto, giro)
        if tipo.startswith(('passo', 'corsa')):                       # quanti metri copre un ciclo
            v = a_tempo(fonte, len(fonte) - 1)[1]['Pelvis'] - fonte[0][1]['Pelvis']
            passi.append(math.hypot(v.x, v.y) * rapporto)
    clip['su'] = braccia_su(clip['fermo'][0], RR, PR)
    clip['bici'] = pedalata(RR, PR)
    clip.update(gesti(clip['fermo'][0], RR, PR))
    clip['seduto'] = seduto(clip['fermo'][0], RR, PR)

    parti, dati, dove = {}, bytearray(), 0
    def metti(chiave, a):
        global dati
        while len(dati) % 4: dati.append(0)
        parti[chiave] = [len(dati), int(a.size)]
        dati.extend(a.tobytes())
    for lod, m in (('v', vicina), ('l', lontana)):
        for k, a in m.items():
            metti(f'{lod}_{k}', a)
    righe, tabella = 0, {}
    tutte = []
    for tipo, pose in clip.items():
        tabella[tipo] = [righe, len(pose)]
        righe += len(pose)
        tutte.append(matrici(pose, RR, PR))
    metti('pose', np.concatenate(tutte))
    open(f'{FUORI}/{nome.lower()}.bin', 'wb').write(dati)
    elenco.append(dict(nome=nome.lower(), donna=g == 'f', parti=parti, clip=tabella, righe=righe, ossa=len(OSSA),
                       mano=[round(v, 4) for v in gioco(PR['R Hand'])], passo=[round(float(v), 3) for v in passi]))
    print(nome, 'triangoli', len(vicina['idx']) // 3, len(lontana['idx']) // 3, 'kB', len(dati) // 1024)

json.dump(elenco, open(f'{FUORI}/persone.json', 'w'), separators=(',', ':'))
