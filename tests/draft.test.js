// Slipstream behind another rider, and the slower steering of deep snow.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newRun,simulate} from '../src/ski.js';
import {slipstream} from '../src/feel.js';
import {bite} from '../src/carve.js';
import {rigOf} from '../src/board.js';
import {modes} from '../src/modes.js';
import {slope} from './helpers.js';

// A rider towing a pace-setter: `lead` metres ahead and `aside` metres to the right, moving with the rider.
function tow(mode,lead,aside=0,steps=1200,input={tuck:true}){
 const c={...slope(s=>-.15*s,60000),seeded:true,hazards:new Map(),movers:[{kind:'rider',east:0,north:0,r:.34}]};
 const p=newRun(c,{mode}),seen=[];
 for(let i=0;i<steps;i++){
  c.movers[0].east=p.x+aside;c.movers[0].north=p.s+lead;
  simulate(c,p,input);seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen});
}
for(const mode of ['fun','realistic']){
 test('tucking in behind another rider is faster than riding alone ('+mode+')',()=>{
  const alone=tow(mode,400),behind=tow(mode,5);
  assert.equal(alone.draft,0);assert.equal(slipstream(alone,modes[mode]),0);
  assert.ok(behind.draft>.5,'in the slipstream: '+behind.draft);
  assert.deepEqual(behind.seen.filter(e=>e==='draft'),['draft'],'told once');
  assert.ok(behind.speed>alone.speed+.6,mode+' '+behind.speed+' against '+alone.speed);
  assert.ok(behind.speed<alone.speed*1.25,'a help, not a rocket');
  // It fades with distance and to the side, and is gone beside or in front of the other rider.
  const far=tow(mode,9),wide=tow(mode,5,1.2);
  assert.ok(far.draft>0&&far.draft<behind.draft);
  assert.ok(wide.draft>0&&wide.draft<behind.draft);
  assert.equal(tow(mode,5,2).draft,0);
  assert.equal(tow(mode,14).draft,0);
  assert.equal(tow(mode,-3).draft,0);
  // No close-call points for sitting there.
  assert.equal(behind.closeCalls,0);
 });
}
test('there is no slipstream at walking pace, in the air or behind a tree',()=>{
 const slow=tow('fun',5,0,600,{brake:true});
 assert.ok(slow.speed<9&&slow.draft<.05);
 const c={...slope(s=>-.15*s,6000),seeded:true,hazards:new Map(),movers:[{kind:'tree',east:0,north:0,r:.2}]},p=newRun(c);
 for(let i=0;i<600;i++){c.movers[0].east=p.x+1.2;c.movers[0].north=p.s+5;simulate(c,p,{tuck:true});p.events.length=0}
 assert.equal(p.draft,0);
});
test('in deep snow the edges answer more slowly, and a snowboard minds it less',()=>{
 for(const mode of ['fun','realistic']){
  const m=modes[mode],board=rigOf({mode,gear:'board'}),state={turn:0,pop:0};
  assert.equal(bite(state,m,0),bite(state,m));
  assert.ok(bite(state,m,1)<bite(state,m,0)*.75);
  assert.ok(bite(state,board,1)/bite(state,board,0)>bite(state,m,1)/bite(state,m,0)+.1);
  // Ridden: the same push on the stick turns the skis less in half a second of deep snow.
  const turned=deep=>{
   const c={...slope(s=>-.2*s,6000),span:()=>200,...(deep?{center:()=>-900,span:()=>10}:{})},p=newRun(c,{mode});
   for(let i=0;i<600;i++)simulate(c,p,{});
   for(let i=0;i<30;i++){p.speed=15;simulate(c,p,{steer:1})}   // the same speed on both, so only the snow differs
   return p.turn;
  };
  assert.ok(turned(true)<turned(false)*.92,mode+' '+turned(true)+' against '+turned(false));
 }
});
