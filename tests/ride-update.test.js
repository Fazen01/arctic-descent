import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {loadTerrain,katterTow,angleDiff} from '../src/earth.js';
import {measureTrails,newRun,openCourse,simulate,stepSize,trails} from '../src/ski.js';
import {board,entrance,dismount} from '../src/boarding.js';
import {lifts,liftGeometry,skipLift,passenger,occupied} from '../src/lifts.js';
import {axes} from '../src/thumb.js';
import {glideModel,downhillForce,modes} from '../src/modes.js';
import {makeRider} from '../src/rider.js';

loadTerrain(readFileSync(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const c=openCourse(trails[0]);
const ride=(gear='ski')=>{
 const p=newRun(c,{mode:'realistic',gear});
 p.exploring=true;c.place(p,...c.start,p.heading,15);
 return p;
};

test('both kinds of lift have two guests per five handles, even across negative serials',()=>{
 for(const lift of lifts)for(let i=-20;i<=20;i+=5){
   const guests=Array.from({length:5},(_,k)=>occupied(lift,i+k));
   assert.equal(guests.filter(Boolean).length,2);
 }
});

test('the Katterjåkk lift clears the wheel to the left and passengers continue to Smygarn',()=>{
 const lift=lifts.find(l=>l.id===katterTow),geo=liftGeometry(lift),p=ride();
 const e=entrance(lift);c.place(p,e.east,e.north,e.heading,2);
 const trip=board(c,p,lift,3),r=trip.p;
 for(let i=0;i<1200&&r.onLift.phase==='approach';i++)trip.step({},stepSize);
 skipLift(r);
 for(let i=0;i<1200&&!r.done;i++)trip.step({assist:true},stepSize);
 assert.ok(r.done);
 dismount(c,p,r);
 assert.ok(angleDiff(p.heading,geo.towers.at(-1).angle)<-1.2);
 const guest=d=>passenger({lift,geo},geo.total+d,'ski').onLift;
 const exit=guest(11);
 assert.ok(Math.hypot(exit.east-p.east,exit.north-p.north)<.1);
 let prev=guest(0);
 for(let j=1;j<=420;j++){
   const next=guest(j/10);
   assert.ok(Math.hypot(next.east-prev.east,next.north-prev.north)<.38);
   prev=next;
 }
 assert.ok(Math.hypot(prev.east-c.start[0],prev.north-c.start[1])<30);
});

test('the thumb dead zone is neutral and speed and edging can be combined',()=>{
 const rest=axes(.08,-.03);
 assert.ok(!rest.steer&&!rest.tuck&&!rest.brake);
 const a=axes(.65,-.95),b=axes(-.65,.95);
 assert.ok(a.steer>.5&&a.steer<1&&a.steer===-b.steer);
 assert.equal(a.tuck,1);assert.equal(b.brake,1);
 assert.ok(!a.brake&&!b.tuck);
});

test('net acceleration at terminal speed on a packed 20% grade and response to tuck and powder',()=>{
 const {mass,density,standingArea,packed}=glideModel;
 const v=Math.sqrt(9.81*(.2-packed)/Math.hypot(1,.2)*2*mass/(density*standingArea));
 const p={turn:0,brake:0,steep:.2,speed:v,tuck:0,skid:0};
 const force=off=>downhillForce(p,modes.realistic,.2,off);
 assert.ok(Math.abs(force(0))<1e-6);
 assert.ok(force(1)<0);
 p.tuck=1;assert.ok(force(0)>0);
});

test('releasing a carve rolls off the pressure and keeps the new heading',()=>{
 for(const dir of [-1,1]){
   const p=ride(),start=p.yaw;
   for(let i=0;i<60;i++)simulate(c,p,{steer:dir});
   const mid=p.yaw;
   for(let i=0;i<60;i++)simulate(c,p,{});
   assert.ok(angleDiff(mid,start)*dir>.28);
   assert.ok(Math.abs(angleDiff(p.yaw,mid))<.17);
   assert.ok(Math.abs(p.turn)<.01);
   for(let i=0;i<60;i++)simulate(c,p,{steer:-dir});
   assert.ok(angleDiff(mid,p.yaw)*dir>.16);
 }
});

test('on a traverse, each boot keeps its cuff attached and its running edge on the snow',()=>{
 const model=makeRider(new T.Scene());
 const ground=(e,n)=>.26*e-.31*n;
 const course={xy:(x,s)=>[x,s],bearing:()=>0,height:ground};
 for(const dir of [-1,1]){
   const q={...ride(),time:1,x:0,s:0,y:0,yaw:dir*.57,lean:dir*.9,turn:dir,speed:14,carve:1};
   model.update(q,course,ground);model.root.updateMatrixWorld(true);
   for(const {ski,calf} of model.parts.limbs){
     assert.ok(calf.position.distanceTo(new T.Vector3(0,.202,-.032).applyQuaternion(ski.quaternion).add(ski.position))<.001);
     for(const [z,w] of [[.69,.066],[0,.054],[-.75,.069]]){
       const gap=Math.min(...[-w,w].map(x=>{
         const a=new T.Vector3(x,0,z).applyMatrix4(ski.matrixWorld);
         return a.y-ground(a.x,-a.z);
       }));
       assert.ok(gap>=-.01&&gap<.055,String(gap));
     }
   }
 }
});

test('an upright 20 m drop costs speed and compresses the legs without forcing a crash',()=>{
 for(const gear of ['ski','board']){
   const p=ride(gear);
   Object.assign(p,{air:20,lift:20.18,y:p.ground+20,vy:0,flight:0,launch:1});
   for(let i=0;i<600&&p.air;i++)simulate(c,p,{});
   assert.ok(p.events.includes('heavy')&&p.events.includes('land'));
   assert.ok(!p.crash&&p.speed<15&&p.jump.height>19);
   const atContact=p.spring;
   for(let i=0;i<10;i++)simulate(c,p,{});
   assert.ok(p.spring>atContact+.5);
   for(let i=0;i<100;i++)simulate(c,p,{});
   assert.ok(p.spring<.01);
 }
});

test('a held free jump has a little more lift, an early flip lands and a late one falls',()=>{
 function jump(hold,when){
   const p=ride();
   for(let i=0;i<240&&(i===0||p.air);i++)simulate(c,p,{jump:i===0,hold,flip:i===when?1:0});
   return p;
 }
 const quick=jump(false),long=jump(true),early=jump(true,7),late=jump(true,50);
 assert.ok(long.jump.height>quick.jump.height+.08);
 assert.equal(early.trick?.flips,1);assert.ok(!early.crash);
 assert.ok(late.crash&&late.wreck.body&&late.wreck.impact>0);
 for(let i=0;i<580&&late.crash;i++)simulate(c,late,{});
 assert.equal(late.crash,0);assert.equal(late.down,0);
});
