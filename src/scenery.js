// Scenery for the whole of the detailed area, made as the rider approaches: mountain birch
// where the land cover data says trees grow, willow scrub on the low heath, rocks on bare and
// steep ground, the real buildings, road and railway, and marker poles and name signs along
// every real groomed piste. Nothing here changes the ground; things stand on it.
//
// The mountain is cut into 128 m tiles on a fixed grid. What stands in a tile is worked out
// from its place alone, so it is the same on every visit, and trees and rocks are reported to
// feel.js (mark) so they are as solid as they look.
import * as T from 'three';
import {elevation,covered,nearestPiste,pistes,pisteWidth,liftLines,village,snowmobileTrails} from './earth.js';
import {mark} from './feel.js';
import {buildings,perimeter,registerBuilding} from './resort.js';
import {seeded,ease,mix} from './ski.js';
import {streets} from './access.js';
import {cliff,openWood} from './landscape.js';

export const sceneryTile=128;
const {floor,abs,sin,cos,hypot,min,max,atan2,PI}=Math;

// --- Ground that stays clear: under the lifts, on the road and railway, around buildings,
// along the marked snowmobile trails and on the groomed pistes.
const clearCell=6,clearKey=(a,b)=>a+8192*b;
let kept=null;
function keepClear(){
 if(kept)return kept;
 kept=new Set();
 const stamp=(e,n,r)=>{
  for(let a=floor((e-r)/clearCell);a<=floor((e+r)/clearCell);a++)for(let b=floor((n-r)/clearCell);b<=floor((n+r)/clearCell);b++)kept.add(clearKey(a,b));
 };
 const along=(line,r)=>{for(let d=0;d<=line.length;d+=4){const [e,n]=line.at(d);if(covered(e,n))stamp(e,n,r)}};
 for(const line of liftLines)along(line,7);
 for(const line of village.lines)along(line,line.rail?5:7);
 for(const {points,width} of streets)for(let i=1;i<points.length;i++){
  const [x,y]=points[i-1],[u,v]=points[i],n=Math.ceil(hypot(u-x,v-y)/4);
  for(let j=0;j<=n;j++)stamp(x+(u-x)*j/n,y+(v-y)*j/n,width/2+1);
 }
 for(const [x,y,size] of village.houses)stamp(x,y,size+3);
 for(const h of buildings())perimeter(h,4,(x,y)=>{stamp(x,y,4)});
 for(const trail of snowmobileTrails)along(trail.line,3);
 return kept;
}
// True where a tree or a rock may stand. room is the margin kept beside a groomed piste.
export function clearOf(east,north,room=4){
 if(keepClear().has(clearKey(floor(east/clearCell),floor(north/clearCell))))return false;
 const hit=nearestPiste(east,north);
 // Leave the full clearing for queuing skiers even where grooming narrows.
 return !hit||abs(hit.x)>hit.piste.halfWidth+room;
}

// --- What grows and lies in a tile. landClass(east,north) is the land cover code
// (10 trees, 30 grass and heath, 60 bare, 80 water, 100 moss and lichen), height the ground.
const hash=(i,j)=>(Math.imul(i,73856093)^Math.imul(j,19349663))>>>0;
export function sceneryIn(i,j,landClass,height=elevation){
 const rand=seeded(hash(i,j)+11),x0=i*sceneryTile,y0=j*sceneryTile;
 const trees=[],bushes=[],rocks=[];
 // One candidate in each square of a grid, moved about inside it. Every candidate draws the
 // same random numbers whether it is used or not, so a tile never depends on its neighbours.
 const scan=(count,each)=>{
  const step=sceneryTile/count;
  for(let a=0;a<count;a++)for(let b=0;b<count;b++){
   const east=x0+(a+rand())*step,north=y0+(b+rand())*step,r=rand(),q=rand();
   if(covered(east,north,6))each(east,north,r,q,landClass(east,north));
  }
 };
 // OSM 971349353 marks the cliff edge on the village side. Keep its
 // surveyed trace. Only the exposed height and fissures are illustrative.
 if(i===tileOf(cliff.pts[0][0])&&j===tileOf(cliff.pts[0][1])){
   for(let s=1;s<cliff.length;s+=3.5){
     const [east,north]=cliff.at(s),[x,y]=cliff.at(s+1);
     if(!clearOf(east,north,5)||landClass(east,north)===80)continue;
     rocks.push({east,north,height:height(east,north),turn:atan2(y-north,x-east),size:2.6+.58*sin(s*4),
       solid:true,slope:.32,burial:.22+.12*cos(s*3),mapped:true});
   }
 }
 // Mountain birch: where trees are mapped, thinning out at the edge of a stand, shorter toward the tree line.
 scan(12,(east,north,r,q,cover)=>{
  if(cover===80||cover===70||cover===60||cover===50)return;
  const edge=cover!==10&&r<.22&&(landClass(east+10,north)===10||landClass(east-10,north)===10||landClass(east,north+10)===10||landClass(east,north-10)===10);
  if(!(cover===10&&r<.93)&&!(cover===openWood&&r<.32)&&!edge)return;
  if(!clearOf(east,north,4))return;
  const ground=height(east,north);
  if(ground>790)return;
  trees.push({east,north,height:ground,tall:(2.3+3.3*q)*mix(1,.55,ease(560,690,ground))*(edge||cover===openWood?.7:1),turn:r*61%6.283});
 });
 // Willow and dwarf birch scrub on the low heath, standing out of the snow.
 scan(6,(east,north,r,q,cover)=>{
  if(cover!==30||r>.42)return;
  const ground=height(east,north);
  if(ground>840||!clearOf(east,north,2))return;
  bushes.push({east,north,height:ground,size:.45+.9*q*mix(1,.5,ease(600,840,ground)),turn:r*83%6.283});
 });
 // One exposed lip can carry a whole seam of rock. Group slabs along
 // its contour and leave the even, snow-filled slopes between them clear.
 scan(8,(east,north,r,q,cover)=>{
  if(cover===80||cover===10||cover===openWood||cover===20||cover===50||r>.62)return;
  const l=height(east-6,north),right=height(east+6,north),d=height(east,north-6),u=height(east,north+6);
  const slope=hypot(l-right,d-u)/12;
  const rise=height(east,north)-(l+right+d+u)*.25;
  const exposed=slope+.37*min(1.3,rise)+(cover===60?.31:cover===70?-.14:0);
  if(exposed<.62+r*.52||slope<.24||!clearOf(east,north,5))return;
  const turn=atan2(l-right,u-d),tx=cos(turn),ty=sin(turn);
  const rng=seeded(hash(floor(east),floor(north))+1701);
  const radius=(1.55+2.85*q)*min(1,exposed);
  function place(along,fall,size){
    const x=east+tx*along+ty*fall,y=north+ty*along-tx*fall;
    if(tileOf(x)!==i||tileOf(y)!==j||!covered(x,y,6)||[10,openWood,20,50,80].includes(landClass(x,y))||!clearOf(x,y,size+2))return;
    const h=height(x,y);
    if(abs(h-height(east,north))>3+abs(fall)*slope)return;
    rocks.push({east:x,north:y,height:h,size,turn:turn+(rng()-.5)*1.12,solid:size>=.45,slope,burial:.12+rng()*.37});
  }
  place(0,0,radius);
  for(const side of [-1,1]){
    const spread=.6+1.1*rng(),count=1+floor(3*rng());
    for(let n=0;n<count;n++){
      const step=side*(.8+n*.68)*spread;
      place(step*radius,(rng()-.5)*radius,radius*(.39+.61*rng())*(1.-n*.21));
    }
    // Chips sit at the foot of the wall, never scattered across open snow.
    for(let n=0;n<5;n++)place(side*(.3+rng()*2.2)*radius,radius*(.38+rng()*.84),.14+.3*rng());
  }
 });
 return {trees,bushes,rocks};
}

// --- The built and marked things, sorted into tiles once: houses, pieces of road and railway,
// piste marker poles and the name sign at the top of each named piste.
const tileKey=(i,j)=>i+4096*j,tileOf=v=>floor(v/sceneryTile);
const grades={novice:0,easy:1,intermediate:2,advanced:3,expert:3,freeride:3};
export const gradeColors=[0x12a164,0x0f86d6,0xdc3a2e,0x1b2430];
let fixed=null;
export function fixedScenery(){
 if(fixed)return fixed;
 fixed=new Map();
 const slot=(east,north)=>{
  const k=tileKey(tileOf(east),tileOf(north));
  if(!fixed.has(k))fixed.set(k,{houses:[],pieces:[],poles:[],signs:[]});
  return fixed.get(k);
 };
 for(const house of buildings())slot(house.east,house.north).houses.push(house);
 for(const line of village.lines)for(let d=0;d<line.length;d+=5){
  const [x,y]=line.at(d);
  if(covered(x,y,8))slot(x,y).pieces.push({line,d});
 }
 const named=new Map();
 for(const piste of pistes){
  if(!piste.groomed||!piste.path)continue;
  const grade=grades[piste.difficulty]??1,L=piste.length;
  for(let d=9;d<L;d+=18){
   const w=pisteWidth(piste,d);
   const a=piste.path[max(0,d-2)],b=piste.path[min(L,d+2)],p=piste.path[d],l=hypot(b[0]-a[0],b[1]-a[1])||1,tx=(b[0]-a[0])/l,ty=(b[1]-a[1])/l;
   for(const side of [-1,1]){
    const east=p[0]+ty*side*w,north=p[1]-tx*side*w,other=nearestPiste(east,north);
    // No pole where another piste joins or crosses, or on the inside of a tight bend: it would stand on groomed snow.
    if(covered(east,north,4)&&!(other&&abs(other.x)<other.halfWidth-1.5))slot(east,north).poles.push({east,north,grade,side,piste:piste.id});
   }
  }
  if(piste.number==null&&!piste.name)continue;
  const label=(piste.number!=null?piste.number+'   ':'')+piste.name,seen=named.get(label);
  if(!seen||piste.topHeight>seen.topHeight)named.set(label,piste);
 }
 for(const [label,piste] of named){
  if(piste.length<40)continue;
  const p=piste.path[14],a=piste.path[10],b=piste.path[18],l=hypot(b[0]-a[0],b[1]-a[1])||1,tx=(b[0]-a[0])/l,ty=(b[1]-a[1])/l;
  const east=p[0]+ty*(piste.halfWidth-.4),north=p[1]-tx*(piste.halfWidth-.4);
  if(covered(east,north,4))slot(east,north).signs.push({east,north,label,grade:grades[piste.difficulty]??1,heading:atan2(tx,ty),piste:piste.id});
 }
 return fixed;
}

// --- Shapes. A tapered tube from a to b, added to plain arrays.
function tube(out,a,b,r0,r1,sides,color){
 const axis=new T.Vector3().subVectors(b,a),length=axis.length()||1,u=new T.Vector3(1,0,0);
 axis.divideScalar(length);
 if(abs(axis.x)>.9)u.set(0,0,1);
 const v=new T.Vector3().crossVectors(axis,u).normalize();u.crossVectors(v,axis);
 const ring=(p,r,k)=>{const t=k/sides*PI*2;return [p.x+(u.x*cos(t)+v.x*sin(t))*r,p.y+(u.y*cos(t)+v.y*sin(t))*r,p.z+(u.z*cos(t)+v.z*sin(t))*r]};
 for(let k=0;k<sides;k++){
  const p0=ring(a,r0,k),p1=ring(a,r0,k+1),q0=ring(b,r1,k),q1=ring(b,r1,k+1);
  out.position.push(...p0,...q0,...p1,...p1,...q0,...q1);
  for(let n=0;n<6;n++)out.color.push(color.r,color.g,color.b);
 }
}
function finish(out){
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(out.position,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(out.color,3));
 geometry.setAttribute('glow',new T.BufferAttribute(new Float32Array(out.position.length/3),1));
 geometry.computeVertexNormals();
 return geometry;
}
const P=(x,y,z)=>new T.Vector3(x,y,z);
// Crooked, multi-stem mountain birch. The forks start low and the tips
// sweep up through the crown. Each tree shares one of a few instanced meshes.
export function birchShape(seed=3){
 const rand=seeded(seed),out={position:[],color:[]};
 const bark=new T.Color(0x584441),silver=new T.Color(0xc2b7ad),twig=new T.Color(0x694e46);
 const drift=.08+.15*rand();
 for(let j=0;j<3;j++){
   const yaw=j*2.35+rand(),rise=j?(.48+.42*rand()):1,radius=j?.013:.021;
   const spread=j?.21+.14*rand():.075;
   let a=P(0,-.076,0);
   for(let i=1;i<=6;i++){
     const f=i/6,r=spread*Math.pow(f,.81);
     const b=P(drift*f*f+r*cos(yaw)+.052*(rand()-.5),f*rise,r*sin(yaw)+.075*(rand()-.5));
     const grey=silver.clone().lerp(bark,min(1,f*.96+.24*rand()));
     tube(out,a,b,radius*(1.16-f*.94),radius*(1-f*.94),i<4?5:3,grey);
     if(i===2||i===3){
       const knot=a.clone().lerp(b,.31);
       tube(out,knot,knot.clone().lerp(b,.085),radius*(1.18-f*.94),radius*(1.15-f*.94),5,bark);
     }
     if(i>1){
       const dir=yaw+i*2.41+rand()*.63,reach=(.11+.15*rand())*rise;
       const x=cos(dir)*reach,z=sin(dir)*reach;
       const start=a.clone().lerp(b,rand()*.35),fork=start.clone().add(P(x*.66,.07+.065*rand(),z*.66));
       tube(out,start,fork,.008*rise,.0048,3,bark);
       for(const side of [-1,1]){
         const k=.51*side;
         const end=fork.clone().add(P(.032+x*.4-k*z,.05+.12*rand(),.46*z+k*x));
         tube(out,fork,end,.0047,.0019,3,twig);
         for(let n=0;n<2;n++){
           const tip=end.clone().add(P(.05*(rand()-.35)+n*x*.23,.03+.09*rand(),.08*(rand()-.5)+z*.26));
           tube(out,n?end:fork.clone().lerp(end,.55),tip,.0023,.00056,3,twig);
         }
       }
     }
     a=b;
   }
 }
 return finish(out);
}
// Low, reddish willow shoots. Several offset fans emerge through one drift.
export function scrubShape(seed=5){
 const rand=seeded(seed),out={position:[],color:[]},shoot=new T.Color(0x503635),tip=new T.Color(0x905848);
 for(let i=0;i<11;i++){
   const a=i*2.4+rand(),lean=.24+.39*rand(),h=.33+.63*rand();
   const base=P((i%3-1)*.26,-.063,.09*cos(i));
   const mid=base.clone().add(P(cos(a)*lean*.59,h*.62,sin(a)*lean*.5));
   const end=mid.clone().add(P(.11+cos(a)*lean*.31,h*.46,sin(a)*lean*.32));
   tube(out,base,mid,.016,.009,3,shoot);
   tube(out,mid,end,.009,.0023,3,tip);
   for(const side of [-1,1]){
     const stem=mid.clone().lerp(end,.15+.46*rand());
     const bud=stem.clone().add(P(.1+.14*cos(a+side),.12+.14*rand(),.19*sin(a+side)));
     tube(out,stem,bud,.006,.0014,3,tip);
   }
 }
 return finish(out);
}
// Superellipsoid with tilted fracture planes. Snow rounds off the crown,
// while the cliff sides keep their cuts and cracks. Share vertices while
// computing the rounded normals, then keep the usual triangle-list format.
export function rockShape(seed=1,detail=1){
 const geo=new T.IcosahedronGeometry(1,detail?5:1);
 const src=geo.attributes.position,ids=new Map(),index=[],vertices=[],colors=[];
 const rng=seeded(seed*1531);
 const skew=(rng()-.5)*.49,width=.77+rng()*.16;
 const planes=Array.from({length:7},()=>{
   const a=rng()*2*PI;
   return [cos(a),sin(a),rng()-.56,.61+rng()*.36];
 });
 for(let i=0;i<src.count;i++){
   const x=src.getX(i),y=src.getY(i),z=src.getZ(i);
   const id=[x.toFixed(5),y.toFixed(5),z.toFixed(5)].join(',');
   if(ids.has(id)){index.push(ids.get(id));continue}
   index.push(ids.size);ids.set(id,ids.size);
   let r=(x**4+y**4+z**4)**(-.25);
   for(const [a,b,c,h] of planes)r=min(r,h/max(.01,a*x+b*z+c*y));
   const crown=ease(.23,.82,y);
   const split=abs(sin(seed+x*6.7+z*2.7+y*4))-.5;
   const crack=abs(sin(seed*.3+z*9.1-y*8+x*1.1))-.5;
   const joint=abs(sin(seed*8+y*9.4-x*3.1+z*.8))-.5;
   const chip=sin(seed+y*21-z*19+x*28);
   r*=1.+(.17*split+.15*crack+.1*joint+.038*chip)*(1.-.84*crown);
   const drift=.15*crown;
   const a=x*r+skew*y,b=width*z*r;
   const h=.68*y*r+.11*a-.09*b+drift;
   vertices.push(a,h,b);
   const blanket=ease(.32,.76,y+.19*crack-.16*x);
   const shade=.91+.32*split+.52*joint+.16*chip;
   colors.push(mix(.043*shade,.79,blanket),mix(.055*shade,.88,blanket),mix(.076*shade,.99,blanket));
 }
 const slab=new T.BufferGeometry();
 slab.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 slab.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 slab.setIndex(index);slab.computeVertexNormals();
 return slab.toNonIndexed();
}

// A material that thins out and vanishes between two distances, like the rest of the scenery.
function fading(near,far,side=T.FrontSide){
 const material=new T.MeshLambertMaterial({vertexColors:true,side});
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
   float drop=smoothstep(${near.toFixed(1)},${far.toFixed(1)},length(vViewPosition));
   vec2 px=gl_FragCoord.xy;
   if(fract(52.982*fract(dot(px,vec2(.06711,.005838))))<drop)discard;
   #include <fog_fragment>
  `);
 };
 material.customProgramCacheKey=()=>'fade'+near+'-'+far;
 return material;
}

// kit holds what mountain.js already has for drawing: {material, landClass, height(east,north),
// Batch, cabin, roadPiece, sign}. c is the course the marks go to; skip lists piste ids whose
// poles and sign the course draws itself.
export function createScenery(c,group,kit,skip=[]){
 const {landClass,height}=kit,tiles=new Map(),queue=[];
 const birches=[3,8,19,77].map(birchShape),scrub=scrubShape(),rock=[rockShape(2,1),rockShape(5,1)],stone=rockShape(3,0);
 const reach={trees:[150,235],small:[140,205]};
 const treeMaterial=fading(...reach.trees,T.DoubleSide),smallMaterial=fading(...reach.small,T.DoubleSide),rockMaterial=kit.rockMaterial??kit.material;
 const marked=c.sceneryMarked??=new Set();
 const matrix=new T.Matrix4(),quaternion=new T.Quaternion(),euler=new T.Euler(),at=new T.Vector3(),size=new T.Vector3();
 function instanced(parent,geometry,material,items,place,shadow=true){
  if(!items.length)return null;
  const mesh=new T.InstancedMesh(geometry,material,items.length);
  items.forEach((item,k)=>{place(item);mesh.setMatrixAt(k,matrix.compose(at,quaternion,size))});
  mesh.castShadow=shadow;mesh.computeBoundingSphere();parent.add(mesh);
  return mesh;
 }
 function build(t){
  const data=sceneryIn(t.i,t.j,landClass,height),g=new T.Group(),key=tileKey(t.i,t.j),first=!marked.has(key);
  marked.add(key);
  // Vary the width and lean, retaining the mapped tree positions.
  t.trees=birches.map((shape,k)=>instanced(g,shape,treeMaterial,data.trees.filter((_,n)=>n%birches.length===k),tree=>{
   at.set(tree.east,tree.height,-tree.north);quaternion.setFromEuler(euler.set(.1*sin(tree.turn*3),tree.turn,.1*cos(tree.turn*5)));size.set(1+.22*sin(tree.turn*4),1,.85+.3*cos(tree.turn)).multiplyScalar(tree.tall);
  })).filter(Boolean);
  t.small=[instanced(g,scrub,smallMaterial,data.bushes,bush=>{
   at.set(bush.east,bush.height,-bush.north);quaternion.setFromEuler(euler.set(0,bush.turn,0));size.set(1.34+.35*sin(bush.turn*3),.82+.21*cos(bush.turn*5),1.04).multiplyScalar(bush.size);
  },false),instanced(g,stone,smallMaterial,data.rocks.filter(r=>!r.solid),r=>{
   at.set(r.east,r.height-r.burial*r.size,-r.north);quaternion.setFromEuler(euler.set(.16,r.turn,.34*cos(r.turn*4)));size.setScalar(r.size);
  },false)].filter(Boolean);
  const solid=data.rocks.filter(r=>r.solid);
  // Transfer diffuse occlusion to the snow even beyond the shadow map.
  t.outcrops=[...solid,...data.trees.map(o=>({...o,size:.43*o.tall,strength:88})),
    ...data.bushes.map(o=>({...o,strength:52}))];
  t.rocks=[0,1].map(k=>instanced(g,rock[k],rockMaterial,solid.filter((_,n)=>n%2===k),r=>{
   at.set(r.east,r.height-(.09+r.burial)*r.size,-r.north);
   quaternion.setFromEuler(euler.set(min(.66,r.slope*(.32+r.burial)),r.turn,.17*cos(r.turn*7),'YXZ'));
   size.set(r.size,r.size*(.67+.4*sin(r.turn*11)**2),r.size*(.51+.45*sin(r.turn*8)**2));
  })).filter(Boolean);
  // Buildings, road, railway, piste poles and signs.
  const things=fixedScenery().get(key);
  if(things){
   const b=new kit.Batch();
   for(const house of things.houses)kit.cabin(b,house,height,true,kit.plaque?.(g));
   for(const piece of things.pieces)kit.roadPiece(b,piece.line,piece.d,height);
   for(const pole of things.poles){
    if(skip.includes(pole.piste))continue;
    const y=height(pole.east,pole.north);
    b.line(gradeColors[pole.grade],[pole.east,y-.26,pole.north],[pole.east,y+1.62,pole.north],.04);
    // The right-hand pole of a pair carries an orange top, as on the mountain.
    b.box(pole.side>0?0xff8a1f:0xf5faff,pole.east,y+1.5,pole.north,.091,.26,.091);
   }
   for(const s of things.signs){
    if(skip.includes(s.piste))continue;
    const y=height(s.east,s.north),holder=new T.Group();
    holder.course={xy:(x,n)=>[x,n],bearing:()=>s.heading};g.add(holder);
    b.box(0x25384c,s.east,y+1.15,s.north,.13,2.57,.14);
    kit.sign(holder,s.label,s.east,y+2.56,s.north,4.75,['#088454','#0675c8','#cc2e2c','#112239'][s.grade]);
   }
   if(b.pos.length)g.add(b.mesh(kit.material));
   if(first)for(const house of things.houses)registerBuilding(c,house);
  }
  if(first){
   for(const tree of data.trees)mark(c,'tree',tree.east,tree.north,.16);
   for(const r of solid)mark(c,'rock',r.east,r.north,r.size*.55);
  }
  t.group=g;t.count=data.trees.length+data.bushes.length+data.rocks.length;
  group.add(g);
 }
 const tile=(i,j)=>{
  const k=tileKey(i,j);
  let t=tiles.get(k);
  if(!t){t={i,j,x:(i+.5)*sceneryTile,y:(j+.5)*sceneryTile,group:null};tiles.set(k,t)}
  return t;
 };
 let first=true,shadeX=Infinity,shadeY=Infinity;
 const half=sceneryTile*Math.SQRT1_2;
 // Call every frame with the rider's place and how far the view reaches. budget is the time in
 // milliseconds that may go into making new tiles; the first call makes everything in sight.
 function update(x,y,limit,budget=2.5){
  const started=performance.now(),far=limit+half,i0=tileOf(x-far),i1=tileOf(x+far),j0=tileOf(y-far),j1=tileOf(y+far);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const t=tile(i,j);
   if(t.group||t.asked||hypot(t.x-x,t.y-y)>far)continue;
   if(first)build(t);else{t.asked=true;queue.push(t)}
  }
  first=false;
  if(queue.length>1)queue.sort((a,b)=>(a.x-x)**2+(a.y-y)**2-(b.x-x)**2-(b.y-y)**2);
  while(queue.length&&performance.now()-started<budget){const t=queue.shift();t.asked=false;if(!t.group&&!t.dead)build(t)}
  if(kit.contacts&&hypot(x-shadeX,y-shadeY)>78){
    kit.contacts(x,y,tiles);
    shadeX=x;shadeY=y;
  }
  // Whole tiles are switched off beyond the distance at which their kind of thing has faded out.
  for(const t of tiles.values()){
   if(!t.group)continue;
   const d=hypot(t.x-x,t.y-y)-half;
   t.group.visible=d<limit;
   if(!t.group.visible)continue;
   for(const m of t.trees)m.visible=d<reach.trees[1];
   for(const m of t.small)m.visible=d<reach.small[1];
  }
  // Forget tiles left far behind. Their marks stay: a tree does not stop being solid.
  if(tiles.size>260)for(const [k,t] of tiles){
   if(hypot(t.x-x,t.y-y)<far+500)continue;
   if(t.group){group.remove(t.group);t.group.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.isMesh){o.geometry.dispose();o.material.map?.dispose();if(o.material.map)o.material.dispose()}})}
   t.dead=true;tiles.delete(k);
  }
 }
 return {update,tiles,get pending(){return queue.length}};
}
