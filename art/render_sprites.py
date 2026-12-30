# Blender headless: renders every vehicle/rock sprite from directly above.
# blender -b -P art/render_sprites.py -- [name ...]
import bpy, math, random, sys, os
from mathutils import noise, Vector
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'render')
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.samples=32; s.cycles.use_denoising=True
    s.render.film_transparent=True; s.view_settings.view_transform='Standard'
    s.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.7,.9,1); w.node_tree.nodes['Background'].inputs[1].default_value=.75
    l=bpy.data.lights.new('sun','SUN'); l.energy=4.2; l.angle=.06; l.color=(1,.93,.82)
    o=bpy.data.objects.new('sun',l); o.rotation_euler=(math.radians(-38),math.radians(-34),0); s.collection.objects.link(o)
    return s
def shoot(s,name,w,h,ppu):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=max(w,h)/ppu; c.clip_end=200
    o=bpy.data.objects.new('c',c); o.location=(0,0,60); s.collection.objects.link(o); s.camera=o
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.filepath=os.path.join(OUT,name+'.png'); bpy.ops.render.render(write_still=True)

def paint(col,rough=.42,metal=.45,panel=2.2,grime=.5):
    m=bpy.data.materials.new('p'); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; b=n['Principled BSDF']; b.inputs['Metallic'].default_value=metal
    def math_(op,a,c,d=None):
        q=n.new('ShaderNodeMath'); q.operation=op
        for i,v in enumerate((a,c,d)):
            if v is None: continue
            if isinstance(v,(int,float)): q.inputs[i].default_value=v
            else: L.new(v,q.inputs[i])
        return q.outputs[0]
    geo=n.new('ShaderNodeNewGeometry'); sp=n.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'],sp.inputs[0])
    # rain/exhaust streaks run along the hull, never cloudy concrete noise
    cs=n.new('ShaderNodeCombineXYZ'); L.new(math_('MULTIPLY',sp.outputs[0],9),cs.inputs[0]); L.new(math_('MULTIPLY',sp.outputs[1],.9),cs.inputs[1]); L.new(sp.outputs[2],cs.inputs[2])
    ns=n.new('ShaderNodeTexNoise'); ns.inputs['Detail'].default_value=5; L.new(cs.outputs[0],ns.inputs['Vector'])
    val=math_('MULTIPLY_ADD',ns.outputs[0],.55*grime,1-.28*grime)
    if panel:
        im=n.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(os.path.join(os.path.dirname(OUT),'src','panels.png'),check_existing=True); im.image.colorspace_settings.name='Non-Color'
        k=panel*.085; cb=n.new('ShaderNodeCombineXYZ'); L.new(math_('MULTIPLY_ADD',math_('ABSOLUTE',sp.outputs[0],0),k,.003),cb.inputs[0]); L.new(math_('MULTIPLY_ADD',sp.outputs[1],k,.13),cb.inputs[1]); L.new(cb.outputs[0],im.inputs[0])
        sc=n.new('ShaderNodeSeparateColor'); L.new(im.outputs[0],sc.inputs[0])
        val=math_('MULTIPLY',val,math_('MULTIPLY_ADD',sc.outputs[0],1.0,.5)); val=math_('MULTIPLY',val,math_('MULTIPLY_ADD',sc.outputs[1],-.78,1)); val=math_('MULTIPLY',val,math_('MULTIPLY_ADD',sc.outputs[2],-.45,1))
        bp=n.new('ShaderNodeBump'); bp.invert=True; bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.03; L.new(sc.outputs[1],bp.inputs['Height']); L.new(bp.outputs[0],b.inputs['Normal'])
        L.new(math_('MULTIPLY_ADD',sc.outputs[0],-.3,rough+.15),b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value=rough
    # paint worn to bare metal on the edges
    bv=n.new('ShaderNodeBevel'); bv.samples=4; bv.inputs['Radius'].default_value=.05; dt=n.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; L.new(bv.outputs[0],dt.inputs[0]); L.new(geo.outputs['True Normal'],dt.inputs[1])
    wear=n.new('ShaderNodeMapRange'); wear.inputs[1].default_value=.97; wear.inputs[2].default_value=.80; wear.inputs[4].default_value=.5; L.new(dt.outputs['Value'],wear.inputs[0])
    ao=n.new('ShaderNodeAmbientOcclusion'); ao.samples=6; ao.inputs['Distance'].default_value=.45; val=math_('MULTIPLY',val,math_('MULTIPLY_ADD',ao.outputs['AO'],.85,.15))
    sv=n.new('ShaderNodeVectorMath'); sv.operation='SCALE'; sv.inputs[0].default_value=col; L.new(val,sv.inputs['Scale'])
    ch=n.new('ShaderNodeTexNoise'); ch.inputs['Scale'].default_value=5.5; ch.inputs['Detail'].default_value=9; ch.inputs['Roughness'].default_value=.72; L.new(geo.outputs['Position'],ch.inputs['Vector'])
    cm=n.new('ShaderNodeMapRange'); cm.inputs[1].default_value=.655; cm.inputs[2].default_value=.675; cm.inputs[4].default_value=.75; L.new(ch.outputs[0],cm.inputs[0])
    worn=math_('MAXIMUM',wear.outputs[0],cm.outputs[0])
    mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; L.new(worn,mx.inputs['Factor']); L.new(sv.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*[min(1,c*1.6+.12) for c in col],1); L.new(mx.outputs[2],b.inputs['Base Color'])
    return m
def glow(col,e=6):
    m=bpy.data.materials.new('g'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1)
    b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=min(e*.22,1.1); return m
def fin(o,mat,bev=.03,seg=2):
    o.data.materials.append(mat)
    if bev:
        m=o.modifiers.new('b','BEVEL'); m.width=bev; m.segments=seg; m.limit_method='ANGLE'
    return o
def prism(pts,z0,z1,mat,bev=.03,top=1.0,topoff=(0,0)):
    n=len(pts); cx=sum(p[0] for p in pts)/n; cy=sum(p[1] for p in pts)/n
    if sum(pts[i][0]*pts[(i+1)%n][1]-pts[(i+1)%n][0]*pts[i][1] for i in range(n))<0: pts=pts[::-1]
    v=[(x,y,z0) for x,y in pts]+[(cx+(x-cx)*top+topoff[0],cy+(y-cy)*top+topoff[1],z1) for x,y in pts]
    f=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    me=bpy.data.meshes.new('m'); me.from_pydata(v,[],f); o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); return fin(o,mat,bev)
def box(x,y,z,sx,sy,sz,mat,bev=.03,rot=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z+sz/2),rotation=(0,0,rot)); o=bpy.context.object; o.scale=(sx,sy,sz); bpy.ops.object.transform_apply(location=False,rotation=False); return fin(o,mat,bev)
def cyl(x,y,z,r,h,mat,bev=.03,v=32,r2=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r if r2 is None else r2,depth=h,location=(x,y,z+h/2),rotation=rot); return fin(bpy.context.object,mat,bev)
def ball(x,y,z,r,mat,s=(1,1,1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=r,location=(x,y,z)); o=bpy.context.object; o.scale=s; bpy.ops.object.shade_smooth(); return fin(o,mat,0)
def ring(x,y,z,R,r,mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=64,location=(x,y,z)); bpy.ops.object.shade_smooth(); return fin(bpy.context.object,mat,0)
def tube(x,y0,y1,z,r,mat,r2=None):
    return cyl(x,(y0+y1)/2,z-abs(y1-y0)/2,r,abs(y1-y0),mat,.01,24,r2,(math.pi/2 if y1<y0 else -math.pi/2,0,0))
def text(t,x,y,z,size,mat,rot=0):
    bpy.ops.object.text_add(location=(x,y,z),rotation=(0,0,rot)); o=bpy.context.object; o.data.body=t; o.data.size=size; o.data.align_x='CENTER'; o.data.align_y='CENTER'; o.data.extrude=.006; o.data.offset=size*.018; o.data.materials.append(mat); return o
def hazard(x,y,z,r0,r1,n,a,b):
    for i in range(n):
        t0,t1=math.tau*i/n,math.tau*(i+1)/n; prism([(x+math.cos(t)*r,y+math.sin(t)*r) for t,r in((t0,r0),(t1,r0),((t0+3*t1)/4+.0,(r0+r1)/2),(t1,r1),(t0,r1))][:2]+[(x+math.cos(t1)*r1,y+math.sin(t1)*r1),(x+math.cos(t0)*r1,y+math.sin(t0)*r1)],z,z+.012,a if i%2 else b,0)
def sym(pts): return pts+[(-x,y) for x,y in reversed(pts) if abs(x)>1e-6]
def two(f): f(1); f(-1)

WHITE=(.80,.82,.80); YEL=(.85,.52,.04); RED=(.62,.05,.03); GREY=(.20,.24,.30); DARK=(.05,.06,.08); ORANGE=(.85,.22,.03); DECK=(.20,.24,.28)

def interceptor():
    s=reset(); g=paint(GREY,panel=3); d=paint(DARK,panel=0); o=paint(ORANGE,panel=0); l=paint((.55,.58,.62),panel=3)
    prism(sym([(0,-2.0),(.13,-1.5),(.26,-.7),(.42,-.1),(.46,1.1),(.30,1.45)]),-.12,.2,g,.08,.75)   # nose towards the player
    prism(sym([(0,-1.5),(.12,-1.1),(.17,0),(.12,1.2)]),.15,.36,l,.06,.6)
    def wing(k):
        prism([(k*.35,-.45),(k*1.75,.75),(k*1.78,1.1),(k*1.2,.95),(k*.4,.95)],-.06,.06,g,.03,.96)
        prism([(k*1.6,.62),(k*1.75,.75),(k*1.78,1.1),(k*1.6,1.05)],-.05,.09,o,.02)
        prism([(k*.32,1.0),(k*.95,1.45),(k*.98,1.7),(k*.34,1.5)],-.04,.05,g,.02)
        prism([(k*.36,.7),(k*.44,.72),(k*.58,1.5),(k*.5,1.55)],.0,.55,l,.02,.8,(k*.12,.1))
        tube(k*.24,.8,1.62,.05,.17,d); tube(k*.24,1.6,1.66,.05,.12,glow((.2,.6,1),8))
        box(k*.45,-.55,0,.12,.5,.2,d); tube(k*.95,.2,.85,-.05,.06,l)
        prism([(k*.2,-.95),(k*.62,-.6),(k*.62,-.45),(k*.24,-.55)],.0,.05,o,.01)
    two(wing); wh=paint(WHITE,panel=0,grime=.9); rd=paint(RED,panel=0,grime=.8)
    def liv(k):
        prism([(k*.62,-.18),(k*.86,.04),(k*.86,.93),(k*.62,.93)],.05,.066,rd,0); prism([(k*.92,.09),(k*1.0,.16),(k*1.0,.94),(k*.92,.94)],.05,.066,wh,0)
        text('07',k*1.28,.72,.075,.30,wh)
    two(liv); prism(sym([(0,-2.0),(.13,-1.5),(.17,-1.25)]),.13,.215,paint(DARK,panel=0),.03,.75); ball(0,-1.0,.27,.13,glow((.5,.28,.03),.6),(1,2.4,.9)); shoot(s,'interceptor',256,256,64)

def corvette():
    s=reset(); h=paint((.30,.34,.38),panel=2); dk=paint(DECK,.7,.1,3); d=paint(DARK,panel=0); l=paint((.5,.54,.58),panel=4); o=paint(ORANGE,panel=0)
    hull=sym([(0,-2.9),(.22,-2.3),(.44,-1.4),(.52,-.3),(.52,1.7),(.42,2.7)])
    prism(hull,-.2,.25,h,.03); prism([(x*.86,y*.95) for x,y in hull],.2,.29,dk,.01)
    prism(sym([(0,-1.1),(.3,-.8),(.33,.7),(.25,1.0)]),.28,.65,h,.04,.88); prism(sym([(.0,-.8),(.22,-.6),(.24,.1)]),.6,.95,l,.04,.85)
    box(0,-.62,.72,.36,.05,.09,d,.01); cyl(0,.35,.6,.16,.45,d,.03,20,.12); cyl(0,-.15,.9,.05,.9,l,.01); box(0,-.15,1.4,.62,.07,.05,l,.01); ring(0,-.15,1.55,.13,.03,l)
    for y in(-1.75,1.45):
        k=-1 if y<0 else 1
        cyl(0,y,.28,.27,.1,d); prism([(-.2,y-.2),(.2,y-.2),(.24,y+.2),(-.24,y+.2)],.36,.6,l,.05,.8)
        for x in(-.08,.08): tube(x,y+.12*k,y+.72*k,.5,.035,d)
    for y in(.95,1.95): box(0,y,.3,.5,.22,.14,h)
    for x in(-.42,.42):
        for y in(-.6,0,.6): cyl(x,y,.28,.05,.12,o,.01,12)
    wh=paint(WHITE,panel=0,grime=.9); rd=paint(RED,panel=0,grime=.8); prism([(-.28,-2.06),(.28,-2.06),(.34,-1.86),(-.34,-1.86)],.285,.30,rd,0); prism([(-.36,-1.80),(.36,-1.80),(.37,-1.73),(-.37,-1.73)],.285,.30,wh,0)
    text('214',0,-1.22,.305,.30,wh); text('H',0,2.25,.325,.26,rd)
    for x in(-.33,.33): box(x,1.3,.29,.05,.75,.02,wh,0)
    for i in range(14): box(random.choice([-1,1])*random.uniform(.34,.43),random.uniform(-1,2.4),.28,.07,random.uniform(.08,.2),random.uniform(.05,.14),l,.01)
    cyl(0,2.25,.29,.24,.02,paint((.7,.7,.66),panel=0),0); ring(0,2.25,.31,.17,.015,o)
    shoot(s,'corvette',128,384,63)

def drone():
    s=reset(); g=paint((.42,.45,.5),panel=3); d=paint(DARK,panel=0); l=paint((.62,.64,.67),panel=0)
    pts=[(1.05*math.cos(a),1.05*math.sin(a)) for a in[math.pi/3*i for i in range(6)]]; prism(pts,-.2,.16,g,.07,.8)
    hazard(0,0,.162,.66,.80,24,paint(YEL,panel=0,grime=.8),d); cyl(0,0,.1,.62,.2,d); cyl(0,0,.2,.5,.16,l,.06,48,.38)
    ring(0,0,.32,.47,.05,glow((.9,.95,1),3)); ball(0,0,.36,.26,glow((.8,.95,1),2.2),(1,1,.6))
    for i in range(6):
        a=math.pi/3*i+math.pi/6; c,sn=math.cos(a),math.sin(a); box(c*1.12,sn*1.12,-.08,.62,.2,.16,d,.03,a)
        if i%2==0: cyl(c*1.5,sn*1.5,-.12,.36,.24,g,.05); cyl(c*1.5,sn*1.5,.08,.25,.08,d); cyl(c*1.5,sn*1.5,.16,.13,.03,glow((.9,.95,1),2),0)
        else: prism([(c*1.2-sn*.16,sn*1.2+c*.16),(c*1.2+sn*.16,sn*1.2-c*.16),(c*1.75,sn*1.75)],-.05,.1,l,.02)
    shoot(s,'drone',224,224,57)

def turret():
    s=reset(); c=paint((.42,.40,.36),.9,0,2,.8); d=paint(DARK,panel=0); m=paint((.33,.36,.37),panel=3)
    cyl(0,0,-.3,1.25,.4,c,.08,10,1.12); cyl(0,0,.08,.9,.14,m,.04); ring(0,0,.22,.72,.05,d)
    hazard(0,0,.225,.56,.68,28,paint(YEL,panel=0,grime=.9),d); text('T-4',0,-.02,.23,.36,paint(WHITE,panel=0,grime=.9))
    for i in range(10): a=math.tau*i/10; cyl(math.cos(a)*1.02,math.sin(a)*1.02,.06,.07,.12,d,.01,8)
    box(1.0,.0,.05,.5,.4,.35,c); shoot(s,'turret_base',192,192,66)
    s=reset(); d=paint(DARK,panel=0); m=paint((.38,.42,.42),panel=3); o=paint(ORANGE,panel=0); l=paint((.55,.58,.58),panel=0)
    prism(sym([(.0,-.62),(.42,-.52),(.56,.1),(.42,.6)]),.2,.72,m,.08,.8); prism(sym([(.2,-.1),(.24,.4)]),.7,.86,l,.04)
    for x in(-.2,.2): tube(x,-.45,-1.35,.5,.085,d); tube(x,-1.2,-1.42,.5,.12,l); tube(x,-.5,-.75,.5,.13,m)
    box(0,.3,.86,.3,.08,.05,o,.01); prism(sym([(.30,-.42),(.40,-.38),(.44,.4),(.34,.4)])[:4],.715,.735,paint(RED,panel=0),0); shoot(s,'turret_head',192,192,66)

def cargo():
    # drawn bow down, sailed bow right and a little up: the sun turns the other way so the light lands from the upper left in play
    random.seed(11); s=reset(); s.objects['sun'].rotation_euler[2]=-(math.pi/2+.45)
    h=paint((.30,.055,.045),.5,.2,1.4,.8); dk=paint((.20,.13,.11),.8,0,3); w=paint((.74,.75,.72),panel=4,grime=.7); d=paint(DARK,panel=0); g=paint((.34,.37,.39),panel=3); wh=paint(WHITE,panel=0,grime=.9); gl=glow((.08,.16,.22),.6)
    side=[(0,-3.18),(.14,-3.08),(.29,-2.85),(.43,-2.55),(.55,-2.2),(.63,-1.8),(.67,-1.35),(.68,-.9),(.68,2.45),(.65,2.8),(.56,3.02),(.40,3.12)]
    hull=sym(side); prism(hull,-.25,.34,h,.03); prism([(x*.95,y*.985) for x,y in hull],.3,.36,wh,.01); prism([(x*.90,y*.97) for x,y in hull],.3,.375,dk,.01)
    # cargo: a few company colours in blocks, uneven stacks, lashing bridges between the bays
    cols=[paint(c,.65,.05,0,1.1) for c in[(.05,.13,.24),(.30,.075,.05),(.42,.43,.41),(.055,.20,.19),(.36,.24,.09),(.12,.14,.16)]]; rib=paint((.03,.035,.045),panel=0)
    y=-2.02
    for bay in range(8):
        n=4 if bay==0 else 5; main=random.choice(cols[:4]); base=random.choice([2,3,3,4])
        for j in range(n):
            x=(j-(n-1)/2)*.235; t=max(1,base+random.choice([-1,0,0,0,1])); top=.375+.15*t; c=main if random.random()<.5 else random.choice(cols)
            box(x,y,.375,.215,.415,top-.375,c,.01)
            for q in range(5): box(x,y-.16+q*.08,top,.18,.018,.012,c,.004)
        if bay<7: box(0,y+.235,.36,1.2,.028,.42,g,.004)
        y+=.47 if bay!=3 else .55
    # forecastle: breakwater, windlasses, mast
    prism([(-.44,-2.36),(0,-2.52),(.44,-2.36),(.44,-2.31),(0,-2.46),(-.44,-2.31)],.36,.56,wh,.008)
    for x in(-.15,.15): cyl(x,-2.66,.37,.055,.12,d,.01,14); box(x,-2.78,.37,.05,.12,.06,g,.008)
    cyl(0,-2.9,.37,.03,.5,wh,.005,10)
    # accommodation block with full-width bridge, windows, radar, funnel, lifeboats
    box(0,2.16,.36,1.02,.46,.95,w,.02); box(0,2.0,1.25,1.36,.20,.17,w,.02); box(0,1.905,1.28,1.24,.02,.10,gl,0); box(0,2.03,1.42,.52,.13,.04,g,.01); box(0,2.2,1.31,.62,.24,.05,g,.01)
    cyl(0,2.2,1.36,.035,.35,wh,.005,10); box(0,2.2,1.7,.34,.035,.03,wh,.004,.5); ball(.22,2.24,1.42,.06,wh); ball(-.22,2.24,1.42,.045,wh)
    prism(sym([(0,2.47),(.13,2.49),(.17,2.62),(.13,2.80),(0,2.82)]),.36,1.25,h,.02,.9); prism(sym([(0,2.51),(.10,2.53),(.13,2.62),(.10,2.75),(0,2.77)]),1.24,1.27,d,0)
    for k in(-1,1):
        o=ball(k*.47,2.60,.62,.085,wh,(1,2.1,.8)); box(k*.47,2.60,.36,.05,.30,.22,g,.008); box(k*.61,.2,.36,.022,4.2,.10,g,.004); cyl(k*.33,2.93,.37,.05,.09,d,.01,14)
    shoot(s,'cargo',160,448,68)

def missile():
    s=reset(); w=paint((.75,.75,.72),panel=0,grime=.2); o=paint(ORANGE,panel=0); d=paint(DARK,panel=0)
    tube(0,1,-.9,0,.17,w); tube(0,-.9,-1.4,0,.17,o,.01); tube(0,1,1.12,0,.12,d)
    for k in(1,-1): prism([(k*.12,.45),(k*.5,.95),(k*.5,1.1),(k*.12,1.0)],-.03,.03,o,.01); prism([(k*.12,-.5),(k*.34,-.25),(k*.12,-.2)],-.03,.03,d,.01)
    shoot(s,'missile',64,160,56)

def boss():
    P=62; mk=lambda:(paint((.13,.165,.225),panel=1.3),paint((.065,.08,.115),panel=2.2),paint((.40,.44,.50),panel=2.6),paint(DARK,panel=0),paint(ORANGE,panel=0))
    s=reset(); g,dk,l,d,o=mk(); cy=glow((.05,.65,1),5); random.seed(9)
    prism(sym([(0,-2.5),(1.1,-2.2),(1.9,-1.2),(3.0,-1.35),(5.6,-2.5),(7.6,-1.7),(7.9,.6),(6.6,2.3),(3.6,2.2),(2.4,3.3),(1.0,3.9)]),-.9,-.25,dk,.12,.97)
    prism(sym([(0,-1.9),(1.2,-1.6),(2.1,-.7),(3.6,-.8),(3.8,1.3),(2.3,2.4),(.9,3.3)]),-.3,.25,g,.1,.95)
    prism(sym([(.0,.9),(1.3,.9),(1.1,2.5),(.5,2.9)]),.2,.95,g,.1,.8); prism(sym([(.0,1.3),(.6,1.3),(.45,2.3)]),.9,1.6,l,.08,.75); box(0,1.27,1.25,.7,.06,.14,cy,.01)
    def side(k):
        prism([(k*2.2,-.5),(k*4.6,-1.3),(k*4.6,-.75),(k*2.3,.1)],.05,.4,l,.05); prism([(k*2.3,1.7),(k*4.4,1.5),(k*4.4,1.0),(k*2.4,1.2)],.05,.4,l,.05)
        cyl(k*5.4,-.1,-.3,1.95,.35,g,.1,8); ring(k*5.4,-.1,.08,1.62,.1,d); prism([(k*7.0,-1.5),(k*8.1,-2.6),(k*8.1,.2),(k*7.3,.6)],-.5,.05,g,.06); prism([(k*7.75,-2.2),(k*8.1,-2.6),(k*8.1,.2),(k*7.8,.2)],-.45,.12,o,.03)
        for y in(-1.0,-.4,.2,.8): box(k*3.4,y*.6+.2,.25,.55,.16,.12,d,.02)
        box(k*3.3,.24,.3,1.2,.05,.06,cy,.01); box(k*2.9,-.62,.3,.8,.06,.06,cy,.01,k*-.33)
        cyl(k*2.6,2.6,-.4,.5,.6,g,.06,24); cyl(k*2.6,2.6,.2,.34,.06,glow((.05,.55,1),6),0)
        cyl(k*6.6,1.9,-.4,.42,.6,g,.06,24); cyl(k*6.6,1.9,.2,.28,.06,glow((.05,.55,1),6),0)
        for i in range(16): box(k*random.uniform(3.8,7.2),random.uniform(1.3,2.0),-.3,random.uniform(.1,.35),random.uniform(.1,.3),random.uniform(.1,.35),random.choice([g,l,dk]),.02)
        for x in(.0,.35): tube(k*(1.55+x),-1.3,-2.3,.25,.1,d); 
        box(k*1.72,-1.1,.15,.75,.5,.3,l)
        cyl(k*1.6,3.0,.2,.04,1.2,l,0)
    wh=paint(WHITE,panel=0,grime=1); yl=paint(YEL,panel=0,grime=.9); rd=paint(RED,panel=0,grime=.9); win=glow((1,.72,.32),5); bc=glow((1,.06,.03),5)
    def liv(k):
        for j in range(3): prism([(k*(1.35+j*.42),1.95-j*.18),(k*(1.55+j*.42),1.86-j*.18),(k*(2.15+j*.42),.62-j*.1),(k*(1.95+j*.42),.62-j*.1)],.25,.262,(o,wh,o)[j],0)
        hazard(k*5.4,-.1,.052,1.74,1.88,40,yl,d)
        for i in range(9): box(k*(3.75+i*.17),2.05,-.25,.08,.05,.03,win,0)
        for i in range(7): box(k*(1.15+i*.13),2.72-i*.06,.25,.06,.05,.03,win,0)
        for i in range(6): box(k*.95,-1.62+i*.0+.0,.25,.03,.03,.03,win,0)
        for x,y in((7.95,-2.35),(4.6,2.12),(1.02,3.65)): ball(k*x,y,.2,.09,bc)
        for i in range(3): tube(k*(2.55+i*.16),-.35,1.35,.34+i*.01,.045,l if i%2 else d)
        for x,y in((4.05,-1.75),(6.35,-1.95)):
            cyl(k*x,y,-.25,.30,.16,g,.04,16); box(k*x,y,-.12,.34,.34,.2,l,.05)
            for q in(-.08,.08): tube(k*x+q,y-.1,y-.62,.02,.04,d)
        for i in range(22): box(k*random.uniform(.9,3.4),random.uniform(1.0,2.6),.22,random.uniform(.06,.24),random.uniform(.06,.24),random.uniform(.05,.16),random.choice([g,l,dk]),.015)
        cyl(k*.42,3.25,.2,.17,.35,dk,.03,16); cyl(k*.42,3.25,.5,.11,.08,d,0,16)
    two(liv); two(side); text('ARC-02',0,-2.17,-.235,.36,wh); hazard(0,-.35,.352,1.18,1.36,32,yl,d); cyl(0,-.35,.15,1.5,.2,d,.05,48); ring(0,-.35,.36,1.42,.08,l)
    shoot(s,'boss_hull',1024,512,P)
    s=reset(); g,dk,l,d,o=mk(); hot=glow((1,.32,.03),4)
    cyl(0,0,0,1.4,.35,g,.08,8); cyl(0,0,.3,1.05,.35,dk,.06,48); ring(0,0,.62,.88,.09,hot); cyl(0,0,.6,.62,.35,l,.07,48,.5); ball(0,0,.95,.36,hot,(1,1,.6))
    for i in range(4): a=math.pi/2*i+math.pi/4; box(math.cos(a)*1.1,math.sin(a)*1.1,.3,.7,.34,.45,l,.05,a); box(math.cos(a)*1.42,math.sin(a)*1.42,.35,.25,.18,.3,o,.02,a)
    shoot(s,'boss_gen',192,192,P)
    s=reset(); g,dk,l,d,o=mk(); random.seed(2)
    cyl(0,0,0,1.4,.2,d,.05,10)
    for i in range(24): a=random.random()*6.28; r=random.random()*1.1; box(math.cos(a)*r,math.sin(a)*r,.1,random.uniform(.1,.6),random.uniform(.1,.3),random.uniform(.1,.5),random.choice([d,dk,g]),.02,random.random()*3)
    for i in range(9): a=random.random()*6.28; r=random.random()*.7; box(math.cos(a)*r,math.sin(a)*r,.15,.12,.05,.25,glow((1,.25,.02),5),0,random.random()*3)
    shoot(s,'boss_gen_dead',192,192,P)
    for op in(0,1):
        s=reset(); g,dk,l,d,o=mk(); vi=glow((.75,.12,1),4)
        cyl(0,0,0,1.3,.2,dk,.05,48)
        if op: ring(0,0,.3,.86,.08,vi); cyl(0,0,.2,.7,.12,d); ball(0,0,.42,.55,glow((.85,.3,1),3.2),(1,1,.7)); ball(0,0,.62,.3,glow((1,.8,1),4),(1,1,.7))
        else: ring(0,0,.48,.32,.05,vi)
        for i in range(6):
            a=math.tau*i/6; r=1.12 if op else .56; w=.36 if op else .62
            pts=[(r-w*.75,-w*.32),(r+w*.7,-w*(1.0 if op else .92)),(r+w*.7,w*(1.0 if op else .92)),(r-w*.75,w*.32)]
            prism([(x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)) for x,y in pts],.2,.5,l if i%2 else g,.05,.92)
        shoot(s,'boss_core_open' if op else 'boss_core',192,192,P)

def rocks():
    for i in range(5):
        s=reset(); m=bpy.data.materials.new('r'); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; b=n['Principled BSDF']; b.inputs['Roughness'].default_value=.95
        geo=n.new('ShaderNodeNewGeometry'); sep=n.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'],sep.inputs[0]); pos=n.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'],pos.inputs[0])
        ns=n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=2.2; ns.inputs['Detail'].default_value=10; L.new(geo.outputs['Position'],ns.inputs['Vector'])
        cr=n.new('ShaderNodeValToRGB'); e=cr.color_ramp.elements; e[0].position=.3; e[0].color=(.10,.075,.055,1); e[1].position=.72; e[1].color=(.46,.36,.26,1); L.new(ns.outputs[0],cr.inputs[0])
        gr=n.new('ShaderNodeValToRGB'); e=gr.color_ramp.elements; e[0].position=.35; e[0].color=(.02,.07,.015,1); e[1].position=.7; e[1].color=(.13,.22,.04,1)
        n2=n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=9; L.new(geo.outputs['Position'],n2.inputs['Vector']); L.new(n2.outputs[0],gr.inputs[0])
        ma=n.new('ShaderNodeMath'); ma.operation='MULTIPLY'; L.new(sep.outputs[2],ma.inputs[0]); L.new(pos.outputs[2],ma.inputs[1])
        mr=n.new('ShaderNodeMapRange'); mr.inputs[1].default_value=.95; mr.inputs[2].default_value=1.15; L.new(ma.outputs[0],mr.inputs[0])
        mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; L.new(mr.outputs[0],mx.inputs['Factor']); L.new(cr.outputs[0],mx.inputs[6]); L.new(gr.outputs[0],mx.inputs[7]); 
        wv=n.new('ShaderNodeTexWave'); wv.bands_direction='Z'; wv.inputs['Scale'].default_value=2.6; wv.inputs['Distortion'].default_value=5; wv.inputs['Detail'].default_value=4; wv.inputs['Detail Scale'].default_value=2; L.new(geo.outputs['Position'],wv.inputs['Vector'])
        wet=n.new('ShaderNodeMapRange'); wet.inputs[1].default_value=.02; wet.inputs[2].default_value=.32; wet.inputs[3].default_value=.32; L.new(pos.outputs[2],wet.inputs[0])
        q=n.new('ShaderNodeMath'); q.operation='MULTIPLY_ADD'; q.inputs[1].default_value=.5; q.inputs[2].default_value=.72; L.new(wv.outputs[1],q.inputs[0]); q2=n.new('ShaderNodeMath'); q2.operation='MULTIPLY'; L.new(q.outputs[0],q2.inputs[0]); L.new(wet.outputs[0],q2.inputs[1])
        ao=n.new('ShaderNodeAmbientOcclusion'); ao.samples=6; ao.inputs['Distance'].default_value=.5; q3=n.new('ShaderNodeMath'); q3.operation='MULTIPLY'; L.new(q2.outputs[0],q3.inputs[0]); L.new(ao.outputs['AO'],q3.inputs[1])
        sv=n.new('ShaderNodeVectorMath'); sv.operation='SCALE'; L.new(mx.outputs[2],sv.inputs[0]); L.new(q3.outputs[0],sv.inputs['Scale']); L.new(sv.outputs[0],b.inputs['Base Color'])
        bmp=n.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value=.9; bmp.inputs['Distance'].default_value=.18; L.new(ns.outputs[0],bmp.inputs['Height']); L.new(bmp.outputs[0],b.inputs['Normal'])
        def blob(x,y,r,h,sd):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6,radius=1); o=bpy.context.object; off=Vector((sd*7.3,sd*3.1,0))
            for v in o.data.vertices:
                p=v.co.copy(); f=1+.55*noise.noise(p*1.1+off)+.25*(1-abs(noise.noise(p*2.6+off))*2)+.09*noise.noise(p*7+off)
                q=p*f; z=q.z; z=round(z*4)/4*.45+z*.55; v.co=(q.x*r,q.y*r,z*h)
            o.location=(x,y,0); bpy.ops.object.shade_smooth(); o.data.materials.append(m)
        random.seed(i+20); blob(0,0,.95,1.5,i+1)
        for k in range(9): a=random.random()*6.28; rr=random.uniform(.10,.40); blob(math.cos(a)*1.25,math.sin(a)*1.25,rr,rr*1.1,i*5+k+30)
        bpy.ops.mesh.primitive_plane_add(size=9,location=(0,0,-.02)); pl=bpy.context.object; pl.is_holdout=True
        shoot(s,'rock%d'%i,256,256,72)
SAND=(.42,.31,.19); OLIVE=(.20,.19,.12); RUST=(.36,.12,.05); CONC=(.40,.37,.32)
def heli():
    s=reset(); g=paint(SAND,panel=3); k_=paint(OLIVE,panel=3); d=paint(DARK,panel=0); o=paint(ORANGE,panel=0); l=paint((.5,.47,.4),panel=0)
    prism(sym([(0,-1.75),(.22,-1.55),(.38,-1.0),(.44,-.1),(.36,.75),(.16,1.1)]),-.25,.32,g,.08,.8); prism(sym([(.13,.9),(.07,2.15)]),-.05,.16,k_,.03,.9)
    prism(sym([(.10,2.0),(.55,2.12),(.55,2.3),(.10,2.34)]),0,.08,g,.02); prism([(.02,1.85),(.10,1.85),(.10,2.42),(.02,2.42)],.05,.5,o,.02)
    prism(sym([(0,-1.62),(.17,-1.45),(.24,-1.0),(.18,-.72)]),.24,.42,glow((.55,.30,.05),1.2),.06,.7); prism(sym([(0,-.4),(.26,-.3),(.28,.5),(.14,.8)]),.28,.55,k_,.05,.85)
    def side(k):
        prism([(k*.38,-.35),(k*1.15,-.18),(k*1.15,.18),(k*.38,.32)],-.08,.04,g,.03); prism([(k*.95,-.22),(k*1.15,-.18),(k*1.15,.18),(k*.95,.2)],.03,.06,o,0)
        cyl(k*.75,-.0,-.2,.01,.01,d,0); tube(k*.72,.30,-.42,-.12,.15,d); tube(k*1.04,.26,-.36,-.10,.11,k_)
        for y in(-.1,.25): tube(k*.33,y,y+.45,.34,.09,l)
        tube(k*.1,-1.6,-2.0,-.1,.045,d)
    two(side); text('31',0,1.45,.17,.2,paint(WHITE,panel=0)); cyl(0,.05,.5,.16,.22,d,.02); shoot(s,'heli',256,320,60)
def battery():
    s=reset(); c=paint(CONC,.9,0,2,.8); g=paint(OLIVE,panel=3); d=paint(DARK,panel=0); m=paint(SAND,panel=3); w=paint(WHITE,panel=0,grime=.5); r=paint(RED,panel=0)
    cyl(0,0,-.3,1.4,.4,c,.08,8,1.28); hazard(0,0,.112,1.0,1.14,28,paint(YEL,panel=0,grime=.9),d); cyl(0,0,.1,.88,.14,g,.04)
    prism(sym([(0,-.95),(.78,-.95),(.84,.55),(.5,.85)]),.22,.62,m,.06,.95)
    for x in(-.54,-.18,.18,.54): box(x,-.18,.58,.30,1.35,.22,g,.03); tube(x,.1,-.9,.86,.11,w); tube(x,-.88,-1.14,.86,.11,r,.02)
    box(0,.62,.6,1.0,.2,.28,d); box(.0,.64,.86,.6,.05,.05,glow((1,.3,.05),4),0)
    for x in(-1,1): box(x*1.02,.55,.1,.25,.4,.3,g)
    shoot(s,'battery',192,192,62)
def radar():
    s=reset(); g=paint((.40,.38,.36),panel=3); d=paint(DARK,panel=0); l=paint((.6,.58,.55),panel=0); v=glow((.75,.2,1),3)
    pts=[(1.0*math.cos(math.tau*i/8+.39),1.0*math.sin(math.tau*i/8+.39)) for i in range(8)]; prism(pts,-.2,.18,g,.07,.85); hazard(0,0,.185,.60,.74,24,paint(YEL,panel=0),d); cyl(0,0,.15,.5,.15,d)
    for i in range(4):
        a=math.tau*i/4+math.pi/4; c,sn=math.cos(a),math.sin(a); box(c*1.15,sn*1.15,-.06,.8,.16,.14,d,.02,a); ring(c*1.52,sn*1.52,.05,.36,.05,l); cyl(c*1.52,sn*1.52,-.05,.10,.16,g,.02); 
        for q in range(3): b=q*math.tau/3+i; box(c*1.52+math.cos(b)*.17,sn*1.52+math.sin(b)*.17,.06,.32,.06,.02,d,0,b)
        ball(c*.86,sn*.86,.2,.07,v)
    shoot(s,'radar_base',224,224,57)
    s=reset(); g=paint((.52,.50,.46),panel=2); d=paint(DARK,panel=0); o=paint(ORANGE,panel=0); v=glow((.8,.3,1),4)
    arc=[(1.25*math.cos(a),-.25+.62*math.sin(a)) for a in[math.pi*(1+i/10) for i in range(11)]]; inn=[(1.02*math.cos(a),-.14+.40*math.sin(a)) for a in[math.pi*(2-i/10) for i in range(11)]]; 
    for i in range(10): prism([arc[i],arc[i+1],inn[9-i],inn[10-i]],.2,.62,g if i%2 else paint((.36,.35,.33),panel=2),.01)
    box(0,-.1,.3,.12,.7,.1,d); ball(0,.28,.42,.13,v); box(0,.0,.2,.5,.3,.2,d); prism([(-1.25,-.30),(-1.02,-.18),(-.92,-.42),(-1.12,-.58)],.6,.64,o,0); prism([(1.25,-.30),(1.02,-.18),(.92,-.42),(1.12,-.58)],.6,.64,o,0); shoot(s,'radar_dish',192,192,66)
def truck():
    s=reset(); g=paint(OLIVE,panel=3); c=paint((.42,.36,.24),.9,0,0,.9); d=paint(DARK,panel=0); m=paint(SAND,panel=3); w=paint(WHITE,panel=0,grime=.6)
    box(0,.35,-.2,.95,2.9,.25,d); prism(sym([(0,-1.72),(.42,-1.66),(.46,-.95),(.44,-.75)]),0,.72,m,.07,.9); prism(sym([(0,-1.36),(.36,-1.33),(.38,-1.16),(0,-1.18)]),.70,.76,d,.01)
    for x in(-.5,.5):
        for y in(-1.2,.35,.95,1.5): cyl(x,y,-.25,.22,.16,d,.03,20,None,(0,math.pi/2,0))
    box(0,.62,.05,1.0,2.3,.5,g,.04)
    for i in range(5): box(0,-.28+i*.45,.5,.98,.40,.22,c,.09)
    box(0,.62,.72,.12,2.1,.03,w,0); 
    for x in(-.3,.3): ball(x,-1.72,.2,.08,glow((1,.8,.4),3))
    shoot(s,'truck',96,256,66)
def dam():
    s=reset(); c=paint(CONC,.92,0,1.4,.9); c2=paint((.30,.28,.25),.92,0,2.2,.9); d=paint(DARK,panel=0); l=paint((.55,.52,.46),.9,0,0); y_=paint(YEL,panel=0,grime=.9); gr=glow((.2,1,.35),4); am=glow((1,.6,.15),4)
    box(-.6,.18,-1.2,13.6,1.05,1.3,c,.03); box(-.6,.18,.1,13.6,.62,.05,c2,0)
    for y in(-.30,.66): box(-.6,y,.1,13.6,.09,.18,l,.01)
    for i in range(17): x=-7+i*.8; prism([(x-.12,-.32),(x+.12,-.32),(x+.17,-1.05),(x-.17,-1.05)],-1.2,.02,c,.02,.98)
    box(-.6,-.72,-1.25,13.6,.75,.45,c2,0)
    for i in range(24): box(-7+i*.56,.18,.155,.26,.035,.004,y_,0)
    for i in range(8): cyl(-6.6+i*1.6,.66,.2,.05,.25,d,0,10); ball(-6.6+i*1.6,.66,.5,.07,am)
    prism([(5.7,-1.15),(6.95,-1.15),(6.95,1.05),(5.7,1.05)],-1.2,.55,c,.06); prism([(5.9,-.9),(6.75,-.9),(6.75,.85),(5.9,.85)],.5,.95,c2,.05); cyl(6.32,.3,.9,.3,.25,d,.03,20); box(6.32,-.45,.92,.55,.3,.1,l)
    for i in range(7): prism([(6.96,-1.1+i*.31),(7.12,-1.1+i*.31),(7.12,-.95+i*.31),(6.96,-.95+i*.31)],.35,.42,y_ if i%2 else d,0)
    for y in(-1.0,.92): ball(6.9,y,.62,.10,gr)
    shoot(s,'dam',864,160,60)
def guardian():
    P=62; random.seed(5); s=reset(); g=paint((.33,.245,.16),panel=1.4); dk=paint((.12,.105,.085),panel=2.2); l=paint((.52,.46,.36),panel=2.6); d=paint(DARK,panel=0); o=paint(ORANGE,panel=0); ru=paint(RUST,panel=2); wh=paint(WHITE,panel=0,grime=1); yl=paint(YEL,panel=0,grime=.9); am=glow((1,.55,.12),5); rd=glow((1,.06,.03),5)
    def side(k):
        prism([(k*4.3,-2.5),(k*6.3,-2.5),(k*6.6,-2.0),(k*6.6,2.6),(k*6.2,3.1),(k*4.3,3.1)],-1.0,-.1,dk,.12)   # track pods
        for i in range(20): box(k*5.45,-2.4+i*.285,-.12,1.95,.17,.12,d,.02)
        prism([(k*4.7,-1.7),(k*6.2,-1.7),(k*6.2,2.3),(k*4.7,2.3)],-.05,.35,g,.08,.94); prism([(k*4.9,-1.4),(k*6.0,-1.4),(k*6.0,-.9),(k*4.9,-.9)],.33,.37,o,0)
        for i in range(3):
            for j in range(2): cyl(k*(5.05+j*.75),-.35+i*.8,.3,.29,.16,dk,.03,20); cyl(k*(5.05+j*.75),-.35+i*.8,.44,.2,.05,ru,.01,16,.05)
        prism([(k*2.0,-2.5),(k*4.4,-1.9),(k*4.5,1.9),(k*2.2,2.6)],-.5,.15,g,.1,.96); prism([(k*2.5,-1.7),(k*4.1,-1.3),(k*4.1,-.7),(k*2.5,-1.0)],.12,.36,l,.05)
        for x in(2.6,3.2): tube(k*x,-1.9,-3.35,.1,.14,d); tube(k*x,-3.15,-3.5,.1,.19,l)
        prism([(k*2.4,.2),(k*4.1,.0),(k*4.1,1.5),(k*2.5,1.9)],.12,.5,dk,.06,.9)
        for i in range(5): box(k*3.3,.35+i*.27,.46,1.1,.1,.08,d,.01)
        cyl(k*4.5,2.5,-.3,.42,.7,g,.05,20); cyl(k*4.5,2.5,.38,.26,.06,am,0)
        for i in range(18): box(k*random.uniform(1.6,4.2),random.uniform(-1.6,2.3),.1,random.uniform(.08,.3),random.uniform(.08,.3),random.uniform(.05,.25),random.choice([g,l,dk,ru]),.015)
        for x,y in((6.5,-2.2),(6.4,2.9),(2.0,-2.4)): ball(k*x,y,.1,.10,rd)
        for i in range(6): box(k*(2.7+i*.2),2.12,.1,.09,.05,.05,am,0)
        prism([(k*2.3,-2.36),(k*2.75,-2.25),(k*2.75,-2.02),(k*2.3,-2.12)],.15,.17,wh,0)
    prism(sym([(0,-2.9),(1.4,-2.7),(2.3,-1.9),(2.5,1.6),(1.6,3.0),(0,3.3)]),-.5,.35,g,.12,.95); two(side); cyl(0,-.1,.2,1.62,.25,dk,.05,48); hazard(0,-.1,.452,1.30,1.50,32,yl,d); ring(0,-.1,.46,1.56,.08,l)
    prism(sym([(0,1.75),(.9,1.75),(.7,2.8),(0,3.0)]),.3,.9,l,.07,.85); box(0,1.72,.62,1.3,.06,.12,am,0); text('GD-07',0,-2.3,.36,.42,wh); shoot(s,'guard_hull',900,440,P)
    for op in(0,1):
        s=reset(); c=paint(CONC,.9,0,2); d=paint(DARK,panel=0); m=paint((.45,.42,.38),panel=2.6); o=paint(ORANGE,panel=0); hot=glow((1,.40,.05),4)
        cyl(0,0,-.2,1.45,.35,c,.08,12); hazard(0,0,.152,1.14,1.32,28,paint(YEL,panel=0),d); cyl(0,0,.05,1.08,.12,d); ring(0,0,.2,1.04,.07,m)
        if op:
            ring(0,0,.2,.9,.05,hot); cyl(0,0,.1,.34,.45,m,.05,24,.2); ball(0,0,.55,.2,hot)
            for i in range(9):
                a=math.tau*i/9; pts=[(.28,-.06),(.92,-.05),(.95,.24),(.30,.12)]; prism([(x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a)) for x,y in pts],.15,.3,m if i%3 else o,.02)
        else:
            for i in range(6): box(0,-.8+i*.32,.2,1.9*math.sqrt(max(.1,1-((-.8+i*.32)/1.02)**2)),.27,.22,m if i%2 else c,.04)
            box(0,0,.42,.3,1.7,.08,o,.02)
        shoot(s,'turbine_open' if op else 'turbine',192,192,P)
def reactor():
    s=reset(); g=paint((.33,.245,.16),panel=2); dk=paint((.12,.105,.085),panel=2.6); l=paint((.52,.46,.36),panel=2.6); hot=glow((1,.42,.06),4)
    cyl(0,0,0,1.42,.2,dk,.05,48); ring(0,0,.26,1.05,.08,hot); cyl(0,0,.1,.8,.2,dk,.04,48,.7); ball(0,0,.4,.5,glow((1,.62,.16),4),(1,1,.7)); ball(0,0,.62,.26,glow((1,.95,.75),5),(1,1,.7))
    for i in range(8):
        a=math.tau*i/8; c,sn=math.cos(a),math.sin(a); prism([(x*c-y*sn,x*sn+y*c) for x,y in((.62,-.10),(1.38,-.24),(1.38,.24),(.62,.10))],.2,.52,l if i%2 else g,.04,.94)
    shoot(s,'reactor',192,192,62)
fn=dict(reactor=reactor,heli=heli,battery=battery,radar=radar,truck=truck,dam=dam,guardian=guardian,interceptor=interceptor,corvette=corvette,drone=drone,turret=turret,cargo=cargo,missile=missile,boss=boss,rocks=rocks)
for k in(only or fn): fn[k]()
