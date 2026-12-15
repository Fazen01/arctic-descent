// Natural jumps: found in the elevation data, never built (src/jumps.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,extent,covered,nearestPiste,pistes,realLifts,angleDiff} from '../src/earth.js';
import {trails,measureTrails,course,openCourse,newRun,simulate} from '../src/ski.js';
import {naturalJumps,jumpsNear,flight,jumpRules} from '../src/jumps.js';
import {surface} from '../src/offpiste.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,hypot,sin,cos,min,max}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const jumps=naturalJumps(),open=openCourse(trails[0]);

test('the scan lists the biggest real drops and rollers, biggest first',()=>{
 assert.ok(jumps.length>=20&&jumps.length<=jumpRules.count,'found '+jumps.length);
 assert.equal(naturalJumps(),jumps,'the scan runs once');
 jumps.forEach((j,i)=>{
   assert.equal(j.rank,i+1);
   assert.ok(['roller','drop','cliff'].includes(j.kind));
   assert.ok(covered(j.east,j.north,100));
   assert.ok(j.air>=jumpRules.least&&j.clear>=.3&&j.drop>0&&j.time>.4,JSON.stringify(j));
   assert.equal(j.kind,j.clear>5?'cliff':j.clear>1.5?'drop':'roller');
   for(const k of jumps.slice(0,i))assert.ok(hypot(k.east-j.east,k.north-j.north)>=jumpRules.apart);
 });
 for(const kind of ['roller','drop','cliff'])assert.ok(jumps.some(j=>j.kind===kind),kind);
 // Within reach of the real pistes, freeride lines and lifts, and some on the groomed pistes themselves.
 const lines=[...pistes.map(p=>p.line),...realLifts.map(l=>l.line)];
 for(const j of jumps){
   let nearest=Infinity;
   for(const line of lines)for(let d=0;d<=line.length;d+=25){const [e,n]=line.at(d);nearest=min(nearest,hypot(e-j.east,n-j.north))}
   assert.ok(nearest<jumpRules.reach*2,'distance to a line: '+nearest);
 }
 const groomed=jumps.filter(j=>j.piste);
 assert.ok(groomed.length>=2&&groomed.length<=jumpRules.groomed);
 for(const j of groomed)assert.ok(j.piste.groomed&&j.piste.name);
});

test('a jump is the real ground and nothing else',()=>{
 for(const j of jumps){
   // The take-off height is the elevation data at that point.
   assert.equal(j.height,elevation(j.east,j.north));
   // Looking the way of travel, the ground falls toward the take-off and drops away after it.
   const u=sin(j.heading),v=cos(j.heading),h=d=>elevation(j.east+u*d,j.north+v*d);
   assert.ok(h(-jumpRules.runIn)>=h(0)+.1*jumpRules.runIn-1e-9&&h(-jumpRules.runIn/2)>h(0),'the run-in comes down to it');
   assert.ok(h(0)-h(j.air)>(h(-6)-h(0))/6*j.air,'the ground falls away faster than the run-in');
   // The listed flight is what the data gives for a rider at the reference speed.
   const f=flight(j.east,j.north,j.heading,jumpRules.speed,j.piste?surface:elevation);
   assert.ok(f&&f.air===j.air&&abs(f.clear-j.clear)<1e-9&&abs(f.drop-j.drop)<1e-9);
   // Faster riders fly further, slow ones hardly leave the snow.
   const fast=flight(j.east,j.north,j.heading,jumpRules.speed*1.4,j.piste?surface:elevation);
   const slow=flight(j.east,j.north,j.heading,6,j.piste?surface:elevation);
   assert.ok(fast&&fast.air>=j.air);
   assert.ok(!slow||slow.air<j.air);
 }
 // Flat ground and a steady slope give no flight.
 assert.equal(flight(600,2600,0),null);
 assert.equal(flight(1500,1200,1),null);
});

test('off-piste heights are the source elevation data, at and around every jump',()=>{
 let checked=0;
 for(const j of jumps){
   for(let d=-40;d<=60;d+=4)for(const side of [-8,0,8]){
     const e=j.east+sin(j.heading)*d+cos(j.heading)*side,n=j.north+cos(j.heading)*d-sin(j.heading)*side;
     const hit=nearestPiste(e,n);
     if(hit&&abs(hit.x)<=hit.piste.halfWidth+7)continue;
     assert.ok(abs(open.height(...open.nearest(e,n))-elevation(e,n))<1e-9);
     checked++;
   }
 }
 assert.ok(checked>1500,'points checked: '+checked);
 // And on a grid over the whole of the data.
 for(let sy=5;sy<extent.rows-5;sy+=61)for(let sx=5;sx<extent.width-5;sx+=67){
   const [e,n]=extent.local(sx,sy),hit=nearestPiste(e,n);
   if(hit&&abs(hit.x)<=hit.piste.halfWidth+7)continue;
   assert.ok(abs(open.height(...open.nearest(e,n))-elevation(e,n))<1e-9);
 }
});

for(const [mode,share] of [['fun',.85],['realistic',.7]]){
 test('riding over a listed jump at speed gives air ('+mode+')',()=>{
   let flew=0;
   for(const j of jumps){
     const p=newRun(open,{mode}),back=45;
     open.place(p,j.east-sin(j.heading)*back,j.north-cos(j.heading)*back,j.heading,jumpRules.speed);
     for(let i=0;i<120*6&&!p.done;i++){
       simulate(open,p,{steer:clamp(angleDiff(j.heading,p.heading)*2.5,-1,1),tuck:true});
       assert.ok(Number.isFinite(p.y)&&p.air>=0);
     }
     assert.equal(p.jumps,0,'no jump of the rider\'s own');
     if(p.airtime>.3)flew++;
   }
   assert.ok(flew>=jumps.length*share,flew+' of '+jumps.length+' gave air');
 });
}

test('the rider is told about a natural jump they are heading for',()=>{
 const j=jumps.find(k=>!k.piste&&k.kind!=='roller'),p=newRun(open),back=140;
 open.place(p,j.east-sin(j.heading)*back,j.north-cos(j.heading)*back,j.heading,14);
 let at=null;
 for(let i=0;i<120*12&&!at;i++){
   simulate(open,p,{steer:clamp(angleDiff(j.heading,p.heading)*2.5,-1,1)});
   if(p.events.includes('natural'))at=hypot(p.east-j.east,p.north-j.north);
 }
 assert.ok(at&&at<=90&&at>10,'called out '+at+' m before it');
 assert.ok(naturalJumps().includes(p.called));
 assert.equal(p.events.filter(e=>e==='natural').length,1);
});

test('jumps near a point are listed nearest first',()=>{
 const j=jumps[3],near=jumpsNear(j.east+5,j.north,400);
 assert.equal(near[0],j);
 for(let i=1;i<near.length;i++)assert.ok(hypot(near[i].east-j.east-5,near[i].north-j.north)>=hypot(near[i-1].east-j.east-5,near[i-1].north-j.north));
 assert.equal(jumpsNear(extent.east,extent.north,50).length,0);
});

test('time-trial courses still have no built jumps',()=>{
 for(const t of trails){
   const c=course(t);
   assert.equal(c.bumps.length,0);
   for(let s=0;s<t.length;s+=25)assert.equal(c.lip(0,s),0);
 }
});
