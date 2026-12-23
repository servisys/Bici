# Scarica da ambientCG (CC0) le texture ripetibili in assets/materiali e scrive data/materiali.json
import json,urllib.request,io,zipfile
from PIL import Image,ImageDraw,ImageStat,ImageOps,ImageEnhance
UA={'User-Agent':'udine-facades/1.0'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=120).read()
import os; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'); OUT=os.path.join(ROOT,'assets','materiali'); import os; os.makedirs(OUT,exist_ok=True)
M={   # porfido: sostituito dalla foto vera, vedi pavimento.py
 'intonaco':('Plaster002',2.0),'pietra':('Bricks076A',2.0),'mattoni':('Bricks097',1.5),'coppi':('RoofingTiles012A',2.5),
'lastre':('PavingStones128',2.5),'asfalto':('Asphalt031',2.5),'erba':('Grass004',1.4),'ghiaia':('Gravel022',1.5),'terra':('Ground106',2.5)}
listing=[]
for i,(n,(a,est)) in enumerate(M.items()):
    r=json.loads(get(f'https://ambientcg.com/api/v2/full_json?id={a}&include=dimensionsData'))['foundAssets'][0]
    cm=r.get('dimensionX') or 0
    z=zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip')))
    im=Image.open(io.BytesIO(z.read(next(x for x in z.namelist() if x.endswith('_Color.jpg'))))).convert('RGB')
    im=im.resize((512,512),Image.LANCZOS) if im.width==im.height else ImageOps.fit(im,(512,512))
    if n in ('coppi','pietra','porfido','lastre'):   # rilievo cotto nel colore
        import numpy as np
        def part(k): return Image.open(io.BytesIO(z.read(next(x for x in z.namelist() if x.endswith(k))))).convert('RGB').resize((512,512),Image.LANCZOS)
        nm=np.asarray(part('_NormalGL.jpg'),np.float32)/127.5-1
        L=np.array([-.45,.65,.6],np.float32); L/=np.linalg.norm(L)
        sh=np.clip(1+((nm@L)-L[2])*(1.0 if n=='coppi' else .5),.35,1.4)
        if any(x.endswith('_AmbientOcclusion.jpg') for x in z.namelist()): sh*=.4+.6*np.asarray(part('_AmbientOcclusion.jpg').convert('L'),np.float32)/255
        gain={'pietra':1.55,'lastre':1.0,'porfido':1.05,'coppi':1.1}[n]
        im=Image.fromarray(np.clip(np.asarray(im,np.float32)*sh[...,None]*gain,0,255).astype(np.uint8))
    if n=='intonaco':   # chiaro e neutro, perché il gioco lo tinge
        g=ImageOps.grayscale(im); m=ImageStat.Stat(g).mean[0]; im=g.point(lambda v:max(0,min(255,int(232+(v-m)*1.0)))).convert('RGB')
    q=85
    while True:
        im.save(f'{OUT}/{n}.jpg',quality=q,subsampling=2)
        if os.path.getsize(f'{OUT}/{n}.jpg')<=122000 or q<=40: break
        q-=5
    listing.append({'nome':n,'file':f'assets/materiali/{n}.jpg','metri':round(cm/100,2) if cm else est,'metri_stimati':not cm,'fonte':f'https://ambientcg.com/a/{a}','autore':'ambientCG','licenza':'CC0 1.0'})
    print(n,a,cm,os.path.getsize(f'{OUT}/{n}.jpg')//1024,'KB',im.size)
listing+=[e for e in json.load(open(os.path.join(ROOT,'data','materiali.json'))) if e['nome'] in ('porfido','lastre-piazza')]
json.dump(listing,open(os.path.join(ROOT,'data','materiali.json'),'w'),indent=1,ensure_ascii=False)
