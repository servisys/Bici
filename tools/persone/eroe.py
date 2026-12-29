# Il protagonista (js/eroe.js): modello riggato in GLB con scheletro completo (80 ossa, dita e viso),
# espressioni, materiali PBR e animazioni vere.
#   python3 eroe.py <repo Microsoft-Rocketbox> <UAL1.glb> <UAL2.glb> <repo del gioco> [Nome ...]
# Fonti: avatar e riprese Microsoft Rocketbox (MIT); salto, nuoto, arrampicata, colpi e mira dalla
# Universal Animation Library 1 e 2 di Quaternius (CC0), portate sullo scheletro Rocketbox.
# Serve: pip install bpy pillow numpy. Scrive in assets/eroe/:
#   <nome>.glb            maglia (corpo, testa, capelli) con scheletro ed espressioni
#   anim-m.glb anim-f.glb le animazioni, comuni a tutti gli uomini / le donne
#   <nome>-*.webp         immagini, grandi (computer) e piccole (telefono)
import sys, os, json, math, glob, struct
import numpy as np
from PIL import Image
import bpy
from mathutils import Vector, Matrix, Quaternion

QUI = os.path.dirname(os.path.abspath(__file__))
RB, UAL1, UAL2, GIOCO = sys.argv[1:5]
FIGURE = sys.argv[5:] or ['Male_Adult_02', 'Female_Adult_04', 'Male_Adult_07', 'Female_Adult_07']
FUORI = os.path.join(GIOCO, 'assets/eroe')
os.makedirs(FUORI, exist_ok=True)

C = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))           # da Blender (z in alto, davanti -y) al gioco
corto = lambda n: n.replace('Bip01 ', '').replace('Bip01', 'Radice').replace(' ', '_')

ESPRESSIONI = {'occhioS': 'AK_09_EyeBlinkLeft', 'occhioD': 'AK_10_EyeBlinkRight', 'bocca': 'AK_25_JawOpen',
               'sorrisoS': 'AK_44_MouthSmileLeft', 'sorrisoD': 'AK_45_MouthSmileRight', 'ciglia': 'AK_03_BrowInnerUp',
               'cipigS': 'AK_01_BrowDownLeft', 'cipigD': 'AK_02_BrowDownRight'}

def pulisci():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def rigida(m):
    loc, rot, _ = m.decompose()
    return rot.to_matrix(), loc

def scheletro(arm):
    nomi, padre, R, P = [], {}, {}, {}
    def scendi(b):
        n = corto(b.name)
        nomi.append(n)
        padre[n] = corto(b.parent.name) if b.parent else None
        R[n], P[n] = rigida(arm.matrix_world @ b.matrix_local)
        for c in b.children:
            scendi(c)
    for b in arm.data.bones:
        if not b.parent:
            scendi(b)
    return dict(nomi=nomi, padre=padre, R=R, P=P)

def davanti(P, sin='L_Toe0', sfo='L_Foot', din='R_Toe0', dfo='R_Foot'):
    v = (P[sin] - P[sfo]) + (P[din] - P[dfo])
    return math.atan2(v.y, v.x)

# ------------------------------------------------------------------ scrittura GLB
class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset={'version': '2.0', 'generator': 'xplore eroe.py'}, buffers=[], bufferViews=[], accessors=[], nodes=[], scenes=[{'nodes': []}], scene=0)

    def dato(self, a, tipo, ct, normalizzato=False, minmax=False, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        vista = dict(buffer=0, byteOffset=len(self.bin), byteLength=a.nbytes)
        if target:
            vista['target'] = target
        self.bin.extend(a.tobytes())
        self.j['bufferViews'].append(vista)
        acc = dict(bufferView=len(self.j['bufferViews']) - 1, componentType=ct, count=len(a), type=tipo)
        if normalizzato:
            acc['normalized'] = True
        if minmax:
            b = a.reshape(len(a), -1)
            acc['min'], acc['max'] = [float(v) for v in b.min(0)], [float(v) for v in b.max(0)]
        self.j['accessors'].append(acc)
        return len(self.j['accessors']) - 1

    def nodi(self, s):
        # le ossa: ogni nodo ha posizione e giro rispetto al padre, in coordinate del gioco
        indice = {n: i for i, n in enumerate(s['nomi'])}
        G = {}
        for n in s['nomi']:
            M = (C @ s['R'][n]).to_4x4()
            M.translation = C @ s['P'][n]
            G[n] = M
            p = s['padre'][n]
            L = G[p].inverted() @ M if p else M
            t, q, _ = L.decompose()
            self.j['nodes'].append(dict(name=n, translation=[round(v, 6) for v in t], rotation=[round(v, 6) for v in (q.x, q.y, q.z, q.w)]))
        for n in s['nomi']:
            p = s['padre'][n]
            if p:
                self.j['nodes'][indice[p]].setdefault('children', []).append(indice[n])
            else:
                self.j['scenes'][0]['nodes'].append(indice[n])
        return indice, G

    def salva(self, dove):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        testo = json.dumps(self.j, separators=(',', ':')).encode()
        testo += b' ' * (-len(testo) % 4)
        with open(dove, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(testo) + 8 + len(self.bin)))
            f.write(struct.pack('<I4s', len(testo), b'JSON') + testo)
            f.write(struct.pack('<I4s', len(self.bin), b'BIN\0') + self.bin)

# ------------------------------------------------------------------ maglia
def pesi(arm, maglia, indice):
    nomi = [corto(g.name) for g in maglia.vertex_groups]
    out = []
    for v in maglia.data.vertices:
        p = {}
        for g in v.groups:
            k = indice.get(nomi[g.group])
            if k is not None and g.weight > 0:
                p[k] = p.get(k, 0) + g.weight
        m = sorted(p.items(), key=lambda kv: -kv[1])[:4] or [(0, 1.0)]
        t = sum(w for _, w in m)
        q = [int(round(255 * w / t)) for _, w in m]
        q[0] += 255 - sum(q)
        out.append(([i for i, _ in m] + [0] * (4 - len(m)), q + [0] * (4 - len(q))))
    return out

def persona(nome):
    pulisci()
    bpy.ops.import_scene.fbx(filepath=f'{RB}/Assets/Avatars/Adults/{nome}/Export/{nome}_facial.fbx')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    maglia = next(o for o in bpy.data.objects if o.type == 'MESH')
    s = scheletro(arm)
    g = Glb()
    indice, G = g.nodi(s)
    me = maglia.data
    chiavi = me.shape_keys.key_blocks
    base = np.array([v.co for v in chiavi[0].data])
    W = maglia.matrix_world
    mondo = lambda co: C @ (W @ Vector(co))
    posizioni = [mondo(co) for co in base]
    morfi = {k: [mondo(chiavi[v].data[i].co) - posizioni[i] for i in range(len(base))] for k, v in ESPRESSIONI.items()}
    peso = pesi(arm, maglia, indice)
    me.calc_loop_triangles()
    N = W.to_3x3().inverted().transposed()
    uv = me.uv_layers.active.data
    pezzi = {k: dict(visti={}, vi=[], pos=[], nor=[], tex=[], idx=[]) for k in ('corpo', 'testa', 'capelli')}
    for t in me.loop_triangles:
        m = maglia.material_slots[t.material_index].material.name.lower()
        p = pezzi['capelli' if 'opacity' in m else 'testa' if 'head' in m else 'corpo']
        uu = [uv[l].uv.copy() for l in t.loops]
        cu, cv = math.floor(sum(u.x for u in uu) / 3), math.floor(sum(u.y for u in uu) / 3)
        for l, u in zip(t.loops, uu):
            vi = me.loops[l].vertex_index
            a = (min(1, max(0, u.x - cu)), 1 - min(1, max(0, u.y - cv)))
            n = (C @ (N @ Vector(me.corner_normals[l].vector))).normalized()
            k = (vi, round(a[0], 4), round(a[1], 4), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in p['visti']:
                p['visti'][k] = len(p['pos'])
                p['vi'].append(vi); p['pos'].append(posizioni[vi]); p['nor'].append(n); p['tex'].append(a)
            p['idx'].append(p['visti'][k])
    # le matrici inverse delle ossa
    inv = np.array([[G[n].inverted()[r][c] for c in range(4) for r in range(4)] for n in s['nomi']], '<f4')
    g.j['skins'] = [dict(joints=list(range(len(s['nomi']))), inverseBindMatrices=g.dato(inv, 'MAT4', 5126))]
    g.j['meshes'], g.j['materials'] = [], []
    triangoli = 0
    for nome_p, p in pezzi.items():
        if not p['idx']:
            continue
        triangoli += len(p['idx']) // 3
        attr = dict(POSITION=g.dato(np.array(p['pos'], '<f4'), 'VEC3', 5126, minmax=True, target=34962),
                    NORMAL=g.dato(np.array(p['nor'], '<f4'), 'VEC3', 5126, target=34962),
                    TEXCOORD_0=g.dato(np.array(p['tex'], '<f4'), 'VEC2', 5126, target=34962),
                    JOINTS_0=g.dato(np.array([peso[i][0] for i in p['vi']], 'u1'), 'VEC4', 5121, target=34962),
                    WEIGHTS_0=g.dato(np.array([peso[i][1] for i in p['vi']], 'u1'), 'VEC4', 5121, normalizzato=True, target=34962))
        prim = dict(attributes=attr, material=len(g.j['materials']), indices=g.dato(np.array(p['idx'], '<u2'), 'SCALAR', 5123, target=34963))
        maglia_j = dict(name=nome_p, primitives=[prim])
        if nome_p != 'corpo':                             # testa e capelli (con le ciglia) fanno le facce
            prim['targets'] = [dict(POSITION=g.dato(np.array([morfi[k][i] for i in p['vi']], '<f4'), 'VEC3', 5126, minmax=True, target=34962))
                               for k in ESPRESSIONI]
            maglia_j['extras'] = {'targetNames': list(ESPRESSIONI)}
        g.j['materials'].append(dict(name=nome_p))
        g.j['meshes'].append(maglia_j)
        g.j['scenes'][0]['nodes'].append(len(g.j['nodes']))
        g.j['nodes'].append(dict(name=nome_p, mesh=len(g.j['meshes']) - 1, skin=0))
    g.salva(f'{FUORI}/{nome.lower()}.glb')
    print(nome, 'triangoli', triangoli, 'ossa', len(s['nomi']), os.path.getsize(f'{FUORI}/{nome.lower()}.glb') // 1024, 'kB')
    return triangoli, s

# ------------------------------------------------------------------ immagini
def immagini(nome):
    d = f'{RB}/Assets/Avatars/Adults/{nome}/Textures'
    trova = lambda k: glob.glob(f'{d}/*_{k}.tga')
    apri = lambda k, modo='RGB': Image.open(trova(k)[0]).convert(modo)
    n = nome.lower()
    def colore(im, sat, rosso, chiaro):                  # come in build.py: pelle meno arancione
        from PIL import ImageEnhance
        x = np.asarray(ImageEnhance.Color(im).enhance(sat), np.float32) / 255
        x = np.clip(np.power(x, chiaro) * np.array([rosso, 1.0, 2 - rosso], np.float32), 0, 1)
        return Image.fromarray(np.round(x * 255).astype(np.uint8))
    def salva(im, coda, lato, q=86):
        im.resize((lato, lato), Image.LANCZOS).save(f'{FUORI}/{n}-{coda}.webp', quality=q, method=5, exact=True)
    corpo, testa = colore(apri('body_color'), 0.86, 0.985, 0.94), colore(apri('head_color'), 0.80, 0.978, 0.94)
    for coda, L in (('g', 2048), ('p', 1024)):
        salva(corpo, f'corpo-{coda}', L)
        salva(testa, f'testa-{coda}', L)
        salva(apri('body_normal'), f'corpo-n-{coda}', L // 2, 84)
        salva(apri('head_normal'), f'testa-n-{coda}', L // 2, 84)
    # ruvidezza dalla lucentezza degli originali: la pelle un poco lucida, la stoffa opaca
    for parte, liscio, ruvido in (('corpo', 0.55, 0.93), ('testa', 0.42, 0.78)):
        sp = np.asarray(apri('body_specular' if parte == 'corpo' else 'head_specular').convert('L').resize((512, 512), Image.LANCZOS), np.float32) / 255
        r = ruvido - (ruvido - liscio) * np.clip(sp * 1.6, 0, 1)
        Image.fromarray(np.round(r * 255).astype(np.uint8)).convert('RGB').save(f'{FUORI}/{n}-{parte}-r.webp', quality=80, method=5)
    if trova('opacity_color'):
        x = np.array(apri('opacity_color', 'RGBA'))
        pieni = x[..., 3] > 128
        x[x[..., 3] < 40, :3] = x[pieni, :3].mean(axis=0).astype(np.uint8)
        for coda, L in (('g', 1024), ('p', 512)):
            c = Image.fromarray(x).convert('RGB').resize((L, L), Image.LANCZOS)
            c.putalpha(Image.fromarray(x[..., 3]).resize((L, L), Image.LANCZOS))
            c.save(f'{FUORI}/{n}-capelli-{coda}.webp', quality=88, method=5, exact=True)

# ------------------------------------------------------------------ animazioni
FPS = 30

def campiona(arm, azione=None):
    if azione:
        ad = arm.animation_data or arm.animation_data_create()
        ad.action = azione
        if hasattr(ad, 'action_slot') and azione.slots:
            ad.action_slot = azione.slots[0]
    else:
        azione = arm.animation_data.action
    a0, a1 = (int(round(v)) for v in azione.frame_range)
    fot = []
    for f in range(a0, a1 + 1):
        bpy.context.scene.frame_set(f)
        R, P = {}, {}
        for pb in arm.pose.bones:
            R[corto(pb.name)], P[corto(pb.name)] = rigida(arm.matrix_world @ pb.matrix)
        fot.append((R, P))
    return fot

def piedi_a_terra(P, a, b):
    return min(P[a].z, P[b].z)

# una ripresa Rocketbox: stesse ossa, si prendono i giri; via l'avanzamento, verso +z del gioco
def rocketbox(percorso, t, ciclo=True, secondi=None, resta=False):
    pulisci()
    bpy.context.scene.render.fps = FPS
    bpy.ops.import_scene.fbx(filepath=percorso)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    fot = campiona(arm)
    if secondi:
        fot = fot[:int(secondi * FPS) + 1]
    rapporto = (t['P']['Pelvis'].z - piedi_a_terra(t['P'], 'L_Foot', 'R_Foot')) / RIF_GAMBA
    y = sum(math.sin(davanti(P) - davanti(t['P'])) for _, P in fot), sum(math.cos(davanti(P) - davanti(t['P'])) for _, P in fot)
    giro = Matrix.Rotation(-math.atan2(*y), 3, 'Z')
    inizio, fine = fot[0][1]['Pelvis'], fot[-1][1]['Pelvis']
    centro = sum((P['Pelvis'] for _, P in fot), Vector()) / len(fot)
    passo = math.hypot(fine.x - inizio.x, fine.y - inizio.y) * rapporto
    out = []
    for i, (R, P) in enumerate(fot):
        base = inizio.lerp(fine, i / max(1, len(fot) - 1)) if passo > 0.2 else centro
        d = P['Pelvis'] - Vector((base.x, base.y, 0))
        out.append(({n: giro @ R[n] for n in t['nomi'] if n in R}, giro @ d * rapporto))
    # i piedi a terra come a riposo
    bassi = min(min(o.z - 0 for _, o in [f]) for f in out)
    return out, passo

# una clip della libreria Quaternius portata sulle ossa Rocketbox
def mappa_ual(nomi_sorgente):
    ue = 'pelvis' in nomi_sorgente
    m = {}
    if ue:
        m.update({'Pelvis': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'Head'})
        for a, b in (('L', 'l'), ('R', 'r')):
            m.update({f'{a}_Clavicle': f'clavicle_{b}', f'{a}_UpperArm': f'upperarm_{b}', f'{a}_Forearm': f'lowerarm_{b}', f'{a}_Hand': f'hand_{b}',
                      f'{a}_Thigh': f'thigh_{b}', f'{a}_Calf': f'calf_{b}', f'{a}_Foot': f'foot_{b}', f'{a}_Toe0': f'ball_{b}'})
            for k, dito in enumerate(('thumb', 'index', 'middle', 'ring', 'pinky')):
                for j, coda in enumerate(('', '1', '2')):
                    m[f'{a}_Finger{k}{coda}'] = f'{dito}_0{j + 1}_{b}'
    else:
        m.update({'Pelvis': 'DEF-hips', 'Spine': 'DEF-spine.001', 'Spine1': 'DEF-spine.002', 'Spine2': 'DEF-spine.003', 'Neck': 'DEF-neck', 'Head': 'DEF-head'})
        for a in 'LR':
            m.update({f'{a}_Clavicle': f'DEF-shoulder.{a}', f'{a}_UpperArm': f'DEF-upper_arm.{a}', f'{a}_Forearm': f'DEF-forearm.{a}', f'{a}_Hand': f'DEF-hand.{a}',
                      f'{a}_Thigh': f'DEF-thigh.{a}', f'{a}_Calf': f'DEF-shin.{a}', f'{a}_Foot': f'DEF-foot.{a}', f'{a}_Toe0': f'DEF-toe.{a}'})
            for k, dito in enumerate(('thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky')):
                for j, coda in enumerate(('', '1', '2')):
                    m[f'{a}_Finger{k}{coda}'] = f'DEF-{dito if k else "thumb"}.0{j + 1}.{a}'
    return m

FIGLIO = {'Pelvis': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head'}
for a in 'LR':
    FIGLIO.update({f'{a}_Clavicle': f'{a}_UpperArm', f'{a}_UpperArm': f'{a}_Forearm', f'{a}_Forearm': f'{a}_Hand', f'{a}_Hand': f'{a}_Finger2',
                   f'{a}_Thigh': f'{a}_Calf', f'{a}_Calf': f'{a}_Foot', f'{a}_Foot': f'{a}_Toe0'})
    for k in range(5):
        FIGLIO.update({f'{a}_Finger{k}': f'{a}_Finger{k}1', f'{a}_Finger{k}1': f'{a}_Finger{k}2'})

def ual(percorso, nomi_clip, t):
    pulisci()
    bpy.context.scene.render.fps = FPS
    bpy.ops.import_scene.gltf(filepath=percorso)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    s = scheletro(arm)
    m = {k: v for k, v in mappa_ual(s['nomi']).items() if v in s['R'] and k in t['R']}
    verso_s = davanti(s['P'], m['L_Toe0'], m['L_Foot'], m['R_Toe0'], m['R_Foot'])
    G = Matrix.Rotation(davanti(t['P']) - verso_s, 3, 'Z')
    # quanto va girata ogni nostra osso a riposo per stare come quello della libreria
    A = {}
    for n in t['nomi']:
        if n not in m:
            continue
        f = FIGLIO.get(n)
        if f in m and f in t['P']:
            A[n] = (t['P'][f] - t['P'][n]).rotation_difference(G @ (s['P'][m[f]] - s['P'][m[n]])).to_matrix()
        else:
            A[n] = A.get(t['padre'][n], Matrix.Identity(3))
    gamba_s = s['P'][m['Pelvis']].z - piedi_a_terra(s['P'], m['L_Foot'], m['R_Foot'])
    rapporto = (t['P']['Pelvis'].z - piedi_a_terra(t['P'], 'L_Foot', 'R_Foot')) / gamba_s
    azioni = {a.name.split('|')[-1]: a for a in bpy.data.actions}
    for o in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(o)
    out = {}
    for nostro, loro, radice in nomi_clip:
        azione = azioni.get(loro) or next(a for k, a in azioni.items() if k.startswith(loro))
        for pb in arm.pose.bones:
            pb.matrix_basis = Matrix.Identity(4)
        fot = campiona(arm, azione)
        inizio, fine = fot[0][1][m['Pelvis']], fot[-1][1][m['Pelvis']]
        riposo = s['P'][m['Pelvis']]
        clip = []
        for R, P in fot:
            Rn = {n: (G @ (R[m[n]] @ s['R'][m[n]].inverted()) @ G.inverted()) @ A[n] @ t['R'][n] for n in m}
            d = P[m['Pelvis']] - Vector((riposo.x, riposo.y, riposo.z))
            d = G @ d * rapporto
            if not radice:
                d.x = d.y = 0
            clip.append((Rn, t['P']['Pelvis'] + d))
        sposta = G @ (fine - inizio) * rapporto if radice else Vector()
        out[nostro] = (clip, sposta)
    return out

def completa(clip, t):
    # le ossa che la clip non muove (viso, dita mancanti) restano come a riposo rispetto al padre
    out = []
    for R, pelvi in clip:
        W = {}
        for n in t['nomi']:
            p = t['padre'][n]
            if n in R:
                W[n] = R[n]
            elif p:
                W[n] = W[p] @ t['R'][p].inverted() @ t['R'][n]
            else:
                W[n] = t['R'][n]
        out.append((W, pelvi))
    return out

def scrivi_anim(dove, t, clips, info):
    g = Glb()
    indice, G = g.nodi(t)
    riposo = {n: Quaternion((r[3], r[0], r[1], r[2])) for n, r in ((n, g.j['nodes'][indice[n]]['rotation']) for n in t['nomi'])}
    g.j['animations'] = []
    for nome, clip in clips.items():
        clip = completa(clip, t)
        n_f = len(clip)
        tempo = g.dato(np.arange(n_f, dtype='<f4') / FPS, 'SCALAR', 5126, minmax=True)
        tempo2 = g.dato(np.array([0, (n_f - 1) / FPS or 1 / FPS], '<f4'), 'SCALAR', 5126, minmax=True)
        canali, campioni = [], []
        def canale(n, percorso, acc_t, acc_v):
            campioni.append(dict(input=acc_t, output=acc_v, interpolation='LINEAR'))
            canali.append(dict(sampler=len(campioni) - 1, target=dict(node=indice[n], path=percorso)))
        locale, pos = {n: [] for n in t['nomi']}, []
        for W, pelvi in clip:
            Wg = {n: (C @ W[n]) for n in t['nomi']}
            for n in t['nomi']:
                p = t['padre'][n]
                q = ((Wg[p].inverted() @ Wg[n]) if p else Wg[n]).to_quaternion()
                prima = locale[n][-1] if locale[n] else riposo[n]
                if q.dot(prima if isinstance(prima, Quaternion) else prima) < 0:
                    q.negate()
                locale[n].append(q)
            # il bacino: posizione rispetto al suo padre (la radice del biped, ferma)
            p = t['padre']['Pelvis']
            M = G[p] if p else Matrix.Identity(4)
            pos.append(M.inverted() @ (C @ pelvi))
        for n in t['nomi']:
            qs = locale[n]
            a = np.array([(q.x, q.y, q.z, q.w) for q in qs])
            r = np.array((riposo[n].x, riposo[n].y, riposo[n].z, riposo[n].w))
            if np.abs(np.abs(a @ r) - 1).max() < 2e-5 and n not in ('Pelvis',):
                continue                                  # sempre ferma: non serve
            fisso = np.abs(a - a[0]).max() < 2e-3
            v = np.round(np.clip(a[[0, 0]] if fisso else a, -1, 1) * 32767).astype('<i2')
            canale(n, 'rotation', tempo2 if fisso else tempo, g.dato(v, 'VEC4', 5122, normalizzato=True))
        canale('Pelvis', 'translation', tempo, g.dato(np.array(pos, '<f4'), 'VEC3', 5126))
        g.j['animations'].append(dict(name=nome, samplers=campioni, channels=canali, extras=info.get(nome, {})))
    g.salva(dove)
    print(os.path.basename(dove), len(clips), 'clip', os.path.getsize(dove) // 1024, 'kB')

# nome nostro: (file Rocketbox senza il prefisso m_/f_, cartella, secondi al massimo)
RIPRESE = {
    'idle': ('idle_neutral_01', 'static', 8), 'idle2': ('idle_look_around_01', 'static', 8), 'idle3': ('idle_breathe_02', 'static', 6),
    'walk': ('walk_neutral_01', 'xy', None), 'run': ('run_neutral', 'xy', None), 'sprint': ('run_fast_01', 'xy', None),
    'crouch': ('crouch_idle', 'static', 6), 'talk': ('gestic_talk_neutral_01', 'static', 6), 'phone': (('cell_phone_talk_01', 'cell_phone_textmessage'), 'static', 6),
    'wave': ('wave_01', 'static', 4), 'knock': ('knock_door', 'static', 4),
    'sitDown': ('sit_down_chair_left', 'xyz', None), 'seated': ('sit_chair_idle_neutral_01', 'static', 6), 'standUp': ('sit_stand_up_chair_left', 'xyz', None),
}
LIBRERIA1 = [('jump', 'Jump_Start', False), ('fall', 'Jump_Loop', False), ('land', 'Jump_Land', False), ('crouchWalk', 'Crouch_Fwd_Loop', False),
             ('swim', 'Swim_Fwd_Loop', False), ('swimIdle', 'Swim_Idle_Loop', False), ('pickup', 'PickUp_Table', False), ('kneel', 'Fixing_Kneeling', False),
             ('interact', 'Interact', False), ('aim', 'Pistol_Aim_Neutral', False), ('hit', 'Hit_Chest', False), ('hitHead', 'Hit_Head', False),
             ('punch', 'Punch_Cross', False), ('drive', 'Driving_Loop', False), ('death', 'Death01', False)]
LIBRERIA2 = [('climb', 'ClimbUp_1m', True), ('knockback', 'Hit_Knockback', False)]

if __name__ == '__main__':
    tri, scheletri = {}, {}
    for nome in FIGURE:
        tri[nome], s = persona(nome)
        immagini(nome)
        scheletri.setdefault('f' if nome.startswith('Female') else 'm', s)
    elenco = dict(figure=[dict(nome=n.lower(), donna=n.startswith('Female'), triangoli=tri[n],
                              capelli=os.path.exists(f'{FUORI}/{n.lower()}-capelli-g.webp')) for n in FIGURE], anim={})
    for sesso, t in scheletri.items():
        A = f'{RB}/Assets/Animations/all_animations_max_motextr'
        pulisci()
        bpy.ops.import_scene.fbx(filepath=f'{A}_static/{sesso}_idle_neutral_01.max.fbx')
        arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        P0 = campiona(arm)[0][1]
        RIF_GAMBA = P0['Pelvis'].z - piedi_a_terra(P0, 'L_Foot', 'R_Foot')
        clips, info = {}, {}
        for nostro, (file, cartella, sec) in RIPRESE.items():
            file = next(f for f in ((file,) if isinstance(file, str) else file) if os.path.exists(f'{A}_{cartella}/{sesso}_{f}.max.fbx'))
            fot, passo = rocketbox(f'{A}_{cartella}/{sesso}_{file}.max.fbx', t, secondi=sec)
            clips[nostro] = fot
            if nostro in ('walk', 'run', 'sprint'):
                info[nostro] = {'metri': round(passo, 3)}
        # le riprese da fermi e in cammino stanno all'altezza giusta: il punto più basso dei piedi è quello a riposo
        for sorgente, elenco_clip in ((UAL1, LIBRERIA1), (UAL2, LIBRERIA2)):
            for nostro, (clip, sposta) in ual(sorgente, elenco_clip, t).items():
                clips[nostro] = clip
                if sposta.length > 0.05:
                    s = C @ sposta
                    info[nostro] = {'sposta': [round(s.x, 3), round(s.y, 3), round(s.z, 3)]}
        scrivi_anim(f'{FUORI}/anim-{sesso}.glb', t, clips, info)
        elenco['anim'][sesso] = list(clips)
    json.dump(elenco, open(f'{FUORI}/eroe.json', 'w'), separators=(',', ':'))
    open(f'{FUORI}/LICENZE.md', 'w').write(
        '# Protagonista: provenienza e licenze\n\n'
        '- Modelli, immagini e la maggior parte delle animazioni: Microsoft Rocketbox\n'
        '  (https://github.com/microsoft/Microsoft-Rocketbox), licenza MIT, testo sotto.\n'
        '- Salto, nuoto, arrampicata, raccolta, mira, colpi, guida: Universal Animation Library 1 e 2\n'
        '  di Quaternius (https://quaternius.com), CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).\n\n---\n\n'
        + open(f'{RB}/LICENSE.md').read())
