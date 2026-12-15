import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate,replayAt,goldTime} from '../src/ski.js';
import {gearOf,gearList,rigOf} from '../src/board.js';
import {modes,slot} from '../src/modes.js';
import {slope,careful} from './helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,PI}=Math;
const wide=()=>slope(s=>-.2*s,4000);
// Ride with an input for a number of steps, collecting events.
function ride(c,p,input,steps,each){
 const seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return seen;
}
const start=(mode,gear,c=wide(),warm=600)=>{const p=newRun(c,{mode,gear});ride(c,p,{},warm);return p};

test('a run is on skis unless a snowboard is asked for, and records are kept apart',()=>{
 const c=wide();
 assert.equal(newRun(c).gear,'ski');
 assert.equal(newRun(c,{gear:'board'}).gear,'board');
 assert.equal(newRun(c,{gear:'unicycle'}).gear,'ski');
 assert.equal(gearOf().id,'ski');assert.deepEqual(gearList.map(g=>g.id),['ski','board']);
 assert.equal(slot(14,newRun(c,{gear:'board'})),'14-fun-board');
 assert.equal(slot(14,newRun(c,{mode:'realistic',gear:'board'})),'14-realistic-board');
 assert.equal(slot(14,newRun(c)),'14-fun');
 // Skis ride on the mode's own physics, untouched.
 assert.equal(rigOf(newRun(c)),modes.fun);
 assert.equal(rigOf(newRun(c,{mode:'realistic'})),modes.realistic);
 const p=newRun(c);
 assert.equal(p.edge,0);assert.equal(p.switch,false);assert.equal(p.stance,0);
});
for(const mode of ['fun','realistic']){
 test('a snowboard is slower from edge to edge than skis ('+mode+')',()=>{
  const time={};
  for(const gear of ['ski','board']){
   const c=wide(),p=start(mode,gear);
   ride(c,p,{steer:-1},240);
   let steps=0;
   while(p.turn<.6&&steps<2000){simulate(c,p,{steer:1});steps++}
   time[gear]=steps/120;
  }
  assert.ok(time.board>time.ski*1.25,JSON.stringify(time));
  assert.ok(time.board<time.ski*1.8,'still lively: '+JSON.stringify(time));
 });
}
test('a snowboard carves a tighter arc and scrubs less speed in a turn',()=>{
 const end={};
 for(const gear of ['ski','board']){
  const c=wide(),p=start('fun',gear);
  const x=p.x,v=p.speed;
  ride(c,p,{steer:1},300);
  end[gear]={x:p.x-x,lost:v+0-p.speed,yaw:p.yaw};
 }
 assert.ok(end.board.yaw>end.ski.yaw*1.08,JSON.stringify(end));
 assert.ok(end.board.x>end.ski.x,JSON.stringify(end));
 // Same lean, less speed lost.
 const hold={};
 for(const gear of ['ski','board']){
  const c=wide(),p=start('fun',gear,c,1500);
  ride(c,p,q=>({steer:q.time%2<1?1:-1}),1200);
  hold[gear]=p.speed;
 }
 assert.ok(hold.board>hold.ski+.5,JSON.stringify(hold));
});
test('toe-side turns hold better than heel-side turns, and switch swaps the sides',()=>{
 const arc=(steer,fakie)=>{
  const c=wide(),p=start('fun','board');
  if(fakie){ride(c,p,q=>({swap:q.stance===0&&!q.switch}),120);assert.equal(p.switch,true)}
  ride(c,p,{steer},150);   // short enough to stay on the piste
  return {yaw:abs(p.yaw),edge:p.edge};
 };
 const right=arc(1),left=arc(-1);
 assert.ok(right.edge>.9&&left.edge<-.9,'right is the toe edge for a regular rider');
 assert.ok(right.yaw>left.yaw*1.05,JSON.stringify({right,left}));
 const rightSwitch=arc(1,true),leftSwitch=arc(-1,true);
 assert.ok(rightSwitch.edge<-.9&&leftSwitch.edge>.9,'riding switch the toe edge is on the left');
 assert.ok(leftSwitch.yaw>rightSwitch.yaw*1.05);
 // In Realistic the toe edge also holds more sideways force before it skids.
 const skid=steer=>{
  const c=slope(s=>-.3*s,4000),p=start('realistic','board',c,1500);
  let most=0;const yaw=p.yaw;
  ride(c,p,{steer},150,q=>{most=Math.max(most,q.skid)});
  return {most,turned:abs(p.yaw-yaw)};
 };
 const toe=skid(1),heel=skid(-1);
 assert.ok(toe.turned>heel.turned*1.05,JSON.stringify({toe,heel}));
});
test('top speed in a straight line matches skis, but a board is slow away from a standstill',()=>{
 for(const mode of ['fun','realistic']){
  const top={},away={};
  for(const gear of ['ski','board']){
   const c=slope(s=>-.15*s,4000),p=newRun(c,{mode,gear});
   ride(c,p,{tuck:true},6000);top[gear]=p.speed;
   const flat=slope(()=>0,400),q=newRun(flat,{mode,gear});q.speed=2.5;
   ride(flat,q,{},360);away[gear]=q.s;
  }
  assert.ok(abs(top.board-top.ski)<top.ski*.01,mode+' '+JSON.stringify(top));
  assert.ok(away.board<away.ski-.5,mode+' '+JSON.stringify(away));
 }
});
test('a snowboard floats in deep snow where skis sink',()=>{
 for(const mode of ['fun','realistic']){
  const speed={};
  for(const gear of ['ski','board']){
   // A course whose groomed part is a strip far to the left: the rider is in deep snow all the way.
   const c={...slope(s=>-.25*s,3000),center:()=>-60,span:()=>10},p=newRun(c,{mode,gear});
   p.x=0;
   ride(c,p,{tuck:true,steer:0},1200,q=>{q.x=0;q.yaw=0;q.turn=0});
   speed[gear]=p.speed;
  }
  assert.ok(speed.board>speed.ski*1.08,mode+' '+JSON.stringify(speed));
 }
});
test('the board swings round to ride switch and back, on a key or on brake and jump together',()=>{
 const c=wide(),p=start('fun','board');
 let seen=ride(c,p,(q,i)=>({swap:i===0}),80);
 assert.deepEqual(seen.filter(e=>e==='switch'||e==='regular'),['switch']);
 assert.equal(p.switch,true);assert.ok(abs(p.stance-PI)<1e-9);assert.equal(p.swung,0);
 // Riding switch is a little less sure-footed.
 assert.ok(rigOf(p).steer(15)<rigOf(newRun(c,{gear:'board'})).steer(15));
 // The touch way: jump while braking. It does not jump.
 seen=ride(c,p,(q,i)=>({brake:i<3,jump:i===2}),80);
 assert.deepEqual(seen.filter(e=>e==='switch'||e==='regular'||e==='jump'),['regular']);
 assert.equal(p.switch,false);assert.equal(p.stance,0);assert.equal(p.jumps,0);
 // The steering picks which way the board turns.
 let low=0,high=0;
 ride(c,p,(q,i)=>({swap:i===0,steer:-1}),20,q=>{low=Math.min(low,q.stance);high=Math.max(high,q.stance)});
 assert.ok(low<-.5&&high===0);
 ride(c,p,{},80);
 assert.equal(p.switch,true);assert.ok(abs(p.stance-PI)<1e-9,'whole turns are dropped once it is round');
 // Sliding the board round costs a little speed.
 const a=start('fun','board'),b=start('fun','board');
 ride(c,a,{},60);ride(c,b,(q,i)=>({swap:i===0}),60);
 assert.ok(b.speed<a.speed&&b.speed>a.speed-2);
 // Skis take no notice.
 const s=start('fun','ski');
 seen=ride(c,s,(q,i)=>({swap:i===0}),80);
 assert.equal(s.switch,false);assert.equal(s.stance,0);assert.ok(!seen.includes('switch'));
});
// A real drop: about 1.6 s of air in Realistic, more in Fun.
const edge=()=>slope(s=>s<300?-.1*s:-30-.7*(s-300),900);
// presses are the steps after take-off on which the board is swung round. stance 'switch' rides in tail first.
function drop(mode,presses,stance){
 const c=edge(),p=newRun(c,{mode,gear:'board'}),seen=[];let first=null,up=0;
 for(let i=0;i<12000&&!p.done;i++){
  const air=p.air>0;if(air&&first===null)first=i;
  const k=first===null?-1:i-first;
  simulate(c,p,air?{swap:presses.includes(k)}:{tuck:true,swap:i===200&&stance==='switch'});
  if(first!==null&&!air&&!up){up=1;p.landedSwitch=p.switch}
  seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen});
}
test('half turns in the air are tricks: a 180 lands switch, a 360 lands regular',()=>{
 const one=drop('fun',[10]);
 assert.ok(one.seen.includes('trick')&&!one.seen.includes('crash'),String(one.seen));
 assert.equal(one.trick.name,'180');assert.equal(one.trick.spins,1);assert.ok(one.trick.clean);
 assert.equal(one.landedSwitch,true);
 const two=drop('fun',[10,40]);
 assert.equal(two.trick.name,'360');assert.equal(two.landedSwitch,false);
 assert.ok(two.trick.points>one.trick.points*1.5);
 // Taken off switch it is worth a quarter more.
 const fakie=drop('fun',[10],'switch');
 assert.equal(fakie.trick.name,'Switch 180');assert.equal(fakie.landedSwitch,false);
 assert.ok(abs(fakie.trick.points/one.trick.points-1.25)<.06,fakie.trick.points+' against '+one.trick.points);
 // No press, no trick.
 const none=drop('fun',[]);
 assert.ok(!none.trick||none.trick.name==='Big air');
});
test('a board still sideways when the snow arrives: a wipeout in Realistic, a stumble in Fun',()=>{
 // Find how long the air lasts, then throw the half turn too late to finish it.
 for(const [mode,event] of [['realistic','slam'],['fun','sketchy']]){
  const clean=drop(mode,[]);
  const steps=Math.round(clean.airtime*120),late=drop(mode,[steps-22]);
  assert.ok(late.seen.includes(event),mode+': '+late.seen);
  if(mode==='realistic'){assert.ok(late.trick.crashed);assert.ok(late.seen.includes('crash'))}
  else assert.ok(!late.seen.includes('crash')&&!late.trick.clean);
 }
});
test('every piste has a gold time for the snowboard, a touch behind the skis',()=>{
 for(const t of trails)for(const mode of ['fun','realistic']){
  const ski=goldTime(t,mode,'ski'),snow=goldTime(t,mode,'board');
  assert.equal(ski,goldTime(t,mode));
  assert.ok(snow>=ski&&snow<=ski*1.06+1,t.name+' '+mode+' '+ski+' '+snow);
 }
 assert.equal(goldTime(trails[0],'fun'),trails[0].target);
});
test('a careful snowboarder finishes every piste inside a time trial',()=>{
 // Carve gate to gate with the same simple rider the mode tests use.
 for(const t of trails.slice(0,3)){
  const c=course(t),p=newRun(c,{gear:'board'}),memo={};
  for(let i=0;i<120*400&&!p.done;i++){simulate(c,p,careful(c,p,i,memo));p.events.length=0}
  assert.ok(p.done,t.name);
  assert.ok(p.passed>=c.gates.length-3,t.name+' gates '+p.passed+' of '+c.gates.length);
 }
});
test('the replay carries the stance',()=>{
 const c={...wide(),free:false},p=newRun(c,{gear:'board'});
 ride(c,p,(q,i)=>({swap:i===120}),400);
 assert.equal(replayAt(p.record,.5).stance,0);
 assert.ok(abs(replayAt(p.record,3).stance-PI)<.02);
 assert.equal(replayAt([[0,0,0,0,0,0,0],[100,0,0,0,0,0,0]],.05).stance,0);
});
