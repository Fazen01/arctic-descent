import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate,goldTime} from '../src/ski.js';
import {trialLevels,trialOf,slot} from '../src/modes.js';
import {careful} from './helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const named=name=>trails.find(t=>t.name===name);

test('there are three time-trial levels and Medium is the course as it always was',()=>{
 assert.deepEqual(trialLevels.map(l=>l.id),['easy','medium','hard']);
 assert.equal(trialOf().id,'medium');assert.equal(trialOf('nonsense').id,'medium');
 for(const t of trails){
  const plain=course(t),medium=course(t,false,'medium');
  assert.equal(plain.level,'medium');assert.equal(plain.penalty,2);
  assert.deepEqual(medium.gates,plain.gates);
 }
});
test('Easy has wide gates on a straighter line, Hard has narrow gates set wider apart',()=>{
 for(const t of trails){
  const [easy,medium,hard]=['easy','medium','hard'].map(level=>course(t,false,level));
  assert.equal(easy.gates.length,medium.gates.length);assert.equal(hard.gates.length,medium.gates.length);
  medium.gates.forEach((g,i)=>{
   const e=easy.gates[i],h=hard.gates[i];
   assert.equal(e.s,g.s);assert.equal(h.s,g.s);
   assert.ok(e.w>g.w*1.2&&h.w<g.w*.9,t.name+' gate widths');
   assert.ok(Math.abs(e.x)<=Math.abs(g.x)&&Math.abs(h.x)>=Math.abs(g.x),t.name+' gate offsets');
   if(i)assert.ok(Math.abs(h.x)>Math.abs(e.x)+2);
   // Every gate still stands on the groomed piste.
   assert.ok(Math.abs(h.x)<hard.span(h.s),t.name+' gate '+i+' on the piste');
  });
  // The slope itself is the same real one at every level.
  for(let s=0;s<t.length;s+=25)assert.equal(hard.height(3,s),medium.height(3,s));
 }
});
test('a missed gate costs 1, 2 or 4 seconds',()=>{
 for(const [level,cost] of [['easy',1],['medium',2],['hard',4]]){
  const c=course(named('Skimastern'),false,level),p=newRun(c);
  assert.equal(p.level,level);assert.equal(c.penalty,cost);
  // Ride down one edge of the piste: the gates set to the other side are missed.
  const seen=[];
  for(let i=0;i<120*120&&!p.done;i++){simulate(c,p,{steer:p.x>-c.span(p.s)+2?-1:.2});seen.push(...p.events);p.events.length=0}
  const missed=seen.filter(e=>e==='miss').length;
  assert.ok(missed>=1,level+' missed '+missed);
  assert.equal(p.penalty,missed*cost);
 }
});
test('records and gold times are kept for each level',()=>{
 const t=named('Smygarn');
 assert.equal(slot(t.id,newRun(course(t,false,'easy'))),'14-fun-easy');
 assert.equal(slot(t.id,newRun(course(t,false,'hard'),{mode:'realistic',gear:'board',rocket:true})),'14-realistic-board-rocket-hard');
 assert.equal(slot(t.id,newRun(course(t))),'14-fun','Medium keeps the records made before there were levels');
 assert.equal(slot(t.id,{mode:'fun',level:'medium'}),'14-fun');
 for(const trail of trails)for(const mode of ['fun','realistic']){
  const gold=level=>goldTime(trail,{mode,level});
  assert.equal(gold('medium'),goldTime(trail,mode));
  assert.ok(gold('easy')>gold('medium')&&gold('hard')<gold('medium'),trail.name+' '+mode);
  // A run state names its own gold time.
  const p=newRun(course(trail,false,'hard'),{mode,gear:'board'});
  assert.equal(goldTime(trail,p),goldTime(trail,mode,'board',false,'hard'));
 }
});
test('a careful rider clears every level, and the harder the level the longer it takes',()=>{
 for(const t of [named('Smygarn'),named('Vargtassen'),named('Skimastern')]){
  const time={};
  for(const level of ['easy','medium','hard']){
   const c=course(t,false,level),p=newRun(c),memo={};
   for(let i=0;i<120*400&&!p.done;i++){simulate(c,p,careful(c,p,i,memo));p.events.length=0}
   assert.ok(p.done&&p.passed>=c.gates.length-1,t.name+' '+level+' '+p.passed);
   time[level]=p.time;
  }
  assert.ok(time.easy<time.medium&&time.medium<time.hard,t.name+' '+JSON.stringify(time));
 }
});
