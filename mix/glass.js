// The rendered drink: a glass, its liquid, ice and garnish, in a small photo studio.
// It knows nothing about recipes. The page tells it what to show through setDrink().
import * as THREE from "./vendor/three.module.min.js";

const {PI,sin,cos,min,max,abs,hypot,exp,random} = Math;
const clamp = (v,a,b) => min(b,max(a,v));

// ---- Profiles: [radius, height] pairs, outside going up and inside from the bottom up ----
const curve = (points,n = 30) => new THREE.CatmullRomCurve3(points.map(([r,y]) => new THREE.Vector3(r,y,0)),false,"centripetal")
  .getSpacedPoints(n).map(p => [max(0,p.x),p.y]);
const foot = (top,wide = .9) => [[0,0],[wide-.02,0],[wide,.025],[wide-.02,.05],...curve([[wide-.06,.06],[.45,.1],[.16,.2],[.075,.42],[.062,top*.6],[.075,top-.12],[.13,top]],26)];
const shapes = {
  coupe:{out:[...foot(1.5),...curve([[.2,1.53],[.72,1.68],[1.17,1.95],[1.38,2.25],[1.44,2.56]],26)],
    in:curve([[0,1.6],[.5,1.67],[1,1.9],[1.29,2.2],[1.385,2.5],[1.4,2.56]],30)},
  martini:{out:[...foot(1.5),[.17,1.53],[1.62,2.98]],in:[[0,1.6],[.05,1.62],[1.57,2.98]]},
  rocks:{out:[[0,0],[.98,0],[1.05,.03],[1.08,.09],[1.27,2.4]],in:[[0,.34],[.92,.34],[1,.38],[1.03,.46],[1.2,2.4]],cut:18},
  highball:{out:[[0,0],[.74,0],[.8,.03],[.82,.09],[.92,3.3]],in:[[0,.3],[.68,.3],[.74,.34],[.765,.42],[.86,3.3]],cut:14},
  margarita:{out:[...foot(1.3),...curve([[.2,1.32],[.6,1.42],[.76,1.7],[.8,1.94],[.98,2.06],[1.34,2.2],[1.55,2.46],[1.6,2.72]],30)],
    in:curve([[0,1.4],[.45,1.44],[.68,1.66],[.74,1.94],[.92,2.1],[1.29,2.25],[1.5,2.5],[1.56,2.72]],32)}
};
export const outline = id => shapes[id].out;

const STEPS = 90;
for (const shape of Object.values(shapes)) {
  const {in:inner} = shape;
  shape.low = inner[0][1]; shape.high = inner.at(-1)[1];
  shape.radius = y => {
    for (let i=1;i<inner.length;i++) {
      const [r0,y0] = inner[i-1], [r1,y1] = inner[i];
      if (y <= y1 && y1 > y0) return r0+(r1-r0)*clamp((y-y0)/(y1-y0),0,1);
    }
    return inner.at(-1)[0];
  };
  // Running volume, so a pour raises a narrow glass faster than a wide one.
  const fill = [0], tall = shape.high-shape.low;
  for (let i=1;i<=STEPS;i++) fill[i] = fill[i-1]+shape.radius(shape.low+tall*(i-.5)/STEPS)**2;
  shape.level = share => {
    let i = 1;
    while (i < STEPS && fill[i]/fill[STEPS] < share) i++;
    return shape.low+tall*(i-1+clamp((share*fill[STEPS]-fill[i-1])/(fill[i]-fill[i-1]),0,1))/STEPS;
  };
}

// ---- A lathe whose points can move every frame ----
class Lathe extends THREE.BufferGeometry {
  constructor(rows,cols = 72) {
    super();
    this.rows = rows; this.cols = cols;
    const index = [];
    for (let i=0;i<rows-1;i++) for (let j=0;j<cols;j++) {
      const a = i*(cols+1)+j, b = a+cols+1;
      index.push(a,b,a+1,b,b+1,a+1);
    }
    this.setIndex(index);
    for (const name of ["position","normal"]) this.setAttribute(name,new THREE.BufferAttribute(new Float32Array(rows*(cols+1)*3),3));
    this.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1.6,0),4);
  }
  // Points run so that the outside is on the right of the direction of travel.
  set(points,lift) {
    const {rows,cols} = this, position = this.attributes.position.array, normal = this.attributes.normal.array;
    for (let i=0,n=0;i<rows;i++) {
      const p = points[min(i,points.length-1)], a = points[max(0,min(i,points.length-1)-1)], b = points[min(i+1,points.length-1)];
      let nr = b[1]-a[1], ny = a[0]-b[0];
      const size = hypot(nr,ny) || 1; nr /= size; ny /= size;
      for (let j=0;j<=cols;j++,n+=3) {
        const t = j/cols*2*PI, c = cos(t), s = sin(t);
        position[n] = p[0]*c; position[n+2] = p[0]*s;
        position[n+1] = p[1]+(lift ? lift(p[0],p[1],c,s) : 0);
        normal[n] = nr*c; normal[n+1] = ny; normal[n+2] = nr*s;
      }
    }
    this.attributes.position.needsUpdate = this.attributes.normal.needsUpdate = true;
    return this;
  }
}
// Split sharp corners, so a flat base does not shade as if it were round.
function crisp(points) {
  const result = [];
  points.forEach((p,i) => {
    result.push(p);
    const a = points[i-1], b = points[i+1];
    if (!a || !b) return;
    const u = [p[0]-a[0],p[1]-a[1]], v = [b[0]-p[0],b[1]-p[1]], size = hypot(...u)*hypot(...v);
    if (size && (u[0]*v[0]+u[1]*v[1])/size < .6) result.push([p[0]+v[0]*.02,p[1]+v[1]*.02]);
  });
  return result;
}

// ---- Shaders. `studio` is the lighting: two tall softboxes and one overhead ----
const studio = `
  float box(float v,float a,float b,float soft) { return smoothstep(a-soft,a+soft,v)*(1.-smoothstep(b-soft,b+soft,v)); }
  float studio(vec3 r) {
    float turn = atan(r.x,r.z);
    float fade = mix(.45,1.,smoothstep(-.5,.7,r.y));
    return box(turn,-1.3,-.85,.09)*box(r.y,-.45,.8,.12)*.85*fade
      + box(turn,1.08,1.22,.05)*box(r.y,-.5,.75,.12)*.7*fade
      + box(turn,2.3,2.75,.12)*box(r.y,-.3,.6,.15)*.4
      + smoothstep(.84,.99,r.y)*.6;
  }`;
const vertex = `
  varying vec3 vPos; varying vec3 vNormalW; varying vec3 vWorld;
  void main() {
    vPos = position;
    vec4 world = modelMatrix*vec4(position,1.);
    vWorld = world.xyz;
    vNormalW = mat3(modelMatrix)*normal;
    gl_Position = projectionMatrix*viewMatrix*world;
  }`;
const fragment = (uniforms,body) => `
  varying vec3 vPos; varying vec3 vNormalW; varying vec3 vWorld;
  ${uniforms}
  ${studio}
  void main() {
    vec3 view = normalize(cameraPosition-vWorld);
    ${body}
    #include <colorspace_fragment>
  }`;
const glassMaterial = (side,uniforms) => new THREE.ShaderMaterial({
  uniforms,side,transparent:true,depthWrite:false,premultipliedAlpha:true,vertexShader:vertex,
  fragmentShader:fragment("uniform vec3 edge; uniform float cuts; uniform float cutTop;",`
    vec3 n = normalize(vNormalW)*(gl_FrontFacing ? 1. : -1.);
    if (cuts > 0. && vPos.y > .1 && vPos.y < cutTop) {
      float turn = atan(vPos.z,vPos.x), wave = sin(turn*cuts);
      vec3 side = normalize(cross(vec3(0.,1.,0.),n));
      n = normalize(n+side*wave*.24*smoothstep(cutTop,cutTop-.12,vPos.y)*smoothstep(.1,.2,vPos.y));
    }
    float facing = abs(dot(n,view)), rim = pow(1.-facing,3.2);
    float light = studio(reflect(-view,n))*(.2+.6*rim)*${side === THREE.BackSide ? ".45" : "1."};
    vec3 color = vec3(1.)*light+edge*rim*.42;
    gl_FragColor = vec4(color,clamp(light*.9+rim*.42,0.,1.));`)
});

function citrus(rind,pith,flesh,segments) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 512;
  g.translate(256,256);
  const disc = (r,color) => { g.fillStyle = color; g.beginPath(); g.arc(0,0,r,0,2*PI); g.fill(); };
  disc(256,rind); disc(238,pith);
  for (let i=0;i<segments;i++) {
    g.save();
    g.rotate(i/segments*2*PI);
    const half = PI/segments*.86, glow = g.createRadialGradient(0,0,20,0,0,220);
    glow.addColorStop(0,flesh[0]); glow.addColorStop(1,flesh[1]);
    g.fillStyle = glow; g.strokeStyle = glow; g.lineWidth = 16; g.lineJoin = "round";
    g.beginPath(); g.moveTo(34,0); g.arc(0,0,204,-half*.86,half*.86); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 3;
    for (let k=0;k<9;k++) { const a = (random()-.5)*half*1.4, r = 60+random()*110; g.beginPath(); g.moveTo(cos(a)*r,sin(a)*r); g.lineTo(cos(a)*(r+30),sin(a)*(r+30)); g.stroke(); }
    g.restore();
  }
  return texture(c);
}
function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function dotted(size,draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"),size);
  return texture(c);
}

export function createBar(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26,1,.1,60);

  // Reflections for the solid materials come from a tiny room of light panels.
  const room = new THREE.Scene();
  room.background = new THREE.Color(.16,.16,.17);
  for (const [w,h,x,y,z,power] of [[2.4,5,-5,1.5,3,7],[.8,5,5,1.5,2,6],[2,3,-3,1,-5,3],[4,4,0,6,0,3.5]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(power,power,power),side:THREE.DoubleSide}));
    panel.position.set(x,y,z); panel.lookAt(0,1,0); room.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room,.03).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight("#fff4e6",1.9);
  key.position.set(-3,5,4);
  scene.add(key);

  // ---- Backdrop: one seamless sweep of colour with a pool of light behind the glass ----
  const back = {ground:{value:new THREE.Color()},glow:{value:new THREE.Color()},at:{value:new THREE.Vector2(.5,.5)},aspect:{value:1}};
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:back,depthTest:false,depthWrite:false,
    vertexShader:"varying vec2 at2; void main() { at2 = position.xy*.5+.5; gl_Position = vec4(position.xy,1.,1.); }",
    fragmentShader:`varying vec2 at2; uniform vec3 ground; uniform vec3 glow; uniform vec2 at; uniform float aspect;
      void main() {
        vec2 d = at2-at; d.x *= aspect;
        float pool = exp(-dot(d,d)*4.5), fall = smoothstep(.95,.1,length(at2-vec2(.5,.55)));
        vec3 color = mix(ground*.72,ground,fall);
        color = mix(color,glow,pool*.55);
        color += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*1.5;
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  scene.add(backdrop);

  const blot = dotted(256,(g,n) => {
    const f = g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);
    f.addColorStop(0,"rgba(255,255,255,1)"); f.addColorStop(.35,"rgba(255,255,255,.55)"); f.addColorStop(1,"rgba(255,255,255,0)");
    g.fillStyle = f; g.fillRect(0,0,n,n);
  });
  const spill = (color,opacity,order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:blot,color,opacity,transparent:true,depthWrite:false,toneMapped:false}));
    m.rotation.x = -PI/2; m.position.y = -.01; m.renderOrder = order; return m;
  };

  // ---- The glass and what is in it ----
  const drink = new THREE.Group(), turning = new THREE.Group();
  scene.add(drink);
  drink.add(turning);
  const shadow = spill("#000000",.5,-3), caustic = spill("#ffffff",.6,-2);
  drink.add(shadow,caustic);

  const edge = {value:new THREE.Color()}, cuts = {value:0}, cutTop = {value:1};
  const wall = new Lathe(130,96);
  const behind = new THREE.Mesh(wall,glassMaterial(THREE.BackSide,{edge,cuts,cutTop})), front = new THREE.Mesh(wall,glassMaterial(THREE.FrontSide,{edge,cuts,cutTop}));
  behind.renderOrder = 4; front.renderOrder = 5;
  turning.add(behind,front);

  const liquid = new THREE.Mesh(new Lathe(40,72),new THREE.MeshPhysicalMaterial({roughness:.06,ior:1.33,transmission:1,thickness:1.6,envMapIntensity:.55,specularIntensity:.7}));
  const foam = new THREE.Mesh(new Lathe(14,72),new THREE.MeshPhysicalMaterial({roughness:.85,envMapIntensity:.6,sheen:.4}));
  const slush = new THREE.Mesh(new Lathe(26,72),new THREE.MeshPhysicalMaterial({roughness:.5,envMapIntensity:.9,clearcoat:.5,clearcoatRoughness:.4}));
  turning.add(liquid,foam,slush);

  // Clear ice, drawn solid so that the liquid can bend it: the colour of the drink inside, white at the edges.
  const under = {value:new THREE.Color()}, above = {value:new THREE.Color()}, line = {value:0};
  const iceMaterial = new THREE.ShaderMaterial({
    uniforms:{under,above,line},vertexShader:vertex,
    fragmentShader:fragment("uniform vec3 under; uniform vec3 above; uniform float line;",`
      vec3 n = normalize(vNormalW);
      float cloud = sin(vPos.x*9.+sin(vPos.y*7.)*2.)*sin(vPos.z*8.+vPos.y*5.);
      n = normalize(n+.09*vec3(sin(vPos.y*11.),cos(vPos.x*12.),sin(vPos.z*10.)));
      float rim = pow(1.-abs(dot(n,view)),2.);
      vec3 inside = mix(under,above,smoothstep(line-.05,line+.05,vWorld.y));
      vec3 color = mix(inside,vec3(1.),.27+.45*rim+.1*cloud);
      color += studio(reflect(-view,n))*.42;
      gl_FragColor = vec4(min(color,vec3(1.)),1.);`)
  });
  function block(size) {
    const g = new THREE.BoxGeometry(2,2,2,10,10,10), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), core = new THREE.Vector3();
    for (let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i);
      core.copy(v).clampScalar(-.78,.78);
      v.sub(core).normalize();
      n.setXYZ(i,v.x,v.y,v.z);
      core.addScaledVector(v,.22);
      core.multiplyScalar(size*(1+.03*sin(core.x*3+core.y*5)));
      p.setXYZ(i,core.x,core.y,core.z);
    }
    return g;
  }
  const bigIce = block(.42), smallIce = block(.33), ice = [0,1,2,3].map(() => new THREE.Mesh(bigIce,iceMaterial));
  turning.add(...ice);

  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(.018,8,6),new THREE.MeshBasicMaterial({color:"#ffffff"}),90);
  const salt = new THREE.InstancedMesh(new THREE.BoxGeometry(.034,.034,.034),new THREE.MeshStandardMaterial({color:"#ffffff",roughness:.6}),900);
  bubbles.frustumCulled = salt.frustumCulled = false;
  const pour = new THREE.Mesh(new THREE.CylinderGeometry(.045,.03,1,16),new THREE.MeshPhysicalMaterial({roughness:.1,envMapIntensity:1}));
  pour.visible = false;
  turning.add(bubbles,salt);
  drink.add(pour);

  // ---- Garnishes, built once and reused ----
  const solid = (color,roughness = .5,more = {}) => new THREE.MeshPhysicalMaterial({color,roughness,...more});
  const mesh = (geometry,material,place) => { const m = new THREE.Mesh(geometry,material); place?.(m); return m; };
  const wheel = (map,rind,size) => {
    const faces = new THREE.MeshPhysicalMaterial({map,roughness:.35,clearcoat:.6,clearcoatRoughness:.25});
    const m = mesh(new THREE.CylinderGeometry(size,size,.085,64),[solid(rind,.45),faces,faces],w => { w.rotation.x = PI/2; w.rotation.y = .4; });
    return new THREE.Group().add(m);
  };
  const leafShape = (() => {
    const g = new THREE.PlaneGeometry(.36,.72,8,14), p = g.attributes.position;
    for (let i=0;i<p.count;i++) {
      const u = p.getY(i)/.72+.5, side = p.getX(i)/.18;
      const width = .19*sin(PI*min(1,max(0,u)**.75))*(1+.06*sin(u*50));
      p.setXYZ(i,side*width,u*.66,.05*side*side+.16*u*u-.02*abs(sin(u*18))*abs(side));
    }
    g.computeVertexNormals();
    return g;
  })();
  const make = {
    orange:() => wheel(citrus("#ee7a12","#ffe3b0",["#ffb648","#f58a1c"],10),"#ee7a12",.5),
    lemon:() => wheel(citrus("#f0c419","#fff6cf",["#fff09a","#f6d743"],9),"#f0c419",.44),
    lime:() => wheel(citrus("#4e9a2c","#ecf6cf",["#d9efa0","#a5cf57"],9),"#4e9a2c",.42),
    jalapeno:() => {
      const map = dotted(256,(g,n) => {
        g.translate(n/2,n/2);
        const disc = (r,c,x = 0,y = 0) => { g.fillStyle = c; g.beginPath(); g.arc(x,y,r,0,2*PI); g.fill(); };
        disc(128,"#2f7d2a"); disc(114,"#a9d67c"); disc(80,"#dff0bd");
        for (let i=0;i<4;i++) { const a = i*PI/2+.4; disc(28,"#8fc264",cos(a)*44,sin(a)*44); }
        for (let i=0;i<9;i++) { const a = i*.7; disc(8,"#f8edc4",cos(a)*50,sin(a)*50); }
      });
      const a = wheel(map,"#2f7d2a",.27), b = wheel(map,"#2f7d2a",.23);
      b.position.set(-.26,-.2,.12); b.rotation.set(.2,.5,.3);
      return new THREE.Group().add(a,b);
    },
    cherry:() => {
      const path = new THREE.CatmullRomCurve3([[0,.18,0],[.06,.5,0],[.24,.86,.05]].map(p => new THREE.Vector3(...p)));
      return new THREE.Group().add(mesh(new THREE.SphereGeometry(.21,40,28),solid("#8f0a1c",.16,{clearcoat:1,clearcoatRoughness:.08})),
        mesh(new THREE.TubeGeometry(path,20,.014,8),solid("#5d3a1c",.7)));
    },
    beans:() => {
      const group = new THREE.Group(), dark = solid("#2c140a",.38,{clearcoat:.4});
      for (let i=0;i<3;i++) {
        const a = i/3*2*PI+.4, bean = new THREE.Group().add(
          mesh(new THREE.SphereGeometry(1,28,20),dark,m => m.scale.set(.1,.065,.165)),
          mesh(new THREE.SphereGeometry(1,16,12),solid("#120703",.9),m => { m.scale.set(.012,.02,.14); m.position.y = .053; }));
        bean.position.set(cos(a)*.17,.04,sin(a)*.17); bean.rotation.y = -a+PI/2; group.add(bean);
      }
      return group;
    },
    passion:() => {
      const map = dotted(512,(g,n) => {
        g.translate(n/2,n/2);
        const disc = (r,c,x = 0,y = 0) => { g.fillStyle = c; g.beginPath(); g.arc(x,y,r,0,2*PI); g.fill(); };
        disc(256,"#4a1838"); disc(238,"#f6e3d0"); disc(204,"#f2a51d");
        for (let i=0;i<34;i++) {
          const r = 178*Math.sqrt((i+.6)/34), a = i*2.39996, x = cos(a)*r, y = sin(a)*r;
          disc(27,"#ffc23d",x,y);
          g.save(); g.translate(x,y); g.rotate(a); g.fillStyle = "#1d1410"; g.beginPath(); g.ellipse(0,0,15,9,0,0,2*PI); g.fill(); g.restore();
          disc(4,"rgba(255,255,255,.8)",x-5,y-5);
        }
      });
      return new THREE.Group().add(
        mesh(new THREE.SphereGeometry(.42,40,20,0,2*PI,PI/2,PI/2),solid("#4a1838",.45),m => { m.scale.y = .7; m.position.y = .13; }),
        mesh(new THREE.CircleGeometry(.42,48),solid("#ffffff",.18,{map,clearcoat:1}),m => { m.rotation.x = -PI/2; m.position.y = .13; }));
    },
    mint:() => {
      const group = new THREE.Group(), green = solid("#3d9440",.55,{side:THREE.DoubleSide,clearcoat:.15}), pale = solid("#62b455",.55,{side:THREE.DoubleSide});
      for (let i=0;i<13;i++) {
        const leaf = new THREE.Group().add(mesh(leafShape,i > 8 ? pale : green)), ring = i < 5 ? 0 : i < 9 ? 1 : 2;
        leaf.children[0].rotation.x = [1.15,.75,.3][ring];
        leaf.children[0].scale.setScalar([1.05,.95,.7][ring]);
        leaf.rotation.y = i*2.4; leaf.position.y = ring*.13; group.add(leaf);
      }
      return group;
    }
  };
  const built = {};
  let garnish = null;

  // ---- What is being shown ----
  const now = {glass:null,share:0,color:new THREE.Color("#ffffff"),cloud:0,foam:0,slush:0};
  let want = {glass:"coupe",share:0,color:"#ffffff",cloud:0,foam:null,garnish:null,ice:false,salt:false,bubbles:false,slush:false};
  const wantColor = new THREE.Color(), matrix = new THREE.Matrix4(), white = new THREE.Color("#ffffff"), scratch = new THREE.Color(), room3 = new THREE.Color();
  let iceScale = 0, poured = -1, swap = null, still = false;
  let yaw = .4, tip = .25, spin = 0, slosh = 0, sloshV = 0, time = 0, dirty = true;

  function dress() {
    const shape = shapes[want.glass];
    if (now.glass !== want.glass) {
      now.glass = want.glass;
      const inner = [...shape.in].reverse(), [r,y] = shape.out.at(-1), [r2] = inner[0];
      const lip = [.25,.5,.75].map(u => [r+(r2-r)*u,y+.028*sin(PI*u)]);
      wall.set(crisp([...shape.out,...lip,...inner]));
      cuts.value = shape.cut ?? 0; cutTop.value = shape.high*.52;
      const wide = shape.out.slice(0,6).reduce((m,p) => max(m,p[0]),0);
      shadow.scale.setScalar(wide*4.2); caustic.scale.set(wide*5,wide*3.4,1);
      caustic.position.set(wide*.75,-.005,-wide*.1);
      ice.forEach(m => { m.geometry = want.glass === "highball" ? smallIce : bigIce; });
      now.share = min(now.share,want.share);
    }
    if (garnish !== want.garnish) {
      if (garnish) turning.remove(built[garnish]);
      garnish = want.garnish;
      if (garnish) turning.add(built[garnish] ??= make[garnish]());
    }
    salt.visible = want.salt;
    if (want.salt) {
      const r = shape.out.at(-1)[0]-.03;
      for (let i=0;i<salt.count;i++) {
        const a = i*2.39996, deep = (i*.618%1)**2;
        matrix.makeRotationFromEuler(new THREE.Euler(i,i*2,i*3)).setPosition(cos(a)*(r+.045*(1-deep*.3)),shape.high+.035-.16*deep,sin(a)*(r+.045*(1-deep*.3)));
        salt.setMatrixAt(i,matrix);
      }
      salt.instanceMatrix.needsUpdate = true;
    }
    wantColor.set(want.color);
    if (want.foam) foam.material.color.set(want.foam);
    dirty = true;
  }
  const ripple = (r,y,c,s) => {
    const shape = shapes[now.glass], q = clamp((y-shape.low)/(shape.high-shape.low),0,1);
    return slosh*r*c*q+(abs(slosh)*.12+.004)*sin(r*9-time*5)*q;
  };
  function shapeDrink() {
    const shape = shapes[now.glass], filled = now.share > .004, top = shape.level(max(.004,now.share));
    liquid.visible = filled && now.slush < .5;
    const gap = .985, body = [], rows = 30, foamDeep = now.foam*.17;
    for (let i=0;i<rows;i++) { const y = shape.low+.012+(top-shape.low-.012)*i/(rows-1); body.push([shape.radius(y)*gap,y]); }
    if (liquid.visible) {
      const r = body.at(-1)[0], cap = [[r-.015,top-.018],[r-.05,top-.03]];
      for (let k=1;k<=7;k++) cap.push([(r-.05)*(1-k/7),top-.03]);
      liquid.geometry.set([[0,shape.low+.012],...body,...cap],ripple);
    }
    foam.visible = filled && now.foam > .02 && !want.slush;
    if (foam.visible) {
      const base = max(shape.low+.05,top-.03), r = shape.radius(base), cap = min(shape.high-.04,base+foamDeep), r2 = shape.radius(cap)*.99;
      foam.geometry.set(crisp([[r*.985,base-.02],[r*.99,base],[r2,cap-.03],[r2-.03,cap],...[.8,.6,.4,.2,0].map(u => [r2*u,cap+.012])]),ripple);
    }
    slush.visible = filled && now.slush > .5;
    if (slush.visible) {
      const r = body.at(-1)[0], cap = [];
      for (let k=1;k<=8;k++) { const u = 1-k/8; cap.push([r*u,top+.34*(1-u*u)]); }
      slush.geometry.set([[0,shape.low+.012],...body.filter((_,i) => i%2 === 0),body.at(-1),...cap],
        (r,y,c,s) => y > top-.02 ? .035*sin(r*c*13+1)*sin(r*s*15)+.02*sin(r*c*31)*cos(r*s*27) : 0);
      slush.geometry.computeVertexNormals();
    }
    const surface = foam.visible ? min(shape.high-.04,max(shape.low+.05,top-.03)+foamDeep)+.01 : slush.visible ? top+.3 : top-.03;
    line.value = top;
    above.value.copy(room3).lerp(white,.25);

    const tall = now.glass === "highball";
    ice.forEach((m,i) => {
      m.visible = iceScale > .02 && filled && (tall || i < 3);
      if (!m.visible) return;
      const a = i*2.1+.5, size = tall ? .33 : .42, away = tall ? .24 : .5;
      const y = tall ? top-.12-i*.68 : top-.14-(i === 2 ? .72 : i*.1);
      m.position.set(cos(a)*away,max(shape.low+size*1.15,y)+.02*sin(time*1.3+i*2)+slosh*cos(a)*away,sin(a)*away);
      m.rotation.set(.3*sin(i*3+1)+.05*sin(time*.8+i),i*1.9+time*.05,.35*cos(i*2));
      m.scale.setScalar(iceScale);
    });
    bubbles.visible = want.bubbles && filled;
    if (bubbles.visible) {
      for (let i=0;i<bubbles.count;i++) {
        const u = (i*.618+time*(.16+.2*(i*.37%1)))%1, y = shape.low+.05+(top-shape.low-.1)*u, r = shape.radius(y)*(.35+.6*Math.sqrt(i*.754%1)), a = i*2.4+.1*sin(time*2+i);
        matrix.makeScale(.5+u*.8,.5+u*.8,.5+u*.8).setPosition(cos(a)*r*.96,y,sin(a)*r*.96);
        bubbles.setMatrixAt(i,matrix);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    }
    if (garnish) {
      const g = built[garnish], rim = shape.out.at(-1)[0];
      if (["orange","lemon","lime","jalapeno"].includes(garnish)) {
        const a = -.55, tucked = garnish === "orange" ? .1 : .06;
        g.position.set(cos(a)*rim,shape.high+tucked,-sin(a)*rim);
        g.rotation.set(0,a*.35,-.12);
      } else {
        const x = garnish === "cherry" ? .34 : garnish === "mint" ? .22 : 0;
        const lift = {cherry:.07,beans:.0,passion:.03,mint:.05}[garnish];
        g.position.set(x,surface+lift+slosh*x+.008*sin(time*1.4),garnish === "cherry" ? .2 : 0);
        g.rotation.set(slosh*.3,0,slosh*.8+(garnish === "cherry" ? -.3 : .06));
      }
      g.scale.setScalar(clamp(now.share*6,0.001,1));
    }
    if (poured >= 0) {
      const from = shape.high+2.4, end = top-.03, a = clamp(poured/.22,0,1), b = clamp((poured-.6)/.22,0,1);
      const y0 = from+(end-from)*a, y1 = from+(end-from)*b;
      pour.visible = a > b;
      pour.position.set(-.12,(y0+y1)/2,.1);
      pour.scale.set(1,max(.01,y1-y0),1);
    } else pour.visible = false;

    // Cloudy drinks scatter light and clear ones pass it.
    const m = liquid.material, clear = 1-now.cloud;
    m.transmission = .25+.75*clear;
    m.color.copy(white).lerp(now.color,.12+.88*now.cloud);
    m.attenuationColor.copy(now.color);
    m.attenuationDistance = .55+.5*clear;
    m.roughness = .05+.25*now.cloud;
    slush.material.color.copy(now.color).lerp(white,.35);
    under.value.copy(room3).lerp(white,.3);
    caustic.material.color.copy(now.color).lerp(white,.25);
    caustic.material.opacity = filled ? .55*(.35+.65*clear) : .12;
  }

  const view = {width:1,height:1,x:.5,y:.5,w:1,h:1,slide:0};
  function aim() {
    const tall = shapes[now.glass].high+(["mint","cherry"].includes(garnish) ? .3 : garnish ? .22 : 0), middle = tall/2;
    const wide = shapes[now.glass].out.reduce((m,p) => max(m,p[0]),0)+(["orange","lemon","lime","jalapeno"].includes(garnish) ? .34 : 0);
    const fov = camera.fov*PI/360, room = max(.05,view.h/view.height);
    // Fit the glass to its share of the screen, whichever way round that is.
    const far = max((tall/2+.34)/Math.tan(fov)/room,(wide+.2)/Math.tan(fov)/(view.w/view.height));
    camera.position.set(0,middle+sin(tip)*far,cos(tip)*far);
    camera.lookAt(0,middle,0);
    camera.aspect = view.width/view.height;
    camera.setViewOffset(view.width,view.height,(.5-view.x)*view.width,(.5-view.y)*view.height,view.width,view.height);
    back.at.value.set(view.x,1-view.y);
    back.aspect.value = camera.aspect;
  }
  function render() {
    shapeDrink();
    turning.rotation.y = yaw;
    aim();
    renderer.render(scene,camera);
  }
  function settle() {
    now.share = want.share; now.color.copy(wantColor); now.cloud = want.cloud; now.foam = want.foam ? 1 : 0;
    now.slush = want.slush ? 1 : 0; iceScale = want.ice ? 1 : 0; slosh = sloshV = 0; poured = -1; swap = null; drink.position.x = 0;
  }

  let last = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = clamp((t-(last || t))/1000,0,.05);
    last = t;
    if (still) { if (dirty) { dirty = false; settle(); render(); } return; }
    time += dt;
    const ease = 1-exp(-dt*4.2);
    now.share += (want.share-now.share)*ease;
    now.color.lerp(wantColor,ease);
    now.cloud += (want.cloud-now.cloud)*ease;
    now.foam += ((want.foam ? 1 : 0)-now.foam)*ease;
    now.slush = want.slush ? 1 : 0;
    iceScale += ((want.ice ? 1 : 0)-iceScale)*ease;
    if (poured >= 0) { poured += dt; if (poured > .85) poured = -1; }
    if (swap) {
      // The old drink slides off one side, and the next slides in from the other.
      swap.t += dt;
      const off = 7.5*swap.way, x = drink.position.x;
      if (swap.t < .26) drink.position.x = -off*(swap.t/.26)**2;
      else {
        if (!swap.done) { swap.done = true; want = swap.next; dress(); settleInside(); }
        const u = clamp((swap.t-.26)/.62,0,1);
        drink.position.x = off*(1-u)**3;
        if (u === 1) swap = null;
      }
      sloshV += (drink.position.x-x)*.55;
    }
    if (!held) { spin += (.12-spin)*min(1,dt*1.6); yaw += spin*dt; }
    sloshV += (-95*slosh-3*sloshV)*dt;
    slosh = clamp(slosh+sloshV*dt,-.13,.13);
    render();
  }
  function settleInside() {
    now.share = want.share; now.color.copy(wantColor); now.cloud = want.cloud; now.foam = want.foam ? 1 : 0; iceScale = want.ice ? 1 : 0; yaw = .4;
  }
  let held = false, first = true;
  requestAnimationFrame(frame);

  return {
    // `way` slides in a different drink from the right (1) or left (-1). Without it the glass changes in place.
    setDrink(next,way = 0) {
      if (first || still || !way) {
        if (swap) { want = next; swap = null; drink.position.x = 0; }
        want = next; dress();
        if (first) { settleInside(); now.share = 0; first = false; }
      } else if (swap && !swap.done) swap.next = next;
      else swap = {t:0,way,next,done:false};
    },
    setColors({ground,glow,light}) {
      back.ground.value.set(ground); back.glow.value.set(glow);
      room3.copy(back.ground.value).lerp(back.glow.value,.6);
      edge.value.copy(back.glow.value).lerp(light ? scratch.set("#3a3036") : white,light ? .75 : .45);
      shadow.material.opacity = light ? .3 : .55;
      dirty = true;
    },
    // Where the glass should sit, as a rectangle in page pixels.
    setView(width,height,box,ratio) {
      renderer.setPixelRatio(ratio); renderer.setSize(width,height,false);
      Object.assign(view,{width,height,x:(box.left+box.width/2)/width,y:(box.top+box.height/2)/height,w:box.width,h:box.height});
      dirty = true;
      if (now.glass) render();
    },
    pour(color) { if (!still) { poured = 0; pour.material.color.set(color); sloshV += .5; } },
    hold(on) { held = on; },
    turn(dx,dy) { yaw += dx; tip = clamp(tip+dy,.02,1.05); sloshV -= dx*.9; dirty = true; },
    flick(v) { spin = clamp(v,-9,9); },
    setStill(on) { still = on; dirty = true; }
  };
}
