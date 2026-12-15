// The riding features on the open mountain (off-piste Free ski): crashes, the snowboard,
// the rocket, tricks and carving all have to work where the rider's heading is free.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,angleDiff} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun,simulate} from '../src/ski.js';
import {crash} from '../src/crash.js';
import {mark} from '../src/feel.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,PI}=Math;
const finite=p=>['s','x','y','speed','yaw','turn','lean','pitch','roll','down','stance','edge','carve','rush','gees'].every(k=>Number.isFinite(p[k]));
function ride(c,p,input,steps,each){
 const seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return seen;
}
const weave=p=>({steer:Math.floor(p.time/1.1)%2?.8:-.8});

for(const mode of ['fun','realistic'])for(const gear of ['ski','board']){
 test('a whole open run with every riding feature in use stays sound ('+mode+', '+gear+')',()=>{
  for(const t of [trails[0],trails[3]]){
   const c=openCourse(t),p=newRun(c,{mode,gear,rocket:true});
   assert.equal(p.gear,gear);assert.ok(p.rocket);
   let worst=null,fakie=0;
   const seen=ride(c,p,(q,i)=>({...weave(q),tuck:i%900<500,boost:i%1300>1100,jump:i%700===0,swap:i%500===250,side:i%700<60?1:0}),120*90,q=>{
    if(!worst&&!finite(q))worst={...q,record:null,events:null};
    if(q.switch)fakie++;
   });
   assert.equal(worst,null,'a value went wrong');
   assert.ok(p.dist>300,t.name+' covered '+p.dist);
   assert.ok(seen.includes('boost'));
   if(gear==='board')assert.ok(fakie>60,'the board was ridden switch for a while');
   else{assert.equal(p.stance,0);assert.equal(fakie,0)}
  }
 });
}
test('a crash on the open mountain: down, sliding the way they were going, then up facing that way',()=>{
 for(const mode of ['fun','realistic']){
  const c=openCourse(trails[0]),p=newRun(c,{mode});
  ride(c,p,{steer:.6,tuck:true},360);
  const heading=p.heading,before=p.speed;
  assert.equal(crash(p,'hit',{side:1}),true);
  let most=0,turned=0;
  const seen=ride(c,p,{steer:-1,jump:true},120*6,q=>{
   most=Math.max(most,q.down);
   if(q.crash>.5)turned=Math.max(turned,abs(angleDiff(q.heading,heading)));
  });
  assert.ok(most>.99&&seen.includes('up'),mode);
  assert.ok(turned<.15,mode+': a rider who is down does not steer, turned '+turned);
  assert.equal(p.crash,0);assert.equal(p.down,0);
  assert.ok(Number.isFinite(p.line)&&p.speed>0&&p.speed<before+15);
 }
});
test('a tree on the open mountain stops a rider who runs into it',()=>{
 const c=openCourse(trails[0]),p=newRun(c);
 ride(c,p,{tuck:true},240);
 // Plant a trunk two metres ahead on the rider's own line.
 const h=p.heading;
 mark(c,'tree',p.east+Math.sin(h)*2.5,p.north+Math.cos(h)*2.5,.18);
 const seen=ride(c,p,{tuck:true},90);
 assert.deepEqual(seen.filter(e=>e==='crash'||e==='hit'),['crash','hit']);
 assert.equal(p.wreck.what,'tree');
 const rest=ride(c,p,{},120*5);
 assert.ok(rest.includes('up'));
});
test('the snowboard rides switch on the open mountain and the rocket climbs',()=>{
 const c=openCourse(trails[0]),p=newRun(c,{gear:'board',rocket:true});
 ride(c,p,{},240);
 const seen=ride(c,p,(q,i)=>({swap:i===0}),80);
 assert.ok(seen.includes('switch'));assert.equal(p.switch,true);
 assert.ok(abs(p.stance-PI)<1e-9);
 // Turn round and fire the rocket up the hill the rider just came down.
 const up=p.heading+PI,y=p.y;
 ride(c,p,q=>({steer:Math.max(-1,Math.min(1,angleDiff(up,q.heading)*2.5)),boost:abs(angleDiff(up,q.heading))<.5}),120*6);
 assert.ok(p.rocket.used>.5,'the rocket fired');
 assert.ok(Number.isFinite(p.speed)&&Number.isFinite(p.y));
});
test('no made-up rock or cabin stands on another groomed piste',async()=>{
 const {nearestPiste}=await import('../src/earth.js'),{course}=await import('../src/ski.js');
 let kept=0;
 for(const t of trails){
  const c=course(t),open=openCourse(t);
  for(const o of c.obstacles){
   const [east,north]=c.xy(o.x,o.s),hit=nearestPiste(east,north);
   kept++;
   if(hit&&!t.ways.includes(hit.piste.id))assert.ok(Math.abs(hit.x)>=hit.piste.halfWidth+o.r,t.name+': a rock '+Math.abs(hit.x).toFixed(1)+' m from the middle of '+hit.piste.name);
   // On its own piste it stays beside the groomed snow, as before.
   assert.ok(Math.abs(o.x)>c.span(o.s));
  }
  assert.equal(open.obstacles?.length??0,(open.rocks?.length??0)+(open.huts?.length??0));
 }
 assert.ok(kept>trails.length*40,'the pistes still have their rocks: '+kept);
});
test('a rider left alone on the open mountain is not knocked down again and again by the same rocks',()=>{
 // From the top of Gränsleden a rider who never steers is thrown into a gap between two
 // rocks at about 800 m. They must get up, work round them and carry on.
 const c=openCourse(trails[3]),p=newRun(c,{mode:'realistic'});
 ride(c,p,{tuck:true},120*150);
 assert.ok(p.crashes<=5,'crashes: '+p.crashes);
 assert.ok(p.done||p.dist>1400,'the run went on, to '+Math.round(p.dist)+' m');
});
// Cabins and boulders from the scenery are solid on the open mountain, like the course's own rocks.
const hypot=Math.hypot;
function before(c,p,kind,r,ahead){
 // Plant it on the rider's own line, `ahead` metres from its near side.
 const h=p.heading,east=p.east+Math.sin(h)*(ahead+r),north=p.north+Math.cos(h)*(ahead+r);
 mark(c,kind,east,north,r);
 return {east,north,r};
}
for(const mode of ['fun','realistic']){
 test('a cabin in the scenery is solid: at speed the rider crashes and is left outside it ('+mode+')',()=>{
  const c=openCourse(trails[0]),p=newRun(c,{mode});
  ride(c,p,{tuck:true},360);
  const hut=before(c,p,'hut',6,6);let nearest=Infinity;
  const seen=ride(c,p,{tuck:true},120*8,q=>{nearest=Math.min(nearest,hypot(q.east-hut.east,q.north-hut.north)-hut.r)});
  assert.deepEqual(seen.filter(e=>e==='crash'||e==='hit').slice(0,2),['crash','hit']);
  assert.equal(p.wreck.what,'hut');
  assert.ok(nearest>.15,'never inside it, nearest '+nearest.toFixed(2));
  assert.ok(seen.includes('up'));assert.ok(finite(p));
 });
 test('a slow rider walks round a boulder in the scenery, the way they steer ('+mode+')',()=>{
  for(const steer of [-1,0,1]){
   const c=openCourse(trails[0]),p=newRun(c,{mode});
   ride(c,p,{tuck:true},240);
   c.place(p,p.east,p.north,p.heading,1);   // nearly at a standstill
   const start=[p.east,p.north],h=p.heading,rock=before(c,p,'rock',2.2,.6);let nearest=Infinity,side=0,held=0;
   const away=q=>hypot(q.east-start[0],q.north-start[1]);
   // Until the rider is well past it, or for a quarter of a minute.
   for(let i=0;i<120*15&&away(p)<12;i++){
    // They steer for as long as they are held against it.
    const close=hypot(p.east-rock.east,p.north-rock.north)-rock.r<.5;
    simulate(c,p,{steer:close?steer:0});
    const de=p.east-rock.east,dn=p.north-rock.north;
    nearest=Math.min(nearest,hypot(de,dn)-rock.r);
    if(p.wedge&&p.time-p.wedge.last<.1){
     held++;
     // Which side of it the rider is on, to their own right or left, when it lets them go.
     side=Math.sign(de*Math.cos(h)-dn*Math.sin(h));
    }
    assert.ok(!p.events.includes('hit')&&!p.events.includes('crash'),mode+' steering '+steer+': '+p.events);
    p.events.length=0;
   }
   assert.ok(held>30,'the rider was held against it for a while: '+held);
   assert.ok(nearest>.15,'never inside it, nearest '+nearest.toFixed(2));
   assert.ok(away(p)>=12,mode+' steering '+steer+': got past it and rode on, '+away(p).toFixed(1)+' m');
   if(steer)assert.equal(side,steer,'passed on the side they steered to');
  }
 });
}
test('a small rock and a tree trunk in the scenery do not hold a slow rider',()=>{
 const c=openCourse(trails[0]),p=newRun(c,{mode:'realistic'});
 ride(c,p,{tuck:true},240);
 c.place(p,p.east,p.north,p.heading,1);
 before(c,p,'tree',.16,.5);before(c,p,'rock',.5,.9);
 const start=[p.east,p.north],away=()=>hypot(p.east-start[0],p.north-start[1]);
 for(let i=0;i<120*8&&away()<10;i++){simulate(c,p,{});assert.ok(!p.events.includes('crash'),String(p.events));p.events.length=0}
 assert.equal(p.wedge,undefined);
 assert.ok(away()>=10);
});
