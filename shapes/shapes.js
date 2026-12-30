// Shapes, themes and patterns shared by every page that draws particle sculptures.
// This is a classic script, not a module, so a page can load it in <head> and
// apply a saved theme before the first paint. It touches no page elements.
const Shapes = (() => {
  const {PI,sin,cos,abs,hypot,max,floor,random} = Math;

  // A page draws each pattern itself, keyed by name.
  const patterns = ["dots","lines","grid","weave"];

  // Dark name, light name, two palette colours to mix, tint strength in percent.
  const themes = [
    ["Bloom","Blush","accent","accent",16],
    ["Ember","Paprika","danger","danger",21],
    ["Amber","Marigold","warning","warning",17],
    ["Orchard","Pistachio","success","warning",20],
    ["Pine","Meadow","success","success",16],
    ["Midnight","Porcelain","link","text",22],
    ["Aubergine","Iris","accent","link",22],
    ["Copper","Apricot","warning","danger",23],
    ["Graphite","Ink","text","text",10],
    ["Rosewood","Sorbet","accent","warning",24],
    ["Cinder","Parchment","text","warning",13],
    ["Mulberry","Petal","danger","accent",25]
  ].flatMap(([dark,light,...mix]) => [[dark,"dark",mix],[light,"light",mix]])
    .map(([name,theme,[from,to,weight]]) => ({name,theme,from,to,weight}));

  // The page supplies --accent, --text, --link, --success, --warning and --danger,
  // optionally behind a prefix such as "cp-".
  const tint = ({from,to},prefix = "") =>
    `color-mix(in srgb,var(--${prefix}${from}) 66%,var(--${prefix}${to}))`;

  // A look's address on the Shapes page, such as "mobius-iris-grid".
  const slug = (...words) => words.join("-").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replaceAll(" ","-");

  // A surface maps a ring angle t (0 to 2π) and a strand angle v (-π to π) to [x,y,z].
  const polar = (r,t,z) => [r*cos(t),r*sin(t),z];
  const knot = (loops,lobes) => (t,v) => {
    const u = lobes*t;
    return polar(2+.76*cos(u)+.44*cos(v),loops*t,1.23*sin(u)+.44*sin(v));
  };
  const flower = petals => (t,v) => {
    const r = .22+.78*(v+PI)/(2*PI);
    const wave = cos(petals*t+1.7*r);
    return polar(r*(2.3+.68*wave),t,1.6*r*r+.68*r*wave);
  };
  const surfaces = {
    "Silk orbit":knot(2,3), "Fivefold":knot(2,5), "Spindle":knot(3,4),
    "Solar flare":knot(3,7), "Tidal bloom":knot(1,6),
    "Anemone":flower(5), "Lotus":flower(8), "Dahlia":flower(13),
    "Möbius":(t,v)=>polar(2+.45*v*cos(t/2),t,.45*v*sin(t/2)),
    "Ripple":(t,v)=>polar(2+.85*cos(v),t,.75*sin(v)+.75*cos(6*t)),
    "Helix":(t,v)=>[1.2*cos(3*t)+.42*cos(v),t-PI,1.2*sin(3*t)+.42*sin(v)],
    "Infinity":(t,v)=>[2.7*cos(t),1.46*sin(2*t)+.52*cos(v),sin(t)+.52*sin(v)],
    "Lantern":(t,v)=>polar((2.2+.3*cos(12*t))*cos(v/2),t,2.6*sin(v/2)),
    "Nautilus":(t,v)=>polar((.48+.72*cos(v))*(t+.3),2.4*t,.68*(t+.3)*sin(v)),
    "Pulse":(t,v)=>[16*sin(t)**3,-13*cos(t)+5*cos(2*t)+2*cos(3*t)+cos(4*t),2*v*cos(t/2)],
    "Saddle":(t,v)=>[t-PI,v,1.1*sin(t*2)+1.2*sin(v*2)],
    "Fountain":(t,v)=>polar(.5+.23*v*v,t,v+.25*sin(7*t)),
    "Pinwheel":(t,v)=>polar(2+.85*cos(4*t+v),t+v*.34,1.5*sin(v)),
    "Supernova":(t,v)=>polar((2.2+.7*sin(8*t)*cos(3*v))*cos(v/2),t,2*sin(v/2)),
    "Vortex":(t,v)=>polar(1.9+.92*sin(3*t+v),t,1.3*cos(3*t+v)+.45*sin(5*t)),
    "Saturn":(t,v)=>abs(v)<2 ? polar(1.55*cos(v*.8),t,1.55*sin(v*.8)) : polar(abs(v),t,.4*sin(t)),
    "Crown":(t,v)=>polar(2+.15*v,t,.42*v*(1+.55*cos(6*t))+.5*cos(6*t)),
    "Echo":(t,v)=>polar(2+.44*cos(v),3*t,1.5*cos(t)+.38*sin(v)),
    "Hourglass":(t,v)=>polar(.32+.74*abs(v),t+.2*v,v)
  };

  // Points in ring order as x,y,z triples, scaled so any rotation fits the given radius.
  function sample(surface,rings,strands,fit = 3.55) {
    const points = new Float32Array(rings*strands*3);
    let radius = 0;
    for (let i=0,n=0;i<rings;i++) for (let j=0;j<strands;j++) {
      const point = surface(i/rings*2*PI,j/strands*2*PI-PI);
      radius = max(radius,hypot(...point));
      for (const value of point) points[n++] = value;
    }
    return points.map(value => value*fit/radius);
  }

  // Draw from a bag, so every option comes up once before any repeats,
  // and never the one that current() returns.
  function picker(choices,current) {
    let bag = [];
    return () => {
      const fresh = () => bag.filter(choice => choice !== current());
      if (!fresh().length) bag = [...choices];
      const options = fresh();
      const pick = options[floor(random()*options.length)];
      bag = bag.filter(choice => choice !== pick);
      return pick;
    };
  }

  return {patterns,themes,tint,slug,surfaces,sample,picker};
})();
