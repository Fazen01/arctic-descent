// Scenery over the whole detailed area (src/scenery.js): what stands where, from the land
// cover data, and that it keeps off the pistes, lifts, road and railway.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {buildings,obstructs} from '../src/resort.js';
import {readFileSync} from 'node:fs';
import {loadTerrain,elevation,covered,nearestPiste,pistes,liftLines,village,extent,byInfrastructure} from '../src/earth.js';
import {sceneryIn,sceneryTile,clearOf,fixedScenery,createScenery,birchShape,scrubShape,rockShape,gradeColors,windExposure} from '../src/scenery.js';

loadTerrain(readFileSync(new URL('../assets/terrain.bin',import.meta.url)));
const cover=readFileSync(new URL('../assets/land.bin',import.meta.url));
// The same lookup as landClass in src/range.js, which Node cannot import (it bundles the file).
const landClass=(x,y)=>Math.abs(x)>4500||Math.abs(y)>4500?0:cover[Math.round(y/9+500)*1001+Math.round(x/9+500)];
const tiles=[];
for(let i=Math.floor(extent.west/sceneryTile);i<=Math.floor(extent.east/sceneryTile);i++)for(let j=Math.floor(extent.south/sceneryTile);j<=Math.floor(extent.north/sceneryTile);j++)tiles.push([i,j]);
const all=tiles.map(([i,j])=>({i,j,...sceneryIn(i,j,landClass)}));

test('a tile always holds the same scenery, inside its own bounds and inside the elevation data',()=>{
 let things=0;
 for(const t of all.filter((_,k)=>k%7===0)){
  assert.deepEqual(sceneryIn(t.i,t.j,landClass),{trees:t.trees,bushes:t.bushes,rocks:t.rocks});
  for(const item of [...t.trees,...t.bushes,...t.rocks]){
   things++;
   assert.ok(item.east>=t.i*sceneryTile&&item.east<(t.i+1)*sceneryTile&&item.north>=t.j*sceneryTile&&item.north<(t.j+1)*sceneryTile);
   assert.ok(covered(item.east,item.north,5));
   assert.ok(Math.abs(item.height-elevation(item.east,item.north))<1e-9,'stands on the real ground');
  }
 }
 assert.ok(things>2000,things+' things checked');
});

test('birch grows where the land cover maps trees, scrub on the low heath, rock on bare and steep ground',()=>{
 const trees=all.flatMap(t=>t.trees),bushes=all.flatMap(t=>t.bushes),rocks=all.flatMap(t=>t.rocks);
 assert.ok(trees.length>4000&&trees.length<20000,trees.length+' trees');
 let inStand=0;
 for(const tree of trees){
  const near=[[0,0],[10,0],[-10,0],[0,10],[0,-10]].some(([a,b])=>landClass(tree.east+a,tree.north+b)===10);
  assert.ok(near,'a tree stands in or beside mapped tree cover');
  if(landClass(tree.east,tree.north)===10)inStand++;
  assert.ok(tree.tall>.8&&tree.tall<5.7);
 }
 assert.ok(inStand>trees.length*.8);
 // Trees are smaller toward the tree line.
 const mean=list=>list.reduce((s,t)=>s+t.tall,0)/list.length;
 assert.ok(mean(trees.filter(t=>t.height>640))<mean(trees.filter(t=>t.height<540))*.85);
 assert.ok(bushes.length>500);
 for(const bush of bushes){assert.equal(landClass(bush.east,bush.north),30);assert.ok(bush.height<=840)}
 const solid=rocks.filter(r=>r.solid);
 assert.ok(solid.length>300&&rocks.length>solid.length*2,solid.length+' rocks to hit, '+rocks.length+' in all');
 for(const r of rocks){assert.notEqual(landClass(r.east,r.north),80,'no rock out on a lake');assert.equal(r.solid,r.size>=.45)}
 // Nothing grows on a lake.
 for(const item of [...trees,...bushes])assert.notEqual(landClass(item.east,item.north),80);
});

test('exposure favours ridges over hollows and clear windward ground over a sheltered pocket',()=>{
 const lip=(x,y)=>700-.004*(x*x+y*y),basin=(x,y)=>1400-lip(x,y);
 const score=h=>windExposure(h,0,0,.2,.1);
 assert.ok(score(lip)>score(basin));
 assert.ok(score(lip)>score((x,y)=>lip(x,y)+(x< -12?6:0)));
 const near=all.flatMap(t=>t.rocks).filter(r=>r.shoulder&&r.solid&&nearestPiste(r.east,r.north)?.piste.number===7);
 assert.ok(near.length>2&&near.length<70,'a few ledges beside Blåbärsbacken');
 for(const r of near)assert.ok(clearOf(r.east,r.north,r.size+1));
});

test('nothing solid stands on a groomed piste, under a lift, on the road or the railway, or in a building',()=>{
 const solid=all.flatMap(t=>[...t.trees.map(x=>({...x,r:.16})),...t.rocks.filter(r=>r.solid).map(x=>({...x,r:x.size*.55}))]);
 for(const item of solid){
  const hit=nearestPiste(item.east,item.north);
  assert.ok(!hit||Math.abs(hit.x)-item.r>hit.piste.halfWidth+1,'beside the piste, not on it');
  assert.ok(clearOf(item.east,item.north,0));
 }
 // Check the lines themselves, point by point, against everything that is solid.
 const cell=16,index=new Map();
 for(const item of solid){const k=Math.floor(item.east/cell)+4096*Math.floor(item.north/cell);if(!index.has(k))index.set(k,[]);index.get(k).push(item)}
 const nearestGap=(e,n)=>{
  let gap=Infinity;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const item of index.get(Math.floor(e/cell)+a+4096*(Math.floor(n/cell)+b))??[])gap=Math.min(gap,Math.hypot(item.east-e,item.north-n)-item.r);
  return gap;
 };
 for(const line of liftLines)for(let d=0;d<=line.length;d+=3)assert.ok(nearestGap(...line.at(d))>3,'clear under the lift');
 for(const line of village.lines)for(let d=0;d<=line.length;d+=3)assert.ok(nearestGap(...line.at(d))>2,'clear on the road and the railway');
 for(const [x,y,size] of village.houses)assert.ok(nearestGap(x,y)>size,'clear of the buildings');
 assert.equal(clearOf(...liftLines[0].at(100)),false);
});

test('every real building, the road, the railway and every groomed piste is in the list of built things',()=>{
 const fixed=fixedScenery();
 const count=key=>[...fixed.values()].reduce((s,t)=>s+t[key].length,0);
 const houses=[...fixed.values()].flatMap(t=>t.houses);
 assert.equal(count('houses'),buildings().length);
 assert.equal(new Set(houses.map(h=>h.id)).size,houses.length);
 assert.ok(houses.length>=60);
 assert.ok(houses.every(h=>!obstructs(h)));
 assert.ok(count('pieces')>village.lines.reduce((s,l)=>s+l.length,0)/5*.9);
 // Poles line both sides of each groomed piste, each one on its edge.
 const groomed=pistes.filter(p=>p.groomed&&p.path);
 assert.ok(count('poles')>groomed.reduce((s,p)=>s+p.length,0)/18*1.2);
 const ids=new Set();
 for(const t of fixed.values())for(const pole of t.poles){
  ids.add(pole.piste);
  const hit=nearestPiste(pole.east,pole.north);
  assert.ok(hit&&Math.abs(Math.abs(hit.x)-hit.halfWidth)<2.5,'on the edge of a piste: '+hit?.x);
  assert.ok(pole.grade>=0&&pole.grade<gradeColors.length);
  assert.ok(!byInfrastructure(pole.east,pole.north,1.3));
 }
 assert.ok(ids.size>=groomed.length-2,ids.size+' of '+groomed.length+' pistes have poles');
 // One name sign for each named piste, with its number as printed on the resort map.
 const signs=[...fixed.values()].flatMap(t=>t.signs).map(s=>s.label);
 for(const t of fixed.values())for(const s of t.signs){
   assert.ok(clearOf(s.east,s.north,2.4),s.label);
   for(const d of [-1.8,1.8])assert.ok(clearOf(s.east+d*Math.cos(s.heading),s.north-d*Math.sin(s.heading),.54),s.label);
 }
 assert.equal(new Set(signs).size,signs.length);
 for(const name of ['1   Skimastern','2   Kanan','14   Smygarn','7   Blåbärsbacken'])assert.ok(signs.includes(name),name+' in '+signs.join(' | '));
});

test('tiles are built around the rider, their trees and rocks become solid once, and the shapes are sound',()=>{
 for(const [geometry,low] of [[birchShape(3),-.1],[scrubShape(),-.1],[rockShape(2,1),-1],[rockShape(3,0),-1]]){
  const p=geometry.attributes.position;
  assert.ok(p.count>30&&p.count%3===0&&Array.from(p.array).every(Number.isFinite));
  assert.equal(geometry.attributes.color.count,p.count);
  geometry.computeBoundingBox();
  // Trees and scrub stand a metre tall from the snow; a rock is sunk half into it.
  assert.ok(geometry.boundingBox.min.y>=low&&geometry.boundingBox.min.y<0&&geometry.boundingBox.max.y<1.3&&geometry.boundingBox.max.y>.5);
 }
 // A stand-in for what mountain.js hands over.
 class Batch{constructor(){this.pos=[]}line(){this.pos.push(0)}box(){this.pos.push(0)}mesh(m){return new T.Mesh(new T.BufferGeometry(),m)}}
 const drawn={cabins:0,roads:0,signs:0};
 const kit={material:new T.MeshLambertMaterial(),landClass,height:elevation,Batch,cabin:()=>drawn.cabins++,roadPiece:()=>drawn.roads++,sign:()=>drawn.signs++};
 const course={},group=new T.Group(),scenery=createScenery(course,group,kit,[]);
 // Katterjåkk, at the bottom of the lifts: woods, buildings, the road and the railway.
 const [x,y]=liftLines[1].at(0);
 scenery.update(x,y,445);
 const built=[...scenery.tiles.values()].filter(t=>t.group).length;
 assert.ok(built>=36,built+' tiles in sight');
 assert.ok(drawn.cabins>3&&drawn.roads>50,JSON.stringify(drawn));
 const count=()=>[...course.hazards.values()].reduce((s,list)=>s+list.length,0);
 const marks=count();
 assert.ok(marks>200,marks+' solid things');
 const trees=[...course.hazards.values()].flat().filter(h=>h.kind==='tree');
 assert.ok(trees.length>100&&trees.every(t=>t.r<.3));
 // Moving on makes more tiles a few at a time, and coming back marks nothing twice.
 scenery.update(x+900,y,445,50);
 for(let i=0;i<200&&scenery.pending;i++)scenery.update(x+900,y,445,50);
 assert.equal(scenery.pending,0);
 const further=count();
 scenery.update(x,y,445,50);
 const again=createScenery(course,new T.Group(),kit,[]);
 again.update(x,y,445);
 assert.equal(count(),further);
 // Far tiles are switched off, near ones on.
 const shown=[...scenery.tiles.values()].filter(t=>t.group?.visible);
 assert.ok(shown.length>20&&shown.every(t=>Math.hypot(t.x-x,t.y-y)<445+sceneryTile));
});
