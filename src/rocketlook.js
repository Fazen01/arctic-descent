// The rocket pack on the rider's back (rocket.js) and its flame. Two tanks, a manifold between
// them and two nozzles; the flames grow with p.rocket.burn and flicker.
// First built plain by the riding agent, restyled by the graphics agent.
import * as T from 'three';

const {sin,PI}=Math;
// body is the rider's torso group, so the pack leans and tucks with it. mesh(group,geometry,colour)
// is the rider model's own mesh maker, so the ghost gets its ghost material.
export function makeRocketLook(body,mesh,ghost=false){
 const pack=new T.Group();body.add(pack);pack.visible=false;
 const tank=new T.CylinderGeometry(.06,.06,.3,10),cap=new T.SphereGeometry(.06,10,6),band=new T.CylinderGeometry(.064,.064,.035,10),
  bell=new T.CylinderGeometry(.03,.062,.1,10,1,true),throat=new T.CylinderGeometry(.026,.03,.05,8),box=new T.BoxGeometry();
 const at=(m,x,y,z)=>{m.position.set(x,y,z);return m};
 const flames=[];
 // Flames are unlit and see-through. Not additive: against sunlit snow an additive flame is lost.
 const fire=(color,opacity)=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});
 const layers=[[fire(0xff4a12,.62),1,1],[fire(0xffa51f,.8),.66,.74],[fire(0xfff3c4,.95),.36,.46]];
 const cone=new T.ConeGeometry(.066,1,10,1,true);
 cone.translate(0,-.5,0);   // the tip hangs below the nozzle, so scaling its length keeps it attached
 const rear=.335;
 at(mesh(pack,box,0x244061),0,.27,rear-.02).scale.set(.17,.16,.07);                 // manifold between the tanks
 at(mesh(pack,box,0xffb521),0,.3,rear+.02).scale.set(.05,.05,.012);                 // fuel gauge
 for(const side of [-1,1]){
  const x=side*.105;
  at(mesh(pack,tank,0xdde5ee),x,.28,rear);
  at(mesh(pack,cap,0xdde5ee),x,.43,rear);
  at(mesh(pack,band,0xd8321f),x,.36,rear);
  at(mesh(pack,band,0x244061),x,.17,rear);
  // The nozzle points back and down, a little outward.
  const nozzle=new T.Group();nozzle.position.set(x,.12,rear);nozzle.rotation.set(-.95,0,side*.16);pack.add(nozzle);
  at(mesh(nozzle,throat,0x071626),0,-.01,0);
  at(mesh(nozzle,bell,0x4e6278),0,-.08,0);
  if(ghost)continue;
  const flame=new T.Group();flame.position.y=-.1;nozzle.add(flame);
  for(const [material,width,length] of layers){
   const part=new T.Mesh(cone,material);part.scale.set(width,length,width);part.renderOrder=4;flame.add(part);
  }
  flames.push(flame);
 }
 // Called every frame with the run state.
 function update(p){
  const r=p.rocket;
  pack.visible=!!r;
  if(!r)return;
  const burn=r.burn||0,t=p.time||0;
  flames.forEach((flame,i)=>{
   flame.visible=burn>.02;
   if(!flame.visible)return;
   const flicker=1+.14*sin(t*61+i*2.1)+.08*sin(t*127+i);
   flame.scale.set(.75+.45*burn,(.16+.62*burn)*flicker,.75+.45*burn);
   // The layers shiver against each other.
   flame.children.forEach((part,k)=>part.rotation.y=t*(9+4*k)+i);
  });
 }
 // Where the flames leave the pack, in the torso's frame: for smoke and blown snow (view.js).
 const exhaust=new T.Vector3(0,.02,rear+.12);
 return {update,exhaust};
}
