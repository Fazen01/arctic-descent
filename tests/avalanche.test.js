// Avalanche escape (src/avalanche.js): the marked areas, the release points and paths read
// from the elevation data, how a slide runs, and when it catches the rider.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,covered,nearestPiste,pistes,highestPoint,village,angleDiff} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun,simulate} from '../src/ski.js';
import {descents} from '../src/descents.js';
import {surface} from '../src/offpiste.js';
import {newSled,stepSled} from '../src/sled.js';
import {slideRules as R,avalancheAreas,areaAt,escapes,escapeOf,slidePath,steepness,newSlide,stepSlide,slidePlace,wayOut,startEscape,stepEscape,slideStatus} from '../src/avalanche.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,hypot,sin,cos,atan2,max,min,sqrt,PI}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const gap=(e,n)=>{const hit=nearestPiste(e,n);return hit?abs(hit.x)-hit.piste.halfWidth:Infinity};
// The two edges of a path at point i.
function edges(path,i){
 const a=path[max(0,i-1)],b=path[min(path.length-1,i+1)],q=path[i],l=hypot(b.east-a.east,b.north-a.north)||1;
 const tx=(b.east-a.east)/l,ty=(b.north-a.north)/l;
 return [-1,-.5,0,.5,1].map(u=>[q.east+ty*u*q.width,q.north-tx*u*q.width]);
}
// A made-up straight path heading north on a steady slope, for the physics on its own.
const ramp=(fall,length=600,width=30)=>({step:5,size:R.sizes[0],
 path:Array.from({length:length/5+1},(_,i)=>({east:0,north:i*5,width,height:1000-fall*i*5}))});
const run=(slide,seconds,dt=1/120)=>{for(let i=0;i<seconds/dt;i++)stepSlide(slide,dt)};

test('the avalanche-prone areas are the three of the resort map, edged by real lines',()=>{
 const areas=avalancheAreas(),top=highestPoint();
 assert.deepEqual(areas.map(a=>a.id),['nordalsfjall','bowl','bjornfjell']);
 // Nordalsfjäll: around the summit, on the side of the ski area only.
 const [nord,bowl,west]=areas;
 assert.ok(nord.contains(top.east+300,top.north+300),'the north-east face');
 assert.ok(!nord.contains(top.east-300,top.north-300),'not the far side of the mountain');
 assert.ok(!nord.contains(top.east+900,top.north+900),'not beyond 1,100 m');
 // The bowl: every corner of its outline is a point of a real groomed piste.
 const real=new Set(pistes.filter(p=>p.groomed).flatMap(p=>p.line.pts.map(q=>q.join())));
 for(const q of bowl.outline)assert.ok(real.has(q.join()),'bowl corner '+q);
 assert.ok(bowl.contains(-400,300),'the middle of the bowl');
 assert.ok(!bowl.contains(-900,400)&&!bowl.contains(300,300),'not outside the pistes around it');
 // The Björnfjell side: west of Gränsleden, and close to the ski area.
 for(const q of west.line)assert.ok(real.has(q.join()),'Björnfjell edge '+q);
 assert.ok(west.contains(-1400,400));
 assert.ok(!west.contains(-800,200),'not inside the ski area');
 assert.ok(!west.contains(-2600,300),'not far out toward Norway');
 // The areas do not overlap, and the groomed heart of the ski area is in none of them.
 for(let n=-2600;n<=1300;n+=100)for(let e=-2600;e<=1700;e+=100)assert.ok(areas.filter(a=>a.contains(e,n)).length<=1,'overlap at '+e+', '+n);
 assert.equal(areaAt(-1031,-200),null,'the top of Riksgränsfjället, between the lifts');
 assert.equal(areaAt(1100,-2000),null,'a steep face in the south-east that the map does not mark');
});

test('every escape starts on steep ground in a marked area, away from the pistes',()=>{
 const list=escapes(),areas=avalancheAreas();
 assert.ok(list.length>=3&&list.length<=R.count.reduce((a,b)=>a+b),'escapes: '+list.length);
 for(const area of areas)assert.ok(list.some(e=>e.area===area),'at least one in '+area.name);
 assert.equal(list[0].area.id,'nordalsfjall','Nordalsfjäll comes first');
 assert.deepEqual(list.map(e=>areas.indexOf(e.area)),list.map(e=>areas.indexOf(e.area)).sort(),'in the order of the areas');
 assert.equal(new Set(list.map(e=>e.id)).size,list.length);
 assert.equal(new Set(list.map(e=>e.name)).size,list.length,'names: '+list.map(e=>e.name).join(', '));
 for(const e of list){
   const [ce,cn]=e.crown;
   assert.equal(areaAt(ce,cn),e.area,e.id+' in its area');
   assert.ok(e.name.startsWith(e.area.name),'named after the area: '+e.name);
   const steep=steepness(ce,cn);
   assert.ok(steep>=R.steep[0]&&steep<=R.steep[1],e.id+' crown is '+steep.toFixed(0)+'° steep');
   assert.ok(gap(ce,cn)>=R.off,e.id+' crown is off the pistes');
   assert.equal(escapeOf(e.id),e);
   assert.ok(R.sizes.includes(e.size));
   for(const o of list)if(o!==e)assert.ok(hypot(o.crown[0]-ce,o.crown[1]-cn)>=R.apart,'apart');
 }
});

test('a slide path is the real fall line: source heights, downhill, off the pistes and clear of everything built',()=>{
 const built=[...village.houses.map(h=>[h[0],h[1]]),...village.lines.flatMap(l=>Array.from({length:Math.floor(l.length/8)+1},(_,i)=>l.at(i*8)))];
 for(const e of escapes()){
   const {path,step}=e;
   assert.equal(step,R.step);
   assert.deepEqual([path[0].east,path[0].north],e.crown);
   assert.equal(e.length,(path.length-1)*step);
   assert.ok(e.length>=R.shortest&&e.runs>=R.shortest&&e.runs<=e.length,e.id+' runs '+e.runs+' of '+e.length+' m');
   let rising=0;
   for(let i=0;i<path.length;i++){
    const q=path[i];
    // The height is the source elevation, and so is the open mountain's surface there: nothing is reshaped.
    assert.equal(q.height,elevation(q.east,q.north));
    assert.equal(surface(q.east,q.north),q.height,e.id+' is off the groomed snow at '+i);
    assert.ok(covered(q.east,q.north,40),'inside the elevation data');
    assert.ok(q.width>=e.size.crown&&q.width<=e.size.widest);
    if(i){
     assert.ok(abs(hypot(q.east-path[i-1].east,q.north-path[i-1].north)-step)<1e-6,'even spacing');
     assert.ok(q.width>=path[i-1].width);
    }
    // No part of its width comes near a groomed piste, a building, the road or the railway.
    for(const [pe,pn] of edges(path,i))assert.ok(gap(pe,pn)>=R.clear-1,e.id+' keeps off the pistes at '+i+': '+gap(pe,pn).toFixed(1));
    for(const b of built)assert.ok(hypot(b[0]-q.east,b[1]-q.north)>q.width+R.built,e.id+' keeps clear of what is built');
    // Downhill: while the slide is still on the slope, every 40 m loses height.
    if(i>=8&&i*step<e.runs*.6)assert.ok(path[i-8].height-q.height>1,e.id+' runs downhill at '+i*step+' m');
    if(i>=8&&path[i-8].height<q.height-3)rising++;
   }
   assert.equal(rising,0,e.id+' never climbs');
   // Each step follows the way the ground falls, while it is steep enough to say.
   for(let i=1;i<path.length-1;i++){
    const q=path[i],gx=(elevation(q.east+6,q.north)-elevation(q.east-6,q.north))/12,gy=(elevation(q.east,q.north+6)-elevation(q.east,q.north-6))/12;
    if(hypot(gx,gy)<.25)continue;
    const way=atan2(path[i+1].east-q.east,path[i+1].north-q.north);
    assert.ok(abs(angleDiff(way,atan2(-gx,-gy)))<1.2,e.id+' follows the fall line at '+i*step+' m');
   }
   assert.equal(e.drop,Math.round(path[0].height-path.at(-1).height));
   assert.ok(e.drop>=60,e.id+' drops '+e.drop+' m');
   // The rider starts on the path, below the slab, facing down it.
   const at=Math.round((e.size.slab+e.size.lead)/step);
   assert.deepEqual(e.start,[path[at].east,path[at].north]);
   assert.ok(abs(angleDiff(e.heading,atan2(path[at+1].east-path[at].east,path[at+1].north-path[at].north)))<1e-9);
 }
 // The same point gives the same path: nothing is random.
 const e=escapes()[0],again=slidePath(...e.crown,true,e.size);
 assert.deepEqual(again.path.slice(0,e.path.length),e.path);
});

test('the snow of every escape comes to rest by itself, on the real ground',()=>{
 for(const e of escapes()){
   const s=newSlide(e);
   assert.equal(s.state,'crack');assert.equal(s.head,e.size.slab);assert.equal(s.tail,0);assert.equal(s.path,e.path);
   let head=s.head,tail=0,top=0,time=0;const seen=[s.state];
   while(s.state!=='done'&&time<300){
    stepSlide(s,1/120);time+=1/120;
    assert.ok(s.head>=head-1e-9&&s.tail>=tail-1e-9,'the snow never runs back up');
    assert.ok(s.tail<=s.head+1e-9&&s.head<=s.total+1e-9&&s.speed>=0&&Number.isFinite(s.speed));
    head=s.head;tail=s.tail;top=max(top,s.speed);
    if(seen.at(-1)!==s.state)seen.push(s.state);
   }
   assert.deepEqual(seen,['crack','run','settle','done'],e.id);
   assert.ok(s.head<s.total-2,e.id+' stops before the end of its path: '+s.head.toFixed(0)+' of '+s.total);
   assert.ok(abs(s.head-e.runs)<3,e.id+' stops where the list says');
   assert.ok(top>12&&top<60,e.id+' reaches '+top.toFixed(0)+' m/s');
   assert.equal(s.tail,s.head,'all of it has come to rest');
   // The ground where it stops is nearly level: it was not stopped by a wall or a rule.
   const k=Math.floor(s.head/s.step);
   assert.ok(s.fall[k]<e.size.mu+.02,e.id+' stops on gentle ground');
 }
});

test('a slide speeds up on a steep slope, holds a top speed and dies out on the flat',()=>{
 const size=R.sizes[0],steep=newSlide(ramp(.7,2000));
 run(steep,R.crack-.05);
 assert.equal(steep.state,'crack');assert.equal(steep.head,size.slab,'nothing moves while the slab cracks');
 run(steep,.2);
 assert.equal(steep.state,'run');
 run(steep,3);
 const early=steep.speed;
 assert.ok(early>8&&early<20,'after 3 s: '+early.toFixed(1)+' m/s');
 run(steep,40);
 // Voellmy: gravity along the slope against dry friction and turbulent drag.
 const flat=1/sqrt(1+.49),terminal=sqrt(size.xi*size.depth*flat*(.7-size.mu));
 assert.ok(abs(steep.speed-terminal)<1,'top speed '+steep.speed.toFixed(1)+' of '+terminal.toFixed(1));
 // Level ground: the same slab barely moves and stops at once.
 const level=newSlide(ramp(0));
 run(level,20);
 assert.equal(level.state,'done');assert.ok(level.head<size.slab+8,'ran '+(level.head-size.slab).toFixed(1)+' m on the flat');
 // A small slab is slower than a big one on the same slope.
 const small=newSlide({...ramp(.7,2000),size:R.sizes[1]});
 run(small,45);
 assert.ok(small.speed<steep.speed-3);
 // The moving snow has a rear: the track above it has come to rest.
 assert.ok(steep.tail>0&&steep.head-steep.tail<=R.longest+1e-6);
});

test('a point is placed along and across a slide, and the moving snow covers only what it has reached',()=>{
 const s=newSlide(ramp(.6,600,30));
 run(s,R.crack+6);
 assert.ok(s.head>120&&s.head<400,'front at '+s.head.toFixed(0));
 const mid=slidePlace(s,10,s.head-30);
 assert.ok(abs(mid.along-(s.head-30))<1e-6&&abs(mid.across-10)<1e-6&&mid.width===30);
 assert.ok(mid.in&&mid.under&&abs(mid.ahead+30)<1e-6);
 assert.equal(slidePlace(s,-10,s.head-30).across,-10,'left of the centre line is negative');
 const beside=slidePlace(s,40,s.head-30);
 assert.ok(!beside.in&&!beside.under,'beside the path');
 const below=slidePlace(s,0,s.head+50);
 assert.ok(below.in&&!below.under&&abs(below.ahead-50)<1e-6,'the front has not arrived');
 // The front is a tongue: near the edge it lags behind the middle.
 assert.ok(slidePlace(s,0,s.head-R.nose-1).under);
 assert.ok(!slidePlace(s,28,s.head-R.nose-1).under);
 // Above the rear the snow has stopped; above the crown and past the end there is no path.
 if(s.tail>10)assert.ok(!slidePlace(s,0,s.tail-5).under);
 assert.ok(!slidePlace(s,0,-20).in&&!slidePlace(s,0,s.total+20).in);
 // While the slab is only cracked nothing is covered.
 assert.ok(!slidePlace(newSlide(ramp(.6)),0,30).under);
});

test('the verdict: caught under the moving snow, safe beside it, past its end or on a groomed piste',()=>{
 const rider=(north,east=0)=>{const p={time:0,air:0,events:[]};startEscape(p,ramp(.6,600,30));return {p,east,north}};
 const step=(r,seconds,powder=1)=>{let over=false;for(let i=0;i<seconds*120&&!over;i++){r.p.time+=1/120;over=stepEscape(r.p,r.east,r.north,powder)}return over};
 // Standing still in the path: the front arrives and that is that.
 const still=rider(160);
 assert.deepEqual(still.p.events,['slab']);
 assert.equal(slideStatus(still.p).tone,'warn');
 assert.equal(step(still,30),true);
 assert.equal(still.p.escape.verdict,'caught');
 assert.deepEqual(still.p.events,['slab','release','caught']);
 assert.ok(abs(still.p.time-still.p.escape.at-R.after.caught)<.02,'the run ends a moment after');
 assert.equal(still.p.escape.closest,0);
 assert.equal(slideStatus(still.p).text,'Caught');
 // Well out to the side: clear at once.
 const aside=rider(160,30+R.aside+2);
 step(aside,.1);
 assert.equal(aside.p.escape.verdict,'escaped');assert.equal(aside.p.escape.how,'You rode out of its path');
 // Just outside the edge: told they are clear, and safe once the front has gone by.
 const edge=rider(160,34);
 step(edge,R.crack+.5);
 assert.equal(edge.p.escape.verdict,null);assert.ok(edge.p.events.includes('clear'));
 assert.equal(slideStatus(edge.p).tone,'safe');
 assert.equal(step(edge,30),true);
 assert.equal(edge.p.escape.how,'It went past beside you');
 assert.ok(edge.p.slide.head>160+R.passed);
 // Below the end of the path, and on a groomed piste beside it.
 const beyond=rider(600+R.beyond+1);
 step(beyond,.1);
 assert.equal(beyond.p.escape.how,'You outran it to the runout');
 const piste=rider(160,31);
 step(piste,.1,0);
 assert.equal(piste.p.escape.how,'You reached the groomed piste');
 // In the air above the snow the rider is not caught; landing in it they are.
 const flyer=rider(160);
 flyer.p.air=3;step(flyer,12);
 assert.equal(flyer.p.escape.verdict,null,'above the flow');
 flyer.p.air=0;step(flyer,.1);
 assert.equal(flyer.p.escape.verdict,'caught');
 // A verdict is final.
 const done=rider(160,30+R.aside+2);
 step(done,.1);done.east=0;step(done,1);
 assert.equal(done.p.escape.verdict,'escaped');
});

// A rider on the open mountain who steers toward a heading and keeps the speed below a limit.
function ride(d,mode,steer,seconds=120){
 const c=openCourse(trails[d.guide],d),p=newRun(c,{mode}),events=[];
 for(let i=0;i<seconds*120&&!p.done;i++){simulate(c,p,steer(p));events.push(...p.events);p.events.length=0}
 return {c,p,events};
}
const toward=(d,turn)=>p=>({steer:clamp(angleDiff(d.heading+turn,p.heading)*3,-1,1),tuck:true});

test('the escapes are offered as off-piste descents, after the summit',()=>{
 const all=descents(),slides=all.filter(d=>d.kind==='avalanche');
 assert.equal(all[0].kind,'summit');
 assert.deepEqual(slides.map(d=>d.slide),escapes());
 for(const d of slides){
   assert.equal(d.id,d.slide.id);assert.equal(d.name,d.slide.name);
   assert.deepEqual(d.start,d.slide.start);assert.deepEqual(d.finish,d.slide.end);
   assert.ok(trails[d.guide]&&!trails[d.guide].legs,'comes out near a real piste');
   assert.equal(d.trail.descent,'avalanche');assert.equal(trails.indexOf(d.trail),-1);
   assert.ok(d.note.includes(d.slide.size.name)&&d.note.includes(d.slide.top+' m'));
   assert.ok(d.drop>40&&d.length>150);
   // The run begins with the slab cracked above the rider, who stands in the middle of its path.
   const c=openCourse(trails[d.guide],d),p=newRun(c);
   assert.equal(p.slide.state,'crack');assert.equal(p.slide.path,d.slide.path);
   const at=slidePlace(p.slide,p.east,p.north);
   assert.ok(at.in&&abs(at.across)<1&&abs(at.ahead-d.slide.size.lead)<3,'the lower edge of the slab is '+at.ahead.toFixed(0)+' m above');
   assert.ok(p.events.includes('slab'));
   assert.ok(abs(angleDiff(p.heading,d.heading))<1e-9);
 }
 // Any other run has no slide.
 assert.equal(newRun(openCourse(trails[0])).slide,undefined);
 assert.equal(newRun(openCourse(trails[all[0].guide],all[0])).slide,undefined);
});

for(const mode of ['fun','realistic'])test('each escape, '+mode+': a rider who dawdles in the path is caught, one who rides out to the side gets away',{timeout:120000},()=>{
 for(const d of descents().filter(d=>d.kind==='avalanche')){
   // Braking all the way down the fall line.
   const slow=ride(d,mode,()=>({brake:true}));
   assert.equal(slow.p.done,true);
   assert.equal(slow.p.escape.verdict,'caught',d.id+': the slow rider');
   assert.equal(slow.p.where.kind,'caught');assert.equal(slow.p.where.name,'Caught by the avalanche');
   assert.ok(slow.p.crashes>=1&&slow.p.wreck.what==='avalanche','knocked down by it');
   assert.equal(slow.events.filter(e=>e==='caught').length,1);
   assert.ok(slow.events.indexOf('release')<slow.events.indexOf('caught'));
   assert.ok(abs(slow.p.time-slow.p.escape.at-R.after.caught)<.05);
   // Straight out to one side or the other, at once.
   const sides=[1,-1].map(side=>ride(d,mode,toward(d,side)));
   const out=sides.filter(r=>r.p.escape.verdict==='escaped').sort((a,b)=>a.p.escape.at-b.p.escape.at)[0];   // the better side
   assert.ok(out,d.id+': neither side gets a rider out: '+sides.map(r=>r.p.escape.verdict+' at '+r.p.escape.at.toFixed(1)+' s').join(', '));
   assert.equal(out.p.where.kind,'escaped');assert.equal(out.p.where.name,'Escaped the avalanche');
   assert.ok(out.p.escape.at<20,d.id+': out in '+out.p.escape.at.toFixed(1)+' s');
   assert.ok(out.p.escape.how.length>5);
   assert.equal(out.events.filter(e=>e==='escaped').length,1);
   assert.ok(!out.events.includes('caught'));
   // The slide went on running while the rider got away, and the rider was never under it.
   assert.ok(out.p.slide.head>d.slide.size.slab+20);
   assert.ok(!slidePlace(out.p.slide,out.p.east,out.p.north).under);
 }
});

test('a sled can be caught too, and a snowboarder can get away',()=>{
 const d=descents().find(d=>d.kind==='avalanche'),c=openCourse(trails[d.guide],d),p=newSled(c,{mode:'fun'});
 assert.equal(p.slide.state,'crack');
 for(let i=0;i<120*120&&!p.done;i++)stepSled(c,p,{brake:true});
 assert.equal(p.done,true);assert.equal(p.where.kind,'caught');
 // A snowboard, out to the better side.
 const board=[1,-1].map(side=>{
   const cc=openCourse(trails[d.guide],d),q=newRun(cc,{mode:'fun',gear:'board'});
   for(let i=0;i<120*60&&!q.done;i++)simulate(cc,q,toward(d,side)(q));
   return q;
 });
 assert.ok(board.some(q=>q.where?.kind==='escaped'),board.map(q=>q.where?.kind).join(', '));
});

test('whatever the rider does, an escape ends with a verdict and every number stays sound',{timeout:120000},()=>{
 let seed=20261215;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const tally={caught:0,escaped:0};
 for(const d of descents().filter(d=>d.kind==='avalanche'))for(const mode of ['fun','realistic'])for(const gear of ['ski','board']){
   const c=openCourse(trails[d.guide],d),p=newRun(c,{mode,gear});
   let input={},head=p.slide.head;
   for(let i=0;i<120*150&&!p.done;i++){
    // A new whim every half second or so: steer, tuck, brake, jump, flip.
    if(i%60===0)input={steer:rand()<.3?0:rand()*2-1,tuck:rand()<.4,brake:rand()<.15,jump:rand()<.2,hold:rand()<.2,flip:rand()<.1?1:0};
    simulate(c,p,input);input.jump=false;p.events.length=0;
    assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.s)&&Number.isFinite(p.y)&&Number.isFinite(p.speed),d.id+' '+mode+' '+gear+' at step '+i);
    assert.ok(p.slide.head>=head&&Number.isFinite(p.slide.speed)&&Number.isFinite(p.escape.gap));
    head=p.slide.head;
   }
   assert.ok(p.done,d.id+' '+mode+' '+gear+' ends');
   assert.ok(['caught','escaped','edge'].includes(p.where.kind),p.where.kind);
   if(p.where.kind!=='edge'){tally[p.where.kind]++;assert.equal(p.escape.verdict,p.where.kind)}
   assert.ok(p.time<140);
 }
 // Riding at random is no way out, but it is not hopeless either.
 assert.ok(tally.caught>=3&&tally.escaped>=3,JSON.stringify(tally));
});

test('the way out is the outside of the bend, or the nearer edge of a straight path',()=>{
 // Straight: the nearer edge.
 const straight=newSlide(ramp(.6,600,30));
 const right=wayOut(straight,slidePlace(straight,12,200)),left=wayOut(straight,slidePlace(straight,-5,200));
 assert.equal(right.side,1);assert.ok(abs(right.metres-18)<1e-6);assert.ok(abs(angleDiff(right.bearing,PI/2))<1e-6,'east of a path that runs north');
 assert.equal(left.side,-1);assert.ok(abs(left.metres-25)<1e-6);assert.ok(abs(angleDiff(left.bearing,-PI/2))<1e-6);
 // A path that bends to the right (north, then east): the way out is on the left, even from right of the middle.
 const path=[];let e=0,n=0;
 for(let i=0;i<=120;i++){const a=clamp((i-20)/40,0,1)*PI/2;path.push({east:e,north:n,width:30,height:1000-i*3});e+=5*sin(a);n+=5*cos(a)}
 const bent=newSlide({path,step:5,size:R.sizes[0]});
 const out=wayOut(bent,slidePlace(bent,10,60));
 assert.equal(out.side,-1,'the outside of the bend');assert.ok(abs(out.metres-40)<1.5);
 // The HUD arrow is the way out as the rider sees it.
 const p={time:0,air:0,events:[],heading:0};startEscape(p,{path,step:5,size:R.sizes[0]});
 p.time=.1;stepEscape(p,10,60);
 assert.equal(slideStatus(p).out.arrow,'←');
 p.heading=-PI/2;assert.equal(slideStatus(p).out.arrow,'↑','facing it');
 p.heading=PI/2;assert.equal(slideStatus(p).out.arrow,'↓','facing away from it');
 p.heading=PI;assert.equal(slideStatus(p).out.arrow,'→');
 // On every real escape it points to the side a rider gets out by soonest.
 for(const d of descents().filter(d=>d.kind==='avalanche')){
   const c=openCourse(trails[d.guide],d),q=newRun(c);
   simulate(c,q,{});
   const side=q.escape.out.side;
   assert.ok(side===1||side===-1);
   const times=[side,-side].map(turn=>{const r=ride(d,'fun',toward(d,turn));return r.p.escape.verdict==='escaped'?r.p.escape.at:Infinity});
   assert.ok(times[0]<Infinity,d.id+': the way out works');
   assert.ok(times[0]<=times[1]+1,d.id+': and is no slower than the other side: '+times.map(t=>t.toFixed(1)).join(' against '));
 }
});
