import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,route} from '../src/earth.js';
import {trails,measureTrails} from '../src/ski.js';
import {lifts,liftCourse,liftGeometry,newLiftRide,stepLift,skipLift,junction,trailEnd,liftHeights,liftMotion,liftProgress,cableSlots,passenger,engagement} from '../src/lifts.js';
import {passengerLook} from '../src/passengers.js';
import {towAt,towSpans} from '../src/terrain.js';
import {guardGeometry} from '../src/liftmodels.js';
import {barAngle,carrierGeometry} from '../src/carriers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const osm=JSON.parse(read(new URL('../assets/pistes-osm.json',import.meta.url)));
// Name, kind, mapped length and the heights of the two stations.
const reference=[
 ['Solliften','platter',475,603,687],['Katterjåkkliften','platter',1043,517,662],
 ['Nedre stolliften','chair',731,524,784],['Nordalsliften','platter',1202,602,898],
 ['Övre stolliften','chair',607,740,899],['Vinkelliften','tbar',877,681,877]
];
function ride(course,input={},limit=120*900){
 const p=newLiftRide(course,7.3),events=[];
 let steps=0;
 while(!p.done&&steps++<limit){
   stepLift(course,p,typeof input==='function'?input(p):input);
   events.push(...p.events.splice(0));
 }
 return {p,events,seconds:steps/120};
}
test('the tower wraps surround their posts, narrow under both belts and have continuous outward normals',()=>{
 for(const type of ['tow','trestle','drive','chairDrive']){
   for(let variant=0;variant<4;variant++){
     const {position:p,normal:n}=guardGeometry(type,variant).attributes;
     let waist=0,body=0,front=0;
     for(let i=0;i<p.count;i++){
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
       assert.ok(Number.isFinite(x+y+z+n.getX(i)+n.getY(i)+n.getZ(i)));
       if(Math.abs(x)<.01&&z>0&&y<1.6){
         assert.ok(n.getZ(i)>0);
         if(Math.abs(y-.4)<.03||Math.abs(y-1.235)<.03)waist=Math.max(waist,z);
         if(Math.abs(y-.815)<.04)body=Math.max(body,z);
         front++;
       }
     }
     assert.ok(waist>.24&&body>waist+.008&&front>12);
   }
 }
});

test('Nedre uses the narrow double, Övre the triple, with bars raised at each terminal',()=>{
 const [lower,upper]=['Nedre','Övre'].map(name=>lifts.find(l=>l.name.startsWith(name)));
 assert.deepEqual([lower.seats,upper.seats],[2,3]);
 const widths=[lower,upper].map(lift=>{
   const course=liftCourse(lift);
   const angle=(u,empty=false)=>barAngle(passenger(course,u,'ski',empty).onLift);
   assert.ok(angle(0)>1.5&&angle(4)>angle(6)&&angle(6)>angle(8));
   assert.equal(angle(21),0);
   assert.ok(angle(course.geo.total-1)>1.5&&angle(21,true)>1.5);
   const geo=carrierGeometry('chair',lift.seats);
   geo.computeBoundingBox();
   return geo.boundingBox.max.x-geo.boundingBox.min.x;
 });
 assert.ok(widths[1]-widths[0]>.6);
});

test('worn tracks follow the uphill carriers of every surface lift, including between pylons',()=>{
 const spans=towSpans(),out=new Float32Array(3);
 assert.equal(spans.length,lifts.filter(l=>l.tow).reduce((n,l)=>n+liftGeometry(l).n,0));
 for(const lift of lifts){
   const g=liftGeometry(lift);
   for(let i=0;i<g.n;i++){
     const r=(i+.5)*g.step,car=g.position(1,r);
     towAt(spans,car.x,car.y,out);
     if(!lift.tow){assert.equal(out[2],0);continue}
     assert.ok(Math.abs(out[0])<.05&&Math.abs(out[1]-r)<.05&&out[2]>5,lift.name+' span '+i);
     const back=g.position(-1,r);
     towAt(spans,back.x,back.y,out);
     assert.ok(Math.abs(out[0])>3.9,'the return strand has no worn lane');
   }
 }
});
test('the six real lifts are present with their mapped names, types and lengths',()=>{
 assert.equal(lifts.length,6);
 for(const [name,kind,length,bottom,top] of reference){
   const lift=lifts.find(l=>l.name===name),h=liftHeights(lift);
   assert.ok(lift,name);
   assert.equal(lift.kind,kind);assert.equal(lift.length,length);
   assert.ok(Math.abs(h.bottom-bottom)<=1&&Math.abs(h.top-top)<=1,name+' heights '+h.bottom+' '+h.top);
   assert.ok(h.top>h.bottom);
   // The line is the one in the map data, untouched.
   const source=osm.lifts.find(l=>l.name===name);
   assert.deepEqual(route([lift.id]).pts,source.points);
 }
});
test('one identity per moving carrier across towers and frame boundaries',()=>{
 for(const lift of lifts){
   const course=liftCourse(lift),clock=4.37,p=newLiftRide(course,clock),L=p.onLift;
   const rider=L.serial+3,look=passengerLook(lift,rider);
   let last=null;
   for(let i=0;i<420;i++){
     const slots=cableSlots(lift,Math.floor(i/92)*51,clock+i/10,L,170);
     assert.ok(!slots.some(s=>s.id===L.serial),'never draw a second rider on our carrier');
     const other=slots.find(s=>s.id===rider);
     assert.deepEqual(passengerLook(lift,other.id),look);
     assert.ok(Math.abs(other.u-L.u-3*L.spacing)<1e-8);
     if(last!==null)assert.ok(Math.abs(other.u-last-liftMotion.speed/10)<1e-8);
     last=other.u;
     stepLift(course,p,{assist:true},.1);
   }
 }
});

test('other skiers and boarders use the same straight push and attachment as the player',()=>{
 for(const lift of lifts){
   const course=liftCourse(lift),p=newLiftRide(course,7.23),L=p.onLift;
   let prev=L.r,between=0;
   for(let i=0;i<2400&&L.phase==='wait';i++){
     stepLift(course,p);
     const actor=passenger(course,L.u,'board').onLift;
     // Arrival time is up to the player. The guest may still be
     // skating in while the player is waiting at the stop line.
     if(actor.phase==='approach'){
       assert.ok(actor.r<=L.r&&actor.lat===0&&L.v===0&&engagement(actor)===0);
       continue;
     }
     assert.ok(Math.abs(L.r-actor.r)<1e-7&&L.lat===0);
     assert.ok(Math.abs(passenger(course,L.u,'ski').speed-L.v)<1e-7);
     assert.ok(Math.abs(L.east-actor.east)+Math.abs(L.north-actor.north)<1e-6);
     assert.equal(engagement(L),engagement(actor));
     assert.ok(L.r>=prev&&L.r-prev<=liftMotion.speed/120+.000001);
     if(engagement(L)>0&&engagement(L)<1)between++;
     prev=L.r;
   }
   assert.equal(L.phase,'ride');
   assert.ok(between>80);
 }
});
for(const [name] of reference){
 const lift=lifts.find(l=>l.name===name),course=liftCourse(lift);
 test(name+' keeps the real ground and the real line',()=>{
   const line=route([lift.id]);
   for(let s=0;s<=lift.length;s+=2){
     for(const x of [-8,0,6]){
       const [e,n]=course.xy(x,s);
       assert.equal(course.height(x,s),elevation(e,n));
     }
     // The travelling side of the cable runs 2.1 m to the right of the mapped line.
     const [e,n]=course.xy(-liftMotion.offset,s),[u,v]=line.at(s);
     assert.ok(Math.hypot(e-u,n-v)<8,'line at '+s+' m');
   }
   assert.equal(course.gates.length+course.bumps.length+course.obstacles.length,0);
 });
 test(name+' carries a rider from the bottom station to the top',()=>{
   const {p,events,seconds}=ride(course,{assist:true}),geo=course.geo,L=p.onLift;
   assert.deepEqual(events.filter(e=>e!=='fall'&&e!=='hook'),['board','unload','top']);
   assert.ok(p.done&&L.phase==='done');
   // Ride time matches the cable speed, plus the wait for a carrier.
   const expected=geo.total/liftMotion.speed;
   assert.ok(seconds>expected&&seconds<expected+25,seconds+' s for '+expected);
   const top=geo.towers.at(-1),[e,n]=[L.east,L.north];
   assert.ok(Math.hypot(e-top.x,n-top.y)<16,'ends at the top station');
   assert.ok(Math.abs(p.y-elevation(e,n))<.01,'back on the snow');
   assert.equal(liftProgress(p),1);
 });
 test(name+' rides like a '+lift.kind,()=>{
   const p=newLiftRide(course,0);
   let highest=0,furthest=0;
   for(let i=0;i<120*60;i++){
     stepLift(course,p,{});
     highest=Math.max(highest,p.onLift.clearance);
     const [e,n]=course.xy(p.x,p.s);
     furthest=Math.max(furthest,Math.abs(p.y-p.onLift.clearance-elevation(e,n)));
     assert.ok(Number.isFinite(p.y)&&Number.isFinite(p.s)&&Number.isFinite(p.x));
   }
   assert.ok(furthest<.05,'height is measured from the real ground');
   if(lift.kind==='chair'){
     assert.ok(highest>4,'a chair lifts the rider clear of the snow');
     assert.ok(p.onLift.seated&&p.air>0);
   }else{
     assert.equal(highest,0,'a drag lift keeps the skis on the snow');
     assert.equal(p.air,0);
     assert.ok(Math.abs(p.speed-liftMotion.speed)<.4,'towed at cable speed');
   }
 });
}
test('steering out of the track drops a drag-lift rider, who catches the next bar',()=>{
 const course=liftCourse(lifts.find(l=>l.name==='Nordalsliften'));
 const p=newLiftRide(course,0),events=[];
 let fellAt=0;
 for(let i=0;i<120*40;i++){
   stepLift(course,p,{steer:p.onLift.falls?0:1});
   for(const e of p.events.splice(0)){events.push(e);if(e==='fall')fellAt=p.onLift.r}
 }
 assert.deepEqual(events,['board','fall','hook']);
 assert.ok(p.onLift.r>fellAt+20,'carried on up the line after the fall');
 // A chair cannot be fallen from.
 const chair=liftCourse(lifts.find(l=>l.name==='Övre stolliften')),q=newLiftRide(chair,0);
 for(let i=0;i<120*40;i++)stepLift(chair,q,{steer:1});
 assert.equal(q.onLift.falls,0);assert.ok(q.onLift.look>.9);
});
test('skipping goes straight to the top station',()=>{
 const course=liftCourse(lifts[2]),p=newLiftRide(course,0);
 for(let i=0;i<300;i++)stepLift(course,p,{});
 skipLift(p);
 let steps=0;
 while(!p.done&&steps++<120*20)stepLift(course,p,{});
 assert.ok(p.done&&steps<120*12);
});
test('runs and lifts connect where they really meet',()=>{
 const names=j=>({runs:j.runs.map(o=>o.trail.name),lifts:j.lifts.map(o=>o.lift.name)});
 const end=name=>names(junction(trailEnd(trails.find(t=>t.name===name)),trails));
 assert.deepEqual(end('Smygarn').lifts,['Katterjåkkliften']);
 assert.deepEqual(end('Apelsinklyftan').lifts,['Nedre stolliften']);
 assert.deepEqual(end('Skimastern').lifts,['Nedre stolliften']);
 assert.deepEqual(end('Gränsleden 1 + 2').runs,['Skimastern']);
 assert.ok(end('Vargtassen').lifts.includes('Nordalsliften'));
 const top=name=>{const lift=lifts.find(l=>l.name===name);return names(junction(lift.top,trails,lift))};
 assert.ok(top('Övre stolliften').runs.includes('Gränsleden 1 + 2'));
 assert.ok(top('Nordalsliften').runs.includes('Vargtassen')&&top('Nordalsliften').runs.includes('Blåbärsbacken'));
 assert.ok(top('Katterjåkkliften').runs.includes('Smygarn'));
 assert.deepEqual(top('Nedre stolliften').lifts,['Övre stolliften']);
 // Nothing is offered uphill of where the rider stands.
 for(const lift of lifts)for(const o of junction(lift.top,trails,lift).runs)assert.ok(o.height<=liftHeights(lift).top+8);
});
test('towers stand on the real ground with low terminals at both stations',()=>{
 for(const lift of lifts){
   const {towers,total,step,n}=liftGeometry(lift);
   const bottom=lift.id===34386598?0:liftMotion.inset;
   assert.ok(Math.abs(total-(lift.length-bottom-liftMotion.inset))<1e-6&&Math.abs(step*n-total)<1e-6);
   assert.deepEqual([towers[0].x,towers[0].y],lift.line.at(bottom));
   for(const t of towers){
     assert.equal(t.ground,elevation(t.x,t.y));
     assert.ok(t.station?t.h-t.ground<4:t.h-t.ground>6);
   }
   assert.ok(towers[0].station&&towers.at(-1).station);
 }
});
