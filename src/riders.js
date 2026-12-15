// Other skiers and snowboarders on the real pistes. Each one is a full run state driven
// by the same simulate() as the player, steered by a small controller, so they turn,
// take air, crash and get up exactly as the player does.
// Pure logic. ridersview.js draws them.
import {course as buildCourse,newRun,simulate,stepSize,seeded,clamp,mix} from './ski.js';
import {modeOf} from './modes.js';
import {crash} from './crash.js';

const {abs,sin,cos,atan,sign,min,max,hypot,floor}=Math;
export const coats=[0x1f7fbf,0xe9a332,0x218089,0x8c3fb0,0xd94b8a,0x3aa655,0xd23e28,0xf0f0e8];
export const body=.34;   // radius of a rider seen from above, in metres

// A private copy of the piste for the riders: same line and surface, but no gates,
// and its own close-call bookkeeping so it never disturbs the player's.
export function laneFor(source){
 // An open course (offpiste.js) brings the course of its piste along as `guide`.
 const base=source.open?source.guide:source.lift||!source.trail?null:source;
 const c=base??buildCourse(source.trail??source,true);
 return {...c,free:true,gates:[],hazards:new Map(),seeded:true,movers:null,traffic:null};
}
// setup: count, seed, mode ('fun' or 'realistic'), trial (true keeps riders few, slow and near the edges).
export function createTraffic(source,setup={}){
 const lane=setup.lane??laneFor(source),L=lane.trail.length,rnd=seeded((setup.seed??lane.trail.seed??1)*31+7);
 const trial=!!setup.trial,count=setup.count??(trial?2:7),mode=modeOf(setup.mode).id,m=modeOf(mode);
 const riders=[],movers=[];
 const edge=s=>lane.span(s)-2.2;
 function drop(r,s,x,speed){
   // Per the riding agent's note for placing a rider: reset the ground and vertical state.
   const q=r.q=newRun(lane,{mode,gear:r.kind==='board'?'board':undefined});
   q.s=s;q.x=clamp(x,-edge(s),edge(s));q.speed=speed;q.y=q.ground=lane.height(q.x,q.s);q.air=q.lift=0;q.vy=-13;
   q.record=[];q.bot=true;
   r.parked=false;r.cool=0;locate(r);
 }
 function locate(r){
   const [east,north]=lane.xy(r.q.x,r.q.s);
   r.east=r.mover.east=east;r.north=r.mover.north=north;r.y=r.q.y;
 }
 for(let i=0;i<count;i++){
   const board=rnd()<.4;
   const r={index:i,kind:board?'board':'ski',coat:coats[floor(rnd()*coats.length)],
     pace:trial?7+rnd()*3:(m.id==='realistic'?8:9)+rnd()*9,   // cruising speed in m/s
     line:trial?(i%2?1:-1)*(.74+.2*rnd()):(rnd()*2-1)*.55,   // home line as a share of the piste half-width
     swing:trial?1.2+rnd():3+rnd()*4.5,wave:(board?.05:.07)*(.8+.5*rnd()),phase:rnd()*6.28,
     mover:{kind:'rider',east:0,north:0,r:body},input:{steer:0,tuck:false,brake:false,jump:false},
     parked:false,cool:0,dodge:0,east:0,north:0,y:0};
   riders.push(r);movers.push(r.mover);
   // Spread down the run, the first one a little way below the start, each on its own line.
   // (The rider is put down where it will stand: moving it sideways afterwards would leave
   // the ground it remembers at another height, and throw it into the air on the first step.)
   const s=min(L-90,70+(L-190)*(i+rnd()*.6)/count);
   drop(r,s,target(r,s)[0],r.pace*.8);
 }
 // The line a rider wants: a home line with rounded turns either side of it.
 function target(r,s){
   const a=s*r.wave+r.phase,w=edge(s),home=r.line*w+r.dodge;
   const room=lane.queue?clamp((L-s-83)/55,0,1):1;
   const x=clamp(home+r.swing*sin(a),-w,w);
   return [x*room,r.swing*r.wave*cos(a)*room];
 }
 function steer(r,others){
   const q=r.q,input=r.input,[x,slope]=target(r,q.s+2);
   const brake=giveWay(r,others);
   aim(q,input,x,slope);
   const pace=lane.queue?mix(5,r.pace,clamp((L-q.s-70)/50,0,1)):r.pace;
   input.brake=brake||q.speed>pace+1.2;
   input.tuck=!input.brake&&q.speed<pace-2.5;
 }
 // Where the player is on the riders' piste, from world metres.
 function playerOnLane(player){
   if(!player)return null;
   const q=lane.nearest(player.east,player.north);
   return q&&{x:q[0],s:q[1],speed:player.speed,east:player.east,north:player.north,y:player.y,r:player.r};
 }
 // player: {east,north,y,speed,state,r} where state is the player's run state (to crash it), or null.
 // r is the player's radius in metres when it is not a rider's: a snowmobile or a sled is wider.
 // Returns the rider the player collided with on this step, if any.
 function step(player,dt=stepSize){
   const me=playerOnLane(player),field=[];
   let hit=null;
   for(const r of riders)if(!r.parked)field.push(r.q);
   if(me)field.push(me);
   for(const r of riders){
     if(r.parked)continue;
     const q=r.q;
     r.cool=max(0,r.cool-dt);
     // Far from the player a rider is not simulated: it waits, then reappears ahead.
     if(me){
       if(q.s<me.s-130||q.done){
         const s=me.s+210+r.index*37;
         if(s>L-120){r.parked=true;r.mover.east=r.mover.north=1e7;continue}
         drop(r,s,target(r,s)[0],r.pace*.9);continue;
       }
       if(q.s>me.s+420)continue;
     }else if(q.done){drop(r,60+r.index*25,0,r.pace*.8);continue}
     steer(r,field);
     simulate(lane,q,r.input,dt);
     q.events.length=0;
     locate(r);
     if(touch(r,me,player))hit=r;
   }
   return hit;
 }
 return {lane,riders,movers,step,target,mode};
}
// Riders to watch from a lift: skiers and snowboarders coming down the pistes beside it.
// trailList is those pistes and setup.ground(east,north) the height of the snow that is
// drawn there (on a lift ride that is the source elevation). The player is not among
// them, so nobody collides. They ride in Fun physics, which shrugs off rough ground.
// step() moves them all; each rider carries its own piste as r.lane for the view.
export function createBystanders(trailList,setup={}){
 const groups=trailList.map((trail,i)=>{
   const lane=laneFor(trail);
   if(setup.ground)lane.height=(x,s)=>setup.ground(...lane.xy(x,s));
   return createTraffic(trail,{lane,mode:'fun',count:setup.count??4,seed:(trail.seed??1)+i*17});
 });
 const riders=groups.flatMap(g=>g.riders.map(r=>Object.assign(r,{lane:g.lane})));
 return {groups,riders,movers:[],step(dt){for(const g of groups)g.step(null,dt)}};
}
// On the open mountain the pistes beside the one a run starts on have riders too.
// main is the traffic of the starting piste (createTraffic) and trailList the pistes beside
// it; setup.ground(east,north) is the snow surface there, setup.mode the physics mode and
// setup.count the riders on each. The result is one traffic: riders, movers, step(player).
// The player collides with any of them, and close calls count with all of them.
export function withNeighbours(main,trailList,setup={}){
 const groups=trailList.map((trail,i)=>{
   const lane=laneFor(trail);
   if(setup.ground)lane.height=(x,s)=>setup.ground(...lane.xy(x,s));
   return createTraffic(trail,{lane,mode:setup.mode,count:setup.count??3,seed:(trail.seed??1)*3+i*17+5});
 });
 const riders=[...main.riders,...groups.flatMap(g=>g.riders.map(r=>Object.assign(r,{lane:g.lane})))];
 const movers=[...main.movers,...groups.flatMap(g=>g.movers)];
 function step(player,dt){
   let hit=main.step(player,dt);
   for(const g of groups)hit=g.step(player,dt)||hit;
   return hit;
 }
 return {...main,groups,riders,movers,step};
}
// Give way to whoever is ahead and close: move the rider's line over (r.dodge),
// and say whether it is tight enough to brake. others are {s,x,speed} on the same piste.
export function giveWay(r,others){
 const q=r.q;
 let brake=false,want=0;
 for(const o of others){
   if(o===q)continue;
   const ds=o.s-q.s,dx=o.x-q.x;
   // The line stays moved over until the other rider is well clear to the side (3.6 m), which
   // is further than the 3.4 m it moves: a faster rider then holds the gap and goes past.
   if(ds<-2.5||ds>16+q.speed*.5||abs(dx)>3.6)continue;
   want=(dx>0||(dx===0&&r.index%2)?-1:1)*3.4;
   // Someone alongside only needs room. Someone right ahead and slower needs the brakes as well.
   if(ds>.5&&ds<8&&abs(dx)<1.9&&q.speed>o.speed-1)brake=true;
 }
 r.dodge=mix(r.dodge,want,want?.06:.012);
 return brake;
}
// Steer toward a line: x is where the rider wants to be a little ahead, slope its sideways drift per metre.
export function aim(q,input,x,slope=0){
 const heading=atan(slope+(x-q.x)*.9/max(q.speed,4));
 input.steer=clamp(heading/.8-q.yaw*.35,-1,1);
}
// The player (me, in world metres, with player.state as the run state) and rider r have met.
// Returns true on the step they collide. Riders already down, or far apart in height, do not count.
// me.r is the player's radius when they are on something wider than a rider (a vehicle).
export function touch(r,me,player){
 const q=r.q;
 if(!me||r.cool||q.done||hypot(r.east-me.east,r.north-me.north)>=body+(me.r??body)+.08||abs(q.y-me.y)>=1.3)return false;
 const state=player.state;
 if(state&&(state.crash||state.safe))return false;   // down, or only just back up
 collide(q,state,sign(q.x-me.x)||1);
 r.cool=2.5;
 return true;
}
// Both riders go down. `side` is +1 when rider a is to the right of rider b.
// Each is thrown away from the other and tumbles (crash() in crash.js, the riding agent's crash state).
export function collide(a,b,side=1){
 for(const [p,dir] of [[a,side],[b,-side]]){
   if(!p||!crash(p,'collide',{side:dir,what:'rider'}))continue;
   // On an open course (p.line is set) yaw is the whole heading, so it must not be clamped.
   p.turn=dir*.7;p.yaw=p.line===undefined?clamp(p.yaw+dir*.45,-1.1,1.1):p.yaw+dir*.45;
   p.events.push('collide');
 }
}
