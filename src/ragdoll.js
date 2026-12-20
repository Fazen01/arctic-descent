// Position-based dynamics in the skier's translating frame (right, up, back).
// The main simulation handles slide friction and collision of the centre of
// mass. These particles resolve the rotation, articulated limbs and contacts.
import {Vector3,Quaternion,Euler} from 'three';
import {boardStance} from './boardlook.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const delta=v(),normal=v(),g=9.81;
function skeleton(c,p,dt){
 const w=p.wreck,points=[],links=[];
 const dx=.5*Math.sin(p.yaw),ds=.5*Math.cos(p.yaw);
 const pitch=Math.atan(c.height(p.x+dx,p.s+ds)-c.height(p.x-dx,p.s-ds));
 const plane=new Quaternion().setFromEuler(new Euler(pitch,-p.yaw,0,'YXZ'));
 const turn=new Quaternion().setFromEuler(new Euler(w.from[0],0,-w.from[1],'ZXY'));
 const orientation=plane.clone().multiply(turn);
 const stance=w.stance+(p.gear==='board'?Math.PI/2:0);
 if(stance)orientation.multiply(new Quaternion().setFromAxisAngle(v(0,1,0),-stance));
 const omega=v(w.angular[0],w.side*w.power,-w.angular[1]).clampLength(0,6.6).applyQuaternion(plane);
 const hit=w.kind==='slam'?Math.min(3.2,.75+.17*w.impact):.25;
 const impact=v(.52*w.side,-hit,-.92*w.power).applyQuaternion(plane);
 function particle(x,y,z,r,mass=1){
   const pos=v(x,y,z).applyQuaternion(orientation);
   const velocity=v().crossVectors(omega,pos).add(impact);
   pos.y+=.83+p.air;
   const a={pos,old:pos.clone().addScaledVector(velocity,-dt),r,weight:1/mass};
   points.push(a);return a;
 }
 function tie(a,b,min=a.pos.distanceTo(b.pos),max=min){links.push({a,b,min,max})}
 const hip=particle(0,0,0,.175,5),chest=particle(0,.41,-.083,.195,4),head=particle(0,.64,-.182,.184,2);
 tie(hip,chest);tie(chest,head);tie(hip,head,.635,.668);
 const arms=[],legs=[],board=p.gear==='board',torso=[hip,chest];
 for(const d of [-1,1]){
   // Brace the shoulder girdle to two hip sockets. The sockets give the
   // pelvis a width even when one ski tips up and the other digs in.
   const shoulder=particle(.18*d,.41,-.083,.115,1.8),elbow=particle(.34*d,.193,-.02,.09);
   const socket=particle(.107*d,0,0,.127,2),hand=particle(.396*d,.044,-.232,.08);
   for(const anchor of torso){tie(anchor,shoulder);tie(anchor,socket)}
   torso.push(shoulder,socket);tie(shoulder,socket);
   tie(head,shoulder,.285,.334);
   tie(shoulder,elbow,.288);tie(elbow,hand,.272);tie(shoulder,hand,.182,.558);
   tie(chest,elbow,.26,.49);tie(hip,hand,.23,.96);tie(head,hand,.245,.88);
   tie(chest,hand,.316,.754);
   tie(hip,elbow,.318,.709);tie(head,elbow,.301,.612);
   const knee=particle((board?.26:.155)*d,-.257,-.275,.114,1.7);
   const foot=particle((board?boardStance:.185)*d,-.604,-.072,.197,1.9);
   tie(socket,knee,.383);tie(knee,foot,.383);tie(socket,foot,.267,.763);
   // A folded leg can bring a boot toward the seat, never through
   // the ribs or past the shoulder. Keep a little room for twisting.
   tie(chest,foot,.64,1.22);tie(head,foot,.83,1.47);
   tie(chest,knee,.4,.816);tie(shoulder,knee,.397,.82);tie(head,knee,.345,1.06);
   tie(hip,knee,.345,.468);
   const leg={socket,knee,foot},arm={shoulder,elbow,hand};
   if(!board){
     leg.tip=particle(.185*d,-.759,-1.038,.052,.44);
     leg.tail=particle(.185*d,-.771,.795,.046,.42);
     tie(leg.tip,leg.tail);tie(leg.tip,foot);tie(leg.tail,foot);
     tie(leg.tip,knee,.82,1.105);tie(leg.tail,knee,1.008,1.2);
     for(const end of [leg.tip,leg.tail]){
       tie(end,head,.47,2.52);tie(end,chest,.41,2.27);
     }
     arm.pole=particle(.65*d,-.668,.706,.04,.16);
     tie(hand,arm.pole,1.22);
   }
   arms.push(arm);legs.push(leg);
 }
 tie(legs[0].knee,legs[1].knee,.254,.56);
 tie(arms[0].elbow,arms[1].elbow,.445,.916);
 tie(arms[0].hand,arms[1].hand,.338,1.34);
 let deck;
 if(board){
   // A rigid deck and both boots form one body. Its corners can hit the
   // ground independently, even during a sideways cartwheel.
   deck=[particle(-.722,-.807,-.18,.052,.5),particle(.722,-.807,-.18,.052,.5),
     particle(-.723,-.807,.099,.052,.5),particle(.723,-.807,.099,.052,.5)];
   const rigid=[...deck,...legs.map(l=>l.foot)];
   rigid.forEach((a,i)=>{for(let j=0;j<i;j++)tie(a,rigid[j])});
   for(const [i,l] of legs.entries()){
     tie(l.knee,deck[i],.572,.819);tie(l.knee,deck[i+2],.698,.948);
   }
 }else tie(legs[0].foot,legs[1].foot,.322,1.072);
 return {points,links,hip,chest,head,arms,legs,deck};
}

// Bias the knee to the front of the hip–ankle line. This is a soft
// hinge, leaving the feet free to twist while the body rolls.
const right=v(),spine=v(),back=v(),middle=v(),shift=v();
function hinge(body){
 right.subVectors(body.arms[1].shoulder.pos,body.arms[0].shoulder.pos);
 spine.subVectors(body.chest.pos,body.hip.pos);
 back.crossVectors(right,spine).normalize();
 right.normalize();
 // Keep the elbows out of the ribcage. A hand may fold across the
 // jacket but cannot drag the full forearm through the other shoulder.
 for(const [i,arm] of body.arms.entries()){
   const d=i*2-1;
   const outward=delta.subVectors(arm.elbow.pos,body.chest.pos).dot(right)*d;
   arm.elbow.pos.addScaledVector(right,d*.48*Math.max(0,.248-outward));
   const span=delta.subVectors(arm.hand.pos,body.chest.pos).dot(right)*d;
   arm.hand.pos.addScaledVector(right,d*.32*Math.max(0,.115-span));
 }
 for(const [i,l] of body.legs.entries()){
   const side=2*i-1;
   // Keep the knees on their own side of the pelvis. Boots may
   // cross a little, but pulling one leg through the other is limited.
   const spread=delta.subVectors(l.knee.pos,body.hip.pos).dot(right)*side;
   l.knee.pos.addScaledVector(right,side*.44*Math.max(0,.044-spread));
   const boot=delta.subVectors(l.foot.pos,body.hip.pos).dot(right)*side;
   l.foot.pos.addScaledVector(right,side*.37*Math.max(0,-.076-boot));
   if(l.tip){
     // Restrict the torsion of the boot around the lower leg while
     // keeping both ends of a ski free to lift from the snow.
     const twist=delta.subVectors(l.tip.pos,l.tail.pos).dot(right);
     const excess=twist-Math.max(-1.25,Math.min(1.25,twist));
     l.tip.pos.addScaledVector(right,-.16*excess);
     l.tail.pos.addScaledVector(right,.16*excess);
   }
   middle.lerpVectors(l.socket.pos,l.foot.pos,.5);
   delta.subVectors(l.knee.pos,middle);
   const over=delta.dot(back);
   if(over>0){
     l.knee.pos.addScaledVector(back,-.32*over);
     l.foot.pos.addScaledVector(back,.14*over);
   }
 }
}

export function stepRagdoll(c,p,dt){
 const w=p.wreck;
 if(!p.crash||!w||w.over)return;
 const body=w.body??=skeleton(c,p,dt);
 // The slide simulation already follows the slope. Applying its change
 // of elevation a second time makes a body float over steep ground.
 const damping=Math.exp(-(body.settled?4.8:1.55)*dt);
 for(const {pos,old} of body.points){
   delta.subVectors(pos,old).multiplyScalar(damping).clampLength(0,dt*11);
   old.copy(pos);pos.add(delta);pos.y-=g*dt*dt;
 }
 // Re-centre the whole body, including its previous positions. Pulling
 // just the hips towards the camera creates a spring and twists the legs.
 shift.lerpVectors(body.hip.pos,body.chest.pos,.32);
 shift.y=0;shift.multiplyScalar(-Math.min(.24,dt*14));
 // Estimate the tangent plane once for this small footprint. Sample
 // individual heights as well so hands and ski tips follow uneven snow.
 normal.set(
   c.height(p.x-.5,p.s)-c.height(p.x+.5,p.s),1,
   c.height(p.x,p.s+.5)-c.height(p.x,p.s-.5)
 ).normalize();
 const friction=Math.exp(-dt*(p.off?17:11));
 let contacts=0;
 for(const a of body.points){
   a.pos.add(shift);a.old.add(shift);
   a.floor=c.height(p.x+a.pos.x,p.s-a.pos.z)-p.ground+a.r;
   a.contact=false;
 }
 for(let iter=0;iter<10;iter++){
   if(iter<8)hinge(body);
   for(const {a,b,min,max} of body.links){
     delta.subVectors(a.pos,b.pos);
     const len=delta.length()||1e-6;
     if(len>=min&&len<=max)continue;
     delta.multiplyScalar((len-Math.max(min,Math.min(max,len)))/(len*(a.weight+b.weight)));
     a.pos.addScaledVector(delta,-a.weight);b.pos.addScaledVector(delta,b.weight);
   }
   for(const a of body.points){
     const {pos,floor}=a;
     if(pos.y>=floor)continue;
     pos.y=floor;a.contact=true;
   }
 }
 // Resolve friction and restitution just once per contact step. Doing
 // this inside each link pass makes planted feet snag and whip the hips.
 for(const {contact,pos,old} of body.points){
   if(!contact)continue;
   contacts++;
   delta.subVectors(pos,old);
   const incoming=delta.dot(normal);
   delta.addScaledVector(normal,-incoming).multiplyScalar(friction);
   const bounce=Math.max(0,-incoming-.9*dt)*.055;
   old.copy(pos).sub(delta).addScaledVector(normal,-bounce);
 }
 body.settled=contacts>=4&&p.time-w.time>.45;
}
