# Level II art, downloaded only when that level is chosen: a strip that fills the free rows of the 2048 atlas, four walls, their masks.
import json,os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from keying import img,crop,ink,ss
A=os.path.dirname(os.path.abspath(__file__)); O=os.path.join(A,'..','assets'); S={}
base=json.load(open(O+'/atlas.json')); top=max(v[1]+v[3] for v in base.values())+4
for n in 'heli battery radar_base radar_dish truck dam turbine turbine_open reactor guard_hull'.split():
    i=ink(Image.open(f'{A}/render/{n}.png').convert('RGBA'))
    if n=='guard_hull': i=i.resize((810,396),Image.LANCZOS)
    S[n]=crop(i) if n in('heli','truck','dam') else i
# the same jet in desert paint: blue panels turn to sand, cockpit and dark lines stay
x,y,w,h=base['player']; p=np.asarray(Image.open(O+'/atlas.webp').convert('RGBA').crop((x,y,x+w,y+h))).astype(float)/255; r,g,b=p[...,0],p[...,1],p[...,2]; l=(r*.3+g*.55+b*.15)[...,None]
blue=ss(.04,.22,b-r)[...,None]; q=p.copy(); q[...,:3]=np.clip(p[...,:3]*(1-blue)+blue*np.clip(l*1.45+.05,0,1)*np.array([.93,.80,.60]),0,1); q[...,:3]=q[...,:3]*.8+(q[...,:3]*np.array([1.05,.97,.84]))*.2; S['player_sand']=img(q)
W=2048; H=2048-top; at=Image.new('RGBA',(W,H)); X=2; Y=0; hh=0; J={}
for n,i in sorted(S.items(),key=lambda k:-k[1].height):
    if X+i.width+2>W: X=2; Y+=hh+4; hh=0
    assert Y+i.height<=H,(n,Y+i.height,H); at.paste(i,(X,Y)); J[n]=[X,Y+top,i.width,i.height]; X+=i.width+4; hh=max(hh,i.height)
at.save(O+'/canyon.webp',quality=88,method=6,alpha_quality=92); json.dump(J,open(O+'/canyon.json','w')); print('strip',at.size,'at',top)
M=json.load(open(A+'/../src/masks.json'))[:4]
for t in range(4,8):
    i=np.asarray(Image.open(f'{A}/render/land{t}.png').convert('RGB')).astype(float)/255; h=np.load(f'{A}/render/land{t}.npy'); lo=h
    h=nd.zoom(h,(i.shape[0]/h.shape[0],i.shape[1]/h.shape[1]),order=1); lum=i.mean(2)
    # walls stay opaque; on the river bed only their shadow is kept, over the live ground
    a=ss(-.10,-.012,h); sun=np.percentile(lum[h<-.12],75); sh=np.clip(1-nd.gaussian_filter(lum,3)/sun,0,.62)*ss(.10,.22,1-nd.gaussian_filter(lum,3)/sun); al=a+(1-a)*sh
    c=lum[...,None]*.02+i*.98; c=c*np.array([1.0,.93,.88])*(a/np.maximum(al,1e-3))[...,None]; img(np.dstack([c,al])).save(f'{O}/land{t}.webp',quality=76,method=6)
    m=(lo>.05).astype(float).reshape(80,15,40,15).mean((1,3))>.5; M.append([''.join('1' if v else '0' for v in r) for r in m]); free=[(~r).sum()*10 for r in m]; print('land',t,'width min/mean',min(free),round(np.mean(free)))
json.dump(M,open(A+'/../src/masks.json','w'))
