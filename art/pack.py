# Keys the player art, bakes glows/explosions/clouds, packs one 2048 atlas. python art/pack.py
import json,os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from keying import img,crop,ink,ss
A=os.path.dirname(os.path.abspath(__file__)); O=os.path.join(A,'..','assets'); R=np.random.default_rng(7); S={}
def grid(w,h): y,x=np.mgrid[0:h,0:w]; return (x+.5)/w*2-1,(y+.5)/h*2-1
def fbm(h,w,s,o=5):
    t=np.zeros((h,w))
    for k in range(o): n=nd.gaussian_filter(R.standard_normal((h,w)),s/2**k,mode='wrap'); t+=n/n.std()*.55**k
    return t/t.std()
def lay(alpha,*stops):   # colour by intensity
    xs=[s[0] for s in stops]; return np.dstack([np.interp(alpha,xs,[s[1][c] for s in stops]) for c in range(3)])
# player: remove magenta, un-mix the spill on edge pixels
p=np.asarray(Image.open(A+'/src/player.webp').convert('RGB')).astype(float)/255; m=np.minimum(p[...,0],p[...,2])-p[...,1]
a=1-ss(.12,.75,m); a=nd.minimum_filter(a,3)*.5+a*.5; rgb=np.clip((p-(1-a[...,None])*np.array([1,0,1]))/np.maximum(a[...,None],.05),0,1)
ex=np.clip(np.minimum(rgb[...,0],rgb[...,2])-rgb[...,1]-.03,0,1); rgb[...,0]-=ex; rgb[...,2]-=ex; pl=crop(img(np.dstack([rgb,a]))); S['player']=pl.resize((288,round(288*pl.height/pl.width)),Image.LANCZOS)
for n in 'interceptor corvette drone turret_base turret_head cargo missile boss_hull boss_gen boss_gen_dead boss_core boss_core_open rock0 rock1 rock2 rock3 rock4'.split():
    i=Image.open(f'{A}/render/{n}.png').convert('RGBA'); i=ink(i) if n[:4]!='rock' else i; S[n]=i if n[:4]=='boss' or n[:6]=='turret' else crop(i)
x,y=grid(64,64); r=np.hypot(x,y); g=np.clip(1-r,0,1)**2.2; S['glow']=img(np.dstack([np.ones((64,64,3)),g])); S['white']=Image.new('RGBA',(8,8),'white')
S['blob']=img(np.dstack([np.ones((64,64,3)),np.exp(-(r/.42)**2)*(1-ss(.8,1,r))]))
def drop(w,h,glow,mid,L=.62):
    x,y=grid(w,h); x=x*w/h; t=np.clip((y+.62)/1.4,0,1); rad=.17*np.sqrt(np.clip(t*7,0,1))*(1-t)**.62; d=np.abs(x)-rad; d=np.where(y<-.62,np.hypot(x,y+.62),d); d=np.where(y>.78,np.hypot(x,y-.78),d)
    core=ss(.035,-.045,d); al=np.clip(core+np.exp(-np.maximum(d,0)/.07)*.75*(1-ss(.8,1,np.maximum(np.abs(x)*h/w,np.abs(y)))),0,1); return img(np.dstack([lay(ss(.045,-.125,d),(0,glow),(.42,mid),(.8,(1,1,1))),al]))
S['b_low']=drop(48,80,(1,.36,.02),(1,.72,.2)); S['b_high']=drop(48,112,(.75,.05,1),(1,.5,1)); S['shot']=drop(40,128,(.0,.62,1),(.5,.96,1)); S['flame']=drop(48,128,(.08,.45,1),(.5,.85,1)).transpose(Image.FLIP_TOP_BOTTOM).transpose(Image.FLIP_TOP_BOTTOM)
x,y=grid(256,256); r=np.hypot(x,y); th=np.arctan2(y,x)
S['ring']=img(np.dstack([np.ones((256,256,3)),np.clip(np.exp(-((r-.86)/.022)**2)+.35*np.exp(-((r-.86)/.07)**2),0,1)]))
w=sum(np.sin(th*k+R.random()*6)*.012 for k in(3,5,8)); al=np.exp(-((r-.80-w)/.02)**2)+.7*np.exp(-((r-.84+w*1.6)/.012)**2)+.3*np.exp(-((r-.8)/.09)**2); al*=.6+.4*np.sin(th*2+1); S['plasma']=img(np.dstack([lay(np.clip(al,0,1),(0,(.2,.7,1)),(1,(1,1,1))),al*(1-ss(.94,1,r))]))
n=fbm(256,256,9); al=(np.exp(-((r-.68-n*.035)/.06)**2)*.8+np.exp(-((r-.84-n*.03)/.03)**2)*.35)*ss(-1.6,1,n); S['foam']=img(np.dstack([np.ones((256,256,3)),al*(1-ss(.9,1,r))]))
n=fbm(128,128,14); x,y=grid(128,128); r=np.hypot(x,y); al=ss(.0,.75,1-r+n*.16)*(1-ss(.8,1,r)); S['smoke']=img(np.dstack([np.repeat((.75+.18*n-.18*(x+y))[...,None],3,2),al]))
x,y=grid(128,256); t=(y+1)/2; al=(np.exp(-((np.abs(x)-.12-t*.6)/.07)**2)*.9+np.exp(-(x/(.1+.35*t))**2)*.35)*(1-t)**1.2*ss(0,.06,t); al*=np.clip(.75+.3*fbm(256,128,5),0,1.3); S['wake']=img(np.dstack([np.ones((256,128,3)),al]))
x,_=grid(128,8); q=np.abs(x); c=ss(.62,.12,q); S['beam']=img(np.dstack([lay(c,(0,(1,.45,.02)),(.5,(1,.8,.25)),(1,(1,1,.92))),np.clip(ss(.7,.55,q)+(1-q)**2*.6,0,1)])); S['laser']=img(np.dstack([lay(ss(.5,.1,q),(0,(.8,.1,1)),(1,(1,1,1))),np.clip(ss(.45,.25,q)+(1-q)**2.5*.7,0,1)]))
def hexa(c1,c2,shield):
    x,y=grid(96,96); d=np.maximum(np.abs(x),np.abs(x)*.5+np.abs(y)*.87) if not shield else np.maximum(np.abs(x)*1.1,np.where(y>0,np.abs(x)*.95+y*.72,-y))
    body=ss(.60,.56,d); rim=body*ss(.44,.5,d); inn=np.exp(-(np.hypot(x,y)/.3)**2); base=np.array(c2)*(.35+.4*(1-(x+y)[...,None])*.5); col=base*(1-rim[...,None])+np.array(c1)*rim[...,None]; col=col*(1-inn[...,None])+inn[...,None]; return img(np.dstack([col,np.clip(body+.6*np.clip(1-d,0,1)**1.6,0,1)]))
S['p_core']=hexa((1,.85,.35),(1,.45,.05),0); S['p_shield']=hexa((.75,.97,1),(.1,.55,.95),1)
# explosion: small advected fluid (radial blast + curl noise), fire cooling into lit smoke
def blast():
    n=176; x,y=grid(n,n); r=np.hypot(x,y)+1e-4; q=fbm(n,n,11,5); dens=np.clip(1.3-(r-q*.05)/.17,0,1)*np.clip(.80+.22*fbm(n,n,6,4),.25,1.2); temp=dens.copy(); cool=np.clip(1+fbm(n,n,14)*.35,.4,1.8)
    def curl(s): gy,gx=np.gradient(fbm(n,n,s,3)); k=1/np.hypot(gx,gy).std(); return gy*k,-gx*k
    (c1x,c1y),(c2x,c2y)=curl(20),curl(8); Y,X=np.mgrid[0:n,0:n].astype(float)
    for f in range(24):
        for _ in range(3):
            t=(f*3+_)/72; sp=3.4*np.exp(-t*7)+.10; rad=np.clip(r/.16,0,1)*sp; am=(.16+1.25*np.exp(-t*6))
            u=x/r*rad+(c1x*.55+c2x*.40)*am; v=y/r*rad+(c1y*.55+c2y*.40)*am; dens,temp=[nd.map_coordinates(z,[Y-v,X-u],order=3,mode='constant',prefilter=True).clip(0,1.3) for z in(dens,temp)]
            temp*=1-.034*cool*(1+t*1.4)
        t=(f+.5)/24; d=ss(t*.62,t*.62+.34,dens); gy,gx=np.gradient(nd.gaussian_filter(dens,1.5)); lit=np.clip(.55+(gx+gy)*7,.15,1.25); smoke=np.array([.30,.27,.26])*lit[...,None]*(1-.25*t)
        h=np.clip(temp*1.22,0,1)**1.05; fire=lay(h,(0,(.10,.03,.02)),(.18,(.55,.10,.02)),(.36,(1,.34,.03)),(.58,(1,.70,.16)),(.80,(1,.95,.62)),(1,(1,1,.95))); w=ss(.05,.30,h)[...,None]
        S[f'ex{f:02d}']=img(np.dstack([smoke*(1-w)+fire*w,d*(1-ss(.55,1,t))*(1-ss(.84,.98,r))]))
blast()
x,y=grid(96,96); r=np.hypot(x,y); st=np.exp(-np.abs(x)*26)*np.clip(1-np.abs(y),0,1)**2+np.exp(-np.abs(y)*26)*np.clip(1-np.abs(x),0,1)**2+np.exp(-(r/.16)**2); S['star']=img(np.dstack([np.ones((96,96,3)),np.clip(st,0,1)*(1-ss(.85,1,r))]))
# weapons: bolts stay in the cool half of the wheel, orange and magenta belong to the enemy
S['s_fan']=drop(36,96,(.25,.9,.05),(.75,1,.4)); S['s_pierce']=drop(56,176,(.15,.45,1),(.75,.9,1)); S['s_seek']=drop(48,72,(0,.85,.55),(.6,1,.85))
from PIL import ImageDraw
def crate(n,c1,c2,lines,dot=None):
    i=hexa(c1,c2,0).resize((384,384),Image.LANCZOS); d=ImageDraw.Draw(i)
    for a in lines: d.line([(192+x*4,192+y*4) for x,y in a],fill=(4,20,30,255),width=22,joint='curve')
    if dot: d.ellipse((132,132,252,252),outline=(4,20,30,255),width=18); d.ellipse((178,178,206,206),fill=(4,20,30,255))
    S[n]=i.resize((96,96),Image.LANCZOS)
crate('p_fan',(.85,1,.5),(.3,.75,.1),[[(0,15),(0,-17)],[(-4,15),(-15,-12)],[(4,15),(15,-12)]])
crate('p_pierce',(.8,.92,1),(.2,.4,.95),[[(0,18),(0,-14)],[(-10,-6),(0,-18),(10,-6)],[(-14,7),(14,7)]])
crate('p_seek',(.7,1,.9),(.05,.65,.5),[[(0,-21),(0,-13)],[(0,21),(0,13)],[(-21,0),(-13,0)],[(21,0),(13,0)]],1)
# shelf pack
W=2048; at=Image.new('RGBA',(W,W)); X=Y=2; H=0; J={}
for n,i in sorted(S.items(),key=lambda k:-k[1].height):
    if X+i.width+2>W: X=2; Y+=H+4; H=0
    assert Y+i.height<W,n; at.paste(i,(X,Y)); J[n]=[X,Y,i.width,i.height]; X+=i.width+4; H=max(H,i.height)
print('atlas used',Y+H); at.save(O+'/atlas.webp',quality=90,method=6,alpha_quality=95); json.dump(J,open(O+'/atlas.json','w'))
# land: only the shallows and the coast stay opaque, the live water shader shows elsewhere
for t in range(4):
    i=np.asarray(Image.open(f'{A}/render/land{t}.png').convert('RGB')).astype(float)/255; h=np.load(f'{A}/render/land{t}.npy'); h=nd.zoom(h,(i.shape[0]/h.shape[0],i.shape[1]/h.shape[1]),order=1)
    lum=i.mean(2); a=ss(-.15,-.03,h); yy=np.arange(i.shape[0])/i.shape[0]; a*=(ss(0,.05,yy)*ss(1,.95,yy))[:,None]; i=lum[...,None]*.12+i*.88; img(np.dstack([i*.92,a])).save(f'{O}/land{t}.webp',quality=80,method=6)
# clouds: union of spheres lit from the upper left, crisp billows with translucent rims
M=704; C=Image.new('RGBA',(M*2,M*2))
for k in range(4):
    N=M; x,y=grid(N,N); h=np.zeros((N,N)); kids=[(R.normal(0,.24),R.normal(0,.13),R.uniform(.15,.29)) for _ in range(16)]; al=list(kids)
    for lv,m in((0,5),(1,3)): al+=[(cx+np.cos(q)*r*.88,cy+np.sin(q)*r*.78,r*R.uniform(.28,.5)) for cx,cy,r in list(al) for q in R.uniform(0,6.28,m)]
    for cx,cy,r in al:
        if r<.02: continue
        a0,a1,b0,b1=[int(np.clip((v+1)/2*N,0,N)) for v in(cx-r,cx+r,cy-r,cy+r)]; X=x[b0:b1,a0:a1]; Y=y[b0:b1,a0:a1]; h[b0:b1,a0:a1]=np.maximum(h[b0:b1,a0:a1],np.sqrt(np.clip(r*r-(X-cx)**2-(Y-cy)**2,0,None))*(1+.3*r))
    n=fbm(N,N,13,6); body=nd.gaussian_filter(h,2.0)+n*.0042*(h>0); near=ss(0,.05,nd.gaussian_filter(h,16)); a=ss(.012,.17,body+n*.018)*near*(1-ss(.84,.98,np.maximum(np.abs(x),np.abs(y)))); gy,gx=np.gradient(nd.gaussian_filter(body,1.8)*N/2); l=np.clip((gx*.62+gy*.64+.72)/np.sqrt(1+gx**2+gy**2),0,1.2)*.72+.28*np.clip(h*3.2,0,1); occ=np.clip(.72+(nd.gaussian_filter(h,3)-nd.gaussian_filter(h,22))*5,.62,1.08)
    C.paste(img(np.dstack([lay(l*occ,(0,(.36,.45,.58)),(.4,(.66,.72,.79)),(.72,(.96,.93,.87)),(1.0,(1,.99,.95))),a*.97])),(N*(k%2),N*(k//2)))
C.save(O+'/clouds.webp',quality=82,method=6)
# sea: tileable wind-wave spectrum. RG = slope, B = height, sampled at two scales by the water shader
N=512; k=np.fft.fftfreq(N,1/N); KX,KY=np.meshgrid(k,k); K=np.hypot(KX,KY)+1e-6; al=(KX*.45+KY*.89)/K; P=np.exp(-(3.5/K)**2)/K**3.4*(.12+al**2)*np.exp(-(K/42)**2); h=np.fft.ifft2(np.sqrt(P)*np.exp(1j*R.uniform(0,6.283,(N,N)))).real; h/=h.std(); h=h+.16*(h*h-1); gx=(np.roll(h,-1,1)-np.roll(h,1,1)); gy=(np.roll(h,-1,0)-np.roll(h,1,0)); g=max(gx.std(),gy.std())
Image.fromarray((np.clip(np.dstack([.5+gx/g*.15,.5+gy/g*.15,.5+h*.15]),0,1)*255).astype('u1')).save(O+'/waves.webp',lossless=True,method=6)
