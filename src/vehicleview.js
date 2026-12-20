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

 const position=new T.Vector3(),quaternion=new T.Quaternion(),tail=new T.Vector3();
 let roost=1,spray=0;
 function update(p,c,dt=0){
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
     if(grounded&&moving&&!V.reverse&&view.burst){
       const power=V.throttle+.32*V.spin+V.skid;
       spray+=Math.min(.08,dt)*power*(28+47*deep);
       if(spray>=1){
         const count=Math.floor(spray);spray-=count;
         const dir=c.bearing(p.s)+p.yaw,out=-(2.4+p.speed*.18+1.5*V.spin),at=spot((roost=-roost)*.12,-1.35);
         const side=1.6*V.slide+roost*.73;
         view.burst(at[0],at[1]+.035,at[2],count,Math.sin(dir)*out+Math.cos(dir)*side,-Math.cos(dir)*out+Math.sin(dir)*side);
       }
     }
     if(grounded&&moving){
       for(const [i,d] of [[0,-.5],[1,.5]]){
         const x=d-.31*Math.sin(V.lock),f=.9-.31*Math.cos(V.lock),w=.071+.058*V.skid;
         marks[i].mark(spot(x-w,f),spot(x+w,f),deep);
       }
       const width=.2+.095*V.skid,offset=.13*V.slide;
       marks[2].mark(spot(offset-width,-1.2),spot(offset+width,-1.2),deep);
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
   const motor=p.vehicle.kind==='snowmobile';
   camera.translateZ(motor?1.46:.5);
   if(motor){
     camera.position.y+=.42;
     camera.rotateX(-.095+Math.max(0,Math.min(.265,p.vehicle.pitch*.59)));
     camera.translateX(-.095*p.vehicle.slide);
   }
   const q=c.nearest(camera.position.x,-camera.position.z);
   if(q)camera.position.y=Math.max(camera.position.y,c.height(q[0],q[1])+1.15);
   if(motor){
     // Keep the rear track above the hints on uphill starts. Measure in
     // the current camera frame so this also works with a wide FOV.
     tail.set(0,.06,1.4).applyQuaternion(quaternion).add(position);
     camera.worldToLocal(tail);
     const lower=Math.atan(.59*Math.tan(camera.fov*Math.PI/360));
     camera.rotateX(Math.min(0,Math.atan2(tail.y,-tail.z)+lower));
   }
 }
 return {update,hide,aim};
}
