import test from 'node:test';
import assert from 'node:assert/strict';
import {newRun,simulate,replayAt} from '../src/ski.js';
import {crash,stunned} from '../src/crash.js';
import {mark} from '../src/feel.js';
import {collide} from '../src/riders.js';
import {modes} from '../src/modes.js';
import {slope} from './helpers.js';

const {abs,PI,round}=Math;
const offUpright=a=>abs(a-round(a/(2*PI))*2*PI);
// Ride for a while, collecting events. each(p,i) runs after every step.
function ride(c,p,input,steps,each){
 const seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return seen;
}
const moving=(c,mode,speed=20)=>{const p=newRun(c,{mode});p.speed=speed;p.s=40;p.y=p.ground=c.height(0,40);return p};

for(const mode of ['fun','realistic']){
 test('a crash puts the rider down, then back on their feet ('+mode+')',()=>{
  const c=slope(s=>-.2*s,3000),p=moving(c,mode),f=modes[mode].fall;
  assert.equal(p.crash,0);assert.equal(p.down,0);assert.equal(p.wreck,null);
  assert.equal(crash(p,'hit'),true);
  assert.ok(p.crash>=f.time[0]&&p.crash<=f.time[1]);
  assert.ok(p.speed<20,'the knock itself costs speed');
  assert.deepEqual(p.events,['crash']);
  let lay=0,flat=0,phases=new Set();
  const seen=ride(c,p,{},1200,q=>{
   if(q.crash>0){
    phases.add(q.wreck.phase);
    if(q.down>.99){lay++;if(q.wreck.phase==='slide')flat=Math.max(flat,offUpright(q.pitch))}
   }
  });
  assert.ok(lay>30,'lies on the snow for a while');
  assert.ok(abs(flat-PI/2)<.01,'lying flat is a quarter turn from upright, got '+flat);
  assert.deepEqual([...phases],['tumble','slide','up']);
  assert.deepEqual(seen.filter(e=>e==='up'),['up']);
  assert.equal(p.crash,0);assert.equal(p.down,0);assert.equal(p.pitch,0);assert.equal(p.roll,0);
  assert.equal(p.crashes,1);assert.ok(p.wreck.over);
  assert.ok(p.speed>8,'rides on afterwards');
 });
}
test('a rider who is down has no control and cannot jump',()=>{
 const c=slope(s=>-.2*s,3000),a=moving(c,'fun'),b=moving(c,'fun');
 crash(a,'hit');crash(b,'hit');
 const steps=round((a.crash-stunned)*120)-1;
 ride(c,a,{},steps);
 ride(c,b,(p,i)=>({steer:1,tuck:true,brake:i%2===0,jump:true,hold:true,side:1,flip:1}),steps);
 for(const key of ['x','s','speed','yaw','pitch','roll','air','jumps'])assert.equal(a[key],b[key],key);
 // Control is back a moment before the rider is fully upright.
 ride(c,b,{steer:1},round(stunned*120)+30);
 assert.ok(b.x>a.x+.05);
});
test('a rider slides to a near stop, and Realistic costs more than Fun',()=>{
 const c=slope(s=>-.15*s,3000),left={};
 for(const mode of ['fun','realistic']){
  const p=moving(c,mode,24);
  crash(p,'hit');
  const total=p.crash;let lowest=99;
  ride(c,p,{},round(total*120)+2,q=>{lowest=Math.min(lowest,q.speed)});
  assert.equal(p.crash,0,mode);
  left[mode]={total,lowest};
 }
 assert.ok(left.realistic.total>left.fun.total+.5);
 assert.ok(left.realistic.lowest<2.5,'Realistic nearly stops: '+left.realistic.lowest);
 assert.ok(left.fun.lowest>3&&left.fun.lowest<9,'Fun keeps a little way: '+left.fun.lowest);
});
test('on a steep face a fallen rider keeps sliding in Realistic',()=>{
 const gentle=slope(s=>-.1*s,3000),steep=slope(s=>-.75*s,3000),end={};
 for(const [name,c] of [['gentle',gentle],['steep',steep]]){
  const p=moving(c,'realistic',20);
  crash(p,'hit');
  ride(c,p,{},round((p.crash-.75)*120));
  end[name]=p.speed;
 }
 assert.ok(end.steep>end.gentle+1.5,JSON.stringify(end));
});
test('a second knock does nothing to a rider who is already down or only just up',()=>{
 const c={...slope(s=>-.2*s,3000),obstacles:[]},p=moving(c,'fun');
 crash(p,'hit');
 const left=p.crash;
 assert.equal(crash(p,'collide',{side:1}),false);
 assert.equal(p.crash,left);assert.equal(p.crashes,1);
 ride(c,p,{},round(left*120)+2);
 assert.equal(p.crash,0);
 assert.ok(p.safe>.5,'a moment of safety after getting up');
 // A rock right where the rider stands up does not put them straight down again.
 c.obstacles.push({s:p.s+1,x:p.x,r:.6});c.span=()=>0;
 const seen=ride(c,p,{},40);
 assert.ok(!seen.includes('crash'));
});
test('a rock stops the rider where they hit it, with no jump back to the piste',()=>{
 for(const mode of ['fun','realistic']){
  const rock={s:250,x:27,r:3},c={...slope(s=>-.2*s),obstacles:[rock],span:()=>20};
  const p=newRun(c,{mode});
  let hit=null;
  const seen=ride(c,p,q=>({steer:q.x<26?1:0}),12000,q=>{
   if(q.wreck&&!hit)hit={x:q.x,s:q.s,what:q.wreck.what,side:q.wreck.side};
   // Down or up, the rider is never inside the rock.
   assert.ok(Math.hypot(q.x-rock.x,q.s-rock.s)>=rock.r+.2,mode+' inside the rock at '+q.s.toFixed(1));
  });
  assert.deepEqual(seen.filter(e=>e==='hit'||e==='crash'),['crash','hit'],mode);
  assert.equal(hit.what,'rock');
  assert.ok(abs(hit.s-rock.s)<4&&hit.x>21,'still beside the rock: '+JSON.stringify(hit));
  assert.equal(hit.side,-1,'thrown away from it');
  assert.ok(p.done,'and the run can be finished');
 }
});
test('a bad landing carries the rotation on into the tumble',()=>{
 // A backflip that is far from round when the snow arrives.
 const c=slope(s=>s<150?-.25*s:-37.5-6-.25*(s-150),900);
 const p=newRun(c,{mode:'realistic'});
 const seen=ride(c,p,q=>({tuck:q.air===0,brake:q.air>0,hold:q.air>0}),3000,q=>{if(q.wreck&&!q.wreck.dir)q.wreck.dir=Math.sign(q.wreck.rest[0]-q.wreck.from[0])});
 assert.ok(seen.includes('slam')&&seen.includes('crash')&&seen.includes('up'),String(seen));
 assert.equal(p.wreck.kind,'slam');assert.equal(p.wreck.axis,'pitch');
 assert.equal(p.wreck.dir,1,'keeps going backwards');
 assert.ok(p.trick.crashed);
});
test('a collision throws the two riders apart and rolls them over sideways',()=>{
 const c=slope(s=>-.2*s,3000),a=moving(c,'fun',18),b=moving(c,'realistic',18);
 collide(a,b,1);
 assert.ok(a.crash>0&&b.crash>0&&a.speed<18&&b.speed<18);
 assert.equal(a.wreck.kind,'collide');assert.equal(a.wreck.what,'rider');
 assert.equal(a.wreck.axis,'roll');assert.equal(a.wreck.side,1);assert.equal(b.wreck.side,-1);
 assert.deepEqual(a.events,['crash','collide']);
 let ra=0,rb=0;
 ride(c,a,{},60,q=>{ra=q.roll});ride(c,b,{},60,q=>{rb=q.roll});
 assert.ok(ra>1&&rb<-1,'a rolls right, b rolls left');
 // A second collision while they are down changes nothing.
 const events=a.events.length;collide(a,b,-1);
 assert.equal(a.events.length,events);assert.equal(a.wreck.side,1);
});
test('trees and pylons are solid, a near miss is still a close call',()=>{
 const make=()=>({...slope(s=>-.2*s,900),seeded:true,hazards:new Map()});
 // Straight into a tree trunk.
 let c=make();mark(c,'tree',0,200,.18);
 let p=newRun(c),seen=ride(c,p,{tuck:true},9000);
 assert.deepEqual(seen.filter(e=>e==='hit'||e==='crash'),['crash','hit']);
 assert.equal(p.wreck.what,'tree');assert.equal(p.closeCalls,0);
 assert.ok(p.done);
 // One metre to the side of it at speed: a close call and no crash.
 c=make();mark(c,'tree',1,200,.18);
 p=newRun(c);seen=ride(c,p,{tuck:true},3000);
 assert.ok(!seen.includes('crash')&&seen.includes('close'));
 assert.equal(p.close.kind,'tree');
 // A pylon just off the rider's line throws them to the other side.
 c=make();mark(c,'pylon',.3,200,.4);
 p=newRun(c);seen=ride(c,p,{tuck:true},3000);
 assert.equal(p.wreck.what,'pylon');assert.equal(p.wreck.side,-1);
 // Other riders in c.movers are left to the collision code.
 c=make();c.movers=[{kind:'rider',east:0,north:200,r:.34}];
 p=newRun(c);seen=ride(c,p,{tuck:true},3000);
 assert.ok(!seen.includes('crash'));
});
test('a rider in the air clears a loose rock but not a tree',()=>{
 const make=()=>({...slope(s=>-.2*s,900),seeded:true,hazards:new Map()});
 const fly=(kind,r)=>{
  const c=make();mark(c,kind,0,200,r);
  const p=newRun(c);
  // Carry the rider 2 m above the snow across the spot.
  return ride(c,p,{tuck:true},3000,q=>{if(q.s>190&&q.s<210){q.lift=2.2;q.air=2;q.vy=q.vy<0?0:q.vy}});
 };
 assert.ok(!fly('rock',.5).includes('crash'));
 assert.ok(fly('tree',.18).includes('crash'));
});
test('code that only sets p.crash still gets a full tumble',()=>{
 const c=slope(s=>-.2*s,3000),p=moving(c,'fun');
 p.crash=1.35;
 let down=0;
 const seen=ride(c,p,{},400,q=>{down=Math.max(down,q.down)});
 assert.ok(down>.99);
 assert.ok(seen.includes('up')&&!seen.includes('crash'));
 assert.equal(p.crash,0);assert.equal(p.down,0);
});
test('the replay shows the fall',()=>{
 const c={...slope(s=>-.2*s,3000),free:false},p=moving(c,'fun');
 ride(c,p,{},30);
 const at=p.time;
 crash(p,'hit');
 ride(c,p,{},200);
 const ghost=replayAt(p.record,at+.6);
 assert.ok(ghost.down>.9);
 assert.ok(offUpright(ghost.pitch)>.5);
 // An old replay without the value still plays.
 assert.equal(replayAt([[0,0,0,0,0,0,0],[100,0,0,0,0,0,0]],.05).down,0);
 // Angles that drop a whole turn between two samples are not spun back the long way.
 const wrap=replayAt([[0,0,0,0,0,0,0,600,0,0],[100,0,0,0,0,0,0,-18,0,0]],.05);
 assert.ok(abs(wrap.pitch-6.05)<.02,String(wrap.pitch));
});
// A rider creeping into a rock is not thrown down. They side-step round it.
const beside=(rocks,fall=.2)=>({...slope(s=>-fall*s,3000),obstacles:rocks,span:()=>20});
const creeping=(c,mode,x,s)=>{const p=newRun(c,{mode});p.x=x;p.s=s;p.speed=modes[mode].speed[0];p.y=p.ground=c.height(x,s);return p};
for(const mode of ['fun','realistic']){
 test('a slow bump into a rock is no crash: the rider side-steps round it and rides on ('+mode+')',()=>{
  // A rock right in the rider's way, beside the piste where rocks are solid.
  const rock={s:60,x:26,r:2.5},c=beside([rock]),p=creeping(c,mode,26,57);
  let touched=0,least=Infinity;
  const seen=ride(c,p,{},120*12,q=>{
   const gap=Math.hypot(q.x-rock.x,q.s-rock.s)-rock.r;
   least=Math.min(least,gap);if(gap<.3)touched++;
  });
  assert.ok(touched>20,'the rider was held against the rock for a while');
  assert.ok(least>.2,'and never went into it, nearest '+least);
  assert.equal(p.crashes,0);
  assert.ok(!seen.includes('crash')&&!seen.includes('hit'),seen.join());
  assert.ok(p.s>rock.s+rock.r+3,'the rider got round it, now at '+p.s);
  assert.ok(p.x<rock.x,'on the side of the piste');
 });
}
test('a rider wedged between two rocks works free',()=>{
 // A V of two rocks that catches whoever comes down the middle, open to the piste or closed on that side.
 for(const mode of ['fun','realistic'])for(const rocks of [
   [{s:60,x:24.2,r:2},{s:60,x:27.8,r:2}],
   [{s:60,x:24.2,r:2},{s:60,x:27.8,r:2},{s:57.5,x:21.6,r:1.6}]]){
  const c=beside(rocks,.25),p=creeping(c,mode,26,58.5);
  const seen=ride(c,p,{},120*60);
  assert.ok(p.s>70,mode+' with '+rocks.length+' rocks: still held at '+p.s.toFixed(1)+', '+p.x.toFixed(1));
  assert.ok(!seen.includes('crash'),mode);
 }
});
test('a fast hit on a rock is still a crash',()=>{
 const rock={s:80,x:26,r:2.5},c=beside([rock]),p=creeping(c,'realistic',26,56);
 p.speed=12;
 const seen=ride(c,p,q=>({steer:(26-q.x)/4}),120*4);
 assert.ok(seen.includes('hit')&&seen.includes('crash'));
 assert.equal(p.crashes,1);
});
