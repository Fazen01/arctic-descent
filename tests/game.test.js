import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,route} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate,replayAt,format} from '../src/ski.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const reference=[
 [14,1120,656,517],[7,1253,898,659],[15,1554,666,524],
 [3,1162,899,592],[9,1096,898,630],[1,248,592,524],
 [714,2401,898,517],[301,1410,899,524],
 // The other named pistes of the resort map: Kanan, BH-löpan, Lingonstigen, Lämmeln, Ripan,
 // Fjällräven, Klunken, Yankee and Transporten.
 [2,389,738,616],[5,531,848,737],[8,718,765,602],[10,910,877,681],[11,566,687,602],
 [12,616,681,602],[13,693,662,602],[16,232,814,764],[17,803,781,731]
];
test('every numbered piste on the resort map is a course, except Mössan',()=>{
 const numbers=trails.filter(t=>!t.legs).map(t=>t.id).sort((a,b)=>a-b);
 assert.deepEqual(numbers,[1,2,3,5,7,8,9,10,11,12,13,14,15,16,17]);   // 3 is Gränsleden 1 + 2, which covers 4
 assert.equal(reference.length,trails.length);
 // The first eight keep their places, so saved choices and records still point at the same run.
 assert.deepEqual(trails.slice(0,8).map(t=>t.id),[14,7,15,3,9,1,714,301]);
 for(const t of trails){
   assert.ok(t.n>=3&&t.target>0&&t.width>=12&&[0,1,2,3].includes(t.grade)&&[0,1,2,3].includes(t.climate));
   assert.match(t.path,/^M\d+ \d+ /);
   assert.ok(t.drop>40,t.name+' runs downhill: '+t.drop);
 }
});
for(const [id,length,top,bottom] of reference){
 const t=trails.find(t=>t.id===id);
 const c=course(t);
 test(t.name+' uses the expected track and elevation range',()=>{
  assert.equal(t.length,length);
  assert.ok(Math.abs(t.start-top)<=1&&Math.abs(t.end-bottom)<=1);
  const r=route(t.ways);
  for(let i=0;i<length;i+=2){
    assert.ok(Math.abs(c.base(i)-elevation(...r.at(i)))<1,'profile at '+i+' m');
    assert.ok(Math.abs(c.nearest(...c.xy(0,i))[1]-i)<.5);
    assert.ok(Number.isFinite(c.height(10,i)));
  }
 });
 test(t.name+' has no built jumps',()=>{
  assert.equal(c.bumps.length,0);
  const r=route(t.ways);
  for(let i=0;i<length;i+=2){
    assert.equal(c.lip(0,i),0);
    // On the centre line the surface is the smoothed real profile and nothing else.
    assert.ok(Math.abs(c.height(0,i)-c.base(i))<.06,'surface at '+i+' m');
  }
  const p=newRun(c);
  for(let i=0;i<20000&&!p.done;i++)simulate(c,p,{tuck:true});
  assert.equal(p.jumps,0);
 });
 test(t.name+' can be completed cleanly with discrete steering',()=>{
   const p=newRun(c);
   let steer=0;
   // Reconsider controls every 150 ms. No direct writes to the skier state.
   for(let i=0;i<20000&&!p.done;i++){
     if(i%18===0){
       const g=c.gates[p.next]??{s:t.length,x:0};
       const offset=(g.x-p.x)/Math.max(4,(g.s-p.s)*.75);
       steer=Math.abs(offset)>.17?Math.sign(offset):0;
     }
     simulate(c,p,{steer,tuck:true});
     assert.ok(Number.isFinite(p.y)&&p.air>=0);
   }
   assert.ok(p.done);
   assert.equal(p.passed,t.n);
   assert.equal(p.penalty,0);
   assert.ok(p.time<=t.target);
   const other=replayAt(p.record,p.time/2);
   assert.ok(other.s>0&&other.s<t.length);
   assert.ok(Math.abs(other.y-c.height(other.x,other.s)-other.air)<.4);
 });
 test(t.name+' requires steering and penalizes each miss once',()=>{
   const p=newRun(c);
   for(let i=0;i<18000&&!p.done;i++)simulate(c,p,{tuck:true});
   assert.ok(p.done&&p.passed<t.n);
   assert.equal(p.penalty,(t.n-p.passed)*2);
   assert.ok(p.time+p.penalty>t.target);
 });
 test(t.name+' free skiing has no penalties',()=>{
   const free=course(t,true),p=newRun(free);
   for(let i=0;i<18000&&!p.done;i++)simulate(free,p,{});
   assert.ok(p.done&&p.penalty===0&&p.next===0);
 });
}
test('jump, landing, braking and hard steering recover without a reset',()=>{
 const c=course(trails[0]),p=newRun(c);
 c.bumps?.splice(0);   // this test is about the rider's own jump, not a built one
 for(let i=0;i<1300;i++)simulate(c,p,{tuck:true});
 const fast=p.speed;
 // Brake is already down at take-off. A fresh press in the air would start a backflip.
 simulate(c,p,{jump:true,brake:true});assert.ok(p.air>0);
 for(let i=0;i<345;i++)simulate(c,p,{brake:true});
 assert.ok(p.speed<fast*.5);assert.equal(p.air,0);
 for(let i=0;i<1500;i++){
   simulate(c,p,{steer:1,tuck:true});
   assert.ok(Math.abs(p.x)<c.span(p.s)+11.01);
 }
 assert.ok(p.events.includes('land'));
});
test('timer precision and minutes',()=>{
 assert.equal(format(61.739),'01:01.73');
 assert.equal(format(0),'00:00.00');
});
