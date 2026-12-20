// The rocket pack on the rider's back (rocket.js) and its flame. Two tanks, a manifold between
// them and two nozzles; the flames grow with p.rocket.burn and flicker.
// First built plain by the riding agent, restyled by the graphics agent.
import * as T from 'three';

const {sin,PI}=Math;
let plumeLayers;
// body is the rider's torso group, so the pack leans and tucks with it. mesh(group,geometry,colour)
// is the rider model's own mesh maker, so the ghost gets its ghost material.
export function makeRocketLook(body,mesh,ghost=false){
 const pack=new T.Group();body.add(pack);pack.visible=false;
 const tank=new T.CylinderGeometry(.06,.06,.3,10),cap=new T.SphereGeometry(.06,10,6),band=new T.CylinderGeometry(.064,.064,.035,10),
  bell=new T.CylinderGeometry(.03,.062,.1,10,1,true),throat=new T.CylinderGeometry(.026,.03,.05,8),box=new T.BoxGeometry();
 const at=(m,x,y,z)=>{m.position.set(x,y,z);return m};
 const flames=[],down=new T.Vector3(0,-1,0),aim=new T.Vector3(),local=new T.Quaternion();
 // Draw a hot spine inside a translucent envelope. Fade out at the
 // tail so there is no hard geometric cap against the white snow.
 const fire=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
 fire.forceSinglePass=true;
 function plume(core){
   const g=new T.CylinderGeometry(.055,.003,1,12,10,true),pos=g.attributes.position,rgba=[];
   const hot=new T.Color(core?0xfffef1:0x79cfff),mid=new T.Color(core?0xffe994:0xffa438),end=new T.Color(0xff4a19);
   for(let i=0;i<pos.count;i++){
     const t=.5-pos.getY(i),w=(core?.68:1)*(1+.68*sin(t*PI));
     pos.setXYZ(i,pos.getX(i)*w,-t,pos.getZ(i)*w);
     const color=hot.clone().lerp(mid,Math.min(1,4*t)).lerp(end,t*t);
     rgba.push(color.r,color.g,color.b,(core?1:.66)*(1-t**1.5));
   }
   g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
   return g;
 }
 const layers=ghost?[]:(plumeLayers??=[plume(false),plume(true)]);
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
  const flame=new T.Group();flame.position.y=-.125;nozzle.add(flame);
  layers.forEach((g,i)=>{
   const part=new T.Mesh(g,fire);part.scale.y=i?.65:1;part.renderOrder=4+i;flame.add(part);
  });
  flames.push({nozzle,flame,side});
 }
 // Called every frame with the run state.
 function update(p,heading=0){
  const r=p.rocket;
  pack.visible=!!r;
  if(!r)return;
  const burn=r.burn||0,t=p.time||0;
  if(burn>.02)body.getWorldQuaternion(local).invert();
  flames.forEach(({nozzle,flame,side},i)=>{
   flame.visible=burn>.02;
   if(!flame.visible){nozzle.rotation.set(-.95,0,side*.16);return}
   // Swivel the nozzles with the direction of travel. A snowboarder's
   // shoulders face across the slope, even more so when riding switch.
   const a=heading-side*.135;
   aim.set(-sin(a),-.25-.022*sin(t*3+i),Math.cos(a)).applyQuaternion(local);
   aim.z=Math.max(.08,aim.z);
   nozzle.quaternion.setFromUnitVectors(down,aim.normalize());
   const flicker=1+.14*sin(t*61+i*2.1)+.08*sin(t*127+i);
   flame.scale.set(.67+.68*burn,(.12+.92*burn)*flicker,.67+.68*burn);
   // The layers shiver against each other.
   flame.children.forEach((part,k)=>part.rotation.y=t*(9+4*k)+i);
  });
 }
 // Where the flames leave the pack, in the torso's frame: for smoke and blown snow (view.js).
 const exhaust=new T.Vector3(0,.02,rear+.12);
 return {update,exhaust};
}
