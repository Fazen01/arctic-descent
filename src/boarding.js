// Project the cable solver into the skier's existing open course. Boarding
// never changes the terrain, weather, tracks, or the skier's session stats.
import {angleDiff} from './earth.js';
import {liftGeometry,liftCourse,liftMotion,newLiftRide,stepLift} from './lifts.js';
import {clamp,mix} from './ski.js';

const {sin,cos,hypot,atan2}=Math;
const ease=t=>t*t*(3-2*t);
const stations=new Map();
export function queue(lift){
 if(!stations.has(lift)){
   const {x,y,angle}=liftGeometry(lift).position(1,0);
   stations.set(lift,{east:x+1.7*cos(angle),north:y-1.7*sin(angle),heading:angle});
 }
 return stations.get(lift);
}
export function entrance(lift){
 const {east,north,heading}=queue(lift);
 return {east:east-4*sin(heading),north:north-4*cos(heading),heading};
}
export const walkingSpeed=4.2;
export function canBoard(p,lift){
 if(!p.exploring||p.escape||p.onLift||p.vehicle?.kind==='snowmobile'||p.crash||p.air>0||p.done||p.speed>walkingSpeed)return false;
 const {east,north,heading}=queue(lift),de=p.east-east,dn=p.north-north;
 const side=de*cos(heading)-dn*sin(heading),along=de*sin(heading)+dn*cos(heading);
 // Leave the return side, support post and adjacent pistes free.
 return side>=-1.95&&side<=2.5&&along>=-5.2&&along<=2;
}
export function board(c,skier,lift,clock){
 const course=liftCourse(lift),target=queue(lift);
 const dx=target.east-skier.east,dy=target.north-skier.north;
 const length=hypot(dx,dy),duration=clamp(.65+length*.29,.8,2.25);
 const p=newLiftRide(course,clock+duration,{gear:skier.gear});
 const L=p.onLift;
 // Allow time to step sideways even when a carrier has just arrived.
 if(L.u>-3)L.u-=L.spacing;
 L.phase='approach';L.blend=0;
 const dir=length>.5?atan2(dx,dy):target.heading;
 const heading=skier.heading,entry=heading+angleDiff(dir,heading);
 const end=entry+angleDiff(target.heading,entry);
 const tangent=Math.min(length*.5,skier.speed*duration*.43);
 const ex=skier.east+tangent*sin(heading),ny=skier.north+tangent*cos(heading);
 let time=0;
 function project(e,n,a){
   [p.x,p.s]=c.nearest(e,n);
   p.east=e;p.north=n;p.heading=a;p.line=p.yaw=angleDiff(a,c.axis);
   p.ground=c.height(p.x,p.s);p.y=p.ground+L.clearance;
 }
 function approach(dt){
   const t=clamp((time+=dt)/duration,0,1),v=1-t;
   const e=v*v*skier.east+2*v*t*ex+t*t*target.east;
   const n=v*v*skier.north+2*v*t*ny+t*t*target.north;
   const a=mix(mix(heading,entry,ease(Math.min(1,t*2))),end,ease(t));
   p.time=time;p.speed=mix(skier.speed,1.3,t);p.brake=skier.brake*v;
   p.lean=skier.lean*v+sin(t*Math.PI)*clamp((end-heading)*.13,-.32,.32);
   L.bearing=a;L.east=e;L.north=n;L.carrier.visible=false;L.blend=ease(t)*.5;
   project(e,n,a);
   if(t===1)L.phase='wait';
 }
 approach(0);
 function step(input,dt){
   if(L.phase==='approach'){approach(dt);return}
   stepLift(course,p,input,dt);
   L.blend=L.off?1-ease(clamp(L.off/10,0,1)):Math.min(1,L.blend+dt);
   // Glide to the outside of the terminal in an arc. Its last tangent
   // becomes the heading of the skier when control returns.
   const a=L.bearing,f=1.5*clamp(L.off/11,0,1),r=11/1.5;
   const side=r*(1-cos(f)),along=r*sin(f)-L.off;
   L.east+=cos(a)*side+sin(a)*along;L.north+=cos(a)*along-sin(a)*side;
   L.bearing+=f;
   if(L.off>0){
     // The empty carrier rolls round the far bullwheel as the skis leave.
     const t=course.geo.towers.at(-1),r=liftMotion.offset;
     const a=t.angle-Math.min(Math.PI,L.off/r);
     Object.assign(L.carrier,{x:t.x+r*cos(a),y:t.y-r*sin(a),angle:a,visible:L.off<Math.PI*r});
   }
   project(L.east,L.north,L.bearing+p.yaw);
 }
 return {p,lift,step};
}
export function dismount(c,p,rider){
 c.place(p,rider.east,rider.north,rider.heading,2.4);
 Object.assign(p,{turn:0,lean:0,skid:0,brake:0,tuck:0,lock:0,spring:0,flight:0,launch:0,
   jumpBuffer:0,safe:1,where:null,done:false,wedge:null});
 if(p.vehicle){p.vehicle.v=p.speed;p.vehicle.steer=0}
 p.events.length=0;
}
