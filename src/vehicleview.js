// Draws the machine the player rides (vehicles.js): the snowmobile and the steering sled,
// the tracks they leave in the snow, and the marker posts of the real snowmobile trails.
// The rider sits on it through seatlook.js. The models themselves are in machines.js (graphics agent);
// the graphics agent may restyle or replace them. Keep update(p,c,dt), aim() and hide().
import * as T from 'three';
import {trailPosts} from './snowmobile.js';
import {tipping} from './sled.js';
import {machineFrame} from './seatlook.js';
import {makeSnowmobile,makeSled} from './machines.js';

const up=new T.Vector3(0,1,0);
export function createVehicleView(view){
 const scene=view.scene,mats=new Map();
 const mat=(color,o={})=>{
   const key=color+JSON.stringify(o);
   if(!mats.has(key))mats.set(key,new T.MeshPhongMaterial({color,flatShading:true,shininess:12,specular:0x1c1c1c,...o}));
   return mats.get(key);
 };
 const root=new T.Group();root.visible=false;scene.add(root);
 const red=0xd8321f;

 // The models are built in machines.js: the snowmobile and the steering sled.
 const mobileModel=makeSnowmobile(),mobile=mobileModel.group,sledModel=makeSled(),sledRoot=sledModel.group;
 root.add(mobile,sledRoot);
 // The tracks in the snow: one per ski or runner, and one for the belt or the front ski.
 const marks=[view.tracks.emitter(),view.tracks.emitter(),view.tracks.emitter(.3)];

 // Marker posts of the real snowmobile trails: a red cross on a pole, as on the mountain.
 const posts=new T.Group();posts.visible=false;scene.add(posts);
 let planted=false;
 function plant(){
   planted=true;
   const list=trailPosts(),n=list.length;
   const pole=new T.InstancedMesh(new T.CylinderGeometry(.035,.045,2.3,6),mat(0x6b4a2b),n);
   const arms=[1,-1].map(()=>new T.InstancedMesh(new T.BoxGeometry(.62,.1,.025),mat(red,{emissive:0x3d0a05}),n));
   const m=new T.Matrix4(),q=new T.Quaternion(),tilt=new T.Quaternion(),one=new T.Vector3(1,1,1),at=new T.Vector3(),zAxis=new T.Vector3(0,0,1);
   list.forEach((post,i)=>{
     q.setFromAxisAngle(up,-post.heading);
     pole.setMatrixAt(i,m.compose(at.set(post.east,post.height+1.15,-post.north),q,one));
     arms.forEach((arm,k)=>{
       tilt.setFromAxisAngle(zAxis,(k?-1:1)*Math.PI/4);
       arm.setMatrixAt(i,m.compose(at.set(post.east,post.height+2.02,-post.north),tilt.premultiply(q),one));
     });
   });
   for(const mesh of [pole,...arms]){mesh.castShadow=true;mesh.frustumCulled=false;posts.add(mesh)}
 }

 const position=new T.Vector3(),quaternion=new T.Quaternion();
 let roost=1;
 function update(p,c){
   const V=p?.vehicle;
   if(!V){hide();return}
   root.visible=true;
   mobile.visible=V.kind==='snowmobile';
   sledRoot.visible=V.kind==='sled';
   posts.visible=mobile.visible;
   if(posts.visible&&!planted)plant();
   machineFrame(p,c,position,quaternion);
   root.position.copy(position);root.quaternion.copy(quaternion);
   const grounded=p.air<=.03,moving=Math.abs(V.v)>.15;
   // Where a point of the machine (u metres to the right, f ahead of its middle) meets the snow.
   const sy=Math.sin(p.yaw),cy=Math.cos(p.yaw);
   const spot=(u,f)=>{
     const x=p.x+f*sy+u*cy,s=p.s+f*cy-u*sy,[east,north]=c.xy(x,s);
     return [east,c.height(x,s),-north];
   };
   const deep=c.powder?c.powder(p.x,p.s):0;
   if(mobile.visible){
     mobileModel.set(V,p.time);
     // Under power the track throws a roost of snow out behind.
     if(grounded&&moving&&V.throttle>.25&&!V.reverse&&view.burst){
       const dir=c.bearing(p.s)+p.yaw,out=-(2.5+p.speed*.25),at=spot((roost=-roost)*.12,-1.35);
       view.burst(at[0],at[1]+.1,at[2],V.throttle>.7&&deep>.3?2:1,Math.sin(dir)*out,-Math.cos(dir)*out);
     }
     if(grounded&&moving){
       marks[0].mark(spot(-.57,.55),spot(-.43,.55),deep);
       marks[1].mark(spot(.43,.55),spot(.57,.55),deep);
       marks[2].mark(spot(-.2,-1.2),spot(.2,-1.2),deep);
     }else marks.forEach(e=>e.lift());
   }
   if(sledRoot.visible){
     // A turn too hard for the sled lifts its inside runner before it goes over.
     sledModel.set(V,p.time,tipping(p));
     if(grounded&&moving){
       marks[0].mark(spot(-.3,-.2),spot(-.2,-.2),deep);
       marks[1].mark(spot(.2,-.2),spot(.3,-.2),deep);
       marks[2].mark(spot(-.06,.3),spot(.06,.3),deep);
     }else marks.forEach(e=>e.lift());
   }
 }
 function hide(){
   if(!root.visible&&!posts.visible)return;
   root.visible=posts.visible=false;marks.forEach(e=>e.lift());
 }
 // The chase camera sits a little further back and higher behind a machine than behind a skier.
 // mode is the camera setting: 0 chase, 1 wide, 2 first person (left as it is).
 function aim(camera,p,c,mode){
   if(!p?.vehicle||mode===2)return;
   camera.translateZ(p.vehicle.kind==='snowmobile'?1.5:.5);
   camera.position.y+=p.vehicle.kind==='snowmobile'?.4:0;
   const q=c.nearest(camera.position.x,-camera.position.z);
   if(q)camera.position.y=Math.max(camera.position.y,c.height(q[0],q[1])+1.15);
 }
 return {update,hide,aim};
}
