/** Cielo della Cittadella: mare di nuvole notturno su due profondita', illuminato di taglio. Toni scuri: i colpi devono staccare. */
export const SKY_FS = `#version 300 es
precision highp float; in vec2 w; uniform float time,scroll,storm; uniform vec3 beam; uniform vec4 E[4]; out vec4 o;
float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
const mat2 M=mat2(1.6,1.2,-1.2,1.6);
// cumuli: il valore assoluto arrotonda le cime e scava le gole
float puff(vec2 p){ float a=.55,s=0.; for(int i=0;i<4;i++){ s+=a*(1.-abs(2.*ns(p)-1.)); p=M*p+7.3; a*=.46; } return s; }
void main(){ vec2 p=vec2(w.x+time*4.,w.y-scroll*.5)/175., q=vec2(w.x-time*7.+300.,w.y-scroll*.8)/118.;
 p+=.35*(ns(p*1.7+time*.03)-.5);
 float a=puff(p), al=puff(p+vec2(-.10,-.12)), b=puff(q), bl=puff(q+vec2(-.12,-.14));
 float f=smoothstep(.34,.80,a), lit=clamp(.5+(a-al)*1.9,0.,1.);
 vec3 c=mix(vec3(.010,.024,.062),mix(vec3(.034,.066,.140),vec3(.135,.205,.330),lit),f);
 // luce della citta' che filtra dagli squarci
 c+=vec3(.015,.11,.17)*smoothstep(.42,.18,a)*(.7+.3*sin(time*.5+w.x*.01));
 float m=smoothstep(.62,.98,b), ml=clamp(.5+(b-bl)*1.8,0.,1.); c=mix(c,mix(vec3(.060,.092,.170),vec3(.215,.285,.405),ml),m*.80);
 c+=vec3(.20,.13,.06)*pow(ml,4.)*m*.35;
 c=mix(c,c*.55+vec3(.016,.018,.045),storm*.8);
 if(beam.z>0.){ vec2 d=vec2(beam.x-w.x,max(0.,w.y-beam.y)); c+=vec3(1.,.55,.18)*beam.z*exp(-dot(d,d)/6800.)*(.10+.20*m); }
 for(int i=0;i<4;i++) if(E[i].w>0.){ vec2 d=E[i].xy-w; c+=vec3(.9,.45,.2)*E[i].w*exp(-dot(d,d)/(E[i].z*E[i].z*1.4))*(.05+.18*max(f,m)); }
 o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`;
