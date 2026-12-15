// A plain rocket pack and flame for the rider model (rider.js), added by the riding
// agent so the rocket boost (rocket.js) can be seen. Two small tanks on the back and a
// flame from each that grows with p.rocket.burn. The graphics agent's rocket pack can
// replace all of it.
import * as T from 'three';

const {sin}=Math;
// body is the rider's torso group, so the pack leans and tucks with it. mesh(group,geometry,colour)
// is the rider model's own mesh maker.
export function makeRocketLook(body,mesh,ghost=false){
 const pack=new T.Group();body.add(pack);pack.visible=false;
 const tank=new T.CylinderGeometry(.062,.062,.34,10),cap=new T.SphereGeometry(.062,10,6),nozzle=new T.CylinderGeometry(.036,.058,.07,10);
 const flames=[];
 // Glowing, see-through and unlit, drawn over the snow behind it.
 const glow=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false});
 const outer=glow(0xff7a1f,.85),inner=glow(0xfff0b0,.95);
 const cone=new T.ConeGeometry(.07,1,10,1,true);
 cone.translate(0,-.5,0);   // the tip hangs below the nozzle, so scaling its length keeps it attached
 for(const side of [-1,1]){
  const x=side*.105;
  mesh(pack,tank,0x9aa7b4,x,.27,.33);
  mesh(pack,cap,0xc8d2dc,x,.44,.33);
  mesh(pack,nozzle,0x071626,x,.07,.33);
  if(ghost)continue;
  const flame=new T.Group();flame.position.set(x,.04,.33);flame.rotation.x=-1;   // back and a little down
  flame.add(new T.Mesh(cone,outer));
  const core=new T.Mesh(cone,inner);core.scale.set(.5,.62,.5);flame.add(core);
  pack.add(flame);flames.push(flame);
 }
 // Called every frame with the run state.
 function update(p){
  const r=p.rocket;
  pack.visible=!!r;
  if(!r)return;
  const burn=r.burn||0,t=p.time||0;
  flames.forEach((flame,i)=>{
   flame.visible=burn>.02;
   const flicker=1+.16*sin(t*61+i*2.1)+.09*sin(t*127+i);
   flame.scale.set(.7+.5*burn,(.18+.6*burn)*flicker,.7+.5*burn);
  });
 }
 return {update};
}
