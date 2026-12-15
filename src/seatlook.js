// How the rider model (rider.js) sits on a vehicle (vehicles.js): the skis and poles are
// put away and the rider is placed at the machine's own attitude on the real slope.
// vehicleview.js draws the machine under them. The seated pose itself (hips, feet, hands on
// the bars or the wheel) is in rider.js, from the mounts in machines.js.
import * as T from 'three';

const euler=new T.Euler();
// Where the machine is and how it sits on the ground: the same for the model and the rider.
export function machineFrame(p,c,position,quaternion){
 const V=p.vehicle,[east,north]=c.xy(p.x,p.s);
 position.set(east,p.y,-north);
 quaternion.setFromEuler(euler.set(V.pitch,-c.bearing(p.s)-p.yaw,-V.bank-(p.lean||0)*.3,'YXZ'));
}
export function makeSeatLook(root,limbs){
 let on=false;
 // Hide the skis and poles on a vehicle and bring them back afterwards (not on a board:
 // boardlook.js has already put them away).
 function wear(yes,board=false){
  if(on===yes)return;
  on=yes;
  for(const m of limbs){
   for(const part of m.ski.children)if(part.isMesh)part.visible=!yes&&!board;
   m.pole.visible=!yes&&!board;
  }
 }
 return {wear};
}
