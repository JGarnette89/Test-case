/* =====================================================================
   THE GARAGE'S OWN RENDERER (Jay, 28 December 2026, "Build and install", the menus prototype): a small WebGL2 one, made for one room. The run's (three/stage.js) is not used here because the room's lights are worked out in
   the shader: the light frames slide along a car's panels as the camera goes round it, light crosses a bought car from nose to tail, and a car not owned is a black shape whose outline is lit up to the share of its price saved.
   Lengths in metres, colors linear. room.js puts the room and the cars in it.
   ===================================================================== */
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const lookAt = (e, t) => { const z = unit(sub(e, t)), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); };
export const persp = (fov, asp, n, f, ox = 0, oy = 0) => { const s = 1 / Math.tan((fov * Math.PI) / 360); return new Float32Array([s / asp, 0, 0, 0, 0, s, 0, 0, ox, oy, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); };
export const lin = (hex) => { const n = typeof hex === "string" ? parseInt(hex.slice(1), 16) : hex; return [16, 8, 0].map((k) => { const v = ((n >> k) & 255) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };

export class Node {
  constructor(geo = null, mat = null) { this.p = [0, 0, 0]; this.r = [0, 0, 0]; this.s = [1, 1, 1]; this.kids = []; this.visible = true; this.geo = geo; this.mat = mat; }
  add(...n) { this.kids.push(...n); return this; }
  drop(n) { this.kids = this.kids.filter((k) => k !== n); }
  walk(f) { f(this); for (const k of this.kids) k.walk(f); }
  local() { const [a, b, c] = this.r, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c), [x, y, z] = this.s, p = this.p; /* turned about x, then y, then z */
    return new Float32Array([cc * cb * x, sc * cb * x, -sb * x, 0, (cc * sb * sa - sc * ca) * y, (sc * sb * sa + cc * ca) * y, cb * sa * y, 0, (cc * sb * ca + sc * sa) * z, (sc * sb * ca - cc * sa) * z, cb * ca * z, 0, p[0], p[1], p[2], 1]); }
}

const VS = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; uniform mat4 uM, uVP; out vec3 vP, vN, vC;
void main(){ vec4 w = uM*vec4(aP,1.); vP = w.xyz; vN = mat3(uM)*aN; vC = aC; gl_Position = uVP*w; }`;
const FS = `#version 300 es
precision highp float; in vec3 vP, vN, vC; out vec4 o;
uniform vec3 uEye, uCol, uEm, uSkyDoor; uniform float uMetal, uRough, uCoat, uAlpha, uFlip, uOn, uSweep, uRim, uEdge, uX, uSave, uCar; uniform int uKind; uniform float uBank[6]; uniform vec4 uHead; uniform float uFog;
float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*n2(p)+.25*n2(p*2.1+7.)+.15*n2(p*4.3+3.)+.1*n2(p*9.7); }
float bar(float x, float w, float s){ return smoothstep(-w-s,-w+s*.4,x)*(1.-smoothstep(w-s*.4,w+s,x)); }
/* what lies in direction r from here: the long soft light over the car, the light frames, the wall's dark, the floor's */
vec3 room(vec3 p, vec3 r, float rough){
  float s = .05+rough*2.2; vec3 c = vec3(.012,.013,.016)*(.3+uOn);
  if(r.y>.01){ float t=(4.6-p.y)/r.y; vec2 q=p.xz+r.xz*t; float far=exp(-.03*t);
    c += vec3(.93,.96,1.)*far*(bar(q.y-2.3,.55,s)*2.3+bar(q.y+1.5,.12,s)*3.2)*smoothstep(12.,7.,abs(q.x))*uOn/(1.+rough*1.2);
    float k=clamp(floor((8.4-q.x)/3.6+.5),0.,5.); c += vec3(.9,.95,1.)*uBank[int(k)]*far*bar(q.x-(8.4-3.6*k),.05+.1*rough,s*.45)*smoothstep(4.4,3.,q.y)*3.4/(1.+rough*3.); }
  if(r.z<-.02){ float t=(-7.9-p.z)/r.z; vec2 q=vec2(p.x+r.x*t,p.y+r.y*t); if(q.y>0.&&q.y<4.7){ float k=clamp(floor((8.4-q.x)/3.6+.5),0.,5.); c += vec3(.9,.95,1.)*uBank[int(k)]*bar(q.x-(8.4-3.6*k),.05,s*.6)*1.5; } }
  if(r.z>.02){ float t=(6.5-p.z)/r.z; float y=p.y+r.y*t; c += vec3(.8,.86,1.)*bar(y-2.1,.35,s)*.55*uOn; }
  if(r.x>.05){ float t=(21.9-p.x)/r.x; vec2 q=vec2(p.y+r.y*t,p.z+r.z*t); c += uSkyDoor*1.6*bar(q.x-2.,1.6,s)*bar(q.y,5.,s); }
  return c; }
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.1416*d*d); }
void main(){
  vec3 V=normalize(uEye-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N; float nv=clamp(dot(N,V),0.,1.); vec3 col=uCol*vC, P=vec3(vP.x,abs(vP.y),vP.z); float rough=uRough, a=uAlpha;
  vec3 L=uFlip>0.?vec3(1,-1,1):vec3(1); vec3 Nn=N*L, Vn=V*L;   /* the picture in the floor is lit as the car itself is */
  if(uKind==1){ float m=fbm(vP.xz*.9)*.45+fbm(vP.xz*4.3)*.55; col*=.42+.34*m; vec2 g=abs(fract(vP.xz/vec2(3.6,4.)+vec2(.17,.5))-.5)*vec2(3.6,4.); col*=1.-.6*(1.-smoothstep(.006,.02,min(g.x,g.y))); rough=.36+.2*m; a=mix(.95,.82,smoothstep(.6,.4,m)); a=mix(a,.7,pow(1.-nv,4.)); }
  if(uKind==2){ float m=fbm(vP.xy*vec2(.7,1.2)); col*=.55+.9*m; vec2 g=vec2(abs(fract(vP.x/2.4+.25)-.5)*2.4,abs(vP.y-2.35)); col*=1.-.75*(1.-smoothstep(.008,.024,min(g.x,g.y))); }
  if(uKind==3){ float g=abs(fract(vP.y/.38)-.5)*.38; col*=1.-.7*(1.-smoothstep(.01,.03,g)); }
  if(uKind==5){ float y=clamp(vP.y/4.7,0.,1.); vec3 e=uEm*mix(1.75,.5,sqrt(y)); vec2 q=vP.zy*vec2(1.3,2.9), f=fract(q)-.5+.3*(vec2(h(floor(q)+9.),h(floor(q)+5.))-.5); float on=step(.76,h(floor(q)+3.))*(.35+h(floor(q)+1.))*smoothstep(1.7,.5,vP.y)*smoothstep(.2,.05,length(f/vec2(1.,1.5)))*smoothstep(.2,.09,uEm.r)*smoothstep(.02,.05,uEm.r); e+=vec3(1.,.72,.38)*on*1.4; o=vec4(pow(e/(1.+e*.18),vec3(.4545)),1.); return; }   /* outside the door: brightest at the road, and by night the lights along it */
  if(uKind==4){ o=vec4(pow(uEm/(1.+uEm*.18),vec3(.4545)),1.); return; }
  vec3 f0=mix(vec3(.04),col,uMetal), dif=col*(1.-uMetal), c=vec3(0);
  c += dif*mix(vec3(.05,.052,.06),vec3(.62,.66,.74),Nn.y*.5+.5)*(.04+.4*uOn);
  vec3 l1=normalize(vec3(.35,.9,.55)), l2=normalize(vec3(-.6,.5,-.6)), H=normalize(l1+Vn); float d1=clamp(dot(Nn,l1),0.,1.);
  c += (dif*.86+f0*ggx(clamp(dot(Nn,H),0.,1.),max(.06,rough*rough))*.16)*d1*vec3(1.,.985,.96)*uOn; c += dif*clamp(dot(Nn,l2),0.,1.)*vec3(.5,.62,.9)*.55*uOn;
  c += dif*uSkyDoor*clamp(Nn.x*.8+.2,0.,1.)*1.1;
  vec3 R=reflect(-Vn,Nn); float gr=pow(1.-nv,5.); vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*gr; float ao=mix(1.,smoothstep(-.02,.45,P.y),uCar);
  c += room(P,R,rough)*F*(1.-.35*rough)*ao; if(uCoat>0.){ float K=uCoat*(.045+.955*gr); c=c*(1.-K)+room(P,R,.09)*K*ao; }
  c *= mix(1.,.45+.55*smoothstep(0.,.55,P.y),uCar);
  if(uKind==1||uKind==2){ if(uHead.w>0.){ vec3 d=vP-uHead.xyz; float f=max(0.,d.x)*exp(-abs(d.z)*.55)*exp(-d.x*.28); c += col*vec3(1.,.93,.78)*uHead.w*f*1.25; } }
  c += uEm;
  if(uCar>0.){ float x=vP.x-uX, lit=smoothstep(uSweep-.12,uSweep+.5,x), rim=(pow(1.-nv,4.)*1.5+.2*pow(clamp(N.y,0.,1.),3.)*pow(1.-nv,1.5))*uRim*(.12+.88*smoothstep(.2,1.1,P.y))*mix(.12,1.5,smoothstep(uSave-.06,uSave+.06,x));
    float line=exp(-pow((x-uSave)*9.,2.))*uRim*.5*(1.-lit)*step(-2.4,uSave)*step(uSave,2.4);
    c = c*lit+vec3(.5,.6,.78)*(rim*.75+line)*(1.-lit)+vec3(1.,.98,.94)*uEdge*exp(-pow((x-uSweep)*7.5,2.))*(.2+.8*nv)*(1.-.75*abs(N.x)); }
  float fog=smoothstep(uFog+7.,uFog+26.,distance(uEye,vP)); c=mix(c,vec3(.0024,.0028,.0034),fog*(uKind==4?0.:1.));
  c*=1.12; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); o=vec4(pow(clamp(c,0.,1.),vec3(.4545)),a); }`;
const GV = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; uniform mat4 uM, uV, uPj; uniform vec2 uS; uniform float uBill; out vec2 q;
// a lamp's glow is tested as if 0.7 m nearer, or the car's own nose cuts it off in steps
void main(){ q=aP.xy; if(uBill>0.){ vec4 c=uV*uM*vec4(0,0,0,1); c.xy+=aP.xy*uS; gl_Position=uPj*c; c.z+=.7; vec4 d=uPj*c; gl_Position.z=d.z/d.w*gl_Position.w; } else gl_Position=uPj*uV*uM*vec4(aP.xy*uS,0,1); }`;
const GF = `#version 300 es
precision highp float; in vec2 q; uniform vec4 uC; uniform float uSoft; out vec4 o;
void main(){ float r=length(q); if(uSoft>0.){ float a=(1.-smoothstep(.0,1.,r)); o=vec4(uC.rgb,uC.a*a*(uSoft>1.?1.:a)); } else { float g=max(0.,.05/(r+.05)-.0476)*1.05+exp(-r*r*14.)*.16; o=vec4(uC.rgb*g*uC.a,1.); } }`;

export class GL {
  constructor(canvas) {
    const g = (this.g = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" })); if (!g) throw Error("no webgl2"); this.canvas = canvas;
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(o)); g.attachShader(p, o); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p)); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = g.getActiveUniform(p, i).name; u[a.replace("[0]", "")] = g.getUniformLocation(p, a); } return { p, u }; };
    this.main = prog(VS, FS); this.gp = prog(GV, GF); this.quad = this.geo(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), new Int8Array(12), new Uint16Array([0, 1, 2, 0, 2, 3])); this.banks = new Float32Array(6); this.on = 1; this.sky = [0, 0, 0]; this.head = [0, 0, 0, 0]; this.calls = 0;
  }
  geo(p, n, ix, c = null) { const g = this.g, vao = g.createVertexArray(), b = (c ? [0, 1, 2, 3] : [0, 1, 2]).map(() => g.createBuffer()); g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, b[0]); g.bufferData(g.ARRAY_BUFFER, p, g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 0, 0); g.bindBuffer(g.ARRAY_BUFFER, b[1]); g.bufferData(g.ARRAY_BUFFER, n, g.STATIC_DRAW); g.enableVertexAttribArray(1); if (n instanceof Float32Array) g.vertexAttribPointer(1, 3, g.FLOAT, false, 0, 0); else g.vertexAttribPointer(1, 3, g.BYTE, true, 0, 0); if (c) { g.bindBuffer(g.ARRAY_BUFFER, b[3]); g.bufferData(g.ARRAY_BUFFER, c, g.STATIC_DRAW); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 3, g.FLOAT, false, 0, 0); } g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, b[2]); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW); g.bindVertexArray(null);
    return { vao, n: ix.length, t: ix instanceof Uint32Array ? g.UNSIGNED_INT : g.UNSIGNED_SHORT, free() { b.forEach((x) => g.deleteBuffer(x)); g.deleteVertexArray(vao); } }; }
  /* points on a grid u by v: f(u, v) gives [x, y, z, nx, ny, nz] */
  surf(nu, nv, f) { const p = [], n = [], ix = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = f(i / nu, j / nv); p.push(q[0], q[1], q[2]); n.push(q[3], q[4], q[5]); if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } } return this.geo(new Float32Array(p), new Float32Array(n), new Uint16Array(ix)); }
  box(w, h, d) { const p = [], n = [], ix = []; for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const k = p.length / 3, N = [0, 0, 0]; N[a] = s; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[a] = s; q[(a + 1) % 3] = u; q[(a + 2) % 3] = v; p.push((q[0] * w) / 2, (q[1] * h) / 2, (q[2] * d) / 2); n.push(...N); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } return this.geo(new Float32Array(p), new Float32Array(n), new Uint16Array(ix)); }
  /* a cylinder along y, with its ends */
  cyl(r, r2, l, seg = 20) { const p = [], n = [], ix = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.28319, c = Math.cos(a), s = Math.sin(a); p.push(c * r, l / 2, s * r, c * r2, -l / 2, s * r2); n.push(c, 0, s, c, 0, s); if (i < seg) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } for (const [y, R] of [[l / 2, r], [-l / 2, r2]]) { const k = p.length / 3; p.push(0, y, 0); n.push(0, Math.sign(y), 0); for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.28319; p.push(Math.cos(a) * R, y, Math.sin(a) * R); n.push(0, Math.sign(y), 0); if (i < seg) ix.push(k, k + 1 + i, k + 2 + i); } } return this.geo(new Float32Array(p), new Float32Array(n), new Uint16Array(ix)); }
  torus(R, r) { return this.surf(26, 12, (u, v) => { const a = u * 6.28319, b = v * 6.28319, c = Math.cos(a), s = Math.sin(a), q = Math.cos(b), w = Math.sin(b); return [(R + r * q) * c, (R + r * q) * s, r * w, q * c, q * s, w]; }); }
  size(w, h) { this.canvas.width = w; this.canvas.height = h; }
  gather(n, m, out, flip = false) { if (!n.visible || (flip && n.inside)) return; const w = mul(m, n.local()); if (n.mat) out.push([n, w]); for (const k of n.kids) this.gather(k, w, out, flip); }
  /* solid things, one list; `flip` draws the cars' picture in the floor */
  solids(list, flip) {
    if (!flip) list.sort((a, b) => !a[0].mat.U - !b[0].mat.U);   // the cars first, so the wall behind them isn't worked out where they hide it
    const g = this.g, { p, u } = this.main; g.useProgram(p); g.vertexAttrib3f(2, 1, 1, 1); g.uniformMatrix4fv(u.uVP, false, this.VP); g.uniform3fv(u.uEye, this.eye); g.uniform1fv(u.uBank, this.banks); g.uniform1f(u.uOn, this.on); g.uniform3fv(u.uSkyDoor, this.sky); g.uniform4fv(u.uHead, this.head); g.uniform1f(u.uFog, this.fog ?? 12); g.uniform1f(u.uFlip, flip ? 1 : 0); let car = 0;
    for (const [n, w] of list) { const m = n.mat; g.uniformMatrix4fv(u.uM, false, w); g.uniform3fv(u.uCol, m.c); g.uniform3fv(u.uEm, m.em ?? [0, 0, 0]); g.uniform1f(u.uMetal, m.metal ?? 0); g.uniform1f(u.uRough, m.rough ?? 0.8); g.uniform1f(u.uCoat, m.coat ?? 0); g.uniform1f(u.uAlpha, m.alpha ?? 1); g.uniform1i(u.uKind, m.kind ?? 0);
      if (m.U !== car) { car = m.U; g.uniform1f(u.uCar, car ? 1 : 0); if (car) { g.uniform1f(u.uSweep, car.sweep); g.uniform1f(u.uRim, car.rim); g.uniform1f(u.uEdge, car.edge); g.uniform1f(u.uX, car.x); g.uniform1f(u.uSave, car.save); } } else if (!car && car !== 0) g.uniform1f(u.uCar, 0);
      g.bindVertexArray(n.geo.vao); g.drawElements(g.TRIANGLES, n.geo.n, n.geo.t, 0); this.calls++; }
  }
  glows(list) { const g = this.g, { p, u } = this.gp; g.useProgram(p); g.uniformMatrix4fv(u.uV, false, this.V); g.uniformMatrix4fv(u.uPj, false, this.Pj); g.depthMask(false); g.bindVertexArray(this.quad.vao); for (const [n, w] of list) { const m = n.mat; if (m.k <= 0.003) continue; m.soft ? g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA) : g.blendFunc(g.ONE, g.ONE); g.uniformMatrix4fv(u.uM, false, w); g.uniform2fv(u.uS, m.size); g.uniform1f(u.uBill, m.bill ? 1 : 0); g.uniform1f(u.uSoft, m.soft ?? 0); g.uniform4f(u.uC, ...m.c, m.k); g.drawElements(g.TRIANGLES, 6, this.quad.t, 0); this.calls++; } g.depthMask(true); }
  render(room, cars, eye, look, fov, ox, oy) {
    const g = this.g, w = this.canvas.width, h = this.canvas.height; this.calls = 0; this.eye = eye; this.V = lookAt(eye, look); this.Pj = persp(fov, w / h, 0.15, 90, ox, oy); this.VP = mul(this.Pj, this.V); g.viewport(0, 0, w, h); g.clearColor(0.031, 0.035, 0.043, 1); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.disable(g.CULL_FACE); g.disable(g.BLEND); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const split = (l) => [l.filter(([n]) => !n.mat.glow && !n.mat.over), l.filter(([n]) => n.mat.over), l.filter(([n]) => n.mat.glow)], flipM = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const under = []; for (const c of cars) this.gather(c, flipM, under, true); const [us, , ug] = split(under); this.solids(us, true); g.enable(g.BLEND); this.glows(ug.filter(([n]) => !n.mat.soft)); g.disable(g.BLEND); g.clear(g.DEPTH_BUFFER_BIT);
    const l = []; this.gather(room, I4(), l); for (const c of cars) this.gather(c, I4(), l); const [s, over, gl] = split(l); g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); this.solids(over, false); this.glows(gl.filter(([n]) => n.mat.soft)); g.disable(g.BLEND); this.solids(s, false); g.enable(g.BLEND); this.glows(gl.filter(([n]) => !n.mat.soft)); g.disable(g.BLEND);
  }
  project(p) { const v = this.VP; if (!v) return [9, 9]; const w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w]; }
}
