import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeRelief,basin,skyline,width,height,columns,rows} from '../src/relief.js';
import {skyField} from '../src/daylight.js';

test('sky exposure distinguishes a ridge from a gully without darkening a uniform pitch',()=>{
 const n=96,centre=2*(n+1)*n/2;
 function sample(z){
   const bytes=skyField(z,n,12);
   return [...bytes.slice(centre,centre+2)];
 }
 assert.deepEqual(sample((x,y)=>825+x*.25-y*.5),[0,0]);
 const gully=sample((x,y)=>600+.29*Math.hypot(x,y));
 const ridge=sample((x,y)=>600-.29*Math.hypot(x,y));
 assert.ok(gully[0]>200&&gully[1]===0);
 assert.ok(ridge[1]>200&&ridge[0]===0);
 const bank=sample(x=>500+Math.max(0,x-78)*.6);
 assert.ok(bank[0]>0&&bank[0]<gully[0]);
});

test('both mountain windows fit side by side and keep the signed slope of a plane',()=>{
 assert.equal(basin.east,skyline.west);
 assert.equal(width,columns(basin)+columns(skyline));
 assert.equal(height,Math.max(rows(basin),rows(skyline)));
 const stride=96,buffer=new Uint8ClampedArray(stride*64*4);
 for(const [offset,step] of [[0,2],[64,4]]){
   const area={step,west:-64,east:64,south:-64,north:64};
   bakeRelief(buffer,stride,offset,area,(x,n)=>804+x/2-n/4);
   const k=4*(offset+(1+stride)*64/step);
   const gain=127/Math.hypot(1,.5,.25);
   assert.deepEqual([...buffer.slice(k,k+4)],[Math.round(128-gain/2),Math.round(128-gain/4),128,128]);
 }
 for(let y=0;y<64;y++)for(const x of [0,63,64,95])assert.equal(buffer[(stride*y+x)*4],0);
});
test('a gully and a ridge have opposite curvature even where their slope is the same',()=>{
 const sample=sign=>{
   const bytes=new Uint8ClampedArray(64*64*4);
   bakeRelief(bytes,64,0,{west:-64,east:64,south:-64,north:64,step:2},
     (x,y)=>820+sign*3*Math.exp(-((x*x+y*y)/96)));
   const k=(32*64+32)*4;
   return [...bytes.slice(k,k+4)];
 };
 for(const sign of [-1,1]){
   const [x,y,broad,fine]=sample(sign);
   assert.equal(x,128);assert.equal(y,128);
   assert.ok((broad-128)*sign>0&&(fine-128)*sign>0);
 }
});
