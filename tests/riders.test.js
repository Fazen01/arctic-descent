import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate} from '../src/ski.js';
import {createTraffic,collide} from '../src/riders.js';
import {feel} from '../src/feel.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const seconds=n=>n*120;
for(const mode of ['fun','realistic']){
 test('other riders stay on every real piste in '+mode+' physics',()=>{
   for(const t of trails){
     const c=course(t,true),traffic=createTraffic(c,{mode});
     assert.equal(traffic.riders.length,7);
     for(let i=0;i<seconds(70);i++){
       traffic.step(null);
       if(i%6)continue;
       for(const r of traffic.riders){
         const q=r.q;
         assert.ok(Number.isFinite(q.s)&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.speed),t.name);
         // On the groomed piste, between its edges, and on its surface.
         assert.ok(Math.abs(q.x)<traffic.lane.span(q.s)+3,t.name+' rider off the piste at '+q.s.toFixed(0)+' m');
         assert.ok(Math.abs(q.y-q.air-traffic.lane.height(q.x,q.s))<.01);
         // Nobody is thrown into the sky: at a skier's pace the real pistes give very little air.
         assert.ok(q.air<2.5,t.name+': a rider is '+q.air.toFixed(1)+' m up at '+q.s.toFixed(0)+' m, '+(i/120).toFixed(1)+' s in');
         const [east,north]=traffic.lane.xy(q.x,q.s);
         assert.ok(Math.abs(r.mover.east-east)<1e-9&&Math.abs(r.mover.north-north)<1e-9);
       }
     }
     // They ride at a skier's pace, not a racer's.
     const speeds=traffic.riders.map(r=>r.q.speed);
     assert.ok(Math.max(...speeds)<25&&speeds.filter(v=>v>4).length>=5,t.name+' speeds '+speeds.map(v=>v.toFixed(1)));
   }
 });
}
test('the piste course of the riders has the real line and no gates of its own',()=>{
 const c=course(trails[0]),traffic=createTraffic(c,{trial:true});
 assert.equal(traffic.riders.length,2);
 assert.equal(traffic.lane.gates.length,0);
 assert.equal(c.gates.length,trails[0].n,'the player keeps the gates');
 for(let s=0;s<trails[0].length;s+=10){
   assert.deepEqual(traffic.lane.xy(3,s),c.xy(3,s));
   assert.equal(traffic.lane.height(3,s),c.height(3,s));
 }
 // In a time trial they keep to the outer part of the piste.
 for(let i=0;i<seconds(40);i++){
   traffic.step(null);
   if(i%30===0)for(const r of traffic.riders)assert.ok(Math.abs(r.q.x)>traffic.lane.span(r.q.s)*.4,'rider at '+r.q.x.toFixed(1));
 }
});
test('running into another rider makes both crash',()=>{
 const c=course(trails[0],true),traffic=createTraffic(c),p=newRun(c);
 const target=traffic.riders[0];
 // Ride the player straight into the back of the first rider.
 p.s=target.q.s-.3;p.x=target.q.x;p.y=p.ground=c.height(p.x,p.s);p.speed=20;
 const before=target.q.speed;
 const [east,north]=c.xy(p.x,p.s);
 const hit=traffic.step({east,north,y:p.y,speed:p.speed,state:p});
 assert.equal(hit,target);
 assert.ok(p.crash>1&&target.q.crash>1,'both are down');
 assert.ok(p.speed<10&&target.q.speed<=before);
 assert.deepEqual(p.events.filter(e=>e==='collide'),['collide']);
 // Lying in a heap does not count as a second collision.
 for(let i=0;i<60;i++){
   simulate(c,p,{});
   const [e,n]=c.xy(p.x,p.s);
   assert.equal(traffic.step({east:e,north:n,y:p.y,speed:p.speed,state:p}),null);
 }
 assert.equal(p.events.filter(e=>e==='collide').length,1);
 // Both get back up and ride on.
 for(let i=0;i<seconds(6);i++){
   simulate(c,p,{});
   const [e,n]=c.xy(p.x,p.s);
   traffic.step({east:e,north:n,y:p.y,speed:p.speed,state:p});
 }
 assert.equal(p.crash,0);assert.ok(p.speed>5);
});
test('a rider high in the air above another does not collide',()=>{
 const c=course(trails[0],true),traffic=createTraffic(c),r=traffic.riders[0];
 const hit=traffic.step({east:r.east,north:r.north,y:r.y+3,speed:15,state:newRun(c)});
 assert.equal(hit,null);
});
test('riders left far behind reappear ahead, and stop appearing near the finish',()=>{
 const c=course(trails[0],true),traffic=createTraffic(c),L=trails[0].length;
 const at=s=>{const [east,north]=c.xy(0,s);return {east,north,y:c.height(0,s),speed:20,state:null}};
 const first=traffic.riders[0],start=first.q.s;
 traffic.step(at(start+200));
 assert.ok(first.q.s>start+350,'moved ahead of the player');
 assert.ok(!first.parked);
 traffic.step(at(L-60));
 assert.ok(traffic.riders.every(r=>r.parked||r.q.s>L-200));
 assert.ok(traffic.riders.some(r=>r.parked));
});
test('riders give the player close calls through c.movers',()=>{
 const c=course(trails[0],true),traffic=createTraffic(c),p=newRun(c);
 c.movers=traffic.movers;
 const r=traffic.riders[0];
 // Pass 1 m beside a rider at speed.
 p.x=r.q.x+1;p.speed=22;
 for(p.s=r.q.s-12;p.s<r.q.s+6;p.s+=22/120){p.time+=1/120;feel(c,p,1/120)}
 assert.equal(p.closeCalls,1);
 assert.equal(p.close.kind,'rider');
});
test('traffic is the same every time for the same piste',()=>{
 const run=()=>{
   const traffic=createTraffic(course(trails[2],true));
   for(let i=0;i<seconds(20);i++)traffic.step(null);
   return traffic.riders.map(r=>[r.q.s,r.q.x,r.kind,r.coat]);
 };
 assert.deepEqual(run(),run());
});
test('collide knocks both riders and turns them apart',()=>{
 const c=course(trails[0],true),a=newRun(c),b=newRun(c,{mode:'realistic'});
 a.speed=b.speed=18;
 collide(a,b,1);
 assert.ok(a.crash>0&&b.crash>0&&a.speed<18&&b.speed<18);
 assert.ok(a.turn>0&&b.turn<0);
});
test('riders to watch from a lift come down the pistes beside it, on the ground that is drawn there',async()=>{
 const {lifts,pistesBeside}=await import('../src/lifts.js');
 const {createBystanders}=await import('../src/riders.js');
 const {elevation}=await import('../src/earth.js');
 for(const lift of lifts){
   const beside=pistesBeside(lift,trails);
   assert.ok(beside.length>=1&&beside.length<=2,lift.name+' has '+beside.length+' pistes beside it');
   assert.ok(beside.every(t=>!t.legs));
   const watchers=createBystanders(beside,{ground:elevation,count:3});
   assert.equal(watchers.riders.length,beside.length*3);
   const from=watchers.riders.map(r=>r.q.s);
   for(let i=0;i<seconds(25);i++){
     watchers.step();
     if(i%10)continue;
     for(const r of watchers.riders){
       const q=r.q;
       assert.ok(Number.isFinite(q.s)&&Number.isFinite(q.x)&&Number.isFinite(q.y),lift.name);
       // On the source elevation, which is what a lift ride draws, and inside the piste.
       assert.ok(Math.abs(q.y-q.air-elevation(...r.lane.xy(q.x,q.s)))<1e-6,lift.name+': a rider is off the ground');
       assert.ok(q.air<2.5,lift.name+': a rider is '+q.air.toFixed(1)+' m up');
       assert.ok(Math.abs(q.x)<=r.lane.span(q.s)+12);
       assert.deepEqual([r.east,r.north],r.lane.xy(q.x,q.s));
     }
   }
   assert.ok(watchers.riders.some((r,i)=>Math.abs(r.q.s-from[i])>60),lift.name+': they ride');
 }
 // The pistes named are the ones that really run along the lift line.
 const names=name=>pistesBeside(lifts.find(l=>l.name===name),trails,5).map(t=>t.name);
 assert.ok(names('Vinkelliften').includes('Lämmeln'));
 assert.ok(names('Solliften').includes('Ripan')&&names('Solliften').includes('Fjällräven'));
 assert.ok(names('Nedre stolliften').includes('Skimastern'));
 assert.ok(!names('Vinkelliften').includes('Smygarn'));
});
test('on the open mountain the pistes beside the starting piste have riders too, and the player can run into them',async()=>{
 const {pistesBeside}=await import('../src/lifts.js');
 const {withNeighbours}=await import('../src/riders.js');
 const {openCourse}=await import('../src/ski.js');
 const {surface}=await import('../src/offpiste.js');
 for(const mode of ['fun','realistic'])for(const name of ['Blåbärsbacken','Ripan','Katterjåkk']){
   const t=trails.find(t=>t.name===name),c=openCourse(t),beside=pistesBeside(t,trails);
   assert.ok(beside.length>=1&&!beside.includes(t),name+' has neighbours');
   // A full descent is not beside the pistes it is made of.
   if(t.legs)for(const i of t.legs)assert.ok(!beside.includes(trails[i]),name);
   const main=createTraffic(c,{mode}),traffic=withNeighbours(main,beside,{mode,ground:surface,count:3});
   assert.equal(traffic.riders.length,7+beside.length*3);
   assert.equal(traffic.movers.length,traffic.riders.length);
   assert.equal(traffic.lane,main.lane);
   const extra=traffic.riders.filter(r=>r.lane);
   assert.equal(extra.length,beside.length*3);
   for(let i=0;i<seconds(20);i++){
     traffic.step(null);
     if(i%8)continue;
     for(const r of extra){
       const q=r.q,[east,north]=r.lane.xy(q.x,q.s);
       assert.ok(Math.abs(q.y-q.air-surface(east,north))<1e-6,name+': a neighbour is off the open mountain surface');
       assert.ok(q.air<2.5&&Math.abs(q.x)<r.lane.span(q.s)+3);
       assert.ok(r.mover.east===east&&r.mover.north===north);
     }
   }
   // The player, standing where a rider on the next piste is, collides with it.
   const r=extra[0],p=newRun(c,{mode});
   c.place(p,r.east,r.north,0,8);
   const hit=traffic.step({east:r.east,north:r.north,y:r.q.y,speed:8,state:p});
   assert.equal(hit,r,name+' '+mode);
   assert.ok(p.crash>0&&r.q.crash>0);
 }
});
