import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,edgeDistance,angleDiff,pistes,snowmobileTrails,covered} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun} from '../src/ski.js';
import {surface} from '../src/offpiste.js';
import {mount,vehicleRules} from '../src/vehicles.js';
import {snowmobile,newSnowmobile,stepSnowmobile,snowmobileStart,trailAt,trailPosts,trailLines,trailRules,trailName,highest} from '../src/snowmobile.js';
import {field,run} from './vehicle-helpers.js';
import {createTraffic,touch,body} from '../src/riders.js';
import {sled,newSled} from '../src/sled.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const osm=JSON.parse(read(new URL('../assets/pistes-osm.json',import.meta.url)));
const modes=['fun','realistic'];
const gas={tuck:true,steer:0},coast={steer:0},stop={brake:true,steer:0};
// A snowmobile on a made-up field, standing still at its origin and pointing along s.
const onField=(c,mode)=>mount(c,newRun(c,{mode}),snowmobile);
const tilted=grade=>field((x,s)=>500+s*grade);   // grade is the rise per metre along s
const kmh=v=>v*3.6;

test('the marked snowmobile trails are the real ones from the map data, untouched',()=>{
 assert.equal(snowmobileTrails.length,osm.snowmobile.length);
 assert.equal(snowmobileTrails.length,13);
 for(const way of osm.snowmobile){
   const trail=snowmobileTrails.find(t=>t.id===way.id);
   assert.deepEqual(trail.line.pts,way.points);
   assert.equal(trail.kind,way.kind);
 }
 // Swedish trail names as mapped; unnamed ones get a plain label.
 assert.equal(trailName(snowmobileTrails.find(t=>t.id===485819027)),'Statlig skoterled');
 assert.equal(trailName(snowmobileTrails.find(t=>t.id===478820814)),'Snowmobile trail');
});
test('a point on a marked trail finds it, and a point well away from every trail does not',()=>{
 for(const trail of snowmobileTrails){
   const [east,north]=trail.line.at(trail.line.length/2),found=trailAt(east,north);
   assert.ok(found&&found.distance<.5,'on trail '+trail.id);
 }
 // The top of Nordalsliften is far from any snowmobile trail.
 assert.equal(trailAt(-979,-354),null);
});
test('marker posts stand beside the trails on the real ground, only where the elevation data reaches',()=>{
 const posts=trailPosts();
 assert.ok(posts.length>150,'posts '+posts.length);
 for(const post of posts){
   assert.ok(covered(post.east,post.north,10));
   assert.equal(post.height,elevation(post.east,post.north));
   const found=trailAt(post.east,post.north);
   assert.ok(found&&found.distance>=trailRules.aside-1&&found.distance<trailRules.aside+1.5,'post beside a trail and not in one, '+found?.distance);
 }
 // The map lines are the same trails, cut where the data ends.
 for(const line of trailLines())for(const pt of line.pts)assert.ok(covered(pt[0],pt[1]));
});
test('a ride starts at a standstill near the finish of the chosen piste and never ends by itself',()=>{
 for(const t of trails){
   const c=openCourse(t),at=snowmobileStart(c),p=newSnowmobile(c);
   assert.ok(Math.hypot(at.east-c.finish[0],at.north-c.finish[1])<40,t.name);
   assert.ok(covered(at.east,at.north,vehicleRules.wall+40),t.name);
   assert.equal(p.speed,0);assert.equal(p.vehicle.kind,'snowmobile');
   assert.ok(Math.abs(p.y-surface(p.east,p.north))<1e-9);
   const events=run(stepSnowmobile,c,p,coast,4);
   assert.ok(p.dist<.5,t.name+' stays parked, moved '+p.dist);
   assert.ok(!p.done&&!events.includes('finish'));
 }
 // Driving across the finish area of the piste does not end the ride either.
 const c=openCourse(trails[0]),p=newSnowmobile(c);
 run(stepSnowmobile,c,p,gas,12);
 assert.ok(p.dist>100&&!p.done&&p.where===null);
});
test('partial throttle, brake modulation, tail drift and suspension settle predictably',()=>{
 const c=field(()=>500);
 for(const mode of modes){
   const half=onField(c,mode),full=onField(c,mode);
   run(stepSnowmobile,c,half,{tuck:.5},3);
   run(stepSnowmobile,c,full,gas,3);
   assert.ok(half.speed>0&&half.speed<full.speed*.7);
   run(stepSnowmobile,c,full,{tuck:true,steer:1},.75);
   assert.ok(full.vehicle.slide<-.2);
   run(stepSnowmobile,c,full,{brake:.32},2);
   assert.ok(Math.abs(full.vehicle.slide)<.03&&Math.abs(full.vehicle.brake-.32)<.001);
   assert.ok(Number.isFinite(full.vehicle.compression)&&full.vehicle.compression>0);
   run(stepSnowmobile,c,full,{},1);
   assert.ok(Math.abs(full.vehicle.compression)<.001);
 }
});
test('under throttle the belt spins up before the chassis, then coasts down at idle',()=>{
 const c=field(()=>500),p=onField(c,'realistic'),V=p.vehicle;
 run(stepSnowmobile,c,p,gas,1.3);
 assert.ok(V.revs>.65&&V.belt>V.travel&&V.spin>.1);
 const revs=V.revs;
 run(stepSnowmobile,c,p,coast,1.4);
 assert.ok(V.revs<revs*.4&&V.spin<.01);
});
test('throttle, top speed, braking and reverse on level packed snow',()=>{
 const top={};
 for(const mode of modes){
   const c=field(()=>500),p=onField(c,mode);
   run(stepSnowmobile,c,p,gas,3);
   assert.ok(p.speed>8,mode+' pulls away, '+p.speed);
   run(stepSnowmobile,c,p,gas,40);
   top[mode]=p.speed;
   // Brake to a stop, in a distance that fits the speed.
   const from=p.s;
   run(stepSnowmobile,c,p,stop,2.5);
   assert.ok(p.speed<top[mode]*.6,mode+' brakes');
   run(stepSnowmobile,c,p,p=>p.speed>.01?stop:coast,20);
   assert.equal(p.speed,0);
   assert.ok(p.s-from<top[mode]**2/6,mode+' stops in '+(p.s-from)+' m');
   // Holding the brake at a standstill backs up, slowly.
   const here=p.s;
   run(stepSnowmobile,c,p,stop,4);
   assert.ok(p.vehicle.reverse&&p.vehicle.v<-1&&p.s<here-3,mode+' reverses');
   assert.ok(p.speed<=snowmobile[mode].reverse+.01);
   // Letting go stops it again, and the throttle drives forward.
   run(stepSnowmobile,c,p,coast,4);
   assert.equal(p.speed,0);
   run(stepSnowmobile,c,p,gas,3);
   assert.ok(p.vehicle.v>5&&!p.vehicle.reverse);
 }
 assert.ok(kmh(top.realistic)>85&&kmh(top.realistic)<110,'Realistic top speed '+kmh(top.realistic));
 assert.ok(top.fun>top.realistic+3,'Fun is faster: '+kmh(top.fun));
});
test('deep snow is slower than a packed trail, and the real marked trails count as packed',()=>{
 for(const mode of modes){
   const packed=field(()=>500),deep=field(()=>500,{powder:1});
   const a=onField(packed,mode),b=onField(deep,mode);
   run(stepSnowmobile,packed,a,gas,40);run(stepSnowmobile,deep,b,gas,40);
   assert.ok(b.speed<a.speed-2,mode+': '+kmh(b.speed)+' in deep snow against '+kmh(a.speed));
 }
 // On the state trail south of Katterjåkk the snow under the machine is packed; 30 m beside it, deep.
 const trail=snowmobileTrails.find(t=>t.id===485819027),c=openCourse(trails[0]);
 const [east,north]=trail.line.at(600),found=trailAt(east,north);
 const on=newSnowmobile(c,{},{east,north,heading:found.heading});
 assert.ok(snowmobile.snow(c,on,1)<.01);
 assert.equal(on.vehicle.trail,trail);
 const beside=newSnowmobile(c,{},{east:east+Math.cos(found.heading)*30,north:north-Math.sin(found.heading)*30,heading:found.heading});
 assert.equal(snowmobile.snow(c,beside,1),1);
 assert.equal(beside.vehicle.trail,null);
});
test('it climbs real slopes, holds when parked on a gentle one and rolls back on a steep one',()=>{
 for(const mode of modes){
   // 30 degrees uphill in deep snow: it climbs.
   const steep=field((x,s)=>500+s*Math.tan(30*Math.PI/180),{powder:1}),p=onField(steep,mode);
   run(stepSnowmobile,steep,p,gas,20);
   assert.ok(p.speed>4&&p.y>535,mode+' climbs 30 degrees at '+kmh(p.speed)+' km/h');
   assert.ok(Math.abs(p.vehicle.pitch-30*Math.PI/180)<.03,'nose up with the slope');
   // Parked on a 6 degree slope it stays put.
   const gentle=tilted(Math.tan(6*Math.PI/180)),q=onField(gentle,mode);
   run(stepSnowmobile,gentle,q,coast,5);
   assert.equal(q.speed,0);assert.ok(q.dist<.01);
   // Parked facing up a 35 degree slope it slides back down unless the throttle holds it.
   const wall=tilted(Math.tan(35*Math.PI/180)),r=onField(wall,mode);
   run(stepSnowmobile,wall,r,coast,3);
   assert.ok(r.vehicle.v<-2&&r.s<-2,mode+' rolls back');
 }
 // Realistic power is finite: 45 degrees of deep snow is too much from a standstill. Fun goes anywhere.
 const cliff=()=>field((x,s)=>500+s,{powder:1});
 const a=onField(cliff(),'realistic'),b=onField(cliff(),'fun');
 const ca=cliff(),cb=cliff();
 run(stepSnowmobile,ca,a,gas,6);run(stepSnowmobile,cb,b,gas,6);
 assert.ok(a.s<1,'Realistic does not climb 45 degrees, s='+a.s);
 assert.ok(b.s>10,'Fun does, s='+b.s);
});
test('steering turns it both ways, tighter when slow, and it leans into the turn',()=>{
 for(const mode of modes){
   const c=field(()=>500),p=onField(c,mode);
   run(stepSnowmobile,c,p,gas,2);
   const slow=p.speed,before=p.yaw;
   run(stepSnowmobile,c,p,{tuck:true,steer:1},1);
   const first=angleDiff(p.yaw,before);
   assert.ok(first>.3,mode+' turns right, '+first);
   assert.ok(p.lean>.05);
   assert.equal(p.line,p.yaw);
   run(stepSnowmobile,c,p,gas,20);
   const fast=p.speed,then=p.yaw;
   run(stepSnowmobile,c,p,{tuck:true,steer:-1},1);
   const second=angleDiff(p.yaw,then);
   assert.ok(second<-.05&&Math.abs(second)<Math.abs(first),mode+' turns left more gently at speed');
   assert.ok(fast>slow);
   // Sideways load never exceeds what the snow holds.
   assert.ok(Math.abs(p.vehicle.load)<=snowmobile[mode].grip+.01);
 }
});
test('it drives up Nordalsfjäll to the highest point of the data, on the real ground all the way',()=>{
 const top=highest();
 assert.ok(top.height>1040&&top.height<1060,'summit '+top.height);
 assert.ok(Math.hypot(top.east+1594,top.north+1588)<60,'at the place the owner gave');
 const way=id=>pistes.find(p=>p.id===id);
 for(const mode of modes){
   const c=openCourse(trails.find(t=>t.name==='Vargtassen')),p=newSnowmobile(c,{mode});
   // Up the real freeride line from Nordals to the shoulder, then along the ridge to the summit.
   const line=way(97207528).line,route=[];
   for(let d=line.length;d>=0;d-=25)route.push(line.at(d));
   route.push(way(1157746441).line.at(way(1157746441).line.length),way(1157746441).line.at(0),[top.east,top.north]);
   let k=0,steps=0,worst=0,summits=0;
   while(k<route.length&&steps++<120*900){
     const want=Math.atan2(route[k][0]-p.east,route[k][1]-p.north),turn=angleDiff(want,p.heading);
     stepSnowmobile(c,p,{steer:Math.max(-1,Math.min(1,turn*2.5)),tuck:Math.abs(turn)<1.2||p.speed<5});
     if(p.events.includes('summit')){summits++;assert.ok(!p.vehicle.summit||Math.abs(p.vehicle.summit-p.time)<1e-9)}
     else if(!summits)assert.equal(p.vehicle.summit,undefined,'not before it is there');
     p.events.length=0;
     if(steps%7===0)worst=Math.max(worst,Math.abs(p.y-p.air-surface(p.east,p.north)));
     if(Math.hypot(route[k][0]-p.east,route[k][1]-p.north)<12)k++;
   }
   assert.equal(k,route.length,mode+' reached the summit, stopped at waypoint '+k+' of '+route.length);
   assert.ok(p.ground>top.height-3,mode+' height '+p.ground);
   assert.equal(worst,0,'the machine is on the open mountain surface at every step');
   assert.ok(!p.done);
   // Reaching the top is noted once, with the time it took.
   assert.equal(summits,1,mode+' summit events');
   assert.ok(p.vehicle.summit>30&&p.vehicle.summit<=p.time);
   run(stepSnowmobile,c,p,gas,3);
   assert.ok(!p.events.includes('summit'));
 }
});
test('off the pistes the ground under the snowmobile is the source elevation',()=>{
 const c=openCourse(trails[0]),p=newSnowmobile(c,{},{east:-1450,north:-1500,heading:2});
 for(let i=0;i<120*20;i++){
   stepSnowmobile(c,p,{tuck:true,steer:Math.sin(i/200)});
   if(i%5===0&&p.air===0)assert.equal(p.y,elevation(p.east,p.north));
 }
 assert.ok(p.dist>100);
});
test('the edge of the elevation data stops it, and it can back away',()=>{
 for(const mode of modes){
   const c=openCourse(trails[0]);
   // Find the edge by walking east from Katterjåkk, then start 150 m inside it, heading out.
   let east=1250;
   while(edgeDistance(east,0)>150)east+=5;
   const p=newSnowmobile(c,{mode},{east,north:0,heading:Math.PI/2});
   const events=run(stepSnowmobile,c,p,gas,30);
   assert.ok(events.includes('edge')&&events.includes('wall'),mode+' is warned and stopped: '+[...new Set(events)]);
   assert.equal(p.speed,0);
   assert.ok(p.boundary>=vehicleRules.wall-1&&p.boundary<vehicleRules.wall+3,mode+' stops '+p.boundary+' m inside');
   assert.ok(!p.done&&p.vehicle.wall);
   const here=p.boundary;
   run(stepSnowmobile,c,p,stop,5);
   assert.ok(p.boundary>here+5,mode+' backs away from the edge');
   assert.ok(!p.vehicle.wall);
 }
});
test('hitting a cabin at speed throws the rider off; a slow bump only stops the machine',()=>{
 for(const mode of modes){
   const hut=()=>field(()=>500,{obstacles:[{x:0,s:120,r:5}]});
   const c=hut(),p=onField(c,mode);
   const events=run(stepSnowmobile,c,p,gas,14);
   assert.ok(events.includes('hit')&&events.includes('crash'),mode+': '+[...new Set(events)]);
   assert.equal(p.crashes,1);
   assert.ok(Math.hypot(p.x,p.s-120)>=5,'left outside the cabin');
   // The rider gets up again and can drive on.
   run(stepSnowmobile,c,p,coast,6);
   assert.equal(p.crash,0);
   // Creeping into it: no crash.
   const d=hut(),q=onField(d,mode);
   q.s=108;
   const slow=run(stepSnowmobile,d,q,q=>({tuck:q.speed<2.5,steer:0}),12);
   assert.ok(slow.includes('bump')&&!slow.includes('crash'),mode+' bump: '+[...new Set(slow)]);
   assert.equal(q.crashes,0);
   assert.ok(Math.hypot(q.x,q.s-120)>=5+snowmobile[mode].body-.01);
 }
});
test('a square snowmobile landing uses the suspension even on a big drop',()=>{
 for(const mode of modes){
   // A 6 m step in the ground 150 m ahead.
   const c=field((x,s)=>s<150?500:494),p=onField(c,mode);
   const events=run(stepSnowmobile,c,p,gas,14);
   assert.ok(p.airtime>.5&&p.airs===1,mode+' flew for '+p.airtime+' s');
   assert.ok(p.s>150&&p.y<495);
   assert.ok(events.includes('land')&&!events.includes('slam'));
   if(mode==='realistic')assert.ok(events.includes('heavy'));
 }
});
test('on a very steep side slope it slides down, and in Realistic it rolls over',()=>{
 const side=()=>field((x,s)=>500-x*1.25);   // falls away to the right at 51 degrees
 const c=side(),p=onField(c,'realistic');
 const events=run(stepSnowmobile,c,p,gas,4);
 assert.ok(events.includes('roll')&&p.crashes===1,'Realistic: '+[...new Set(events)]);
 // It ends up pointing down the fall line, so it does not roll again at once.
 assert.ok(Math.abs(angleDiff(p.yaw,Math.PI/2))<.6);
 const d=side(),q=onField(d,'fun');
 const fun=run(stepSnowmobile,d,q,gas,4);
 assert.ok(!fun.includes('roll')&&q.crashes===0);
 assert.ok(q.x>3,'Fun slides down the slope sideways, x='+q.x);
});
test('a machine that runs into another rider puts both down and loses its speed; it is wider than a skier',()=>{
 for(const [name,rig,fresh] of [['snowmobile',snowmobile,newSnowmobile],['sled',sled,newSled]])for(const mode of modes){
   const c=openCourse(trails[0]),traffic=createTraffic(c,{mode}),r=traffic.riders[0],wide=rig[mode].body;
   assert.ok(wide>body);
   // Beside the rider, further apart than two skiers touch but closer than the machine's own width.
   const gap=body+wide-.05,p=fresh(c,{mode},{east:r.east+gap,north:r.north,heading:0});
   p.vehicle.v=p.speed=9;
   const me={east:p.east,north:p.north,y:r.q.y};
   assert.equal(touch(r,me,{state:p}),false,'a skier there would pass');
   assert.equal(touch(r,{...me,r:wide},{state:p}),true,name+' '+mode+' collides');
   assert.ok(p.crash>0&&r.q.crash>0,'both are down');
   assert.ok(p.speed<9);
   const slowed=p.speed;
   stepSnowmobile(c,p,gas);   // the same drive() steps both machines
   assert.ok(Math.abs(p.vehicle.v)<=slowed+1e-6,'the machine lost the speed too, v='+p.vehicle.v);
   // It does not hit the same rider again straight away.
   assert.equal(touch(r,{...me,r:wide},{state:p}),false);
 }
});
