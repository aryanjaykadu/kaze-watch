/** Small shader pieces for the watch. `hue` is 0 to 1 everywhere. */
const TOOLS = /* glsl */`
precision highp float;
vec3 tint(float h, float s, float l){ vec3 k=mod(h*6.+vec3(0.,4.,2.),6.); vec3 c=clamp(abs(k-3.)-1.,0.,1.); return l+s*(c-.5)*(1.-abs(2.*l-1.)); }
vec4 lit(vec3 c, float a){ return vec4(pow(max(c,0.),vec3(2.2)),a); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return v; }
`;
export const FLAT = /* glsl */`varying vec2 at; void main(){ at=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const FULL = /* glsl */`varying vec2 at; void main(){ at=position.xy; gl_Position=vec4(position.xy,1.,1.); }`;

/** The dark behind everything: slow smoke, wind streaks, light pouring from the watch. */
export const SKY = TOOLS + /* glsl */`
varying vec2 at; uniform float time,hue,beat,live,shock,aspect; uniform vec2 lean,lift;
void main(){
  vec2 p=at*vec2(aspect,1.)*(aspect<1.?1.25/aspect*.62:1.); p-=lift; p+=lean*.06;
  float r=length(p), a=atan(p.y,p.x);
  vec2 q=p*1.15+vec2(time*.03,-time*.05); float n=fbm(q+fbm(q*1.7-time*.04)*1.5);
  vec3 c=tint(hue,.75,.028+.05*n*n);
  c+=tint(hue,.95,.42)*pow(n,3.2)*exp(-r*.9)*(.5+1.3*beat*live);
  float rays=pow(noise(vec2(a*5.+time*.08,time*.16))*noise(vec2(a*13.-time*.13,3.)),1.6);
  c+=tint(hue,1.,.55)*rays*exp(-r*1.05)*(.35+1.5*live*(.35+beat));
  vec2 w=vec2(p.x*.75+p.y*.22-time*.16,p.y*6.5+sin(p.x*1.6+time*.3)*1.3); float wind=smoothstep(.74,.98,noise(w*vec2(1.3,1.8)))*smoothstep(.2,1.4,r);
  c+=tint(hue+.03,.9,.45)*wind*.2*(.5+live);
  float ring=abs(r-shock*3.2); c+=tint(hue,1.,.6)*exp(-ring*7.)*smoothstep(1.,0.,shock)*step(.001,shock)*2.2;
  c*=1.-.38*smoothstep(.7,2.2,r); c+=(hash(at*431.+time)-.5)*.014;
  gl_FragColor=lit(c,1.);
}`;

/** The glowing floor of the dial, with the alien standing on it. */
export const CORE = TOOLS + /* glsl */`
varying vec2 at; uniform float time,hue,beat,holo; uniform vec2 lean; uniform sampler2D alien;
void main(){
  float r=length(at); if(r>1.) discard; float a=atan(at.y,at.x);
  float swirl=fbm(vec2(a*1.6+r*3.4-time*.7,r*3.-time*.5)); float rings=smoothstep(.93,1.,sin((r*8.-time*1.1)*3.1416));
  vec3 c=tint(hue,1.,mix(.6,.1,smoothstep(.0,1.,r)));
  c+=tint(hue,1.,.6)*(swirl*.5*(1.-r)+rings*.2*(1.-r))*(1.+beat);
  c+=tint(hue,1.,.7)*exp(-r*(5.5-2.5*beat))*(.35+holo*2.);
  c*=mix(1.,.62+.38*sin(r*60.),holo*.35);
  vec4 t=texture2D(alien,at*.52+vec2(.5,.5)); float body=t.r*(1.-holo), eye=t.g*(1.-holo);
  vec2 e=vec2(.007,0.); float rim=max(max(texture2D(alien,(at*.52+.5)+e).r,texture2D(alien,(at*.52+.5)-e).r),max(texture2D(alien,(at*.52+.5)+e.yx).r,texture2D(alien,(at*.52+.5)-e.yx).r))*(1.-holo);
  c=mix(c,tint(hue,1.,.88)*1.5,(rim-body)*.75); c=mix(c,vec3(.004,.012,.006),body); c=mix(c,tint(hue,1.,.82)*2.6,eye);
  c*=1.-.7*smoothstep(.82,1.,r);
  // Light sliding over the glass as the watch tips.
  float shine=smoothstep(.95,.2,length((at-vec2(-.32,.42)-lean*.18)*vec2(1.,1.25)))*smoothstep(.0,.35,.55-length(at-vec2(.3,-.55))*.0-abs(at.x*.35-at.y*.6+.42)); c+=shine*.13*(1.-holo);
  gl_FragColor=lit(c*1.15,1.);
}`;

/** Curved metal blades that open like an eye. */
export const IRIS = TOOLS + /* glsl */`
varying vec2 at; uniform float time,hue,open,beat; uniform vec2 lean;
void main(){
  float r=length(at); if(r>1.) discard; const float N=6., W=6.28318/N;
  float a=atan(at.y,at.x)+r*(1.15-open*.5)+open*1.7; float k=floor(a/W), f=a-k*W-W*.5;
  float hole=open*1.25-.004; float d=r*cos(f)-hole; if(d<0.) discard;
  float seam=min(r*sin(W*.5-f),r*sin(W*.5+f));
  float light=.5+.5*cos(k*W*1.+.9-lean.x*1.6+lean.y); float brush=noise(vec2(r*120.,k*7.))*.5+noise(vec2(a*70.,r*4.))*.5;
  vec3 c=mix(vec3(.016,.021,.018),vec3(.2,.235,.215),pow(light,2.)*(.45+.55*brush));
  c*=.55+.45*smoothstep(0.,.13,seam); c+=vec3(.32,.37,.34)*smoothstep(.022,.0,abs(seam-.03))*.55*light;
  float glow=smoothstep(.017,.0,seam)+smoothstep(.028,0.,d)*step(.02,open); c+=tint(hue,1.,.58)*glow*(1.5+1.5*beat+.5*sin(time*2.));
  float mark=smoothstep(.02,.0,abs(r-.8))*smoothstep(.2,.17,abs(f)); c+=tint(hue,1.,.5)*mark*.7;
  c*=1.-.6*smoothstep(.86,1.,r); gl_FragColor=lit(c,1.);
}`;

/** Song progress, as a ring of light. */
export const RING = TOOLS + /* glsl */`
varying vec2 at; uniform float hue,progress,beat,time;
void main(){
  float r=length(at); float band=smoothstep(.93,.945,r)*smoothstep(1.,.985,r); if(band<.01) discard;
  float a=fract(.25-atan(at.y,at.x)/6.28318); float on=step(a,progress), head=exp(-abs(a-progress)*90.)*step(.0005,progress);
  float cut=smoothstep(.06,.14,abs(fract(a*60.)-.5)*2.);
  gl_FragColor=lit(tint(hue,1.,.55)*(on*(1.7+beat*1.2)*cut+.09+head*4.)*band,band);
}`;

/** The hologram that stands on the watch while a song plays. */
export const HOLO = TOOLS + /* glsl */`
varying vec2 at; uniform float time,hue,beat,rise,shock; uniform sampler2D alien;
void main(){
  vec2 p=at*.5+.5; float row=floor(p.y*90.); float slip=(step(.985,hash(vec2(row*.13,floor(time*9.))))*.05+step(.94,hash(vec2(floor(p.y*14.),floor(time*13.))))*shock*.22)*(hash(vec2(row,floor(time*20.)))-.5)*2.; p.x+=slip;
  vec4 t=texture2D(alien,p); vec2 e=vec2(.0045,0.);
  float near=(texture2D(alien,p+e).r+texture2D(alien,p-e).r+texture2D(alien,p+e.yx).r+texture2D(alien,p-e.yx).r)*.25; float inner=(texture2D(alien,p+e*3.).r+texture2D(alien,p-e*3.).r+texture2D(alien,p+e.yx*3.).r+texture2D(alien,p-e.yx*3.).r)*.25;
  float rim=clamp(near*(1.-t.r)*2.2+t.r*(1.-inner)*2.,0.,1.);
  float scan=.62+.38*sin(p.y*330.-time*7.); float sweep=exp(-abs(fract(p.y-time*.22)-.5)*18.); float grain=.75+.5*noise(p*vec2(90.,140.)+time*3.);
  float show=smoothstep(rise*1.25-.02,rise*1.25-.2,p.y); float edge=exp(-abs(p.y-(rise*1.25-.1))*26.)*step(rise,.98);
  vec3 c=tint(hue,1.,.5)*t.r*(.2+.24*(1.-p.y)+.3*beat)*scan*grain; c+=tint(hue,1.,.66)*rim*(1.25+beat*1.1)*(.7+.3*scan); c+=tint(hue,1.,.85)*t.g*3.4; c+=tint(hue,1.,.6)*t.r*sweep*.5;
  vec2 g=vec2(.011+.02*shock,0.); c+=vec3(texture2D(alien,p+g).r-t.r,0.,texture2D(alien,p-g).r-t.r)*.16;
  c*=show; c+=tint(hue,1.,.7)*edge*(t.r+.12*smoothstep(.5,.0,abs(p.x-.5)))*2.;
  gl_FragColor=lit(max(c,0.)*(.85+.15*sin(time*37.)*sin(time*11.)),1.);
}`;

/** Light spilling up from the core towards the hologram. */
export const BEAM = TOOLS + /* glsl */`
varying vec2 at; uniform float time,hue,beat,rise;
void main(){ float y=at.y*.5+.5; float x=at.x; float dust=noise(vec2(x*9.+time*.2,y*7.-time*1.1)); float side=pow(max(0.,1.-abs(x)),1.4);
  gl_FragColor=lit(tint(hue,1.,.55)*side*pow(1.-y,1.5)*(.28+.6*dust)*(.45+.8*beat)*rise,1.); }`;

/** Sparks carried round the watch by the wind. */
export const DUST_V = /* glsl */`
attribute vec4 seed; uniform float time,beat,live,shock,scale; varying float fade; varying float warm;
void main(){ float life=fract(seed.x+time*(.035+.05*seed.y)*(1.+live*.7)); float a=seed.z*6.28318+time*(.18+.35*seed.y)+life*3.2; float r=.75+life*1.9+shock*2.6*seed.w; float z=.1+life*(.4+1.5*seed.w)+sin(time*.8+seed.x*20.)*.06+shock*1.3*seed.y;
  vec4 v=modelViewMatrix*vec4(cos(a)*r,sin(a)*r,z,1.); gl_Position=projectionMatrix*v; fade=sin(life*3.14159)*(.35+.65*seed.y); warm=seed.w; gl_PointSize=scale*(.6+2.2*seed.w*seed.w)*(1.+beat*.8+shock*2.)/-v.z; }`;
export const DUST_F = TOOLS + /* glsl */`uniform float hue,beat; varying float fade; varying float warm; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=lit(tint(hue+.05*(warm-.5),1.,.66)*smoothstep(.5,.0,d)*smoothstep(.5,.0,d)*fade*(1.+beat),1.); }`;
export const WAVE = TOOLS + /* glsl */`varying vec2 at; uniform float hue,shock; void main(){ float r=length(at); float w=smoothstep(.14,0.,abs(r-.82)); gl_FragColor=lit(tint(hue,1.,.65)*w*pow(1.-shock,1.6)*3.,1.); }`;
