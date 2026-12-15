// A rider on random controls. Whatever the player does with any gear in any mode, the
// run state must stay sound, a crash must end, and nobody may get stuck for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,openCourse,newRun,simulate,seeded} from '../src/ski.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const values=['s','x','y','speed','yaw','turn','lean','pitch','roll','down','stance','edge','carve','rush','gees','air','lift','vy','score'];
// seed picks the course: 1 a Hard time trial without the rocket, 2 an Easy one with it, 3 the open mountain.
function wander(t,mode,gear,seed){
 const free=seed===3,c=free?openCourse(t):course(t,false,seed===1?'hard':'easy'),p=newRun(c,{mode,gear,rocket:seed!==1});
 const rnd=seeded(seed*977+t.id*13+(mode==='fun'?1:2)+(gear==='ski'?10:20)),label=[t.name,mode,gear,seed].join(' ');
 let input={steer:0},down=0,lastS=0;
 const limit=120*(free?150:300);
 for(let i=0;i<limit&&!p.done;i++){
  if(i%45===0){
   const a=rnd();
   input={steer:a<.25?-1:a<.5?1:a<.6?rnd()*2-1:0,tuck:rnd()<.5,brake:rnd()<.08,boost:rnd()<.2,hold:rnd()<.1,side:rnd()<.05?1:0};
   if(!free&&rnd()<.5)input.steer=Math.max(-1,Math.min(1,-p.x/8));   // half the time, back toward the middle
  }
  simulate(c,p,{...input,jump:i%181===0&&rnd()<.6,swap:i%467===0&&rnd()<.5});
  p.events.length=0;
  for(const key of values)assert.ok(Number.isFinite(p[key]),label+': '+key+' at step '+i);
  down=p.crash>0?down+1:0;
  assert.ok(down<120*4,label+': down for more than four seconds');
  if(!free&&i%(120*20)===0&&i){assert.ok(p.s-lastS>15,label+': stuck at '+p.s.toFixed(0)+' m');lastS=p.s}
  if(!free)assert.ok(Math.abs(p.x)<=c.span(p.s)+11.001,label+': left the course');
 }
 return p;
}
for(const mode of ['fun','realistic']){
 test('random riding on skis and a snowboard never breaks a run ('+mode+')',()=>{
  let finished=0,trials=0;
  for(const t of [trails[0],trails[2],trails[5]])for(const gear of ['ski','board'])for(const seed of [1,2,3]){
   const p=wander(t,mode,gear,seed);
   // On the open mountain a wanderer need not arrive anywhere. In a time trial most do.
   if(seed!==3){trials++;if(p.done)finished++}
  }
  assert.ok(finished>=trials*(mode==='fun'?.8:.5),'wandering riders still reach the finish: '+finished+' of '+trials);
 });
}
// The full descents and the pistes added later, each once, with the gear and the kind of course taking turns.
test('random riding never breaks a run on any other course',()=>{
 trails.slice(6).forEach((t,i)=>{
  for(const mode of ['fun','realistic'])wander(t,mode,(i+(mode==='fun'))%2?'board':'ski',1+(i+(mode==='fun'?1:0))%3);
 });
});
