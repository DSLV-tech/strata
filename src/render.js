// WebGL2 sprite batcher + live water. One atlas, premultiplied blending, so glows are additive with no state change.
import atlasMap from '../assets/atlas.json';
import atlasUrl from '../assets/atlas.webp';
import wavesUrl from '../assets/waves.webp';
import cloudsUrl from '../assets/clouds.webp';
import land0 from '../assets/land0.webp';
import land1 from '../assets/land1.webp';
import land2 from '../assets/land2.webp';
import land3 from '../assets/land3.webp';
import { W, LOW, HIGH, LAND_H, GATE, T } from './sim.js';

const SHOT = { base: ['shot', 13, 42], fan: ['s_fan', 13, 36], pierce: ['s_pierce', 20, 66], seek: ['s_seek', 15, 24] }; // sprite, width, height
const LOOT = { core: [1, 0.6, 0.2], shield: [0.4, 0.8, 1], fan: [0.55, 1, 0.2], pierce: [0.35, 0.6, 1], seek: [0.15, 1, 0.7] };
// what changes with the setting: paint of aircraft and machines, mist and cloud colour, dust instead of foam and rain
export const THEME = { sea: { tint: [1, 1, 1], mist: [0.66, 0.82, 0.92], cloud: [1, 1, 1], shade: [0, 0.035, 0.07], foam: [0.85, 0.95, 1], player: 'player' }, canyon: { tint: [1, 0.89, 0.72], mist: [0.86, 0.70, 0.52], cloud: [1, 0.90, 0.78], shade: [0.06, 0.03, 0.02], foam: [0.72, 0.55, 0.38], haze: 0.30, player: 'player_sand' } };
const MAX = 2600, FL = 6;
const SPR_V = `#version 300 es
in vec2 p; in vec2 uv; in vec4 c; in vec4 m; uniform vec4 cam; uniform float H; out vec2 u; out vec4 vc; out vec4 vm;
void main(){ u=uv; vc=c; vm=m; vec2 q=(p-vec2(200.,H*.5))*cam.z+cam.xy; gl_Position=vec4(q.x/200., -q.y/(H*.5),0.,1.); }`;
const SPR_F = `#version 300 es
precision mediump float; in vec2 u; in vec4 vc; in vec4 vm; uniform sampler2D t; out vec4 o;
void main(){ vec4 s=texture(t,u); vec3 r=s.rgb*vc.rgb; r=mix(vec3(dot(r,vec3(.3,.59,.11))),r,vm.x); r=mix(r,vec3(s.a),vm.z); o=vec4(r,s.a*(1.-vm.y))*vc.a; }`;
export const SEA_V = `#version 300 es
in vec2 p; uniform vec4 cam; uniform float H; out vec2 w; out vec2 v; void main(){ v=p*.5+.5; gl_Position=vec4(p,0.,1.); w=vec2(200.,H*.5)+(vec2(p.x*200.,-p.y*H*.5)-cam.xy)/cam.z; }`;
const SEA_F = `#version 300 es
precision highp float; in vec2 w; uniform float time,scroll,storm; uniform sampler2D wv; uniform vec3 beam; uniform vec4 E[4]; out vec4 o;
// warm light from a source at offset d: broad diffuse plus broken glitter on the wave faces
vec3 lit(vec3 n,vec2 d,float R,vec3 col){ float f=exp(-dot(d,d)/(R*R)); vec3 l=normalize(vec3(d,46.)); return col*f*(max(dot(n,l),0.)*.34+pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),26.)*.75); }
void main(){ vec2 q=vec2(w.x,w.y-scroll);
 vec3 big=texture(wv,q/1500.+vec2(time*.0012,0.)).rgb, A=texture(wv,q/330.+vec2(time*.011,time*.017)).rgb, B=texture(wv,q.yx/171.+vec2(-time*.021,time*.015)).rgb, D=texture(wv,q/88.+vec2(time*.03,-time*.036)).rgb;
 vec2 s=((A.xy-.5)*1.25+(B.yx-.5)*.95+(D.xy-.5)*.55)*(1.7+.9*storm); float h=A.b*.55+B.b*.3+D.b*.15; vec3 n=normalize(vec3(-s,1.));
 vec3 c=mix(vec3(.012,.115,.175),vec3(.022,.265,.315),smoothstep(.25,.75,big.b)); float dif=dot(n,normalize(vec3(-.55,-.62,.62)));
 c*=.50+.85*dif; c+=vec3(.02,.15,.15)*smoothstep(.50,.80,h); c+=vec3(.16,.27,.31)*pow(1.-n.z,1.5)*1.5;
 float sp=pow(max(dot(n,normalize(vec3(-.40,-.46,1.))),0.),90.); c+=vec3(1.,.95,.82)*sp*(.15-.10*storm);
 if(beam.z>0.) c+=lit(n,vec2(beam.x-w.x,max(0.,w.y-beam.y)*-1.),82.,vec3(1.,.56,.17)*beam.z);
 for(int i=0;i<4;i++) if(E[i].w>0.) c+=lit(n,E[i].xy-w,E[i].z*1.15,vec3(1.,.48,.14)*E[i].w);
 float cap=smoothstep(.66,.80,h+(D.b-.5)*.35)*(.10+.60*storm); c=mix(c*(1.-.42*storm),vec3(.62,.72,.76)*(1.-.3*storm),cap); o=vec4(c,1.); }`;

// canyon floor: wind-rippled sand, a shallow muddy river that meanders with the scroll, dust carried by the wind
const SAND_F = `#version 300 es
precision highp float; in vec2 w; uniform float time,scroll,storm; uniform sampler2D wv; uniform vec3 beam; uniform vec4 E[4],dam; uniform vec2 jets; out vec4 o;
vec3 lit(vec3 n,vec2 d,float R,vec3 col){ float f=exp(-dot(d,d)/(R*R)); vec3 l=normalize(vec3(d,46.)); return col*f*(max(dot(n,l),0.)*.42); }
void main(){ vec2 q=vec2(w.x,w.y-scroll);
 vec3 big=texture(wv,q/900.).rgb, mid=texture(wv,q.yx/260.+.3).rgb, rip=texture(wv,vec2(q.x*.4+q.y*.9,q.y*.5-q.x)/95.).rgb, g=texture(wv,q/47.).rgb;
 float m=big.b*.6+mid.b*.4; vec3 n=normalize(vec3(-((rip.xy-.5)*.55+(mid.xy-.5)*.40+(g.xy-.5)*.28),1.)); float dif=dot(n,normalize(vec3(-.55,-.62,.62)));
 vec3 c=mix(vec3(.46,.32,.215),vec3(.58,.425,.295),smoothstep(.3,.7,m)); c*=.62+.52*dif; c*=.94+.12*g.b;
 float mx=200.+58.*sin(q.y*.0068+1.)+26.*sin(q.y*.0171), wd=25.+9.*sin(q.y*.011+2.)+(mid.b-.5)*26.;
 // a dam holds a basin upstream and lets white water out of the sluice, or out of the turbines
 float dn=w.y-dam.y, lake=9e3, wh=0.; mx=mix(mx,dam.x,dam.w*exp(-dn*dn/14400.)); float e=abs(w.x-mx)-wd;
 if(dam.w>0.){ float bx=(w.x-200.)/200.; lake=max(-dn-250.+bx*bx*170.+(mid.b-.5)*110.,dn); e=min(e,lake);
  if(dam.z>0.){ float g=mix(dam.z*.85,wd,smoothstep(0.,110.,dn))-max(dn-90.,0.)*.42, a=abs(w.x-dam.x)-g; e=min(e,max(a,-dn)); wh=smoothstep(4.,-16.,a)*smoothstep(-34.,0.,dn)*exp(-max(dn,0.)/105.); }
  for(int i=0;i<2;i++){ float k=i==0?jets.x:jets.y; if(k<=0.) continue; vec2 z=vec2(w.x-dam.x-(i==0?-84.:84.),(dn-62.)*.42); float a=length(z)-40.; if(dn>0.) e=min(e,a); wh+=k*smoothstep(2.,-22.,a)*exp(-max(dn-20.,0.)/70.)*step(0.,dn); } }
 c=mix(c,c*vec3(.60,.58,.56),smoothstep(20.,2.,e)); 
 vec2 fl=q/120.; vec3 A=texture(wv,fl+vec2(time*.012,-time*.075)).rgb, B=texture(wv,fl.yx*1.9+vec2(-time*.09,time*.02)).rgb; vec3 wn=normalize(vec3(-((A.xy-.5)+(B.yx-.5))*1.5,1.));
 vec3 wa=mix(vec3(.20,.20,.15),vec3(.27,.30,.24),smoothstep(-2.,-26.,e))*(.62+.55*dot(wn,normalize(vec3(-.55,-.62,.62)))); wa+=vec3(.42,.46,.42)*pow(1.-wn.z,1.4)*.8+vec3(.9,.8,.62)*pow(max(dot(wn,normalize(vec3(-.4,-.46,1.))),0.),80.)*.16;
 wa=mix(wa,wa*vec3(.50,.86,1.02),smoothstep(-2.,-70.,lake)*.85);
 if(wh>0.){ float f=texture(wv,vec2(w.x/58.,w.y/210.-time*1.15)).b*.6+texture(wv,vec2(w.x/31.+.4,w.y/120.-time*1.7)).b*.4; wa=mix(wa,vec3(.80,.84,.80),clamp(wh*smoothstep(.30,.62,f)*1.15,0.,.92)); }
 float river=smoothstep(1.5,-2.5,e); c=mix(c,wa,river); n=mix(n,wn,river); c+=vec3(.20,.16,.11)*exp(-pow((e+1.)/2.2,2.))*(.35+.5*A.b);
 if(beam.z>0.) c+=lit(n,vec2(beam.x-w.x,max(0.,w.y-beam.y)*-1.),82.,vec3(.9,.5,.16)*beam.z);
 for(int i=0;i<4;i++) if(E[i].w>0.) c+=lit(n,E[i].xy-w,E[i].z*1.15,vec3(.9,.42,.13)*E[i].w);
 float d1=texture(wv,vec2(w.x/420.-time*.10,(w.y-scroll*.8)/260.+time*.05)).b, d2=texture(wv,vec2(w.x/190.-time*.23,(w.y-scroll*.9)/130.)).b;
 float dust=smoothstep(.50,.78,d1*.65+d2*.35)*(.10+.55*storm)+storm*.16; o=vec4(mix(c,vec3(.58,.43,.29),dust),1.); }`;

// the flood: a brown wall of water running down the whole gorge behind a breaking front
const FLOOD_F = `#version 300 es
precision highp float; in vec2 w; uniform float time,H; uniform sampler2D wv; uniform vec3 beam; out vec4 o; // beam = top, front, opacity
void main(){ float n=texture(wv,vec2(w.x/210.,time*.35)).b, n2=texture(wv,vec2(w.x/64.,time*.9)).b, fr=beam.y+(n-.5)*90.+(n2-.5)*34.-w.y; if(fr<0.||w.y<beam.x) discard;
 float bend=sin(w.y*.012-time*2.2)*7.; vec3 A=texture(wv,vec2((w.x+bend)/260.,w.y/1500.-time*.30)).rgb, B=texture(wv,vec2((w.x-bend)/120.+.3,w.y/900.-time*.46)).rgb, C=texture(wv,vec2((w.x+bend*.5)/54.,w.y/520.-time*.80)).rgb;
 vec3 N=normalize(vec3(-((A.xy-.5)*1.2+(B.xy-.5)*.9+(C.xy-.5)*.35),1.)); float h=A.b*.5+B.b*.32+C.b*.18, d=dot(N,normalize(vec3(-.55,-.62,.62)));
 vec3 c=mix(vec3(.10,.165,.155),vec3(.27,.335,.285),smoothstep(.32,.68,h))*(.50+.80*d); c+=vec3(.9,.86,.72)*pow(max(dot(N,normalize(vec3(-.4,-.46,1.))),0.),50.)*.20;
 float foam=smoothstep(.60,.80,h+(C.b-.5)*.25)*.6, edge=exp(-fr/34.), out_=exp(-(w.y-beam.x)/70.); foam=max(foam,clamp((edge*1.5+out_)*smoothstep(.28,.55,B.b*.5+C.b*.5),0.,1.)); c=mix(c,vec3(.80,.80,.72),foam);
 float a=beam.z*smoothstep(0.,7.,fr)*.94; o=vec4(c*a,a); }`;

// post: bright pass -> two blurs -> composite with heat shimmer. w is the logical position, so effects line up with the sprites
const BRIGHT_F = `#version 300 es
precision mediump float; in vec2 v; in vec2 w; uniform sampler2D t; uniform vec2 px; out vec4 o;
void main(){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 c=texture(t,v+px*vec2(i&1,i>>1)*2.-px).rgb; float hi=max(c.r,max(c.g,c.b)), lo=min(c.r,min(c.g,c.b)); s+=c*smoothstep(.72,1.,hi)*(hi-lo*.72); } o=vec4(s*.25,1.); }`;
const BLUR_F = `#version 300 es
precision mediump float; in vec2 v; in vec2 w; uniform sampler2D t; uniform vec2 px; out vec4 o;
void main(){ o=vec4((texture(t,v).rgb*.227+(texture(t,v+px*1.385).rgb+texture(t,v-px*1.385).rgb)*.316+(texture(t,v+px*3.231).rgb+texture(t,v-px*3.231).rgb)*.0703),1.); }`;
const POST_F = `#version 300 es
precision highp float; in vec2 v; in vec2 w; uniform sampler2D t,bl; uniform float H,time,amp,surge,haze; uniform vec3 beam,jet; uniform vec4 E[4],X[4]; out vec4 o;
void main(){ float k=0.; vec2 d=vec2(0.);
 if(beam.z>0.){ float q=abs(w.x-beam.x); k+=beam.z*smoothstep(14.,34.,q)*exp(-q*q/3000.)*smoothstep(beam.y+30.,beam.y-20.,w.y); }
 if(jet.z>0.){ vec2 q=(w-jet.xy)/vec2(20.,46.); k+=jet.z*.6*exp(-dot(q,q)); }
 for(int i=0;i<4;i++) if(X[i].w>0.){ vec2 q=w-X[i].xy; float r=length(q)+.001; k+=X[i].w*.9*exp(-r*r/(X[i].z*X[i].z*.5)); float s=(r-X[i].z*(1.75-1.35*X[i].w))/11.; d-=q/r*exp(-s*s)*3.5*X[i].w; }
 k=min(k+surge*.16+haze,1.1)*smoothstep(34.,70.,length(w-jet.xy+vec2(0.,78.)));
 d+=k*1.6*vec2(sin(w.y*.21+time*17.+sin(w.x*.13+time*5.)*1.6),.6*sin(w.x*.19-time*13.+w.y*.11));
 vec3 c=texture(t,v+d*amp*vec2(1./400.,-1./H)).rgb, b=min(texture(bl,v).rgb*(.62-.42*surge),1.); o=vec4(c+b*(1.-c),1.); }`;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.buf = new ArrayBuffer(MAX * 4 * FL * 4); this.f = new Float32Array(this.buf); this.b = new Uint8Array(this.buf); this.n = 0;
    this.parts = Array.from({ length: 220 }, () => ({ on: false })); this.ex = Array.from({ length: 50 }, () => ({ on: false })); this.rings = Array.from({ length: 10 }, () => ({ on: false }));
    this.trauma = 0; this.shakeOn = 1; this.flashOn = 1; this.time = 0; this.white = 0; this.storm = 0; this.cloudA = 0; this.clouds = []; this.cue = 0;
    this.tint('sea'); this.fxOn = 1; this.lite = false; this.slow = 0; this.E = new Float32Array(16); this.X = new Float32Array(16);
    this.setup();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.setup(); this.load().then(() => this.pack && this.loadPack(this.pack)).then(() => { this.lost = false; }); });
  }
  prog(v, f) {
    const g = this.gl, p = g.createProgram();
    for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(o)); g.attachShader(p, o); }
    g.bindAttribLocation(p, 0, 'p'); g.linkProgram(p); const u = {}; for (const k of ['cam', 'H', 'time', 'scroll', 'storm', 'beam', 'E', 'X', 'jet', 'surge', 'haze', 'dam', 'jets', 'amp', 'px', 'bl']) u[k] = g.getUniformLocation(p, k); return { p, u };
  }
  setup() {
    const g = this.gl; this.spr = this.prog(SPR_V, SPR_F); this.sea = this.prog(SEA_V, SEA_F); this.sand = this.prog(SEA_V, SAND_F); this.water = this.prog(SEA_V, FLOOD_F); this.bright = this.prog(SEA_V, BRIGHT_F); this.blur = this.prog(SEA_V, BLUR_F); this.post = this.prog(SEA_V, POST_F); this.rt = null;
    this.vao = g.createVertexArray(); g.bindVertexArray(this.vao); this.vb = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.vb); g.bufferData(g.ARRAY_BUFFER, this.buf.byteLength, g.DYNAMIC_DRAW);
    const at = (n, s, t, nm, off) => { const l = g.getAttribLocation(this.spr.p, n); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, s, t, nm, FL * 4, off); };
    at('p', 2, g.FLOAT, false, 0); at('uv', 2, g.FLOAT, false, 8); at('c', 4, g.UNSIGNED_BYTE, true, 16); at('m', 4, g.UNSIGNED_BYTE, true, 20);
    const ix = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) ix.set([0, 1, 2, 2, 1, 3].map(k => k + i * 4), i * 6);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW);
    this.vao2 = g.createVertexArray(); g.bindVertexArray(this.vao2); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    for (const q of [this.sea, this.sand, this.water, this.bright, this.blur, this.post]) { const l = g.getAttribLocation(q.p, 'p'); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0); } g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  }
  tint(k) { this.th = THEME[k] || THEME.sea; }
  // Level II art: its sprites go into the free rows of the same atlas, so batching does not change
  async loadPack(pk) {
    const g = this.gl, i = new Image(); i.src = pk.strip; await i.decode(); const land = await Promise.all(pk.land.map(s => this.one(s)));
    pk.setup?.(this);
    g.bindTexture(g.TEXTURE_2D, this.atlas.t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 2048 - i.height, g.RGBA, g.UNSIGNED_BYTE, i); g.generateMipmap(g.TEXTURE_2D);
    Object.assign(atlasMap, pk.map); this.landTex.splice(4, 4, ...land).forEach(l => g.deleteTexture(l.t)); this.pack = pk;
  }
  async one(src) { const g = this.gl; const i = new Image(); i.src = src; await i.decode(); const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, i);
      g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return { t, w: i.width, h: i.height }; }
  async load() {
    const g = this.gl, [a, c, wv, ...l] = await Promise.all([atlasUrl, cloudsUrl, wavesUrl, land0, land1, land2, land3].map(s => this.one(s))); this.atlas = a; this.cloudTex = c; this.landTex = l; this.waves = wv; g.bindTexture(g.TEXTURE_2D, wv.t); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT);
  }
  resize(w, h, H) { this.H = H; const d = Math.min(devicePixelRatio || 1, 2); this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
  // off-screen targets: full frame, then bloom at 1/4 and 1/8. Rebuilt when the canvas changes size
  targets() {
    const g = this.gl, w = this.cv.width, h = this.cv.height; if (this.rt && this.rt[0].w === w && this.rt[0].h === h) return;
    for (const r of this.rt || []) { g.deleteTexture(r.t); g.deleteFramebuffer(r.f); }
    this.rt = [1, 4, 8, 8].map(k => { const r = { w: Math.max(1, Math.round(w / k)), h: Math.max(1, Math.round(h / k)), t: g.createTexture(), f: g.createFramebuffer() }; g.bindTexture(g.TEXTURE_2D, r.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, r.w, r.h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      for (const [a, b] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b);
      g.bindFramebuffer(g.FRAMEBUFFER, r.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, r.t, 0); return r; });
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE && !g.isContextLost()) this.lite = true;
  }
  // the four strongest explosions light the sea (E) and bend the air (X)
  heatSources(pz) {
    this.E.fill(0); this.X.fill(0); let n = 0; const f = this.flashOn ? 1 : 0.35;
    for (const e of this.ex.filter(e => e.on && e.t < 0.6).sort((a, b) => b.size * (1 - b.t) - a.size * (1 - a.t)).slice(0, 4)) { const k = 1 - e.t / 0.6; this.E.set([e.x, e.y, e.size, k * k * f * (e.z >= 0.5 ? 0.45 : 1) * (1 - 0.3 * pz)], n); this.X.set([e.x, e.y, e.size * 0.75, k], n); n += 4; }
  }
  finish(cam, p, G, t, beam) {
    const g = this.gl, r = this.rt, pass = (q, src, dst, x, y) => { g.bindFramebuffer(g.FRAMEBUFFER, dst ? dst.f : null); g.viewport(0, 0, dst ? dst.w : this.cv.width, dst ? dst.h : this.cv.height); g.useProgram(q.p); g.bindTexture(g.TEXTURE_2D, src.t); if (q.u.px) g.uniform2f(q.u.px, x, y); };
    const tri = () => g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(this.vao2);
    pass(this.bright, r[0], r[1], 1 / r[0].w, 1 / r[0].h); tri(); pass(this.blur, r[1], r[2], 1.6 / r[2].w, 0); tri(); pass(this.blur, r[2], r[3], 0, 1.6 / r[3].h); tri();
    const q = this.post, u = q.u; pass(q, r[0], null); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, r[3].t); g.activeTexture(g.TEXTURE0); g.uniform1i(u.bl, 1); g.uniform4fv(u.cam, cam); g.uniform1f(u.H, this.H); g.uniform1f(u.time, t % 1000); g.uniform1f(u.amp, this.shakeOn ? 1 : 0);
    g.uniform1f(u.haze, (this.th.haze || 0) * (1 - p.z)); g.uniform1f(u.surge, G.surge && G.surge.t >= 0 && this.th === THEME.sea ? Math.min(1, (4 - G.surge.t) * 2) : 0); g.uniform3fv(u.beam, beam); g.uniform3f(u.jet, p.x, p.y + 78, p.dead ? 0 : 1); g.uniform4fv(u.X, this.X); tri();
  }
  reset() { for (const l of [this.parts, this.ex, this.rings]) for (const i of l) i.on = false; this.trauma = 0; this.white = 0; this.storm = 0; this.cue = 0;
    this.clouds = Array.from({ length: 7 }, (_, i) => this.cloud({}, i * 190 - 500)); }
  cloud(c, y) { c.x = Math.random() < 0.5 ? -20 + Math.random() * 110 : 310 + Math.random() * 110; c.y = y; c.k = Math.floor(Math.random() * 4); c.s = 230 + Math.random() * 190; c.v = 1.35 + Math.random() * 0.5; c.f = Math.random() < 0.5 ? -1 : 1; return c; }

  cloudQuad(c, x, y, s, a) { const u = (c.k & 1) / 2, v = (c.k >> 1) / 2; this.quad(x, y, s * c.f, s, 0, a, u, v, u + 0.5, v + 0.5); }
  // ---- batching ----
  flush() { if (!this.n) return; const g = this.gl; g.bindBuffer(g.ARRAY_BUFFER, this.vb); g.bufferSubData(g.ARRAY_BUFFER, 0, this.b, 0, this.n * 4 * FL * 4); g.drawElements(g.TRIANGLES, this.n * 6, g.UNSIGNED_SHORT, 0); this.n = 0; this.calls++; }
  tex(t) { if (this.cur !== t) { this.flush(); this.cur = t; this.gl.bindTexture(this.gl.TEXTURE_2D, t.t); } }
  quad(x, y, w, h, rot, a, u0, v0, u1, v1) {
    if (a <= 0.004) return; if (this.n >= MAX) this.flush();
    const c = Math.cos(rot), s = Math.sin(rot), o = this.n++ * 4 * FL, f = this.f, b = this.b, hw = w / 2, hh = h / 2;
    for (let i = 0; i < 4; i++) { const lx = i & 1 ? hw : -hw, ly = i & 2 ? hh : -hh, k = o + i * FL, q = k * 4 + 16; f[k] = x + lx * c - ly * s; f[k + 1] = y + lx * s + ly * c; f[k + 2] = i & 1 ? u1 : u0; f[k + 3] = i & 2 ? v1 : v0;
      b[q] = this.r * 255; b[q + 1] = this.g * 255; b[q + 2] = this.bl * 255; b[q + 3] = Math.min(1, a) * 255; b[q + 4] = this.sat * 255; b[q + 5] = this.addv * 255; b[q + 6] = this.fl * 255; b[q + 7] = 0; }
  }
  style(r = 1, g = 1, b = 1, add = 0, sat = 1, fl = 0) { this.r = r; this.g = g; this.bl = b; this.addv = add; this.sat = sat; this.fl = fl; }
  // width in logical px; height follows the art unless given
  s(name, x, y, w, rot = 0, a = 1, h = 0) { const m = atlasMap[name]; this.quad(x, y, w, h || w * m[3] / m[2], rot, a, m[0] / 2048, m[1] / 2048, (m[0] + m[2]) / 2048, (m[1] + m[3]) / 2048); }
  // the inactive layer fades to 35 % opacity and half saturation; follows the player's altitude continuously
  see(z, pz, fl = 0) { const d = Math.min(1, Math.abs(z - pz)); this.style(...this.th.tint, 0, 1 - 0.5 * d, fl); return 1 - 0.65 * d; }

  // ---- effects ----
  spark(x, y, n, sp, life, size, r, g, b, kind = 'glow') { for (const p of this.parts) { if (!n) break; if (p.on) continue; n--; const a = Math.random() * 6.283, v = sp * (0.3 + Math.random()); Object.assign(p, { on: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: life * (0.6 + Math.random() * 0.8), size, r, g, b, kind }); } }
  boom(x, y, size, z = 0) { const e = this.ex.find(e => !e.on); if (e) Object.assign(e, { on: true, x, y, size, t: 0, rot: Math.random() * 6.28, z }); }
  debris(x, y, n) { this.spark(x, y, n, 190, 0.9, 7, 0.10, 0.11, 0.13, 'chip'); }
  ring(x, y, r0, r1, life, r, g, b, name = 'ring') { const e = this.rings.find(e => !e.on); if (e) Object.assign(e, { on: true, x, y, r0, r1, life, t: 0, r, g, b, name }); }
  shake(v) { this.trauma = Math.min(1, this.trauma + v); }
  on(e, G) {
    const p = G.p; this.th.on?.(this, e, G);
    switch (e.type) {
      case 'spark': this.spark(e.x, e.y, 2, 130, 0.2, 7, 0.6, 0.95, 1); this.spark(e.x, e.y, 1, 6, 0.09, 30, 0.7, 0.97, 1, 'star'); break;
      case 'kill': { const big = e.a === 'corvette' || !e.b && e.a !== 'drone'; this.boom(e.x, e.y, big ? 130 : 100, e.b); if (big) { this.boom(e.x + 8, e.y - 26, 80, e.b); this.boom(e.x - 6, e.y + 28, 90, e.b); } this.spark(e.x, e.y, 18, 230, 0.5, 9, 1, 0.65, 0.2); this.spark(e.x, e.y, 6, 46, 1.3, 46, 0.26, 0.25, 0.26, 'smoke'); this.debris(e.x, e.y, big ? 12 : 8); if (!e.b) this.ring(e.x, e.y, 16, 62, 1.1, ...this.th.foam, 'foam'); this.ring(e.x, e.y, 10, 80, 0.35, 1, 0.7, 0.35); this.shake(big ? 0.4 : 0.3); break; }
      case 'pop': this.boom(e.x, e.y, 54); this.spark(e.x, e.y, 6, 120, 0.3, 7, 1, 0.6, 0.2); break;
      case 'slip': this.ring(p.x, p.y, 20, 66, 0.42, 1, 1, 1, 'plasma'); this.spark(e.x, e.y, 9, 170, 0.35, 8, e.b ? 0.9 : 1, e.b ? 0.45 : 0.7, e.b ? 1 : 0.25); if (e.a === 1) this.shake(0.22); break;
      case 'shift': this.ring(p.x, p.y, e.a ? 14 : 58, e.a ? 58 : 14, 0.24, e.a ? 0.35 : 0.65, 1, e.a ? 1 : 0.35); break;
      case 'hurt': this.boom(p.x, p.y, 70, p.z); this.spark(p.x, p.y, 16, 210, 0.45, 9, 1, 0.5, 0.2); this.shake(0.65); this.red = 1; break;
      case 'crash': this.spark(p.x, p.y - 12, 14, 190, 0.8, 9, 0.45, 0.42, 0.38, 'chip'); this.spark(p.x, p.y, 6, 50, 1, 44, 0.45, 0.42, 0.4, 'smoke'); break;
      case 'dead': for (let i = 0; i < 4; i++) this.boom(p.x + (Math.random() - 0.5) * 40, p.y + (Math.random() - 0.5) * 40, 120, p.z); this.spark(p.x, p.y, 40, 300, 0.9, 10, 1, 0.6, 0.2); this.shake(1); break;
      case 'gen': this.debris(e.x, e.y, 16); for (let i = 0; i < 4; i++) this.boom(e.x + (Math.random() - 0.5) * 50, e.y + (Math.random() - 0.5) * 50, 110); this.ring(e.x, e.y, 20, 170, 0.6, 1, 0.6, 0.2); this.shake(0.8); break;
      case 'surge': this.shake(0.7); break;
      case 'boom': this.boom(e.x, e.y, 110, G.p.z); this.spark(e.x, e.y, 6, 200, 0.5, 9, 1, 0.6, 0.2); this.shake(0.22); break;
      case 'bossDead': for (let i = 0; i < 9; i++) this.boom(e.x + (Math.random() - 0.5) * 300, e.y + (Math.random() - 0.5) * 120, 180, G.p.z); this.ring(e.x, e.y, 30, 420, 0.9, 1, 0.9, 0.7); this.shake(1); this.white = 0.8; break;
      case 'beam': this.ring(p.x, p.y, 20, 130, 0.4, 1, 0.85, 0.3); this.shake(0.5); break;
      case 'pickup': this.ring(e.x, e.y, 10, SHOT[e.a] ? 95 : 60, 0.4, ...LOOT[e.a]); this.spark(e.x, e.y, 10, 110, 0.4, 8, 1, 0.9, 0.6); break;
      case 'gate': this.ring(p.x, p.y, 20, 110, 0.5, 0.5, 1, 0.6); this.spark(p.x, p.y, 12, 160, 0.4, 8, 0.6, 1, 0.6); break;
      case 'lost': this.ring(e.x, e.y, 22, 6, 0.3, 0.6, 1, 0.9); break;
      case 'ready': this.ring(p.x, p.y, 70, 24, 0.45, 1, 0.8, 0.25); break;
      case 'drone': this.ring(e.x, e.y, 14, 56, 0.35, e.a ? 0.8 : 1, e.a ? 0.35 : 0.6, e.a ? 1 : 0.2); break;
    }
  }

  // ---- frame ----
  draw(G, dt, simDt) {
    if (this.lost) return; const g = this.gl, H = this.H, p = G.p, t = this.time += dt, pz = p.z, B = G.boss; this.calls = 0;
    this.trauma = Math.max(0, this.trauma - 1.5 * dt); if (p.beam > 0) this.trauma = Math.max(this.trauma, 0.28); const k = this.trauma ** 2 * this.shakeOn;
    this.storm += ((B?.side === LOW && B.st === 'final' ? 0.9 : G.scene.storm || 0) - this.storm) * Math.min(1, dt * 0.7);
    const zoom = 1.045 - 0.045 * pz, cx = Math.sin(t * 51) * 11 * k, cy = Math.sin(t * 69) * 9 * k, sea = this.th === THEME.sea, F = sea ? this.sea : this.th.prog || this.sand;
    // too many slow frames: drop the post pass for this visit, keep the lit sea
    if (dt > 0 && !this.lite) { this.slow = dt > 1 / 42 ? this.slow + dt : Math.max(0, this.slow - dt * 0.5); if (this.slow > 2) this.lite = true; }
    const post = this.fxOn && !this.lite; if (post) this.targets();
    const cam = this.cam = [cx, cy, zoom, 0], beam = [p.x, p.y - 34, this.fxOn && p.beam > 0 ? Math.min(1, (T.beam - p.beam) * 8, p.beam * 6) * (0.92 + 0.08 * Math.sin(t * 57)) : 0];
    if (this.fxOn) this.heatSources(pz); else { this.E.fill(0); this.X.fill(0); }
    g.bindFramebuffer(g.FRAMEBUFFER, post ? this.rt[0].f : null); g.viewport(0, 0, this.cv.width, this.cv.height);
    g.useProgram(F.p); g.uniform4f(F.u.cam, cx, cy, zoom, 0); g.uniform1f(F.u.H, H); g.uniform1f(F.u.time, t % 1000); g.uniform1f(F.u.scroll, G.dist); g.uniform1f(F.u.storm, this.storm); g.uniform3fv(F.u.beam, beam); g.uniform4fv(F.u.E, this.E);
    if (!sea) { const d = G.en.items.find(e => e.on && e.type === 'dam'), j = k => B.gens[k] > 0 ? (B.open === k ? 1 : 0.45) : 0; if (B) { g.uniform4f(F.u.dam, B.x, B.y + 80, 0, 1); g.uniform2f(F.u.jets, j(0), j(1)); } else { g.uniform4f(F.u.dam, d ? d.x : 0, d ? d.y : 0, GATE, d ? 1 : 0); g.uniform2f(F.u.jets, 0, 0); } } this.th.floor?.(g, G); g.bindTexture(g.TEXTURE_2D, this.waves.t); g.bindVertexArray(this.vao2); g.drawArrays(g.TRIANGLES, 0, 3);
    g.useProgram(this.spr.p); g.uniform4f(this.spr.u.cam, cx, cy, zoom, 0); g.uniform1f(this.spr.u.H, H); g.bindVertexArray(this.vao); this.cur = null;
    // coast
    const dim = 1 - (sea ? 0.4 : 0.22) * this.storm; this.style(dim, dim, dim);
    for (const l of G.land) { this.tex(this.landTex[l.tile]); this.quad(W / 2, l.y + LAND_H / 2, W, LAND_H + 3, 0, 1, 0, 0.0015, 1, 0.9985); } // slight overlap, or a line shows between tiles
    this.tex(this.cloudTex); this.style(...this.th.shade); for (const c of this.clouds) this.cloudQuad(c, c.x + 58, c.y + 82, c.s * 1.04, this.cloudA * 0.30);
    this.tex(this.atlas);
    if (beam[2] > 0) { this.style(1, 0.55, 0.18, 1); this.s('glow', p.x, p.y / 2 - 30, 330, 0, 0.20 * beam[2], p.y * 1.5); } // same light on land
    // boss shadow arrives before the boss does
    if (sea && G.act >= 3 && !G.over?.win) { const by = B ? B.y + 40 : -230 + Math.min(1, (G.time - G.level.acts[3].t) / 15) * 190; this.style(0, 0.02, 0.04); this.s('boss_hull', B ? B.x + 24 : 224, by + 34, 405, 0, 0.34); }

    this.lowWorld(G, t, pz);
    this.explosions(simDt, G, 0);
    this.bullets(G, LOW, pz, t);
    if (p.layer === LOW || p.trans > 0) { if (pz < 0.5) this.player(G, t); }
    this.surge(G, t);
    // mist and clouds: under the aircraft on High, thin veil at the borders on Low
    if (pz > 0.02) { this.style(...this.th.mist); this.s('white', W / 2, H / 2, W * 1.3, 0, 0.15 * pz * (sea ? 1 - 0.5 * this.storm : 1 + 1.3 * this.storm), H * 1.3); }
    this.tex(this.cloudTex); const cd = this.th.cloud.map((v, i) => sea ? v * (1 - 0.5 * this.storm) : v + ((this.th.gust || [0.86, 0.66, 0.46])[i] - v) * this.storm); this.style(...cd);
    const dense = G.scene.cloud ?? 0.6; this.cloudA += (dense - this.cloudA) * Math.min(1, dt * 0.8);
    for (const c of this.clouds) { c.y += Math.max(G.v, 24) * c.v * simDt; if (c.y > H + 260) this.cloud(c, -300 - Math.random() * 260); this.cloudQuad(c, c.x, c.y, c.s * (1 + pz * 0.12), this.cloudA * (0.30 + 0.66 * pz)); }
    this.tex(this.atlas);
    if (B && sea) this.bossHull(G, t, pz);
    this.highWorld(G, t, pz);
    this.explosions(simDt, G, 1);
    this.bullets(G, HIGH, pz, t);
    if (B?.laser) this.lasers(G, t, pz);
    this.beam(G, t);
    if (pz >= 0.5) this.player(G, t);
    this.fx(simDt);
    if (this.th.over) this.th.over(this, G, t, pz); else if (this.storm > 0.05) sea ? this.rain(t, H) : this.gusts(t, H, pz);
    if (!G.over && !p.dead) this.obstacles(G, t);
    if (!G.over) this.enemyShots(G, p.layer, pz, t);
    this.white = Math.max(0, this.white - dt * 1.4); this.red = Math.max(0, (this.red || 0) - dt * 2.2);
    if (this.flashOn && this.white > 0) { this.style(); this.s('white', W / 2, H / 2, W * 1.3, 0, this.white * 0.8, H * 1.3); }
    this.flush(); if (post) this.finish(cam, p, G, t, beam);
  }
  player(G, t) {
    const p = G.p; if (p.dead) return; const s = T.scaleLow + (1 - T.scaleLow) * p.z, blink = p.inv > 0 && Math.floor(t * 16) % 2, x = p.x, y = p.y, w = 88 * s;
    const jit = 1 + Math.sin(t * 70) * 0.12; const L = (62 + (p.beam > 0 ? 30 : 0)) * s * jit; for (const o of [-6.4, 6.4]) { this.style(...(this.th === THEME.sea ? [0.25, 0.7, 1] : [1, 0.62, 0.2]), 1); this.s('glow', x + o * s, y + 44 * s + L * 0.42, 22 * s, 0, 0.9, L * 1.5); this.style(0.6, 0.9, 1, 0.8); this.s('flame', x + o * s, y + 36 * s + L * 0.5, 12 * s, 0, 1, L); }
    this.style(0.8, 0.95, 1, 0.4); for (const o of [-41, 41]) this.s('glow', x + o * s * (1 - Math.abs(p.bank) * 0.22), y + 62 * s, 5 * s, 0, 0.20 + 0.25 * p.z, 100 * s);
    this.style(1, 1, 1, 0, 1, blink ? 0.75 : p.trans > 0 ? 0.35 : 0); this.s(this.th.player, x, y + 2 * s, w * (1 - Math.abs(p.bank) * 0.22), p.bank * 0.10, blink ? 0.55 : 1, 99 * s);
    // diegetic ring: altitude colour, thicker while the Slipstream bonus runs
    const lo = 1 - p.z; this.cue += ((p.window ? 1 : 0) - this.cue) * 0.45; if (this.cue > 0.02 && p.trans <= 0) { this.style(1, 0.93, 0.55, 0.9); this.s('ring', x, y, 72 + (1 - this.cue) * 40, 0, this.cue); this.s('ring', x, y, 76 + (1 - this.cue) * 40, 0, this.cue * 0.6); this.style(1, 0.85, 0.35, 1); this.s('glow', x, y, 110, 0, this.cue * 0.28); }
    if (p.trans > 0) { this.style(0.4 + 0.4 * lo, 1, 1 - 0.6 * lo, 0.9); this.s('ring', x, y, T.graze * 2.7, 0, 0.95); this.style(1, 1, 1, 0.9); this.s('plasma', x, y, T.graze * 3.4, t * 9, 0.9); }
    else if (G.slipT > 0) { this.style(1, 1, 1, 0.9); this.s('plasma', x, y, 116 * s, t * 3, 0.25 + 0.5 * Math.min(1, G.slipT)); }
    else { this.style(0.4 + 0.4 * lo, 1, 1 - 0.6 * lo, 0.9); this.s('ring', x, y, 112 * s, 0, 0.16); }
    if (p.charge >= 100 && p.beam <= 0) { this.style(1, 0.75, 0.2, 1); this.s('ring', x, y, (124 + Math.sin(t * 9) * 8) * s, 0, 0.6); }
    if (G.in.fire && p.beam <= 0 && !G.over) { this.style(...(LOOT[p.weapon] || [0.4, 0.9, 1]), 1); for (const o of [-10, 10]) this.s('glow', x + o * s, y - 30 * s, 24 * s, 0, 0.5 + 0.4 * Math.sin(t * 63)); }
    this.style(1, 1, 1, 0.6); this.s('glow', x, y, 15, 0, 0.9);
  }
  shadow(name, x, y, w, rot, z, h = 0) { this.sat = 1; if (z < 0.5) { this.style(0, 0.03, 0.05); this.s(name, x + 9, y + 12, w, rot, 0.42, h); } else { this.style(0, 0.03, 0.05); this.s('blob', x + 44, y + 62, w * 1.5, 0, 0.30, w * 1.5); } }
  lowWorld(G, t, pz) {
    const p = G.p, B = G.boss, dry = this.th === THEME.canyon, rock = this.th.rock || 'rock'; if (B && dry) this.damWall(G, t, pz);
    if (dry) for (const e of G.en.items) if (e.on && e.type === 'turret') { this.style(0, 0.03, 0.05); this.s('blob', e.x + 6, e.y + 8, 88, 0, 0.45); }
    if (!dry) for (const e of G.en.items) if (e.on && (e.type === 'rock' || e.type === 'turret')) { const s = e.type === 'rock' ? e.s : 0.72, a = Math.min(1, 1.45 - 1.0 * pz); this.style(...(this.th.wash?.[0] || [0.55, 0.9, 0.85])); this.s('blob', e.x, e.y, 150 * s, 0, 0.5 * a); this.style(...(this.th.wash?.[1] || [1, 1, 1])); this.s('foam', e.x, e.y, 112 * s * (1 + Math.sin(t * 1.7 + e.k) * 0.03), e.k + t * 0.05, 0.75 * a); this.shadow(rock + e.k, e.x + 3, e.y + 4, 80 * s, e.k, 0); this.see(0, pz); this.s(rock + e.k, e.x, e.y, 80 * s, e.k, a); }
    this.th.low?.(this, G, t, pz);
    for (const e of G.en.items) if (e.on && e.z < 0.5) this.carrier(e, t, 1 - 0.5 * pz);
    for (const e of G.en.items) if (e.on) {
      if (e.type === 'corvette') { this.style(); this.s('wake', e.x, e.y - 62, 40, 0, 0.55, -120); this.shadow('corvette', e.x, e.y, 26, 0, 0); this.s('corvette', e.x, e.y, 26, 0, this.see(0, pz, e.flash > 0 ? 0.6 : 0)); if (e.tele) this.tele(e.x, e.y + 32, t, 1, 1, 1); }
      else if (e.type === 'cargo') this.cargo(e, t, pz);
      else if (e.type === 'turret') { const a = this.see(0, pz, e.flash > 0 ? 0.6 : 0); this.s('turret_base', e.x, e.y, 58, 0, a); this.s('turret_head', e.x, e.y, 58, e.ang + 0, a); if (e.tele) this.tele(e.x - Math.sin(e.ang) * 26, e.y + Math.cos(e.ang) * 26, t, 1, 1, 1); }
      else if (e.type === 'dam') this.dam(e.x, e.y, GATE, pz);
      else if (e.type === 'battery') { this.style(0, 0.03, 0.05); this.s('blob', e.x + 6, e.y + 8, 92, 0, 0.45); this.s('battery', e.x, e.y, 62, 0, this.see(0, pz, e.flash > 0 ? 0.6 : 0)); if (e.tele) for (const o of [-10, 10]) this.tele(e.x + o, e.y + 24, t, 1, 0.75, 0.5); }
      else if (e.type === 'truck') { this.shadow('truck', e.x, e.y, 27, 0, 0); this.s('truck', e.x, e.y, 27, 0, this.see(0, pz, e.flash > 0 ? 0.6 : 0)); if (Math.random() < 0.3) this.spark(e.x + (Math.random() - 0.5) * 22, e.y - 34, 1, 14, 0.8, 26, 0.62, 0.48, 0.34, 'smoke'); }
      else if (e.type === 'heli') { const tilt = Math.cos(e.t * 0.9) * -0.13; this.style(0, 0.03, 0.05); this.s('heli', e.x + 16, e.y + 22, 58, tilt, 0.36); const a = this.see(0, pz, e.flash > 0 ? 0.6 : 0); this.s('heli', e.x, e.y, 58, tilt, a); // the rotor is a blurred disc with two blades
        this.style(0.10, 0.09, 0.08); this.s('blob', e.x, e.y - 2, 128, 0, 0.34 * a); for (const q of [0, 1.571]) this.s('white', e.x, e.y - 2, 3, t * 21 + q, 0.42 * a, 84); this.style(1, 0.95, 0.85, 0.7); this.s('ring', e.x, e.y - 2, 98, 0, 0.14 * a); if (e.tele) this.tele(e.x, e.y + 34, t, 1, 1, 1); }
      else if (e.type === 'radar') this.shadow('radar_base', e.x, e.y, 62, 0, 1);
      else if (e.type === 'interceptor') this.shadow('interceptor', e.x, e.y, 62, 0, 1);
      else if (e.type === 'drone') { this.shadow('drone', e.x, e.y, 58, t, e.z); if (e.z < 0.5) this.drone(e, t, pz); }
    }
    for (const k of G.pk.items) if (k.on) { this.style(...LOOT[k.kind], 1); this.s('glow', k.x, k.y, 78 + Math.sin(t * 6) * 10, 0, 0.8); this.style(); this.s('p_' + k.kind, k.x, k.y, SHOT[k.kind] ? 40 + 14 * Math.max(0, 1 - k.turn * 6) : 34, Math.sin(t * 2) * 0.15); }
    if (!p.dead) { const s = T.scaleLow + (1 - T.scaleLow) * p.z; this.style(0, 0.03, 0.05); this.s(this.th.player, p.x + 9 + 34 * p.z, p.y + 13 + 50 * p.z, 88 * s, 0, 0.45 * (1 - p.z), 99 * s); this.s('blob', p.x + 9 + 36 * p.z, p.y + 13 + 52 * p.z, 130, 0, 0.34 * p.z); }
  }
  tele(x, y, t, r, g, b) { this.style(r, g, b, 1); this.s('glow', x, y, 40 + Math.sin(t * 60) * 12, 0, 1); }
  drone(e, t, pz) { const s = 0.8 + 0.2 * e.z; let a = this.see(e.z, pz, e.flash > 0 ? 0.6 : 0); const next = 1 - e.layer; this.s('drone', e.x, e.y, 58 * s, t * 0.8, a);
    this.style(e.z > 0.5 ? 0.75 : 1, e.z > 0.5 ? 0.3 : 0.5, e.z > 0.5 ? 1 : 0.1, 1); this.s('glow', e.x, e.y, 46 * s, 0, a * 0.8);
    if (e.tele > 0) { this.style(next ? 0.25 : 1, next ? 0.95 : 0.55, next ? 1 : 0.1, 1); this.s('ring', e.x, e.y, 104 - 48 * e.tele, 0, 0.4 + 0.6 * e.tele); } }
  highWorld(G, t, pz) {
    this.th.high?.(this, G, t, pz);
    for (const e of G.en.items) if (e.on && e.z >= 0.5) this.carrier(e, t, 0.5 + 0.5 * pz);
    for (const e of G.en.items) if (e.on) {
      if (e.type === 'interceptor') { const a = this.see(1, pz, e.flash > 0 ? 0.6 : 0);
        if (e.st === 1) { this.style(1, 0.12, 0.1, 0.6); this.s('white', e.x, e.y + 24 + this.H / 2, 1.6, 0, 0.55 + 0.4 * Math.sin(t * 50), this.H); this.s('glow', e.x, e.y + 26, 26, 0, 1); }
        this.style(1, 1, 1, 0.85, this.sat); for (const o of [-4.5, 4.5]) this.s('flame', e.x + o, e.y - 38, 9, 0, a, e.st === 2 ? 48 : 26); this.see(1, pz, e.flash > 0 ? 0.6 : 0); this.s('interceptor', e.x, e.y, 62, 0, a); }
      else if (e.type === 'drone' && e.z >= 0.5) this.drone(e, t, pz);
      else if (e.type === 'radar') this.radar(e.x, e.y, 1, t, pz, e.flash, 'radar_base');
    }
    if (G.boss && this.th === THEME.canyon) this.guardian(G, t, pz);
  }
  // rotating dish, sweeping sector and a pulse: it guides the missiles, it does not shoot
  radar(x, y, k, t, pz, flash, base) {
    const a = this.see(1, pz, flash > 0 ? 0.6 : 0); if (base) this.s(base, x, y, 66 * k, 0, a); this.s('radar_dish', x, y, 56 * k, t * 1.5, a);
    this.style(0.85, 0.3, 1, 1); this.s('glow', x, y, 60 * k, 0, 0.5 * a); const f = t * 0.8 % 1; this.s('ring', x, y, (60 + 90 * f) * k, 0, (1 - f) * 0.6 * a);
  }
  // two spans with their gate towers around the sluice; far reaches of the spans run into the rock
  dam(x, y, gate, pz, w = 330) {
    const h = w * atlasMap.dam[3] / atlasMap.dam[2], a = 1 - 0.45 * pz; for (const s of [-1, 1]) { this.style(0.03, 0.02, 0.01); this.s('dam', x + s * (gate + w / 2) + 8, y + 17, -s * w, 0, 0.45 * a, h); }
    for (const s of [-1, 1]) { this.style(0.92, 0.84, 0.74, 0, 1 - 0.4 * pz); this.s('dam', x + s * (gate + w / 2), y, -s * w, 0, a, h); }
    if (gate > 0) { this.style(0.25, 1, 0.45, 1); for (const s of [-1, 1]) this.s('glow', x + s * gate, y, 34, 0, 0.7 * a, 60); }
  }
  // the great dam under the Guardian, with the two turbines on its face
  damWall(G, t, pz) {
    const B = G.boss, y = B.y + 80; this.dam(B.x, y, 0, pz * 0.5, 470);
    for (let k = 0; k < 2; k++) { const q = G.part(k), live = B.gens[k] > 0, on = B.open === k && live, d = 1 - 0.4 * pz; this.style(d, d * 0.93, d * 0.84, 0, 1 - 0.4 * pz, B.flash[k] > 0 ? 0.55 : 0); if (!live) this.style(0.32, 0.28, 0.25); this.s(on ? 'turbine_open' : 'turbine', q.x, q.y, 74, on ? t * 5 : 0);
      if (on) { this.style(1, 0.55, 0.12, 1); this.s('glow', q.x, q.y, 120 + Math.sin(t * 9) * 10, 0, 0.7 * d); } else if (!live && Math.random() < 0.12) this.spark(q.x, q.y, 1, 14, 1.2, 38, 0.25, 0.25, 0.27, 'smoke'); }
  }
  guardian(G, t, pz) {
    const B = G.boss; if (G.over?.win) return; const d = B.st === 'dying' ? 1 - B.t / 5 : 1, q = G.part(2), x = B.x, y = B.y; this.style(0.02, 0.01, 0); this.s('guard_hull', x + 10, y + 16, 350, 0, 0.45); this.style(d, d, d, 0, 1, B.flash[2] > 0 && B.st !== 'p1' ? 0.25 : 0); this.s('guard_hull', x, y, 350);
    this.style(1, 0.55, 0.15, 1); for (const s of [-1, 1]) this.s('glow', x + s * 109, y - 60, 44 + Math.sin(t * 7 + s) * 5, 0, 0.5);
    if (B.st === 'enter' || B.st === 'p1') this.radar(q.x, q.y, 1.25, t, 1, B.flash[2]);
    else if (B.st === 'final') { const o = B.side === HIGH ? [0.85, 0.3, 1] : [1, 0.55, 0.12]; this.style(1, 1, 1, 0, 1, B.flash[2] > 0 ? 0.55 : 0); this.s('reactor', q.x, q.y, 74, t * 0.7); this.style(...o, 1); this.s('glow', q.x, q.y, 130 + Math.sin(t * 11) * 14, 0, 0.8); this.s('ring', q.x, q.y, 100 + Math.sin(t * 6) * 5, 0, 0.9); }
    else { this.style(0.35, 0.32, 0.3); this.s('reactor', q.x, q.y, 74); if (Math.random() < 0.15) this.spark(q.x, q.y, 1, 14, 1.3, 40, 0.25, 0.24, 0.24, 'smoke'); }
  }
  // sand blown across the screen, thicker up high where the view is veiled
  gusts(t, H, pz) {
    const k = this.storm * (0.55 + 0.45 * pz); this.style(0.80, 0.60, 0.40); for (let i = 0; i < 12; i++) { const v = 210 + i % 4 * 70, x = 520 - (i * 131 + t * v) % 700, y = (i * 173 + t * 60) % (H + 200) - 100; this.s('smoke', x, y, 330, 0.12, 0.20 * k, 150); }
    this.style(1, 0.86, 0.66, 0.4); for (let i = 0; i < 40; i++) { const x = 440 - (i * 97.3 + t * (620 + i % 5 * 90)) % 500, y = (i * 211.7 + t * 130) % (H + 60) - 30; this.s('glow', x, y, 2, 1.37, 0.45 * k, 34); }
  }
  // carriers wear the colour of the weapon they drop
  carrier(e, t, a) { if (!e.drop) return; this.style(...LOOT[e.drop], 1); this.s('glow', e.x, e.y, 120 + Math.sin(t * 5) * 14, 0, 0.55 * a); this.s('ring', e.x, e.y, 104 + Math.sin(t * 5) * 6, 0, 0.75 * a); }
  bullets(G, layer, pz, t) {
    const a = this.see(layer, pz), sat = this.sat;
    this.style(1, 1, 1, 0.55, sat); for (const b of G.pb.items) if (b.on && b.layer === layer) { const [n, w, h] = SHOT[b.w], g = 0.9 + 0.1 * b.lv; this.s(n, b.x, b.y, w * g * (0.78 + 0.22 * layer), Math.atan2(b.vx, -b.vy), a, h * g); }
    if (layer !== G.p.layer) this.enemyShots(G, layer, pz, t);
  }
  // container ship under way: wake astern, foam at the bow, smoke from the funnel, all along its heading
  cargo(e, t, pz) {
    const bx = -Math.sin(e.ang), by = Math.cos(e.ang), at = (n, d, w, h, k) => this.s(n, e.x + bx * d, e.y + by * d, w, e.ang, k, h), roll = Math.sin(t * 1.3) * 0.012, a = 1 - 0.65 * pz;
    this.style(...(this.th.wash?.[1] || [1, 1, 1])); at('wake', -150, 92, -240, a); at('wake', -96, 46, -130, a); at('wake', 34, 104, -124, a);
    this.style(1, 1, 1, 0, 1, 1); at('cargo', 1, 47 + Math.sin(t * 2.1) * 0.8, 191, 0.24 * a);
    this.shadow('cargo', e.x, e.y, 44, e.ang + roll, 0); this.s('cargo', e.x, e.y, 44, e.ang + roll, this.see(0, pz, e.flash > 0 ? 0.6 : 0));
    for (let i = 0; i < 4; i++) { const f = (t * 0.45 + i / 4) % 1; this.style(0.55, 0.57, 0.6); this.s('smoke', e.x - bx * (78 + f * 34), e.y - by * (78 + f * 34) + f * 20, 10 + f * 26, i * 2 + f, (1 - f) * Math.min(1, f * 6) * 0.42 * a); }
  }
  // Low: red strokes where land or rocks are about to hit the ship. High: a red ring while going down would mean a crash
  obstacles(G, t) {
    const p = G.p; if (p.trans > 0) return;
    if (p.layer === HIGH) { if (!G.blocked(p.x, p.y)) return; this.style(1, 0.16, 0.10, 0.6); const k = 0.6 + 0.3 * Math.sin(t * 12); this.s('ring', p.x, p.y, 124, 0, k); for (const q of [0.785, -0.785]) this.s('white', p.x, p.y + 66, 4, q, k, 20); return; }
    for (let i = -4; i <= 4; i++) {
      const q = i * 0.39, dx = Math.sin(q), dy = -Math.cos(q), far = 46 + 64 * Math.max(0, Math.cos(q)); let d = 8; while (d < far && !G.blocked(p.x + dx * d, p.y + dy * d)) d += 4; if (d >= far) continue;
      const a = (1 - d / far) * 0.6 + 0.4; this.style(1, 0.16, 0.10, 1); this.s('glow', p.x + dx * d, p.y + dy * d, 40, 0, 0.6 * a); this.style(1, 0.30, 0.20, 0.3); this.s('white', p.x + dx * d, p.y + dy * d, Math.max(14, d * 0.36), q, a, 3.6);
    }
  }
  // shots that can hit the ship are drawn last, over fire, hulls and clouds, each on a dark halo: nothing may hide them
  enemyShots(G, layer, pz, t) {
    const a = this.see(layer, pz), k = 1 - 0.18 * Math.min(1, Math.abs(layer - pz)), sat = this.sat;
    if (layer === G.p.layer) { this.style(0.03, 0, 0.02); for (const b of G.eb.items) if (b.on && b.layer === layer) this.s('blob', b.x, b.y, 46, 0, 0.72 * a); }
    for (const b of G.eb.items) if (b.on && b.layer === layer) { const r = Math.atan2(b.vy, b.vx) + Math.PI / 2;
      if (b.home) { this.style(1, 1, 1, 0.8, sat); this.s('flame', b.x - b.vx * 0.2, b.y - b.vy * 0.2, 10, r + Math.PI, a, 26); this.style(1, 1, 1, 0, sat); this.s('missile', b.x, b.y, 15, r + Math.PI, a); if (b.home > 1) { this.style(layer ? 0.85 : 1, layer ? 0.2 : 0.42, layer ? 1 : 0.05, 1, sat); this.s('glow', b.x, b.y, 44, 0, 0.6 * a); if (b.home === 2) this.s('ring', b.x, b.y, 34 + Math.sin(t * 14) * 3, 0, 0.8 * a); } if (Math.random() < 0.25) this.spark(b.x - b.vx * 0.25, b.y - b.vy * 0.25, 1, 8, 0.6, 18, 0.7, 0.7, 0.7, 'smoke'); this.style(1, 1, 1, 0.12, sat); }
      else { this.style(layer ? 0.8 : 1, layer ? 0.15 : 0.38, layer ? 1 : 0.02, 1, sat); this.s('glow', b.x, b.y, 30 + Math.sin(t * 18 + b.x) * 3, 0, 0.55 * a); this.style(1, 1, 1, 0.12, sat); this.s(layer ? 'b_high' : 'b_low', b.x, b.y, (layer ? 18 : 19) * k, r, a, (layer ? 40 : 31) * k); } }
  }
  bossHull(G, t, pz) {
    const B = G.boss; if (G.over?.win) return; const d = B.st === 'dying' ? 1 - B.t / 5 : 1, x = B.x, y = B.y; this.style(d, d, d); this.s('boss_hull', x, y + 4, 382);
    this.style(1, 0.5, 0.12, 1); for (const [ox, oy, s] of [[-52, -51, 48], [52, -51, 48], [-130, -38, 40], [130, -38, 40]]) this.s('glow', x + ox, y + oy, s + Math.sin(t * 9 + ox) * 7, 0, 0.55);
    for (let k = 0; k < 2; k++) { const q = G.part(k), live = B.gens[k] > 0, act = live && (B.st === 'p1' || B.st === 'enter'); const dz = Math.min(1, pz) * 0.45; this.style(1 - dz, 1 - dz, 1 - dz, 0, 1 - dz, B.flash[k] > 0 ? 0.55 : 0); this.s(live ? 'boss_gen' : 'boss_gen_dead', q.x, q.y, 62, live ? t * (k ? -0.9 : 0.9) : 0);
      if (act) { this.style(1, 0.5, 0.1, 1); this.s('glow', q.x, q.y, 80 + Math.sin(t * 8) * 10, 0, 0.6 * (1 - pz * 0.5)); } else if (!live && Math.random() < 0.12) this.spark(q.x, q.y, 1, 14, 1.2, 38, 0.25, 0.25, 0.27, 'smoke'); }
    const q = G.part(2), o = B.open, dz = (1 - pz) * 0.4; this.style(1 - dz, 1 - dz, 1 - dz, 0, 1 - dz, B.flash[2] > 0 ? 0.55 : 0); this.s(o ? 'boss_core_open' : 'boss_core', q.x, q.y, 62, o ? t * 0.7 : 0); if (o) { this.style(0.85, 0.25, 1, 1); this.s('glow', q.x, q.y, 110 + Math.sin(t * 11) * 14, 0, 0.75); }
  }
  lasers(G, t, pz) { const L = G.boss.laser, B = G.boss, a = 1 - 0.65 * (1 - pz), h = this.H; for (const s of [-1, 1]) { const x = B.x + s * L.w; if (L.t < 0.8) { this.style(0.9, 0.3, 1, 0.8); this.s('white', x, B.y + 30 + h / 2, 2, 0, (0.4 + 0.4 * Math.sin(t * 45)) * a, h); } else { this.style(1, 1, 1, 0.5); this.s('laser', x, B.y + 20 + h / 2, 44 + Math.sin(t * 60) * 5, 0, a, h); this.style(0.9, 0.5, 1, 1); this.s('glow', x, B.y + 20, 80, 0, a); } } }
  beam(G, t) { const p = G.p; if (p.beam <= 0) return; const k = Math.min(1, (T.beam - p.beam) * 8, p.beam * 6), y = p.y - 34; this.style(1, 1, 1, 0.45); this.s('beam', p.x, y / 2 - 14, (78 + Math.sin(t * 57) * 7) * k, 0, 1, y + 28); this.s('glow', p.x, y + 2, 84 * k, 0, 1, 60); this.style(1, 0.8, 0.3, 1); this.s('glow', p.x, y, 130 * k, 0, 1); this.s('glow', p.x, y - 40, 60, 0, 0.7, y * 0.9); if (Math.random() < 0.7) this.spark(p.x + (Math.random() - 0.5) * 40, y - Math.random() * y, 1, 140, 0.35, 8, 1, 0.8, 0.3); }
  // the dam gives way: brown water with a white front, crossing Low from top to bottom
  flood(G, t) {
    const S = G.surge, H = this.H; if (S.t < 0) { this.style(0.25, 0.7, 0.85, 0.5); this.s('white', W / 2, H / 2, W * 1.3, 0, 0.08 + 0.08 * Math.sin(t * 14), H * 1.3); return; }
    const g = this.gl, q = this.water, top = G.boss.y + 104, run = Math.min(1, S.t / 0.75), front = top + (H + 190 - top) * run; this.flush();
    g.useProgram(q.p); g.uniform4fv(q.u.cam, this.cam); g.uniform1f(q.u.H, H); g.uniform1f(q.u.time, t % 1000); g.uniform3f(q.u.beam, top, front, Math.min(1, (4 - S.t) * 2)); g.bindTexture(g.TEXTURE_2D, this.waves.t); g.bindVertexArray(this.vao2); g.drawArrays(g.TRIANGLES, 0, 3);
    g.useProgram(this.spr.p); g.bindVertexArray(this.vao); this.cur = null; this.tex(this.atlas);
    if (run < 1) { this.style(0.95, 0.96, 0.9, 0.2); for (let i = 0; i < 14; i++) this.s('smoke', i * 32 - 8, front - 6 + Math.sin(i * 2.3 + t * 9) * 16, 84, i + t * 3, 0.55); } // spray
  }
  surge(G, t) { const S = G.surge; if (!S) return; if (this.th === THEME.canyon) { this.flood(G, t); return; } const H = this.H; if (S.t < 0) { this.style(1, 0.35, 0.05, 0.6); this.s('white', W / 2, H / 2, W * 1.3, 0, 0.10 + 0.10 * Math.sin(t * 14), H * 1.3); return; }
    const front = Math.min(1, S.t / 0.35), a = Math.min(1, (4 - S.t) * 2.5) * 1; this.style(1, 0.30, 0.03, 0.25); const h = H * 1.2 * front; this.s('white', W / 2, h / 2 - 30, W * 1.3, 0, 0.62 * a, h);
    for (let i = 0; i < 34; i++) { const x = (i * 73) % 460 - 30, y = ((i * 131 + t * 260) % (H + 200)) - 100; if (y > h) continue; this.style(1, 0.55 + 0.3 * (i % 3) / 2, 0.12, 0.85); this.s('smoke', x, y, 150, i + t * 0.6, 0.55 * a); } if (front < 1) { this.style(1, 0.9, 0.6, 1); this.s('glow', W / 2, h, W * 2, 0, 1, 90); } }
  explosions(dt, G, z) { for (const e of this.ex) if (e.on && (e.z >= 0.5 ? 1 : 0) === z) { e.t += dt * 1.25; if (e.t >= 1) { e.on = false; continue; } this.style(1, 1, 1, Math.max(0, 0.45 - e.t)); this.s('ex' + String(Math.min(23, Math.floor(e.t * 24))).padStart(2, '0'), e.x, e.y + e.t * 14, e.size * 1.5, e.rot); if (e.t < 0.30) { const k = 1 - e.t / 0.30; this.style(1, 0.62, 0.22, 1); this.s('glow', e.x, e.y, e.size * 2.6, 0, k * 0.8); if (e.t < 0.12) { this.style(1, 0.95, 0.8, 1); this.s('star', e.x, e.y, e.size * 1.9 * (0.6 + e.t * 5), e.rot, 1 - e.t / 0.12); } } } }
  fx(dt) {
    for (const r of this.rings) if (r.on) { r.t += dt / r.life; if (r.t >= 1) { r.on = false; continue; } const k = 1 - (1 - r.t) ** 3; this.style(r.r, r.g, r.b, 0.9); this.s(r.name, r.x, r.y, (r.r0 + (r.r1 - r.r0) * k) * 2.3, r.t * 2, 1 - r.t); }
    for (const p of this.parts) if (p.on) { p.t += dt; if (p.t >= p.life) { p.on = false; continue; } p.x += p.vx * dt; p.y += p.vy * dt; const q = Math.max(0, 1 - 2.5 * dt); p.vx *= q; p.vy *= q; const k = p.t / p.life, sm = p.kind === 'smoke'; if (p.kind === 'chip') { this.style(p.r, p.g, p.b); this.s('white', p.x, p.y, p.size * (0.5 + (p.vr ??= Math.random())), p.t * (6 + p.vr * 12), 1 - k * k, p.size * 0.5); continue; } this.style(p.r, p.g, p.b, sm ? 0 : 1); if (p.kind === 'star') { this.s('star', p.x, p.y, p.size, p.vx, 1 - k); continue; } if (sm) this.s('smoke', p.x, p.y, p.size * (0.6 + k), p.vx, 0.5 * (1 - k)); else this.s('glow', p.x, p.y, p.size * (1.2 - k), Math.atan2(p.vy, p.vx), 1 - k * k, 0); if (!sm) { this.s('glow', p.x, p.y, p.size * 2.4 * (1 - k), Math.atan2(p.vy, p.vx), 1 - k, p.size * 0.45); } }
  }
  rain(t, H) { this.style(0.6, 0.75, 0.9, 0.5); for (let i = 0; i < 46; i++) { const x = (i * 97.3 + t * 60) % 440 - 20, y = (i * 211.7 + t * (720 + i % 5 * 70)) % (H + 80) - 40; this.s('glow', x, y, 2, 0.1, 0.42 * this.storm, 38); } }
}
