// The carrier the player rides: a chair, a T-bar or a button (platter) on its sprung line.
// Towers, cables and the other carriers are scenery drawn by mountain.js.
import * as T from 'three';
import {engagement} from './lifts.js';
import {elevation} from './earth.js';
import {barAngle,carrierMesh} from './carriers.js';

const up=new T.Vector3(0,1,0);
export function createLiftView(scene){
 const root=new T.Group();root.visible=false;scene.add(root);
 const chair=new T.Group(),tow=new T.Group();
 root.add(chair,tow);
 // Only allocate the hardware used on this route. Passengers can
 // switch from a tow to a chair as they are assigned to a new line.
 let bench,drum,stem,handle,line;
 function seatFor(count){
   if(bench?.seats===count)return;
   if(bench)chair.remove(bench);
   bench=carrierMesh('chair',count);bench.seats=count;chair.add(bench);
 }
 function towFor(kind){
   if(!line){
     line=new T.Mesh(new T.CylinderGeometry(.013,.013,1,6),new T.MeshLambertMaterial({color:0x162332}));
     line.castShadow=true;
     drum=carrierMesh('reel');stem=carrierMesh('stem');
     tow.add(line,drum,stem);
   }
   if(handle?.kind===kind)return;
   if(handle)tow.remove(handle);
   handle=carrierMesh(kind);handle.kind=kind;tow.add(handle);
 }
 const grip=new T.Vector3(),hold=new T.Vector3(),end=new T.Vector3(),want=new T.Vector3(),dir=new T.Vector3(),lean=new T.Vector3();
 function stretch(mesh,a,b){
   dir.subVectors(b,a);const length=Math.max(.01,dir.length());
   mesh.position.lerpVectors(a,b,.5);mesh.scale.y=length;mesh.quaternion.setFromUnitVectors(up,dir.divideScalar(length));
 }
 function update(p,course){
   const L=p.onLift;
   if(!L){root.visible=false;return}
   root.visible=true;
   const c=L.carrier,isChair=L.kind==='chair';
   chair.visible=isChair&&c.visible;tow.visible=!isChair&&c.visible;
   grip.set(c.x,c.z,-c.y);
   if(isChair){
     seatFor(L.seats||3);
     chair.position.copy(grip);chair.rotation.y=-c.angle;
     bench.children[0].rotation.x=barAngle(L);return;
   }
   towFor(L.kind);
   // The bar hangs under the grip until the rider takes it, then sits just behind the thighs.
   const back=L.kind==='tbar'?.24:.06;
   hold.set(c.x,Math.max(c.z-2.3,L.ground+.9),-c.y);
   // A T-bar carries its rider on one half of the bar, so its stem passes beside the hip; a
   // button's stem comes up between the legs. (The rider's hands hold it there: rider.js.)
   const sb=Math.sin(L.bearing),cb=Math.cos(L.bearing),aside=L.kind==='tbar'?.33:0;
   want.set(L.east-sb*back+cb*aside,p.y+.74*(p.stature??1),-(L.north-cb*back)+sb*aside);
   const taken=engagement(L);
   hold.lerp(want,taken);
   // A stiff stem for the last metre, then the retracting line up to the cable. Hanging free the
   // stem points at the cable; with a rider on it, it leans forward past their chest.
   dir.subVectors(grip,hold).normalize();
   lean.set(sb*.62,.78,-cb*.62);
   dir.lerp(lean,taken).normalize();
   end.copy(hold).addScaledVector(dir,Math.min(1.1,grip.distanceTo(hold)*.5));
   drum.position.copy(grip);drum.rotation.y=-c.angle;
   grip.y-=.478;
   stretch(stem,hold,end);stretch(line,end,grip);
   handle.position.copy(hold);
   if(L.kind==='tbar')handle.rotation.set(0,-L.bearing,0);
   else handle.quaternion.setFromUnitVectors(up,dir);
 }
 // Ease the normal chase camera onto the loading lane, looking up the cable.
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
   const seated=L.kind==='chair'?engagement(L):0;
   const back=mode===1?8.1:4.85,side=.14+.31*seated;
   eye.set(L.east-Math.sin(L.bearing)*back+Math.cos(L.bearing)*side,p.y+1.65+seated*.46-back*Math.min(rise,.265-.15*seated),-L.north+Math.cos(L.bearing)*back+Math.sin(L.bearing)*side);
   // The cable can fall faster behind a chair than the normal camera
   // offset, particularly on the first span out of the station.
   if(seated){
     const below=L.carrier.z-rise*back-.91;
     eye.y-=seated*Math.max(0,eye.y-below);
   }
   eye.y=Math.max(eye.y,elevation(eye.x,-eye.z)+1.3);
   target.set(L.east+Math.sin(a)*10,p.y+1.17+Math.min(10*rise,2.7-1.06*seated),-L.north-Math.cos(a)*10);
   probe.position.copy(eye);probe.lookAt(target);probe.rotateY(Math.PI);
   camera.position.copy(eye);camera.quaternion.copy(probe.quaternion);
 }
 return {update,aim,hide(){root.visible=false}};
}
