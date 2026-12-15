// The carrier the player rides: a chair, a T-bar or a button (platter) on its sprung line.
// Towers, cables and the other carriers are scenery drawn by mountain.js.
import * as T from 'three';
import {liftMotion} from './lifts.js';
import {elevation} from './earth.js';

const up=new T.Vector3(0,1,0);
export function createLiftView(scene){
 const steel=new T.MeshLambertMaterial({color:0x4e6278}),dark=new T.MeshLambertMaterial({color:0x10243a}),
   red=new T.MeshLambertMaterial({color:0xe83e2f}),grey=new T.MeshLambertMaterial({color:0x25384c});
 const box=new T.BoxGeometry(),rod=new T.CylinderGeometry(1,1,1,7);
 const root=new T.Group();root.visible=false;scene.add(root);
 function part(parent,geo,mat,x,y,z,w,h,d){
   const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;parent.add(m);return m;
 }
 // Chair. Local -z faces uphill, so the backrest sits on the downhill side.
 const chair=new T.Group(),seat=liftMotion.seat;root.add(chair);
 part(chair,rod,steel,0,-.655,0,.053,1.31,.053);
 part(chair,box,steel,0,-1.26,0,2.68,.084,.085);
 for(const side of [-1,1])part(chair,rod,steel,side*1.31,-2.15,0,.051,1.78,.051);
 part(chair,box,grey,0,-seat-.126,0,2.74,.093,.68);
 part(chair,box,grey,0,0,0,.18,.158,.57);
 for(const side of [-1,1]){
   part(chair,box,steel,side*1.286,-seat+.59,-.04,.053,.064,.75);
   part(chair,rod,grey,side*.73,-seat+.137,.35,.037,1.17,.037);
   part(chair,rod,steel,side*.53,-seat-.24,-.36,.026,.81,.026);
   part(chair,box,dark,side*.53,-seat-.646,-.36,.55,.054,.11);
 }
 for(const i of [-1,0,1]){
   part(chair,box,dark,i*.844,-seat-.044,0,.828,.115,.636);
   part(chair,box,dark,i*.844,-seat+.279,.27,.823,.423,.102);
 }

 part(chair,box,grey,0,-seat+.24,.34,2.64,.5,.11);
 part(chair,box,red,0,-seat+.4,.34,2.64,.14,.13);
 part(chair,rod,steel,0,-seat+.6,-.36,.03,2.6,.03).rotation.z=Math.PI/2;
 // Drag lift: a line from the grip on the cable to the bar or button behind the rider.
 const tow=new T.Group();root.add(tow);
 const line=part(tow,rod,dark,0,0,0,.02,1,.02),stem=part(tow,rod,grey,0,0,0,.027,1,.027);
 const bar=part(tow,box,grey,0,0,0,1.05,.07,.07),disc=part(tow,rod,red,0,0,0,.15,.04,.15);
 const drum=part(tow,rod,grey,0,0,0,.128,.21,.128);
 const grip=new T.Vector3(),hold=new T.Vector3(),end=new T.Vector3(),want=new T.Vector3(),dir=new T.Vector3(),lean=new T.Vector3();
 let settle=0;
 function stretch(mesh,a,b){
   dir.subVectors(b,a);const length=Math.max(.01,dir.length());
   mesh.position.lerpVectors(a,b,.5);mesh.scale.y=length;mesh.quaternion.setFromUnitVectors(up,dir.divideScalar(length));
 }
 function update(p,course){
   const L=p.onLift;
   if(!L){root.visible=false;settle=0;return}
   root.visible=true;
   const c=L.carrier,isChair=L.kind==='chair';
   chair.visible=isChair&&c.visible;tow.visible=!isChair&&c.visible;
   grip.set(c.x,c.z,-c.y);
   if(isChair){chair.position.copy(grip);chair.rotation.y=-c.angle;return}
   // The bar hangs under the grip until the rider takes it, then sits just behind the thighs.
   const attached=L.phase==='ride'&&L.u-L.r>.4,back=L.kind==='tbar'?.24:.06;
   settle=Math.max(0,Math.min(1,settle+(attached?.09:-.12)));
   hold.set(c.x,Math.max(c.z-2.3,L.ground+.9),-c.y);
   // A T-bar carries its rider on one half of the bar, so its stem passes beside the hip; a
   // button's stem comes up between the legs. (The rider's hands hold it there: rider.js.)
   const sb=Math.sin(L.bearing),cb=Math.cos(L.bearing),aside=L.kind==='tbar'?.33:0;
   want.set(L.east-sb*back+cb*aside,p.y+.74,-(L.north-cb*back)+sb*aside);
   const taken=settle*settle*(3-2*settle);
   hold.lerp(want,taken);
   // A stiff stem for the last metre, then the retracting line up to the cable. Hanging free the
   // stem points at the cable; with a rider on it, it leans forward past their chest.
   dir.subVectors(grip,hold).normalize();
   lean.set(sb*.62,.78,-cb*.62);
   dir.lerp(lean,taken).normalize();
   end.copy(hold).addScaledVector(dir,Math.min(1.1,grip.distanceTo(hold)*.5));
   stretch(stem,hold,end);stretch(line,end,grip);
   drum.position.copy(grip);drum.position.y-=.14;drum.rotation.z=Math.PI/2;
   bar.visible=L.kind==='tbar';disc.visible=L.kind==='platter';
   bar.position.copy(hold);bar.rotation.set(0,-L.bearing,0);
   disc.position.copy(hold);disc.quaternion.setFromUnitVectors(up,dir);
 }
 // Camera for the ride. The normal chase camera sits on the cable line, among the carriers
 // that follow, so a lift gets its own: behind and to the open side, looking up the line.
 // mode is the camera setting: 0 chase, 1 wide, 2 first person.
 const eye=new T.Vector3(),target=new T.Vector3(),probe=new T.Object3D();
 const ordinary=new T.Vector3(),rotation=new T.Quaternion();
 function aim(camera,p,mode){
   if(!p.onLift)return;
   ordinary.copy(camera.position);rotation.copy(camera.quaternion);
   rideCamera(camera,p,mode);
   const blend=p.onLift.blend??1;
   camera.position.lerp(ordinary,1-blend);
   camera.quaternion.slerp(rotation,1-blend);
 }
 function rideCamera(camera,p,mode){
   const L=p.onLift;
   if(!L)return;
   const a=L.bearing+L.look*(mode===2?1.25:.85),rise=Math.max(0,L.slope);
   if(mode===2){
     camera.rotation.set(Math.atan(rise)*.75-.04,-a,0,'YXZ');return;
   }
   const seated=L.seated?1:0;
   const back=mode===1?8.6:5.7,side=2.3+seated*1.1;
   eye.set(L.east-Math.sin(L.bearing)*back+Math.cos(L.bearing)*side,p.y+1.65+seated*.46-back*Math.min(rise,seated?.115:.265),-L.north+Math.cos(L.bearing)*back+Math.sin(L.bearing)*side);
   eye.y=Math.max(eye.y,elevation(eye.x,-eye.z)+1.3);
   target.set(L.east+Math.sin(a)*10,p.y+1.17+Math.min(10*rise,seated?1.64:2.7),-L.north-Math.cos(a)*10);
   probe.position.copy(eye);probe.lookAt(target);probe.rotateY(Math.PI);
   camera.position.copy(eye);camera.quaternion.copy(probe.quaternion);
 }
 return {update,aim,hide(){root.visible=false;settle=0}};
}
