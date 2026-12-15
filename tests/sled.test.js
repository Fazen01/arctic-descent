import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,edgeDistance,angleDiff} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun} from '../src/ski.js';
import {surface} from '../src/offpiste.js';
import {mount} from '../src/vehicles.js';
import {sled,newSled,stepSled,tipping} from '../src/sled.js';
import {field,run} from './vehicle-helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const modes=['fun','realistic'];
const lean={tuck:true,steer:0},sit={steer:0},stop={brake:true,steer:0};
const deg=a=>Math.tan(a*Math.PI/180);
// A sled on a made-up field, pointing along s. `down` is the fall per metre along s.
const hill=(down,o)=>field((x,s)=>500-s*down,o);
const onField=(c,mode,speed=0,rocket=false)=>{const p=mount(c,newRun(c,{mode,rocket}),sled);p.vehicle.v=p.speed=speed;return p};
const kmh=v=>v*3.6;
// Steers a sled down the piste an open course was made for: toward a point ahead on its middle line.
function pilot(c,p){
 const g=c.guide,q=g.nearest(p.east,p.north),s=q?q[1]:0;
 const [te,tn]=g.xy(0,Math.min(c.trail.length+20,s+12+p.speed*1.2));
 const turn=angleDiff(Math.atan2(te-p.east,tn-p.north),p.heading),brake=Math.abs(turn)>.5&&p.speed>9;
 return {steer:Math.max(-1,Math.min(1,turn*2.2)),tuck:!brake,brake};
}

test('a sled ride starts at the top of the chosen piste with a push-off, on the real ground',()=>{
 for(const t of trails){
   const c=openCourse(t),p=newSled(c);
   assert.equal(p.vehicle.kind,'sled');
   assert.ok(Math.hypot(p.east-c.start[0],p.north-c.start[1])<1e-6,t.name);
   assert.ok(Math.abs(p.y-surface(p.east,p.north))<1e-9);
   assert.ok(p.speed>1&&p.speed<6,'pushed off at '+p.speed);
   assert.ok(!p.done);
 }
});
test('no engine: on level snow it coasts to a stop, and the rider can push it along at a walk',()=>{
 for(const mode of modes){
   const c=hill(0),p=onField(c,mode,8);
   run(stepSled,c,p,sit,40);
   assert.equal(p.speed,0,mode+' stops by itself');
   const rest=p.s;
   run(stepSled,c,p,sit,3);
   assert.equal(p.s,rest,'and stays there');
   // Tuck pushes off with the feet, up to a walk and no faster.
   run(stepSled,c,p,lean,6);
   const k=sled[mode];
   assert.ok(p.vehicle.walking&&p.speed>k.walk*.7&&p.speed<=k.walk+.05,mode+' walks at '+p.speed);
   // In deep snow too.
   const d=hill(0,{powder:1}),q=onField(d,mode);
   run(stepSled,d,q,lean,6);
   assert.ok(q.speed>k.walk*.4&&q.speed<p.speed&&q.s>3,mode+' trudges through deep snow, '+q.speed);
   // And up a 15 degree slope, but not up a wall of 45 degrees.
   const up=hill(-deg(15)),r=onField(up,mode);
   run(stepSled,up,r,lean,6);
   assert.ok(r.s>3&&r.y>500.8,mode+' walks uphill, s='+r.s);
   const wall=hill(-1),w=onField(wall,mode);
   run(stepSled,wall,w,lean,6);
   assert.ok(w.s<.5,mode+' cannot walk up 45 degrees');
 }
});
test('gravity moves it: faster on a steeper slope, faster leaning forward, slower in deep snow, never over its limit',()=>{
 for(const mode of modes){
   const top=(down,input,o)=>{const c=hill(down,o),p=onField(c,mode,3);run(stepSled,c,p,input,60);return p.speed};
   const gentle=top(deg(8),sit),steep=top(deg(16),sit),tucked=top(deg(8),lean),deep=top(deg(8),sit,{powder:1});
   assert.ok(gentle>6,mode+' runs on 8 degrees at '+kmh(gentle)+' km/h');
   assert.ok(steep>gentle+2,mode+' steeper is faster');
   assert.ok(tucked>gentle+.8,mode+' leaning forward is faster: '+kmh(tucked)+' against '+kmh(gentle));
   assert.ok(deep<gentle-2,mode+' deep snow is slower: '+kmh(deep));
   assert.ok(top(deg(40),lean)<=sled[mode].max+1e-9);
 }
 // A sled is slower than the speeds skiers reach: under 80 km/h in Realistic, about 100 in Fun.
 assert.ok(kmh(sled.realistic.max)<80&&kmh(sled.fun.max)<=101&&sled.fun.max>sled.realistic.max);
});
test('the brakes stop it on a slope and hold it there; facing uphill it never rolls back',()=>{
 for(const mode of modes){
   const c=hill(deg(14)),p=onField(c,mode,3);
   run(stepSled,c,p,lean,12);
   const fast=p.speed,from=p.s;
   assert.ok(fast>8);
   run(stepSled,c,p,stop,14);
   assert.equal(p.speed,0,mode+' brakes to a stop');
   assert.ok(p.s-from<fast*fast/2,'in '+(p.s-from)+' m');
   const here=p.s;
   run(stepSled,c,p,stop,3);
   assert.equal(p.s,here);
   // Let go and it runs again.
   run(stepSled,c,p,sit,4);
   assert.ok(p.speed>2);
   // Pointing up the slope it comes to rest and stays, and the rider turns it round on the spot.
   const up=hill(-deg(14)),q=onField(up,mode,5);
   run(stepSled,up,q,sit,6);
   assert.equal(q.speed,0);assert.ok(q.vehicle.v>=0);
   const rest=q.s;
   run(stepSled,up,q,sit,3);
   assert.equal(q.s,rest,mode+' does not roll back');
   run(stepSled,up,q,q=>({steer:Math.abs(angleDiff(q.yaw,Math.PI))>.25?1:0}),4);
   assert.ok(Math.abs(angleDiff(q.yaw,0))>2.2,mode+' turned round, yaw '+q.yaw);
   run(stepSled,up,q,sit,5);
   assert.ok(q.speed>2&&q.s<rest,mode+' and runs down the way it came');
 }
});
test('the wheel turns it both ways, tighter when slow, and the rider leans into the turn',()=>{
 for(const mode of modes){
   const c=hill(deg(9)),p=onField(c,mode,4);
   const before=p.yaw;
   run(stepSled,c,p,{steer:1},.8);
   const first=angleDiff(p.yaw,before);
   assert.ok(first>.4,mode+' turns right, '+first);
   assert.ok(p.lean>.05&&p.turn>.5);
   assert.equal(p.line,p.yaw);
   const d=hill(deg(9)),q=onField(d,mode,sled[mode].max*.8);
   run(stepSled,d,q,{steer:-1},.8);
   const second=angleDiff(q.yaw,0);
   assert.ok(second<-.05&&Math.abs(second)<first,mode+' turns left more gently at speed, '+second);
   assert.ok(Math.abs(q.vehicle.load)<=sled[mode].grip+.01);
 }
});
test('Realistic: full lock held at speed on groomed snow tips the rider out; braking, deep snow or Fun do not',()=>{
 const hard={steer:1,tuck:true};
 const c=hill(deg(12)),p=onField(c,'realistic',15);
 let leaned=0;
 const events=run(stepSled,c,p,q=>{leaned=Math.max(leaned,tipping(q));return hard},3);
 assert.ok(events.includes('tip')&&events.includes('crash'),'tipped: '+[...new Set(events)]);
 assert.equal(p.crashes,1);
 assert.ok(leaned>.9,'the sled leans out before it goes over, '+leaned);
 // The rider gets up and can ride on.
 run(stepSled,c,p,sit,8);
 assert.equal(p.crash,0);assert.ok(!p.done);
 // A short pull on the wheel is fine.
 const d=hill(deg(12)),q=onField(d,'realistic',15);
 const short=run(stepSled,d,q,q=>({steer:q.time%1<.45?1:0,tuck:true}),4);
 assert.ok(!short.includes('tip'),'tapping the wheel does not tip it');
 // So is the same turn with the brakes on, in deep snow, or in Fun.
 for(const [name,course,mode,input] of [['brakes',hill(deg(12)),'realistic',{steer:1,brake:true}],['deep snow',hill(deg(12),{powder:1}),'realistic',hard],['Fun',hill(deg(12)),'fun',hard]]){
   const r=onField(course,mode,15),seen=run(stepSled,course,r,input,3);
   assert.ok(!seen.includes('tip')&&r.crashes===0,name+': '+[...new Set(seen)]);
 }
 assert.equal(tipping(onField(hill(0),'fun')),0);
});
test('it rides the real pistes from top to finish, on the open mountain surface all the way',()=>{
 for(const mode of modes)for(const name of ['Smygarn','Blåbärsbacken','Vargtassen','Skimastern','Fjällräven']){
   const t=trails.find(t=>t.name===name),c=openCourse(t),p=newSled(c,{mode});
   let steps=0,worst=0;
   while(!p.done&&steps++<120*400){
     stepSled(c,p,pilot(c,p));p.events.length=0;
     if(steps%9===0)worst=Math.max(worst,Math.abs(p.y-p.air-surface(p.east,p.north)));
   }
   assert.ok(p.done&&p.where?.kind==='finish',mode+' '+name+' reached '+JSON.stringify(p.where)+' after '+p.time+' s');
   assert.equal(worst,0,'on the surface at every step');
   assert.ok(p.dist>t.length*.8&&p.top<=sled[mode].max+1e-9);
   assert.ok(p.time>t.length/sled[mode].max,'no faster than its top speed allows');
 }
});
test('off the pistes the ground under the sled is the source elevation, and the edge of the data ends the ride',()=>{
 // Down the north-east face of Nordalsfjäll, away from every groomed piste.
 const c=openCourse(trails[0]),p=newSled(c,{},{east:-1500,north:-1450,heading:.6});
 for(let i=0;i<120*25&&!p.done;i++){
   stepSled(c,p,{tuck:true,steer:.3*Math.sin(i/300)});
   if(i%5===0&&p.air===0&&c.powder(p.x,p.s)===1)assert.equal(p.y,elevation(p.east,p.north));
 }
 assert.ok(p.dist>60,'it moved '+p.dist+' m');
 // Heading out of the map from Katterjåkk: the ride ends at the edge, as it does on skis.
 let east=1250;
 while(edgeDistance(east,0)>80)east+=5;
 const q=newSled(c,{},{east,north:0,heading:Math.PI/2});
 const events=run(stepSled,c,q,lean,120);
 assert.ok(q.done&&q.where.kind==='edge',JSON.stringify(q.where));
 assert.ok(events.includes('finish'));
});
test('hitting a cabin at speed throws the rider off; a slow bump only stops the sled',()=>{
 for(const mode of modes){
   const hut=()=>hill(deg(8),{obstacles:[{x:0,s:90,r:5}]});
   const c=hut(),p=onField(c,mode,6);
   const events=run(stepSled,c,p,lean,12);
   assert.ok(events.includes('hit')&&events.includes('crash'),mode+': '+[...new Set(events)]);
   assert.equal(p.crashes,1);
   assert.ok(Math.hypot(p.x,p.s-90)>=5,'left outside the cabin');
   const d=hill(0,{obstacles:[{x:0,s:12,r:5}]}),q=onField(d,mode);
   const slow=run(stepSled,d,q,lean,10);
   assert.ok(!slow.includes('crash'),mode+' walking into it: '+[...new Set(slow)]);
   assert.equal(q.crashes,0);
   assert.ok(Math.hypot(q.x,q.s-12)>=5+sled[mode].body-.01);
 }
});
test('it takes off where the ground drops away, and a big drop throws the rider only in Realistic',()=>{
 for(const mode of modes){
   const c=field((x,s)=>(s<60?500:494)-s*deg(10)),p=onField(c,mode,10);
   const events=run(stepSled,c,p,lean,9);
   assert.ok(p.airtime>.4&&p.airs===1,mode+' flew for '+p.airtime+' s');
   if(mode==='fun')assert.ok(events.includes('land')&&!events.includes('slam'));
   else assert.ok(events.includes('slam')&&p.crashes===1,'Realistic: '+[...new Set(events)]);
 }
});
test('the rocket pack pushes a sled too: faster while it burns, and the tank runs down',()=>{
 for(const mode of modes){
   const c=hill(0),plain=onField(c,mode);
   assert.equal(plain.rocket,null);
   run(stepSled,c,plain,{boost:true,steer:0},2);
   assert.equal(plain.speed,0,'no rocket, no thrust');
   const t=trails.find(t=>t.name==='Smygarn'),open=openCourse(t),p=newSled(open,{mode,rocket:true}),q=newSled(openCourse(t),{mode});
   assert.ok(p.rocket&&p.rocket.fuel===1&&!q.rocket);
   const d=hill(0),r=onField(d,mode,0,true);
   const events=run(stepSled,d,r,{boost:true,steer:0},1.2);
   assert.ok(events.includes('boost'),mode+': '+[...new Set(events)]);
   assert.ok(r.speed>6&&r.rocket.fuel<.7,mode+' thrust on the flat: '+kmh(r.speed)+' km/h, fuel '+r.rocket.fuel);
   // Downhill the rocket takes it past its usual top speed, and no further than the rocket allows.
   const e=hill(deg(18)),u=onField(e,mode,3,true);
   run(stepSled,e,u,lean,30);
   const usual=u.speed;
   run(stepSled,e,u,{tuck:true,boost:true,steer:0},1.5);
   assert.ok(u.speed>usual+1&&u.speed<=sled[mode].max*1.31,mode+': '+kmh(usual)+' to '+kmh(u.speed));
   // Tuck and brake together fire it on a touch screen, without braking.
   const f=hill(0),w=onField(f,mode,0,true);
   run(stepSled,f,w,{tuck:true,brake:true,steer:0},1);
   assert.ok(w.speed>4&&w.vehicle.brake<.01);
 }
});
