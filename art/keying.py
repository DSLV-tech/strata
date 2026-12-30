# Shared by pack.py and pack_canyon.py: float image to RGBA, tight crop, sprite grading with a dark keyline
import numpy as np
from PIL import Image
from scipy import ndimage as nd
ss=lambda a,b,t:(lambda q:q*q*(3-2*q))(np.clip((t-a)/(b-a),0,1))
def img(a): return Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'),'RGBA')
def crop(i,p=3):
    b=i.getchannel('A').point(lambda v:255 if v>6 else 0).getbbox(); return i.crop((max(0,b[0]-p),max(0,b[1]-p),min(i.width,b[2]+p),min(i.height,b[3]+p)))
def ink(i):
    q=np.asarray(i).astype(float)/255; l=q[...,:3].mean(2); q[...,:3]=np.clip((q[...,:3]-.42)*1.18+.42,0,1); l=l[...,None]; q[...,:3]=np.clip(l+(q[...,:3]-l)*1.2,0,1)
    a=q[...,3]; inner=nd.minimum_filter(a,3); out=np.maximum(a,nd.gaussian_filter(nd.maximum_filter(a,3),.5)); q[...,:3]=(q[...,:3]*(.25+.75*inner[...,None]))*a[...,None]+np.array([.02,.03,.05])*(1-a[...,None]); q[...,3]=out; return img(q)
