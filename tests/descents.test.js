// Off-piste descents (src/descents.js): the summit of Nordalsfjäll and the open course that starts there.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,extent,highestPoint,covered,edgeDistance,pistes,realLifts,angleDiff,nearestPiste} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun,simulate} from '../src/ski.js';
import {descents,descentOf} from '../src/descents.js';
import {surface} from '../src/offpiste.js';
import {highest} from '../src/snowmobile.js';
import {newSled,stepSled} from '../src/sled.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,hypot,sin,cos,atan2,max,min}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const summit=descentOf('nordalsfjall');
// The marked way down: the two freeride lines of the map data, joined where they meet.
function marked(d){
 const [a,b]=d.ways.map(id=>pistes.find(p=>p.id===id)),pts=[];
 for(let s=0;s<=a.length;s+=5)pts.push(a.line.at(s));
 let at=0,best=Infinity;
 for(let s=0;s<=b.length;s+=2){const q=b.line.at(s),far=hypot(q[0]-a.bottom[0],q[1]-a.bottom[1]);if(far<best){best=far;at=s}}
 for(let s=at;s<=b.length;s+=5)pts.push(b.line.at(s));
 pts.push(d.finish);
 return pts;
}
// A rider who follows a list of world points and keeps the speed down.
function follow(c,p,pts,seconds,limit=22){
 let k=0;
 for(let i=0;i<seconds*120&&!p.done;i++){
   while(k<pts.length-1&&hypot(pts[k][0]-p.east,pts[k][1]-p.north)<40)k++;
   const want=atan2(pts[k][0]-p.east,pts[k][1]-p.north);
   simulate(c,p,{steer:clamp(angleDiff(want,p.heading)*2.5,-1,1),brake:p.speed>limit});
 }
}

test('the highest point of the elevation data is the summit of Nordalsfjäll',()=>{
 const top=highestPoint();
 // The owner gave the summit as about 1,594 m west and 1,588 m south of the origin, 1,048 m.
 assert.ok(hypot(top.east+1594,top.north+1588)<40,'within 40 m of the surveyed position');
 assert.ok(abs(top.height-1048)<4,'about 1,048 m: '+top.height);
 assert.equal(top.height,elevation(top.east,top.north));
 // Nothing in the data is higher, and nothing away from the summit comes near it.
 for(let y=0;y<extent.rows;y+=7)for(let x=0;x<extent.width;x+=7){
   const [e,n]=extent.local(x,y),h=elevation(e,n);
   assert.ok(h<=top.height+.05,'higher ground at '+e+', '+n);
   if(hypot(e-top.east,n-top.north)>250)assert.ok(h<top.height-8,'a second summit at '+e+', '+n);
 }
 // The snowmobile's summit (transport) is the same place.
 assert.ok(hypot(top.east-highest().east,top.north-highest().north)<6);
});

test('the Nordalsfjäll descent is a real place: summit, freeride lines and the finish of Ripan at Nordals',()=>{
 const d=summit,top=highestPoint();
 assert.ok(d,'listed');
 assert.equal(descents()[0],d);
 assert.equal(d.name,'Nordalsfjäll');assert.equal(d.kind,'summit');
 assert.deepEqual(d.start,[top.east,top.north]);
 assert.ok(covered(...d.start,300),'well inside the elevation data');
 assert.equal(d.height,Math.round(top.height));
 // Its guide is Ripan (11), a real piste, and the finish is that piste's finish at the Nordals station.
 const guide=trails[d.guide];
 assert.equal(guide.id,11);assert.equal(d.base,'Nordals');
 const nordals=realLifts.find(l=>l.name==='Nordalsliften');
 assert.ok(hypot(d.finish[0]-nordals.bottom[0],d.finish[1]-nordals.bottom[1])<3,'at the bottom station of Nordalsliften');
 assert.equal(d.drop,d.height-d.end);assert.ok(d.drop>430&&d.drop<460,'drop '+d.drop);
 // The route is two freeride lines from the map data that really connect the summit and the ski area.
 const [a,b]=d.ways.map(id=>pistes.find(p=>p.id===id));
 assert.ok(a&&b&&!a.groomed&&!b.groomed&&a.inside&&b.inside,'both are freeride lines inside the data');
 assert.ok(hypot(a.top[0]-top.east,a.top[1]-top.north)<60,'the first leaves the summit');
 let gap=Infinity;
 for(let s=0;s<=b.length;s+=2){const q=b.line.at(s);gap=min(gap,hypot(q[0]-a.bottom[0],q[1]-a.bottom[1]))}
 assert.ok(gap<5,'the first runs into the second');
 const hit=nearestPiste(...b.bottom);
 assert.equal(hit.piste.number,11,'the second comes out on Ripan');assert.ok(abs(hit.x)<10);
 assert.ok(d.length>2100&&d.length<2500,'about 2.3 km: '+d.length);
 // The rider sets off east, toward the top of the first line and the ski area.
 assert.ok(abs(angleDiff(d.heading,atan2(a.top[0]-top.east,a.top[1]-top.north)))<1e-9);
 assert.ok(sin(d.heading)>.9,'facing east');
 // What the game shows for it is shaped like a trail, but is not one of the pistes.
 const t=d.trail;
 assert.equal(t.name,'Nordalsfjäll');assert.equal(t.base,'Nordals');assert.equal(t.id,'nordalsfjall');
 assert.ok(t.mark&&!t.legs&&!trails.includes(t));
 assert.deepEqual(t.marked,d.ways);
 assert.deepEqual(t.ways,guide.ways,'gold times and lanes still come from the real piste');
 assert.equal(guide.name,'Ripan','the piste itself is untouched');
});

test('the open course of a descent starts at the summit on the real ground',()=>{
 const d=summit,c=openCourse(trails[d.guide],d);
 assert.ok(c.open&&c.free);assert.equal(c.trail,d.trail);assert.equal(c.descent,d);
 assert.equal(c.guide.trail,trails[d.guide]);
 assert.deepEqual(c.start,d.start);assert.deepEqual(c.finish,d.finish);
 assert.ok(abs(c.length-hypot(d.finish[0]-d.start[0],d.finish[1]-d.start[1]))<1e-9);
 // The frame has its origin at the summit and is straight: xy and nearest are inverses.
 const [e0,n0]=c.xy(0,0);
 assert.ok(hypot(e0-d.start[0],n0-d.start[1])<1e-9);
 for(const [x,s] of [[0,0],[120,300],[-400,1500],[35,c.length]]){
   const [e,n]=c.xy(x,s),[x2,s2]=c.nearest(e,n);
   assert.ok(abs(x-x2)<1e-6&&abs(s-s2)<1e-6);
 }
 for(const mode of ['fun','realistic']){
   const p=newRun(c,{mode});
   assert.ok(hypot(p.east-d.start[0],p.north-d.start[1])<1e-6,'at the summit');
   assert.ok(abs(p.y-elevation(...d.start))<1e-6,'standing on the source elevation: '+p.y);
   assert.ok(abs(angleDiff(p.heading,d.heading))<1e-9,'facing the way the descent sets off');
   assert.ok(abs(p.toGo-c.length)<1e-6);assert.equal(p.where,null);assert.equal(p.air,0);
   // The first seconds are on the snow: no false take-off from being put there.
   for(let i=0;i<240;i++)simulate(c,p,{});
   assert.equal(p.airs+p.jumps,0);assert.ok(!p.done);
   assert.ok(p.speed>3,'the summit slope carries the rider away');
   assert.ok(abs(p.ground-surface(p.east,p.north))<1e-6,'on the open ground');
 }
});

test('the ground of the descent is the source elevation all the way down the marked route',()=>{
 const d=summit,c=openCourse(trails[d.guide],d),pts=marked(d);
 let checked=0,powder=0;
 for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],far=hypot(b[0]-a[0],b[1]-a[1]);
   for(let t=0;t<far;t+=2){
     const e=a[0]+(b[0]-a[0])*t/far,n=a[1]+(b[1]-a[1])*t/far,[x,s]=c.nearest(e,n),h=c.height(x,s),source=elevation(e,n);
     checked++;
     if(c.powder(x,s)>=1){powder++;assert.ok(abs(h-source)<1e-6,'off the groomed pistes the ground is the data itself at '+e+', '+n)}
     else assert.ok(abs(h-source)<.9,'groomed snow stays within a metre of the data at '+e+', '+n+': '+(h-source));
   }
 }
 assert.ok(checked>1000&&powder>checked*.9,'almost all of it is off-piste: '+powder+' of '+checked);
 // The route loses height overall, as the map data says a descent does.
 assert.ok(elevation(...pts[0])-elevation(...pts.at(-1))>400);
});

test('a rider who follows the marked route from the summit reaches Nordals',()=>{
 for(const mode of ['fun','realistic']){
   const d=summit,c=openCourse(trails[d.guide],d),p=newRun(c,{mode});
   follow(c,p,marked(d),600);
   assert.ok(p.done,mode+': finished');
   assert.equal(p.where.kind,'finish');assert.equal(p.where.name,'Nordals');
   assert.ok(hypot(p.east-d.finish[0],p.north-d.finish[1])<60,'at the Nordals station');
   assert.ok(p.dist>2000&&p.dist<2900,mode+': rode '+p.dist+' m');
   assert.ok(p.time>120,mode+': a long descent, '+p.time+' s');
   assert.ok(abs(p.ground-surface(p.east,p.north))<1e-6);
 }
});

test('a rider who lets the skis run follows the real fall line and the run still ends',()=>{
 const d=summit,c=openCourse(trails[d.guide],d),p=newRun(c,{mode:'fun'});
 let warned=false,lowest=p.y;
 for(let i=0;i<120*900&&!p.done;i++){
   simulate(c,p,{});
   if(p.events.includes('edge'))warned=true;
   p.events.length=0;
   assert.ok(Number.isFinite(p.y)&&Number.isFinite(p.speed));
   lowest=min(lowest,p.y);
 }
 // The fall line from the summit leads away from the ski area, so without steering the
 // rider comes to the edge of the elevation data, or to a stop in a hollow, never further.
 assert.ok(lowest<d.height-150,'went a long way down');
 if(p.done){assert.ok(['edge','lift','finish'].includes(p.where.kind));if(p.where.kind==='edge')assert.ok(warned,'warned before the edge')}
 assert.ok(edgeDistance(p.east,p.north)>0,'still on the data');
});

test('the descent can be ridden on the steering sled from the summit',()=>{
 const d=summit,c=openCourse(trails[d.guide],d),p=newSled(c,{mode:'fun'});
 assert.ok(hypot(p.east-d.start[0],p.north-d.start[1])<1e-6,'the sled stands at the summit');
 for(let i=0;i<120*20;i++)stepSled(c,p,{tuck:true});
 assert.ok(p.dist>20,'it runs down the real slope: '+p.dist);
 assert.ok(p.ground<elevation(...d.start));
});

test('a piste run on the open mountain is unchanged by the descents',()=>{
 const t=trails[0],c=openCourse(t);
 assert.equal(c.trail,t);assert.equal(c.descent,null);
 const p=newRun(c,{mode:'fun'}),[e,n]=c.guide.xy(0,0);
 assert.ok(hypot(p.east-e,p.north-n)<1e-6);
 assert.ok(abs(angleDiff(p.heading,c.guide.bearing(0)))<1e-9);
});
