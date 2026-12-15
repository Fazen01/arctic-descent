// Footprints are in the same east/north metre system as the piste data. Only the
// footprints and use tags are mapped. Heights, colours and facades are estimates.
import * as T from 'three';
import data from '../assets/resort.json' with {type:'json'};
import {covered,elevation,nearestPiste} from './earth.js';

const {abs,min,max,hypot,floor}=Math;
export const galleries=new Set(data.galleries);
const edgeLength=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
const interpolate=(a,b,u)=>[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])];
const area=(a,b)=>a[0]*b[1]-b[0]*a[1];
const range=a=>[min(...a),max(...a)];

function describe({id,points,kind,floors}){
 const ring=points.slice();
 const signed=ring.reduce((s,p,i)=>s+area(p,ring[(i+1)%ring.length]),0);
 if(signed<0)ring.reverse();
 const [x0,x1]=range(ring.map(p=>p[0])),[y0,y1]=range(ring.map(p=>p[1]));
 const edges=ring.map((a,i)=>{
   const b=ring[(i+1)%ring.length],length=edgeLength(a,b);
   return {a,b,length,dx:(b[0]-a[0])/length,dy:(b[1]-a[1])/length};
 });
 const long=edges.reduce((a,b)=>b.length>a.length?b:a);
 const cross=([x,y])=>y*long.dx-x*long.dy;
 const [lo,hi]=range(ring.map(cross)),width=hi-lo,mid=(lo+hi)/2;
 const large=kind==='hotel'||id===214784304;
 const storeys=floors??(large?3:kind==='garages'||kind==='shed'||id===199044006?1:abs(signed)>475||id===430805046?2:1);
 const grade=width>28?.075:width>16?.22:kind==='garages'?.18:.47;
 const east=(x0+x1)/2,north=(y0+y1)/2,size=hypot(x1-x0,y1-y0)/2;
 return {id,kind,ring,edges,x0,y0,x1,y1,east,north,size,storeys,large,long,grade,cross:p=>cross(p)-mid,half:width/2};
}

// Two long railway roofs were previously being interpreted as cottages.
export const structures=data.buildings.filter(b=>!['roof','ruins'].includes(b.kind)).map(describe);
export function perimeter(h,step,visit){
 for(const {a,b,length} of h.edges){
   const count=Math.ceil(length/step);
   for(let i=0;i<count;i++)if(visit(...interpolate(a,b,i/count)))return true;
 }
 return false;
}
export function obstructs(h,course){
 const blocked=(x,y)=>{
   if(!covered(x,y,1))return true;
   const hit=nearestPiste(x,y);
   if(hit&&abs(hit.x)<hit.halfWidth+1.5)return true;
   if(course){
     const q=course.nearest(x,y);
     if(q&&q[1]>=0&&q[1]<=course.length+6&&abs(q[0])<course.span(q[1])+1.5)return true;
   }
   return false;
 };
 return blocked(h.east,h.north)||perimeter(h,1,blocked);
}
let sites;
export function buildings(){
 return sites??=structures.filter(h=>!obstructs(h));
}

// Find a single nearest point for the whole outline, including concave wings.
// A long facade should only award one near miss, not one for every window.
export function registerBuilding(c,h){
 const walls=c.structures??=new Map();
 if(walls.has(h.id))return;
 walls.set(h.id,{kind:'hut',r:.16,clearance:3.2*h.storeys+1,approach(e,n){
   if(e<h.x0-19||e>h.x1+19||n<h.y0-19||n>h.y1+19)return false;
   let best=Infinity;
   for(const {a,dx,dy,length} of h.edges){
     const d=min(length,max(0,(e-a[0])*dx+(n-a[1])*dy)),x=a[0]+dx*d,y=a[1]+dy*d;
     const gap=(x-e)**2+(y-n)**2;
     if(gap<best){best=gap;this.east=x;this.north=y}
   }
   return true;
 }});
}

// In this file points are [east,north,height]. Store triangles in Three's
// [east,height,-north] frame, in the same static mesh as other tile furniture.
const shade=new T.Color(),origin=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
export function face(batch,color,a,b,c,d){
 const k=batch.pos.length/3,pts=d?[a,b,c,d]:[a,b,c];
 origin.set(a[0],a[2],-a[1]);
 u.set(b[0],b[2],-b[1]).sub(origin);
 v.set(c[0],c[2],-c[1]).sub(origin);u.cross(v);
 if(u.lengthSq()<1e-12)return;
 u.normalize();shade.set(color);
 for(const p of pts){
   batch.pos.push(p[0],p[2],-p[1]);batch.norm.push(u.x,u.y,u.z);batch.col.push(shade.r,shade.g,shade.b);
   batch.glow?.push(finishOf(color));
 }
 batch.idx.push(k,k+1,k+2);
 if(d)batch.idx.push(k,k+2,k+3);
}
const timber=[0x772c27,0x864032,0x593434,0x502f28,0x8b3f32,0x694337,0x613031];
const trim=0xe1dfd2,slate=0x323944,snow=0xeff6ff;
// Surface codes for the shared scenery shader. Keep the distant valley
// renderer on the same daylight palette without extra material switches.
const paintColors=new Set([...timber,0x983f30,0x8a4439]);
const windows=new Set([0x283b54,0x344659,0x2d3f51,0x405771,0x637b93]);
function finishOf(color){
 if(color===0xf9bc72||color===0xffdd90)return 1;
 if(windows.has(color))return -1;
 if(paintColors.has(color))return -2;
 return color===snow?-3:0;
}
function split(triangle,cross,sign){
 const out=[];
 for(let i=0;i<3;i++){
   const a=triangle[i],b=triangle[(i+1)%3],d=cross(a)*sign,e=cross(b)*sign;
   if(d>=0)out.push(a);
   if(d*e<0)out.push(interpolate(a,b,d/(d-e)));
 }
 return out;
}
export function drawBuilding(batch,h,height=elevation,detail=true,plaque){
 const {ring,id,storeys,cross,long,grade,half}=h;
 // ArcticDEM is a surface model. Sample the perimeter rather than adding
 // the building's entire height to a roof pixel at its centre.
 const ground=ring.map(p=>height(...p)).sort((a,b)=>a-b);
 const base=ground[floor(ground.length*.25)];
 const bottom=ground[0]-(detail?2.2:7),top=max(base+3.1*storeys,ground.at(-1)+1.2);
 const chalet=id===970732947;
 const paint=chalet?0x983f30:h.large?0x8a4439:timber[id%timber.length];
 const roof=p=>top+max(0,half-abs(cross(p)))*grade;
 const highest=top+grade*half;
 const tris=T.ShapeUtils.triangulateShape(ring.map(p=>new T.Vector2(...p)),[]);
 for(const tri of tris)for(const side of [-1,1]){
   const patch=split(tri.map(i=>ring[i]),cross,side);
   if(patch.length<3)continue;
   face(batch,snow,...patch.map(p=>[...p,roof(p)+.33]));
 }
 for(const edge of h.edges){
   const {a,b,dx,dy,length}=edge;
   const walk=(d,z,off=0)=>[a[0]+d*dx+off*dy,a[1]+d*dy-off*dx,z];
   const panel=(d,z,w,r,off,color)=>face(batch,color,walk(d-w/2,z,off),walk(d+w/2,z,off),walk(d+w/2,z+r,off),walk(d-w/2,z+r,off));
   const cuts=[0,length];
   if(cross(a)*cross(b)<0)cuts.splice(1,0,length*cross(a)/(cross(a)-cross(b)));
   for(let i=1;i<cuts.length;i++){
     const l=cuts[i-1],r=cuts[i],z0=roof(walk(l)),z1=roof(walk(r));
     face(batch,paint,walk(l,bottom),walk(r,bottom),walk(r,z1),walk(l,z0));
     if(detail){
       // Deep eaves and a white bargeboard under the blue edge of the snow.
       face(batch,0x46292a,walk(l,z0-.21,.02),walk(r,z1-.21,.02),walk(r,z1,.02),walk(l,z0,.02));
       face(batch,trim,walk(l,z0-.04,.25),walk(r,z1-.04,.25),walk(r,z1+.12,.25),walk(l,z0+.12,.25));
     }
     face(batch,slate,walk(l,z0),walk(r,z1),walk(r,z1+.18,.25),walk(l,z0+.18,.25));
     face(batch,0xb7cfe0,walk(l,z0+.18,.25),walk(r,z1+.18,.25),walk(r,z1+.33,.25),walk(l,z0+.33,.25));
     face(batch,snow,walk(l,z0+.33,.25),walk(r,z1+.33,.25),walk(r,z1+.33),walk(l,z0+.33));
   }
   if(!detail){
     // A single pane per opening reads as a row of dark windows from
     // the hill. Glazing bars and the other trim are only visible close up.
     if(length>=4)for(let i=0,n=floor(length/3);i<n;i++)for(let level=0;level<storeys;level++)
       panel(length*(i+.5)/n,top-level*3.1-2,1.48,1.25,.075,0x263645);
     continue;
   }
   panel(length/2,bottom,length,base+.33-bottom,.014,0x4c4849);
   for(const d of [.085,length-.085])panel(d,base+.23,.17,roof(walk(d))-base-.23,.036,trim);
   // Narrow cover strips over the vertical timber siding. Use a dark
   // joint and a lighter arris, both behind the frames, all in one batch.
   if(length>1){
     const pitch=h.large?.32:.227;
     for(let d=.28;d<length-.21;d+=pitch){
       const end=roof(walk(d))-base-.57;
       panel(d,base+.34,.029,end,.016,0x522927);
       panel(d+.023,base+.34,.018,end,.017,id%2?0xa35d49:0x9b513e);
     }
     if(Math.abs(cross(a)-cross(b))<.2){
       const edgeZ=roof(a);
       face(batch,0x3e3538,walk(0,edgeZ-.08),walk(length,edgeZ-.08),walk(length,edgeZ-.08,.31),walk(0,edgeZ-.08,.31));
       panel(length/2,edgeZ-.08,length,.11,.31,slate);
       for(const end of [.23,length-.23]){
         const [x,y]=walk(end,0,.115);
         batch.box(0x515158,x,(base+edgeZ)/2,y,.096,edgeZ-base,.096);
       }
     }
     if(chalet&&length>9&&dy>0)
       plaque?.('Katterjåkk',walk(length/2,top-.38,.17),Math.atan2(dy,dx),3.12);
     if(id===430805046&&length>20&&dy<0)
       plaque?.('Turiststation',walk(length/2,top-3.54,.18),Math.atan2(dy,dx),4.05);
   }
   if(length<2.6)continue;
   const n=max(1,floor(length/(h.large?2.45:3.2))),w=min(1.48,length/n*.59);
   for(let i=0;i<n;i++)for(let level=0;level<storeys;level++){
     const d=length*(i+.5)/n,z=top-(storeys-level)*3.1;
     const front=edge===long&&i===floor(n/2)&&level===0;
     const lit=(id+i*13+level*5+floor(abs(a[0])))%9<2;
     const glass=lit?0xf9bc72:[0x283b54,0x344659,0x2d3f51,0x405771][(i+level+id)%4];
     if(front){
       panel(d,z,1.58,2.52,.04,trim);panel(d,z,1.36,2.41,.06,slate);
       panel(d,z+1.2,.92,.84,.09,glass);
       panel(d+.51,z+1.02,.16,.065,.093,0xdda455);
       if(length>5){
         const angle=Math.atan2(dy,dx);
         const beam=(color,u,v,f,w,h,depth)=>{
           const [x,y]=walk(d+u,z,v);
           batch.box(color,x,z+f,y,w,h,depth,0,angle);
         };
         // Snow-loaded porch on the principal facade. Recessed door,
         // wall lantern, timber uprights and a dark fascia below the snow.
         beam(slate,0,.76,2.61,2.67,.17,1.58);
         beam(snow,0,.75,2.776,2.73,.19,1.64);
         beam(trim,0,1.53,2.565,2.69,.105,.087);
         for(const side of [-1,1]){
           beam(trim,side*1.1,1.22,1.21,.124,2.67,.124);
           beam(0x68423a,side*1.1,.69,.68,.095,.089,1.16);
           beam(snow,side*1.1,.69,.746,.102,.056,1.16);
           beam(0x693629,side*.457,.072,.584,.37,.784,.033);
         }
         beam(slate,.946,.135,2.08,.22,.35,.19);
         beam(0xffdd90,.946,.179,2.09,.149,.207,.16);
         for(let j=0;j<2;j++){
           const [x,y]=walk(d,z,.57+j*.32);
           batch.box(slate,x,z-.06-j*.17,y,2.29,.21,.65,0,angle);
           batch.box(snow,x,z+.062-j*.17,y,2.34,.056,.66,0,angle);
         }
       }
     }else{
       panel(d,z+1.05,w+.18,1.38,.045,trim);
       panel(d,z+1.14,w,1.2,.059,0x1b2e43);
       panel(d,z+1.2,w-.1,1.05,.075,glass);
       panel(d,z+1.89,w-.1,.35,.081,lit?0xffdd90:0x637b93);
       panel(d,z+1.14,.065,1.2,.09,trim);
       panel(d,z+1.854,w,.055,.092,trim);
       panel(d,z+.985,w+.25,.098,.107,0xc0cfdd);
       // Projecting snowy sill and shade under the lintel.
       const [x,y]=walk(d,z,.113);
       batch.box(snow,x,z+1.055,y,w+.29,.072,.206,0,Math.atan2(dy,dx));
       panel(d,z+2.434,w+.27,.061,.092,0x512d28);
       if(lit){
         for(const k of [-1,1])panel(d+k*w*.376,z+1.19,w*.114,1.06,.08,0x9b6b57);
       }
     }
   }
 }
 if(detail&&long.length>=6&&(h.ring.length===4||chalet||h.large)){
   const pt=interpolate(long.a,long.b,.71),step=min(half*.78,3);
   const x=pt[0]-long.dy*step,y=pt[1]+long.dx*step,z=roof([x,y]);
   batch.box(slate,x,z+.63,y,.57,1.66,.58);
   batch.box(0x1f2c3c,x,z+1.45,y,.75,.19,.78);
   batch.box(snow,x,z+1.584,y,.78,.093,.82);
   batch.box(0x181e24,x,z+1.27,y,.62,.18,.62);
 }
 return highest+.33;
}
