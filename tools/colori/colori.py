#!/usr/bin/env python3
"""Colori dei muri del centro di Udine dalle foto Mapillary -> data/colori-udine.json.

Uso:  MAPILLARY_TOKEN=... python3 -I tools/colori/colori.py CARTELLA_DI_LAVORO
Servono numpy e pillow. Il token non va mai salvato nel repo. Vedi LEGGIMI.md.
"""
import json, math, os, sys, subprocess, tempfile, colorsys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

QUI = os.path.dirname(os.path.abspath(__file__))
RADICE = os.path.dirname(os.path.dirname(QUI))
LAVORO = os.path.abspath(sys.argv[1])
os.makedirs(LAVORO + '/img', exist_ok=True)
_f = tempfile.NamedTemporaryFile('w', delete=False); _f.write(os.environ['MAPILLARY_TOKEN']); _f.close()
TOKEN = _f.name                       # curl lo legge da file: non compare nell'elenco dei processi

def api(url, *campi):
    a = ['curl', '-sS', '-m', '90', '--retry', '3', '--retry-all-errors', '-G', url,
         '--data-urlencode', 'access_token@' + TOKEN]
    for c in campi: a += ['-d', c]
    r = subprocess.run(a, capture_output=True, text=True)
    try: return json.loads(r.stdout)
    except ValueError: return {}

D=json.load(open(RADICE + '/data/udine.json'))
LON0,LAT0=D['origin']; KX=111320*math.cos(math.radians(LAT0)); KZ=111132
def unpack(a): return np.cumsum(np.array(a,float).reshape(-1,2),axis=0)/10
B=[]
for h,kind,*rings in D['buildings']: B.append((h/10,kind,unpack(rings[0])))
CENTRO=(-537,-545,506,455)
def area(r):
    x,z=r[:,0],r[:,1]; return 0.5*np.sum(x*np.roll(z,-1)-np.roll(x,-1)*z)
def centro(i):
    h,k,r=B[i]; c=r.mean(0); return CENTRO[0]<c[0]<CENTRO[2] and CENTRO[1]<c[1]<CENTRO[3]
SKIP={5890,19131,19175,19179,19180,19184,19059,19061,19065,19057,19063,15154,15114,15115,15116,15178,15222,7831,7862,7849,7837,7863,7864,7832,7833,7834,7835,7836,7839,7840,7841,7842,7843,7844,7846,7847,7848,7853,7861}

# ---- 1. elenco delle foto nel riquadro del centro
FOTO = {}
def riquadro(x0, y0, x1, y1, giro=0):
    l = api('https://graph.mapillary.com/images', f'bbox={x0},{y0},{x1},{y1}', 'limit=2000',
            'fields=id,captured_at,is_pano,computed_geometry,computed_rotation,camera_type,camera_parameters,creator,width,height').get('data')
    if l is None or len(l) >= 2000:
        if giro > 4: return print('riquadro non letto', x0, y0)
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        for b in ((x0, y0, mx, my), (mx, y0, x1, my), (x0, my, mx, y1), (mx, my, x1, y1)): riquadro(*b, giro + 1)
        return
    for i in l: FOTO[i['id']] = i
X0, Y0, X1, Y1 = 13.2285, 46.0590, 13.2420, 46.0680
for a in range(6):
    for b in range(5):
        riquadro(X0 + (X1 - X0) * a / 6, Y0 + (Y1 - Y0) * b / 5, X0 + (X1 - X0) * (a + 1) / 6, Y0 + (Y1 - Y0) * (b + 1) / 5)
imgs = list(FOTO.values())

# ---- 2. per ogni casa, le foto che ne vedono un muro di fronte
def rod(v):
    v=np.array(v,float); t=np.linalg.norm(v)
    if t<1e-9: return np.eye(3)
    k=v/t; K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    return np.eye(3)+math.sin(t)*K+(1-math.cos(t))*K@K
C=[]
for i in imgs:
    if 'computed_rotation' not in i or 'computed_geometry' not in i: continue
    lon,lat=i['computed_geometry']['coordinates']
    C.append((i['id'],np.array([(lon-LON0)*KX,(LAT0-lat)*KZ]),rod(i['computed_rotation']),i))
P=np.array([c[1] for c in C])
# tutti i muri, per la visibilita
E0=[];E1=[];EB=[]
for j,(h,k,r) in enumerate(B):
    if j in SKIP: continue
    c=r.mean(0)
    if not(-700<c[0]<700 and -700<c[1]<650): continue
    E0.append(r);E1.append(np.roll(r,-1,0));EB+=[j]*len(r)
E0=np.vstack(E0);E1=np.vstack(E1);EB=np.array(EB)
def libero(cam,pt):
    lo=np.minimum(cam,pt)-0.1; hi=np.maximum(cam,pt)+0.1
    m=(np.minimum(E0,E1)<=hi).all(1)&(np.maximum(E0,E1)>=lo).all(1)
    a,b=E0[m],E1[m]
    if not len(a): return True
    d=pt-cam; e=b-a; den=d[0]*e[:,1]-d[1]*e[:,0]; ok=np.abs(den)>1e-9
    w=a-cam
    t=np.where(ok,(w[:,0]*e[:,1]-w[:,1]*e[:,0])/np.where(ok,den,1),9)
    u=np.where(ok,(w[:,0]*d[1]-w[:,1]*d[0])/np.where(ok,den,1),9)
    return not ((t>0.02)&(t<0.97)&(u>=0)&(u<=1)).any()
def proietta(img,cam,R,X):    # X: punti (est, nord, su)
    Y=(X-np.array([cam[0],-cam[1],2.3]))@R.T
    x,y,z=Y[:,0],Y[:,1],Y[:,2]; w,h=img['width'],img['height']
    if img.get('camera_type') in ('equirectangular','spherical'):
        u=(np.arctan2(x,z)/(2*np.pi)+0.5); v=0.5+np.arctan2(y,np.hypot(x,z))/np.pi
        return u,v,np.ones(len(x),bool)
    f,k1,k2=img['camera_parameters']; zz=np.where(z>0.1,z,1)
    xn,yn=x/zz,y/zz; r2=xn*xn+yn*yn; dd=1+k1*r2+k2*r2*r2; s=max(w,h)
    u=(f*dd*xn*s)/w+0.5; v=(f*dd*yn*s)/h+0.5
    return u,v,(z>0.1)&(r2<2.0)&(u>0)&(u<1)&(v>0)&(v<1)
def punti(a,b,h):
    y0,y1=(3.2,min(h-0.7,10)) if h>=5 else (1.3,max(h-0.4,1.8))
    L=np.linalg.norm(b-a); nu=int(min(40,max(6,L*3))); nv=16
    U,V=np.meshgrid(np.linspace(0.08,0.92,nu),np.linspace(y0,y1,nv))
    p=a[None,:]+(b-a)[None,:]*U.ravel()[:,None]
    return np.c_[p[:,0],-p[:,1],V.ravel()]
def viste(i):
    h,k,r=B[i]
    if area(r)<0: r=r[::-1]
    out=[]
    for e in range(len(r)):
        a,b=r[e],r[(e+1)%len(r)]; d=b-a; L=np.linalg.norm(d)
        if L<3: continue
        n=np.array([d[1],-d[0]])/L; mid=(a+b)/2
        rel=P-mid; dist=np.linalg.norm(rel,axis=1); front=rel@n
        cand=np.where((dist<35)&(front>2)&(front>0.4*dist))[0]
        for c in cand:
            iid,cam,R,img=C[c]
            X=punti(a,b,h); u,v,ok=proietta(img,cam,R,X)
            if ok.mean()<0.25: continue
            vis=np.mean([libero(cam,a+d*t) for t in (0.2,0.5,0.8)])
            if vis<0.6: continue
            score=ok.mean()*vis*min(L,15)*(front[c]/dist[c])/(1+(dist[c]/14)**2)
            if img.get('is_pano'): score*=1.3
            out.append((float(score),iid,e,a.tolist(),b.tolist()))
    out.sort(key=lambda t:-t[0])
    scelte=[];usate={}
    for o in out:
        if usate.get(o[1],0)>=2: continue
        usate[o[1]]=usate.get(o[1],0)+1; scelte.append(o)
        if len(scelte)==5: break
    return scelte

VISTE = {i: viste(i) for i in range(len(B)) if centro(i) and i not in SKIP}

def scarica(i):
    j = f'{LAVORO}/img/{i}.jpg'
    if os.path.exists(j) or not i.isdigit(): return
    u = api(f'https://graph.mapillary.com/{i}', 'fields=thumb_2048_url').get('thumb_2048_url', '')
    if u.startswith('https://'): subprocess.run(['curl', '-sS', '-m', '90', '--retry', '3', '-o', j, u])
with ThreadPoolExecutor(8) as ex:
    list(ex.map(scarica, sorted({v[1] for l in VISTE.values() for v in l})))

# ---- 3. il colore di ogni muro
BY={c[0]:c for c in C}
cache={}; wb={}
def foto(i):
    if i not in cache:
        if len(cache)>60: cache.clear()
        cache[i]=np.asarray(Image.open(f'{LAVORO}/img/{i}.jpg').convert('RGB'))
    return cache[i]
def guadagni(i):
    if i not in wb:
        im=foto(i); H=im.shape[0]
        pano=BY[i][3].get('is_pano')
        band=im[int(H*0.64):int(H*0.74)] if pano else im[int(H*0.75):int(H*0.95)]
        p=band.reshape(-1,3)[::7].astype(float)
        sat=(p.max(1)-p.min(1))/np.maximum(p.max(1),1); p=p[(sat<0.25)&(p.max(1)>40)&(p.max(1)<230)]
        g=np.ones(3)
        if len(p)>200:
            m=np.median(p,0); g=np.clip((m.mean()/m)**0.7,0.88,1.14)
        wb[i]=g
    return wb[i]
def lab(rgb):
    c=np.asarray(rgb,float)/255; c=np.where(c>0.04045,((c+0.055)/1.055)**2.4,c/12.92)
    X=c@np.array([[0.4124,0.2126,0.0193],[0.3576,0.7152,0.1192],[0.1805,0.0722,0.9505]])/np.array([0.95047,1,1.08883])
    f=np.where(X>0.008856,np.cbrt(X),7.787*X+16/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
def rgb(l):
    L,a,b=l; fy=(L+16)/116; f=np.array([fy+a/500,fy,fy-b/200])
    X=np.where(f**3>0.008856,f**3,(f-16/116)/7.787)*np.array([0.95047,1,1.08883])
    c=np.array([[3.2406,-1.5372,-0.4986],[-0.9689,1.8758,0.0415],[0.0557,-0.2040,1.0570]])@X
    c=np.clip(c,0,1); return np.clip(np.where(c>0.0031308,1.055*c**(1/2.4)-0.055,12.92*c)*255,0,255).round().astype(int)
def kmeans(X,k=4):
    order=np.argsort(X[:,0]); cen=X[order[((np.arange(k)+0.5)/k*len(X)).astype(int)]].copy()
    for _ in range(12):
        d=(((X[:,None,:]-cen[None])*np.array([0.5,1,1]))**2).sum(-1); l=d.argmin(1)
        for j in range(k):
            if (l==j).any(): cen[j]=np.median(X[l==j],0)
    return cen,l
def campioni(view):
    _,iid,e,a,b=view; a,b=np.array(a),np.array(b)
    if not os.path.exists(f'{LAVORO}/img/{iid}.jpg'): return None
    _,cam,R,img=BY[iid]; h=HH
    X=punti(a,b,h); nv=16; nu=len(X)//nv
    u,v,ok=proietta(img,cam,R,X)
    colvis=np.array([libero(cam,np.array([X[c,0],-X[c,1]])) for c in range(nu)])
    ok=ok&np.tile(colvis,nv)
    im=foto(iid); H,W=im.shape[:2]
    px=im[np.clip((v*H).astype(int),0,H-1),np.clip((u*W).astype(int),0,W-1)].astype(float)
    px=np.clip(px*guadagni(iid),0,255)
    r,g,bl=px.T; mx=px.max(1); mn=px.min(1); sat=(mx-mn)/np.maximum(mx,1)
    L=lab(px)
    cielo=((bl>r*1.06)&(mx>150))|(L[:,0]>95)
    verde=(g>=r*0.98)&(g>bl*1.12)&(sat>0.18)
    buono=ok&~cielo&~verde&(L[:,0]>24)
    return L[buono], int(ok.sum()), px.reshape(nv,nu,3), buono.reshape(nv,nu)
ris={}
for n,(i,vs) in enumerate(sorted(VISTE.items())):
    HH=B[i][0]; voci=[]
    for view in vs:
        s=campioni(view)
        if not s: continue
        L,tot,_,_=s
        if len(L)<50 or len(L)<0.25*tot: continue
        cen,l=kmeans(L)
        peso=[((l==j).sum())*(1 if cen[j][0]>38 else 0.35) for j in range(len(cen))]
        # raccoglie i gruppi vicini di tinta (stesso muro al sole e in ombra)
        j=int(np.argmax(peso)); sim=[m for m in range(len(cen)) if np.hypot(*(cen[m][1:]-cen[j][1:]))<7 and cen[m][0]>38]
        sel=np.isin(l,sim) if sim else l==j
        col=np.median(L[sel],0); quota=sel.mean()
        voci.append((col,view[0]*quota*min(len(L),300),view,quota))
    if not voci: continue
    cols=np.array([v[0] for v in voci]); w=np.array([v[1] for v in voci])
    # la vista piu' concorde con le altre
    d=np.array([(w*np.hypot(*(cols[:,1:]-c[1:]).T)).sum() for c in cols]); m=int(d.argmin())
    near=np.hypot(*(cols[:,1:]-cols[m][1:]).T)<10
    col=(cols[near]*w[near,None]).sum(0)/w[near].sum()
    ris[i]={'lab':col.tolist(),'viste':len(voci),'concordi':int(near.sum()),'quota':float(max(v[3] for v,nn in zip(voci,near) if nn)),'best':voci[m][2]}

# ---- 4. quali tenere, e le case vicine per le altre
hexa=None
mis={}
for i,r in ris.items():
    L,a,b=r['lab']
    ombra=b<-0.5 and L<66            # grigio-azzurro scuro: e' l'ombra, non il muro
    buono=(r['concordi']>=2 and not ombra and L>40) or (r['concordi']==1 and r['viste']==1 and r['quota']>=0.55 and L>=58 and b>-1)
    if not buono: continue
    mis[i]=(float(np.clip(34+0.72*L,54,92)), a*1.2, b*1.2+1.5)
hexa=lambda l:'#%02x%02x%02x'%tuple(rgb(l))
M=np.array([B[i][2].mean(0) for i in mis]); Mk=list(mis)
vic={}
for i in range(len(B)):
    h,kind,r=B[i]
    if not centro(i) or i in SKIP or i in mis or kind==1: continue
    c=r.mean(0); d=np.linalg.norm(M-c,axis=1); o=d.argsort()[:8]; o=o[d[o]<130]
    if len(o)<3: continue
    n=int(abs(np.floor(r[0,0]*7.31+r[0,1]*13.77)))   # stesso dado del gioco
    L,a,b=mis[Mk[o[n%len(o)]]]
    vic[i]=hexa((float(np.clip(L+((n//11)%5-2)*1.8,54,92)),a,b))
out={'nota':'Colori dei muri del centro di Udine (indici di data/udine.json). misurati: ricavati da foto Mapillary; vicini: stimati dalle case misurate vicine. Vedi tools/colori/.',
     'fonte':'Foto Mapillary (CC BY-SA 4.0): klimakas, giubar, borgofum e altri','licenza':'CC BY-SA 4.0',
     'misurati':{str(i):hexa(v) for i,v in sorted(mis.items())},'vicini':{str(i):v for i,v in sorted(vic.items())}}
json.dump(out,open(RADICE + '/data/colori-udine.json','w'),separators=(',',':'),ensure_ascii=False)
print(len([i for i in range(len(B)) if centro(i) and i not in SKIP]),len(mis),len(vic))
os.unlink(TOKEN)
