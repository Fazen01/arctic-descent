// Position-based dynamics in the skier's translating frame (right, up, back).
// The main simulation handles slide friction and collision of the centre of
// mass. These particles resolve the rotation, articulated limbs and contacts.
import {Vector3,Quaternion,Euler} from 'three';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const delta=v(),g=9.81;
function skeleton(p,dt){
 const w=p.wreck,points=[],links=[];
 const yaw=new Quaternion().setFromAxisAngle(v(0,1,0),-p.yaw);
 const turn=new Quaternion().setFromEuler(new Euler(w.from[0],0,-w.from[1],'ZXY'));
 const orientation=yaw.clone().multiply(turn);
 if(p.gear==='board')orientation.multiply(new Quaternion().setFromAxisAngle(v(0,1,0),-Math.PI/2-p.stance));
 const omega=v(w.angular[0],w.side*w.power,-w.angular[1]).applyQuaternion(yaw);
 const impact=v(1.7*w.side,.6,-1.7*w.power).applyQuaternion(yaw);
 function particle(x,y,z,r,mass=1){
   const pos=v(x,y,z).applyQuaternion(orientation);
   const velocity=v().crossVectors(omega,pos).add(impact);
   pos.y+=.8+p.air;
   const a={pos,old:pos.clone().addScaledVector(velocity,-dt),r,weight:1/mass};
   points.push(a);return a;
 }
 function tie(a,b,min=a.pos.distanceTo(b.pos),max=min){links.push({a,b,min,max})}
 const hip=particle(0,0,0,.19,4),chest=particle(0,.445,-.055,.23,4),head=particle(0,.693,-.105,.18,2);
 tie(hip,chest);tie(chest,head);tie(hip,head,.65,.71);
 const arms=[],legs=[];
 for(const d of [-1,1]){
   const shoulder=particle(.212*d,.438,-.055,.113,2),elbow=particle(.388*d,.225,.02,.09);
   const hand=particle(.46*d,.113,-.225,.083);
   tie(shoulder,chest);tie(hip,shoulder);tie(head,shoulder,.312,.362);
   tie(shoulder,elbow);tie(elbow,hand);tie(shoulder,hand,.21,.56);tie(chest,elbow,.26,.56);
   const knee=particle(.155*d,-.255,-.268,.123,1.5);
   const foot=particle((p.gear==='board'?.27:.185)*d,-.606,-.072,.19,1.8);
   tie(hip,knee,.392);tie(knee,foot,.39);tie(hip,foot,.32,.773);
   tie(chest,knee,.38,.84);tie(shoulder,knee,.4,.86);tie(head,knee,.34,1.13);
   const leg={knee,foot},arm={shoulder,elbow,hand};
   if(p.gear!=='board'){
     // Rigid ski with a little ankle flex. A tip catching the snow
     // also tugs on the knee, instead of passing through the hillside.
     leg.tip=particle(.185*d,-.745,-1.03,.044,.44);
     leg.tail=particle(.185*d,-.774,.788,.029,.42);
     tie(leg.tip,leg.tail);tie(leg.tip,foot);tie(leg.tail,foot);
     tie(leg.tip,knee,.83,1.08);tie(leg.tail,knee,1.03,1.2);
     arm.pole=particle(.65*d,-.668,.706,.04,.16);
     tie(hand,arm.pole,1.22);
   }
   arms.push(arm);legs.push(leg);
 }
 tie(arms[0].shoulder,arms[1].shoulder);
 tie(legs[0].knee,legs[1].knee,.17,.58);
 tie(legs[0].foot,legs[1].foot,...(p.gear==='board'?[.54,.54]:[.21,1.14]));
 return {points,links,hip,chest,head,arms,legs,ground:p.ground};
}

export function stepRagdoll(c,p,dt){
 const w=p.wreck;
 if(!p.crash||!w||w.over)return;
 const body=w.body??=skeleton(p,dt);
 const drop=body.ground-p.ground;
 body.ground=p.ground;
 for(const {pos,old} of body.points){
   delta.subVectors(pos,old).multiplyScalar(.992);
   old.copy(pos);old.y+=drop;
   pos.add(delta);pos.y+=drop-g*dt*dt;
 }
 // Sample the snow once per joint per physics tick. Pinned contacts slip
 // less than free limbs and only retain a little normal rebound.
 for(const a of body.points){
   a.floor=c.height(p.x+a.pos.x,p.s-a.pos.z)-p.ground+a.r;
 }
 for(let iter=0;iter<7;iter++){
   for(const {a,b,min,max} of body.links){
     delta.subVectors(a.pos,b.pos);
     const len=delta.length()||1e-6;
     if(len>=min&&len<=max)continue;
     delta.multiplyScalar((len-Math.max(min,Math.min(max,len)))/(len*(a.weight+b.weight)));
     a.pos.addScaledVector(delta,-a.weight);b.pos.addScaledVector(delta,b.weight);
   }
   const hip=body.hip.pos;
   hip.x*=.997;hip.z*=.997;
   for(const {pos,old,floor} of body.points){
     if(pos.y>=floor)continue;
     const bounce=Math.max(0,old.y-pos.y)*.13;
     pos.y=floor;old.y=floor-bounce;
     old.x+=(pos.x-old.x)*.14;old.z+=(pos.z-old.z)*.14;
   }
 }
}
