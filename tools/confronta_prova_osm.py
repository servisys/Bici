#!/usr/bin/env python3
"""Stessi controlli sulle strade del gioco di oggi e della prova OpenStreetMap.

Uso:  node tools/esporta_strade_gioco.cjs gioco.json     (col sito servito su localhost:8765)
      python tools/confronta_prova_osm.py gioco.json
"""
import json,math,sys,os
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import strade_osm as so
from shapely.geometry import Polygon,Point,LineString
from shapely.strtree import STRtree
R=1300
g=json.load(open(sys.argv[1]))
# la prova è tagliata a tasselli: qui si guarda la stessa zona del gioco, attorno a Piazza Libertà
CARTELLA=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','prova-udine')
indice=json.load(open(os.path.join(CARTELLA,'indice.json')))
T,L,P=indice['passo']*indice['celle'],indice['celle'],indice['passo']
tasselli={}
for nome in indice['tasselli']:
    i,j=map(int,nome.split('_'))
    if math.hypot((i+.5)*T,(j+.5)*T)<R+T: tasselli[i,j]=json.load(open(os.path.join(CARTELLA,nome+'.json')))
N=1301
def hfun(a):
    def h(x,z):
        gx=min(max((x+R)/2,0),N-1.001); gz=min(max((z+R)/2,0),N-1.001); i,j=int(gx),int(gz); fx,fz=gx-i,gz-j; k=j*N+i
        return ((a[k]*(1-fx)+a[k+1]*fx)*(1-fz)+(a[k+N]*(1-fx)+a[k+N+1]*fx)*fz)
    return h
gh=hfun(np.array(g['h'])/100)
# suolo della prova: stessi triangoli del disegno
def ph(x,z):
    i,j=int(x//T),int(z//T); q=tasselli[i,j]['quote']
    gx=min((x-i*T)/P,L-0.001); gz=min((z-j*T)/P,L-0.001); a_,b_=int(gx),int(gz); fx,fz=gx-a_,gz-b_; k=b_*(L+1)+a_
    a,b,c,e=q[k]/10,q[k+1]/10,q[k+L+1]/10,q[k+L+2]/10
    return a+(b-a)*fx+(c-a)*fz if fx+fz<=1 else e+(c-e)*(1-fx)+(b-e)*(1-fz)
def pairs(a,s=1): return [(a[i]/s,a[i+1]/s) for i in range(0,len(a),2)]
G=[(r['t'],r['w'],r['n'],pairs(r['p'])) for r in g['roads'] if not r['b']]
Gr=[pairs(a) for a in g['rings']]
D=[(t,w/10,n,pairs(p,10)) for t,w,n,p in indice['roads']]
D=[r for r in D if min(math.hypot(x,z) for x,z in r[3])<R]
Dr=[pairs(c['r'][0],10) for t in tasselli.values() for c in t['buildings'] if math.hypot(c['r'][0][0],c['r'][0][1])<14500]
def misura(roads,rings,h):
    polys=[Polygon(r) for r in rings if len(r)>2]; T=STRtree(polys)
    def dentro(x,z):
        p=Point(x,z); return any(polys[i].contains(p) for i in T.query(p))
    auto=[(t,w,n,LineString(p)) for t,w,n,p in roads if t<=2 and len(p)>1]
    tot=sum(l.intersection(Point(0,0).buffer(R-30)).length for *_,l in auto)
    camp=inv=strette=trav=0; scarti=gradini=salti=0
    # per le curve e le larghezze contano le vie intere: stessi criteri di unione per i due
    classe={0:'primary',1:'secondary',2:'residential'}
    intere=so.vie(so.archi([(classe[t],None,n,l) for t,w,n,l in auto]))
    zig=0
    for s in intere:
        l=LineString(s['p']); 
        if l.length<30: continue
        pts=[np.array(l.interpolate(x).coords[0]) for x in np.arange(0,l.length,5)]
        hd=[math.atan2(*(b-a)[::-1]) for a,b in zip(pts,pts[1:])]
        dv=[math.remainder(b-a,2*math.pi) for a,b in zip(hd,hd[1:])]
        ultimo=None
        for i,v in enumerate(dv):
            if abs(v)>math.radians(6):
                if ultimo and ultimo[1]*v<0 and i-ultimo[0]<=5: zig+=1
                ultimo=(i,v)
    for t,w,n,p in roads:
        if t>2 or len(p)<2: continue
        l=LineString(p)
        prec=None; ps=None
        for x in np.arange(1,l.length,4):
            c=l.interpolate(x); a=l.interpolate(max(0,x-1)); b=l.interpolate(min(l.length,x+1))
            if math.hypot(c.x,c.y)>R-30: continue
            ux,uz=b.x-a.x,b.y-a.y; m=math.hypot(ux,uz) or 1; nx,nz=-uz/m,ux/m
            camp+=1
            lato=w/2-0.25
            inv+=any(dentro(c.x+nx*s*lato,c.y+nz*s*lato) for s in (-1,0,1))
            strette+=w<5
            trav+=abs(h(c.x+nx*lato,c.y+nz*lato)-h(c.x-nx*lato,c.y-nz*lato))/(2*lato)>0.05
        # salite: tratti di 8 m
        xs=np.arange(0,l.length+0.01,8)
        if len(xs)>2:
            hs=[h(*l.interpolate(x).coords[0]) for x in xs]
            s=np.diff(hs)/8
            gradini+=int(np.sum(np.abs(np.diff(s))>0.06))
    km=tot/1000
    return {'km di strade per auto':round(km,1),'larghezza media':round(sum(w*LineString(p).length for t,w,n,p in roads if t<=2 and len(p)>1)/sum(LineString(p).length for t,w,n,p in roads if t<=2 and len(p)>1),1),
      'zig-zag per km':round(zig/km,1),'punti con una casa sulla carreggiata %':round(100*inv/camp,1),
      'carreggiata sotto 5 m %':round(100*strette/camp,1),'pendenza di traverso oltre 5 per cento %':round(100*trav/camp,1),
      'sbalzi di pendenza per km':round(gradini/km,1)}
esiti={nome:misura(*args) for nome,args in (('gioco di oggi',(G,Gr,gh)),('prova',(D,Dr,ph)))}
for nome,e in esiti.items(): print(nome,json.dumps(e,ensure_ascii=False))
p=esiti['prova']
# soglie per la prova: oltre, qualcosa nelle regole si è rotto
assert p['zig-zag per km']<1.5 and p['punti con una casa sulla carreggiata %']<0.5 and p['sbalzi di pendenza per km']<0.5, 'strade della prova peggiorate'
