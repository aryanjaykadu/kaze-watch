import type { Scene } from './scenes';

/** A gouache landscape, painted by the graphics chip: towering clouds, hills, a tree and wind in the grass. */
const PAINT = /* glsl */`#version 300 es
precision highp float; out vec4 o; uniform vec2 res; uniform float t,pan,beat,floorY,stars,sea,mist,cover,flowers,tree; uniform vec3 sun; uniform vec3 C[14];
float h1(vec2 p){ p=fract(p*vec2(127.31,311.77)); p+=dot(p,p.yx+34.53); return fract(p.x*p.y); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+17.17)); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return n2(p)*.55+n2(p*2.03+7.1)*.28+n2(p*4.1+3.7)*.17; }
vec2 cell(vec2 g){ return g+.5+.3*(h2(g)*2.-1.); }
float puff(vec2 p){ vec2 i=floor(p-.5); vec2 a=cell(i)-p,b=cell(i+vec2(1,0))-p,c=cell(i+vec2(0,1))-p,d=cell(i+vec2(1,1))-p; return 1.-sqrt(min(min(dot(a,a),dot(b,b)),min(dot(c,c),dot(d,d)))); }
float billow(vec2 p){ return puff(p)*.6+puff(p*2.13+4.7)*.28+puff(p*4.4+9.1)*.14; }
/* One bank of clouds: heaped on top, flat below. Returns shade in x, coverage in y. */
vec2 bank(vec2 p,float base,float height,float scale,float seed){
  float w=fb(vec2(p.x*.9+seed,seed)); float top=base+height*(.15+1.25*w*w); vec2 q=p*scale+seed; float b=billow(q);
  float d=(top-p.y)/height*1.15+(b-.62)*.95; float under=smoothstep(base-.012,base+.02+.03*n2(q*.8),p.y); float a=smoothstep(.0,.05,d)*under;
  float lift=b-billow(q+vec2(sun.x>.5?.3:-.3,.42)*.62); float s=.5+lift*1.25+(p.y-base)/height*.34-(1.-under)*.4; return vec2(s,a);
}
vec3 tone(float s,vec3 lo,vec3 mid,vec3 hi){ s+=0.; return mix(mix(lo,mid,smoothstep(.28,.4,s)),hi,smoothstep(.56,.68,s)); }
float ridge(float x,float s,float r){ return (fb(vec2(x*s+r,r*3.1))-.5); }
void main(){
  vec2 uv=gl_FragCoord.xy/res; float asp=res.x/res.y; float y=(uv.y-floorY)/(1.-floorY); vec2 p=vec2((uv.x-.5)*asp/(1.-floorY),y);
  p+=(vec2(n2(gl_FragCoord.xy/res.y*70.),n2(gl_FragCoord.xy/res.y*70.+40.))-.5)*.0045;
  float far=pan*.10,mid=pan*.28,near=pan*.62; vec2 sp=vec2((sun.x-.5)*min(asp/(1.-floorY),1.5),sun.y);
  vec3 c=mix(C[2],C[1],smoothstep(.34,.68,y)); c=mix(c,C[0],smoothstep(.6,1.05,y)); c+=(fb(p*vec2(2.2,9.)+far)-.5)*.045;
  if(stars>.01){ vec2 g=p*34.+vec2(far*8.,0.); vec2 id=floor(g); float r=h1(id); vec2 q=fract(g)-.5-(h2(id)-.5)*.6; float tw=.6+.4*sin(t*1.6+r*50.); c+=vec3(1.,.97,.86)*smoothstep(.11*r,.0,length(q))*step(.72,r)*tw*stars*smoothstep(.45,.8,y);
    float milk=fb(vec2(p.x*1.5+p.y*1.2+far,p.y*3.-p.x*2.))*smoothstep(.5,.95,y); c+=C[3]*smoothstep(.52,.8,milk)*.16*stars; }
  float sd=length(p-sp); if(sun.z>.001){ c=mix(c,C[11],smoothstep(sun.z+.004,sun.z-.004,sd)); c+=C[11]*exp(-sd*3.6)*.2*(1.+beat*.4); }
  for(int i=0;i<2;i++){ float k=float(i); vec2 q=vec2(p.x+far*(1.+k*.7)+t*(.0032+.0035*k),p.y); vec2 b=bank(q,.40-.03*k,(.44-.1*k)*(.35+cover),3.1+1.2*k,3.7+k*11.3); vec3 cl=tone(b.x,C[5],C[4],C[3]); cl=mix(cl,C[2],(1.-smoothstep(.36,.6,y))*.5*(1.-.4*k)+.12*(1.-k)); c=mix(c,cl,b.y*(.9+.1*k)); }
  { vec2 q=vec2(p.x+far*1.3+t*.006,p.y); float s=fb(q*vec2(1.9,9.)+21.); c=mix(c,mix(C[4],C[3],.6),smoothstep(.62,.78,s)*smoothstep(.7,.85,y)*.6*cover); }
  float hz=.335; float r1=hz+.055+ridge(p.x+far*1.6,1.5,2.)*.2+ridge(p.x+far*1.6,7.,5.)*.03; float m1=smoothstep(.003,-.003,y-r1); vec3 far1=mix(C[6],C[2],.34+.25*smoothstep(r1,hz-.04,y)); far1+=(fb(p*vec2(9.,22.)+far*9.)-.5)*.05; c=mix(c,far1,m1);
  float r2=hz+.0+ridge(p.x+mid*.8,1.9,9.)*.17+ (puff(vec2((p.x+mid*.8)*16.,1.3))-.5)*.02*(1.-sea); float m2=smoothstep(.0025,-.0025,y-r2)*(1.-smoothstep(.55,.95,sea)); vec2 tq=vec2((p.x+mid*.8)*34.,y*58.); float tr=billow(tq); float tl=tr-billow(tq+vec2(-.3,.7)); vec3 hill=mix(C[7],C[13],.14+.16*smoothstep(r2,hz-.09,y)); hill=mix(hill,mix(C[7],C[8],.22),smoothstep(.02,.2,tl)*.75); hill=mix(hill,mix(C[7],C[13],.5),smoothstep(-.04,-.22,tl)*.45); hill=mix(hill,C[2],.1+.2*mist); c=mix(c,hill,m2);
  if(sea>.02){ float line=hz+.012; float ms=smoothstep(.002,-.002,y-line)*sea; float dz=max(.004,line-y); vec3 w=mix(C[7],C[0],smoothstep(.0,.16,dz)*.65); w=mix(w,C[2],exp(-dz*30.)*.55); float wv=n2(vec2((p.x+mid*.5)*7./(dz*7.+.35)+t*.12,1.6/(dz+.03)*.9-t*.35)); w=mix(w,C[3],smoothstep(.7,.8,wv)*.55); w=mix(w,C[11],exp(-abs(p.x-sp.x)*9.)*smoothstep(.45,.7,wv)*.75); c=mix(c,w,ms); }
  c=mix(c,C[2],mist*.42*exp(-pow((y-hz+.015)*11.,2.)));
  /* The tree on the hill. */
  float gx=p.x+near*.55; float hill3=.215+.055*sin(gx*1.35+.6)+.02*ridge(gx,3.,4.);
  if(tree>.02){ float cell=1.55; float id=floor(gx/cell+.5); float tx=gx-id*cell-(h1(vec2(id,3.))-.5)*.35-.33; float bx=gx-tx; float gy=.215+.055*sin(bx*1.35+.6)+.02*ridge(bx,3.,4.); float sway=sin(t*.9+id)*.006+beat*.004; vec2 q=vec2(tx,y-gy); float bend=q.x-.018*sin(q.y*9.)-sway*q.y*4.;
    float trunk=smoothstep(.003,-.003,abs(bend)-(.017-.018*q.y+.02*exp(-q.y*40.)))*step(-.03,q.y)*step(q.y,.3); vec3 bark=mix(C[13]*.62,C[10]*.8,smoothstep(-.01,.012,bend)); c=mix(c,bark,trunk*tree);
    vec2 l=(q-vec2(sway*2.,.335))/vec2(1.16,.86); float lob=min(min(length(l)-.135,length(l-vec2(-.115,-.055))-.095),min(length(l-vec2(.12,-.04))-.1,length(l-vec2(.02,.085))-.1)); vec2 lp=q*17.+id*5.; float lf=billow(lp+vec2(sin(t*.7+q.y*20.)*.05,0.)); float a=smoothstep(.0,-.012,lob+(.62-lf)*.075); float ls=.36+(lf-billow(lp+vec2(-.25,.5)*.8))*1.1+q.y*.9-.24-lob*.9; vec3 lc=tone(ls,C[13],mix(C[12],C[13],.45),C[12]); c=mix(c,lc,a*tree); }
  /* The hill where the listener sits, with wind running through it. */
  float m3=smoothstep(.003,-.003,y-hill3-.006*n2(vec2(gx*90.,1.))); float dp=clamp((hill3-y)*3.2,0.,1.); vec2 gp=vec2(gx*(3.2-dp*1.5),y*11.); float wave=fb(vec2(gp.x*1.5-t*.22,gp.y*.8+sin(gx*3.)*.6)); float blades=n2(vec2(gx*150./(1.+dp*2.2),y*26./(1.+dp)));
  vec3 g=mix(C[9],C[10],smoothstep(.05,.95,dp+(fb(gp*1.7+3.)-.5)*.55)); g=mix(g,C[8],smoothstep(.5,.66,wave+blades*.16-.06)*(1.-dp*.55)); g=mix(g,C[10],smoothstep(.7,.92,blades)*.22); g=mix(g,C[8],smoothstep(.022,.0,hill3-y)*.75);
  float dt=smoothstep(.12,.02,abs(gx-0.))*0.; g-=dt; if(flowers>.01){ vec2 fg=vec2(gx*30./(1.+dp*.6),y*40./(1.+dp*.6)); vec2 id=floor(fg); float r=h1(id); vec2 q=fract(fg)-.5-(h2(id)-.5)*.5; float f=smoothstep(.17,.11,length(q*vec2(1.,1.3)))*step(1.-.13*flowers,r); g=mix(g,r>.965?C[11]:mix(C[3],vec3(1.,.72,.72),step(.93,r)*.6),f*.95); }
  c=mix(c,g,m3); c+=(n2(gl_FragCoord.xy*.55)-.5)*.018; c*=1.+(fb(uv*vec2(asp,1.)*5.)-.5)*.05; o=vec4(c,1.);
}`;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const pack = (s: Scene) => [...s.colours.flatMap(rgb), ...s.sun, s.stars, s.sea, s.mist, s.clouds, s.flowers, s.tree];

export class Painter {
  private gl: WebGL2RenderingContext; private at: Record<string, WebGLUniformLocation | null> = {}; private now: number[]; private goal: number[]; private pan = 0; private panGoal = 0; private floor = 0; private floorGoal = 0; private raf = 0; private last = 0; private time = 40; private beat = 0; private scale: number; private slow = 0; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  feed: () => number = () => 0;
  constructor(private canvas: HTMLCanvasElement, first: Scene, onFail: () => void = () => undefined) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) throw new Error('no webgl2'); this.gl = gl;
    const make = (type: number, source: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); return s; };
    const p = gl.createProgram()!; gl.attachShader(p, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0.,1.); }')); gl.attachShader(p, make(gl.FRAGMENT_SHADER, PAINT)); gl.linkProgram(p); this.now = pack(first); this.goal = [...this.now]; this.scale = Math.min(devicePixelRatio, 2) * 0.62;
    // Preparing the brushes can take a phone a second or two, so let it happen off to the side and look in now and then.
    const quiet = gl.getExtension('KHR_parallel_shader_compile'), begin = () => {
      if (quiet && !gl.getProgramParameter(p, quiet.COMPLETION_STATUS_KHR)) { this.raf = requestAnimationFrame(begin); return; }
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('Kaze could not paint:', gl.getProgramInfoLog(p)); onFail(); return; }
      gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray()); for (const n of ['res', 't', 'pan', 'beat', 'floorY', 'stars', 'sea', 'mist', 'cover', 'flowers', 'tree', 'sun', 'C']) this.at[n] = gl.getUniformLocation(p, n);
      this.raf = requestAnimationFrame((ms) => { this.frame(ms); canvas.classList.add('painted'); });
    };
    this.raf = requestAnimationFrame(begin);
  }
  /** Walks to another place. `step` is how far, in songs. */
  visit(scene: Scene, step = 0) { this.goal = pack(scene); this.panGoal += step * 1.55; if (this.calm) { this.now = [...this.goal]; this.pan = this.panGoal; } }
  drag(by: number) { this.pan += by; }
  settle(floor: number, jump = false) { this.floorGoal = floor; if (jump) this.floor = floor; }
  dispose() { cancelAnimationFrame(this.raf); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  private frame = (ms: number) => {
    this.raf = requestAnimationFrame(this.frame); if (document.hidden) return; const raw = (ms - this.last) / 1000; if (raw < 0.02 && this.last) return; this.last = ms; const dt = Math.min(0.06, raw || 0.03), gl = this.gl, c = this.canvas;
    this.slow = this.slow * 0.96 + (raw > 0.045 ? 0.04 : 0); if (this.slow > 0.6 && this.scale > 0.4) { this.scale *= 0.8; this.slow = 0; } this.time += this.calm ? 0 : dt; this.beat = Math.max(this.beat * Math.exp(-5 * dt), this.feed());
    const k = 1 - Math.exp(-2.6 * dt); for (let i = 0; i < this.now.length; i++) this.now[i] += (this.goal[i] - this.now[i]) * k; this.pan += (this.panGoal - this.pan) * (1 - Math.exp(-3.1 * dt)); this.floor += (this.floorGoal - this.floor) * (1 - Math.exp(-9 * dt));
    const w = Math.max(2, Math.round(c.clientWidth * this.scale)), h = Math.max(2, Math.round(c.clientHeight * this.scale)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); }
    const n = this.now, u = this.at; gl.uniform2f(u.res, w, h); gl.uniform1f(u.t, this.time); gl.uniform1f(u.pan, this.pan); gl.uniform1f(u.beat, this.beat); gl.uniform1f(u.floorY, this.floor); gl.uniform3fv(u.C, n.slice(0, 42)); gl.uniform3f(u.sun, n[42], n[43], n[44]);
    ['stars', 'sea', 'mist', 'cover', 'flowers', 'tree'].forEach((name, i) => gl.uniform1f(u[name], n[45 + i])); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
