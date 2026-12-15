import * as T from 'three';
import {elevation,liftLines,village,nearestPiste} from './earth.js';
import {landClass} from './range.js';
import {liftGeometry,liftMotion} from './lifts.js';
import {clamp, ease, seeded, mix} from './ski.js';
import {snowMaterial,snowWeather} from './snow.js';
import {createTerrain} from './terrain.js';
import {mark} from './feel.js';
import {jumpMarkers} from './jumpmarks.js';
import {createScenery,gradeColors,clearOf} from './scenery.js';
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
// Reuse a few angular, fractured outcrop shapes with separate snow caps.
function outcrop(seed){
 const geo=new T.IcosahedronGeometry(1,1),p=geo.attributes.position;
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const r=.97+.18*sin(seed+x*7+z*2.7+y*4)+.09*cos(seed*3+9.1*z-y*8);
   p.setXYZ(i,x*r+.14*y,y*(.95+.13*r)+.18*x,z*r);
 }
 geo.computeVertexNormals();
 const cap=geo.clone(),v=cap.attributes.position;
 for(let i=0;i<v.count;i++){
   const y=v.getY(i),x=v.getX(i),z=v.getZ(i);
   v.setXYZ(i,x*.94,.32+.77*y+.123*sin(z*3.1+x*4+seed),z*.94);
 }
 cap.computeVertexNormals();
 return [geo,cap];
}
const crags=Array.from({length:6},(_,i)=>outcrop(i+2));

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
   const lamp=lit.has(color)?1:0;
   for(let i=0;i<a.count;i++){
    vertex.fromBufferAttribute(a,i).multiply(size);
    normal.fromBufferAttribute(n,i).divide(size).normalize();
    if(quaternion){vertex.applyQuaternion(quaternion);normal.applyQuaternion(quaternion)}
    vertex.add(pos);
    this.pos.push(vertex.x,vertex.y,vertex.z);this.norm.push(normal.x,normal.y,normal.z);
    this.col.push(tint.r,tint.g,tint.b);this.glow.push(lamp);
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
 const y=c.height(x,s),h=r*(.37+rand()*.53),d=r*(.77+rand()*.51);
 const angle=rand()*6.2,rock=rand()<.4?0x435573:0x303f53;
 const q=rot.setFromEuler(new T.Euler(rand()*.29,angle,rand()*.36));
 const [base,cap]=crags[Math.floor(rand()*crags.length)];
 b.part(base,rock,vector(x,y-.07,s),r,h,d,q);
 b.part(cap,0xe5f2ff,vector(x-.067*r,y+h*.19,s),r*.97,h,d,q);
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
    roadPiece(b,line,i);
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
function tower(b,x,s,y,h,angle,tow){
 if(riding)mark(riding,'pylon',x,s,tow?.22:.4);
 const offset=d=>[x+cos(angle)*d,s-sin(angle)*d];
 b.line(metal,[x,y-1,s],[x,h,s],tow?.143:.263);
 b.box(steel,x,h,s,4.9,.26,.4,0,-angle);
 b.box(0xf95422,x,y+.8,s,.72,2.55,.72);
 for(const d of [-1,1]){
  const [u,v]=offset(1.7*d),[p,q]=offset(2.1*d);
  b.line(metal,[x,h-1.6,s],[u,h,v],.082);
  b.box(metal,p,h+.14,q,.38,.28,1.65,0,-angle);
 }
}
// A low return wheel spans the two cable ends. If a groomed approach
// crosses the terminal, keep the posts out of the approach.
function terminal(b,t,tow,clear){
 const {x,y,h,angle}=t,r=liftMotion.offset;
 const at=(u,v,z)=>[x+cos(angle)*u+sin(angle)*v,h+z,y-sin(angle)*u+cos(angle)*v];
 const wheel=a=>at(r*cos(a),r*sin(a),0);
 for(let i=0;i<24;i++){
   const a=i*PI/12;
   b.line(steel,wheel(a),wheel(a+PI/12),.109);
   if(i%3===0)b.line(metal,at(0,0,.02),wheel(a),.068);
 }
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
 b.box(0xf37825,e,z+.77,n,.91,1.93,.91,0,-angle);
}
function riderOnLift(b,x,y,col){
 b.box(col,x,y+1.04,0,.4,.59,.275);
 b.box(ink,x,y+1.49,0,.29,.3,.28);
 for(const d of [-1,1]){
  b.line(steel,[x+.1*d,y+.81,0],[x+.155*d,y+.093,0],.082);
  b.box(0xea4a2d,x+.156*d,y+.057,0,.094,.069,1.68);
  b.line(col,[x+d*.205,y+1.22,0],[x+.3*d,y+.86,-.25],.075);
 }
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
function liftCars(c,mat,group,everywhere=false){
 const lines=[],rand=seeded(71);
 for(const l of liftLines){
   const b=new Batch(),{length:L,tow}=l;
   // On the open mountain every lift stands; a race builds only the ones near its piste.
   const near=everywhere||c.pieces.some((a,i)=>i%8===0&&l.pts.some(([x,y])=>(x-a.x)**2+(y-a.y)**2<400**2));
   if(!near)continue;
   // One cable layout shared with the lift ride (src/lifts.js): low station terminals at both ends.
   const {towers,n,step,position}=liftGeometry(l);
   for(const t of towers){
     const {x,y,ground,h,angle}=t;
     const q=c.nearest(x,y);
     const clear=(!q||abs(q[0])>c.span(q[1]))&&!groomedElsewhere(c,x,y);
     if(t.station)terminal(b,t,tow,clear);
     else if(clear)tower(b,x,y,ground,h-.18,angle,tow);
   }
   for(const d of [-1,1]){
    let prev=null;
    for(let i=0;i<=n*5;i++){
     const {x,y,z}=position(d,i*step/5);
     if(prev)b.line(ink,prev,[x,z,y],.038);
     prev=[x,z,y];
    }
   }
   const frames=b.mesh(mat);group.add(frames);
   const count=21,cars=[];
   for(let i=0;i<count;i++){
    const seat=new Batch(),d=i%2?1:-1;
    if(tow){
     seat.line(steel,[0,0,0],[0,2.08,0],.027);
     seat.box(steel,0,.68,0,1.05,.068,.07);
     if(d>0)riderOnLift(seat,.005,.06,[red,blue,steel,gold][Math.floor(rand()*4)]);
    }else{
     seat.line(metal,[0,0,0],[0,-1.31,0],.053);
     seat.box(metal,0,-1.26,0,2.68,.084,.085);
     for(const side of [-1,1])seat.line(metal,[side*1.31,-1.26,0],[side*1.31,-3.04,0],.051);
     seat.box(ink,0,-3.03,0,2.74,.19,.66);
     seat.box(steel,0,-2.61,d*.32,2.64,.72,.11);
     seat.box(red,0,-2.4,d*.32,2.64,.16,.13);
    }
    const car=seat.mesh(mat);group.add(car);cars.push(car);
    if(tow){
     const cable=new T.Mesh(new T.CylinderGeometry(.017,.017,1,5).translate(0,.5,0),new T.MeshLambertMaterial({color:ink}));
     cable.position.y=2;car.add(cable);
    }
   }
   lines.push((ex,ny,time,limit)=>{
    let m=Infinity,at=0;
    for(let i=0;i<=n;i++){
     const a=towers[i],r=(a.x-ex)**2+(a.y-ny)**2;
     if(r<m){m=r;at=i*step}
    }
    frames.visible=m<(limit+40)**2;
    const spacing=tow?18:32;
    cars.forEach((car,i)=>{
     const d=i%2?1:-1;
     const s=spacing*(Math.floor(at/spacing)+Math.floor(i/2)-5)+d*((time*2.9)%spacing);
     car.visible=s>=0&&s<n*step&&m<170**2;
     if(!car.visible)return;
     const {x,y,z,angle}=position(d,s);
     let h=z;
     if(tow){
       const q=c.nearest(x,y);
       h=q?c.height(q[0],q[1],elevation(x,y)):elevation(x,y);
       car.children[0].scale.y=max(.1,z-h-2);
     }
     car.position.set(x,h,-y);car.rotation.y=-angle;
    });
   });
 }
 return (...args)=>lines.forEach(f=>f(...args));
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
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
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
   rockSite=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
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
  // Window panes glow after dark (snowWeather.z is the darkness, see snow.js).
  shader.uniforms.snowWeather=snowWeather;
  shader.vertexShader='attribute float glow;\nvarying float lamp;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n lamp=glow;');
  shader.fragmentShader='uniform vec4 snowWeather;\nvarying float lamp;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=vColor.rgb*lamp*snowWeather.z*1.7;').replace('#include <fog_fragment>',`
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
 const scenery=open?createScenery(whole,parent,{material:mat,rockMaterial:stoneMaterial(shadows),contacts:snow.contacts,landClass,height:drawn,Batch,cabin,roadPiece,sign,plaque},c.trail.ways??[]):null;
 if(!open)valley(c,parent,mat);
 for(let start=-36;start<L+100;start+=108){
   const end=start+108,section=new T.Group();parent.add(section);sections.push({section,start,end});
   section.course=c;
   const b=new Batch(c),inSection=s=>s>=start&&s<end;
   for(const obj of c.rocks)if(inSection(obj.s))boulder(b,c,obj.x,obj.s,obj.r,rand);
   if(!c.free)c.gates.forEach((g,i)=>{if(inSection(g.s))gate(b,c,g,i)});
   // Slender piste markers, paired windswept rocks and a few leafless birches.
   for(let s=max(0,start);s<min(L+6,end);s+=18){
    for(const d of [-1,1]){
      const x=c.center(s)+d*c.span(s),y=c.height(x,s);
      // Marker poles in the colour of the piste's grade, the right-hand one with an orange top.
      b.line(gradeColors[c.trail.grade]??0xee4627,[x,y-.26,s],[x,y+1.62,s],.04);
      b.box(d>0?0xff8a1f:white,x,y+1.5,s,.091,.26,.091);
      for(let j=0;j<3&&!open;j++){
       const rr=rand(),xx=x+d*(3+rand()*22),ss=s+rand()*18;
       const [wx,wy]=c.xy(xx,ss);
       const crag=landClass(wx,wy)===60||abs(elevation(wx,wy)-elevation(wx+3,wy-1))>1.3;
       if((crag||rr<.31)&&clearOf(wx,wy,2)&&!groomedElsewhere(c,wx,wy)){
        boulder(b,c,xx,ss,crag?.52+rr*2.33:.21+rr*1.1,rand);
        mark(c,'rock',wx,wy,(crag?.52+rr*2.33:.21+rr*1.1)*.5);
       }
      }
    }
    if(!open&&rand()<.22&&c.base(s)<610){
      for(let j=0;j<3;j++)birch(b,c,c.center(s)-side*(c.span(s)+3+rand()*13),s+rand()*7,1+rand()*1.7,rand);
    }
    if((s===18||s%216===18)&&s<L-75){
      const x=c.center(s)-side*(c.span(s)-.35),y=c.height(x,s);
      b.box(steel,x,y+1.15,s,.13,2.57,.14);
      sign(section,(c.trail.legs?'':c.trail.id+'   ')+c.trail.name,x,y+2.56,s,4.75,['#088454','#0675c8','#cc2e2c','#112239'][c.trail.grade]);
    }
   }
   if(!c.free&&!open&&inSection(L)){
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
   if(b.pos.length)section.add(b.mesh(mat));
 }
 const lift=liftCars(c,mat,parent,open);
 parent.add(jumpMarkers(whole));   // poles beside the natural jumps (jumps.js)
 // s and across place the rider on the course. The ground is drawn around that point.
 return (s,time,eco,across=0)=>{
   const [x,y]=whole.xy(across,s),limit=eco?255:445;
   lift(x,y,time,limit);ground.update(x,y,limit);scenery?.update(x,y,limit);
   // On an open course s is not a distance along the piste, so its sections stay switched on.
   for(const {section,start,end} of sections)section.visible=whole!==c||(end>s-15&&start<s+(eco?240:440));
 };
}

export function createSky(){
 const texture=new T.TextureLoader().load(horizon);
 texture.colorSpace=T.SRGBColorSpace;
 const material=new T.ShaderMaterial({
  uniforms:{art:{value:texture},climate:{value:0},time:{value:0},glow:{value:0},pulse:{value:1}},
  vertexShader:`varying vec3 dir;
  void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:`uniform sampler2D art;uniform float climate;uniform float time;uniform float glow;uniform float pulse;varying vec3 dir;
  float random(vec2 p){return fract(sin(dot(p,vec2(53.431,91.3)))*39389.2);}
  void main(){
    vec3 n=normalize(dir);
    float altitude=asin(n.y);
    // The solar disc in the sky panorama sits at UV (.273, .746).
    float theta=atan(n.x,-n.z)+.45;
    float low=climate==1.?1.:0.;
    vec2 p=vec2(.273+theta/3.14159265,.624+altitude*mix(.322,.51,low));
    p.x=1.-abs(mod(p.x,2.)-1.);
    // Sample the clouds around the painted glow. Use one circular sun at
    // the same elevation as the light, even when looking back uphill.
    float halo=length((p-vec2(.273,.746))*vec2(2.6,1.));
    vec3 col=texture2D(art,clamp(p,vec2(.001,.622),vec2(.999))).rgb;
    vec3 clearSky=texture2D(art,vec2(p.x+.125,clamp(p.y,.622,.999))).rgb;
    col=mix(clearSky,col,smoothstep(.062,.16,halo));
    float radius=distance(n,normalize(vec3(-.4349655,mix(.56,.245,low),-.900447)));
    col+=mix(vec3(.53,.69,.79),vec3(1.,.51,.19),low)*(.39*exp(-radius*7.)+.64*exp(-radius*30.));
    col=mix(col,vec3(1.22,1.12,.96),1.-smoothstep(.012,.014,radius));
    col=mix(vec3(.71,.81,.94),col,smoothstep(-.06,.067,n.y));
      // The clear Arctic horizon is much paler than the sky overhead.
      if(climate==0.){
        float haze=1.-smoothstep(.0,.36,n.y);
        col=mix(col*vec3(1.,.86,.97),vec3(.53,.69,.88),.12+.32*haze);
      }
    float facing=max(1.-radius*radius*.5,0.);
    if(climate==1.){
      // Low sun: gold along the horizon toward the sun, deepening to violet overhead.
      col=col*vec3(1.14,.91,.86)+vec3(.07,.012,.02);
      float low=1.-smoothstep(0.,.3,n.y),side=.25+.75*facing*facing;
      col+=vec3(.5,.2,.05)*low*low*side*.55;
      col*=mix(vec3(.8,.8,1.06),vec3(1.),low);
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
  }`,side:T.BackSide,depthWrite:false,depthTest:false
 });
 const sky=new T.Mesh(new T.SphereGeometry(100,48,28),material);
 sky.renderOrder=-2;sky.frustumCulled=false;return sky;
}
