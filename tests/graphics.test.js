import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {snowField,snowShader,snowMaterial} from '../src/snow.js';
import {createTracks} from '../src/tracks.js';

test('snow detail texture tiles and uses its full range',()=>{
 const size=64,data=snowField(size);
 assert.equal(data.length,size*size*4);
 const channel=k=>Array.from({length:size*size},(_,i)=>data[4*i+k]);
 for(const k of [0,1,2]){
  const values=channel(k);
  assert.ok(Math.min(...values)<40&&Math.max(...values)>215,'channel '+k+' range');
 }
 // Height must wrap smoothly: the step across the seam is no larger than steps inside.
 const height=(x,y)=>data[4*(((y+size)%size)*size+(x+size)%size)+2];
 let inside=0,seam=0;
 for(let y=0;y<size;y++){
  for(let x=1;x<size;x++)inside=Math.max(inside,Math.abs(height(x,y)-height(x-1,y)));
  seam=Math.max(seam,Math.abs(height(0,y)-height(size-1,y)),Math.abs(height(y,0)-height(y,size-1)));
 }
 assert.ok(seam<=inside+2,'seam '+seam+' against '+inside);
});

test('snow shader fits the three.js Lambert shader',()=>{
 const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
 snowShader(shader);
 for(const word of ['snowMap','Corduroy','crystals','relief'])assert.ok(shader.fragmentShader.includes(word),word);
 assert.ok(shader.vertexShader.includes('piste=vec4(position.xz,uv)'));
 assert.throws(()=>snowShader({uniforms:{},vertexShader:'void main(){}',fragmentShader:'void main(){}'}));
 const material=snowMaterial();
 assert.ok(material.vertexColors&&material.transparent);
 material.dispose();
});

test('tracks join into strokes, break on lift and wrap around the ring',()=>{
 const group=new T.Group(),tracks=createTracks(group,8),ski=tracks.emitter(.2);
 const mark=(e,n)=>ski.mark([e-.05,100,-n],[e+.05,100,-n],.5);
 mark(0,0);
 assert.equal(tracks.count,0,'one cross-section is not a track yet');
 mark(0,.1);
 assert.equal(tracks.count,0,'closer than the spacing');
 mark(0,1);mark(0,2);
 assert.equal(tracks.count,2);
 ski.lift();mark(0,3);
 assert.equal(tracks.count,2,'a lift starts a new stroke');
 mark(0,4);mark(50,50);mark(50,51);
 assert.equal(tracks.count,4,'a jump in position is not bridged');
 for(let i=0;i<20;i++)mark(50,52+i);
 assert.equal(tracks.count,24);
 const position=tracks.mesh.geometry.attributes.position,track=tracks.mesh.geometry.attributes.track;
 assert.equal(position.count,8*6);
 // The slot of the newest quad holds its sequence number and both edges.
 const slot=(24-1)%8;
 assert.equal(track.getZ(slot*6),23);
 assert.equal(track.getX(slot*6),-1);assert.equal(track.getX(slot*6+2),1);
 assert.ok(Math.abs(position.getY(slot*6)-100.03)<1e-4);
 tracks.reset();
 assert.equal(tracks.count,0);
 assert.ok(position.array.every(v=>v===0));
});
