// Draws the machine the player rides (vehicles.js): the snowmobile and the steering sled,
// the tracks they leave in the snow, and the marker posts of the real snowmobile trails.
// The rider sits on it through seatlook.js. Plain shapes built by the transport agent;
// the graphics agent may restyle or replace them. Keep update(p,c,dt), aim() and hide().
import * as T from 'three';
import {trailPosts} from './snowmobile.js';
import {tipping} from './sled.js';
import {machineFrame} from './seatlook.js';

const up=new T.Vector3(0,1,0);
export function createVehicleView(view){
 const scene=view.scene,mats=new Map();
 const mat=(color,o={})=>{
   const key=color+JSON.stringify(o);
   if(!mats.has(key))mats.set(key,new T.MeshPhongMaterial({color,flatShading:true,shininess:12,specular:0x1c1c1c,...o}));
   return mats.get(key);
 };
 const boxGeo=new T.BoxGeometry(),rodGeo=new T.CylinderGeometry(1,1,1,8);
 function box(parent,color,x,y,z,w,h,d,o){
   const m=new T.Mesh(boxGeo,mat(color,o));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;parent.add(m);return m;
 }
 const dir=new T.Vector3();
 function rod(parent,color,a,b,r,o){
   const m=new T.Mesh(rodGeo,mat(color,o)),from=new T.Vector3(...a),to=new T.Vector3(...b);
   dir.subVectors(to,from);const length=dir.length();
   m.position.lerpVectors(from,to,.5);m.scale.set(r,length,r);m.quaternion.setFromUnitVectors(up,dir.divideScalar(length));
   m.castShadow=true;parent.add(m);return m;
 }
 const root=new T.Group();root.visible=false;scene.add(root);
 const yellow=0xffc21a,black=0x10161d,dark=0x1d2935,steel=0x8a97a6,red=0xd8321f,rubber=0x1a2029;

 // The snowmobile. Local -z is forward and the origin is on the snow under the seat.
 const mobile=new T.Group();root.add(mobile);
 const steering=new T.Group(),skis=[],lugs=[];
 {
   const g=mobile;
   box(g,rubber,0,.17,.6,.38,.26,1.46);                    // track
   box(g,dark,0,.36,.62,.5,.1,1.5);                        // tunnel over it
   for(const side of [-1,1])box(g,dark,side*.31,.27,.2,.15,.03,1.1);   // running boards
   box(g,black,0,.49,.5,.34,.18,.96);                      // seat
   box(g,0x26313f,0,.61,.52,.37,.07,.92);
   box(g,dark,0,.6,1.05,.4,.22,.1);                        // backrest and rack
   box(g,red,0,.56,1.11,.22,.06,.03,{emissive:0x7a0f08});  // tail light
   box(g,black,0,.2,1.36,.42,.26,.025).rotation.x=.25;     // snow flap
   box(g,dark,0,.37,-.5,.58,.3,1.02);                      // belly pan
   box(g,yellow,0,.61,-.42,.62,.24,.82);                   // hood
   box(g,yellow,0,.51,-.97,.52,.2,.5).rotation.x=.42;      // nose
   box(g,black,0,.42,-1.17,.48,.12,.1);                    // bumper
   box(g,0xfff3c0,0,.58,-1.12,.26,.08,.04,{emissive:0xbfa94a});   // headlight
   box(g,0x9fc4e0,0,.9,-.6,.5,.36,.03,{transparent:true,opacity:.42}).rotation.x=-.55;   // windshield
   for(const side of [-1,1])box(g,black,side*.315,.6,-.3,.02,.1,.5);
   // Steering post and handlebar, which turn together.
   steering.position.set(0,.7,-.2);g.add(steering);
   rod(steering,black,[0,0,0],[0,.3,.08],.024);
   rod(steering,black,[-.32,.3,.08],[.32,.3,.08],.019);
   for(const side of [-1,1])rod(steering,rubber,[side*.22,.3,.08],[side*.34,.3,.08],.027);
   // Front suspension and the two skis.
   for(const side of [-1,1]){
     rod(g,steel,[side*.24,.36,-.8],[side*.5,.17,-.92],.022);
     rod(g,steel,[side*.24,.44,-.98],[side*.5,.17,-.92],.022);
     rod(g,yellow,[side*.26,.6,-.82],[side*.47,.2,-.9],.03);      // shock
     const ski=new T.Group();ski.position.set(side*.5,0,-.92);g.add(ski);
     box(ski,black,0,.03,.02,.14,.035,1.0);
     box(ski,black,0,.088,-.58,.14,.035,.27).rotation.x=.5;
     box(ski,steel,0,.1,0,.05,.16,.12);
     rod(ski,steel,[0,.06,-.3],[0,.16,-.52],.012);
     skis.push(ski);
   }
   // Lugs on the track that run backward as it turns.
   for(let i=0;i<9;i++)lugs.push(box(g,0x2c3744,0,.035,0,.4,.03,.045));
 }
 // The steering sled: two runners, a front ski that turns with the steering wheel, a seat on
 // a tube frame, foot rests and brake claws. Local -z is forward, the origin is on the snow
 // under the seat. `tilt` leans it outward when a turn lifts the inside runner.
 const sledRoot=new T.Group(),tilt=new T.Group();root.add(sledRoot);sledRoot.add(tilt);
 const fork=new T.Group(),wheel=new T.Group(),claws=[];
 {
   const g=tilt,frame=0xd8321f;
   for(const side of [-1,1]){
     // Runners with turned-up tips.
     box(g,black,side*.25,.025,.2,.075,.03,.78);
     box(g,black,side*.25,.062,-.24,.075,.03,.16).rotation.x=.55;
     box(g,frame,side*.25,.05,.2,.04,.02,.6);
     // Legs from the runners up to the seat.
     rod(g,frame,[side*.25,.05,.0],[side*.17,.26,.08],.017);
     rod(g,frame,[side*.25,.05,.48],[side*.17,.26,.4],.017);
     // Side rails of the frame, running forward to the steering head.
     rod(g,frame,[side*.17,.26,.42],[side*.17,.26,.02],.017);
     rod(g,frame,[side*.17,.26,.02],[side*.05,.2,-.52],.017);
     // Foot rests.
     rod(g,steel,[side*.06,.19,-.4],[side*.3,.15,-.4],.016);
     box(g,rubber,side*.26,.16,-.4,.1,.025,.07);
     // Brake claws beside the seat: they swing down into the snow.
     const claw=new T.Group();claw.position.set(side*.31,.2,.1);g.add(claw);
     rod(claw,steel,[0,0,0],[0,.16,-.03],.013);
     rod(claw,rubber,[0,.16,-.03],[0,.24,-.03],.02);
     box(claw,steel,0,-.08,.05,.03,.17,.05);
     claws.push(claw);
   }
   box(g,black,0,.285,.22,.4,.05,.46);                       // seat
   box(g,0x26313f,0,.315,.22,.34,.02,.4);
   box(g,black,0,.36,.47,.36,.14,.04).rotation.x=-.2;        // low back of the seat
   rod(g,frame,[-.17,.26,.42],[.17,.26,.42],.017);
   // Steering: the front ski, its fork and the column turn together; the wheel also spins.
   fork.position.set(0,0,-.56);g.add(fork);
   box(fork,black,0,.025,.02,.085,.03,.5);
   box(fork,black,0,.062,-.3,.085,.03,.16).rotation.x=.55;
   box(fork,frame,0,.05,.04,.045,.02,.36);
   rod(fork,steel,[0,.05,.02],[0,.2,.04],.02);
   rod(g,steel,[0,.2,-.52],[0,.5,-.3],.019);                  // steering column
   wheel.position.set(0,.5,-.3);wheel.rotation.x=-.63;g.add(wheel);
   const rim=new T.Mesh(new T.TorusGeometry(.125,.019,6,16),mat(black));rim.rotation.x=Math.PI/2;rim.castShadow=true;wheel.add(rim);
   rod(wheel,steel,[-.12,0,0],[.12,0,0],.012);
   rod(wheel,steel,[0,0,0],[0,0,.12],.012);
   box(wheel,frame,0,.012,0,.05,.02,.05);
 }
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
     steering.rotation.y=-V.steer*.5;
     skis.forEach(ski=>ski.rotation.y=-V.steer*.45);
     // Nine lugs along the bottom run of the track, 0.16 m apart.
     const shift=((V.travel%.16)+.16)%.16;
     lugs.forEach((lug,i)=>lug.position.z=-.08+i*.16+shift);
     if(grounded&&moving){
       marks[0].mark(spot(-.57,.55),spot(-.43,.55),deep);
       marks[1].mark(spot(.43,.55),spot(.57,.55),deep);
       marks[2].mark(spot(-.2,-1.2),spot(.2,-1.2),deep);
     }else marks.forEach(e=>e.lift());
   }
   if(sledRoot.visible){
     fork.rotation.y=-V.steer*.5;
     wheel.rotation.y=-V.steer*1.5;
     claws.forEach(claw=>claw.rotation.x=-V.brake*.85);
     // A turn too hard for the sled lifts its inside runner before it goes over.
     tilt.rotation.z=-tipping(p)*.3;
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
