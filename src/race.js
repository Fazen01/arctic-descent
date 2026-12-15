// Racing: a mass start down a real piste against computer-controlled riders.
// The rivals use the same simulate() as the player. Each holds a share of the pace of a
// clean tucked run of the same piste, so the field spreads out the way a real one does.
// Pure logic. ridersview.js draws the rivals and game.js shows positions and results.
import {course as buildCourse,newRun,simulate,stepSize,seeded,clamp,mix} from './ski.js';
import {modeOf} from './modes.js';
import {angleDiff} from './earth.js';
import {laneFor,giveWay,aim,touch,coats,body} from './riders.js';

const {abs,sin,cos,min,max,floor,exp,sqrt}=Math;
// Each level gives the range of pace the rivals hold, as a share of a clean tucked run.
export const raceLevels=[
 {id:'easy',name:'Easy',pace:[.74,.87]},
 {id:'medium',name:'Medium',pace:[.84,.94]},
 {id:'hard',name:'Hard',pace:[.92,.985]}
];
export const levelOf=id=>raceLevels.find(l=>l.id===id)??raceLevels[1];
export const fieldSizes=[3,5,7];
const names=['Elsa','Nils','Maja','Lars','Astrid','Sven','Ingrid','Olle','Saga','Isak','Tyra','Vide'];
export const ordinal=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]??'th');

// The piste as a race course: the time-trial surface and line, without gates.
export function raceCourse(trail){
 return {...buildCourse(trail,false),gates:[],race:true};
}
// Where edge grip is limited (Realistic physics) a racer has to slow for the bends.
// Gives the highest speed that still holds the line at every metre, allowing for braking distance.
export function bendLimits(lane,mode){
 const m=modeOf(mode),L=lane.trail.length,limit=new Float32Array(L+2).fill(99);
 if(!m.grip)return limit;
 const hold=m.grip*.5,slow=3;   // sideways and braking acceleration a racer plans with, in m/s²
 for(let i=0;i<L+2;i++){
   const bend=abs(angleDiff(lane.bearing(i+7),lane.bearing(i-7)))/14;
   limit[i]=min(99,sqrt(hold/max(bend,1e-4)));
 }
 for(let i=L;i>=0;i--)limit[i]=min(limit[i],sqrt(limit[i+1]**2+2*slow));
 return limit;
}
// Speed of a clean, tucked run down the middle, for every metre of the piste.
export function referenceRun(lane,mode){
 const L=lane.trail.length,limit=bendLimits(lane,mode);
 // Where the real terrain drops away, full speed can end in a wipeout (Realistic landings).
 // A racer knows the piste: find those take-offs and slow down for them until the run is clean.
 const drops=new Set();
 const ease=(from,to)=>{
   for(let i=max(0,from-14);i<=min(L+1,from+4);i++)limit[i]=min(limit[i],to(i));
   for(let i=L;i>=0;i--)limit[i]=min(limit[i],sqrt(limit[i+1]**2+2*3));
 };
 for(let pass=0;pass<12;pass++){
   const run=tuckedRun(lane,mode,limit);
   if(!run.wipeout){
     if(!drops.size)return run;
     break;
   }
   const [from,speed]=run.wipeout;
   drops.add(from);ease(from,()=>speed*.9);
 }
 // The rivals ride either side of this line and a little above or below its pace, so
 // leave them room to spare at every drop that needed slowing for.
 for(const from of drops)ease(from,i=>limit[i]*.85);
 return tuckedRun(lane,mode,limit);
}
function tuckedRun(lane,mode,limit){
 const L=lane.trail.length,speeds=new Float32Array(L+2),q=newRun(lane,{mode}),input={steer:0,tuck:true,brake:false};
 let at=0,steps=0,off=null,wipeout=null;
 while(!q.done&&steps++<120*1200){
   aim(q,input,0);
   const cap=limit[clamp(floor(q.s),0,L+1)];
   input.brake=q.speed>cap+.4;input.tuck=!input.brake&&q.speed<cap-.6;
   if(!q.lift)off=[floor(q.s),q.speed];   // the last place the rider's weight was on the snow
   simulate(lane,q,input);
   if(!wipeout&&q.events.includes('slam'))wipeout=off;
   q.events.length=0;
   while(at<=min(L+1,q.s))speeds[at++]=q.speed;
 }
 while(at<L+2)speeds[at++]=q.speed;
 return {speeds,time:q.time,wipeout};
}
// setup: mode, level ('easy','medium','hard'), opponents (3, 5 or 7), seed, course (reuse an existing race course).
export function createRace(trail,setup={}){
 const course=setup.course??raceCourse(trail),lane=laneFor(course),L=trail.length;
 const mode=modeOf(setup.mode).id,level=levelOf(setup.level),count=setup.opponents??5;
 const rnd=seeded((setup.seed??trail.seed??1)*53+count*7+raceLevels.indexOf(level)),ref=referenceRun(lane,mode);
 const riders=[],movers=[];
 const edge=s=>lane.span(s)-2.2;
 // Start slots across the piste, 2.6 m apart, with the player in the middle one.
 const slots=Array.from({length:count+1},(_,i)=>(i-count/2)*2.6),mine=floor(count/2);
 const playerSlot=slots[mine],grid=slots.filter((_,i)=>i!==mine);
 const pool=names.slice(),pick=list=>list.splice(floor(rnd()*list.length),1)[0];
 for(let i=0;i<count;i++){
   const board=rnd()<.35,q=newRun(lane,{mode,gear:board?'board':undefined});
   // Spread the field evenly over the level's range, then shuffle who gets which pace.
   const share=count>1?i/(count-1):.5;
   const r={index:i,name:pick(pool),kind:board?'board':'ski',coat:coats[(i*3+floor(rnd()*3))%coats.length],
     skill:mix(level.pace[0],level.pace[1],share)+(rnd()-.5)*.012,
     line:(rnd()*2-1)*.42,swing:.5+rnd()*1.3,wave:.045+rnd()*.03,phase:rnd()*6.28,slot:0,
     q,mover:{kind:'rider',east:0,north:0,r:body},input:{steer:0,tuck:true,brake:false,jump:false},
     parked:false,cool:0,dodge:0,east:0,north:0,y:0,finish:null,tucking:true};
   q.bot=true;q.record=[];
   riders.push(r);movers.push(r.mover);
 }
 // Fast and slow riders are mixed along the start line.
 for(const r of riders){
   r.slot=pick(grid);
   const q=r.q;q.x=r.slot;q.y=q.ground=lane.height(q.x,0);locate(r);
 }
 function locate(r){
   const [east,north]=lane.xy(r.q.x,r.q.s);
   r.east=r.mover.east=east;r.north=r.mover.north=north;r.y=r.q.y;
 }
 const pace=s=>ref.speeds[clamp(floor(s),0,L+1)];
 function drive(r,field,me){
   const q=r.q,input=r.input,s=q.s+2,w=edge(s),a=s*r.wave+r.phase;
   // Fan out from the start slot onto the rider's own line over the first 90 m.
   const own=clamp(r.line*w+r.swing*sin(a),-w,w),away=clamp(q.s/90,0,1);
   const brake=giveWay(r,field);
   aim(q,input,clamp(mix(r.slot,own,away*away*(3-2*away))+r.dodge,-w,w),away*r.swing*r.wave*cos(a));
   // A rider well ahead of the player eases off a little, one well behind pushes. It keeps the race close.
   const gap=me?q.s-me.s:0,band=1-.035*clamp(gap/70,-1,1);
   const want=pace(q.s)*r.skill*band;
   if(q.speed<want-.9)r.tucking=true;else if(q.speed>want+.25)r.tucking=false;
   input.brake=brake||q.speed>want+2.2;
   input.tuck=r.tucking&&!input.brake;
 }
 let clock=0;
 // player: {east,north,y,speed,state} as for traffic. Returns the rival the player collided with, if any.
 function step(player,dt=stepSize){
   const q0=player&&lane.nearest(player.east,player.north);
   const me=q0&&{x:q0[0],s:q0[1],speed:player.speed,east:player.east,north:player.north,y:player.y};
   const field=riders.filter(r=>!r.q.done).map(r=>r.q);
   if(me&&!(player.state&&player.state.done))field.push(me);
   let hit=null;
   clock+=dt;
   for(const r of riders){
     const q=r.q;
     r.cool=max(0,r.cool-dt);
     if(q.done){
       // Over the line: stand up, brake and glide out into the finish area.
       if(r.finish===null)r.finish=q.time;
       q.speed*=exp(-dt*1.3);q.s+=q.speed*dt;q.x=mix(q.x,r.slot*1.6,1-exp(-dt*.8));
       q.y=q.ground=lane.height(q.x,q.s);q.air=0;q.tuck=mix(q.tuck,0,.05);q.brake=mix(q.brake,q.speed>2?1:0,.05);
       q.lean=q.turn=mix(q.lean,0,.05);q.yaw=mix(q.yaw,0,.05);
     }else{
       drive(r,field,me);
       simulate(lane,q,r.input,dt);
       q.events.length=0;
     }
     locate(r);
     if(touch(r,me,player))hit=r;
   }
   return hit;
 }
 // Everyone in race order. The player is {s,time,done} (the run state). Finished riders rank by time.
 function standings(state){
   const rows=riders.map(r=>({name:r.name,rider:r,you:false,s:min(r.q.s,L),done:r.q.done,time:r.finish??(r.q.done?r.q.time:null)}));
   if(state)rows.push({name:'You',rider:null,you:true,s:min(state.s,L),done:state.done,time:state.done?state.time:null});
   rows.sort((a,b)=>a.done&&b.done?a.time-b.time:a.done?-1:b.done?1:b.s-a.s);
   rows.forEach((row,i)=>row.place=i+1);
   return rows;
 }
 const placeOf=state=>standings(state).find(row=>row.you).place;
 // Run the riders still on the piste down to the line, so the results have every time.
 function settle(limit=400){
   let steps=0;
   while(riders.some(r=>!r.q.done)&&steps++<limit*120)step(null);
   for(const r of riders)if(r.q.done&&r.finish===null)r.finish=r.q.time;
 }
 return {course,lane,riders,movers,step,standings,placeOf,settle,playerSlot,level,mode,reference:ref,race:true};
}
