import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate} from '../src/ski.js';
import {mark} from '../src/feel.js';
import {slope} from './helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const ride=(c,mode,input={tuck:true},steps=20000,each)=>{
 const p=newRun(c,{mode}),seen=[];
 for(let i=0;i<steps&&!p.done;i++){simulate(c,p,typeof input==='function'?input(p):input);each?.(p);seen.push(...p.events);p.events.length=0}
 return Object.assign(p,{seen});
};
const calls=p=>p.seen.filter(e=>e==='close').length;

test('passing a tree narrowly at speed is a close call, with points in both modes and a push in Fun',()=>{
 for(const mode of ['fun','realistic']){
  const c=slope(s=>-.2*s),bare=slope(s=>-.2*s);
  mark(c,'tree',1.2,300,.2);   // 0.7 m of clear snow between rider and trunk
  let near=0;
  const p=ride(c,mode,{tuck:true},20000,p=>{near=Math.max(near,p.near)}),plain=ride(bare,mode);
  assert.equal(calls(p),1,mode);
  assert.equal(p.closeCalls,1);
  assert.equal(p.close.kind,'tree');assert.equal(p.close.side,1);
  assert.ok(Math.abs(p.close.gap-.7)<.01);
  assert.ok(p.close.points>0&&p.score===p.close.points);
  assert.ok(near>.5,'the tree is felt coming: '+near);
  assert.equal(calls(plain),0);assert.equal(plain.score,0);
  // Fun rewards the risk with speed. Realistic gives points only.
  if(mode==='fun')assert.ok(p.time<plain.time);else assert.equal(p.time,plain.time);
 }
});
test('a wide berth, a slow pass and a direct line at the trunk are not close calls',()=>{
 const wide=slope(s=>-.2*s);mark(wide,'tree',5,300,.2);
 assert.equal(calls(ride(wide,'fun')),0);
 const slow=slope(s=>-.2*s);mark(slow,'tree',1.2,40,.2);
 assert.equal(calls(ride(slow,'fun',{brake:true},3000)),0);
 const straight=slope(s=>-.2*s);mark(straight,'pylon',.2,300,.4);
 assert.equal(calls(ride(straight,'fun')),0);
});
test('close calls in a row build a multiplier that fades when the rider plays safe',()=>{
 const c=slope(s=>-.2*s,1500);
 for(const s of [300,340,380,1200])mark(c,'rock',-1.4,s,.3);
 const points=[],flow=[];
 const p=ride(c,'realistic',{tuck:true},40000,p=>{if(p.events.includes('close')){points.push(p.close.points);flow.push(p.flow)}});
 assert.equal(calls(p),4);
 assert.ok(points[1]>points[0]&&points[2]>points[1]);
 assert.deepEqual(flow.slice(0,3),[1.5,2,2.5]);
 assert.equal(flow[3],1.5);   // long gap: the multiplier started again
 assert.equal(p.close.side,-1);
 assert.equal(p.score,points.reduce((a,b)=>a+b));
});
test('another rider passed closely counts too',()=>{
 const c=slope(s=>-.2*s);
 c.movers=[{kind:'rider',east:-1.1,north:250,r:.3}];
 const p=ride(c,'fun',{tuck:true},20000,()=>{c.movers[0].north+=4/120});   // the other rider moves on at 4 m/s
 assert.equal(calls(p),1);assert.equal(p.close.kind,'rider');
});
test('the feel values follow the ride',()=>{
 const c=slope(s=>-.25*s,2000);
 const p=newRun(c);
 assert.equal(p.rush,0);assert.equal(p.flow,1);
 let early;
 for(let i=0;i<2400;i++){
  simulate(c,p,{tuck:true});
  if(i===120)early=p.rush;
  assert.ok(p.rush>=0&&p.rush<=1.3&&p.rumble>=0&&p.rumble<=1&&p.thrill>=0&&p.thrill<=1);
 }
 assert.ok(p.rush>.7&&p.rush>early+.4,'rush '+early+' then '+p.rush);
 assert.ok(Math.abs(p.gees)<.05);
 for(let i=0;i<40;i++)simulate(c,p,{steer:1});
 assert.ok(p.gees>.5,'a right turn loads to the right: '+p.gees);
 for(let i=0;i<200;i++)simulate(c,p,{steer:-1});
 assert.ok(p.gees<0||Math.abs(p.gees)<.3);
 // Deep snow at the side shakes the ride.
 const quiet=p.rumble;let rough=0,deep=false;
 for(let i=0;i<600;i++){simulate(c,p,{steer:p.x<36?1:0,tuck:true});rough=Math.max(rough,p.rumble);deep||=p.off}
 assert.ok(deep&&rough>quiet+.1,'rumble '+quiet+' then '+rough);
});
test('a course seeds its rocks without inventing obstacles at the finish',()=>{
 const c=course(trails[0]),p=newRun(c);
 simulate(c,p,{});
 let n=0,kinds=new Set();
 for(const list of c.hazards.values())for(const item of list){n++;kinds.add(item.kind)}
 assert.equal(n,c.rocks.length+c.huts.length);
 assert.equal(c.huts.length,0);
 assert.deepEqual([...kinds],['rock']);
 // Riding the edge of the piste past the rocks beside it earns close calls.
 const edge=ride(c,'fun',p=>({steer:Math.sign(c.span(p.s)+1.2-p.x)*.5,tuck:true}),30000);
 assert.ok(edge.done&&edge.closeCalls>0,'close calls '+edge.closeCalls);
});
