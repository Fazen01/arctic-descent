// Markers for the natural jumps (jumps.js): a pair of slim poles with a pennant, one each
// side of the take-off. Nothing is built on the snow itself. On a groomed piste the poles
// stand at the piste's edges, so the piste stays clear.
import * as T from 'three';
import {elevation} from './earth.js';
import {naturalJumps} from './jumps.js';

const {sin,cos}=Math;
// Pennant and band colour for each kind of jump.
export const jumpColors={roller:0x1f8fe8,drop:0xff7a1a,cliff:0x14181f};
const cube=new T.BoxGeometry(),vertex=new T.Vector3(),normal=new T.Vector3(),tint=new T.Color(),turn=new T.Quaternion(),up=new T.Vector3(0,1,0);
// c is the course in use: the poles stand on the snow it draws.
export function jumpMarkers(c){
 const pos=[],norm=[],col=[],idx=[];
 const ground=(east,north)=>{
   const q=c.nearest(east,north),h=elevation(east,north);
   return q?c.height(q[0],q[1],h):h;
 };
 // A box of size w x h x d centred at a world point and turned to a compass heading.
 function box(color,east,y,north,w,h,d,heading){
   const a=cube.attributes.position,n=cube.attributes.normal,o=pos.length/3;
   turn.setFromAxisAngle(up,-heading);tint.set(color);
   for(let i=0;i<a.count;i++){
     vertex.fromBufferAttribute(a,i);vertex.x*=w;vertex.y*=h;vertex.z*=d;vertex.applyQuaternion(turn);
     normal.fromBufferAttribute(n,i).applyQuaternion(turn);
     pos.push(vertex.x+east,vertex.y+y,vertex.z-north);norm.push(normal.x,normal.y,normal.z);col.push(tint.r,tint.g,tint.b);
   }
   for(const i of cube.index.array)idx.push(i+o);
 }
 for(const j of naturalJumps()){
   const half=j.piste?j.piste.halfWidth+2:5,color=jumpColors[j.kind];
   for(const side of [-1,1]){
     // Across the direction of travel.
     const east=j.east+cos(j.heading)*half*side,north=j.north-sin(j.heading)*half*side,y=ground(east,north);
     box(0xf4f6fa,east,y+1.45,north,.1,3.5,.1,j.heading);
     box(color,east,y+1.1,north,.13,.4,.13,j.heading);
     if(j.kind==='cliff')box(0xffc21a,east,y+1.6,north,.13,.4,.13,j.heading);
     // The pennant points the way the rider flies.
     box(color,east+sin(j.heading)*.65,y+2.85,north+cos(j.heading)*.65,.04,.62,1.2,j.heading);
     box(j.kind==='cliff'?0xffc21a:0xf4f6fa,east+sin(j.heading)*.65,y+2.85,north+cos(j.heading)*.65,.05,.16,1.2,j.heading);
   }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setIndex(idx);
 const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
 mesh.castShadow=true;mesh.name='natural jumps';
 return mesh;
}
// A marker for the 3D terrain map: a small diamond floating over the take-off.
export function jumpPins(size=16){
 const group=new T.Group(),shape=new T.OctahedronGeometry(size,0);
 const materials={};
 for(const j of naturalJumps()){
   const pin=new T.Mesh(shape,materials[j.kind]??=new T.MeshBasicMaterial({color:j.kind==='cliff'?0xffc21a:jumpColors[j.kind]}));
   pin.position.set(j.east,j.height+size*1.6,-j.north);pin.scale.y=1.5;pin.userData.jump=j;group.add(pin);
 }
 group.name='natural jumps';
 return group;
}
