// Render the loaded strand with the same equipment, grip and body
// animation as the player. A model stays assigned to the same person
// as towers go past, even when crossing a cable-spacing boundary.
import {makeRider} from './rider.js';
import {createLiftView} from './liftview.js';
import {cableSlots,passenger} from './lifts.js';
import {coats} from './riders.js';

export function passengerLook(lift,id){
 let seed=Math.imul(lift.id^id,0x45d9f3b);
 seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
 const key=(seed^(seed>>>16))>>>0;
 return {gear:key%5===1?'board':'ski',coat:coats[(key>>>5)%coats.length],style:key>>>11};
}

export function createPassengers(group){
 const pool=[],active=new Map();
 function acquire(key,look){
   if(active.has(key))return active.get(key);
   const actor=pool.pop()??{model:makeRider(group,false,true),grip:createLiftView(group)};
   actor.model.dress(look.coat,look.style);
   actor.look=look;
   active.set(key,actor);
   return actor;
 }
 function line(course,at,time,rider,x,y,visible){
   const {geo,lift}=course;
   for(const {id,u,empty} of cableSlots(lift,at,time,rider,164)){
     if(u< -14||u>=geo.total+10)continue;
     const pos=geo.position(1,u);
     if((pos.x-x)**2+(pos.y-y)**2>133**2)continue;
     const key=lift.id+'/'+id,look=active.get(key)?.look??passengerLook(lift,id);
     const p=passenger(course,u,look.gear,empty),L=p.onLift;
     const exit=Math.max(0,L.off-1);
     const slide=.13*exit*exit;
     const east=L.east+slide*Math.cos(L.bearing),north=L.north-slide*Math.sin(L.bearing);
     // Keep the entire carrier and its passenger, including the offset
     // between skier and grip during loading and the glide away.
     const car=L.carrier;
     if(visible&&!visible(east,p.y+.8,north,4)&&
       !visible(car.x,(car.z+p.y)*.5,car.y,4+Math.abs(car.z-p.y)*.5))continue;
     const actor=acquire(key,look);
     actor.used=true;
     p.stature=actor.model.root.scale.y;
     actor.grip.update(p);
     actor.model.root.visible=!empty;
     if(!actor.model.root.visible)continue;
     actor.model.update(p,{xy:()=>[east,north],bearing:()=>L.bearing+Math.min(1.25,exit*.2),
       height:(_,s)=>s*L.slope});
   }
 }
 function finish(){
   for(const [key,actor] of active){
     if(actor.used){actor.used=false;continue}
     actor.model.root.visible=false;actor.grip.hide();
     pool.push(actor);active.delete(key);
   }
 }
 return {line,finish};
}
