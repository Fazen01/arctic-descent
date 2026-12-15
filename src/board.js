// Gear: skis or a snowboard. newRun(course,{gear:'board'}) rides a snowboard.
// A board has one edge at a time. Changing edge takes longer than on skis, but once it
// is set the board holds a tighter, cleaner arc. Toe-side turns grip better than
// heel-side ones. There are no poles, so it is slow away from a standstill, and it
// floats in deep snow where skis sink. It can be ridden switch (tail first).
//  p.gear    'ski' or 'board'
//  p.switch  true while riding switch
//  p.stance  radians the board has turned about the vertical axis: 0 regular, π switch.
//            It moves smoothly while the rider swings the board round, on snow or in the air.
//  p.edge    -1 on the heel edge .. 1 on the toe edge, 0 flat (always 0 on skis)
//  p.spins   half turns thrown in the air since take-off (tricks.js scores them on landing)
// Input: input.swap (a fresh press) swings the board round half a turn. So does jump
// pressed while braking, for touch screens. With left or right held it turns that way.
// Events: 'switch' and 'regular' when the stance has changed on the snow.
import {modeOf} from './modes.js';
const {abs,sign,min,max,round,exp,PI}=Math;
const clamp=(n,a,b)=>max(a,min(n,b));
export const gears={
 ski:{id:'ski',name:'Skis',note:'Quick from edge to edge, fast on the piste and the flat'},
 board:{id:'board',name:'Snowboard',note:'Slower to change edge, carves harder, floats in deep snow. X rides switch',
  board:true,
  // Shares of the ski values (modes.js): edge-change rate, how tight the arc is, speed
  // scrubbed in a turn, push away from a standstill, drag in deep snow, braking.
  // Top speed in a straight line is the same as on skis.
  quick:.72,arc:1.13,scrub:.62,push:.8,sink:.45,stop:1.18,
  leanRate:7,hop:1.1,
  // Toe side against heel side: share of arc and grip gained on the toe edge and lost on the heel edge.
  toe:.06,toeGrip:.09,
  // Riding switch: share of edge-change rate and grip kept, and how much less lean a landing forgives.
  fakie:{quick:.8,grip:.9,landing:.8},
  // Swinging the board round: radians per second on the snow and in the air, and the
  // share of grip left while it is sideways.
  spin:{snow:9.5,air:8.5,grip:.45}}
};
export const gearList=[gears.ski,gears.board];
export const gearOf=id=>gears[id]??gears.ski;
// The physics a rider is on: the mode's values adjusted for the gear and the stance.
const rigs=new Map();
export function rigOf(p){
 const mode=modeOf(p.mode);
 if(p.gear!=='board')return mode;
 const key=mode.id+(p.switch?'-switch':'');
 let rig=rigs.get(key);
 if(!rig){
   const g=gears.board,f=p.switch?g.fakie:{quick:1,grip:1,landing:1};
   rig=Object.create(mode);
   Object.assign(rig,{board:true,gear:g,arc:g.arc,scrub:g.scrub,push:g.push,sink:g.sink,stop:g.stop,
     leanRate:g.leanRate,hop:mode.hop*g.hop,toe:g.toe,toeGrip:g.toeGrip,
     steer:v=>mode.steer(v)*g.quick*f.quick,
     grip:mode.grip*f.grip,gripDeep:(mode.gripDeep??0)*f.grip,
     flip:{...mode.flip,clean:mode.flip.clean*f.landing,sketchy:mode.flip.sketchy*f.landing}});
   rigs.set(key,rig);
 }
 return rig;
}
export function startGear(p,gear){
 Object.assign(p,{gear:gearOf(gear).id,switch:false,stance:0,stanceGoal:0,edge:0,spins:0,swung:0});
}
const half=a=>round(a/PI);
// Called every step by simulate() for a rider on a board. Returns true when a jump
// press was used to swing the board round instead.
export function board(p,m,input,dt,grounded){
 const g=m.gear.spin;
 let used=false;
 const ask=input.swap||(grounded&&input.jump&&input.brake);
 if(ask&&!p.crash&&abs(p.stanceGoal-p.stance)<PI*.6){
   // Turn the way the rider is steering; with no steering, back the way it came.
   const dir=sign(input.steer||0)||(half(p.stanceGoal)%2?-1:1);
   p.stanceGoal+=dir*PI;
   if(!grounded)p.spins++;
   used=!input.swap;
 }
 const left=p.stanceGoal-p.stance;
 if(left){
   const step=(grounded?g.snow:g.air)*dt;
   p.stance=abs(left)<=step?p.stanceGoal:p.stance+sign(left)*step;
   p.swung=clamp(abs(p.stanceGoal-p.stance)/(PI/2),0,1);   // 1 while the board is sideways
   if(p.stance===p.stanceGoal){
     // Whole turns mean nothing once the board has come round.
     p.stance=p.stanceGoal=half(p.stance)%2?PI:0;p.swung=0;
   }
 }
 const fakie=half(p.stanceGoal)%2!==0;
 if(fakie!==p.switch&&abs(p.stanceGoal-p.stance)<PI/2){
   p.switch=fakie;
   if(grounded)p.events.push(fakie?'switch':'regular');
 }
 // Which edge the board is on. A regular rider's toes are on the right-hand edge, so a
 // right turn is a toe-side turn. Riding switch it is the other way round.
 const toe=clamp(p.turn*1.6,-1,1)*(p.switch?-1:1);
 p.edge+=((grounded?toe:0)-p.edge)*(1-exp(-dt*9));
 // Sliding the board round on the snow scrubs a little speed.
 if(grounded&&p.swung)p.speed=max(m.speed[0],p.speed-p.swung*(1.2+.07*p.speed)*dt);
 return used;
}
// How much of the edge grip is left right now: less on the heel edge, more on the toe
// edge, and little while the board is being swung round.
export const edgeHold=(p,m)=>m.board?(1+m.toeGrip*p.edge)*(1-(1-m.gear.spin.grip)*p.swung):1;
// How tight the arc is for the same lean: a board carves tighter, most of all on the toe edge.
export const arcOf=(p,m)=>m.board?m.arc*(1+m.toe*p.edge):1;
