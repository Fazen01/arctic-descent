import test from 'node:test';
import assert from 'node:assert/strict';
import {newRun,simulate} from '../src/ski.js';
import {bite,bank} from '../src/carve.js';
import {crash} from '../src/crash.js';
import {modes} from '../src/modes.js';
import {slope} from './helpers.js';

const wide=()=>({...slope(s=>-.2*s,9000),span:()=>200});
function ride(c,p,input,steps,each){
 const seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return seen;
}
// Left and right in a steady rhythm: `beat` seconds on each edge, `amount` of steering.
const rhythm=(beat,amount=1)=>p=>({steer:(Math.floor(p.time/beat)%2?1:-1)*amount});
const warm=(mode,gear)=>{const c=wide(),p=newRun(c,{mode,gear});ride(c,p,{},720);return [c,p]};

for(const mode of ['fun','realistic']){
 test('linked turns in a rhythm give speed back, but never beat going straight ('+mode+')',()=>{
  // Realistic edges cannot hold full lock from side to side at speed, so its carver steers less.
  const k=modes[mode].carve,kick=k.kick,turns=rhythm(.9,mode==='fun'?1:.6);
  const [c,linked]=warm(mode);
  const seen=ride(c,linked,turns,1800);
  const links=seen.filter(e=>e==='link').length;
  assert.ok(links>=14,'a link at every edge change: '+links);
  assert.ok(linked.links>=10,'in a row: '+linked.links);
  // The same turns without the rebound.
  k.kick=0;
  const [c2,dull]=warm(mode);
  ride(c2,dull,turns,1800);
  k.kick=kick;
  assert.ok(linked.speed>dull.speed+(mode==='fun'?.8:.2),linked.speed+' against '+dull.speed);
  const [c3,straight]=warm(mode);
  ride(c3,straight,{},1800);
  assert.ok(straight.speed>linked.speed+.4,'straight is still faster: '+straight.speed+' against '+linked.speed);
  assert.ok(straight.s>linked.s);
 });
}
test('Fun gives more back than Realistic',()=>{
 assert.ok(modes.fun.carve.kick>modes.realistic.carve.kick*2);
});
test('twitching the skis from side to side is not carving',()=>{
 const [c,p]=warm('fun');
 const seen=ride(c,p,rhythm(.12),1200);
 assert.equal(seen.filter(e=>e==='link').length,0);
 assert.equal(p.links,0);
 assert.ok(p.carve<.5);
});
test('a pause between turns, a crash or air ends the run of linked turns',()=>{
 const [c,p]=warm('fun');
 ride(c,p,rhythm(.8),960);
 assert.ok(p.links>=5);
 // Going straight for a moment.
 ride(c,p,{},90);
 assert.equal(p.links,0);
 // The first turn after a pause is not a linked one; the next is.
 let seen=ride(c,p,q=>({steer:1}),96);
 assert.ok(!seen.includes('link'));
 seen=ride(c,p,{steer:-1},60);
 assert.deepEqual(seen.filter(e=>e==='link'),['link']);assert.equal(p.links,1);
 // Two turns the same way with a pause between are one turn, not two.
 ride(c,p,{},12);seen=ride(c,p,{steer:-1},60);
 assert.ok(!seen.includes('link'));
 // A crash.
 ride(c,p,rhythm(.8),480);
 assert.ok(p.links>=2);
 crash(p,'hit');ride(c,p,{},30);
 assert.equal(p.links,0);assert.equal(p.carve<.2,true);
 // In the air there is no edge to link.
 const [c2,q]=warm('fun');
 ride(c2,q,{steer:1},96);
 simulate(c2,q,{steer:1,jump:true});
 seen=[];
 while(q.air>0){simulate(c2,q,{steer:-1});seen.push(...q.events);q.events.length=0}
 assert.ok(!seen.includes('link'));
});
test('p.carve tells a clean carve from braking, skidding and deep snow',()=>{
 const held=(mode,input,course=wide())=>{
  const p=newRun(course,{mode});ride(course,p,{tuck:true},1500);
  let low=1;
  ride(course,p,input,120,(q,i)=>{if(i>70)low=Math.min(low,q.carve)});
  return low;
 };
 assert.ok(held('fun',{steer:1})>.9);
 assert.ok(held('fun',{})<.05,'going straight is not carving');
 assert.ok(held('fun',{steer:1,brake:true})<.2);
 // The whole slope is deep snow when the groomed strip is far away.
 const powder={...wide(),center:()=>-900,span:()=>10};
 assert.ok(held('fun',{steer:1},powder)<.55);
 // Realistic: throwing the skis from one full edge to the other at speed skids, and a skid is not a carve.
 const flick=mode=>{
  const c={...slope(s=>-.35*s,9000),span:()=>200},p=newRun(c,{mode});
  ride(c,p,{tuck:true},1500);ride(c,p,{steer:-1},150);
  const worst={skid:0,carve:1};
  ride(c,p,{steer:1},150,q=>{if(q.skid>worst.skid){worst.skid=q.skid;worst.carve=q.carve;worst.turn=q.turn}});
  return worst;
 };
 const real=flick('realistic'),fun=flick('fun');
 assert.ok(real.skid>.5,'skids: '+JSON.stringify(real));
 assert.ok(real.carve<.6,'and is not a clean carve: '+JSON.stringify(real));
 assert.equal(fun.skid,0);
});
test('the rider leans further into the same turn at speed',()=>{
 for(const mode of ['fun','realistic']){
  const lean=speed=>{
   const c={...slope(()=>0,9000),span:()=>200},p=newRun(c,{mode});
   let most=0;
   ride(c,p,q=>{q.speed=speed;return {steer:1}},150,q=>{most=Math.max(most,q.lean)});
   return most;
  };
  const slow=lean(4),fast=lean(24);
  assert.ok(fast>.97,mode+' full lean at speed: '+fast);
  assert.ok(slow<fast*.7&&slow>.3,mode+' more upright when slow: '+slow);
  assert.equal(bank({speed:30},modes[mode]),1);
 }
});
test('the edge goes in quicker through the flat of the ski and after a linked turn',()=>{
 for(const m of [modes.fun,modes.realistic]){
  assert.equal(bite({turn:1,pop:0},m),1);
  assert.equal(bite({turn:-1,pop:0},m),1);
  assert.ok(bite({turn:0,pop:0},m)>1.1);
  assert.ok(bite({turn:0,pop:1},m)>bite({turn:0,pop:0},m)+.4);
 }
 // The steering itself answers sooner than a plain first-order lag would.
 const [c,p]=warm('fun');
 ride(c,p,{steer:-1},240);
 let steps=0;
 while(p.turn<0&&steps<500){simulate(c,p,{steer:1});steps++}
 const plain=Math.log(2)/modes.fun.steer(p.speed)*120;   // steps for a plain lag to cross zero
 assert.ok(steps<plain*.95,steps+' steps against '+plain.toFixed(1));
});
test('a snowboard links turns too',()=>{
 const [c,p]=warm('fun','board');
 const seen=ride(c,p,rhythm(1),1800);
 assert.ok(seen.filter(e=>e==='link').length>=10);
});
