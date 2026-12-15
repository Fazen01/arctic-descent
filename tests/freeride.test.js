// The marked freeride lines of the map data, offered as off-piste descents (src/descents.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,covered,pistes,realLifts,angleDiff} from '../src/earth.js';
import {trails,measureTrails,openCourse,newRun,simulate} from '../src/ski.js';
import {descents,descentOf,freerideRules as F} from '../src/descents.js';
import {surface} from '../src/offpiste.js';
import osm from '../assets/pistes-osm.json' with {type:'json'};

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const {abs,hypot,atan2,max,min,round}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const lines=descents().filter(d=>d.kind==='freeride');
const wayOf=d=>pistes.find(p=>p.id===d.ways[0]);
// A rider who follows the line and keeps the speed down.
function follow(d,mode,seconds=400){
 const line=wayOf(d).line,pts=[];
 for(let s=0;s<=line.length;s+=5)pts.push(line.at(s));
 pts.push(d.finish);
 const c=openCourse(trails[d.guide],d),p=newRun(c,{mode});
 let k=0,off=0;
 for(let i=0;i<seconds*120&&!p.done;i++){
   while(k<pts.length-1&&hypot(pts[k][0]-p.east,pts[k][1]-p.north)<40)k++;
   simulate(c,p,{steer:clamp(angleDiff(atan2(pts[k][0]-p.east,pts[k][1]-p.north),p.heading)*2.5,-1,1),brake:p.speed>22});
   off=max(off,min(...pts.slice(max(0,k-12),k+1).map(q=>hypot(q[0]-p.east,q[1]-p.north))));
 }
 return {c,p,off};
}

test('the freeride descents are the real freeride lines of the map data, and no others',()=>{
 const summit=descentOf('nordalsfjall');
 // Every way of the data that is a freeride line, lies in the elevation data, is long enough
 // and leads downhill is offered once; the two that make up the summit descent are part of that.
 const expected=osm.pistes.filter(w=>{
   if(w.groomed||summit.ways.includes(w.id))return false;
   const p=pistes.find(q=>q.id===w.id);
   return w.points.every(q=>covered(...q))&&p.length>=F.shortest&&(p.topHeight-p.bottomHeight)/p.length>=F.grade;
 }).map(w=>w.id).sort();
 assert.deepEqual(lines.map(d=>d.ways[0]).sort(),expected);
 assert.ok(lines.length>=15&&lines.length<=40,'freeride lines offered: '+lines.length);
 assert.equal(new Set(lines.map(d=>d.id)).size,lines.length);
 // They come after the summit and before the avalanche escapes, the biggest drop first.
 const kinds=descents().map(d=>d.kind);
 assert.equal(kinds[0],'summit');
 assert.ok(kinds.lastIndexOf('freeride')<kinds.indexOf('avalanche'));
 for(let i=1;i<lines.length;i++)assert.ok(lines[i-1].drop>=lines[i].drop-1,'sorted by drop');
 const names=new Set([...realLifts.map(l=>l.name),...pistes.filter(p=>p.groomed&&p.name).map(p=>p.name),'Nordalsfjäll']);
 for(const d of lines){
   const p=wayOf(d),w=osm.pistes.find(w=>w.id===p.id);
   assert.equal(d.id,'freeride-'+p.id);assert.equal(w.difficulty,'freeride');assert.equal(d.ways.length,1);
   // From the top of the line to its bottom, as the elevation data has them.
   assert.deepEqual(d.start,p.top);assert.deepEqual(d.finish,p.bottom);
   const ends=[w.points[0],w.points.at(-1)].map(q=>q.join());
   assert.ok(ends.includes(d.start.join())&&ends.includes(d.finish.join()),'the ends are the ends of the way');
   assert.equal(d.height,round(elevation(...d.start)));assert.equal(d.end,round(elevation(...d.finish)));
   assert.ok(d.height>d.end&&d.drop===d.height-d.end&&d.drop>=F.shortest*F.grade-1,d.id+' drops '+d.drop+' m');
   assert.equal(d.length,p.length);assert.ok(d.length>=F.shortest);
   // The rider sets off along the line.
   const ahead=p.line.at(15);
   assert.ok(abs(angleDiff(d.heading,atan2(ahead[0]-d.start[0],ahead[1]-d.start[1])))<1e-9);
   // It has no name in the data, so it is described by real places or heights at its ends.
   assert.equal(w.name,null);
   const parts=d.name.replace(/, top to foot$/,'').replace(/^Beside /,'').split(' – ').map(s=>s.replace(/^near /,''));
   for(const part of parts)assert.ok(names.has(part)||/^\d+ m$/.test(part),d.id+': "'+part+'" in "'+d.name+'"');
   assert.equal(d.note,'Freeride line');
   assert.ok(trails[d.guide]&&!trails[d.guide].legs);
   const t=d.trail;
   assert.deepEqual(t.marked,[p.id]);assert.ok(t.mark&&!trails.includes(t));assert.equal(t.descent,'freeride');
 }
});

test('a freeride descent starts at the top of its line on the real ground, with the line in gold on the radar',()=>{
 for(const d of lines){
   const c=openCourse(trails[d.guide],d),p=newRun(c);
   assert.equal(c.descent,d);assert.equal(p.slide,undefined);assert.equal(p.escape,undefined);
   assert.ok(hypot(p.east-d.start[0],p.north-d.start[1])<1e-6);
   assert.ok(abs(p.y-surface(...d.start))<1e-6,'standing on the open ground');
   assert.ok(abs(angleDiff(p.heading,d.heading))<1e-9);
   // No false take-off from being put there.
   for(let i=0;i<120;i++)simulate(c,p,{});
   assert.equal(p.airs,0,d.id);
 }
 // The radar draws the run's own line in gold.
 const d=lines[0],c=openCourse(trails[d.guide],d),p=newRun(c),gold=[];
 const g=new Proxy({},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>{if(k==='strokeStyle'&&v==='#ffbf36')gold.push(v);o[k]=v;return true}});
 c.radar(g,p,216,420);
 assert.ok(gold.length>=1,'gold dashes for the line');
});

for(const mode of ['fun','realistic'])test('a rider who follows a freeride line reaches its bottom, '+mode,{timeout:120000},()=>{
 // The biggest, the longest, the shortest and the gentlest.
 const by=(f)=>lines.slice().sort((a,b)=>f(a)-f(b))[0];
 const picks=new Set([lines[0],by(d=>-d.length),by(d=>d.length),by(d=>d.drop/d.length)]);
 for(const d of picks){
   const {p,off}=follow(d,mode);
   assert.ok(p.done,d.id+' '+mode+': finished, '+round(p.toGo)+' m to go');
   assert.equal(p.where.kind,'finish',d.id);
   assert.ok(hypot(p.east-d.finish[0],p.north-d.finish[1])<3*F.radius,d.id+': ends at the bottom of the line');
   assert.ok(p.dist>d.length*.8&&p.dist<d.length*1.5,d.id+': rode '+round(p.dist)+' of '+d.length+' m');
   assert.ok(off<60,d.id+': stays on the line, at most '+round(off)+' m off');
   assert.ok(p.y<d.height-d.drop*.8,'and has come down');
 }
});
