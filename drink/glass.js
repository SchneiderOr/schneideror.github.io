// A live drink to spin, tilt and poke. The liquid is a small wave simulation that everything floats on.
// It knows nothing about recipes. The page tells it what to show through setDrink().
import * as THREE from "./vendor/three.module.min.js";
const {PI,sin,cos,min,max,abs,hypot,exp,random,sqrt,sign} = Math, clamp = (v,a,b) => min(b,max(a,v));
const V = (x,y,z) => new THREE.Vector3(x,y,z);

// ---- Glasses: [radius, height] pairs, outside and inside, from the bottom up ----
const curve = (p,n = 36) => new THREE.CatmullRomCurve3(p.map(([r,y]) => V(r,y,0)),false,"centripetal").getSpacedPoints(n).map(q => [max(0,q.x),q.y]);
const foot = top => [[0,0],[.92,0],[.97,.03],[.95,.07],...curve([[.9,.085],[.5,.13],[.17,.26],[.085,.5],[.08,top-.3],[.16,top]],26)];
const shapes = {
  rocks:{out:[[0,0],[1.0,0],[1.1,.04],[1.15,.14],[1.3,2.45]],in:[[0,.36],[.85,.36],[1.0,.42],[1.05,.55],[1.2,2.45]],cuts:14,cutTop:1.25},
  coupe:{out:[...foot(1.55),...curve([[.22,1.58],[.78,1.72],[1.28,1.98],[1.52,2.32],[1.58,2.72]])],in:curve([[0,1.68],[.55,1.74],[1.1,1.96],[1.4,2.28],[1.5,2.72]])},
  martini:{out:[...foot(1.45),...curve([[.2,1.5],[.95,2.2],[1.7,2.95]])],in:[[0,1.62],[.1,1.66],[1.62,2.95]]},
  highball:{out:[[0,0],[.78,0],[.87,.04],[.9,.14],[1.0,3.05]],in:[[0,.34],[.66,.34],[.78,.4],[.82,.52],[.92,3.05]],cuts:12,cutTop:1.6},
  margarita:{out:[...foot(1.25),...curve([[.22,1.28],[.66,1.4],[.85,1.68],[.92,1.92],[1.1,2.04],[1.46,2.2],[1.66,2.48],[1.72,2.8]])],in:curve([[0,1.38],[.5,1.45],[.75,1.7],[.82,1.96],[1.02,2.13],[1.38,2.28],[1.57,2.52],[1.63,2.8]])},
  // What a drink is made in. Jugs are far bigger than they look, so what floats in them is drawn smaller.
  mixing:{out:[[0,0],[1.05,0],[1.16,.05],[1.2,.16],[1.22,2.85]],in:[[0,.3],[.95,.3],[1.07,.36],[1.1,.48],[1.12,2.85]],spout:.3,mini:.85},
  shaker:{out:[[0,0],[.8,0],[.86,.04],[.88,.12],[1.2,2.5]],in:[[0,.2],[.7,.2],[.79,.26],[.81,.36],[1.12,2.5]],mini:.8,lid:true},
  blender:{out:[[0,.62],[.8,.62],[.84,.66],[.88,.78],[1.22,3]],in:[[0,.78],[.7,.78],[.78,.84],[.81,.94],[1.14,3]],mini:.8,motor:true},
  jug:{out:[[0,0],[.98,0],[1.08,.05],[1.11,.16],[1.0,2.75]],in:[[0,.26],[.88,.26],[.99,.32],[1.02,.44],[.92,2.75]],spout:.32,handle:true,mini:.6},
  bigjug:{out:[[0,0],[1.28,0],[1.39,.06],[1.43,.18],[1.27,3.2]],in:[[0,.28],[1.16,.28],[1.29,.35],[1.33,.48],[1.18,3.2]],spout:.38,handle:true,mini:.58}
};
for (const s of Object.values(shapes)) {
  s.mini ??= 1; s.wide = max(...s.out.map(p => p[0]))+(s.handle ? .6 : 0); s.low = s.in[0][1]; s.tall = s.high = s.in.at(-1)[1];
  s.r = y => {
    for (let i=1;i<s.in.length;i++) { const [a,b] = s.in[i-1],[c,d] = s.in[i]; if (y <= d && d > b) return a+(c-a)*clamp((y-b)/(d-b),0,1); }
    return s.in.at(-1)[0];
  };
  s.volume = 0; for (let i=0;i<80;i++) s.volume += PI*s.r(s.low+(s.high-s.low)*(i+.5)/80)**2*(s.high-s.low)/80;
  // Height for a share of the volume, so a narrow glass fills faster than a wide one.
  const fill = [0], n = 80, step = (s.high-s.low)/n;
  for (let i=1;i<=n;i++) fill[i] = fill[i-1]+s.r(s.low+step*(i-.5))**2;
  s.level = share => { let i = 1; while (i < n && fill[i]/fill[n] < share) i++; return s.low+step*(i-1+clamp((share*fill[n]-fill[i-1])/(fill[i]-fill[i-1]),0,1)); };
}
export const profile = id => shapes[id];

// ---- One shader for everything, in three looks ----
const look = {value:0}, time = {value:0}, ink = {value:new THREE.Color("#1d0f1f")}, glowA = {value:new THREE.Color("#ff4fa3")}, glowB = {value:new THREE.Color("#48e5ff")};
const vert = `
  attribute float mark; varying vec3 vP; varying vec3 vN; varying vec3 vL; varying float vMark;
  #include <common>
  void main() {
    vec4 p = vec4(position,1.); vec3 n = normal;
    #ifdef USE_INSTANCING
      p = instanceMatrix*p; n = mat3(instanceMatrix)*n;
    #endif
    vL = position; vMark = mark; vec4 w = modelMatrix*p; vP = w.xyz; vN = mat3(modelMatrix)*n;
    gl_Position = projectionMatrix*viewMatrix*w;
  }`;
const head = `
  varying vec3 vP; varying vec3 vN; varying vec3 vL; varying float vMark;
  uniform vec3 color; uniform vec3 deep; uniform vec3 ink; uniform vec3 glowA; uniform vec3 glowB; uniform float look; uniform float time; uniform float low; uniform float top;
  const vec3 L = vec3(-.52,.62,.58);
  float band(float v,float a,float b,float s) { return smoothstep(a-s,a+s,v)*(1.-smoothstep(b-s,b+s,v)); }
  float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  vec3 iris(float t) { return .55+.45*cos(6.283*(t+vec3(0.,.33,.62))); }
  // A window and a strip light, reflected.
  float lamps(vec3 r) { float a = atan(r.x,r.z); return band(a,-1.25,-.72,.016)*band(r.y,-.5,.85,.016)*(1.-.75*band(r.y,.12,.17,.008)) + .8*band(a,.95,1.12,.012)*band(r.y,-.55,.8,.016) + smoothstep(.86,.95,r.y)*.6; }
  float dots(float amount) { vec2 g = mat2(.707,-.707,.707,.707)*gl_FragCoord.xy/PITCH; vec2 c = fract(g)-.5; return smoothstep(.06,-.06,length(c)-amount*.72); }
  vec3 paint(vec3 base,vec3 dark,vec3 n,vec3 v,float gloss) {
    float d = dot(n,L)*.5+.5, f = pow(1.-abs(dot(n,v)),2.4), s = pow(max(dot(n,normalize(L+v)),0.),70.);
    if (look < .5) return mix(dark,base,smoothstep(.12,.78,d))+mix(base,vec3(1.),.5)*f*.5+vec3(s*gloss+lamps(reflect(-v,n))*.3*gloss);
    if (look < 1.5) { vec3 c = mix(dark,base,smoothstep(.36,.38,d)); c = mix(c,dark,dots(1.-smoothstep(.3,.72,d))*step(d,.72)*.75); return mix(c,vec3(1.),smoothstep(.45,.5,s)*gloss); }
    return base*(.1+.25*d)+mix(base,vec3(1.),.35)*f*1.5+vec3(s*gloss)+base*.35*smoothstep(.93,1.,sin(vP.y*42.));
  }
  void raw(vec3 c,float a) { gl_FragColor = vec4(c,a); }
  void finish(vec3 c,float a) { gl_FragColor = vec4(c,a);
    #include <colorspace_fragment>
  }`;
let PITCH = 7;
const made = [];
function material(kind,color = "#fff",deep = color,options = {}) {
  const body = {
    solid:`vec3 n = normalize(vN)*(gl_FrontFacing ? 1. : -1.), v = normalize(cameraPosition-vP); finish(paint(color,deep,n,v,GLOSS),1.);`,
    liquid:`vec3 n = normalize(vN)*(gl_FrontFacing ? 1. : -1.), v = normalize(cameraPosition-vP);
      float h = clamp((vP.y-low)/(top-low),0.,1.), f = pow(1.-abs(dot(n,v)),2.); vec3 base = mix(deep,color,smoothstep(-.1,.95,h+.12*sin(vP.x*3.+vP.y*4.+time*.7)*sin(vP.z*3.-time*.5)));
      vec3 c; float a = mix(.7+.25*f,.93,vMark);
      if (look < .5) { c = base*(.86+.3*h)+color*f*.5+lamps(reflect(-v,n))*mix(.12,.65,vMark); c = mix(c,mix(color,vec3(1.),.3),vMark*.35); }
      else if (look < 1.5) { c = mix(deep,color,smoothstep(.0,.02,h-.34+.05*sin(atan(vP.z,vP.x)*5.+time))); c = mix(c,mix(color,vec3(1.),.42),vMark); c = mix(c,vec3(1.),vMark*smoothstep(.5,.55,lamps(reflect(-v,n)))); a = mix(.66,.94,vMark); }
      else { c = base*(.3+.75*h)+mix(color,vec3(1.),.12)*(f*.9+vMark*.3)+lamps(reflect(-v,n))*.4*vMark; a = .42+.35*f+.3*vMark; }
      float lip = smoothstep(.93,.985,h)*(1.-vMark)*(look < 1.5 && look > .5 ? 0. : 1.); c = mix(c,mix(color,vec3(1.),.55),lip*.55);
      finish(c,a);`,
    foam:`vec3 n = normalize(vN), v = normalize(cameraPosition-vP); vec2 q = vMark > .5 ? vP.xz*19. : vec2(atan(vP.z,vP.x)*19.,vP.y*19.);
      vec2 cell = floor(q); float near = 1., second = 1.; for (int i=-1;i<2;i++) for (int j=-1;j<2;j++) { vec2 o = cell+vec2(i,j); vec2 p = o+.5+.42*sin(6.28*vec2(hash(o),hash(o+7.))+time*.25); float d = length(p-q)*(.75+.7*hash(o+3.)); if (d < near) { second = near; near = d; } else second = min(second,d); }
      float edge = smoothstep(.0,.16,second-near), dome = 1.-near; n = normalize(n+vec3(.25)*(near-.4)); vec3 c = paint(color,deep,n,v,.35);
      if (look < 1.5 && look > .5) c = mix(color,deep,.38*(1.-smoothstep(.05,.1,second-near))*vMark+(1.-vMark)*.16*(1.-smoothstep(.05,.1,second-near))); else c = mix(c*.95,c*1.03+.02,edge*.4+.6*dome)+pow(max(dome,0.),14.)*.35;
      finish(c,1.);`,
    glass:`vec3 n = normalize(vN)*(gl_FrontFacing ? 1. : -1.), v = normalize(cameraPosition-vP); float cutsOn = 0.;
      if (CUTS > 0. && vL.y > .16 && vL.y < CUTTOP) { float w = sin(atan(vL.z,vL.x)*CUTS); cutsOn = smoothstep(CUTTOP,CUTTOP-.12,vL.y)*smoothstep(.16,.24,vL.y); n = normalize(n+normalize(cross(vec3(0.,1.,0.),n))*w*.5*cutsOn); }
      vec3 rr = reflect(-v,n); float e = 1.-abs(dot(n,v)), f = pow(e,3.), l = max(0.,lamps(rr)-smoothstep(.86,.95,rr.y)*.5)*FRONT;
      if (look < .5) { float line = smoothstep(.8,.87,e)*(.35+.55*FRONT); float a = clamp(l*.78*(1.-.5*cutsOn)+f*.25*FRONT+line*.75+.03,0.,1.); raw(vec3(1.)*a,a); }
      else if (look < 1.5) { l *= 1.; float edge = smoothstep(.76,.8,1.-abs(dot(normalize(vN),v)))*step(.9,FRONT), h = smoothstep(.45,.5,l); vec3 c = mix(vec3(1.),ink,edge); float a = max(max(edge,h*.88),.05*FRONT); raw(c*a,a); }
      else { vec3 c = iris(e*.9+vP.y*.16+time*.05)*(pow(e,2.2)*1.05+l*.5)*FRONT; raw(c,clamp(max(max(c.r,c.g),c.b)*.6,0.,1.)); }`,
    ice:`vec3 n = normalize(vN), v = normalize(cameraPosition-vP); float f = pow(1.-abs(dot(n,v)),1.6), wet = smoothstep(top+.04,top-.04,vP.y), l = lamps(reflect(-v,n)); vec3 inside = mix(vec3(.93,.98,1.),mix(color,vec3(1.),.42),wet);
      vec3 c; if (look < .5) c = inside*(.72+.3*n.y+.16*sin(vL.x*7.+sin(vL.y*6.)*2.)*sin(vL.z*6.+vL.y*4.))+f*.45+l*.45; else if (look < 1.5) { float d = dot(n,L)*.5+.5; c = mix(inside*.78,inside,smoothstep(.4,.42,d)); c = mix(c,vec3(1.),smoothstep(.74,.76,d)); } else c = inside*.18+iris(vL.x*.3+vP.y*.2)*f*1.1+l*.5;
      finish(c,1.);`,
    ink:`if (look < .5 || look > 1.5) discard; finish(ink,1.);`
  }[kind];
  const m = new THREE.ShaderMaterial({
    defines:{PITCH:"7.",GLOSS:(options.gloss ?? .8).toFixed(2),CUTS:(options.cuts ?? 0).toFixed(1),CUTTOP:(options.cutTop ?? 0).toFixed(2),FRONT:(options.front ?? 1).toFixed(2)},
    uniforms:{color:{value:new THREE.Color(color)},deep:{value:new THREE.Color(deep)},low:{value:0},top:{value:1},look,time,ink,glowA,glowB},
    vertexShader:kind === "ink" ? vert.replace("vec4 w =","p.xyz += normalize(n)*.026; vec4 w =") : vert,fragmentShader:head+`void main() { ${body} }`,
    side:options.side ?? THREE.FrontSide,transparent:kind === "liquid" || kind === "glass",depthWrite:kind !== "glass",premultipliedAlpha:kind === "glass"
  });
  made.push(m); return m;
}
const inkMaterial = material("ink","#000","#000",{side:THREE.BackSide});
const part = (geometry,mat,outline = true) => { const m = new THREE.Mesh(geometry,mat); if (outline) m.add(new THREE.Mesh(geometry,inkMaterial)); return m; };

// ---- Fruit and ice, modelled chunky so they read at a glance ----
function rounded(size,round = .3) {
  const g = new THREE.BoxGeometry(2,2,2,8,8,8), p = g.attributes.position, n = g.attributes.normal, v = V(), c = V();
  for (let i=0;i<p.count;i++) { v.fromBufferAttribute(p,i); c.copy(v).clampScalar(-1+round,1-round); v.sub(c).normalize(); n.setXYZ(i,v.x,v.y,v.z); c.addScaledVector(v,round).multiplyScalar(size); p.setXYZ(i,c.x,c.y,c.z); }
  return g;
}
const iceGeometry = rounded(.4,.26);
function citrus(rind,rindDark,pith,flesh,fleshDark,r,count) {
  const g = new THREE.Group(), t = .13;
  const ring = new THREE.LatheGeometry([[0,-t],[r-.05,-t],[r-.012,-t+.03],[r,0],[r-.012,t-.03],[r-.05,t],[0,t]].map(([x,y]) => new THREE.Vector2(x,y)),56);
  const skin = part(ring,material("solid",rind,rindDark,{gloss:.5})); g.add(skin);
  for (const side of [1,-1]) g.add(part(new THREE.CylinderGeometry(r*.93,r*.93,.012,56).translate(0,side*(t+.004),0),material("solid",pith,pith,{gloss:.1}),false));
  const shape = new THREE.Shape(), half = PI/count*.8, R = r*.83; shape.moveTo(.1*r,0); const a = [];
  for (let i=0;i<=10;i++) { const u = -half+2*half*i/10; a.push([cos(u)*R*(1-.05*abs(u/half)**4),sin(u)*R*(1-.05*abs(u/half)**4)]); }
  shape.lineTo(...a[0]); a.slice(1).forEach(q => shape.lineTo(...q)); shape.lineTo(.1*r,0);
  const wedge = new THREE.ExtrudeGeometry(shape,{depth:.02,bevelEnabled:true,bevelThickness:.045,bevelSize:.035,bevelSegments:4,curveSegments:8}).rotateX(-PI/2);
  const pulp = material("solid",flesh,fleshDark,{gloss:1});
  for (const side of [1,-1]) for (let i=0;i<count;i++) { const m = part(wedge,pulp,false); m.rotation.y = i/count*2*PI; m.position.y = t-.015; const h = new THREE.Group(); h.add(m); if (side < 0) h.rotation.x = PI; g.add(h); }
  const stand = new THREE.Group(); g.rotation.x = PI/2-.18; g.rotation.y = .3; stand.add(g); return stand;
}
function passion() {
  const g = new THREE.Group(), r = .62, cup = new THREE.SphereGeometry(r,40,18,0,2*PI,PI/2,PI/2).scale(1,.74,1); g.add(part(cup,material("solid","#7a1f63","#3b0d3c",{gloss:.7})));
  g.add(part(new THREE.TorusGeometry(r*.93,.06,14,52).rotateX(PI/2),material("solid","#fff2df","#eac7b4",{gloss:.3})));
  g.add(part(new THREE.SphereGeometry(r*.88,36,12,0,2*PI,0,PI/2).scale(1,.17,1),material("solid","#ffb71e","#f07c08",{gloss:1}),false));
  const seed = new THREE.SphereGeometry(1,14,10), dark = material("solid","#33202b","#150a14",{gloss:1}), gel = material("solid","#ffd34a","#ff9a12",{gloss:1});
  for (let i=0;i<24;i++) { const q = r*.78*sqrt((i+.5)/24), a = i*2.39996, y = .105*sqrt(1-(q/r)**2); const b = new THREE.Mesh(seed,gel); b.position.set(cos(a)*q,y-.01,sin(a)*q); b.scale.set(.085,.05,.085); const s = new THREE.Mesh(seed,dark); s.position.set(cos(a)*q,y+.03,sin(a)*q); s.scale.set(.05,.03,.032); s.rotation.y = a*1.7; g.add(b,s); }
  return g;
}
function mint() {
  const g = new THREE.Group(), leaf = new THREE.SphereGeometry(1,20,12), p = leaf.attributes.position;
  for (let i=0;i<p.count;i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = (z+1)/2; p.setXYZ(i,x*.2*(1-.45*u*u)*(1+.08*cos(z*20)),y*.035+.09*abs(x)-.16*u*u+.08,z*.36+.32); } leaf.computeVertexNormals();
  const a = material("solid","#4fd05a","#138343",{gloss:.4}), b = material("solid","#9cec6a","#35a84c",{gloss:.4});
  for (let i=0;i<9;i++) { const h = new THREE.Group(), m = part(leaf,i > 5 ? b : a); m.rotation.x = i > 5 ? -1.1 : i > 2 ? -.62 : -.15; m.scale.setScalar(i > 5 ? .65 : .95); h.add(m); h.rotation.y = i*2.3; h.position.y = i*.03; g.add(h); }
  return g;
}
function cherry() {
  const g = new THREE.Group(), stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0,.2,0),V(.03,.5,0),V(.14,.82,.03),V(.34,1.08,.05)]),16,.022,8);
  g.add(part(new THREE.SphereGeometry(.29,32,20).scale(1,.94,1),material("solid","#d0102f","#5c0418",{gloss:1})),part(stem,material("solid","#8a6a2c","#4d3a16",{gloss:.3})));
  return g;
}
function jalapeno() {
  const g = new THREE.Group(), skin = material("solid","#3fae33","#176b22",{gloss:.8}), flesh = material("solid","#dcf2a8","#a9d36a",{gloss:.6}), seed = material("solid","#fff3c4","#e6cf86",{gloss:.6});
  for (const [x,z,lean,k] of [[-.2,.02,.12,1],[.24,-.04,-.16,.86]]) {
    const h = new THREE.Group();
    h.add(part(new THREE.CylinderGeometry(.31,.31,.12,36),skin),new THREE.Mesh(new THREE.CylinderGeometry(.265,.265,.135,36),flesh));
    for (let i=0;i<8;i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.038,10,8).scale(1,.6,1),seed), a = i*2.4, q = .07+.09*(i%2); m.position.set(cos(a)*q,.07,sin(a)*q); h.add(m); }
    h.position.set(x,abs(x)*.15,z); h.rotation.set(.1,0,lean); h.scale.setScalar(k); g.add(h);
  }
  return g;
}
function beans() {
  const g = new THREE.Group(), bean = new THREE.SphereGeometry(1,24,14).scale(.17,.085,.12), skin = material("solid","#7a4526","#2c140a",{gloss:.9}), crease = material("solid","#2a1208","#190a04",{gloss:0});
  for (let i=0;i<3;i++) { const h = new THREE.Group(), a = i*2*PI/3, line = new THREE.Mesh(new THREE.SphereGeometry(1,16,8).scale(.15,.02,.014),crease); line.position.y = .078; h.add(part(bean,skin),line); h.position.set(cos(a)*.2,0,sin(a)*.2); h.rotation.y = -a; g.add(h); }
  return g;
}
const fruits = {
  orange:() => ({view:citrus("#ff7a0f","#d64a00","#ffe9bd","#ffa62b","#f26a05",.72,9),size:.5,wide:.74,float:.62,drop:.1}),
  lime:() => ({view:citrus("#46b52e","#1c7a2a","#f2fad2","#c3ec58","#7cc52a",.56,8),size:.42,wide:.58,float:.62,drop:.1}),
  lemon:() => ({view:citrus("#ffd21f","#d99a00","#fff8dc","#ffe66b","#f5c21a",.62,9),size:.45,wide:.64,float:.62,drop:.1}),
  cherry:() => ({view:cherry(),size:.29,wide:.34,float:.85,drop:0}),
  jalapeno:() => ({view:jalapeno(),size:.4,wide:.56,float:.3,flat:true,drop:.08}),
  beans:() => ({view:beans(),size:.3,wide:.4,float:.2,flat:true,drop:.05}),
  passion:() => ({view:passion(),size:.5,wide:.66,float:.42,flat:true,drop:.22}),
  mint:() => ({view:mint(),size:.3,wide:.3,float:.25,flat:true,drop:.05}),
  ice:() => ({view:part(iceGeometry,null,true),size:.44,wide:.6,float:.8,ice:true,drop:0})
};

export function createBar(canvas,{onSpill} = {}) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"high-performance"});
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24,1,.1,60), rig = new THREE.Group(), spinner = new THREE.Group();
  scene.add(rig); rig.add(spinner);
  // ---- Liquid: a wave grid laid over the surface, plus the bowl that a spin makes ----
  const N = 36, h = new Float32Array(N*N), hv = new Float32Array(N*N), inside = new Uint8Array(N*N);
  for (let j=0;j<N;j++) for (let i=0;i<N;i++) inside[j*N+i] = hypot(i-(N-1)/2,j-(N-1)/2) < N/2-.6 ? 1 : 0;
  let shape = shapes.rocks, drink = null, mound = 0, level = 0, want = 0, R = 1, swirl = 0, bowl = 0, slopeX = 0, slopeZ = 0, slopeVX = 0, slopeVZ = 0;
  const cell = (x,z) => [clamp((x/R*.5+.5)*(N-1),0,N-1.001),clamp((z/R*.5+.5)*(N-1),0,N-1.001)];
  function wave(x,z) { const [a,b] = cell(x,z), i = a|0, j = b|0, u = a-i, v = b-j, k = j*N+i; return (h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+N]*(1-u)+h[k+N+1]*u)*v; }
  const surface = (x,z) => clamp(level+wave(x,z)+slopeX*x+slopeZ*z+bowl*(x*x+z*z-R*R/2)+mound*(.5-(x*x+z*z)/(R*R)),shape.low+.03,shape.high+.08);
  function push(x,z,amount,reach = .22) { const [a,b] = cell(x,z), w = reach/R*N/2, q = Math.ceil(w*2); let sum = 0, n = 0; for (let j=max(0,(b|0)-q);j<=min(N-1,(b|0)+q);j++) for (let i=max(0,(a|0)-q);i<=min(N-1,(a|0)+q);i++) if (inside[j*N+i]) { const f = exp(-((i-a)**2+(j-b)**2)/(w*w))*amount; hv[j*N+i] += f; } }
  function ripple(dt) {
    const c = 34*34*dt, damp = exp(-1.25*dt); let mean = 0, n = 0;
    for (let j=0;j<N;j++) for (let i=0;i<N;i++) { const k = j*N+i; if (!inside[k]) continue; const q = h[k]; let s = 0; s += i && inside[k-1] ? h[k-1]-q : 0; s += i < N-1 && inside[k+1] ? h[k+1]-q : 0; s += j && inside[k-N] ? h[k-N]-q : 0; s += j < N-1 && inside[k+N] ? h[k+N]-q : 0; hv[k] = (hv[k]+s*c*.16)*damp; }
    for (let k=0;k<N*N;k++) if (inside[k]) { h[k] = clamp(h[k]+hv[k]*dt,-.42,.42); mean += h[k]; n++; }
    mean /= n; for (let k=0;k<N*N;k++) h[k] = inside[k] ? h[k]-mean : 0;
    for (let j=0;j<N;j++) for (let i=0;i<N;i++) { const k = j*N+i; if (inside[k]) continue; const x = i-(N-1)/2, y = j-(N-1)/2, d = hypot(x,y), f = (N/2-1.1)/d; h[k] = h[Math.round(y*f+(N-1)/2)*N+Math.round(x*f+(N-1)/2)]; }
  }
  // A ring-by-ring skin from one height to another, optionally capped with the moving surface.
  const COL = 56, SIDE = 9, CAP = 11;
  function skin() {
    const rows = SIDE+CAP, g = new THREE.BufferGeometry(), index = [];
    for (let i=0;i<rows-1;i++) if (i !== SIDE-1) for (let j=0;j<COL;j++) { const a = i*(COL+1)+j, b = a+COL+1; index.push(a,a+1,b,b,a+1,b+1); }
    g.setIndex(index); g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(rows*(COL+1)*3),3)); g.setAttribute("normal",new THREE.BufferAttribute(new Float32Array(rows*(COL+1)*3),3));
    const mark = new Float32Array(rows*(COL+1)); mark.fill(1,SIDE*(COL+1)); g.setAttribute("mark",new THREE.BufferAttribute(mark,1)); g.boundingSphere = new THREE.Sphere(V(0,1.5,0),5); return g;
  }
  const ring = [...Array(COL+1)].map((_,j) => [cos(j/COL*2*PI),-sin(j/COL*2*PI)]);
  function fit(g,from,to) {
    const p = g.attributes.position.array, n = g.attributes.normal.array; let q = 0;
    const e = R/COL*3;
    for (let i=0;i<SIDE;i++) for (const [c,s] of ring) { const t = i/(SIDE-1), rr = shape.r(level)*.985, a = from(c*rr,s*rr), b = to(c*rr,s*rr), y = a+(b-a)*t, r = shape.r(y)*.985; p[q] = c*r; p[q+1] = y; p[q+2] = s*r; n[q] = c; n[q+1] = -(shape.r(y+.05)-shape.r(y-.05))*8; n[q+2] = s; const l = hypot(n[q],n[q+1],n[q+2]); n[q] /= l; n[q+1] /= l; n[q+2] /= l; q += 3; }
    for (let i=0;i<CAP;i++) for (const [c,s] of ring) { const u = 1-i/(CAP-1), r0 = shape.r(to(c*R,s*R))*.985*u, x = c*r0, z = s*r0, edge = .03*max(0,(u-.82)/.18)**2, y = to(x,z); p[q] = x; p[q+1] = y+(i ? 0 : 0)+edge*0; p[q+2] = z; const dx = to(x+e,z)-to(x-e,z), dz = to(x,z+e)-to(x,z-e); let a = -dx, b = 2*e, d = -dz; const l = hypot(a,b,d); n[q] = a/l; n[q+1] = b/l; n[q+2] = d/l; q += 3; }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  const liquidM = material("liquid"), foamM = material("foam"), iceM = material("ice"), liquid = new THREE.Mesh(skin(),liquidM), foam = new THREE.Mesh(skin(),foamM);
  liquid.renderOrder = 3; foam.renderOrder = 2; rig.add(liquid,foam);
  // ---- Glass ----
  const steel = material("solid","#c3ccd6","#4f5966",{gloss:.8}), dark = material("solid","#4a4f5c","#1c1f28",{gloss:.8});
  function fittings(group,s) {
    if (s.handle) {
      const y = s.tall, r = s.out.at(-1)[0], c = new THREE.CatmullRomCurve3([V(r-.03,y*.86,0),V(r+.4,y*.88,0),V(r+.56,y*.68,0),V(r+.48,y*.42,0),V(r+.12,y*.24,0),V(r+.05,y*.23,0)]);
      const h = new THREE.Mesh(new THREE.TubeGeometry(c,40,.1,14),material("glass","#fff","#fff",{front:2.2})); h.renderOrder = 5; group.add(h);
    }
    if (s.motor) group.add(part(new THREE.LatheGeometry([[0,0],[1.05,0],[1.1,.05],[1.02,.52],[.92,.62],[0,.62]].map(([x,y]) => new THREE.Vector2(x,y)),48),dark),part(new THREE.CylinderGeometry(.13,.13,.08,28).rotateX(PI/2).translate(0,.3,1.05),steel));
    if (s.lid) {
      const t = s.tall, r = s.out.at(-1)[0]+.05, lid = part(new THREE.LatheGeometry([[r,t-.22],[r+.03,t-.18],[r+.02,t+.05],[r*.86,t+.3],[r*.5,t+.5],[r*.42,t+.56],[r*.44,t+.86],[r*.34,t+.94],[0,t+.95]].map(([x,y]) => new THREE.Vector2(x,y)),56),steel);
      lid.visible = false; group.userData.lid = lid; group.add(lid);
    }
  }
  // Measuring marks, printed on opposite sides of the glass.
  function scale(group,s,{holds,every,label}) {
    if (group.userData.marks) return; group.userData.marks = true;
    const c = document.createElement("canvas"), g = c.getContext("2d"), y0 = s.low, y1 = s.high; c.width = 384; c.height = 1024; g.fillStyle = "#fff"; g.font = "700 62px 'Segoe UI',-apple-system,sans-serif"; g.textBaseline = "middle";
    for (let ml=every/2;ml<holds*.93;ml+=every/2) { const y = 1024*(1-(s.level(ml/holds)-y0)/(y1-y0)), whole = Math.round(ml/every)*every === ml; g.fillRect(20,y-4,whole ? 110 : 56,8); if (whole) g.fillText(label(ml),146,y); }
    const map = new THREE.CanvasTexture(c); map.anisotropy = 4; map.colorSpace = THREE.SRGBColorSpace;
    const at = y => { for (let i=1;i<s.out.length;i++) { const [a,b] = s.out[i-1],[q,d] = s.out[i]; if (y <= d && d > b) return a+(q-a)*(y-b)/(d-b); } return s.out.at(-1)[0]; }, span = .95;
    for (const turn of [0,PI]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(at(y1)+.015,at(y0)+.015,y1-y0,24,1,true,turn-span/2,span).translate(0,(y0+y1)/2,0),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.95})); m.renderOrder = 7; group.add(m); }
  }
  const shells = {}, saltM = material("solid","#ffffff","#dfe6ee",{gloss:.6});
  for (const [id,s] of Object.entries(shapes)) {
    const [r,y] = s.out.at(-1), [r2] = s.in.at(-1), pts = [...s.out,[r-.01,y+.035],[(r+r2)/2,y+.05],[r2+.01,y+.035],...[...s.in].reverse()].map(([a,b]) => new THREE.Vector2(a,b));
    const g = new THREE.LatheGeometry(pts,72);
    if (s.spout) { const p = g.attributes.position; for (let i=0;i<p.count;i++) { const x = p.getX(i), z = p.getZ(i), q = hypot(x,z), k = max(0,p.getY(i)/s.tall-.8)/.2, f = 1+k*k*exp(-((Math.atan2(z,-x)/.3)**2))*s.spout/max(q,.1); if (q > .5) p.setXYZ(i,x*f,p.getY(i)+(f-1)*.12,z*f); } g.computeVertexNormals(); }
    const o = {cuts:s.cuts ?? 0,cutTop:s.cutTop ?? 0}, a = new THREE.Mesh(g,material("glass","#fff","#fff",{...o,side:THREE.BackSide,front:.35})), b = new THREE.Mesh(g,material("glass","#fff","#fff",o)); a.renderOrder = 1; b.renderOrder = 5;
    shells[id] = new THREE.Group(); shells[id].add(a,b); fittings(shells[id],s);
    const salt = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),saltM,260), m = new THREE.Object3D();
    for (let i=0;i<260;i++) { const t = i*2.39996, q = r+.03+(random()-.6)*.09; m.position.set(cos(t)*q,y+.05-random()**2*.22,sin(t)*q); m.rotation.set(random()*3,random()*3,0); m.scale.setScalar(.025+random()*.035); m.updateMatrix(); salt.setMatrixAt(i,m.matrix); }
    salt.renderOrder = 6; salt.frustumCulled = false; shells[id].userData.salt = salt; shells[id].add(salt); shells[id].visible = false; spinner.add(shells[id]);
  }
  // ---- Fizz, splashes and glints ----
  const ball = new THREE.SphereGeometry(1,10,8), matrix = new THREE.Matrix4(), unit = V(1,1,1), q0 = new THREE.Quaternion();
  const fizz = new THREE.InstancedMesh(ball,new THREE.MeshBasicMaterial({color:"#fff",transparent:true,opacity:.75}),80), bubble = [...Array(80)].map(() => ({a:random()*7,u:random(),r:random(),s:.5+random(),v:.25+random()*.5})); fizz.frustumCulled = false; fizz.renderOrder = 4; rig.add(fizz);
  const dropM = material("solid","#fff","#fff",{gloss:1}), drops = new THREE.InstancedMesh(ball,dropM,140), flying = [...Array(140)].map(() => ({life:0,p:V(),v:V(),s:0})); drops.frustumCulled = false; scene.add(drops); let nextDrop = 0;
  const star = new THREE.BufferGeometry(); { const p = [], n = 4; for (let i=0;i<n*2;i++) { const a = i*PI/n, b = (i+1)*PI/n, ra = i%2 ? .09 : 1, rb = i%2 ? 1 : .09; p.push(0,0,0,cos(a)*ra,sin(a)*ra,0,cos(b)*rb,sin(b)*rb,0); } star.setAttribute("position",new THREE.Float32BufferAttribute(p,3)); }
  const glints = [...Array(9)].map((_,i) => { const m = new THREE.Mesh(star,new THREE.MeshBasicMaterial({color:"#fff",transparent:true,depthTest:false,side:THREE.DoubleSide})); m.renderOrder = 9; m.userData = {a:i*2.4,u:(i*.37)%1,k:i}; rig.add(m); return m; });
  const shade = new THREE.Mesh(new THREE.CircleGeometry(1,48),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{color:{value:new THREE.Color()},look},vertexShader:"varying vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",fragmentShader:"varying vec2 q; uniform vec3 color; uniform float look; void main() { float d = length(q); float a = look > .5 && look < 1.5 ? step(d,.62)*.28 : smoothstep(1.,.2,d)*(look < .5 ? .42 : .5); gl_FragColor = vec4(look > 1.5 ? color*1.1 : color*.18,a);\n#include <colorspace_fragment>\n }"})); shade.rotation.x = -PI/2; shade.position.y = -.02; shade.renderOrder = -5; scene.add(shade);

  const stream = new THREE.Mesh(new THREE.CylinderGeometry(.05,.035,1,12).translate(0,.5,0),dropM); stream.visible = false; rig.add(stream);
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1,56),new THREE.MeshBasicMaterial({transparent:true,opacity:.75,depthWrite:false})); puddle.scale.setScalar(.001); puddle.rotation.x = -PI/2; puddle.position.y = -.015; puddle.renderOrder = -4; scene.add(puddle);

  // ---- Things in the drink ----
  let bodies = [];
  function add(kind,high = true) {
    if (bodies.filter(b => b.kind === kind).length >= (kind === "ice" ? drink.ice+7 : 3)) { const old = bodies.find(b => b.kind === kind); rig.remove(old.view); bodies.splice(bodies.indexOf(old),1); }
    const b = {kind,...fruits[kind]()}; if (b.ice) b.view.material = iceM;
    { const k = shape.mini*(b.ice ? min(1,shape.r(level < shape.low+.3 ? want : level)/1.1) : 1); b.view.scale.setScalar(k); b.size *= k; b.wide *= k; b.drop *= k; }
    const wide = max(.02,shape.r(level)-b.wide), a = random()*7, r = wide*.7*random(); b.p = V(cos(a)*r,high ? shape.high+1.6+random()*.5 : level,sin(a)*r+(kind === "orange" || kind === "lime" ? wide*.4 : 0)); b.v = V(0,high ? -2 : 0,0); b.turn = random()*(b.ice ? 6 : .8)-.4; b.w = 0; b.lean = V(b.ice ? random() : 0,0,b.ice ? random() : 0); b.wet = !high; b.age = 0; rig.add(b.view); bodies.push(b); return b;
  }
  function spray(x,y,z,vx,vy,vz,size) { const d = flying[nextDrop++%flying.length]; d.life = 1.6; d.over = y > shape.high; d.s = size; d.p.set(slide+x,y,z); d.v.set(vx,vy,vz); }
  function splash(x,z,power) {
    push(x,z,-power*2.4,.3); const y = surface(x,z);
    for (let i=0;i<min(16,4+power*7);i++) { const d = flying[nextDrop++%flying.length], a = random()*2*PI, s = .5+random()*power*.9; d.life = 1.4; d.over = false; d.s = .03+random()*.05; d.p.set(rig.position.x+x+cos(a)*.15,y+.05,z+sin(a)*.15); d.v.set(cos(a)*s*.55,1.8+random()*power*2.3,sin(a)*s*.55); }
  }
  let yaw = .5, spin = 0, pitch = .24, pitchTo = .24, held = false, still = false, squash = 0, squashV = 0, lean = 0, leanV = 0, tilt = 0, tiltMax = .3, slide = 0, serving = 0, lost = 0, told = 0, shaking = -1, swap = null, lastSpin = 0;
  const tones = {liquid:[new THREE.Color(),new THREE.Color()],foam:[new THREE.Color(),new THREE.Color()]}, white = new THREE.Color("#fff");
  function dress(now) {
    const {color,deep,foam:head,slush} = drink, [a,b] = tones.liquid, [c,d] = tones.foam;
    a.set(color); b.set(deep); c.set(slush ? color : head ?? "#fff"); if (slush) c.lerp(white,.45); d.copy(c).lerp(a,slush ? .75 : .42);
    want = shape.level(clamp(drink.share,.004,1)); mound = slush ? .34 : 0;
    tiltMax = clamp(Math.atan((shape.high-want)/shape.r(want))*.95+.05,.12,.42);
    foam.visible = !!(head || slush) && drink.share > .02; liquid.visible = drink.share > .02;
    for (const [k,s] of Object.entries(shells)) { s.visible = shapes[k] === shape; s.userData.salt.visible = !!drink.salt; if (s.visible && drink.marks) scale(s,shape,drink.marks); }
    tint(now ? 1 : 0);
  }
  function tint(k) {
    const {color,deep} = liquidM.uniforms;
    color.value.lerp(tones.liquid[0],k); deep.value.lerp(tones.liquid[1],k); iceM.uniforms.color.value.copy(color.value); shade.material.uniforms.color.value.copy(color.value);
    foamM.uniforms.color.value.lerp(tones.foam[0],k); foamM.uniforms.deep.value.lerp(tones.foam[1],k);
    dropM.uniforms.color.value.copy(foam.visible ? foamM.uniforms.color.value : color.value); dropM.uniforms.deep.value.copy(deep.value);
  }
  // Anything dropped in beyond the recipe pushes the drink up. Past the rim it runs over, and what's left settles level.
  const bulk = b => (b.ice ? 1.7*(2*.4*b.size/.44)**3 : b.size**2)*.95/shape.volume;
  function fillUp(dt) {
    let share = drink.share; const spare = {ice:drink.ice}; for (const k of drink.garnish) spare[k] = (spare[k] ?? 0)+1;
    for (const b of bodies) if (spare[b.kind] > 0) spare[b.kind]--; else if (b.wet) share += bulk(b);
    const over = share-lost-1; let top = clamp(share-lost,.004,1);
    want = shape.level(top);
    if (over > .002) {
      want = shape.high+.07;
      if (level > shape.high-.02) {
        const out = min(over,dt*max(.05,over*1.6)); lost += out; told += out;
        for (let i=0;i<2;i++) if (random() < .3+over*2) { const a = random()*2*PI, e = shape.out.at(-1)[0]+.03; spray(cos(a)*e,shape.high+.03,sin(a)*e,cos(a)*.7,.25+random()*.7,sin(a)*.7,.035+random()*.05); }
      }
    } else if (told > .004) { onSpill?.(told); told = 0; }
  }
  const drop = b => { rig.remove(b.view); bodies.splice(bodies.indexOf(b),1); };
  function pourIn(next) {
    drink = next; shape = shapes[drink.glass]; serving++; lost = told = 0; flying.forEach(d => d.life = 0); h.fill(0); hv.fill(0); [...bodies].forEach(drop); dress(true);
    level = still ? want : shape.low+.08;
    for (let i=0;i<drink.ice;i++) add("ice",false).p.y = shape.low+.5+i*.5;
    garnish(drink.garnish);
    if (still) for (let i=0;i<400;i++) step(1/90);
  }
  function garnish(kinds) { const mine = serving; kinds.forEach((kind,i) => still ? add(kind,false) : setTimeout(() => mine === serving && drink.garnish.includes(kind) && add(kind),650+i*350)); }
  // Same glass, different mix: change only what changed.
  function amend(next) {
    const before = drink; drink = next; if (next.share < before.share) lost = 0; dress(); if (still) { tint(1); level = want; }
    for (const b of [...bodies]) if (b.kind !== "ice" && !next.garnish.includes(b.kind)) drop(b);
    garnish(next.garnish.filter(k => !before.garnish.includes(k)));
    if (!next.ice && before.ice) [...bodies].filter(b => b.kind === "ice").forEach(drop); else for (let i=before.ice;i<next.ice;i++) add("ice");
  }
  function step(dt) {
    fillUp(dt);
    R = shape.r(level); level += (want-level)*(1-exp(-dt*3.4)); tint(1-exp(-dt*5));
    swirl += (spin-swirl)*(1-exp(-dt*5)); const bowlTo = clamp(swirl*swirl*.011,0,.42/(R*R)); bowl += (bowlTo-bowl)*(1-exp(-dt*3));
    const rest = -Math.tan(lean); slopeVX += (-46*(slopeX-rest)-1.5*slopeVX-leanV*.8)*dt; slopeX = clamp(slopeX+slopeVX*dt,-.55,.55); slopeVZ += (-46*slopeZ-1.5*slopeVZ)*dt; slopeZ = clamp(slopeZ+slopeVZ*dt,-.3,.3);
    ripple(dt);
    for (const b of bodies) {
      b.age += dt; const y = surface(b.p.x,b.p.z), deep = clamp((y-(b.p.y-b.size*(b.flat ? .45 : 1)))/(b.size*(b.flat ? .9 : 2)),0,1), was = b.v.y;
      b.v.y += (-13+13*deep/b.float)*dt; const drag = exp(-dt*(deep*4.2+.1)); b.v.y *= exp(-dt*(deep*3.4+.05));
      if (deep) { const sx = b.p.z*swirl, sz = -b.p.x*swirl; b.v.x = sx+(b.v.x-sx)*drag; b.v.z = sz+(b.v.z-sz)*drag; const e = .12; b.v.x -= ((surface(b.p.x+e,b.p.z)-surface(b.p.x-e,b.p.z))/(2*e)-rest)*11*dt; b.v.z -= (surface(b.p.x,b.p.z+e)-surface(b.p.x,b.p.z-e))/(2*e)*11*dt; push(b.p.x,b.p.z,b.v.y*deep*dt*4.5,b.size*.55); }
      if (!b.wet && deep > .05) { b.wet = true; splash(b.p.x,b.p.z,min(1.9,abs(was)*.26)); b.v.y *= .62; squashV -= .5; }
      b.p.addScaledVector(b.v,dt);
      const room = max(.02,shape.r(clamp(b.p.y,shape.low,shape.high))-b.wide), d = hypot(b.p.x,b.p.z);
      if (d > room) { const nx = b.p.x/d, nz = b.p.z/d, out = b.v.x*nx+b.v.z*nz; b.p.x = nx*room; b.p.z = nz*room; if (out > 0) { b.v.x -= nx*out*1.35; b.v.z -= nz*out*1.35; } }
      const floor = shape.low+b.size*(b.flat ? .7 : .95); if (b.p.y < floor) { b.p.y = floor; if (b.v.y < 0) b.v.y *= -.25; }
      b.w += (swirl*.9-b.w)*(1-exp(-dt*(deep*3+.2))); b.turn += b.w*dt;
      const e = .2, tx = (surface(b.p.x,b.p.z+e)-surface(b.p.x,b.p.z-e))/(2*e), tz = -(surface(b.p.x+e,b.p.z)-surface(b.p.x-e,b.p.z))/(2*e); b.lean.x += ((deep ? tx : 0)+(b.ice ? .3 : 0)-b.lean.x)*(1-exp(-dt*5)); b.lean.z += ((deep ? tz : 0)+(b.ice ? .22 : 0)-b.lean.z)*(1-exp(-dt*5));
    }
    for (let i=0;i<bodies.length;i++) for (let j=i+1;j<bodies.length;j++) { const a = bodies[i], b = bodies[j], dx = b.p.x-a.p.x, dy = b.p.y-a.p.y, dz = b.p.z-a.p.z, d = hypot(dx,dy,dz) || .01, gap = (a.size+b.size)*.93-d; if (gap > 0) { const k = gap/d*.5*min(1,dt*22); a.p.x -= dx*k; a.p.y -= dy*k; a.p.z -= dz*k; b.p.x += dx*k; b.p.y += dy*k; b.p.z += dz*k; const f = gap*9*dt/d; a.v.x -= dx*f; a.v.y -= dy*f; a.v.z -= dz*f; b.v.x += dx*f; b.v.y += dy*f; b.v.z += dz*f; } }
  }
  const box = {w:1,h:1,x:.5,y:.5,bw:1,bh:1}, boxTo = {};
  function draw(dt) {
    const thick = drink.slush ? max(.05,level-shape.low-.05) : drink.foam ? min(.19,(level-shape.low)*.3) : 0, bottom = () => shape.low+.02;
    fit(liquid.geometry,bottom,thick ? (x,z) => max(shape.low+.03,surface(x,z)-thick) : surface); if (thick) fit(foam.geometry,(x,z) => max(shape.low+.02,surface(x,z)-thick-.01),surface);
    liquidM.uniforms.low.value = shape.low; liquidM.uniforms.top.value = iceM.uniforms.top.value = level;
    for (const b of bodies) { b.view.position.copy(b.p); b.view.position.y -= b.flat ? 0 : 0; b.view.rotation.set(b.lean.x,b.turn,b.lean.z,"YXZ"); if (b.flat) b.view.position.y += b.drop; }
    const n = drink.fizz ?? 10; for (let i=0;i<80;i++) { const b = bubble[i]; b.u += dt*b.v; if (b.u > 1) { b.u = 0; b.a = random()*7; b.r = random(); } const t = surface(0,0)-thick-.03, y = shape.low+.06+(t-shape.low-.06)*b.u, r = shape.r(y)*.93*sqrt(b.r), a = b.a+yaw*.9+sin(time.value*3+i)*.06, s = i < n && drink.share > .02 ? .013+.02*b.s*(.4+b.u) : 0; matrix.compose(V(cos(a)*r,y,-sin(a)*r),q0,unit.setScalar(s)); fizz.setMatrixAt(i,matrix); } fizz.instanceMatrix.needsUpdate = true;
    flying.forEach((d,i) => { if (d.life > 0) { d.life -= dt; d.v.y -= 11*dt; d.p.addScaledVector(d.v,dt); const x = d.p.x-rig.position.x; if (d.v.y < 0 && hypot(x,d.p.z) < R && d.p.y < surface(x,d.p.z)) { d.life = 0; push(x,d.p.z,-.5,.12); } if (d.p.y < 0) d.life = 0; if (!d.over && d.life > 0) { const e = hypot(x,d.p.z), most = shape.r(min(d.p.y,shape.high))-d.s; if (e > most) { d.p.x = rig.position.x+x*most/e; d.p.z *= most/e; d.v.x *= -.3; d.v.z *= -.3; } if (d.v.y > 0) d.v.y = min(d.v.y,sqrt(22*max(0,shape.high+.1-d.p.y))); } } matrix.compose(d.p,q0,unit.setScalar(d.life > 0 ? d.s : 0)); drops.setMatrixAt(i,matrix); }); drops.instanceMatrix.needsUpdate = true;
    const pouring = !still && !swap && want-level > .05 && lost === 0 && drink.share > .02; stream.visible = pouring;
    if (pouring) { const y = surface(.15,.1); stream.position.set(.15,y,.1); stream.scale.set(1,shape.high+3-y,1); push(.15,.1,-dt*9,.2); }
    { const to = lost > .003 ? shape.out[1][0]*(1.05+min(.5,lost*1.4)) : 0, q = puddle.scale.x+(to-puddle.scale.x)*(1-exp(-dt*3)); puddle.scale.set(max(.001,q),max(.001,q*.94),1); puddle.visible = q > .05; puddle.position.x = slide; puddle.material.color.copy(dropM.uniforms.color.value); }
    spinner.rotation.y = yaw; rig.rotation.z = lean; { const m = shape.tall*.5; rig.position.set(slide+sin(lean)*m,m*(1-cos(lean))+abs(lean)*.25,0); } rig.updateMatrixWorld(); rig.scale.set(1-squash*.5,1+squash,1-squash*.5);
    for (const m of glints) { const {a,u,k} = m.userData, y = k < 4 ? shape.high+.03 : shape.low*.3+(shape.high-.2)*u, r = k < 4 ? shape.out.at(-1)[0] : shape.r(max(shape.low,y))+.09, t = a+yaw, f = max(0,sin(t*2+k)*cos(t-.6))**7*(.7+.3*sin(time.value*9+k)); m.position.set(sin(t)*r,y,cos(t)*r); m.quaternion.copy(rig.quaternion).invert().multiply(camera.quaternion); m.scale.setScalar(max(.0001,f*(k < 4 ? .34 : .22))*(cos(t) > -.2 ? 1 : 0)); }
    // One camera for every drink: the same ground line and the same scale, whatever is being shown.
    const T = Math.tan(camera.fov*PI/360), rim = 1.45, base = 1.1, tall = 3.05;
    const up = tall/2*cos(pitch)+rim*sin(pitch)+.12, down = tall/2*cos(pitch)+base*sin(pitch)+.12, half = (up+down)/2;
    const far = max(half/T/box.bh*box.h,(max(1.72,shape.wide)+.15)/T/(box.bw/box.h))*1.02+1;
    { const lid = shells[drink.glass].userData.lid; if (lid) { const on = shaking > -.25; lid.visible = on; lid.position.y = shaking > 0 ? max(0,(shaking-1.45)*7) : -shaking*9; } }
    shade.scale.set((shape.out[1][0]+.25)*1.5,(shape.out[1][0]+.25)*1.5,1); shade.position.x = slide;
    camera.aspect = box.w/box.h; const mid = tall/2, off = (up-down)/2, cy = mid+off*cos(pitch), cz = -off*sin(pitch); camera.position.set(0,cy+sin(pitch)*far,cz+cos(pitch)*far); camera.lookAt(0,cy,cz); camera.setViewOffset(box.w,box.h,(.5-box.x)*box.w,(.5-box.y)*box.h,box.w,box.h);
    renderer.render(scene,camera);
  }
  let last = 0, pace = .016, since = 0, before = 0, settled = false, ratio = 1;
  function frame(t) {
    requestAnimationFrame(frame); if (!drink || document.hidden) { last = t; return; }
    const raw = (t-(last || t))/1000, dt = clamp(raw,0,.04); last = t; time.value += dt; { const k = still ? 1 : 1-exp(-dt*9); for (const n in boxTo) box[n] += (boxTo[n]-box[n])*k; }
    // Trade sharpness for speed only if that really helps. A phone that caps its frame rate to save power stays sharp.
    pace += (min(raw,.1)-pace)*.05; since += raw;
    if (since > 2 && !settled) {
      const set = r => { ratio = r; renderer.setPixelRatio(r); renderer.setSize(box.w,box.h,false); since = 0; };
      if (before) { settled = pace > before*.85; if (settled) set(ratio+.5); before = 0; }
      else if (pace > .024 && ratio >= 2) { before = pace; set(ratio-.5); }
    }
    if (!held) { spin += ((still ? 0 : .35)*sign(spin || 1)-spin)*(1-exp(-dt*1.1)); pitch += (pitchTo-pitch)*(1-exp(-dt*3)); yaw += spin*dt; }
    if (shaking > -.3) shaking -= dt; if (shaking > 0 && shaking < 1.45) { leanV += sin(time.value*34)*42*dt; squashV += sin(time.value*41)*20*dt; if (random() < .3) push((random()-.5)*R,(random()-.5)*R,(random()-.5)*2.5,.25); }
    leanV += (-120*(lean-tilt)-9*leanV+(spin-lastSpin)*.5)*dt; lean = clamp(lean+leanV*dt,-tiltMax,tiltMax); lastSpin = spin;
    squashV += (-260*squash-11*squashV)*dt; squash = clamp(squash+squashV*dt,-.14,.14);
    if (swap) { swap.t += dt; const u = swap.t/.32; if (!swap.done && u >= 1) { swap.done = true; pourIn(swap.next); spin = 9*swap.way; } const x = swap.done ? max(0,2-u)**3*swap.way : -(min(1,u)**3)*swap.way; slide = x*5; if (u > 2) { swap = null; slide = 0; } }
    const parts = dt > .02 ? 3 : 2; for (let i=0;i<parts;i++) step(dt/parts);
    draw(dt);
  }
  requestAnimationFrame(frame);
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  return {
    // way: 0 changes the drink in place, 1 or -1 slides a new one in from the right or left.
    setDrink(next,way = 0) {
      if (!drink || (still && way)) { swap = null; slide = 0; pourIn(next); }
      else if (swap && !swap.done) swap.next = next;
      else if (way || shapes[next.glass] !== shape) swap = {next,way:way || 1,t:0,done:false};
      else amend(next);
    },
    act(kind) { if (still) return; if (kind === "shake") shaking = 1.7; else spin = kind === "blend" ? 18 : 9; },
    add,setLook(n) { look.value = n; },
    // Where the glass should sit, as a rectangle in page pixels. It glides there.
    setView(w,hh,b,r) {
      const fresh = box.w === 1, at = {x:(b.left+b.width/2)/w,y:(b.top+b.height/2)/hh,bw:b.width,bh:b.height};
      Object.assign(boxTo,at); if (fresh) Object.assign(box,at);
      if (w === box.w && hh === box.h) return;
      Object.assign(box,{w,h:hh}); ratio = r; for (const m of made) { m.defines.PITCH = (6*r).toFixed(1); m.needsUpdate = true; }
      renderer.setPixelRatio(r); renderer.setSize(w,hh,false);
    },
    hold(on) { held = on; tilt = 0; if (on) spin = 0; }, drag(dx,dy,v,side) { tilt = still ? 0 : -tiltMax*Math.tanh(side/150); yaw += dx; spin = clamp(v,-16,16); pitch = clamp(pitch+dy,-.02,1.25); pitchTo = clamp(pitch,.1,1.05); slopeVX -= dx*2.4; slopeVZ += dy*3; }, release(v) { spin = clamp(v,-22,22); },
    poke(x,y) { point.set(x/box.w*2-1,1-y/box.h*2); ray.setFromCamera(point,camera); const o = ray.ray, t = (level-o.origin.y)/o.direction.y, px = clamp(o.origin.x+o.direction.x*t,-R*.7,R*.7), pz = clamp(o.origin.z+o.direction.z*t,-R*.7,R*.7); splash(px,pz,1.15); squashV -= 1.5; for (const b of bodies) if (b.wet) { b.v.y -= 1.2+random(); b.v.x += (b.p.x-px)*1.5; b.v.z += (b.p.z-pz)*1.5; } },
    setStill(on) { still = on; }, state:() => ({yaw,spin,lean:+lean.toFixed(3),slope:+slopeX.toFixed(3),glass:drink.glass,lost:+lost.toFixed(3),high:shape.high,pitch,level,bodies:bodies.map(b => [b.kind,+b.p.y.toFixed(2),+hypot(b.p.x,b.p.z).toFixed(2)]),wave:max(...h),finite:h.every(Number.isFinite) && bodies.every(b => Number.isFinite(b.p.x+b.p.y+b.p.z)),ratio})
  };
}
