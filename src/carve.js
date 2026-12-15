// Carving feel. How a turn bites, how far the rider leans into it, and the lift a rider
// gets from linking clean turns in a rhythm, as a real carver does from the rebound
// of the skis. simulate() calls carving() every step. It leaves these on the run state:
//  p.carve  0..1  how cleanly the edge is cutting right now: leaned over, not skidding,
//                 not braking, on firm snow. For spray, trenches and edge sound.
//  p.arc    seconds the rider has held the present edge in a clean carve
//  p.links  linked turns in a row. A turn is linked when a clean arc held for a moment
//           is followed quickly by an arc the other way.
//  p.pop    0..1  jumps to 1 at a linked edge change and fades in a fraction of a second:
//                 the light moment between two turns
// Event: 'link' at every linked edge change. The rider gets a few points and a little
// speed back there, more in Fun than in Realistic, and the next edge goes in quicker. It
// never makes turning faster than going straight; it gives back part of what the turn cost.
const {abs,sign,min,max,exp}=Math;
const clamp=(n,a,b)=>max(a,min(n,b));
const fade=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
export function startCarve(p){
 Object.assign(p,{carve:0,arc:0,links:0,pop:0,edgeSide:0,prevSide:0,prevArc:0,flat:0});
}
// How fast the edge goes in, as a share of the mode's steering rate: quicker through the
// flat of the ski than at full lean, and quicker still in the light moment of a linked turn.
// In deep snow (off is 1 there) everything answers more slowly, a board less so than skis
// because it floats (m.sink).
export const bite=(p,m,off=0)=>(1+m.carve.bite*(1-min(1,abs(p.turn)))+m.carve.float*p.pop)*(1-m.deepSteer*m.sink*off);
// How far the rider leans for the edge they have set: little at walking pace, all the way at speed.
export const bank=(p,m)=>m.carve.upright+(1-m.carve.upright)*fade(4,22,p.speed);
// Returns the speed in m/s the rider gains on this step from a linked turn (usually 0).
export function carving(p,m,dt,grounded,off=0){
 const k=m.carve,side=abs(p.turn)>k.edge?sign(p.turn):0;
 const firm=grounded&&!p.crash&&p.speed>6;
 const clean=firm?min(1,abs(p.turn)/.8)*(1-(p.skid||0))*(1-p.brake)*(1-.55*off):0;
 p.carve+=(clean-p.carve)*(1-exp(-dt*9));
 p.pop*=exp(-dt*6);
 if(!firm){
   // In the air, down or nearly stopped: no edge, and a crash ends the rhythm.
   p.arc=p.edgeSide=p.prevSide=0;
   if(p.crash)p.links=0;
   return 0;
 }
 if(!side){
   // On the flat of the ski between two edges. Too long there and the rhythm is gone.
   if(p.edgeSide){p.prevSide=p.edgeSide;p.prevArc=p.arc;p.edgeSide=0;p.arc=0;p.flat=0}
   p.flat+=dt;
   if(p.flat>k.quick){p.links=0;p.prevSide=0}
   return 0;
 }
 let gain=0;
 if(side!==p.edgeSide){
   // A new edge goes in. It is a linked turn when it follows a clean arc the other way.
   const from=p.edgeSide||p.prevSide,held=p.edgeSide?p.arc:p.prevArc;
   if(from===-side&&held>=k.hold){
     p.links++;p.pop=1;
     gain=k.kick*min(1,held/(k.hold*2))*(.7+.1*min(p.links,3))*(1-.5*off);
     p.score+=5*min(p.links,6);   // a few points for rhythm, shown in Free ski
     p.events.push('link');
   }else if(from!==side)p.links=0;
   p.edgeSide=side;p.arc=0;p.prevSide=0;
 }
 if(clean>.45)p.arc+=dt;
 return gain;
}
