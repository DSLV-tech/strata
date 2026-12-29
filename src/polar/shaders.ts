/** Banchisa: lastroni alla deriva su acqua nera, con l'aurora riflessa. */
export const ICE_FS = `#version 300 es
precision highp float; in vec2 w; uniform float time,scroll,storm; uniform sampler2D wv; uniform vec3 beam; uniform vec4 E[4]; out vec4 o;
const vec3 SUN=vec3(-.55,-.62,.62);
vec2 h2(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// xy = normale verso il bordo piu' vicino, z = distanza dal bordo, w = identita' del lastrone
// un solo giro di celle: il bordo e' la mediana con il secondo centro piu' vicino
vec4 floe(vec2 p,float k){ vec2 n=floor(p),f=p-n,a=vec2(9.),b=vec2(9.),mg=vec2(0.); float d1=99.,d2=99.;
 for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),r=g+.5+.40*sin(time*k+6.283*h2(n+g))-f; float d=dot(r,r); if(d<d1){ d2=d1; b=a; d1=d; a=r; mg=g; } else if(d<d2){ d2=d; b=r; } }
 vec2 e=normalize(b-a); return vec4(e,dot(.5*(a+b),e),h2(n+mg+17.).x); }
vec3 lit(vec3 n,vec2 d,float R,vec3 col){ float f=exp(-dot(d,d)/(R*R)); vec3 l=normalize(vec3(d,46.)); return col*f*(max(dot(n,l),0.)*.36+pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),24.)*.4); }
void main(){ vec2 q=vec2(w.x,w.y-scroll);
 vec3 big=texture(wv,q/1300.).rgb, mid=texture(wv,q.yx/240.+.2).rgb, fine=texture(wv,q/61.).rgb;
 vec3 A=texture(wv,q/300.+vec2(time*.009,time*.013)).rgb, B=texture(wv,q.yx/140.+vec2(-time*.017,time*.012)).rgb;
 vec3 wn=normalize(vec3(-((A.xy-.5)*1.1+(B.yx-.5)*.8)*(1.3+.5*storm),1.)); float hgt=A.b*.6+B.b*.4;
 vec3 c=mix(vec3(.010,.050,.085),vec3(.018,.120,.165),smoothstep(.3,.7,big.b))*(.55+.8*dot(wn,normalize(SUN)));
 c+=vec3(.02,.09,.11)*smoothstep(.52,.80,hgt);
 // riflesso dell'aurora: bande larghe spezzate dalle onde
 vec2 rf=vec2(w.x/520.+wn.x*.16+time*.006,(w.y+wn.y*90.)/2300.+time*.010); float band=pow(smoothstep(.42,.80,texture(wv,rf).b),1.6);
 vec3 au=mix(vec3(.05,.75,.42),vec3(.42,.20,.95),smoothstep(.35,.65,texture(wv,rf*.6+.4).b)); c+=au*band*(.17+.30*storm)*(.55+.9*hgt);
 // lastroni: la densita' cambia lungo il percorso e lascia canali d'acqua aperta
 float dens=smoothstep(.34,.66,big.b*.55+texture(wv,q/520.+.6).b*.45); vec2 jag=(mid.xy-.5)*8.+(fine.xy-.5)*3.;
 vec4 f=floe((q+jag)/96.,.05); float d=f.z*96.-(4.+15.*(1.-dens)+7.*fract(f.w*7.3)), here=step(f.w,.10+.62*dens);
 vec4 g=vec4(0.,1.,-1.,1.); if(here<.5) g=floe((q+jag*.6)/31.+40.,.09); float d2=g.z*31.-(2.5+3.*fract(g.w*5.1)), brash=step(g.w,.05+.40*dens)*(1.-here);
 vec3 n=wn; float ice=smoothstep(-.6,1.2,d)*here, small=smoothstep(-.6,1.,d2)*brash;
 // ghiaccio sommerso attorno al bordo e ombra dal lato opposto al sole
 c+=vec3(.03,.21,.25)*here*exp(-max(-d,0.)/5.)*(1.-ice); c*=1.-.45*here*(1.-ice)*smoothstep(-.1,.8,dot(-f.xy,SUN.xy));
 float bev=exp(-max(d,0.)/4.2), bev2=exp(-max(d2,0.)/2.4);
 vec3 in_=normalize(vec3(f.xy*bev*1.5-(mid.xy-.5)*.55-(fine.xy-.5)*.30,1.)), in2=normalize(vec3(g.xy*bev2*1.2-(fine.xy-.5)*.5,1.));
 vec3 tone=mix(vec3(.120,.205,.275),vec3(.185,.280,.355),smoothstep(.3,.7,mid.b)+.35*(f.w-.3));
 vec3 s1=tone*(.34+.92*max(dot(in_,normalize(SUN)),0.))+vec3(.02,.11,.15)*bev; s1=mix(s1,s1*vec3(.45,.62,.74),smoothstep(.62,.70,fine.b*.5+mid.b*.5)*.45); s1+=au*band*.05;
 vec3 s2=vec3(.120,.195,.260)*(.36+.9*max(dot(in2,normalize(SUN)),0.));
 c=mix(c,s2,small); n=mix(n,in2,small); c=mix(c,s1,ice); n=mix(n,in_,ice);
 float open=1.-max(ice,small); c+=vec3(.75,.88,1.)*pow(max(dot(wn,normalize(vec3(-.40,-.46,1.))),0.),90.)*.13*open;
 if(beam.z>0.) c+=lit(n,vec2(beam.x-w.x,max(0.,w.y-beam.y)*-1.),82.,vec3(1.,.55,.18)*beam.z);
 for(int i=0;i<4;i++) if(E[i].w>0.) c+=lit(n,E[i].xy-w,E[i].z*1.15,vec3(1.,.46,.15)*E[i].w);
 o=vec4(c*(1.-.12*storm),1.); }`;

/** Cortine d'aurora in alta quota. Uscita additiva; `amp` = velo di fondo, `storm` = scarica in corso. */
export const AURORA_FS = `#version 300 es
precision highp float; in vec2 w; in vec2 v; uniform float time,amp,storm; uniform sampler2D wv; out vec4 o;
vec3 veil(float x,float sd,float sp){ float a=w.y+sd*900.; float bend=sin(a*.0061+time*.55*sp)*62.+sin(a*.0137-time*.9*sp+sd*9.)*27.+sin(a*.031+time*1.7)*7.*(1.+storm);
 float u=(x+bend)/520.+sd; float fold=texture(wv,vec2(u,time*.010*sp+sd)).b; float body=smoothstep(.44,.80,fold);
 float ray=.45+.95*texture(wv,vec2(u*7.,time*.06+sd)).b*texture(wv,vec2(u*2.6-time*.03,.3+sd)).b*2.;
 vec3 col=mix(vec3(.06,.95,.52),vec3(.52,.16,1.),clamp(smoothstep(.55,.80,fold)+storm*.55*texture(wv,vec2(u*3.,w.y/700.-time*.3)).b,0.,1.));
 return col*body*ray; }
void main(){ vec3 c=veil(w.x,.13,1.)+veil(w.x*1.15,.57,1.6)*.7; float fl=.86+.14*sin(time*31.+w.x*.02);
 o=vec4(c*(amp+storm*.62*fl),0.); }`;
