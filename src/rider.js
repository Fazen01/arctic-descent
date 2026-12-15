import * as T from 'three';
import {clamp,ease,mix} from './ski.js';
import {makeBoardLook,boardStance} from './boardlook.js';
import {makeRocketLook} from './rocketlook.js';
import {makeSeatLook,machineFrame} from './seatlook.js';
import {mounts} from './machines.js';

const v=(x,y,z)=>new T.Vector3(x,y,z),up=v(0,1,0);
function group(parent,...xyz){
 const g=new T.Group();parent.add(g);if(xyz.length)g.position.set(...xyz);return g;
}
// Elliptical sections describe the folded fabric, helmet and curved ski profile.
function loft(rings,n=18){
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
export function makeRider(parent,ghost=false){
 const root=group(parent),body=group(root),head=group(body);
 const orange=0xed421d,red=0xac2419,fire=0xff742a,navy=0x1a283a,slate=0x35475d,
  black=0x071626,white=0xfff1cc,gold=0xffb521;
 const palette=new Map();
 function mesh(g,geo,col,x=0,y=0,z=0){
  if(!palette.has(col)){
    const mat=ghost?new T.MeshBasicMaterial({color:new T.Color(col).lerp(new T.Color(0x55deff),.72),transparent:true,opacity:.32,depthWrite:false}):
     new T.MeshPhongMaterial({color:col,shininess:col===gold?60:9,specular:col===gold?0xffde80:0x151515,flatShading:false});
    palette.set(col,mat);
  }
  let m=new T.Mesh(geo,palette.get(col));
  m.userData.tint=col;
  m.position.set(x,y,z);m.castShadow=!ghost;m.receiveShadow=false;g.add(m);return m;
 }
 // The parts of one stiff piece (the torso, the helmet, a ski, a boot, a pole) are fused into a
 // single mesh coloured point by point, so a rider is drawn in a few dozen steps instead of
 // eighty. Gold parts keep their own shine in a mesh of their own.
 const tintOf=col=>ghost?new T.Color(col).lerp(new T.Color(0x55deff),.72):new T.Color(col);
 const fusedPlain=ghost?new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.32,depthWrite:false}):
   new T.MeshPhongMaterial({vertexColors:true,shininess:9,specular:0x222935,flatShading:false});
 const fusedGold=ghost?fusedPlain:new T.MeshPhongMaterial({vertexColors:true,shininess:60,specular:0xffde80,flatShading:false});
 const fused=[],point=new T.Vector3();
 function fuse(g){
  for(const shiny of [false,true]){
   const parts=g.children.filter(o=>o.isMesh&&o.userData.tint!==undefined&&(o.userData.tint===gold)===shiny);
   if(parts.length<2)continue;
   const position=[],color=[],index=[],spans=[];
   for(const m of parts){
    m.updateMatrix();
    const p=m.geometry.attributes.position,start=position.length/3,c=tintOf(m.userData.tint);
    for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(m.matrix);position.push(point.x,point.y,point.z);color.push(c.r,c.g,c.b)}
    if(m.geometry.index)for(const i of m.geometry.index.array)index.push(i+start);else for(let i=0;i<p.count;i++)index.push(i+start);
    spans.push({start,count:p.count,tint:m.userData.tint});
    g.remove(m);
   }
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
   geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
   geometry.setIndex(index);geometry.computeVertexNormals();geometry.userData.spans=spans;
   const whole=new T.Mesh(geometry,shiny?fusedGold:fusedPlain);
   whole.castShadow=!ghost;g.add(whole);fused.push(geometry);
  }
 }
 // Gives the rider a coat of another colour (the other riders on the slope, ridersview.js). The
 // jacket has three tones: the cloth, its highlights and its shaded folds.
 const jacket=[[orange,0],[fire,.22],[red,-.3]],paper=new T.Color(0xffffff),ink=new T.Color(0x000000);
 function dress(coat){
  const tone=shade=>new T.Color(coat).lerp(shade>0?paper:ink,Math.abs(shade));
  for(const [col,shade] of jacket)if(!ghost)palette.get(col)?.color.copy(tone(shade));
  for(const geometry of fused){
   const c=geometry.attributes.color;
   for(const span of geometry.userData.spans){
    const match=jacket.find(([col])=>col===span.tint);
    if(!match||ghost)continue;
    const t=tone(match[1]);
    for(let i=span.start;i<span.start+span.count;i++)c.setXYZ(i,t.r,t.g,t.b);
    c.needsUpdate=true;
   }
  }
 }
 const sphere=new T.SphereGeometry(1,20,13),boxGeo=new T.BoxGeometry();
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
   return mesh(root,loft(bands,15),c);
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
 // Compression straps, stitched edging and twin zipper pulls.
 for(const d of [-1,1]){
   rod(body,0x495e71,v(.09*d,.108,.257),v(.111*d,.35,.264),.012);
   for(const y of [.196,.297]){
     rod(body,black,v(.164*d,y,.174),v(.084*d,y,.285),.014);
     box(body,0x6c7278,.112*d,y,.269,.032,.037,.023);
   }
   rod(body,black,v(.052*d,.43,.294),v(.055*d,.34,.31),.009);
   rod(body,red,v(.177*d,.495,.123),v(.098*d,.587,.21),.013);
 }
 box(body,gold,0,.32,.312,.034,.064,.011);
 box(body,white,0,.394,.31,.08,.008,.009);
 box(body,0x70869b,0,.147,.294,.105,.018,.009);
 rod(body,black,v(0,.01,-.165),v(0,.532,-.148),.011);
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
 box(head,black,0,-.005,.193,.083,.061,.009);
 box(head,white,0,-.003,.199,.066,.013,.008);
 for(const d of [-1,1]){
   for(const k of [.069,.104])box(head,black,d*k,.105,.129,.015,.068,.018).rotation.x=-.681;
   box(head,0xa7bebf,d*.108,.008,.15,.03,.01,.015);
 }
 ell(head,black,0,-.006,-.141,.173,.082,.065);
 ell(head,gold,0,-.006,-.15,.164,.071,.068);
 ell(head,0xffdb91,0,.028,-.176,.148,.019,.036);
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
   for(const d of [-1,1]){
     box(boot,0x919ba4,d*.086,.155,-.025,.016,.034,.069);
     box(boot,0x919ba4,d*.083,.244,-.025,.015,.034,.069);
   }
   box(ski,slate,0,.066,.224,.098,.047,.093);
   box(ski,white,0,.067,-.237,.123,.052,.095);
   box(ski,red,0,.101,.208,.09,.028,.083);
   const thigh=limb(navy,[[0,.11,.115],[.25,.126,.136],[.71,.105,.116],[.93,.115,.113],[1,.09,.10]]);
   const calf=limb(slate,[[0,.083,.09],[.15,.095,.102],[.55,.1,.094],[.68,.087,.09],[.88,.104,.09],[1,.094,.093]]);
   const cuff=limb(navy,[[0,.102,.107],[1,.094,.10]]);
   const upper=limb(orange,[[0,.078,.09],[.2,.105,.1],[.5,.093,.099],[.54,.088,.085],[.6,.092,.093],[.8,.081,.079],[.88,.094,.082],[1,.079,.081]]);
   const arm=limb(orange,[[0,.082,.084],[.16,.093,.091],[.24,.082,.076],[.3,.092,.087],[.68,.083,.079],[.75,.073,.064],[.87,.081,.078],[.94,.062,.059],[1,.06,.058]]);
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
 // Fuse every stiff piece now that all of them are built: torso, helmet, rocket pack, board and
 // its bindings, and for each limb the ski, boot, hand and pole.
 const stiff=[];
 root.traverse(o=>{if(o.isGroup&&o!==root&&!o.userData.loose)stiff.push(o)});
 stiff.forEach(fuse);
 // Values that ease from frame to frame (no time step is passed in): how far the rider has
 // settled onto a chair, and onto the bar or button of a drag lift.
 let sit=0,towed=0;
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
   const orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across,spine,back));
   body.position.lerp(at,amount);body.quaternion.slerp(orientation,amount);
   head.position.lerp(local(doll.head).sub(at).applyQuaternion(orientation.clone().invert()),amount);
   const deck=boardLook.board;
   if(board){
     const a=local(doll.legs[0].foot),b=local(doll.legs[1].foot);
     deck.position.lerp(a.clone().lerp(b,.5).addScaledVector(spine,-.21),amount);
     deck.quaternion.slerp(new T.Quaternion().setFromUnitVectors(forward,b.sub(a).normalize()),amount);
   }
   for(let i=0;i<2;i++){
     const m=limbs[i],leg=doll.legs[i],arm=doll.arms[i];
     const seat=body.position.clone().add(v(m.side*.107,0,0).applyQuaternion(body.quaternion));
     const knee=m.thigh.position.clone().lerp(local(leg.knee),amount);
     const ankle=m.calf.position.clone().lerp(local(leg.foot),amount);
     const shin=knee.clone().sub(ankle).normalize();
     const skiBack=leg.tail?local(leg.tail).sub(local(leg.tip)).normalize():back;
     const skiRight=shin.clone().cross(skiBack).normalize();
     const bootUp=skiBack.clone().cross(skiRight);
     const boot=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(skiRight,bootUp,skiBack));
     m.ski.quaternion.slerp(boot,amount);
     m.ski.position.lerp(ankle.clone().sub(v(0,.202,-.032).applyQuaternion(boot)),amount);
     if(board){
       m.ski.position.lerp(v(0,.03,-m.side*boardStance).applyQuaternion(deck.quaternion).add(deck.position),amount);
       m.ski.quaternion.slerp(deck.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(up,-Math.PI/2)),amount);
     }
     pose(m.thigh,knee,seat);pose(m.calf,ankle,knee);pose(m.cuff,ankle,ankle.clone().lerp(knee,.21));
     const a=m.shoulder.position.lerp(local(arm.shoulder),amount);
     const b=m.elbow.position.lerp(local(arm.elbow),amount);
     const d=m.hand.position.lerp(local(arm.hand),amount);
     pose(m.upper,a,b);pose(m.arm,b,d);
     if(arm.pole)m.pole.quaternion.slerp(new T.Quaternion().setFromUnitVectors(v(0,-1,0),local(arm.pole).sub(d).normalize()),amount);
   }
 }
 function update(p,c){
  head.position.set(0,.66,-.076);
  const {x,s,y,yaw}=p,L=p.onLift||null,down=clamp(p.down||0,0,1);
  // On a snowmobile or a sled the rider sits on the machine (machines.js) until thrown off it.
  const V=p.vehicle||null,mount=V&&down<=.03?mounts[V.kind]:null,board=p.gear==='board'&&!V;
  const tuck=p.tuck||0,crash=mount?0:Math.min(p.crash||0,1.5),spring=p.spring||0,time=p.time||0,speed=p.speed||0;
  const chair=!!L&&L.kind==='chair'&&!!L.seated,tow=!!L&&L.kind!=='chair'&&L.phase==='ride';
  sit+=((chair?1:0)-sit)*.14;towed+=((tow?1:0)-towed)*.14;
  if(sit<.002)sit=0;if(towed<.002)towed=0;
  // On a lift p.air only tells the camera how high the chair hangs: the rider is not flying.
  const air=L||mount?0:p.air||0;
  // On a board the lean tips the whole rider onto an edge instead of shifting the hips.
  const lean=board||mount?0:p.lean||0,brake=board||mount?0:p.brake||0;
  boardLook.wear(board);rocketLook.update(p);seatLook.wear(!!V,board);
  // A rider who is down (p.down, crash.js) goes limp: legs and skis apart, arms thrown out.
  const sprawl=down;
  const flight=clamp(air*1.1,0,1);
  const [east,north]=c.xy(x,s);
  root.position.set(east,y+.035,-north);
  const tilt=Math.atan((c.height(x+.5*Math.sin(yaw),s+.5*Math.cos(yaw))-c.height(x-.5*Math.sin(yaw),s-.5*Math.cos(yaw))));
  // On a chair the rider sits square to it and looks around with shoulders and head.
  // The skis still edge across the travel direction when skidding.
  const drift=p.exploring&&!board&&!V&&!down?(p.turn||0)*(.082+brake*.41+(p.skid||0)*.32)*(1-flight):0;
  const facing=yaw+drift-flight*.16-(L?.look||0)*.6*sit;
  root.rotation.set((clamp(tilt,-.59,.42)*(1-flight)-.068*flight)*(1-sit),-c.bearing(s)-facing,.025*flight,'YXZ');
  if(mount)machineFrame(p,c,root.position,root.quaternion);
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
  const approach=L?.phase==='approach';
  const skate=(L&&!approach)||board||p.vehicle||p.crash?0:ease(5.2,2.4,speed)*ease(.3,1.2,speed)*(1-brake)*(1-flight)*(1-ease(0,.1,down));
  const stride=approach?time*5:(p.dist??s)*1.9,kick=Math.sin(stride),push=.5-.5*Math.cos(stride*2);
  // A snowboarder: e is the edge the board is on (1 toes, -1 heels), ahead is 1 riding regular, -1 switch.
  const e=board?clamp(p.edge??(p.lean||0)*Math.cos(p.stance||0),-1,1):0,ahead=Math.cos(p.stance||0);
  // A grab (tricks.js). A rider from ski.js says when it grabs (p.grab) and what (p.grabKind);
  // a model without that state, such as a ghost, reaches for the board in any big air.
  const G=p.grabKind||null,grab=(1-down)*(p.grab!==undefined?p.grab:board?ease(.7,1.7,air)*(1-curl):0);

  let flex=.102*tuck+.115*flight+.06*brake+Math.abs(lean)*.06+spring*.14+crash*.069
    +.05*carve*Math.abs(lean)+.25*fold+.1*curl+.06*high-.03*pop+.03*skate*push+.012*rumble*Math.sin(time*41);
  if(board)flex+=.085+.07*Math.max(0,-e)+.03*Math.max(0,e)+.1*grab;else flex+=.13*grab;
  flex*=1-.55*towed;
  const hip=v(lean*.24+.05*skate*kick,.844-flex,board?.03-.1*e:.087+.08*tuck);
  hip.lerp(v(0,.665,.07),sit);
  // Seated on a machine: hips on the seat, leaning into the turn with it.
  const sway=mount?(p.lean||0)*mount.lean:0;
  if(mount)hip.set(mount.hip[0]+sway*.09,mount.hip[1]-.03*Math.min(1,spring),mount.hip[2]);
  body.position.copy(hip);
  let bow=-.37-.394*tuck-.16*flight-.22*spring-.36*curl-.1*skate*push+.42*flail(4)+.2*fold;
  if(board)bow+=.08+.1*Math.max(0,e)-.2*Math.max(0,-e)-.2*grab;else bow-=.3*grab;
  bow=mix(mix(bow,-.1,towed),.09,sit);
  if(mount)bow=mount.bow-.16*tuck-.05*Math.min(1,spring);
  body.rotation.set(bow,drift*.64+.12*lean+(board?.42*ahead:0)+.5*flail(5)-(L?.look||0)*.3*sit,-.28*lean+.12*crash*Math.sin(crash*13)*(1-down)-.55*sway,'ZXY');
  head.position.y=.677+.037*tuck;
  head.rotation.x=mix(.33+.31*tuck-.34*curl+.3*flail(6),-.08,sit);
  head.rotation.y=board?.95*ahead:-.22*lean+.4*flail(7)-(L?.look||0)*.55*sit;
  if(mount){head.rotation.x=-bow*.7;head.rotation.y=-(V.steer||0)*.3}
  // In a flip or a grab the feet come up toward the hips, and a board comes with them.
  const tucked=.24*curl+.07*high+(board?.16:.3)*grab;
  boardLook.raise(tucked);
  for(const m of limbs){
   const {side,hand}=m,i=side>0?1:0;
   const shift=side*lean,drive=side*kick;
   const foot=board?v(side*boardStance,.03+tucked,0):v(side*(.174+.11*brake+.035*flight),flight*(.1+.065*side)+tucked,-.092*shift-.04*curl);
   const turn=v(flight*(.17+.12*side)+side*.3*sprawl*(1-lying),side*brake*.25-side*flight*.08+side*(.75*sprawl+.6*lying)*wide,-lean*.27);   // the ski: tip up, toe in, on edge
   if(!board){
    if(sprawl){
     foot.x+=side*(.15+.1*flail(i))*sprawl*wide;foot.z+=(side*.26+.3*flail(i,1.3))*sprawl;foot.y+=.22*Math.abs(flail(i,.7));
     // At rest: one knee up when lying face up, one heel up when face down.
     if(side>0)foot.y+=.2*lying*Math.max(0,onBack);else{foot.z+=.3*lying*Math.max(0,-onBack);foot.y+=.08*lying*Math.max(0,-onBack)}
     turn.x+=.8*flail(i+2);turn.y+=.9*flail(i,.6);
    }
    if(skate){
     // The pushing ski goes out and back on its edge, the other glides ahead.
     foot.x+=side*.08*skate*Math.max(0,drive);foot.z+=.15*skate*drive;foot.y+=.03*skate*Math.max(0,drive-.6);
     turn.y-=side*.128*skate;turn.z+=side*.12*skate*Math.max(0,drive);
    }
    if(sit){
     // Legs hang from the chair, skis tipped up a little and swinging.
     foot.lerp(v(side*.13,.1+.012*Math.sin(time*1.7+side),-.37),sit);
     turn.lerp(v(.2+.05*Math.sin(time*1.3+side*1.1),-side*.05,0),sit);
    }
   }
   if(mount){
    // Feet on the running boards or foot rests; pushing a sled along, they paddle on the snow.
    foot.set(side*mount.foot[0],mount.foot[1],mount.foot[2]);turn.set(0,-side*.12,0);
    if(V.walking){const step=Math.sin((V.travel||0)*5+side*1.57);foot.set(side*.36,.04+.06*Math.max(0,step),-.12-.2*step)}
   }
   m.ski.position.copy(foot);
   if(board)m.ski.rotation.set(0,.05-side*.15,0);   // boots set duck-footed on the board
   else m.ski.rotation.set(turn.x,turn.y,turn.z);
   const ankle=foot.clone().add(v(0,.202,-.032)),seat=hip.clone().add(v(.107*side,0,0));
   // The knee goes forward (out over the toes on a board) as the hips come down toward the ankles.
   const knee=joint(seat,ankle,.383,.383,mount?v(side*mount.knee[0],mount.knee[1],mount.knee[2]):board?v(side*.5,0,-1):forward);
   knee.x+=lean*.083;
   pose(m.thigh,knee,seat);pose(m.calf,ankle,knee);pose(m.cuff,ankle,ankle.clone().lerp(knee,.21));
   const a=v(side*.223,.436,0).applyQuaternion(body.quaternion).add(hip);
   const b=a.clone(),d=v(0,0,0),inside=clamp(shift*3,-1,1);
   if(board){
    // No poles: arms held out low for balance, the leading one over the nose of the board.
    const lead=-side*ahead;
    b.add(v(side*(.2+.06*high),-.17+.05*lead+.1*high,.02-.05*e));
    d.set(side*(.13+.05*high),-.11+.06*lead+.06*high,-.1-.04*e);
   }else{
    b.add(v(side*(.144-.088*tuck+.07*flight+.2*sprawl*wide+.08*high),-.24+.08*tuck+.09*flight-.055*shift+.22*sprawl+.1*high,.082+.04*tuck));
    d.set(side*(.042-.125*tuck+.09*flight+.17*sprawl*wide),-.091+.23*tuck+.052*flight+.2*sprawl+.07*high-.07*carve*shift+.05*pop*Math.max(0,inside)+.1*skate*Math.cos(stride*2),
      -.253-.047*tuck+.115*shift-.1*pop*Math.max(0,inside)-.16*skate*Math.cos(stride*2));
   }
   if(sprawl){
    b.x+=side*.16*flail(i+2);b.y+=.3*Math.abs(flail(i+2,.8));b.z+=.2*flail(i+3,1.2);
    d.x+=side*.2*flail(i+3);d.y+=.25*flail(i+2,1.4);
    // At rest the forearms lie on the snow, not in it or up in the air.
    d.z+=lying*(.253+.07*onBack)+.2*flail(i,1.1);
   }
   d.add(b);
   // Hands that hold on to something: the lap on a chair, the bar or button of a drag lift, the knees in a
   // flip, the edge of the board in a grab.
   let hold=null,grip=0;
   if(sit){hold=v(side*.16,hip.y+.14,hip.z-.3);grip=sit}
   if(towed>grip&&(L.kind==='platter'||side>0)){hold=L.kind==='platter'?v(side*.045,1.2+side*.05,-.305-side*.04):v(.33,1.08,-.02);grip=towed}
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
   m.shoulder.position.copy(a);m.elbow.position.copy(b);hand.position.copy(d);
   pose(m.upper,a,b);pose(m.arm,b,d);
   // Poles: swept back in a tuck, planted at the start of a turn, laid along the legs on a chair.
   const swing=v(-.82-.41*tuck-.26*flight+.25*shift+.5*pop*Math.max(0,inside)+.32*skate*Math.cos(stride*2),side*(.05+.19*tuck),side*(.21+.21*flight+.8*sprawl+flail(i+4)));
   if(lying)swing.lerp(v(.3*onBack-.7*(1-wide),0,side*1.25*wide),lying);   // dropped flat on the snow
   swing.lerp(v(.95,0,side*.12),sit);
   if(towed)swing.lerp(v(-1.15,0,side*.08),towed);
   m.pole.rotation.set(swing.x,swing.y,swing.z,'ZXY');
  }
  if(board)boardLook.pose(p);
  else if(p.stance)root.quaternion.multiply(new T.Quaternion().setFromAxisAngle(up,-p.stance));   // skis spinning a 360 (tricks.js)
  if(p.wreck?.body&&down)tumble(p,c,p.wreck.body,down,board);
 }
 // parts lets tests and other views find the torso, head and limbs.
 // exhaust is where the rocket's flames leave the pack, in the torso's frame.
 return {root,update,dress,parts:{body,head,limbs},exhaust:rocketLook.exhaust};
}
