// Draws the other riders from riders.js with the same model as the player,
// in their own coat colours. Keep a model only while its rider is visible.
import {makeRider} from './rider.js';

export function createRidersView(scene){
 const pool=[],active=new Map();
 // (east, north) is where the player is. Riders further than `reach` metres away are not drawn.
 function update(traffic,east=0,north=0,reach=190,visible){
   // Key by rider so one rider leaving the screen doesn't force every
   // subsequent rider to change clothes or inherit an animation.
   if(traffic)for(let i=0;i<traffic.riders.length;i++){
     const r=traffic.riders[i];
     if(r.parked||(r.east-east)**2+(r.north-north)**2>=reach*reach)continue;
     if(visible&&!visible(r.east,r.q.y+.8,r.north,4))continue;
     let model=active.get(r);
     if(!model){
       model=pool.pop()??makeRider(scene,false,true);
       active.set(r,model);
     }
     if(model.style!==i||model.coat!==r.coat){
       model.dress(r.coat,i);model.style=i;model.coat=r.coat;
     }
     model.used=model.root.visible=true;
     model.update(r.q,r.lane??traffic.lane);
   }
   for(const [r,model] of active){
     if(model.used){model.used=false;continue}
     model.root.visible=false;pool.push(model);active.delete(r);
   }
 }
 return {update,hide(){update(null)}};
}
