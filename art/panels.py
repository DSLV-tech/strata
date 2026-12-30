# Hard-surface panel map (R tone per panel, G engraved lines/vents, B rivets). Projected from above, mirrored on x.
import numpy as np
from PIL import Image
import os
R=np.random.default_rng(12); N=1024; tone=np.full((N,N),.5); line=np.zeros((N,N)); riv=np.zeros((N,N))
def split(x0,y0,x1,y1,d):
    w,h=x1-x0,y1-y0
    if d==0 or min(w,h)<54 or (d<4 and R.random()<.16): return leaf(x0,y0,x1,y1)
    f=R.choice([.3,.38,.5,.62,.7])
    if w*R.uniform(.7,1.4)>h: m=int(x0+w*f); split(x0,y0,m,y1,d-1); split(m,y0,x1,y1,d-1)
    else: m=int(y0+h*f); split(x0,y0,x1,m,d-1); split(x0,m,x1,y1,d-1)
def leaf(x0,y0,x1,y1):
    w,h=x1-x0,y1-y0; tone[y0:y1,x0:x1]=R.choice([.32,.44,.5,.5,.5,.56,.72]); line[y0:y0+3,x0:x1]=1; line[y0:y1,x0:x0+3]=1
    k=R.random()
    if min(w,h)>60 and k<.34:   # inset hatch with cut corners
        a=14; line[y0+a:y0+a+2,x0+a+8:x1-a-8]=.8; line[y1-a:y1-a+2,x0+a+8:x1-a-8]=.8; line[y0+a+8:y1-a-8,x0+a:x0+a+2]=.8; line[y0+a+8:y1-a-8,x1-a:x1-a+2]=.8
        for i in range(8):
            for px,py in((x0+a+i,y0+a+8-i),(x1-a-i,y0+a+8-i),(x0+a+i,y1-a-8+i),(x1-a-i,y1-a-8+i)): line[py:py+2,px:px+2]=.8
    elif min(w,h)>44 and k<.52:  # louvres
        cx,cy=(x0+x1)//2,(y0+y1)//2
        for j in range(-2,3): line[cy+j*8:cy+j*8+4,cx-15:cx+15]=1
    elif w>50 and h>50:
        for px in range(x0+10,x1-6,16): riv[y0+8:y0+11,px:px+3]=1; riv[y1-9:y1-6,px:px+3]=1
split(0,0,N,N,7)
Image.fromarray((np.dstack([tone,line,riv])*255).astype('u1')).save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'src','panels.png'))
