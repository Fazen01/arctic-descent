// Draws the other riders from riders.js with the same model as the player,
// in their own coat colours. One model per rider, reused from run to run.
import * as T from 'three';
import {makeRider} from './rider.js';

// The three jacket colours of the player's model, and how each maps onto a coat colour.
const jacket=[[0xf34921,0],[0xff722d,.22],[0xb5261f,-.3]].map(([hex,shade])=>[new T.Color(hex),shade]);
const white=new T.Color(0xffffff),black=new T.Color(0x000000);
function dress(model,coat){
 const seen=new Set();
 model.root.traverse(o=>{
   const mat=o.material;
   if(!mat||seen.has(mat))return;
   seen.add(mat);
   mat.userData.part??=jacket.findIndex(([c])=>c.equals(mat.color));
   if(mat.userData.part<0)return;
   const shade=jacket[mat.userData.part][1];
   mat.color.set(coat).lerp(shade>0?white:black,Math.abs(shade));
 });
}
export function createRidersView(scene){
 const pool=[];
 let dressed=null;
 // (east, north) is where the player is. Riders further than `reach` metres away are not drawn.
 function update(traffic,east=0,north=0,reach=190){
   if(traffic!==dressed){
     dressed=traffic;
     traffic?.riders.forEach((r,i)=>{pool[i]??=makeRider(scene);dress(pool[i],r.coat)});
   }
   pool.forEach((model,i)=>{
     const r=traffic?.riders[i],show=!!r&&!r.parked&&(r.east-east)**2+(r.north-north)**2<reach*reach;
     model.root.visible=show;
     if(show)model.update(r.q,r.lane??traffic.lane);   // bystanders beside a lift each bring their own piste
   });
 }
 return {update,hide(){update(null)}};
}
