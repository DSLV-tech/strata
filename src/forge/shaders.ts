/** Suolo della Fornace: crosta di basalto, fiume di lava con zattere di crosta. `flood` = la lava invade tutto, `dam` = boss in arena. */
export const LAVA_FS = `#version 300 es
precision highp float; in vec2 w; uniform float time,scroll,storm,flood; uniform sampler2D wv; uniform vec3 beam; uniform vec4 E[4]; out vec4 o;
const vec3 SUN=vec3(-.55,-.62,.62);
vec2 h2(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// xy = verso il bordo piu' vicino, z = distanza dal bordo, w = identita' della placca
vec4 plate(vec2 p,float k){ vec2 n=floor(p),f=p-n,a=vec2(9.),b=vec2(9.),mg=vec2(0.); float d1=99.,d2=99.;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),r=g+.5+.42*sin(time*k+6.283*h2(n+g))-f; float d=dot(r,r); if(d<d1){ d2=d1; b=a; d1=d; a=r; mg=g; } else if(d<d2){ d2=d; b=r; } }
 vec2 e=normalize(b-a); return vec4(e,dot(.5*(a+b),e),h2(n+mg+17.).x); }
vec3 lit(vec3 n,vec2 d,float R,vec3 col){ float f=exp(-dot(d,d)/(R*R)); vec3 l=normalize(vec3(d,46.)); return col*f*max(dot(n,l),0.)*.40; }
vec3 hot(float t){ return mix(mix(vec3(.17,.012,.004),vec3(.60,.085,.008),smoothstep(0.,.5,t)),vec3(.90,.36,.05),smoothstep(.55,1.05,t)); }
void main(){ vec2 q=vec2(w.x,w.y-scroll);
 vec3 big=texture(wv,q/900.).rgb, mid=texture(wv,q.yx/250.+.3).rgb, fine=texture(wv,q/58.).rgb;
 // la stessa formula di river() nelle regole
 float mx=200.+45.*sin(q.y*.0061+1.)+15.*sin(q.y*.0163), wd=42.+10.*sin(q.y*.0093+2.)+260.*flood;
 float e=abs(w.x-mx)-wd+(mid.b-.5)*16.+(fine.b-.5)*7.;
 // letture fuori dai rami; sotto, ogni pixel calcola solo la superficie che si vede
 float v=mix(1.,.42,flood); vec2 fl=vec2(w.x-mx*(1.-flood),q.y-time*30.*v); vec3 A=texture(wv,fl/vec2(130.,210.)).rgb, B=texture(wv,vec2(fl.x/62.,(q.y-time*48.*v)/110.)+.4).rgb;
 float river=smoothstep(1.2,-1.8,e); vec3 c=vec3(0.), n=vec3(0.,0.,1.);
 if(river<1.){
 // crosta: placche spezzate, cenere sopra, brace nelle fessure vicino al fiume
 vec2 jag=(mid.xy-.5)*15.+(fine.xy-.5)*5.; vec4 p=plate((q+jag)/58.,0.); float d=p.z*58.; vec4 s=plate((q+jag*.7)/21.+31.,0.); float ds=s.z*21.;
 n=normalize(vec3(p.xy*exp(-d/3.4)*1.0+s.xy*exp(-ds/1.6)*.55-(mid.xy-.5)*.55-(fine.xy-.5)*.55,1.)); float dif=max(dot(n,normalize(SUN)),0.);
 c=mix(vec3(.070,.058,.057),vec3(.135,.112,.106),smoothstep(.3,.7,big.b*.5+mid.b*.5)+.25*(p.w-.5))*(.36+1.0*dif);
 c=mix(c,vec3(.165,.145,.138)*(.45+.75*dif),smoothstep(.56,.74,mid.b*.6+fine.b*.4)*.55);
 c*=1.-.62*exp(-d/1.5); float near=exp(-max(e,0.)/46.), pul=.72+.28*sin(time*1.3+p.w*20.);
 float vein=exp(-d/1.7)*clamp(near*1.25+smoothstep(.60,.74,big.b)*.55,0.,1.)*pul; c+=vec3(.80,.17,.014)*vein*.85+vec3(.20,.032,.002)*exp(-d/7.)*near*.8;
 c+=vec3(.24,.045,.004)*exp(-max(e,0.)/15.)*(.5+.5*dif);
 }
 if(river>0.){
 // lava: corrente piu' veloce al centro, crosta scura che galleggia e si richiude
 vec2 dj=(A.xy-.5)*26.+(B.xy-.5)*10.; vec4 r=plate((fl+dj)/vec2(34.,42.),.22); float rd=r.z*36.; float t=.42+.55*(A.b*.55+B.b*.45-.5)*2.2+.34*exp(-rd/2.4)-.20*step(.42,r.w);
 float skin=smoothstep(1.6,5.,rd)*step(.42,r.w)*smoothstep(-3.,-12.,e); vec3 ln=normalize(vec3(-(A.xy-.5)*1.3-(B.xy-.5)*.9+r.xy*exp(-rd/3.)*.5,1.));
 vec3 l=hot(t-.18*smoothstep(-14.,0.,e)); l=mix(l,vec3(.085,.040,.034)*(.5+.95*max(dot(ln,normalize(SUN)),0.))+vec3(.17,.024,.002)*exp(-rd/8.),skin*.90); l*=.84+.16*sin(time*.9+big.b*9.);
 c=mix(c,l,river); n=mix(n,ln,river);
 }
 c+=vec3(.75,.23,.03)*exp(-pow((e+.5)/2.1,2.))*.55;
 if(beam.z>0.) c+=lit(n,vec2(beam.x-w.x,max(0.,w.y-beam.y)*-1.),82.,vec3(1.,.55,.18)*beam.z);
 for(int i=0;i<4;i++) if(E[i].w>0.) c+=lit(n,E[i].xy-w,E[i].z*1.15,vec3(1.,.46,.15)*E[i].w);
 // fumo radente portato dal vento
 float sm=texture(wv,vec2(w.x/430.-time*.03,(w.y-scroll*.85)/300.+time*.02)).b*.65+texture(wv,vec2(w.x/170.-time*.07,(w.y-scroll*.9)/140.)).b*.35;
 o=vec4(mix(c,vec3(.115,.085,.080),smoothstep(.50,.80,sm)*(.16+.34*storm)+.08*storm),1.); }`;

/** Nube di cenere in alta quota durante l'eruzione. Uscita premoltiplicata; `amp` = opacita'. */
export const ASH_FS = `#version 300 es
precision highp float; in vec2 w; uniform float time,amp; uniform sampler2D wv; out vec4 o;
void main(){ vec2 q=vec2(w.x+time*26.,w.y-time*150.); vec2 k=(texture(wv,q/520.).xy-.5)*.30;
 float a=texture(wv,q/390.+k).b*.55+texture(wv,vec2(w.x-time*34.,w.y-time*230.)/170.+k*1.6).b*.45; float m=smoothstep(.40,.72,a);
 float em=smoothstep(.66,.86,texture(wv,vec2(w.x+time*40.,w.y-time*260.)/74.).b)*m; vec3 c=mix(vec3(.10,.072,.066),vec3(.29,.185,.150),smoothstep(.45,.85,a)); float al=amp*(.14+.56*m);
 o=vec4(c*al+vec3(.75,.20,.02)*em*amp*.38,al); }`;

/** Colata del Crogiolo in bassa quota: beam = corsia libera (centro, meta' larghezza, opacita'), jets = (inizio, fronte). */
export const POUR_FS = `#version 300 es
precision highp float; in vec2 w; uniform float time; uniform sampler2D wv; uniform vec3 beam; uniform vec2 jets; out vec4 o;
void main(){ float n=texture(wv,vec2(w.x/150.,w.y/420.-time*.5)).b, n2=texture(wv,vec2(w.x/52.,w.y/190.-time*1.1)).b;
 float side=abs(w.x-beam.x)-beam.y-2.+(n-.5)*9., fr=jets.y+(n-.5)*70.+(n2-.5)*40.-w.y; if(side<0.||fr<0.||w.y<jets.x) discard;
 vec3 A=texture(wv,vec2(w.x/120.,w.y/520.-time*.62)).rgb, B=texture(wv,vec2(w.x/44.+.3,w.y/230.-time*1.15)).rgb; float h=A.b*.55+B.b*.45;
 float t=smoothstep(.30,.72,h)+.55*exp(-side/7.)+.5*exp(-fr/26.); vec3 c=mix(vec3(.34,.03,.004),vec3(.86,.22,.015),smoothstep(0.,.7,t)); c=mix(c,vec3(1.,.66,.20),smoothstep(.75,1.35,t));
 vec3 N=normalize(vec3(-(A.xy-.5)*1.4-(B.xy-.5),1.)); c*=.62+.55*max(dot(N,normalize(vec3(-.55,-.62,.62))),0.); float a=beam.z*smoothstep(0.,4.,side)*smoothstep(0.,6.,fr)*.95; o=vec4(c*a,a); }`;
