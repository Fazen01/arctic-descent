// Off-piste Free ski: the open mountain course (src/offpiste.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,extent,covered,edgeDistance,nearestPiste,pistes,realLifts,angleDiff} from '../src/earth.js';
import {trails,measureTrails,course,openCourse,newRun,simulate} from '../src/ski.js';
import {openRules,surface} from '../src/offpiste.js';
import {laneFor} from '../src/riders.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,hypot,sin,cos,atan2,max,min}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const smygarn=trails[0],open=openCourse(smygarn),guide=course(smygarn,true);
const modes=['fun','realistic'];
const run=(c,p,input,seconds)=>{for(let i=0;i<seconds*120&&!p.done;i++)simulate(c,p,typeof input==='function'?input(p):input)};
// A rider who steers toward a compass heading (radians clockwise from north).
const toward=heading=>p=>({steer:clamp(angleDiff(heading,p.heading)*2.5,-1,1)});
// A steady open slope of about 20 degrees, west of the ski area and far from any piste.
const slopeAt=[-1450,600];

test('an open course keeps the course interface on a straight frame that never folds',()=>{
 for(const key of ['xy','nearest','bearing','height','base','span','center','lip','powder'])assert.equal(typeof open[key],'function',key);
 assert.ok(open.open&&open.free);
 assert.equal(open.trail,smygarn);
 assert.equal(open.gates.length+open.bumps.length,0);
 assert.equal(open.lip(3,40),0);
 // Everywhere the elevation data reaches, and beyond, a point has exactly one (x, s).
 for(let e=extent.west-200;e<=extent.east+200;e+=331)for(let n=extent.south-200;n<=extent.north+200;n+=287){
   const [x,s]=open.nearest(e,n),[e2,n2]=open.xy(x,s);
   assert.ok(hypot(e-e2,n-n2)<1e-6);
 }
 // The origin is the top of the piste and s points at its finish.
 assert.deepEqual(open.xy(0,0),guide.xy(0,0));
 const [x,s]=open.nearest(...guide.xy(0,smygarn.length));
 assert.ok(abs(x)<1e-6&&abs(s-open.length)<1e-6);
 assert.equal(open.bearing(0),open.bearing(700));
});

test('off the pistes the ground is the source elevation, untouched',()=>{
 let checked=0,groomed=0;
 for(let e=extent.west;e<=extent.east;e+=53)for(let n=extent.south;n<=extent.north;n+=47){
   if(!covered(e,n,4))continue;
   const hit=nearestPiste(e,n),h=open.height(...open.nearest(e,n));
   if(!hit||abs(hit.x)>hit.piste.halfWidth+7){assert.ok(abs(h-elevation(e,n))<1e-9);checked++}
   else{assert.ok(abs(h-elevation(e,n))<.8);groomed++}
   assert.ok(abs(h-surface(e,n))<1e-9);
 }
 assert.ok(checked>5000&&groomed>20,'points checked: '+checked+', '+groomed);
 // The summit of Nordalsfjäll is in the data and can be stood on.
 assert.ok(abs(open.height(...open.nearest(-1594,-1588))-1048)<2);
});

test('groomed pistes are only lightly smoothed, without a step at their edges',()=>{
 let worst=0;
 for(const piste of pistes.filter(p=>p.groomed&&p.length>100)){
   for(let i=10;i<piste.length-10;i+=9){
     const [e,n]=piste.path[i],[u,v]=piste.path[i+1],dx=v-n,dy=-(u-e),l=hypot(dx,dy)||1;
     // On the centre line: the mean of the elevation within 3 m.
     const mean=(elevation(e,n)+elevation(e+3,n)+elevation(e-3,n)+elevation(e,n+3)+elevation(e,n-3))/5;
     assert.ok(abs(surface(e,n)-mean)<1e-9);
     worst=max(worst,abs(surface(e,n)-elevation(e,n)));
     // Walking out across the edge there is no step: a centimetre further on, the surface is where it was.
     for(let d=.5;d<=40;d+=.5){
       const at=[e+dx/l*d,n+dy/l*d],next=[e+dx/l*(d+.01),n+dy/l*(d+.01)];
       assert.ok(abs(surface(...next)-surface(...at))<.04,piste.name+' at '+i+' m, '+d+' m out');
     }
   }
 }
 assert.ok(worst>.05&&worst<1.6,'largest change on a centre line: '+worst);
});

test('the scenery and riders of the starting piste stand on the same snow',()=>{
 for(let s=0;s<=smygarn.length;s+=7)for(const x of [-12,0,12]){
   const [e,n]=open.guide.xy(x,s);
   assert.ok(abs(open.guide.height(x,s)-open.height(...open.nearest(e,n)))<1e-9);
 }
 assert.equal(laneFor(open).height,open.guide.height);
});

test('deep snow is everywhere but the groomed pistes',()=>{
 for(const piste of pistes.filter(p=>p.groomed&&p.length>100)){
   const mid=piste.path[Math.floor(piste.length/2)];
   assert.equal(open.powder(...open.nearest(...mid)),0,piste.name);
 }
 assert.equal(open.powder(...open.nearest(-1594,-1588)),1);
 assert.equal(open.powder(...open.nearest(...slopeAt)),1);
 // Beside a piste the snow gets deeper over a few metres.
 const piste=pistes.find(p=>p.number===14),[a,b]=[piste.path[400],piste.path[401]];
 const out=d=>open.powder(...open.nearest(a[0]+(b[1]-a[1])*d,a[1]-(b[0]-a[0])*d));
 assert.equal(out(piste.halfWidth-2),0);
 assert.ok(out(piste.halfWidth+3)>0&&out(piste.halfWidth+3)<1);
 assert.equal(out(piste.halfWidth+8),1);
});

for(const mode of modes){
 test('deep snow is slower than a groomed piste ('+mode+')',()=>{
   const speeds=[0,1].map(depth=>{
     const c={...open,powder:()=>depth},p=newRun(c,{mode});
     c.place(p,...slopeAt,open.axis+open.fallLine(...open.nearest(...slopeAt)).yaw,8);
     run(c,p,{},3);
     assert.equal(p.airtime,0);
     return p.speed;
   });
   assert.ok(speeds[1]<speeds[0]-1,speeds.join(' > '));
 });

 test('with no steering the rider follows the real ground down the fall line ('+mode+')',()=>{
   for(const t of trails.slice(0,6)){
     const c=openCourse(t),p=newRun(c,{mode}),top=p.y;
     assert.ok(abs(angleDiff(p.heading,c.guide.bearing(0)))<1e-9,'starts looking down the piste');
     for(let i=0;i<120*45&&!p.done;i++){
       simulate(c,p,{});
       assert.ok(Number.isFinite(p.x+p.s+p.yaw+p.speed+p.y)&&p.air>=0);
       assert.ok(abs(p.y-c.height(p.x,p.s)-p.air)<1e-9);
       assert.ok(abs(p.yaw)<=Math.PI+1e-9&&abs(p.line)<=Math.PI+1e-9);
       assert.deepEqual([p.east,p.north],c.xy(p.x,p.s));
     }
     assert.ok(p.y<top-25,t.name+' lost height: '+(top-p.y));
     assert.ok(covered(p.east,p.north));
   }
 });

 test('steering turns the line and the skis swing back to the fall line ('+mode+')',()=>{
   const p=newRun(open,{mode}),down=()=>open.fallLine(p.x,p.s);
   open.place(p,...slopeAt,0,9);
   open.place(p,...slopeAt,open.axis+down().yaw,9);
   assert.ok(down().steep>.15,'the test slope is a real slope');
   run(open,p,{steer:1},1.6);
   const turned=angleDiff(p.line,down().yaw);
   assert.ok(turned>.6,'held right: line is '+turned+' rad right of the fall line');
   assert.ok(angleDiff(p.yaw,p.line)>.3,'the skis lead the line into the turn');
   run(open,p,{},3.5);
   assert.ok(abs(angleDiff(p.line,down().yaw))<.4,'released: back near the fall line');
   assert.ok(abs(angleDiff(p.yaw,p.line))<.1);
   // The other way round.
   open.place(p,...slopeAt,open.axis+down().yaw,9);
   run(open,p,{steer:-1},1.6);
   assert.ok(angleDiff(p.line,down().yaw)<-.6);
 });

 test('a rider pointed uphill slows to a walk and turns back down ('+mode+')',()=>{
   const p=newRun(open,{mode});
   open.place(p,...slopeAt,0,14);
   const fall=open.fallLine(p.x,p.s);
   open.place(p,...slopeAt,open.axis+fall.yaw+Math.PI,14);
   let highest=p.y,slowest=p.speed;
   for(let i=0;i<120*14;i++){simulate(open,p,{});highest=max(highest,p.y);slowest=min(slowest,p.speed)}
   assert.ok(highest-open.height(...open.nearest(...slopeAt))<40,'climbed '+(highest-p.y)+' m');
   assert.ok(slowest<3,'slowest '+slowest);
   assert.ok(abs(angleDiff(p.line,open.fallLine(p.x,p.s).yaw))<1,'heading downhill again');
   assert.ok(p.y<highest-3&&p.speed>slowest);
 });
}

test('a rider who keeps to the piste finishes where a time trial does',()=>{
 for(const t of trails.slice(0,6)){
   const c=openCourse(t),lane=c.guide,p=newRun(c);
   // Aim at the piste centre line a little way ahead.
   const follow=q=>{
     const at=lane.nearest(q.east,q.north),ahead=lane.xy(0,(at?at[1]:0)+22);
     return {steer:clamp(angleDiff(atan2(ahead[0]-q.east,ahead[1]-q.north),q.heading)*2.5,-1,1),brake:q.speed>16};
   };
   run(c,p,follow,400);
   assert.ok(p.done&&p.where.kind==='finish',t.name+' '+JSON.stringify(p.where));
   assert.equal(p.where.name,t.base);
   assert.ok(p.dist>t.length*.9&&p.dist<t.length*1.1,t.name+' travelled '+p.dist);
   assert.ok(c.remaining(p)<30&&c.progress(p)>.95);
   const end=lane.nearest(p.east,p.north);
   // Metres of s are a little shorter than real metres on the eased run-out to the finish.
   assert.ok(end[1]>=t.length-12&&end[1]<t.length+3,'ended on the finish line: '+end[1]);
   assert.ok(p.events.includes('finish'));
 }
});

test('the run ends at the edge of the elevation data, still inside it',()=>{
 const centre=extent.corners.reduce((a,k)=>[a[0]+k[0]/4,a[1]+k[1]/4],[0,0]);
 extent.corners.forEach((a,i)=>{
   // Start 150 m inside the middle of each side and head straight out.
   const b=extent.corners[(i+1)%4],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   const out=atan2(mid[0]-centre[0],mid[1]-centre[1]),from=[mid[0]-sin(out)*150,mid[1]-cos(out)*150];
   const p=newRun(open);
   open.place(p,...from,out,10);
   assert.ok(abs(p.boundary-150)<3,'starts 150 m from the edge: '+p.boundary);
   run(open,p,toward(out),150);
   assert.ok(p.done&&p.where.kind==='edge','side '+i+' '+JSON.stringify(p.where)+' edge '+p.boundary);
   assert.ok(p.events.includes('edge')&&p.events.includes('finish'));
   assert.ok(covered(p.east,p.north)&&edgeDistance(p.east,p.north)>openRules.edge-2);
   assert.ok(Number.isFinite(p.y)&&abs(p.y-elevation(p.east,p.north))<.01);
 });
});

test('stopping beside a lift bottom station ends the run there, passing it does not',()=>{
 const upper=realLifts.find(l=>l.name==='Övre stolliften'),[e,n]=upper.bottom;
 // Arrive from uphill.
 const fall=open.fallLine(...open.nearest(e,n)),up=open.axis+fall.yaw+Math.PI;
 const from=[e+sin(up)*70,n+cos(up)*70],aim=atan2(e-from[0],n-from[1]);
 const passing=newRun(open);
 open.place(passing,...from,aim,14);passing.dist=400;
 run(open,passing,p=>({...toward(aim)(p),tuck:true}),9);
 assert.ok(!passing.done,'rode past: '+JSON.stringify(passing.where));
 const stopping=newRun(open);
 open.place(stopping,...from,aim,14);stopping.dist=400;
 run(open,stopping,p=>({...toward(aim)(p),brake:hypot(p.east-e,p.north-n)<45}),20);
 assert.ok(stopping.done&&stopping.where.kind==='lift');
 assert.equal(stopping.where.lift,upper);
 assert.ok(hypot(stopping.east-e,stopping.north-n)<openRules.station);
 // Standing at the start of a run beside a station does not end it.
 const fresh=newRun(open);
 open.place(fresh,e+5,n,aim,2);
 simulate(open,fresh,{brake:true});
 assert.ok(!fresh.done);
});

test('a rider placed on the mountain stands on the snow without a false take-off',()=>{
 for(const lift of realLifts){
   const p=newRun(open),heading=atan2(lift.bottom[0]-lift.top[0],lift.bottom[1]-lift.top[1]);
   open.place(p,...lift.top,heading,3);
   assert.deepEqual([p.east,p.north],lift.top);
   assert.ok(abs(p.y-elevation(...lift.top))<.6&&p.air===0);
   for(let i=0;i<60;i++){simulate(open,p,{});assert.equal(p.air,0,lift.name)}
   assert.ok(abs(angleDiff(p.heading,heading))<.5);
 }
});

test('a rock off the piste is solid: the rider crashes beside it, gets up and rides on',()=>{
 const rock=open.rocks.find(o=>o.r>1.2&&open.powder(o.x,o.s)===1);
 const [e,n]=open.xy(rock.x,rock.s),p=newRun(open);
 open.place(p,e,n+12,Math.PI,9);   // 12 m north of it, heading south
 let closest=Infinity;
 for(let i=0;i<120*6;i++){
   simulate(open,p,toward(Math.PI)(p));
   closest=min(closest,hypot(p.east-e,p.north-n));
 }
 assert.equal(p.events.filter(k=>k==='hit').length,1);
 assert.ok(closest>rock.r+.2,'never inside the rock: '+closest);
 assert.ok(p.north<n-2&&hypot(p.east-e,p.north-n)<40,'went round it and carried on');
 assert.ok(abs(p.y-open.height(p.x,p.s)-p.air)<1e-9);
});

test('the open-course radar draws the pistes and lifts around the rider',()=>{
 const calls=[],g=new Proxy({},{get:(t,k)=>k in t?t[k]:(...a)=>{calls.push(k)},set:(t,k,v)=>{t[k]=v;return true}});
 const p=newRun(open);
 open.radar(g,p,216,420);
 assert.ok(calls.filter(k=>k==='stroke').length>4);
 assert.ok(calls.filter(k=>k==='arc').length>=4);
 open.place(p,-1594,-1588,1,5);
 open.radar(g,p,216,420);
});
