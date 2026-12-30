# Cuts the supplied logo out of its dark background: full emblem for the title, wordmark for the HUD.
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
A=os.path.dirname(os.path.abspath(__file__)); O=A+'/../assets/'
im=np.asarray(Image.open(A+'/src/logo.webp').convert('RGB')).astype(float)/255; ss=lambda a,b,t:(lambda q:q*q*(3-2*q))(np.clip((t-a)/(b-a),0,1))
mx=im.max(2); lum=im.mean(2)
def cut(core,grow,glow,box,w,name):
    body=nd.binary_fill_holes(nd.binary_closing(core,iterations=3)); body=nd.binary_opening(body,iterations=1); solid=nd.gaussian_filter(nd.binary_dilation(body,iterations=grow).astype(float),1.1)
    a=np.maximum(solid,ss(.20,.62,mx)*glow); a=np.clip(a,0,1); x0,y0,x1,y1=box
    o=Image.fromarray((np.dstack([im,a])*255).astype('u1'),'RGBA').crop(box); o=o.resize((w,round(w*(y1-y0)/(x1-x0))),Image.LANCZOS); o.save(O+name,quality=92,method=6); print(name,o.size)
cut(mx>.40,2,1.0,(60,80,1284,676),1224,'logo.webp')
word=mx>.47; word[:311]=0; word[489:]=0; lab,n=nd.label(nd.binary_closing(word,iterations=2)); size=nd.sum(word,lab,range(1,n+1)); word=np.isin(lab,[i+1 for i,s in enumerate(size) if s>350])
im2=im.copy(); cut(word,4,0,(104,304,1240,494),620,'wordmark.webp')
