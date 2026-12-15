import * as T from 'three';
import {clamp} from './ski.js';
import {makeBoardLook,boardStance} from './boardlook.js';
import {makeRocketLook} from './rocketlook.js';
import {makeSeatLook} from './seatlook.js';

const v=(x,y,z)=>new T.Vector3(x,y,z),up=v(0,1,0);
function group(parent,...xyz){
 const g=new T.Group();parent.add(g);if(xyz.length)g.position.set(...xyz);return g;
}
// Elliptical sections describe the folded fabric, helmet and curved ski profile.
function loft(rings,n=12){
 const verts=[],tri=[];
 for(let j=0;j<rings.length;j++){
  const [y,a,b,z=0]=rings[j];
  for(let i=0;i<n;i++){
   const k=i*Math.PI*2/n,l=j*n+i,o=j*n+(i+1)%n;
   verts.push(a*Math.sin(k),y,z+b*Math.cos(k));
   if(j)tri.push(l-n,o-n,l,l,o-n,o);
   if(i>1&&j===0)tri.push(0,i,i-1);
   if(i>1&&j===rings.length-1)tri.push(j*n,l-1,l);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);geo.computeVertexNormals();
 return geo;
}
function skiShape(){
 const profile=[[-1.02,.16,.028],[-.98,.14,.065],[-.88,.055,.075],[-.72,.016,.072],[0,.01,.054],[.68,.016,.067],[.81,.046,.066],[.87,.08,.05]];
 const verts=[],tri=[];
 profile.forEach(([z,y,w],i)=>{
  verts.push(-w,y,z,w,y,z,-w,y-.027,z,w,y-.027,z);
  if(!i)return;
  const k=i*4;
  for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]]){
   tri.push(k+a-4,k+a,k+b,k+a-4,k+b,k+b-4);
  }
 });
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);geo.computeVertexNormals();return geo;
}
export function makeRider(parent,ghost=false){
 const root=group(parent),body=group(root),head=group(body);
 const orange=0xf34921,red=0xb5261f,fire=0xff722d,navy=0x102239,slate=0x244061,
  black=0x071626,white=0xfff1cc,gold=0xffb521;
 const palette=new Map();
 function mesh(g,geo,col,x=0,y=0,z=0){
  if(!palette.has(col)){
    const mat=ghost?new T.MeshBasicMaterial({color:new T.Color(col).lerp(new T.Color(0x55deff),.72),transparent:true,opacity:.32,depthWrite:false}):
     new T.MeshPhongMaterial({color:col,shininess:col===gold?60:9,specular:col===gold?0xffde80:0x151515,flatShading:true});
    palette.set(col,mat);
  }
  let m=new T.Mesh(geo,palette.get(col));
  m.position.set(x,y,z);m.castShadow=!ghost;m.receiveShadow=false;g.add(m);return m;
 }
 const sphere=new T.SphereGeometry(1,12,8),boxGeo=new T.BoxGeometry();
 function box(g,c,x,y,z,w,h,d){
  const m=mesh(g,boxGeo,c,x,y,z);m.scale.set(w,h,d);return m;
 }
 function ell(g,c,x,y,z,w,h,d){
  const m=mesh(g,sphere,c,x,y,z);m.scale.set(w,h,d);return m;
 }
 function rod(g,c,a,b,r){
  const m=mesh(g,new T.CylinderGeometry(r,r,a.distanceTo(b),7),c);
  m.position.lerpVectors(a,b,.5);m.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());return m;
 }
 function limb(c,bands){
   return mesh(root,loft(bands,9),c);
 }
 function pose(m,a,b){
   m.position.copy(a);const d=b.clone().sub(a);m.scale.y=d.length();m.quaternion.setFromUnitVectors(up,d.normalize());
 }
 mesh(body,loft([[-.095,.185,.135],[-.055,.231,.157],[.01,.223,.165],[.065,.194,.154],[.14,.216,.147],[.32,.236,.153],[.47,.257,.153],[.53,.207,.142],[.58,.105,.106]]),orange);
 mesh(body,loft([[-.092,.186,.139],[-.054,.233,.158],[-.024,.23,.166]]),red);
 ell(body,navy,0,.52,-.04,.132,.16,.122);
 // Hood and a compact backcountry pack with webbing, top flap and pull tab.
 ell(body,red,0,.48,.125,.23,.16,.134);
 ell(body,fire,0,.52,.135,.21,.115,.139);
 ell(body,navy,0,.28,.181,.18,.245,.111);
 mesh(body,loft([[.07,.116,.08,.186],[.12,.152,.093,.194],[.39,.157,.109,.19],[.465,.127,.072,.186]]),slate);
 ell(body,navy,0,.366,.249,.145,.096,.061);
 box(body,gold,0,.32,.312,.034,.064,.011);
 box(body,black,0,.187,.284,.196,.016,.015);
 box(body,fire,.068,.174,.298,.012,.038,.015);
 for(const side of [-1,1]){
   rod(body,navy,v(side*.125,.22,.20),v(side*.179,.535,.059),.034);
   rod(body,navy,v(side*.18,.535,.059),v(side*.142,.30,-.129),.036);
   rod(body,black,v(side*.21,.086,.013),v(side*.123,.117,.239),.023);
 }
 // Helmet, goggle band, reflective lens and ear guards.
 head.position.set(0,.66,-.076);
 ell(head,black,0,-.013,-.012,.151,.172,.143);
 mesh(head,loft([[-.022,.159,.178], [.048,.172,.192],[.118,.148,.156],[.16,.101,.102],[.174,.038,.042]],14),navy);
 mesh(head,loft([[-.026,.167,.185],[.02,.173,.194]],14),slate);
 box(head,white,0,-.003,.192,.066,.013,.008);
 ell(head,gold,0,-.006,-.144,.164,.071,.061);
 for(const side of [-1,1]){
   ell(head,navy,.139*side,-.053,0,.028,.075,.061);
   box(head,black,.064*side,.152,.025,.02,.014,.078).rotation.z=-side*.37;
   box(head,fire,.165*side,0,.045,.009,.025,.052);
 }
 const limbs=[];
 for(const side of [-1,1]){
   const ski=group(root),boot=group(ski);
   mesh(ski,skiShape(),0xec3724);
   box(ski,black,0,.024,.386,.118,.016,.39);
   box(ski,navy,0,.025,-.55,.118,.013,.37);
   for(const z of [-.78,.626,.685]){
    box(ski,white,0,.026,z,.13,.012,.032).rotation.y=.26;
   }
   for(const z of [-.19,.176])box(boot,black,0,.066,z,.119,.1,.082);
   box(boot,navy,0,.10,-.04,.142,.138,.306);
   mesh(boot,loft([[.107,.09,.11],[.227,.079,.094,-.032],[.3,.085,.092,-.041]],10),black);
   for(const y of [.155,.244])box(boot,gold,0,y,-.024,.164,.024,.178);
   const thigh=limb(navy,[[0,.11,.115],[.25,.126,.136],[.71,.105,.116],[.93,.115,.113],[1,.09,.10]]);
   const calf=limb(slate,[[0,.083,.09],[.15,.095,.102],[.55,.1,.094],[.68,.087,.09],[.88,.104,.09],[1,.094,.093]]);
   const cuff=limb(navy,[[0,.102,.107],[1,.094,.10]]);
   const upper=limb(orange,[[0,.078,.09],[.2,.102,.098],[.6,.083,.082],[.87,.094,.081],[1,.079,.081]]);
   const arm=limb(orange,[[0,.082,.084],[.27,.09,.079],[.75,.074,.069],[.91,.083,.079],[1,.062,.059]]);
   const elbow=ell(root,red,0,0,0,.078,.082,.079),shoulder=ell(root,fire,0,0,0,.097,.098,.096);
   const hand=group(root);ell(hand,black,0,0,0,.074,.075,.092);box(hand,slate,0,.043,0,.119,.052,.109);
   const pole=group(hand);
   rod(pole,black,v(0,.09,0),v(0,-.135,0),.02);
   rod(pole,gold,v(0,-.1,0),v(0,-.82,0),.011);
   rod(pole,navy,v(0,-.82,0),v(0,-1.23,0),.009);
   ell(pole,black,0,-1.131,0,.062,.009,.062);
   limbs.push({side,ski,thigh,calf,cuff,upper,arm,elbow,shoulder,hand,pole});
 }
 // A snowboard run (p.gear, board.js) swaps the skis and poles for a board: see boardlook.js.
 const boardLook=makeBoardLook(root,limbs,mesh);
 // The rocket pack and its flame (p.rocket, rocket.js): see rocketlook.js.
 const rocketLook=makeRocketLook(body,mesh,ghost);
 // On a snowmobile or a sled (p.vehicle, vehicles.js) the rider sits: see seatlook.js.
 const seatLook=makeSeatLook(root,limbs);
 function update(p,c){
  const seated=seatLook.sit(p);
  if(seated)p=seated;
  const {x,s,y,tuck,air,yaw,crash,spring}=p,board=p.gear==='board';
  // On a board the lean tips the whole rider onto an edge instead of shifting the hips.
  const lean=board?0:p.lean,brake=board?0:p.brake;
  boardLook.wear(board);rocketLook.update(p);seatLook.wear(!!p.vehicle,board);
  // A rider who is down (p.down, crash.js) goes limp: legs and skis apart, arms thrown out.
  const sprawl=p.down||0;
  const flight=clamp(air*1.1,0,1);
  const [east,north]=c.xy(x,s);
  root.position.set(east,y+.035,-north);
  const tilt=Math.atan((c.height(x+.5*Math.sin(yaw),s+.5*Math.cos(yaw))-c.height(x-.5*Math.sin(yaw),s-.5*Math.cos(yaw))));
  root.rotation.set(clamp(tilt,-.59,.42)*(1-flight)-.068*flight,-c.bearing(s)-yaw+flight*.16,.025*flight,'YXZ');
  // Flips (tricks.js): turn the whole rider about the hips. pitch is positive in a
  // backflip, roll is positive in a side flip to the right.
  if(p.pitch||p.roll){
   const hips=v(0,.85,0),turn=new T.Quaternion().setFromEuler(new T.Euler(p.pitch||0,0,-(p.roll||0),'ZXY'));
   root.position.add(hips.clone().applyQuaternion(root.quaternion));
   root.quaternion.multiply(turn);
   root.position.sub(hips.applyQuaternion(root.quaternion));
  }
  // A crash (crash.js): p.down is 1 when the rider lies on the snow, so bring the hips down to it.
  if(p.down)root.position.y-=.62*p.down;
  const flex=.102*tuck+.115*flight+.06*brake+Math.abs(lean)*.06+spring*.14+crash*.069;
  const hip=v(lean*.24,.844-flex,.087+.08*tuck);
  body.position.copy(hip);
  body.rotation.set(-.37-.394*tuck-.16*flight-.22*spring,.12*lean,-.28*lean+.12*crash*Math.sin(crash*13),'ZXY');
  head.position.y=.677+.037*tuck;
  head.rotation.x=.33+.31*tuck;
  head.rotation.y=-.22*lean;
  for(const m of limbs){
   const {side,hand}=m;
   const shift=side*lean;
   const foot=board?v(side*boardStance,.03,0):v(side*(.174+.11*brake+.035*flight),flight*(.1+.065*side),-.092*shift);
   if(sprawl&&!board){foot.x+=side*.15*sprawl;foot.z+=side*.26*sprawl}
   m.ski.position.copy(foot);
   if(board)m.ski.rotation.set(0,0,0);else m.ski.rotation.set(flight*(.17+.12*side)+side*.3*sprawl,side*brake*.25-side*flight*.08+side*.75*sprawl,-lean*.27);
   const ankle=foot.clone().add(v(0,.202,-.032)),seat=hip.clone().add(v(.107*side,0,0));
   // Project the knee forward while shortening the hip-to-ankle distance.
   const knee=ankle.clone().lerp(seat,.48);
   knee.z-=Math.sqrt(Math.max(.01,.383**2-.25*ankle.distanceToSquared(seat)));
   knee.x+=lean*.083;
   pose(m.thigh,knee,seat);pose(m.calf,ankle,knee);pose(m.cuff,ankle,ankle.clone().lerp(knee,.21));
   const a=v(side*.223,.436,0).applyQuaternion(body.quaternion).add(hip);
   const b=a.clone().add(v(side*(.144-.088*tuck+.07*flight+.2*sprawl),-.24+.08*tuck+.09*flight-.055*shift+.22*sprawl,.082+.04*tuck));
   const d=b.clone().add(v(side*(.042-.125*tuck+.09*flight+.17*sprawl),-.091+.23*tuck+.052*flight+.2*sprawl,-.253-.047*tuck+.115*shift));
   m.shoulder.position.copy(a);m.elbow.position.copy(b);hand.position.copy(d);
   pose(m.upper,a,b);pose(m.arm,b,d);
   m.pole.rotation.set(-.82-.41*tuck-.26*flight+.25*shift,side*(.05+.19*tuck),side*(.21+.21*flight+.8*sprawl),'ZXY');
  }
  if(board)boardLook.pose(p,body,head);
  else if(p.stance)root.quaternion.multiply(new T.Quaternion().setFromAxisAngle(up,-p.stance));   // skis spinning a 360 (tricks.js)
  if(seated)seatLook.place(p,c);
 }
 return {root,update};
}
