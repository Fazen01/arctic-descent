// The look of the avalanche (src/avalancheview.js): the helpers that say where a point lies in
// a slide, and the meshes built from a slide state. Runs without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import {loadTerrain,elevation,covered} from '../src/earth.js';
import {slideAt,traceSlide,createAvalancheView} from '../src/avalancheview.js';

loadTerrain(readFileSync(new URL('../assets/terrain.bin',import.meta.url)));
// A straight slide heading north from the origin, 10 m either side, on a made-up flat slope.
const straight=(head=100,tail=40)=>({state:'run',time:3,step:5,head,tail,speed:18,depth:2,
 path:Array.from({length:41},(_,i)=>({east:0,north:i*5,width:10}))});
const flat=()=>100;

test('a point is placed along and across a slide, ahead of or behind its front',()=>{
 const s=straight();
 const mid=slideAt(s,4,60);
 assert.ok(Math.abs(mid.along-60)<1e-6&&Math.abs(mid.across-4)<1e-6&&mid.width===10);
 assert.equal(mid.inside,true);
 assert.ok(Math.abs(mid.ahead+40)<1e-6,'the front passed 40 m ago');
 assert.equal(slideAt(s,-4,60).across,-4,'left of the centre line is negative');
 assert.equal(slideAt(s,14,60).inside,false,'beside the slide');
 const below=slideAt(s,0,150);
 assert.equal(below.inside,false);assert.ok(Math.abs(below.ahead-50)<1e-6,'50 m before the front arrives');
 const above=slideAt(s,0,20);
 assert.equal(above.inside,false,'the snow there has come to rest');assert.equal(above.covered,true);
 assert.equal(slideAt(s,0,-30).covered,false,'above the crown');
});

test('a traced slide runs down the real fall line and widens',()=>{
 // Nordalsfjäll: start below the summit on its north-east face.
 const path=traceSlide(-1500,-1480,{length:400,step:5,width:15});
 assert.ok(path.length>40,'it runs: '+path.length+' points');
 const heights=path.map(p=>elevation(p.east,p.north));
 for(let i=6;i<heights.length;i+=6)assert.ok(heights[i]<heights[i-6]+.5,'downhill at '+i);
 assert.ok(heights[0]-heights.at(-1)>40,'drops '+(heights[0]-heights.at(-1)).toFixed(0)+' m');
 for(let i=1;i<path.length;i++){
  assert.ok(Math.abs(Math.hypot(path[i].east-path[i-1].east,path[i].north-path[i-1].north)-5)<1e-6,'even spacing');
  assert.ok(path[i].width>path[i-1].width);
 }
 // It ends where the ground levels out, and never leaves the elevation data.
 const long=traceSlide(-1500,-1480,{length:6000});
 assert.ok(long.length<1200,'stops on the flat after '+long.length*5+' m');
 for(const p of long)assert.ok(covered(p.east,p.north,15));
 const flat=traceSlide(0,0,{ground:()=>500});
 assert.ok(flat.length<12,'no slide on level ground');
});

test('the avalanche is drawn only where the slide has been, and stays sound',()=>{
 const scene=new T.Scene(),view=createAvalancheView(scene),s=straight(100,40);
 view.update(null,.016,flat);
 assert.equal(view.active,false);
 view.update(s,.016,flat);
 assert.equal(view.active,true);
 const sheet=view.group.children.find(o=>o.isMesh&&o.geometry.attributes.color&&!o.isInstancedMesh);
 const position=sheet.geometry.attributes.position,finite=a=>Array.from(a).every(Number.isFinite);
 let raised=0,beyond=-Infinity;
 for(let i=0;i<position.count;i++){
  const north=-position.getZ(i),up=position.getY(i)-100;
  if(north>106)beyond=Math.max(beyond,up);
  if(north>50&&north<90)raised=Math.max(raised,up);
 }
 assert.ok(raised>.8&&raised<5,'moving snow stands '+raised.toFixed(2)+' m deep');
 assert.ok(beyond<0,'nothing shows ahead of the front');
 // Run it on: cloud and blocks appear, every number stays finite.
 for(let i=0;i<240;i++){
  s.time+=1/60;s.head=Math.min(200,s.head+s.speed/60);s.tail=Math.max(0,s.head-60);
  if(s.head>=200){s.state='settle';s.speed=0;s.tail=Math.min(s.head,s.tail+1)}
  view.update(s,1/60,flat,i%4,{color:new T.Color(0xb0cce6),far:445});
 }
 const cloud=view.group.children.find(o=>o.geometry?.attributes.centre),blocks=view.group.children.find(o=>o.isInstancedMesh);
 assert.ok(finite(position.array)&&finite(sheet.geometry.attributes.normal.array)&&finite(sheet.geometry.attributes.color.array));
 assert.ok(finite(cloud.geometry.attributes.centre.array)&&finite(cloud.geometry.attributes.look.array)&&finite(blocks.instanceMatrix.array));
 const look=cloud.geometry.attributes.look.array;
 let puffs=0;for(let i=1;i<look.length;i+=4)if(look[i]>0)puffs++;
 assert.ok(puffs>20,'a powder cloud of '+puffs+' puffs');
 // A new path replaces the old meshes, and no slide hides everything.
 view.update(straight(10,0),.016,flat);
 assert.equal(view.group.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.color).length,1);
 view.update(null,.016,flat);
 assert.equal(view.active,false);
});
