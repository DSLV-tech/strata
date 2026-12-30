# blender -b -P art/render_land.py -- <tile>   tiles: 0,1 open sea isles / 2,3 rocky gorge / 4,5 wide canyon / 6,7 narrow canyon
import bpy,sys,os,math,numpy as np
T=int(sys.argv[-1]); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'render')
R=np.random.default_rng(40+T); NX,NY=600,1200; x=np.linspace(0,1,NX); y=np.linspace(0,2,NY); X,Y=np.meshgrid(x,y)
def vn(f):
    g=R.random((int(2*f)+3,int(f)+3)); u=X*f; v=Y*f; i=u.astype(int); j=v.astype(int); a=u-i; b=v-j; a=a*a*(3-2*a); b=b*b*(3-2*b)
    return (g[j,i]*(1-a)+g[j,i+1]*a)*(1-b)+(g[j+1,i]*(1-a)+g[j+1,i+1]*a)*b
def fbm(f,o=5): return sum(vn(f*2**k)*.5**k for k in range(o))/sum(.5**k for k in range(o))-.5
ss=lambda a,b,t:(lambda q:q*q*(3-2*q))(np.clip((t-a)/(b-a),0,1))
warp=fbm(3)*.42+fbm(14,4)*.09
if T<2:
    d=np.full_like(X,-1.)
    for cx,cy,r in ([(.02,.62,.24),(1.0,1.4,.27),(.93,1.02,.07),(.2,.95,.05)] if T==0 else [(1.02,.55,.26),(-.02,1.35,.25),(.16,1.68,.06),(.8,.3,.05)]): d=np.maximum(d,r-np.hypot(X-cx,(Y-cy)*.8))
else:
    ph=T*1.7; cl=.17+.07*np.sin(Y*3.3+ph); cr=.17+.07*np.sin(Y*2.7+ph*2.1+2); d=np.maximum(cl-X,X-1+cr)-.45*(1-ss(0,.24,Y))-.45*(1-ss(0,.24,2-Y))
d=d+warp*(.55 if T<2 else .5)
CAN=T>3
if CAN:   # walls run through the tile edges: near both ends every canyon tile shares one width and one noise
    R0=np.random.default_rng(99); Yc=np.where(Y<1,Y,Y-2)+2
    def cn(f):
        g=R0.random((int(4*f)+3,int(f)+3)); u=X*f; v=Yc*f; i=u.astype(int); j=v.astype(int); a=u-i; b=v-j; a=a*a*(3-2*a); b=b*b*(3-2*b); return (g[j,i]*(1-a)+g[j,i+1]*a)*(1-b)+(g[j+1,i]*(1-a)+g[j+1,i+1]*a)*b
    e=ss(.44,.12,np.minimum(Y,2-Y)); w0=(sum(cn(5*2**k)*.5**k for k in range(5))/1.94-.5)
    ph=T*2.1; k=np.pi*Y; sw=np.sin(k*2+ph)
    if T<6: cl=.12+.045*sw; cr=.12+.045*np.sin(k*2+ph*1.7+1)
    elif T==6: cl=.22+.05*sw; cr=.22+.05*np.sin(k*3+ph)
    else: cl=.21+.10*np.sin(k*2); cr=.21-.10*np.sin(k*2)
    cl=cl*(1-e)+.17*e; cr=cr*(1-e)+.15*e; d=np.maximum(cl-X,X-1+cr)+(warp*(1-e)*.8+w0*e*.15)
rid=1-np.abs(fbm(7,5))*4; cliff=ss(.025,.06 if T>1 else .085,d+fbm(20,3)*.02)*(.20 if T>1 else .13)
h=np.where(d<0,d*1.1,np.minimum(d*.35,.012)+cliff*(.65+.5*rid)+ss(.05,.25,d)*.12)
if CAN:   # stepped sandstone: ledges and sheer faces
    p=np.clip((d+fbm(18,3)*.02)/.17,0,1)*5; st=(np.floor(p)+ss(.0,.38,p-np.floor(p)))/5; h=np.where(d<0,d,st*.30+(fbm(9,5))*.05*ss(0,.03,d)+.004)
np.save(os.path.join(OUT,'land%d.npy'%T),h[::-1].astype('f4'))
S=4.; z=np.maximum(h,-.004)*S; gy,gx=np.gradient(z,S*2/NY,S/NX); slope=np.hypot(gx,gy)
c=lambda *a:np.array(a)[None,None,:]; mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
n1=fbm(10)+.5; n2=fbm(40,3)+.5; n3=fbm(5)+.5
sea=mix(c(.012,.13,.17),c(.05,.36,.36),ss(-.16,-.015,h)); sea=mix(sea,c(.03,.13,.12),ss(.54,.62,n1)*ss(-.13,-.05,h)*.7)
sea=mix(sea,c(.42,.62,.55),ss(-.022,-.004,h)*.8)
strata=.5+.5*np.sin(h*260+n1*7); rock=mix(c(.10,.075,.055),c(.36,.27,.19),np.clip(n2*.8+strata*.3-.1,0,1)); grass=mix(c(.03,.075,.015),c(.12,.19,.045),n2)
lc=mix(rock,grass,ss(.9,.45,slope)*ss(.05,.075,h)); lc=mix(c(.55,.42,.25)*(.85+.3*n2[...,None]),lc,ss(.012,.03,h)); col=mix(sea,lc,ss(-.002,.002,h))
foam=np.exp(-((h+.003+.004*(n1-.5))/.0035)**2)*ss(.35,.6,n2+.12); col=mix(col,c(.85,.92,.9),foam*.85)
if CAN:
    pal=np.array([(.20,.075,.04),(.34,.15,.075),(.25,.095,.05),(.42,.22,.12),(.30,.12,.06),(.46,.28,.17),(.36,.17,.09)]); q=np.clip(h,0,1)*62+n1*2.2+fbm(4,3)*3; i0=np.floor(q).astype(int)%7; t=ss(.55,1,q-np.floor(q))[...,None]; rock=pal[i0]*(1-t)+pal[(i0+1)%7]*t
    sand=c(.30,.18,.105)*(.78+.44*n2[...,None]); top=mix(c(.40,.25,.15),c(.29,.17,.095),n1)*(.8+.4*n2[...,None])
    col=mix(rock*(.8+.4*n2[...,None]),top,ss(.7,.3,slope)*ss(.02,.06,h)*.75); col=mix(sand,col,ss(-.004,.012,h))
bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
def mesh(name,co,faces,color,rough=.95,bump=0):
    me=bpy.data.meshes.new(name); me.vertices.add(len(co)); me.vertices.foreach_set('co',co.astype('f4').ravel()); k=faces.shape[1]
    me.loops.add(faces.size); me.loops.foreach_set('vertex_index',faces.astype('i4').ravel()); me.polygons.add(len(faces)); me.polygons.foreach_set('loop_start',np.arange(0,faces.size,k,dtype='i4'))
    me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.ones(len(faces),bool)); at=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.c_[color,np.ones(len(color))].astype('f4').ravel())
    o=bpy.data.objects.new(name,me); s.collection.objects.link(o); m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; a=n.new('ShaderNodeVertexColor'); a.layer_name='Col'; b=n['Principled BSDF']; b.inputs['Roughness'].default_value=rough; b.inputs['Specular IOR Level'].default_value=.15
    
    L=m.node_tree.links; geo=n.new('ShaderNodeNewGeometry'); t1=n.new('ShaderNodeTexNoise'); t1.inputs['Scale'].default_value=16 if name=='land' else 40; t1.inputs['Detail'].default_value=10; t1.inputs['Roughness'].default_value=.68; L.new(geo.outputs['Position'],t1.inputs['Vector'])
    r=n.new('ShaderNodeMapRange'); r.inputs[1].default_value=.3; r.inputs[2].default_value=.7; r.inputs[3].default_value=.62; r.inputs[4].default_value=1.34; L.new(t1.outputs[0],r.inputs[0])
    sz=n.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'],sz.inputs[0]); up=n.new('ShaderNodeMapRange'); up.inputs[1].default_value=.0; up.inputs[2].default_value=.05; L.new(sz.outputs[2],up.inputs[0])
    fx=n.new('ShaderNodeMix'); fx.inputs[2].default_value=1; L.new(up.outputs[0],fx.inputs[0]); L.new(r.outputs[0],fx.inputs[3])
    sv=n.new('ShaderNodeVectorMath'); sv.operation='SCALE'; L.new(a.outputs[0],sv.inputs[0]); L.new(fx.outputs[0],sv.inputs['Scale']); L.new(sv.outputs[0],b.inputs['Base Color'])
    if name=='land':
        bm=n.new('ShaderNodeBump'); bm.inputs['Distance'].default_value=.05; L.new(t1.outputs[0],bm.inputs['Height']); L.new(up.outputs[0],bm.inputs['Strength']); L.new(bm.outputs[0],b.inputs['Normal'])
    me.materials.append(m); return o
idx=np.arange(NX*NY).reshape(NY,NX); F=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
mesh('land',np.stack([X*S,Y*S,z],-1).reshape(-1,3),F,col.reshape(-1,3))
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1); t=bpy.context.object; tv=np.array([v.co[:] for v in t.data.vertices]); tf=np.array([p.vertices[:] for p in t.data.polygons]); bpy.data.objects.remove(t)
ok=np.argwhere((h>.075)&(slope<.95)&(n3>.42)) if not CAN else np.argwhere((h>.2)&(slope<.5)&(n3>.5)); pk=ok[R.permutation(len(ok))[:260 if CAN else 9000]]; N=len(pk)
if N:
    r=R.uniform(.018,.045,N) if CAN else R.uniform(.016,.050,N)**1.0; jit=1+R.uniform(-.22,.22,(N,len(tv),1)); V=tv[None]*jit*r[:,None,None]; V[...,2]*=1.2; V+=np.stack([x[pk[:,1]]*S,y[pk[:,0]]*S,z[pk[:,0],pk[:,1]]+r*.4],-1)[:,None]
    g=(np.array([.10,.11,.045]) if CAN else np.array([.035,.10,.02]))*R.uniform(.55,1.7,(N,1))+np.array([.05,.03,0])*R.random((N,1)); mesh('trees',V.reshape(-1,3),(tf[None]+np.arange(N)[:,None,None]*len(tv)).reshape(-1,3),np.repeat(g,len(tv),0))
if CAN:   # fallen boulders at the foot of the walls
    ok=np.argwhere((d>-.045)&(d<.03)); pk=ok[R.permutation(len(ok))[:1500]]; N=len(pk); r=R.uniform(.008,.05,N)**1.15; V=tv[None]*(1+R.uniform(-.35,.35,(N,len(tv),1)))*r[:,None,None]; V+=np.stack([x[pk[:,1]]*S,y[pk[:,0]]*S,z[pk[:,0],pk[:,1]]+r*.3],-1)[:,None]
    mesh('boulders',V.reshape(-1,3),(tf[None]+np.arange(N)[:,None,None]*len(tv)).reshape(-1,3),np.repeat(np.array([.33,.15,.08])*R.uniform(.6,1.4,(N,1)),len(tv),0))
# palms along the beaches: eight drooping fronds each, they cast readable shadows on the sand
ok=np.argwhere((h>.009)&(h<.05)&(slope<.6)&(n3>.40)&(not CAN)); pk=ok[R.permutation(len(ok))[:170]]; PV=[];PF=[];PC=[]
for q,(j,i) in enumerate(pk):
    x0,y0,z0=x[i]*S,y[j]*S,z[j,i]+.10; sz=R.uniform(.065,.11); g0=np.array([.05,.13,.02])*R.uniform(.7,1.5)
    for k in range(9):
        a=k*math.tau/9+R.uniform(-.2,.2); ca,sa=math.cos(a),math.sin(a); o=len(PV)
        for t in range(5):
            u=t/4; rr=sz*u; wd=sz*.17*math.sin(math.pi*min(1,u*.9+.1)); zz=z0+.03*math.sin(u*2.6)-.05*u*u
            for sgn in(-1,1): PV.append((x0+ca*rr-sa*wd*sgn,y0+sa*rr+ca*wd*sgn,zz-.01*abs(sgn)*u)); PC.append(g0*(.6+.7*u)*(1 if sgn>0 else .72))
        for t in range(4): PF.append((o+t*2,o+t*2+1,o+t*2+3,o+t*2+2))
if len(PF): mesh('palms',np.array(PV),np.array(PF),np.array(PC))
if CAN:   # copies above and below, so the neighbours' shadows cross the edges
    for q in list(s.collection.objects):
        for k in(-1,1): o=bpy.data.objects.new(q.name+str(k),q.data); o.location=(0,k*S*2,0); s.collection.objects.link(o)
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.72,.95,1); w.node_tree.nodes['Background'].inputs[1].default_value=.8
l=bpy.data.lights.new('s','SUN'); l.energy=3.8; l.angle=.03; l.color=(1,.91,.76); o=bpy.data.objects.new('s',l); o.rotation_euler=(math.radians(-38),math.radians(-40),0); s.collection.objects.link(o)
c_=bpy.data.cameras.new('c'); c_.type='ORTHO'; c_.ortho_scale=S*2; o=bpy.data.objects.new('c',c_); o.location=(S/2,S,30); s.collection.objects.link(o); s.camera=o
s.render.engine='CYCLES'; s.cycles.samples=20; s.cycles.use_denoising=True; s.cycles.max_bounces=3; s.view_settings.view_transform='Standard'; s.render.resolution_x=864; s.render.resolution_y=1728; s.render.filepath=os.path.join(OUT,'land%d.png'%T); bpy.ops.render.render(write_still=True)
