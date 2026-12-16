// Draws the other riders from riders.js with the same model as the player,
// in their own coat colours. One model per rider, reused from run to run.
import * as T from 'three';
import {makeRider} from './rider.js';

// Each rider wears a coat of their own colour: makeRider's dress() recolours the jacket.
const dress=(model,coat)=>model.dress(coat);
export function createRidersView(scene){
 const pool=[];
 let dressed=null;
 // (east, north) is where the player is. Riders further than `reach` metres away are not drawn.
 function update(traffic,east=0,north=0,reach=190){
   if(traffic!==dressed){
     dressed=traffic;
     traffic?.riders.forEach((r,i)=>{pool[i]??=makeRider(scene,false,true);dress(pool[i],r.coat)});
   }
   pool.forEach((model,i)=>{
     const r=traffic?.riders[i],show=!!r&&!r.parked&&(r.east-east)**2+(r.north-north)**2<reach*reach;
     model.root.visible=show;
     if(show)model.update(r.q,r.lane??traffic.lane);   // bystanders beside a lift each bring their own piste
   });
 }
 return {update,hide(){update(null)}};
}
