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
 const pool=[],active=new Map(),claimed=new Map();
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
   if(rider?.id===lift.id)claimed.set(lift.id,rider.serial);
   const own=claimed.get(lift.id);
   // Include the riders who have released the tow but are still
   // skiing away in sight of the station. Cull by their real position.
   for(const {id,u,empty} of cableSlots(lift,at,time,rider,at>geo.total-170?310:164)){
     // Keep the player's former carrier empty after control returns.
     if(id===own&&u>geo.total)continue;
     if(u< -14||u>geo.total+(empty?7:139))continue;
     if(u<=geo.total){
       const pos=geo.position(1,u);
       if((pos.x-x)**2+(pos.y-y)**2>133**2)continue;
     }
     const key=lift.id+'/'+id,look=active.get(key)?.look??passengerLook(lift,id);
     const p=passenger(course,u,look.gear,empty),L=p.onLift;
     const {east,north}=L;
     if(L.off>0&&(east-x)**2+(north-y)**2>150**2)continue;
     // Keep the entire carrier and its passenger, including the offset
     // between skier and grip during loading and the glide away.
     const car=L.carrier;
     if(visible&&!visible(east,p.y+.8,north,4)&&
       (!car.visible||!visible(car.x,(car.z+p.y)*.5,car.y,4+Math.abs(car.z-p.y)*.5)))continue;
     const actor=acquire(key,look);
     actor.used=true;
     p.stature=actor.model.root.scale.y;
     actor.grip.update(p);
     actor.model.root.visible=!empty;
     if(!actor.model.root.visible)continue;
     actor.model.update(L.off>=1.6?{...p,onLift:null}:p,{xy:()=>[east,north],bearing:()=>L.bearing,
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
