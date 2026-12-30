# Social preview, 1200x630: Gemini scene (art/src/share-scene.jpg) + original logo -> assets/share.jpg
import os
from PIL import Image, ImageFilter
A=os.path.dirname(os.path.abspath(__file__)); O=os.path.dirname(A)+'/assets/'; W,H=1200,630
c=Image.open(A+'/src/share-scene.jpg').convert('RGB'); h=round(W*c.height/c.width); c=c.resize((W,h),Image.LANCZOS).crop((0,12,W,12+H))
l=Image.open(O+'logo.webp').convert('RGBA'); w=530; l=l.resize((w,round(w*l.height/l.width)),Image.LANCZOS); x,y=26,190
m=Image.new('L',(W,H)); m.paste(l.getchannel('A'),(x,y+6)); m=m.filter(ImageFilter.GaussianBlur(16)).point(lambda v:int(v*.75)); c.paste((2,12,20),(0,0,W,H),m)
c.paste(l,(x,y),l); c.save(O+'share.jpg',quality=88,optimize=True,progressive=True); print(c.size,os.path.getsize(O+'share.jpg')//1024,'KB')
