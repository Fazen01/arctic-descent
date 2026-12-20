import * as T from 'three';
import {elevation,liftLines,village,nearestPiste} from './earth.js';
import {landClass} from './range.js';
import {createPassengers} from './passengers.js';
import {guard} from './liftmodels.js';
import {carrierMesh} from './carriers.js';
import {liftById,liftGeometry,liftMotion,cableTravel,spacingOf} from './lifts.js';
import {clamp, ease, seeded, mix} from './ski.js';
import {snowMaterial,snowWeather} from './snow.js';
import {cloudGLSL} from './daylight.js';
import {driftGLSL} from './ice.js';
import {createTerrain} from './terrain.js';
import {mark} from './feel.js';
import {jumpMarkers} from './jumpmarks.js';
import {createScenery,gradeColors,clearOf,rockShape} from './scenery.js';
import {buildings,obstructs,drawBuilding as cabin,registerBuilding} from './resort.js';
import {roadPiece} from './railway.js';
// The course being built. Trees, pylons and loose rocks are reported to feel.js so the
// riding simulation can reward close calls near them.
let riding=null;
// True where another real groomed piste runs (not the one the scene is built along). No
// invented tree or boulder may stand there. Added by the riding agent when trees and
// rocks became solid.
function groomedElsewhere(c,east,north,room=2){
 const hit=nearestPiste(east,north);
 return !!hit&&!c.trail?.ways?.includes(hit.piste.id)&&Math.abs(hit.x)<hit.halfWidth+room;
}
import horizon from '../assets/horizon.png';

const {PI,sin,cos,abs,min,max}=Math;
const white=0xf5faff,steel=0x25384c,metal=0x4e6278,red=0xe83e2f,blue=0x096ace,ink=0x10243a,gold=0xffaf19;
const vector=(x,y,s)=>new T.Vector3(x,y,-s);
const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,6),axis=new T.Vector3(0,1,0);
const vertex=new T.Vector3(),normal=new T.Vector3(),rot=new T.Quaternion(),tint=new T.Color(),size=new T.Vector3();
// The smaller blocks beside the marked piste use the same chipped
// edges and snow caps as the larger rock bands around the resort.
const crags=Array.from({length:5},(_,i)=>rockShape(i+2,1));

// The colours of window panes. After dark they shine with the light inside.
const lit=new Set([0xffc252,0xfdb650,0xffc255,0xffba57]);
// Flatten small static props into one buffer per section of the mountain.
class Batch{
 constructor(course){this.course=course;this.pos=[];this.norm=[];this.col=[];this.glow=[];this.idx=[]}
 part(geo,color,pos,w,h,d,quaternion,world=false){
   if(this.course&&!world){
    const s=-pos.z,xy=this.course.xy(pos.x,s);
    pos.set(xy[0],pos.y,-xy[1]);
    const q=new T.Quaternion().setFromAxisAngle(axis,-this.course.bearing(s));
    quaternion=quaternion?q.multiply(quaternion):q;
   }
   const a=geo.attributes.position,n=geo.attributes.normal,o=this.pos.length/3;
   size.set(w,h,d);tint.set(color);
   const lamp=color===0xffe6b3?2:color===0x203749?-1:lit.has(color)?1:0;
   for(let i=0;i<a.count;i++){
    vertex.fromBufferAttribute(a,i).multiply(size);
    normal.fromBufferAttribute(n,i).divide(size).normalize();
    if(quaternion){vertex.applyQuaternion(quaternion);normal.applyQuaternion(quaternion)}
    vertex.add(pos);
    this.pos.push(vertex.x,vertex.y,vertex.z);this.norm.push(normal.x,normal.y,normal.z);
    const stone=geo.attributes.color;
    if(stone)this.col.push(stone.getX(i),stone.getY(i),stone.getZ(i));
    else this.col.push(tint.r,tint.g,tint.b);
    this.glow.push(lamp);
   }
   if(geo.index)for(const i of geo.index.array)this.idx.push(i+o);
   else for(let i=0;i<a.count;i++)this.idx.push(i+o);
 }
 box(c,x,y,s,w,h,d,z=0,ry=0){
  this.part(cube,c,vector(x,y,s),w,h,d,z||ry?rot.setFromEuler(new T.Euler(0,ry,z,'YXZ')):null);
 }
 line(c,a,b,r){
   const point=([x,y,s])=>{
    if(!this.course)return vector(x,y,s);
    const [e,n]=this.course.xy(x,s);return vector(e,y,n);
   };
   const p=point(a),end=point(b),dir=end.clone().sub(p);
   this.part(tube,c,p.lerp(end,.5),r,dir.length(),r,rot.setFromUnitVectors(axis,dir.normalize()),true);
 }
 mesh(mat){
   const geo=new T.BufferGeometry();
   for(const [name,data] of [['position',this.pos],['normal',this.norm],['color',this.col]])geo.setAttribute(name,new T.Float32BufferAttribute(data,3));
   geo.setAttribute('glow',new T.Float32BufferAttribute(this.glow,1));
   geo.setIndex(this.idx);
   const m=new T.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;
   return m;
 }
}
function boulder(b,c,x,s,r,rand){
 const y=c.height(x,s),a=rand()*6.28,shape=crags[Math.floor(rand()*crags.length)];
 const q=rot.setFromEuler(new T.Euler(rand()*.18,a,rand()*.22));
 b.part(shape,white,vector(x,y-r*.22,s),r*1.14,r*.81,r*.91,q);
}
function birch(b,c,x,s,h,rand){
 if(riding&&groomedElsewhere(riding,...(c.xy?c.xy(x,s):[x,s])))return;
 let y=c.height(x,s)-.14;
 if(riding)mark(riding,'tree',...(c.xy?c.xy(x,s):[x,s]),.18);
 const bark=0x594452;
 b.line(bark,[x,y,s],[x+.08,y+h*.77,s],h*.024);
 for(let i=0;i<7;i++){
   const f=.23+rand()*.48,a=rand()*6.28,dx=cos(a)*h*.33,dz=sin(a)*h*.33;
   let end=[x+dx,y+(f+.29)*h,s+dz];
   b.line(bark,[x+.04,y+f*h,s],end,h*.011);
   b.line(0x9b8788,end,[end[0]+dx*.4,end[1]+h*.22,end[2]-dz*.2],h*.006);
   b.line(bark,end,[end[0]-dx*.11,end[1]+h*.17,end[2]+dz*.55],h*.006);
 }
}
function plaque(parent){
 return (name,[x,n,z],angle,width)=>{
   const holder=new T.Group();
   holder.course={xy:()=>[x,n],bearing:()=>-angle};
   parent.add(holder);
   sign(holder,name,x,z,n,width,'#12324b');
 };
}
function valley(c,parent,mat){
 const rand=seeded(717),houses=new Batch(),flat={height:elevation};
 for(const house of buildings()){
   if(!c.pieces.some((a,i)=>i%6===0&&(a.x-house.east)**2+(a.y-house.north)**2<(460+house.size)**2))continue;
   if(obstructs(house,c))continue;
   cabin(houses,house,elevation,true,plaque(parent));
   registerBuilding(c,house);
 }
 if(houses.pos.length)parent.add(houses.mesh(mat));
 // WorldCover locates wooded patches. The individual stems are procedural.
 const grove=new Batch(),used=new Set();
 for(let s=0;s<c.length;s+=11){
   for(let j=0;j<20;j++){
    const side=rand()<.5?1:-1;
    const [x,y]=c.xy(side*(c.span(s)+5+rand()*172),s+rand()*12);
    if(landClass(x,y)!==10)continue;
    const key=Math.floor(x/9)+4096*Math.floor(y/9);
    if(used.has(key))continue;
    used.add(key);
    const q=c.nearest(x,y);
    if(q&&abs(q[0])<c.span(q[1])+6)continue;
    const h=1.6+rand()*2.21;
    birch(grove,flat,x,y,h,rand);
    if(rand()<.4)birch(grove,flat,x+rand()*2.4,y+1,h*.7,rand);
   }
 }
 if(grove.pos.length)parent.add(grove.mesh(mat));
 for(const line of village.lines){
   const {at,length}=line;
   const b=new Batch();
   for(let i=0;i<length;i+=5){
    const [x,y]=at(i);
    if(!c.pieces.some((a,j)=>j%7===0&&(a.x-x)**2+(a.y-y)**2<465**2))continue;
    const q=c.nearest(x,y);if(q&&abs(q[0])<c.span(q[1])+9)continue;
    roadPiece(b,line,i,elevation,plaque(parent));
   }
   if(b.pos.length)parent.add(b.mesh(mat));
 }
}
function gate(b,c,g,i){
 const {s,w}=g,col=i%2?blue:red;
 for(const d of [-1,1]){
  const x=g.x+w*d,y=c.height(x,s);
  b.line(col,[x,y-.4,s],[x,y+3.06,s],.064);
  b.box(white,x,y+.55,s,.126,.52,.126);
  b.box(col,x+d*.69,y+2.16,s,1.46,1.53,.08);
  b.box(white,x+d*.69,y+2.89,s-.043,1.46,.079,.03);
  for(const k of [-1,1])b.box(white,x+d*.73,y+2.16+k*.247,s-.055,.66,.2,.04,d*k*.82);
  b.line(col,[x+d*1.4,y+1.37,s],[x+d*1.4,y+2.92,s],.035);
 }
 // Short dashed dye line joining the pair.
 for(let x=g.x-w;x<g.x+w-.25;x+=.64){
   b.box(col,x+.15,c.height(x+.15,s)+.026,s,.37,.025,.13);
 }
}
function tower(b,x,s,y,h,angle,tow,height){
 if(riding)mark(riding,'pylon',x,s,tow?.22:.4);
 const at=(d,z,f=0)=>[x+cos(angle)*d+sin(angle)*f,z,s-sin(angle)*d+cos(angle)*f];
 const zinc=0x87919b,iron=0x343b44;
 if(tow){
   b.line(iron,at(0,y-.8),at(0,h),.138);
   // Galvanised ladder on the uphill side, starting above the cushion.
   for(const d of [-.154,.154])b.line(zinc,at(d,y+1.79,.325),at(d,h+.39,.325),.019);
   for(let z=y+1.91;z<h;z+=.31)b.line(zinc,at(-.162,z,.325),at(.162,z,.325),.019);
   for(const z of [y+1.94,y+3.46,h-.34]){
     b.line(steel,at(0,z-.054),at(0,z+.054),.156);
     b.line(zinc,at(0,z+.032),at(0,z+.05),.161);
     for(const side of [-1,1]){
       b.line(iron,at(.072*side,z,.084),at(.154*side,z,.325),.023);
       b.line(zinc,at(.068*side,z,-.107),at(.068*side,z,-.16),.024);
     }
   }
 }else{
   // Open, tapering steel trestle with alternating diagonals.
   const corner=(d,f,t)=>at(d*(.66-.42*t),mix(y-.45,h,t),f*(.57-.36*t));
   for(const d of [-1,1])for(const f of [-1,1]){
     b.line(iron,corner(d,f,0),corner(d,f,1),.072);
     for(let j=0;j<9;j++){
       const t=j/9;
       const a=corner(d,f,t),u=corner(-d,f,t),v=corner(d,-f,t);
       if(d===1)b.line(zinc,a,u,.028);
       if(f===1)b.line(zinc,a,v,.028);
       b.line(steel,a,corner(j%2?-d:d,j%2?f:-f,t+1/9),.035);
     }
   }
 }
 b.box(iron,x,h,s,4.95,.22,.38,0,-angle);
 b.box(zinc,x,h+.13,s,5.08,.06,.47,0,-angle);
 guard(b,x,y,s,angle,tow?'tow':'trestle',height);
 for(const d of [-1,1]){
   b.line(iron,at(0,h-1.6),at(1.7*d,h),.075);
   // Two pivoting rocker beams hold the sheaves. The exposed hub and
   // rubber groove stay visible on both sides of the cable.
   for(const f of [-.408,.408]){
     b.box(steel,...at(2.1*d,h-.21,f),.22,.09,.76,0,-angle);
     b.line(iron,at(1.94*d,h-.19,f),at(2.24*d,h-.19,f),.078);
     b.line(zinc,at(1.92*d,h-.19,f),at(2.28*d,h-.19,f),.044);
   }
   for(const k of [-.61,-.205,.205,.61]){
     const z=h+.006;
     b.line(ink,at(2.1*d-.087,z,k),at(2.1*d+.087,z,k),.174);
     b.line(zinc,at(2.1*d-.106,z,k),at(2.1*d+.106,z,k),.113);
     b.line(steel,at(2.1*d-.127,z,k),at(2.1*d+.127,z,k),.065);
     b.line(zinc,at(2.1*d-.14,z,k),at(2.1*d+.14,z,k),.031);
     b.line(iron,at(2.1*d,z-.1,k),at(2.1*d,h-.2,k*.67),.034);
   }
   for(const f of [-.63,.63]){
     b.line(zinc,at(d*1.65,h,f),at(d*1.65,h+.82,f),.024);
     b.line(zinc,at(0,h+.82,f),at(d*1.65,h+.82,f),.024);
   }
 }
}
// A low return wheel spans the two cable ends. If a groomed approach
// crosses the terminal, keep the posts out of the approach.
function terminal(b,t,tow,clear,height){
 const {x,y,h,angle}=t,r=liftMotion.offset;
 const at=(u,v,z)=>[x+cos(angle)*u+sin(angle)*v,h+z,y-sin(angle)*u+cos(angle)*v];
 b.box(steel,x,h+.19,y,1.27,.53,1.66,0,-angle);
 b.box(tow?0x8e3727:0x9a3931,x,h+.61,y,tow?2.45:5,.72,tow?1.83:4.7,0,-angle);
 b.box(white,x,h+1.02,y,tow?2.58:5.18,.16,tow?1.99:4.82,0,-angle);
 let post=[x,h+.33,y];
 if(!clear){
   // A cantilever on the uphill side keeps the wheel supported without
   // leaving a post in the piste where the lift and run converge.
   let best=-Infinity;
   for(const side of [-1,1])for(const v of [-1,1]){
     const candidate=at(side*5,v*3,.33);
     const hit=nearestPiste(candidate[0],candidate[2]);
     const gap=hit?abs(hit.x):48;
     if(gap>best){best=gap;post=candidate}
   }
   b.line(steel,at(0,0,.33),post,.22);
 }
 const [e,,n]=post,z=elevation(e,n);
 b.line(steel,post,[e,z-.8,n],tow?.25:.39);
 guard(b,e,z,n,angle,tow?'drive':'chairDrive',height);
 for(const a of [1.84,2.48]){
   b.line(metal,[e,z+a-.04,n],[e,z+a+.04,n],tow?.268:.407);
   b.line(steel,[e,z+a,n],[e,z+a+.014,n],tow?.273:.412);
 }
 // Bolted gear case, vents, a shallow lip of snow over the housing.
 const w=tow?2.45:5,d=tow?1.83:4.7;
 for(const side of [-1,1]){
   // Put the ventilation grilles on the sides, clear of the nameplate.
   b.box(ink,...at(side*(w/2+.01),0,.628),.025,.385,d*.57,0,-angle);
   for(let i=0;i<6;i++)b.box(metal,...at(side*(w/2+.03),0,.48+.058*i),.048,.024,d*.56,0,-angle);
   b.box(steel,...at(0,side*(d/2+.012),.926),w*1.04,.061,.084,0,-angle);
   b.box(0x5d2924,...at(0,side*(d/2+.01),.31),w,.052,.043,0,-angle);
   for(const j of [-1,1]){
     b.line(metal,at(side*w*.48,j*d*.495,.27),at(side*w*.48,j*d*.495,.965),.035);
     b.line(white,at(side*w*.46,j*d*.5,.828),at(side*w*.46,j*(d*.5+.036),.828),.023);
   }
   b.line(metal,at(side*r-.2,0,-.17),at(side*r+.2,0,-.17),.16);
 }
}
// The return sheave turns at the cable speed. Keep its axis and drive
// housing fixed, with a dark groove between two rims and a bolted hub.
function bullwheel(t,mat,group){
 const b=new Batch(),r=liftMotion.offset;
 const ring=(a,r,y)=>[r*cos(a),y,r*sin(a)];
 for(let i=0;i<36;i++){
   const a=i*PI/18,next=a+PI/18;
   for(const z of [-.068,.068])b.line(metal,ring(a,r,z),ring(next,r,z),.048);
   b.line(ink,ring(a,r,0),ring(next,r,0),.045);
   if(i%4===0){
     b.line(steel,ring(a,.25,0),ring(a,r-.04,0),.069);
     b.line(metal,ring(a,.7,0),ring(next+.16,r-.04,0),.025);
     b.line(white,ring(a,.26,-.19),ring(a,.26,-.14),.036);
   }
 }
 b.line(ink,[0,-.16,0],[0,.16,0],.35);
 b.line(metal,[0,-.21,0],[0,-.14,0],.16);
 const wheel=b.mesh(mat);wheel.position.set(t.x,t.h,-t.y);group.add(wheel);
 return wheel;
}
// Mount the name on the fixed drive housing, leaving both sides of
// the loading area open. The wheel turns underneath it.
function stationName(t,lift,parent){
 const d=lift.tow?.976:2.416;
 const x=t.x-sin(t.angle)*d,n=t.y-cos(t.angle)*d;
 plaque(parent)(lift.name,[x,n,t.h+.61],-t.angle,lift.tow?2.16:2.84);
}
function finishCrowd(b,c,rng){
 const L=c.trail.length;
 const palette=[0xff6724,0x066aad,0xbb2c29,0x196761,0xeaab23,0x8c334f,0x212944];
 for(const d of [-1,1]){
   for(let j=0;j<20;j++){
    const s=L-3-rng()*26,x=c.center(s)+d*(17.1+rng()*3.5),y=c.height(x,s);
    const coat=palette[Math.floor(rng()*palette.length)],h=.84+rng()*.23;
    b.box(coat,x,y+1.05*h,s,.48,.68*h,.37);
    b.box(steel,x,y+1.46*h,s,.31,.33*h,.31);
    b.box(palette[j%7],x,y+1.66*h,s,.36,.15,.37);
    for(let i of [-1,1]){
     b.line(ink,[x+.112*i,y+.77*h,s],[x+.154*i,y-.1,s],.089);
     b.line(coat,[x+.18*i,y+1.29*h,s],[x+.36*i,y+(rng()>.52?1.69:.92)*h,s-.15],.083);
    }
   }
   for(let j=0;j<3;j++){
    const s=L-39+j*17,x=c.center(s)+15.6*d,y=c.height(x,s);
    b.line(steel,[x,y-.45,s],[x,y+6.85,s],.059);
    b.box(0x0667ab,x+1.3*d,y+5.88,s,2.6,1.63,.045);
    b.box(0xffcb16,x+1.3*d,y+5.88,s,2.6,.32,.067);
    b.box(0xffcb16,x+.974*d,y+5.88,s,.32,1.63,.072);
   }
 }
}
function liftCars(c,mat,group,everywhere,height){
 const lines=[],passengers=createPassengers(group);
 for(const l of liftLines){
   const {tow}=l;
   // On the open mountain every lift stands; a race builds only the ones near its piste.
   const near=everywhere||c.pieces.some((a,i)=>i%8===0&&l.pts.some(([x,y])=>(x-a.x)**2+(y-a.y)**2<400**2));
   if(!near)continue;
   // One cable layout shared with the lift ride (src/lifts.js): low station terminals at both ends.
   const geo=liftGeometry(l),{towers,n,step,position}=geo,lift=liftById(l.id);
   if(everywhere)stationName(towers[0],lift,group);
   const wheels=[towers[0],towers[n]].map(t=>bullwheel(t,mat,group));
   // A single bounding sphere for a kilometre of cable forced all the
   // towers into both the colour and shadow passes. Split at supports,
   // keeping the exact original sag samples on each side of the join.
   const frames=new T.Group();group.add(frames);
   const stride=3;
   for(let first=0;first<n;first+=stride){
    const b=new Batch(),last=min(first+stride,n);
    for(let i=first;i<last+(last===n?1:0);i++){
     const t=towers[i];
     const {x,y,ground,h,angle}=t;
     const q=c.nearest(x,y);
     const clear=(!q||abs(q[0])>c.span(q[1]))&&!groomedElsewhere(c,x,y);
     if(t.station)terminal(b,t,tow,clear,height);
     else if(clear)tower(b,x,y,ground,h-.18,angle,tow,height);
    }
    for(const d of [-1,1]){
     let prev=null;
     for(let i=first*5;i<=last*5;i++){
       const {x,y,z}=position(d,i*step/5);
       if(prev)b.line(ink,prev,[x,z,y],tow?.022:.027);
       prev=[x,z,y];
     }
    }
    frames.add(b.mesh(mat));
   }
   // Reuse the same carrier geometry on the return side. Empty
   // chairs face downhill with the bar up and the tow line retracted.
   const cars=[];
   for(let i=0;i<15;i++){
     if(tow){
       const car=carrierMesh('reel'),handle=carrierMesh(lift.kind),stem=carrierMesh('stem');
       const cord=new T.Mesh(new T.CylinderGeometry(.013,.013,1,6),new T.MeshLambertMaterial({color:ink}));
       car.add(handle,stem,cord);group.add(car);
       cars.push({car,handle,stem,cord});
     }else{
       const car=carrierMesh('chair',lift.seats);group.add(car);cars.push({car});
     }
   }
   lines.push((ex,ny,time,limit,rider,visible)=>{
    let m=Infinity,at=0;
    for(let i=0;i<=n;i++){
     const a=towers[i],r=(a.x-ex)**2+(a.y-ny)**2;
     if(r<m){m=r;at=i*step}
    }
    frames.visible=m<(limit+40)**2;
    const spacing=spacingOf(lift),arc=PI*liftMotion.offset;
    const travel=rider?.id===lift.id?rider.u-rider.serial*spacing:cableTravel(time,spacing);
    for(const wheel of wheels){
      wheel.visible=frames.visible;
      wheel.rotation.y=travel/liftMotion.offset;
    }
    // Fit a whole number of carriers into the circuit. Distribute the
    // leftover distance on the empty strand so both wheels stay in sync.
    const emptyLength=Math.round(2*(geo.total+arc)/spacing)*spacing-geo.total-2*arc;
    const scale=geo.total/emptyLength;
    const offset=(travel+arc)%spacing;
    if(m<170**2)passengers.line({geo,lift},at,time,rider,ex,ny,visible);
    cars.forEach(({car,handle,stem,cord},i)=>{
     const d=-1,s=(spacing*(Math.round((at/scale+offset)/spacing)+i-7)-offset)*scale;
     car.visible=s>=0&&s<n*step&&m<170**2;
     if(!car.visible)return;
     const {x,y,z,angle}=position(d,s);
     if(visible&&!visible(x,z-1.8,y,3)){car.visible=false;return}
     car.position.set(x,z,-y);car.rotation.y=PI-angle;
     if(tow){
       const reach=clamp(z-height(x,y)-.83,1.66,2.3);
       const free=reach-1.1-.478;
       handle.position.y=-reach;
       stem.position.y=.55-reach;stem.scale.y=1.1;
       cord.position.y=-.478-free*.5;cord.scale.y=free;
     }
    });
   });
 }
 return (...args)=>{lines.forEach(f=>f(...args));passengers.finish()};
}
function sign(group,text,x,y,s,w,color,banner=false){
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=160;
 const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,768,160);
 ctx.fillStyle='#fffbec';
 if(banner){
  for(let i=0;i<4;i++)for(let j=0;j<4;j++)if((i+j)%2===0){
    ctx.fillRect(i*40,j*40,40,40);ctx.fillRect(608+i*40,j*40,40,40);
  }
 }else{
   ctx.lineWidth=9;ctx.strokeStyle='#fff9eb';ctx.strokeRect(4,4,760,152);
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=(banner?'122':'90')+'px Race';
 ctx.fillText(text.toUpperCase(),384,77,banner?400:692);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
 const mesh=new T.Mesh(new T.PlaneGeometry(w,w/4.8),new T.MeshBasicMaterial({map:tex}));
 const [east,north]=group.course.xy(x,s);
 mesh.position.set(east,y,-north);mesh.rotation.y=-group.course.bearing(s);group.add(mesh);
}

function stoneMaterial(shadows){
 const material=new T.MeshLambertMaterial({vertexColors:true});
 material.onBeforeCompile=shader=>{
  const {slabColor,slabNormal,snowNormal}=shadows.uniforms;
  Object.assign(shader.uniforms,{slabColor,slabNormal,snowNormal});
  shader.vertexShader='varying vec3 rockSite;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   #ifdef USE_INSTANCING
    rockSite=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
   #else
    rockSite=(modelMatrix*vec4(position,1.)).xyz;
   #endif
  `);
  shader.fragmentShader='varying vec3 rockSite; uniform sampler2D slabColor, slabNormal, snowNormal;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 face=normalize(cross(dFdx(rockSite),dFdy(rockSite)));
   vec3 axes=pow(abs(face),vec3(3.));
   axes/=max(.001,axes.x+axes.y+axes.z);
   vec3 p=rockSite*.37;
   vec3 albedo=axes.x*texture2D(slabColor,p.zy).rgb+axes.y*texture2D(slabColor,p.xz).rgb+axes.z*texture2D(slabColor,p.xy).rgb;
   vec3 cracks=axes.x*texture2D(slabNormal,p.zy).rgb+axes.y*texture2D(slabNormal,p.xz).rgb+axes.z*texture2D(slabNormal,p.xy).rgb;
   cracks=cracks*2.-1.;
   float minerals=dot(albedo,vec3(.26,.64,.1));
   float cover=vColor.b+.16*face.y+.46*(minerals-.47)+.32*cracks.y;
   float dark=1.-smoothstep(.48,.62,cover);
   float relief=clamp(.07+minerals*1.94+.41*cracks.x,.26,2.);
   vec2 grains=texture2D(snowNormal,p.xz).rg*2.-1.;
   diffuseColor.rgb=mix(vec3(.57,.71,.88)*(.98+.19*grains.y),vec3(.063,.074,.091)*relief,dark);
  `).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   vec3 facet=mat3(viewMatrix)*face;
   normal=normalize(mix(normal,facet,dark*.48)+dark*(viewMatrix[0].xyz*cracks.x+viewMatrix[1].xyz*cracks.y)*.83);
  `).replace('#include <fog_fragment>',`
   float fade=smoothstep(fogFar*.53,fogFar*.93,length(vViewPosition));
   if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))<fade)discard;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.42*fade);
  `);
 };
 return material;
}
export function buildMountain(c,parent,shadows){
 riding=c;
 // An open course (off-piste Free ski, offpiste.js) has no piste of its own. Its ground is
 // drawn wherever the rider goes, and the scenery is built along its guide: the course of
 // the piste the run starts on.
 const whole=c;c=c.guide??c;
 const L=c.trail.length,mat=new T.MeshLambertMaterial({vertexColors:true}),snow=snowMaterial(shadows);
 const rand=seeded(223+c.trail.seed),side=c.trail.side,sections=[];
 mat.onBeforeCompile=shader=>{
  // Use world-space grain so the timber, glass and roof snow can share
  // the existing batched geometry and light sources.
  shader.uniforms.snowWeather=snowWeather;
  shader.uniforms.snowNormal=shadows.uniforms.snowNormal;
  const vary='varying float lamp; varying vec3 site;\n';
  shader.vertexShader='attribute float glow;\n'+vary+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   lamp=glow;
   site=(modelMatrix*vec4(position,1.)).xyz;
  `);
  shader.fragmentShader='uniform vec4 snowWeather; uniform sampler2D snowNormal;\n'+vary+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   if(lamp < -3.5){
     // Creased PVC catches a soft, wide glint at glancing angles.
     vec3 eye=normalize(vViewPosition);
     vec2 uv=vec2(site.x+.63*site.z,site.y+.12*site.z);
     vec2 grain=texture2D(snowNormal,uv*.45).rg-.5;
     float edging=pow(1.-abs(dot(eye,normal)),3.);
     normal=normalize(normal+.11*(viewMatrix[0].xyz*grain.x+viewMatrix[1].xyz*grain.y));
     diffuseColor.rgb*=.96+.16*grain.g;
     totalEmissiveRadiance+=vec3(.09,.095,.11)*edging*(1.-snowWeather.z);
   }else if(lamp < -2.5){
     vec2 drift=texture2D(snowNormal,site.xz*.19).rg-.5;
     float wind=sin(site.x*.81+site.z*.73+.47*sin(site.z));
     diffuseColor.rgb*=.978+.032*wind+.39*drift.g;
     normal=normalize(normal+.37*(viewMatrix[0].xyz*drift.x+viewMatrix[2].xyz*drift.y));
   }else if(lamp < -1.5){
     // Direction of the wall in the horizontal plane.
     vec3 across=normalize(vec3(normal*mat3(viewMatrix)).zyx*vec3(1.,0.,-1.)+vec3(.0001));
     float u=dot(site,across);
     float seam=u*4.38+.015*sin(site.y*2.7+u);
     float board=fract(sin(floor(seam)*1.712)*153.14);
     float fibers=sin(seam*47.+1.8*sin(site.y*1.3+seam*3.));
     float close=1.-smoothstep(.026,.25,fwidth(seam));
     diffuseColor.rgb*=.93+.116*board+.057*fibers*close;
   }else if(abs(lamp)>.5){
     vec3 eye=normalize(vViewPosition);
     vec3 ray=reflect(-eye,normal)*mat3(viewMatrix);
     float horizon=smoothstep(.04,.21,ray.y+.045*sin(ray.x*21.));
     float glancing=pow(1.-abs(dot(eye,normal)),3.);
     vec3 sky=mix(vec3(.13,.185,.245),vec3(.34,.48,.68),horizon);
     totalEmissiveRadiance+=sky*(.19+.52*glancing)*(1.-snowWeather.z);
     if(lamp>1.5)totalEmissiveRadiance+=vColor.rgb*1.48;
     else if(lamp>0.)totalEmissiveRadiance+=vColor.rgb*snowWeather.z*1.7;
   }
  `).replace('#include <fog_fragment>',`
   float drop=smoothstep(fogFar*.57,fogFar*.98,length(vViewPosition));
   vec2 px=gl_FragCoord.xy;
   if(fract(52.982*fract(dot(px,vec2(.06711,.005838))))<drop)discard;
   gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.49*drop);
  `);
 };
 // ridersview.js draws the simulated skiers in every mode. The guide
 // piste must not create a second set of decorative riders.
 const ground=createTerrain(whole,snow,parent,landClass);
 // On the open mountain the rider can go anywhere, so trees, rocks, buildings, the road and the
 // markers of every piste come from scenery.js, tile by tile. A race keeps the scenery built
 // along its own piste.
 const open=!!whole.open;
 const drawn=(east,north)=>{const q=whole.nearest(east,north),h=elevation(east,north);return q?whole.height(q[0],q[1],h):h};
 const rockMaterial=stoneMaterial(shadows);
 const scenery=open?createScenery(whole,parent,{material:mat,rockMaterial,contacts:snow.contacts,landClass,height:drawn,Batch,cabin,roadPiece,sign,plaque}):null;
 if(!open)valley(c,parent,mat);
 for(let start=-36;start<L+100;start+=108){
   const end=start+108,section=new T.Group();parent.add(section);sections.push({section,start,end});
   section.course=c;
   const b=new Batch(c),inSection=s=>s>=start&&s<end;
   const slabs=new Batch(c);
   for(const obj of c.rocks)if(inSection(obj.s))boulder(slabs,c,obj.x,obj.s,obj.r,rand);
   if(!c.free)c.gates.forEach((g,i)=>{if(inSection(g.s))gate(b,c,g,i)});
   // Slender piste markers, paired windswept rocks and a few leafless birches.
   for(let s=max(0,start);!open&&s<min(L+6,end);s+=18){
    for(const d of [-1,1]){
      const x=c.center(s)+d*c.span(s),y=c.height(x,s);
      // Marker poles in the colour of the piste's grade, the right-hand one with an orange top.
      b.line(gradeColors[c.trail.grade]??0xee4627,[x,y-.26,s],[x,y+1.62,s],.04);
      b.box(d>0?0xff8a1f:white,x,y+1.5,s,.091,.26,.091);
      for(let j=0;j<3;j++){
       const rr=rand(),xx=x+d*(3+rand()*22),ss=s+rand()*18;
       const [wx,wy]=c.xy(xx,ss);
       const crag=landClass(wx,wy)===60||abs(elevation(wx,wy)-elevation(wx+3,wy-1))>1.3;
       if((crag||rr<.31)&&clearOf(wx,wy,2)&&!groomedElsewhere(c,wx,wy)){
        boulder(slabs,c,xx,ss,crag?.52+rr*2.33:.21+rr*1.1,rand);
        mark(c,'rock',wx,wy,(crag?.52+rr*2.33:.21+rr*1.1)*.5);
       }
      }
    }
    if(rand()<.22&&c.base(s)<610){
      for(let j=0;j<3;j++)birch(b,c,c.center(s)-side*(c.span(s)+3+rand()*13),s+rand()*7,1+rand()*1.7,rand);
    }
    if(s===36&&s<L-75){
      const x=c.center(s)-side*(c.span(s)+3.2),y=c.height(x,s);
      b.box(steel,x,y+1.15,s,.13,2.57,.14);
      sign(section,(c.trail.legs?'':c.trail.id+'   ')+c.trail.name,x,y+2.56,s,4.75,['#088454','#0675c8','#cc2e2c','#112239'][c.trail.grade]);
    }
   }
   if(!c.free&&inSection(L)){
    finishCrowd(b,c,rand);
    const x=c.center(L),y=c.height(x,L);
    for(const d of [-1,1]){
     b.box(ink,x+12*d,y+2.9,L,1.08,7.7,1.06);
     b.box(red,x+12*d,y+1.5,L,1.15,4,1.15);
     for(let k=0;k<14;k++){
       const ss=L-55+k*5,xx=c.center(ss)+d*16,yy=c.height(xx,ss);
       b.box(red,xx,yy+.82,ss,.084,2.22,.11);
       if(k<13)for(const h of [.46,1.48]){
         const next=c.center(ss+5)+d*16;
         b.line(red,[xx,yy+h,ss],[next,c.height(next,ss+5)+h,ss+5],.038);
       }
     }
    }
    sign(section,'Mål',x,y+6.6,L-.5,25.2,'#0c2946',true);
    b.box(ink,x,y+6.6,L,25.2,5.25,.68);
    for(let i=-24;i<24;i++)for(let k=0;k<2;k++){
     const xx=x+i*.5,ss=L+.5*k;
     b.box((i+k)%2?ink:white,xx,c.height(xx,ss)+.03,ss,.5,.05,.5);
    }
   }
   if(slabs.pos.length)section.add(slabs.mesh(rockMaterial));
   if(b.pos.length)section.add(b.mesh(mat));
 }
 const lift=liftCars(c,mat,parent,open,drawn);
 parent.add(jumpMarkers(whole));   // poles beside the natural jumps (jumps.js)
 // s and across place the rider on the course. The ground is drawn around that point.
 return (s,time,eco,across=0,rider,visible)=>{
   const [x,y]=whole.xy(across,s),limit=eco?255:445;
   lift(x,y,time,limit,rider,visible);ground.update(x,y,limit);scenery?.update(x,y,limit);
   // On an open course s is not a distance along the piste, so its sections stay switched on.
   for(const {section,start,end} of sections)section.visible=whole!==c||(end>s-15&&start<s+(eco?240:440));
 };
}

export function createSky(){
 const texture=new T.TextureLoader().load(horizon);
 texture.colorSpace=T.SRGBColorSpace;
 const material=new T.ShaderMaterial({
  uniforms:{art:{value:texture},climate:{value:0},time:{value:0},glow:{value:0},pulse:{value:1},toSun:{value:new T.Vector3()}},
  vertexShader:`varying vec3 dir,worldRay;
  void main(){dir=position;worldRay=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:`uniform sampler2D art;uniform float climate;uniform float time;uniform float glow;uniform float pulse;uniform vec3 toSun;varying vec3 dir;
  varying vec3 worldRay;
  ${driftGLSL}
  ${cloudGLSL}
  float random(vec2 p){return fract(sin(dot(p,vec2(53.431,91.3)))*39389.2);}
  void main(){
    vec3 n=normalize(dir);
    float altitude=asin(n.y);
    // The solar disc in the sky panorama sits at UV (.273, .746).
    float theta=atan(n.x,-n.z)-atan(toSun.x,-toSun.z);
    float low=climate==1.?1.:0.;
    vec2 p=vec2(.273+theta/3.14159265,.624+altitude*mix(.322,.51,low));
    p.x=1.-abs(mod(p.x,2.)-1.);
    // Sample the clouds around the painted glow. Use one circular sun at
    // the same elevation as the light, even when looking back uphill.
    float halo=length((p-vec2(.273,.746))*vec2(2.6,1.));
    vec3 col=texture2D(art,clamp(p,vec2(.001,.622),vec2(.999))).rgb;
    vec3 clearSky=texture2D(art,vec2(p.x+.125,clamp(p.y,.622,.999))).rgb;
    col=mix(clearSky,col,smoothstep(.062,.16,halo));
    float radius=distance(n,toSun);
    col+=mix(vec3(.53,.69,.79),vec3(1.,.51,.19),low)*(.39*exp(-radius*7.)+.64*exp(-radius*30.));
    col=mix(col,vec3(1.22,1.12,.96),1.-smoothstep(.012,.014,radius));
    col=mix(vec3(.71,.81,.94),col,smoothstep(-.06,.067,n.y));
      // The clear Arctic horizon is much paler than the sky overhead.
      if(climate==0.){
        float haze=exp(-max(0.,n.y)*5.7);
        vec3 blue=mix(vec3(.026,.102,.298),vec3(.57,.74,.915),haze);
        col=mix(col*vec3(.86,.91,1.),blue,.68);
      }
    float facing=max(1.-radius*radius*.5,0.);
    if(climate==1.){
      // Low sun: gold along the horizon toward the sun, deepening to violet overhead.
      col=col*vec3(1.14,.91,.86)+vec3(.07,.012,.02);
      float low=1.-smoothstep(0.,.3,n.y),side=.25+.75*facing*facing;
      col+=vec3(.5,.2,.05)*low*low*side*.55;
      col*=mix(vec3(.8,.8,1.06),vec3(1.),low);
    }
    // Break the underside into smaller sunlit wisps. Fade the layer
    // into the horizon before the plane projection becomes edge-on.
    if(climate<2.){
      vec2 uv=cloudPlane(cameraPosition,normalize(worldRay));
      float cover=cloudLayer(uv);
      float wisp=drift(uv/vec2(139.,61.)+cover*2.);
      float fray=drift(uv/vec2(60.,27.)+1.6*wisp);
      float vapour=cover+.13*(wisp-.5)+.086*(fray-.5);
      float veil=smoothstep(.482,.75,vapour)*smoothstep(.034,.185,n.y);
      float edge=1.-smoothstep(.57,.81,vapour);
      float forward=pow(facing,7.);
      vec3 cloud=mix(vec3(.34,.472,.655),vec3(.87,.916,.98),.65*edge+.24*fray+.35*forward);
      cloud+=vec3(.32,.23,.15)*forward*edge;
      cloud*=mix(vec3(1.),vec3(1.09,.77,.624),low);
      col=mix(col,cloud,veil*(.69-.34*low)*smoothstep(.018,.18,radius));
    }
    // Glare around the sun.
    col+=vec3(1.,.86,.62)*glow*(pow(facing,220.)*.45+pow(facing,28.)*.2+pow(facing,5.)*.07)*smoothstep(-.02,.05,n.y);
    if(climate==2.) col=mix(col,mix(vec3(.43,.53,.67),vec3(.5,.6,.74),smoothstep(0.,.5,n.y)),.84);
    if(climate==3.){
      float x=atan(n.x,-n.z),y=asin(n.y);
      float sky=smoothstep(.04,.088,y);
      vec3 night=mix(vec3(.021,.088,.148),vec3(.002,.008,.039),smoothstep(.03,.37,y));
      vec2 uv=vec2(x,y)*164.;
      float stars=step(.987,random(floor(uv)))*(1.-smoothstep(.02,.18,length(fract(uv)-.5)));
      night+=stars*(.44+.25*sin(time+30.*x));
      // Two curtains of northern lights, the higher one fainter. Each hangs
      // from a wandering lower edge in fine rays that shimmer and drift,
      // green below and violet toward the top.
      vec3 lights=vec3(0.);
      // Below the horizon the ground hides the sky, so nothing is worked out there.
      if(sky>0.)for(int k=0;k<2;k++){
        float f=float(k);
        float phase=x*(6.-2.3*f)+sin(x*(4.5+1.9*f)+time*(.12+.05*f))*1.8+f*2.1;
        float edge=.13+.12*f+.072*sin(phase+time*.18)+.017*cos(x*18.+1.+f)+.022*cos(phase*3.+1.);
        float h=y-edge;
        float rays=.68+.17*sin(x*137.+time*.5+f)+.08*sin(x*531.+time*.15)+.1*sin(x*61.-time*.9+3.*f);
        float ribbon=smoothstep(-.025,.018,h)*exp(-max(0.,h)*(13.-4.5*f))*rays;
        lights+=mix(vec3(.018,.83,.49),vec3(.24,.065,.66),smoothstep(.01,.17+.06*f,h))*ribbon*(1.-.5*f);
        lights+=vec3(.016,.14,.12)*exp(-abs(h)*13.)*(1.-.5*f);
      }
      night+=lights*pulse;
      col=mix(col*vec3(.06,.17,.32),night,sky);
    }
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`,side:T.BackSide,depthWrite:false,depthTest:true
 });
 const sky=new T.Mesh(new T.SphereGeometry(100,48,28),material);
 // The vertex shader pins the dome to the far plane. Let the opaque
 // mountains reject the covered pixels before shading clouds or aurora.
 // Transparent birches are still composited over the finished background.
 sky.renderOrder=10;sky.frustumCulled=false;return sky;
}
