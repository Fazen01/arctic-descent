import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate} from '../src/ski.js';
import {createRace,raceCourse,raceLevels,ordinal} from '../src/race.js';
import {aim} from '../src/riders.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const named=name=>trails.find(t=>t.name===name);
// A player who tucks and holds the start slot, stepped together with the field.
function ridePlayer(race,input=()=>({tuck:true})){
 const c=race.course,p=newRun(c,{mode:race.mode}),control={steer:0,tuck:true};
 p.x=race.playerSlot;p.y=p.ground=c.height(p.x,0);
 let steps=0;
 while(!p.done&&steps++<120*600){
   Object.assign(control,input(p));
   aim(p,control,race.playerSlot);
   simulate(c,p,control);
   const [east,north]=c.xy(p.x,p.s);
   race.step({east,north,y:p.y,speed:p.speed,state:p});
 }
 return p;
}
test('a race course is the real piste without gates',()=>{
 for(const t of trails){
   const c=raceCourse(t),trial=course(t);
   assert.equal(c.gates.length,0);assert.equal(c.bumps.length,0);
   for(let s=0;s<t.length;s+=7)for(const x of [-6,0,5]){
     assert.equal(c.height(x,s),trial.height(x,s));
     assert.deepEqual(c.xy(x,s),trial.xy(x,s));
   }
 }
});
test('everyone shares one start line across the piste',()=>{
 for(const opponents of [3,5,7]){
   const race=createRace(named('Smygarn'),{opponents});
   assert.equal(race.riders.length,opponents);
   const slots=[race.playerSlot,...race.riders.map(r=>r.q.x)].sort((a,b)=>a-b);
   for(const r of race.riders){assert.equal(r.q.s,0);assert.equal(r.q.speed,newRun(race.course).speed)}
   for(let i=1;i<slots.length;i++)assert.ok(slots[i]-slots[i-1]>=2.5,'room between riders');
   assert.ok(Math.max(...slots.map(Math.abs))<race.lane.span(0),'all on the piste');
   assert.equal(new Set(race.riders.map(r=>r.name)).size,opponents);
 }
});
for(const mode of ['fun','realistic']){
 test('rivals race every piste to the finish in '+mode+' physics, harder levels faster',()=>{
   for(const t of trails){
     const best={};
     for(const level of raceLevels){
       const race=createRace(t,{mode,level:level.id,opponents:5});
       let steps=0;
       while(race.riders.some(r=>!r.q.done)&&steps++<120*400){
         race.step(null);
         if(steps%40===0)for(const r of race.riders)if(!r.q.done)assert.ok(Math.abs(r.q.x)<race.lane.span(r.q.s)+4,t.name+' rival off the piste');
       }
       const times=race.riders.map(r=>r.q.time);
       assert.ok(race.riders.every(r=>r.q.done),t.name+' '+level.id+' all finish');
       // Nobody beats a clean tucked run, and the field is spread out.
       assert.ok(Math.min(...times)>race.reference.time*.995,t.name+' '+level.id);
       assert.ok(Math.max(...times)<race.reference.time*1.7,t.name+' '+level.id+' slowest '+Math.max(...times).toFixed(1)+' ref '+race.reference.time.toFixed(1));
       best[level.id]=Math.min(...times);
     }
     assert.ok(best.hard<best.medium&&best.medium<best.easy,t.name+' '+JSON.stringify(best));
   }
 });
}
test('positions follow distance during the race and finish times at the end',()=>{
 const race=createRace(named('Skimastern'),{level:'easy'});
 const idle={s:0,time:0,done:false};
 for(let i=0;i<120*6;i++)race.step(null);
 let rows=race.standings(idle);
 assert.equal(rows.length,6);
 assert.equal(rows.at(-1).you,true,'a player still on the start line is last');
 assert.equal(race.placeOf(idle),6);
 for(let i=1;i<rows.length;i++)assert.ok(rows[i-1].s>=rows[i].s);
 assert.equal(race.placeOf({s:1e4,time:0,done:false}),1);
 race.settle();
 rows=race.standings({s:named('Skimastern').length,time:1,done:true});
 assert.equal(rows[0].you,true,'a finished player with the lowest time leads');
 for(let i=2;i<rows.length;i++)assert.ok(rows[i-1].time<=rows[i].time);
 assert.deepEqual(rows.map(r=>r.place),[1,2,3,4,5,6]);
});
test('a clean tucked run beats the field, a lazy one does not',()=>{
 for(const level of ['easy','hard']){
   const race=createRace(named('Vargtassen'),{level}),p=ridePlayer(race);
   race.settle();
   assert.equal(race.placeOf(p),1,level);
 }
 const race=createRace(named('Vargtassen'),{level:'medium'}),p=ridePlayer(race,()=>({tuck:false,brake:true}));
 race.settle();
 assert.equal(race.placeOf(p),6);
 // Rivals who have finished wait in the run-out, off the course.
 for(const r of race.riders)assert.ok(r.q.s>=named('Vargtassen').length&&r.q.speed<3);
});
test('running into a rival sends both down',()=>{
 const race=createRace(named('Smygarn')),c=race.course,p=newRun(c);
 for(let i=0;i<120*5;i++)race.step(null);
 const r=race.riders[0];
 p.s=r.q.s;p.x=r.q.x+.2;p.y=p.ground=c.height(p.x,p.s);p.speed=r.q.speed;
 const [east,north]=c.xy(p.x,p.s);
 assert.equal(race.step({east,north,y:p.y,speed:p.speed,state:p}),r);
 assert.ok(p.crash>0&&r.q.crash>0);
});
test('the same race setup always gives the same rivals',()=>{
 const field=()=>createRace(named('Apelsinklyftan'),{level:'hard',opponents:7}).riders.map(r=>[r.name,r.skill,r.slot,r.coat]);
 assert.deepEqual(field(),field());
 assert.deepEqual([1,2,3,4,11,12,13,21,22,23].map(ordinal),['1st','2nd','3rd','4th','11th','12th','13th','21st','22nd','23rd']);
});
