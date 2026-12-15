// How the rider model (rider.js) sits on a vehicle (vehicles.js): the skis and poles are
// put away, the rider folds into a seated pose and is placed on the machine's seat, at the
// machine's own attitude on the real slope. vehicleview.js draws the machine under them.
// Added by the transport agent; the graphics agent may replace the pose with a better one.
import * as T from 'three';

// Per machine: where the rider's feet rest (metres above the snow and behind the machine's
// middle), how far the rider leans back, how deep they sit and how much they lean into a turn.
const seats={
 snowmobile:{up:.3,back:-.04,recline:.86,tuck:.5,squat:1.8,lean:.55},
 sled:{up:.1,back:.02,recline:.92,tuck:.1,squat:3.05,lean:.4}
};
const euler=new T.Euler();
// Where the machine is and how it sits on the ground: the same for the model and the rider.
export function machineFrame(p,c,position,quaternion){
 const V=p.vehicle,[east,north]=c.xy(p.x,p.s);
 position.set(east,p.y,-north);
 quaternion.setFromEuler(euler.set(V.pitch,-c.bearing(p.s)-p.yaw,-V.bank-(p.lean||0)*.3,'YXZ'));
}
export function makeSeatLook(root,limbs){
 let on=false;
 const turn=new T.Quaternion(),offset=new T.Vector3();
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
 // A view of the run state that folds the rider into the seated pose, or null when the
 // rider is not on a seat right now (no vehicle, or thrown off and lying on the snow).
 function sit(p){
  const seat=p.vehicle&&seats[p.vehicle.kind];
  if(!seat||p.down>.03)return null;
  const s=Object.create(p);
  s.tuck=seat.tuck+.25*(p.tuck||0);s.spring=seat.squat+.6*(p.spring||0);
  s.air=0;s.brake=0;s.crash=0;s.lean=(p.lean||0)*seat.lean;
  return s;
 }
 // Called after the rider's pose is set: put them on the seat.
 function place(p,c){
  const seat=seats[p.vehicle.kind];
  machineFrame(p,c,root.position,turn);
  root.position.add(offset.set(0,seat.up,seat.back).applyQuaternion(turn));
  root.quaternion.copy(turn);root.rotateX(seat.recline);
 }
 return {wear,sit,place};
}
