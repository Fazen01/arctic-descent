import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadTerrain,elevation} from '../src/earth.js';
import {measureTrails,newRun,openCourse,simulate,stepSize,trails} from '../src/ski.js';
import {board,entrance,canBoard,dismount,queue} from '../src/boarding.js';
import {lifts,liftGeometry,liftMotion} from '../src/lifts.js';

loadTerrain(readFileSync(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const c=openCourse(trails[0]);
function start(){
 const p=newRun(c);p.exploring=true;
 c.place(p,...c.start,p.heading,5);
 return p;
}
test('slow approaches on both flanks work without a gate, passing traffic stays free',()=>{
 for(const lift of lifts)for(const side of [-1,1]){
   const q=queue(lift),angle=q.heading+side*Math.PI/2;
   const approach=d=>({east:q.east-d*Math.sin(angle),north:q.north-d*Math.cos(angle)});
   const p={...start(),...approach(7),heading:angle,speed:2.7};
   assert.ok(canBoard(p,lift));
   assert.ok(!canBoard({...p,heading:angle+Math.PI},lift));
   assert.ok(!canBoard({...p,heading:q.heading},lift));
   assert.ok(canBoard({...p,...approach(4),speed:0,heading:q.heading},lift));
   const trip=board(c,p,lift,3);
   let last=p;
   while(trip.p.onLift.phase==='approach'){
     const {east,north}=last;
     trip.step({},stepSize);last=trip.p;
     assert.ok(Math.hypot(last.east-east,last.north-north)<.075);
   }
   assert.ok(Math.hypot(last.east-q.east,last.north-q.north)<.001);
 }
});
test('snowboard edge pressure stays separate from distance to the boundary in free ride',()=>{
 for(const mode of ['fun','realistic'])for(const steer of [-1,1]){
   const p=newRun(c,{gear:'board',mode});p.exploring=true;
   c.place(p,...c.start,p.heading,12);
   assert.equal(p.edge,0);
   for(let i=0;i<100;i++){
     simulate(c,p,{steer});
     assert.ok(Math.abs(p.edge)<=1&&p.boundary>100);
   }
   assert.ok(p.edge*steer>.84);
   for(let i=0;i<95;i++)simulate(c,p,{});
   assert.ok(Math.abs(p.edge)<.06);
 }
});
test('all six boarding lanes are local, slow, continuous and return the same rider',()=>{
 for(const lift of lifts){
   const p=start(),q=entrance(lift);
   c.place(p,q.east,q.north,q.heading,2);
   assert.ok(canBoard(p,lift));
   for(const change of [{speed:10},{air:1},{crash:.1},{east:q.east+14},{exploring:false}]){
     assert.ok(!canBoard({...p,...change},lift));
   }
   assert.deepEqual(lifts.filter(l=>canBoard(p,l)),[lift]);
   const trip=board(c,p,lift,3.8),r=trip.p;
   assert.equal(r.east,p.east);assert.equal(r.north,p.north);
   const phases=new Set();
   for(let i=0;!r.done&&i<90000;i++){
     phases.add(r.onLift.phase);
     const {east,north}=r;
     trip.step({assist:true},stepSize);
     assert.ok(Math.hypot(east-r.east,north-r.north)<.075,lift.name+' movement');
     assert.ok(Number.isFinite(r.y+r.heading));
   }
   assert.deepEqual([...phases],['approach','wait','ride','unload']);
   assert.ok(r.done);
   p.score=1400;dismount(c,p,r);
   assert.equal(p.east,r.east);assert.equal(p.north,r.north);
   assert.equal(p.score,1400);assert.ok(!p.done&&p.exploring);
   assert.ok(Math.hypot(p.east-queue(lift).east,p.north-queue(lift).north)>300);
   simulate(c,p,{steer:1});assert.ok(!p.done);
 }
});
test('uphill chairs clear the snow throughout each span',()=>{
 for(const l of lifts.filter(l=>!l.tow)){
   const cable=liftGeometry(l);
   for(let s=0;s<cable.total;s+=.5){
     const {x,y,z}=cable.position(1,s);
     assert.ok(z-elevation(x,y)>liftMotion.seat+.48,l.name+' at '+s);
   }
 }
});
test('braking to a halt, standing pivot and voluntary jump',()=>{
 const p=start();
 for(let i=0;i<200;i++)simulate(c,p,{brake:true});
 assert.equal(p.speed,0);const a=p.yaw;
 for(let i=0;i<60;i++)simulate(c,p,{brake:true,steer:1});
 assert.ok(Math.abs(a-p.yaw)>.5);
 simulate(c,p,{jump:true});assert.ok(p.air>0);
});
test('a tucked carve can jump straight or start a deliberate side flip',()=>{
 for(const trick of ['none','key','touch']){
   const p=start(),input={tuck:true,steer:1};
   for(let i=0;i<30;i++)simulate(c,p,input);
   simulate(c,p,{...input,hold:true,jump:true});
   for(let i=0;i<45;i++){
     simulate(c,p,{...input,hold:true,steer:trick==='touch'&&i===9?0:1,side:trick==='key'&&i===10?-1:0});
   }
   assert.equal(p.pitch,0);
   if(trick==='none')assert.equal(p.roll,0);
   else assert.ok(p.roll*(trick==='key'?-1:1)>1);
 }
});
test('early rotations land, late rotations tumble and recover without a menu',()=>{
 for(const key of ['side','flip']){
   for(const late of [false,true]){
     const p=start();
     simulate(c,p,{jump:true});
     for(let i=0;i<260&&!p.trick;i++)simulate(c,p,{[key]:i===(late?94:9)?1:0});
     assert.equal(p.trick?.crashed,late);
     if(!late){assert.ok(p.score>0);continue}
     assert.ok(p.wreck.body);
     for(let i=0;i<145;i++){
       simulate(c,p,{});
       for(const a of p.wreck.body.points){
         assert.ok(a.pos.y>=a.floor-1e-6&&a.pos.length()<4);
       }
     }
     for(let i=0;i<240;i++)simulate(c,p,{});
     assert.ok(!p.done&&!p.down&&!p.crash);
   }
 }
});
