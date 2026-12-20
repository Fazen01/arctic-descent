import * as T from 'three';
import {clamp,ease,mix} from './ski.js';
import {makeBoardLook,boardStance} from './boardlook.js';
import {makeRocketLook} from './rocketlook.js';
import {makeSeatLook,machineFrame} from './seatlook.js';
import {buildKit,guestLook,glass,lensFinish} from './kit.js';
import {fabricFinish} from './tailoring.js';
import {mounts} from './machines.js';
import {engagement} from './lifts.js';

const v=(x,y,z)=>new T.Vector3(x,y,z),up=v(0,1,0);
function group(parent,...xyz){
 const g=new T.Group();parent.add(g);if(xyz.length)g.position.set(...xyz);return g;
}
const forward=v(0,0,-1);
// Where the joint between two bones lies (knee or elbow), given both ends, the bone lengths and
// the side it bends toward. A limb asked to reach further than its length is drawn straight.
export function joint(a,b,l1,l2,toward){
 const dir=b.clone().sub(a),length=Math.max(1e-4,dir.length());
 dir.divideScalar(length);
 const reach=Math.min(length,(l1+l2)*.999),along=(l1*l1-l2*l2+reach*reach)/(2*reach);
 const out=toward.clone().addScaledVector(dir,-toward.dot(dir));
 if(out.lengthSq()<1e-6)out.set(dir.y,-dir.x,0);
 return a.clone().addScaledVector(dir,along*length/reach).addScaledVector(out.normalize(),Math.sqrt(Math.max(0,l1*l1-along*along)));
}
export function makeRider(parent,ghost=false,guest=false){
 const root=group(parent),body=group(root),head=group(body);
 const palette=new Map();
 function mesh(g,geo,col,x=0,y=0,z=0){
  if(!palette.has(col)){
    const mat=ghost?new T.MeshBasicMaterial({color:new T.Color(col).lerp(new T.Color(0x55deff),.72),transparent:true,opacity:.32,depthWrite:false}):
     new T.MeshPhongMaterial({color:col,shininess:col===glass?80:8,specular:col===glass?0x65514a:0x101010,flatShading:false});
    if(!ghost&&col===glass)lensFinish(mat);
    palette.set(col,mat);
  }
  let m=new T.Mesh(geo,palette.get(col));
  m.userData.tint=col;
  m.position.set(x,y,z);m.castShadow=!ghost;m.receiveShadow=false;g.add(m);return m;
 }
 // The parts of one stiff piece (the torso, the helmet, a ski, a boot, a pole) are fused into a
 // single mesh coloured point by point, so a rider is drawn in a few dozen steps instead of
 // hundreds. Lenses keep their own shine in a mesh of their own.
 const tintOf=col=>ghost?new T.Color(col).lerp(new T.Color(0x55deff),.72):new T.Color(col);
 const fusedPlain=ghost?new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.32,depthWrite:false}):
   new T.MeshPhongMaterial({vertexColors:true,shininess:9,specular:0x10141a,flatShading:false});
 const fusedGlass=ghost?fusedPlain:new T.MeshPhongMaterial({vertexColors:true,shininess:60,specular:0xc2a690,flatShading:false});
 if(!ghost){lensFinish(fusedGlass);fabricFinish(fusedPlain)}
 const fused=[],point=new T.Vector3();
 function fuse(g){
  for(const shiny of [false,true]){
   const parts=g.children.filter(o=>o.isMesh&&o.userData.tint!==undefined&&(o.userData.tint===glass)===shiny);
   if(parts.length<2)continue;
   const position=[],color=[],cloth=[],index=[],spans=[];
   for(const m of parts){
    m.updateMatrix();
    const p=m.geometry.attributes.position,start=position.length/3,c=tintOf(m.userData.tint);
    for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(m.matrix);position.push(point.x,point.y,point.z);color.push(c.r,c.g,c.b);
      if(m.userData.face)cloth.push(point.x,point.y,point.z,-1);
      else if(g===body)cloth.push(point.x,point.y,point.z,0);else cloth.push(0,0,0,0)
    }
    if(m.geometry.index)for(const i of m.geometry.index.array)index.push(i+start);else for(let i=0;i<p.count;i++)index.push(i+start);
    spans.push({start,count:p.count,tint:m.userData.tint});
    g.remove(m);
   }
   const geometry=new T.BufferGeometry();
   if(guest&&g===body)geometry.userData.shell=new Float32Array(position);
   geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
   geometry.setAttribute('cloth',new T.Float32BufferAttribute(cloth,4));
   geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
   geometry.setIndex(index);geometry.computeVertexNormals();geometry.userData.spans=spans;
   const whole=new T.Mesh(geometry,shiny?fusedGlass:fusedPlain);
   whole.castShadow=!ghost;g.add(whole);fused.push(geometry);
  }
 }
 // Only guest garments change palette. The player keeps their outfit.
 function dress(coat,id=coat){
  if(ghost||!guest)return;
  const {height,width,colours,hemWidth,shoulders,length,loft}=guestLook(coat,id);
  root.scale.set(width,height,height);
  head.scale.setScalar(height>1?.942:1.04);
  for(const [col,t] of colours)palette.get(col)?.color.setHex(t);
  for(const geometry of fused){
   const original=geometry.userData.shell;
   if(original){
     const positions=geometry.attributes.position;
     for(let i=0;i<positions.count;i++){
       const y=original[i*3+1],neck=ease(.42,.55,y);
       const width=mix(hemWidth,shoulders,ease(.06,.41,y));
       positions.setXYZ(i,original[i*3]*mix(width,1,neck),y+Math.min(y,0)*(length-1),
         original[i*3+2]*mix(loft,1,neck));
     }
     positions.needsUpdate=true;
     geometry.computeVertexNormals();geometry.computeBoundingSphere();
   }
   const c=geometry.attributes.color;
   for(const span of geometry.userData.spans){
    if(!colours.has(span.tint))continue;
    const t=new T.Color(colours.get(span.tint));
    for(let i=span.start;i<span.start+span.count;i++)c.setXYZ(i,t.r,t.g,t.b);
    c.needsUpdate=true;
   }
  }
 }
 const sphere=new T.SphereGeometry(1,guest?9:22,guest?6:15),boxGeo=new T.BoxGeometry();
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
 function pose(m,a,b){
   m.position.copy(a);const d=b.clone().sub(a);m.scale.y=d.length();d.normalize();
   // Keep the outside of a sleeve on the same side as the elbow bends.
   const back=v(1,0,0).cross(d);
   if(back.lengthSq()<1e-6)m.quaternion.setFromUnitVectors(up,d);
   else m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(d.clone().cross(back.normalize()),d,back));
 }
 const limbs=buildKit({root,body,head,mesh,group,ell,box,rod,guest,fused,fusedPlain,tintOf,ghost});
 // A snowboard run (p.gear, board.js) swaps the skis and poles for a board: see boardlook.js.
 const boardLook=makeBoardLook(root,limbs,mesh);
 // The rocket pack and its flame (p.rocket, rocket.js): see rocketlook.js.
 const rocketLook=makeRocketLook(body,mesh,ghost);
 // On a snowmobile or a sled (p.vehicle, vehicles.js) the rider sits: see seatlook.js.
 const seatLook=makeSeatLook(root,limbs);
 // Fuse every stiff piece now that all of them are built: torso, helmet, rocket pack, board and
 // its bindings, and for each limb the ski, boot, hand and pole.
 const stiff=[];
 root.traverse(o=>{if(o.isGroup&&o!==root&&!o.userData.loose)stiff.push(o)});
 stiff.forEach(fuse);
 const pivot=v(0,0,0),axis=v(0,1,0);
 // Convert the physics joints to the existing model's local frame. Keep
 // the bindings with the boots and blend to the normal stance on recovery.
 function tumble(p,c,doll,amount,board){
   const backToLocal=root.quaternion.clone().invert();
   const q=backToLocal.clone().multiply(new T.Quaternion().setFromAxisAngle(up,-c.axis));
   const [east,north]=c.xy(p.x,p.s);
   const origin=v(east,p.ground,-north).sub(root.position).applyQuaternion(backToLocal);
   const local=a=>a.pos.clone().applyQuaternion(q).add(origin);
   const at=local(doll.hip),across=local(doll.arms[1].shoulder).sub(local(doll.arms[0].shoulder)).normalize();
   const spine=local(doll.chest).sub(at).normalize();
   const back=across.clone().cross(spine).normalize();
   across.crossVectors(spine,back);
   const basis=(x,y,z)=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
   const orientation=basis(across,spine,back);
   const rising=p.wreck.phase==='up',bend=rising?Math.sin(amount*Math.PI):0;
   // Regain the feet before straightening the knees and shoulders.
   const plant=rising?ease(.22,1,amount):amount;
   body.position.lerp(at,amount);
   body.position.y-=.107*bend;
   body.quaternion.slerp(orientation,amount);
   body.rotateX(-.32*bend);
   const neck=local(doll.head).sub(at).applyQuaternion(orientation.clone().invert());
   head.position.lerp(neck,amount);
   head.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(
     clamp((neck.z+.11)*3,-.48,.29),clamp(-neck.x*5,-.51,.51),0)),amount);
   const deck=boardLook.board;
   if(board){
     const [a,b,d,e]=doll.deck.map(local);
     const right=b.clone().sub(a).normalize(),top=d.clone().sub(a).cross(right).normalize();
     deck.position.lerp(a.add(b).add(d).add(e).multiplyScalar(.25),plant);
     deck.quaternion.slerp(basis(top.clone().cross(right),top,right),plant);
   }
   for(let i=0;i<2;i++){
     const m=limbs[i],leg=doll.legs[i],arm=doll.arms[i];
     const seat=body.position.clone().add(v(m.side*.107,0,0).applyQuaternion(body.quaternion));
     const shin=local(leg.knee).sub(local(leg.foot)).normalize();
     if(board){
       // Both the sole and the highback stay in the same binding.
       m.ski.position.copy(v(0,.03,m.side*boardStance).applyQuaternion(deck.quaternion).add(deck.position));
       m.ski.quaternion.copy(deck.quaternion).multiply(new T.Quaternion().setFromAxisAngle(up,-Math.PI/2+.05-m.side*.15));
     }else{
       const tail=local(leg.tail).sub(local(leg.tip)).normalize(),right=shin.cross(tail).normalize();
       const boot=basis(right,tail.clone().cross(right),tail);
       m.ski.quaternion.slerp(boot,plant);
       m.ski.position.lerp(local(leg.foot).sub(v(0,.202,-.032).applyQuaternion(boot)),plant);
     }
     const ankle=m.ski.position.clone().add(v(0,.202,-.032).applyQuaternion(m.ski.quaternion));
     const pole=m.thigh.position.clone().lerp(local(leg.knee),amount);
     const knee=joint(seat,ankle,.383,.383,pole.sub(seat));
     pose(m.thigh,knee,seat);pose(m.calf,ankle,knee);pose(m.cuff,ankle,ankle.clone().lerp(knee,.21));
     const a=m.shoulder.position.copy(v(m.side*.18,.414,0).applyQuaternion(body.quaternion).add(body.position));
     const d=m.hand.position.lerp(local(arm.hand),amount);
     d.y-=.12*bend;
     d.sub(a).clampLength(.141,.558).add(a);
     const b=m.elbow.position.lerp(local(arm.elbow),amount);
     b.copy(joint(a,d,.288,.272,b.clone().sub(a)));
     pose(m.upper,a,b);pose(m.arm,b,d);
     if(arm.pole)m.pole.quaternion.slerp(new T.Quaternion().setFromUnitVectors(v(0,-1,0),local(arm.pole).sub(d).normalize()),amount);
   }
 }
 // Seat each running edge on the actual snow triangle under it.
 // The boot can be ahead of the other boot and the skis can point
 // across the velocity vector. A single pitch for both buries a tail.
 const probe=v(0,0,0);
 function fitSki(ski,foot,ground,weight){
   function pointAt(z){
     probe.set(0,0,z).applyQuaternion(ski.quaternion).add(foot)
       .applyQuaternion(root.quaternion).add(root.position);
     return probe;
   }
   // Fit the longitudinal pitch, then sample both edges. On a
   // traverse the low edge depends on the bank of the snow too.
   function gap(z){
     const q=pointAt(z);return ground(q.x,-q.z)-q.y;
   }
   const tail=gap(.69),tip=gap(-.75);
   ski.rotation.x+=clamp((tip-tail)/1.44,-.48,.48)*weight;
   const shift=probe.set(1,0,0).applyQuaternion(ski.quaternion).applyQuaternion(root.quaternion);
   const dx=shift.x,dy=shift.y,dz=shift.z;
   function lift(z,width){
     const {x,y,z:south}=pointAt(z);
     return Math.max(ground(x-width*dx,-south+width*dz)-y+width*dy,
       ground(x+width*dx,-south-width*dz)-y-width*dy);
   }
   foot.y+=clamp(.009+Math.max(lift(.69,.066),lift(0,.054),lift(-.75,.069)),-.24,.24)*weight;
 }
 function update(p,c,ground){
  // The replay still uses the recorded pitch/roll. In the live game
  // only the impact pose and joint solver drive a free-ski crash.
  const wreck=p.crash&&p.wreck?.body&&!p.wreck.over?p.wreck:null;
  let amount=0;
  if(wreck){
    const rising=wreck.phase==='up';
    amount=rising?p.down:ease(0,.086,p.time-wreck.time);
    p={...p,down:0,crash:0,stance:rising?p.stance:wreck.stance,pitch:rising?0:wreck.from[0],roll:rising?0:wreck.from[1],
       spring:0,lean:0,brake:0,tuck:0,turn:0,rumble:0,skid:0};
  }
  head.position.set(0,.66,-.076);
  const {x,s,y,yaw}=p,L=p.onLift||null,down=clamp(p.down||0,0,1);
  // On a snowmobile or a sled the rider sits on the machine (machines.js) until thrown off it.
  const V=p.vehicle||null,mount=V&&down<=.03?mounts[V.kind]:null,board=p.gear==='board'&&!V;
  const crash=mount?0:Math.min(p.crash||0,1.5),spring=p.spring||0,time=p.time||0,speed=p.speed||0;
  // Forward on flat snow means pole and skate. Blend into the racing
  // tuck only once the skis are gliding fast enough to carry the rider.
  const tuck=(p.tuck||0)*(board||mount||L?1:ease(3.1,7.4,speed));
  const taken=engagement(L),sit=L?.kind==='chair'?taken:0,towed=taken-sit;
  // On a lift p.air only tells the camera how high the chair hangs: the rider is not flying.
  const air=L||mount?0:p.air||0;
  // On a board the lean tips the whole rider onto an edge instead of shifting the hips.
  const lean=board||mount?0:p.lean||0,brake=board||mount?0:p.brake||0;
  boardLook.wear(board);seatLook.wear(!!V,board);
  // A rider who is down (p.down, crash.js) goes limp: legs and skis apart, arms thrown out.
  const sprawl=down;
  const flight=clamp(air*1.1,0,1);
  const [east,north]=c.xy(x,s);
  root.position.set(east,y+.035+.665*sit*(1-root.scale.y),-north);
  const tilt=Math.atan((c.height(x+.5*Math.sin(yaw),s+.5*Math.cos(yaw))-c.height(x-.5*Math.sin(yaw),s-.5*Math.cos(yaw))));
  // On a chair the rider sits square to it and looks around with shoulders and head.
  // The skis still edge across the travel direction when skidding.
  const drift=p.exploring&&!board&&!V&&!down?(p.turn||0)*(.082+brake*.41+(p.skid||0)*.32)*(1-flight):0;
  // In free ski yaw is relative to the open mountain, not the cable.
  // Blend toward the actual carrier heading as the rider sits down.
  const across=sit&&L.bearing!=null?c.bearing(s)+yaw-L.bearing:yaw;
  const facing=yaw-sit*Math.atan2(Math.sin(across),Math.cos(across))+drift-flight*.16;
  root.rotation.set((clamp(tilt,-.59,.42)*(1-flight)-.068*flight)*(1-sit),-c.bearing(s)-facing,.025*flight,'YXZ');
  if(mount){
   machineFrame(p,c,root.position,root.quaternion);
   if(V.kind==='snowmobile'){
    root.translateY(-(V.compression||0));
    root.rotateX(.035*(V.throttle||0)-.04*(V.brake||0));
   }
  }
  // Flips (tricks.js): turn the whole rider about the hips. pitch is positive in a
  // backflip, roll is positive in a side flip to the right.
  if(!mount&&(p.pitch||p.roll)){
   const hips=v(0,.85,0),turn=new T.Quaternion().setFromEuler(new T.Euler(p.pitch||0,0,-(p.roll||0),'ZXY'));
   root.position.add(hips.clone().applyQuaternion(root.quaternion));
   root.quaternion.multiply(turn);
   root.position.sub(hips.applyQuaternion(root.quaternion));
  }
  // A crash (crash.js): p.down is 1 when the rider lies on the snow, so bring the hips down to it.
  if(down)root.position.y-=.62*down;

  // How much of each movement is in the pose right now, all 0..1.
  const rate=Math.hypot(p.pitchRate||0,p.rollRate||0);
  const turned=Math.max(Math.abs(Math.sin((p.pitch||0)/2)),Math.abs(Math.sin((p.roll||0)/2)));
  const curl=(1-ease(0,.3,down))*Math.max(ease(1.5,5,rate),ease(.2,.75,turned));   // tucked up small in a flip
  const high=(1-down)*ease(.8,2.4,air);                                            // a big air: knees up, arms wide
  const fold=Math.sin(Math.PI*down);                                               // half way between standing and lying
  const lying=ease(.5,1,down),onBack=Math.sin(p.pitch||0);                         // onBack: 1 face up, -1 face down
  const wide=1-lying*Math.abs(Math.sin(p.roll||0));                                // lying on one side, nothing sticks up or down
  const carve=p.carve||0,pop=p.pop||0,rumble=p.rumble||0;
  // Limp limbs are thrown about while the rider tumbles and come to rest with them.
  const loose=down?(p.pitchRate===undefined?.5*fold:clamp(rate/6,0,1)*ease(0,.15,down)):0,clock=p.wreck?.time??time;
  const flail=(i,k=1)=>loose*(.6*Math.sin(clock*(9.1+2.3*i)*k+i*1.7)+.4*Math.sin(clock*(15.7-1.9*i)*k+i*4.1));
  // Skating off from a standstill: push from ski to ski and pole with both arms.
  const approach=L?.phase==='approach'||L?.phase==='wait';
  const effort=approach?1:p.exploring?p.tuck||0:1;
  const skate=(L&&!approach)||board||p.vehicle||p.crash?0:effort*ease(5.4,2.7,speed)*ease(.12,.97,speed)*(1-brake)*(1-flight)*(1-ease(0,.1,down))*(1-sit-towed);
  const stride=L?.phase==='wait'?(L.r??0)*1.83:approach?time*4.2:(p.dist??s)*1.83;
  const kick=Math.sin(stride),push=kick*kick,recover=Math.max(0,-Math.sin(stride*2));
  // A snowboarder: e is the edge the board is on (1 toes, -1 heels), ahead is 1 riding regular, -1 switch.
  const checking=board&&!L&&!down?(p.brake||0)*(1-flight)*(1-(p.swung||0)):0;
  const e=board?mix(clamp(p.edge??(p.lean||0)*Math.cos(p.stance||0),-1,1),-.8,checking):0;
  const ahead=Math.cos(p.stance||0)*(1-sit)*(1-.76*checking);
  // A grab (tricks.js). A rider from ski.js says when it grabs (p.grab) and what (p.grabKind);
  // a model without that state, such as a ghost, reaches for the board in any big air.
  const G=p.grabKind||null,grab=(1-down)*(p.grab!==undefined?p.grab:board?ease(.7,1.7,air)*(1-curl):0);

  let flex=.102*tuck+.115*flight+.06*brake+Math.abs(lean)*.06+spring*.14+crash*.069
    +.05*carve*Math.abs(lean)+.25*fold+.1*curl+.06*high-.03*pop+.03*skate*push+.012*rumble*Math.sin(time*41);
  if(board)flex+=.085-.07*(1-ease(.4,4,speed))*(1-flight)+.07*Math.max(0,-e)+.03*Math.max(0,e)+.1*grab;else flex+=.13*grab;
  flex*=1-.55*towed;
  const idle=(1-ease(.4,4,speed))*(1-flight)*(1-sprawl)*(1-sit)*(1-towed);
  const hip=v(lean*(.24+.054*carve)-.092*skate*kick,.87+.057*idle-flex-.063*checking,board?.03-.1*e:.087+.08*tuck);
  hip.lerp(v(0,.665,.07),sit);
  // Seated on a machine: hips on the seat, leaning into the turn with it.
  const sway=mount?(p.lean||0)*mount.lean:0;
  if(mount){
    const shift=V.kind==='snowmobile'?Math.min(1,Math.abs(V.load||0)/9):0;
    hip.set(mount.hip[0]+sway*(.09+.19*shift),mount.hip[1]-.03*Math.min(1,spring)+.064*shift,mount.hip[2]-.045*shift);
  }
  body.position.copy(hip);
  const rest=idle;
  const skiing=(1-rest)*(1-flight)*(1-sprawl)*(1-sit)*(1-towed)*(board||mount?0:1);
  // Stay flexed over the boots. Pressure builds on the downhill ski,
  // then releases as the edges change and the inside ski leads.
  const loading=skiing*(.5*carve+.5*Math.abs(lean));
  let bow=-.415+.33*rest-.067*loading-.394*tuck-.16*flight-.22*spring-.36*curl+.42*flail(4)+.2*fold;
  bow=mix(bow,-.22-.24*push,skate);
  if(board)bow+=.08+.1*Math.max(0,e)-.2*Math.max(0,-e)-.2*grab;else bow-=.3*grab;
  bow=mix(mix(bow,-.1,towed),.09,sit);
  if(mount)bow=mount.bow-.16*tuck-.05*Math.min(1,spring)+.13*(V.brake||0);
  body.rotation.set(bow,drift*.64+.22*lean+(board?.42*ahead:0)+.5*flail(5)-(L?.look||0)*.3*sit,-.19*lean+.12*crash*Math.sin(crash*13)*(1-down)-.55*sway,'ZXY');
  head.position.y=.655+.034*tuck;
  head.rotation.x=mix(.33-.262*rest+.31*tuck-.34*curl+.3*flail(6),-.08,sit);
  head.rotation.y=board?.95*ahead:-.31*lean+.4*flail(7)-(L?.look||0)*.55*sit;
  if(mount){head.rotation.x=-bow*.7;head.rotation.y=-(V.steer||0)*.3}
  // In a flip or a grab the feet come up toward the hips, and a board comes with them.
  const tucked=.24*curl+.07*high+(board?.16:.3)*grab;
  boardLook.raise(tucked,sit);
  for(const m of limbs){
   const {side,hand}=m,i=side>0?1:0;
   const shift=side*lean,drive=side*kick;
   const foot=board?v(side*boardStance,.03+tucked,0):v(side*(.17+.115*brake+.035*flight+.026*loading),flight*(.1+.065*side)+tucked,-(.091+.084*skiing)*shift-.04*curl);
   // Leave room between the wide shovels even in a full snowplough.
   const turn=v(flight*(.17+.12*side)+side*.3*sprawl*(1-lying),side*brake*.208-side*flight*.08+side*(.75*sprawl+.6*lying)*wide,-lean*.27);   // the ski: tip up, toe in, on edge
   if(!board){
    if(skate){
     // Transfer weight over the gliding foot. Unload the other ski only
     // on its way back in, then set it flat before the next push.
     const extension=Math.max(0,drive),lift=drive>0?recover*recover:0;
     foot.x+=side*skate*(.128*extension-.04*Math.max(0,-drive));
     foot.z+=skate*.155*drive;
     foot.y+=skate*.072*lift;
     turn.x-=.057*skate*lift;
     turn.y-=side*skate*(.045+.215*extension);
     turn.z+=side*skate*.195*extension*(1-lift);
    }
    if(!mount&&sit<1&&flight<1&&!down){
     // Load the downhill edge, with the inside boot slightly ahead.
     // Match the snow across the stance instead of floating above it.
     const dx=foot.x*Math.cos(facing),ds=-foot.x*Math.sin(facing);
     foot.y+=clamp(c.height(x+dx,s+ds)-c.height(x,s),-.14,.14)*(1-flight);
     turn.z-=lean*.23*carve;
     foot.y+=.045*Math.abs(turn.z)*skiing;
    }
    if(sprawl){
     foot.x+=side*(.15+.1*flail(i))*sprawl*wide;foot.z+=(side*.26+.3*flail(i,1.3))*sprawl;foot.y+=.22*Math.abs(flail(i,.7));
     // At rest: one knee up when lying face up, one heel up when face down.
     if(side>0)foot.y+=.2*lying*Math.max(0,onBack);else{foot.z+=.3*lying*Math.max(0,-onBack);foot.y+=.08*lying*Math.max(0,-onBack)}
     turn.x+=.8*flail(i+2);turn.y+=.9*flail(i,.6);
    }
    m.recovery=skate&&drive>0?recover*recover*skate:0;
    if(sit){
     // Legs hang from the chair, skis tipped up a little and swinging.
     foot.lerp(v(side*.13,.1+.012*Math.sin(time*1.7+side),-.37),sit);
     turn.lerp(v(.2+.05*Math.sin(time*1.3+side*1.1),-side*.05,0),sit);
    }
   }
   if(board&&sit){foot.y+=.088*sit;foot.z-=.37*sit}
   if(mount){
    // Feet on the running boards or foot rests; pushing a sled along, they paddle on the snow.
    foot.set(side*mount.foot[0],mount.foot[1],mount.foot[2]);turn.set(0,-side*.12,0);
    if(V.walking){const step=Math.sin((V.travel||0)*5+side*1.57);foot.set(side*.36,.04+.06*Math.max(0,step),-.12-.2*step)}
   }
   if(board)m.ski.rotation.set(0,.05-side*.15,0);   // boots set duck-footed on the board
   else m.ski.rotation.set(turn.x,turn.y,turn.z);
   if(ground&&!mount&&!board&&!sit&&!air&&!down&&!p.stance){
     fitSki(m.ski,foot,ground,1-ease(0,.4,m.recovery));
   }
   m.ski.position.copy(foot);
   // The ankle moves with the rolled boot. Anchor the trouser cuff
   // there instead of leaving it on a vertical line above the ski.
   const ankle=foot.clone().add(v(0,.202,-.032).applyQuaternion(m.ski.quaternion));
   const seat=hip.clone().add(v(.107*side,0,0));
   // The knee goes forward (out over the toes on a board) as the hips come down toward the ankles.
   const knee=joint(seat,ankle,.383,.383,mount?v(side*mount.knee[0],mount.knee[1],mount.knee[2]):board?v(side*.5,0,-1):forward);
   knee.x+=lean*(.083+skiing*.042);
   pose(m.thigh,knee,seat);pose(m.calf,ankle,knee);pose(m.cuff,ankle,ankle.clone().lerp(knee,.21));
   const a=v(side*.18,.414,0).applyQuaternion(body.quaternion).add(hip);
   const b=a.clone(),d=v(0,0,0),inside=clamp(shift*3,-1,1);
   if(board){
    // No poles: arms held out low for balance, the leading one over the nose of the board.
    const lead=-side*ahead;
    b.add(v(side*(.2+.06*high),-.17+.05*lead+.1*high,.02-.05*e));
    d.set(side*(.101+.035*high),-.17+.047*lead+.06*high,-.148-.057*e);
    // Counterbalance on the working edge, relaxing the trailing wrist.
    b.x+=.048*e;b.y+=.083*e*lead;d.z-=.105*e*lead;
   }else{
    b.add(v(side*(.144-.088*tuck+.07*flight+.2*sprawl*wide+.08*high),-.24+.08*tuck+.09*flight-.055*shift+.22*sprawl+.1*high,.082+.04*tuck));
    d.set(side*(.042-.125*tuck+.09*flight+.17*sprawl*wide),-.091+.23*tuck+.052*flight+.2*sprawl+.07*high-.07*carve*shift+.05*pop*Math.max(0,inside),
      -.253-.047*tuck+.115*shift-.1*pop*Math.max(0,inside));
   }
   if(sprawl){
    b.x+=side*.16*flail(i+2);b.y+=.3*Math.abs(flail(i+2,.8));b.z+=.2*flail(i+3,1.2);
    d.x+=side*.2*flail(i+3);d.y+=.25*flail(i+2,1.4);
    // At rest the forearms lie on the snow, not in it or up in the air.
    d.z+=lying*(.253+.07*onBack)+.2*flail(i,1.1);
   }
   if(skiing){
     b.x+=side*skiing*(.043-.035*tuck);
     d.x+=side*.055*skiing*(1-tuck);
     d.z-=.058*skiing*(1-tuck);
     d.y+=.051*skiing*(1-tuck);
   }
   d.add(b);
   if(board&&rest){
     d.lerp(v(side*.34,.866,-.14-side*.091),rest);
     b.lerp(joint(a,d,.289,.271,v(side*.5,-.35,.76)),rest);
   }
   if(!board&&!mount&&rest){
     d.lerp(v(side*.124,.924,-.321),.95*rest);
     b.lerp(joint(a,d,.289,.271,v(side*.48,-.55,.7)),.86*rest);
   }
   if(skate){
     // Both wrists pass the hips as the legs extend. The baskets clear
     // the snow as the hands come forward for the next plant.
     d.lerp(v(side*(.32+.061*push)+hip.x*.63,1.145-.263*push+.047*recover,-.485+.60*push),skate);
     b.lerp(joint(a,d,.288,.272,v(side*.66,-.16,.65)),skate);
   }
   // Hands that hold on to something: the lap on a chair, the bar or button of a drag lift, the knees in a
   // flip, the edge of the board in a grab.
   let hold=null,grip=0;
   if(sit){hold=v(side*.16,hip.y+.14,hip.z-.3);grip=sit}
   if(towed>grip&&(L.kind==='platter'||side>0)){
     hold=L.kind==='platter'?v(side*.033,1.14+side*.065,-.29-side*.05):v(.33,1.075,-.026);
     if(board)hold.applyAxisAngle(up,Math.PI/2);
     grip=towed;
   }
   if(curl>grip){hold=knee.clone().add(v(side*.07,-.05,-.07));grip=curl}
   // On a board the leading or the rear hand takes the toe or the heel edge between the feet.
   // On skis a hand takes the ski on its own side under the boot, or reaches across to the other one.
   if(grab>grip&&board&&side*ahead*(G?-G.hand:1)>0){hold=v(side*.1,tucked+.1,-.17*(G?G.edge:1));grip=grab}
   if(grab>grip&&!board&&G&&side===G.hand){hold=v(side*(G.edge>0?.27:-.13),tucked+.22,G.edge>0?-.03:G.hand>0?-.3:.1);grip=grab}
   if(mount){
    // Hands on the handlebar or the steering wheel, turning with it.
    hold=v(side*mount.grip[0],mount.grip[1],mount.grip[2]).sub(pivot.set(...mount.pivot)).applyAxisAngle(axis.set(...mount.axis).normalize(),mount.swing*(V.steer||0)).add(pivot);grip=1;
   }
   if(grip){
    d.lerp(hold,grip);
    b.lerp(joint(a,d,.29,.27,v(side*.6,-.5,.6)),grip);
   }
   if(!grip&&!down){
     // Use the animation as a target for the wrist. Solve back from it
     // so a boarder's trailing arm doesn't shorten while balancing.
     const toward=b.clone().sub(a).add(v(side*.04,-.015,.026));
     d.sub(a).clampLength(.142,.557).add(a);
     b.copy(joint(a,d,.288,.272,toward));
   }
   m.shoulder.position.copy(a);m.elbow.position.copy(b);hand.position.copy(d);
   hand.quaternion.identity();
   pose(m.upper,a,b);pose(m.arm,b,d);
   // Poles: swept back in a tuck, planted at the start of a turn, laid along the legs on a chair.
   const swing=v(-.82-.41*tuck-.26*flight+.25*shift+.5*pop*Math.max(0,inside),side*(.05+.19*tuck),side*(.21+.21*flight+.8*sprawl+flail(i+4)));
   if(lying)swing.lerp(v(.3*onBack-.7*(1-wide),0,side*1.25*wide),lying);   // dropped flat on the snow
   if(rest&&!mount)swing.lerp(v(-.53,0,side*.305),rest);
   swing.lerp(v(.95,0,side*.12),sit);
   // Carry the poles together, baskets out to the left of the skis.
   if(towed)swing.lerp(v(.24,0,-1.08+side*.047),towed);
   // Keep the baskets above the snow even when braking or planting.
   if(!board&&!mount&&!L&&down===0&&air===0){
     // Sweep the baskets out around the boots as a planted pole goes
     // behind the rider. Flipping the pitch sign would snap it across.
     const reach=clamp((d.y+.035)/1.224,0,1);
     const planted=Math.acos(clamp(reach/Math.cos(swing.z),0,1));
     swing.x=Math.min(swing.x,-planted);
     const lateral=Math.acos(clamp(reach/Math.max(.01,Math.cos(swing.x)),0,1));
     swing.z=side*Math.max(lateral,Math.abs(swing.z));
   }
   if(skate){
     const plant=Math.acos(clamp((d.y+.035)/(1.224*Math.cos(.16)),0,1));
     swing.lerp(v(-plant-.27*recover,0,side*.16),skate);
   }
   m.pole.rotation.set(swing.x,swing.y,swing.z,'ZXY');
  }
  if(board)boardLook.pose(p,sit,checking);
  else if(p.stance)root.quaternion.multiply(new T.Quaternion().setFromAxisAngle(up,-p.stance));   // skis spinning a 360 (tricks.js)
  if(wreck)tumble(p,c,wreck.body,amount,board);
  rocketLook.update(p,c.bearing(s)+yaw);
  for(const limb of limbs){
   // Let the mitt pivot with its pole, keeping the shaft in the grip.
   if(!board&&!mount){
     const wrist=limb.hand.quaternion.slerp(limb.pole.quaternion,.61);
     limb.pole.quaternion.premultiply(wrist.clone().invert());
   }else if(!mount){
     limb.hand.rotation.set(-.31,-.34*limb.side,.18*limb.side);
   }
   limb.sleeves();limb.trousers();
  }
 }
 // parts lets tests and other views find the torso, head and limbs.
 // exhaust is where the rocket's flames leave the pack, in the torso's frame.
 return {root,update,dress,parts:{body,head,limbs,deck:boardLook.board},exhaust:rocketLook.exhaust};
}
