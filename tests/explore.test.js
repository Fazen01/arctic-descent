import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,highestPoint,extent} from '../src/earth.js';
import {measureTrails,trails,openCourse,newRun,simulate} from '../src/ski.js';
import {descents} from '../src/descents.js';
import {dropPoint,liftDirection,stationOrder,boardingDistance} from '../src/explore.js';
import {queue} from '../src/boarding.js';
import {lifts,liftGeometry} from '../src/lifts.js';
import {buildings} from '../src/resort.js';
import {cliff,coverWithStands,openWood} from '../src/landscape.js';
import {sceneryIn} from '../src/scenery.js';
import {coastDistance,fractureField} from '../src/ice.js';

const asset=name=>read(new URL('../assets/'+name,import.meta.url));
loadTerrain(asset('terrain.bin'));
measureTrails();
const runs=descents(),top=runs.find(d=>d.kind==='summit');
test('only an explicit Avalanche Escape starts a slide, even if an ordinary run has slide data',()=>{
 const escape=runs.find(d=>d.kind==='avalanche');
 assert.ok(escape);
 for(const d of [...runs,{...top,slide:escape.slide}]){
   const c=openCourse(trails[d.guide],d),p=newRun(c);
   assert.equal(!!p.escape,d.kind==='avalanche',d.name);
   assert.equal(!!p.slide,d.kind==='avalanche',d.name);
 }
 const c=openCourse(trails[top.guide],top),p=newRun(c);
 assert.ok(Math.abs(p.y-highestPoint().height)<1);
 for(let i=0;i<1200;i++)simulate(c,p,{steer:0,tuck:true});
 assert.ok(!p.slide&&!p.escape&&p.dist>5);
});
test('Explore crosses the finish and stops beside lift bases without ending, including a turn at the terrain edge',()=>{
 const c=openCourse(trails[0]),p=newRun(c);
 p.exploring=true;p.dist=180;
 for(const [x,y] of [c.finish,...lifts.map(l=>l.bottom)]){
   c.place(p,x,y,0,0);p.leavingFinish=false;
   assert.equal(c.arrive(p),false);
   assert.equal(p.where,null);
 }
 p.exploring=false;
 c.place(p,...c.finish,0,0);p.leavingFinish=false;
 assert.ok(c.arrive(p)&&p.where.kind==='finish');
 p.exploring=true;c.place(p,...extent.corners[0],0,0);
 assert.ok(!c.arrive(p)&&!p.where);
});
test('map numbering, station compass and Katterjåkk queue match the terrain',()=>{
 assert.deepEqual(new Set(stationOrder),new Set(lifts));
 for(const lift of lifts){
   const {east,north}=queue(lift),near=liftDirection({east,north:north-5,heading:0});
   assert.equal(near.lift,lift);assert.equal(near.arrow,'↑');assert.ok(near.metres<boardingDistance);
 }
 const house=buildings().find(h=>h.id===970732947),wheel=liftGeometry(stationOrder[0]).towers[0];
 assert.ok(Math.hypot(wheel.x-house.east,wheel.y-house.north)<25);
 assert.equal(dropPoint(house.east,house.north),null);
 assert.equal(dropPoint(wheel.x,wheel.y),null);
 assert.equal(dropPoint(...extent.corners[2]),null);
 assert.ok(Number.isFinite(dropPoint(...top.start).heading));
});
test('mapped woods supplement open vegetation only, and the cliff follows the surveyed line',()=>{
 const raw=asset('land.bin'),land=coverWithStands(raw);
 let supplemented=0;
 for(let i=0;i<land.length;i++)if(land[i]!==raw[i]){
   assert.ok(raw[i]===30||raw[i]===100);assert.equal(land[i],openWood);supplemented++;
 }
 assert.ok(supplemented>50);
 const cover=(x,y)=>land[Math.round(x/9+500)+1001*Math.round(y/9+500)];
 let woodlandTrees=0;
 for(let i=-7;i<11;i++)for(let j=0;j<9;j++){
   const tile=sceneryIn(i,j,cover);
   for(const tree of tile.trees){
     const code=cover(tree.east,tree.north);
     if(code===openWood)woodlandTrees++;
     assert.ok(![50,60,70,80].includes(code)&&tree.height<=790);
   }
 }
 assert.ok(woodlandTrees>0);
 const rocks=sceneryIn(-2,3,cover).rocks.filter(r=>r.mapped);
 assert.ok(rocks.length>=6);
 for(const r of rocks){
   assert.equal(r.height,elevation(r.east,r.north));
   assert.ok(Array.from({length:cliff.length},(_,s)=>cliff.at(s)).some(([x,y])=>Math.hypot(x-r.east,y-r.north)<.55));
 }
 // Smooth, snow-covered terrain alone cannot seed a field of isolated rocks.
 assert.deepEqual(sceneryIn(-8,-11,()=>70,()=>900).rocks,[]);
});
test('the eastern summit uses the fine elevation window with no voids',()=>{
 const raw=asset('east.bin');
 assert.equal(raw.length,769*1025*2);
 let summit=0;
 for(let offset=0;offset<raw.length;offset+=2){
   const h=raw.readInt16LE(offset)/10;
   assert.ok(h>400&&h<1500);
   const x=2048+(offset/2%769)*4,y=-4096+Math.floor(offset/1538)*4;
   if(Math.hypot(x-3880,y+1900)<100)summit=Math.max(summit,h);
 }
 assert.ok(summit>1360&&summit<1395);
});
test('ice has an inland distance gradient and repeatable fractures',()=>{
 const lake=new Uint8Array(49).fill(80);lake[3*7+1]=30;
 const field=coastDistance(lake,7);
 assert.equal(field[3*7+1],0);
 assert.equal(field[3*7+2],9);
 assert.ok(field[3*7+3]>field[3*7+2]);
 const f=fractureField().field;
 assert.ok(f.some(v=>v>100));assert.deepEqual(f,fractureField().field);
});
