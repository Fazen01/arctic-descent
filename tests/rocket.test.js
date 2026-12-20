import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,newRun,simulate,goldTime} from '../src/ski.js';
import {crash} from '../src/crash.js';
import {modes,slot} from '../src/modes.js';
import {slope} from './helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
function ride(c,p,input,steps,each){
 const seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return seen;
}
const hill=()=>slope(s=>-.15*s,20000);

test('the rocket is off unless asked for, and its records are kept apart',()=>{
 const c=hill(),plain=newRun(c);
 assert.equal(plain.rocket,null);
 // Without a rocket the boost input does nothing at all.
 const twin=newRun(c);
 ride(c,plain,{tuck:true},1200);ride(c,twin,{tuck:true,boost:true},1200);
 assert.equal(plain.speed,twin.speed);assert.equal(plain.s,twin.s);
 const p=newRun(c,{rocket:true});
 assert.deepEqual(p.rocket,{fuel:1,burn:0,on:false,rest:0,spent:false,used:0,pulse:0});
 assert.equal(slot(14,p),'14-fun-rocket');
 assert.equal(slot(14,newRun(c,{mode:'realistic',gear:'board',rocket:true})),'14-realistic-board-rocket');
 assert.equal(slot(14,plain),'14-fun');
});
for(const mode of ['fun','realistic'])for(const gear of ['ski','board']){
 test('a burst of thrust burns the tank, which then refills by itself ('+mode+', '+gear+')',()=>{
  const c=hill(),k=modes[mode].rocket,p=newRun(c,{mode,gear,rocket:true}),coast=newRun(c,{mode,gear});
  ride(c,p,{},600);ride(c,coast,{},600);
  assert.equal(p.speed,coast.speed,'no difference until it is fired');
  const before=p.speed;
  let seen=ride(c,p,{boost:true},60);ride(c,coast,{},60);
  assert.deepEqual(seen,['boost']);
  assert.ok(p.rocket.on&&p.rocket.burn>.95);
  assert.ok(p.speed>coast.speed+k.thrust*.3,'half a second of thrust: '+p.speed+' against '+coast.speed);
  assert.ok(p.rocket.fuel<1&&p.rocket.fuel>.6);
  // Hold it until the tank is dry.
  seen=ride(c,p,{boost:true},Math.round(k.burn*120)-58);
  assert.deepEqual(seen,['empty']);
  assert.equal(p.rocket.fuel,0);assert.equal(p.rocket.on,false);assert.equal(p.rocket.spent,true);
  assert.ok(Math.abs(p.rocket.used-k.burn)<.05);
  assert.ok(p.speed>before);
  // After a pause the tank starts to fill. It will not light again until the rider lets go.
  seen=ride(c,p,{boost:true},Math.round(k.rest*120)-5);
  assert.equal(p.rocket.fuel,0);
  seen.push(...ride(c,p,{boost:true},Math.round(k.refill*.5*120)));
  assert.deepEqual(seen,[]);assert.equal(p.rocket.on,false);
  assert.ok(p.rocket.fuel>.4&&p.rocket.fuel<.6,'half full: '+p.rocket.fuel);
  ride(c,p,{},Math.round(k.refill*.6*120));
  assert.equal(p.rocket.fuel,1);assert.equal(p.rocket.spent,false);
  assert.ok(p.rocket.burn<.01,'the flame is out');
  seen=ride(c,p,(q,i)=>({boost:i<30}),60);
  assert.deepEqual(seen,['boost','boostEnd']);
 });
}
test('the rocket takes the rider past the usual top speed, and the speed falls back afterwards',()=>{
 for(const mode of ['fun','realistic']){
  const c=slope(s=>-.2*s,90000),m=modes[mode],p=newRun(c,{mode,rocket:true});
  let top=0;
  ride(c,p,{tuck:true},9000);   // long enough to settle at the slope's own top speed
  const cruise=p.speed;
  assert.ok(cruise<=m.speed[1]);
  ride(c,p,{tuck:true,boost:true},Math.round(m.rocket.burn*120),q=>{top=Math.max(top,q.speed)});
  assert.ok(top>cruise+3,mode+' '+top+' from '+cruise);
  assert.ok(top<=m.speed[1]*m.rocket.top+1e-9,mode+' '+top);
  if(mode==='fun')assert.ok(top>m.speed[1],'past the usual limit: '+top);
  // The moment it stops there is no jolt: the extra speed bleeds away.
  const after=p.speed;
  ride(c,p,{tuck:true},1);
  assert.ok(Math.abs(p.speed-after)<.3);
  ride(c,p,{tuck:true},6000);
  assert.ok(Math.abs(p.speed-cruise)<1.5&&p.speed<top-5,mode+' back to '+p.speed+' from '+top);
 }
});
test('a rocket climbs a slope that stops a rider without one',()=>{
 const c=slope(s=>.12*s,3000),p=newRun(c,{mode:'realistic',rocket:true}),plain=newRun(c,{mode:'realistic'});
 ride(c,p,{boost:true},200);ride(c,plain,{},200);
 assert.ok(p.s>plain.s+8,p.s+' against '+plain.s);
});
test('tuck and brake together fire it too, without braking',()=>{
 const c=hill(),a=newRun(c,{rocket:true}),b=newRun(c,{rocket:true});
 ride(c,a,{},600);ride(c,b,{},600);
 ride(c,a,{boost:true},120);ride(c,b,{tuck:true,brake:true},120);
 assert.equal(a.speed,b.speed);assert.equal(b.brake,0);
 // Without a rocket the two together brake, as before.
 const plain=newRun(c);ride(c,plain,{},600);
 const v=plain.speed;ride(c,plain,{tuck:true,brake:true},120);
 assert.ok(plain.speed<v-3);
});
test('in the air the rocket carries the rider further',()=>{
 const far={};
 for(const boost of [false,true]){
  const c=hill(),p=newRun(c,{rocket:true});
  ride(c,p,{},600);
  simulate(c,p,{jump:true});
  let steps=0;
  while(p.air>0&&steps<2000){simulate(c,p,{boost});steps++}
  far[boost]={time:p.airtime};
 }
 assert.ok(far.true.time>far.false.time*1.1,JSON.stringify(far));
});
test('one-thumb boost keeps firing while steering but braking and crashes cut the pulse',()=>{
 const c=hill(),p=newRun(c,{rocket:true});
 p.rocket.pulse=.85;
 ride(c,p,{steer:.42},46);
 assert.ok(p.rocket.on&&p.rocket.pulse>0&&p.turn>.2);
 ride(c,p,{brake:true},1);
 assert.equal(p.rocket.pulse,0);assert.ok(!p.rocket.on);
 p.rocket.pulse=.85;
 ride(c,p,{},110);
 assert.ok(!p.rocket.on&&p.rocket.used>1.2);
 p.rocket.pulse=.85;
 crash(p,'hit');ride(c,p,{},1);
 assert.equal(p.rocket.pulse,0);
});
test('a crash cuts the rocket',()=>{
 const c=hill(),p=newRun(c,{rocket:true});
 ride(c,p,{},600);ride(c,p,{boost:true},30);
 assert.ok(p.rocket.on);
 crash(p,'hit');
 const seen=ride(c,p,{boost:true},60);
 assert.equal(p.rocket.on,false);assert.ok(seen.includes('boostEnd'));
 assert.ok(p.speed<12);
});
test('gold is harder with the rocket, by about what the rocket gains',()=>{
 for(const t of trails)for(const mode of ['fun','realistic'])for(const gear of ['ski','board']){
  assert.equal(goldTime(t,mode,gear,true),Math.round(goldTime(t,mode,gear)*modes[mode].rocket.gold));
  assert.equal(goldTime(t,mode,gear,false),goldTime(t,mode,gear));
 }
 assert.ok(modes.realistic.rocket.gold<modes.fun.rocket.gold&&modes.fun.rocket.gold<1);
});
