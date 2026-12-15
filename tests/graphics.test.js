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
 assert.ok(shader.vertexShader.includes('snowLane=lane'));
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

test('camera answers speed, turns and rough snow within sane bounds',async()=>{
 const {sensed,cameraKick}=await import('../src/speed.js');
 // A run state without the feel values (a replay sample or lift ride) falls back to plain speed.
 assert.deepEqual(sensed({speed:5}),{rush:0,gees:0,rumble:0,near:0,thrill:0});
 assert.ok(sensed({speed:34}).rush>.95);
 assert.equal(sensed({speed:34,rush:.2}).rush,.2);
 const slow=cameraKick(sensed({speed:6,rush:.05}),1,false),fast=cameraKick(sensed({speed:34,rush:1.1}),1,false);
 assert.ok(fast.fov>slow.fov+10&&fast.fov<24,'view widens with speed');
 assert.ok(fast.pull>slow.pull);
 for(let t=0;t<40;t+=.37){
  const k=cameraKick({rush:1.3,gees:4,rumble:1,near:1,thrill:1},t,false);
  assert.ok(Math.abs(k.x)<.06&&Math.abs(k.y)<.06,'shake stays within a few centimetres');
  assert.ok(Math.abs(k.roll)<.09);
 }
 assert.ok(cameraKick({rush:1,gees:2,rumble:0,thrill:0},3,false).roll>0,'leans into a right turn');
 const still=cameraKick({rush:1.3,gees:0,rumble:1,near:1,thrill:1},7,true);
 assert.ok([still.x,still.y,still.pull,still.roll].every(v=>Math.abs(v)===0),'reduced motion removes the shake');
});

test('drawn ground matches the elevation data and every groomed piste is marked',async()=>{
 const {readFileSync}=await import('node:fs');
 const {loadTerrain,elevation,nearestPiste}=await import('../src/earth.js');
 const {trails,measureTrails,course}=await import('../src/ski.js');
 const {createTerrain,tileSize,laneAt}=await import('../src/terrain.js');
 loadTerrain(readFileSync(new URL('../assets/terrain.bin',import.meta.url)));
 measureTrails();
 const c=course(trails[0]),group=new T.Group(),terrain=createTerrain(c,new T.MeshBasicMaterial(),group);
 const [x,y]=c.xy(0,300);
 terrain.update(x,y,255,Infinity);
 const shown=group.children.filter(m=>m.visible);
 assert.ok(shown.length>40,'tiles around the rider');
 const fine=shown.filter(m=>m.receiveShadow),coarse=shown.filter(m=>!m.receiveShadow);
 assert.ok(fine.length>8&&coarse.length>20);
 // No tile is drawn twice and none overlap.
 const places=shown.map(m=>Math.floor(m.geometry.boundingSphere.center.x/tileSize)+','+Math.floor(-m.geometry.boundingSphere.center.z/tileSize));
 assert.equal(new Set(places).size,places.length);
 let onPiste=0,checked=0;
 const edgeHeights=new Map();
 for(const m of shown){
  const position=m.geometry.attributes.position,lane=m.geometry.attributes.lane,normal=m.geometry.attributes.normal;
  const step=m.receiveShadow?1:4,w=tileSize/step+1;
  for(let k=0;k<w*w;k+=m.receiveShadow?7:1){
   const east=position.getX(k),north=-position.getZ(k),height=position.getY(k),source=elevation(east,north);
   const outside=lane.getY(k);
   // Off the piste the ground is the elevation data itself. On it the drawn
   // ground is exactly the groomed surface the rider skis on.
   if(outside>18)assert.ok(Math.abs(height-source)<1e-3,'raw ground at '+east+','+north);
   else{
    const q=c.nearest(east,north);
    assert.ok(Math.abs(height-(q?c.height(q[0],q[1],source):source))<1e-3,'groomed ground at '+east+','+north);onPiste++;
   }
   assert.ok(normal.getY(k)>.2&&Math.abs(Math.hypot(normal.getX(k),normal.getY(k),normal.getZ(k))-1)<1e-3);
   checked++;
  }
  // Collect the corner heights: neighbours of the same detail must agree exactly.
  for(const k of [0,w-1,w*(w-1),w*w-1]){
   const id=step+':'+position.getX(k)+','+position.getZ(k);
   if(edgeHeights.has(id))assert.ok(Math.abs(edgeHeights.get(id)-position.getY(k))<1e-4,'seam at '+id);
   edgeHeights.set(id,position.getY(k));
  }
 }
 assert.ok(checked>5000&&onPiste>300);
 // The centre of the raced piste is groomed and dyed, deep snow is far outside any piste.
 const centre=laneAt(c,...c.xy(0,400));
 assert.ok(centre[1]<-10&&centre[3]===1);
 assert.ok(laneAt(c,...c.xy(c.span(400)+6,400))[1]>2,'beside the piste is powder');
 // Another real groomed piste is marked groomed, without the blue dye of the raced one.
 const other=trails[2],far=course(other).xy(0,500),lane=laneAt(c,...far);
 assert.ok(nearestPiste(...far));
 assert.ok(lane[1]<0&&lane[3]===0,'other piste groomed');
 // Moving on keeps the count of tiles bounded and never leaves a hole under the rider.
 for(let s=320;s<c.length;s+=90){
  const [e,n]=c.xy(0,s);
  terrain.update(e,n,255,2);
  const under=group.children.filter(m=>m.visible&&m.geometry.boundingSphere.center.distanceTo(new T.Vector3(e,m.geometry.boundingSphere.center.y,-n))<tileSize*.71);
  assert.ok(under.length>=1,'ground under the rider at '+s);
 }
 assert.ok(terrain.size<1200);
});

test('every kind of weather is fully described and the snow shader takes it',async()=>{
 const {weathers,gust,auroraPulse,airColor}=await import('../src/weather.js');
 const {snowWeather}=await import('../src/snow.js');
 assert.equal(weathers.length,4,'clear sky, low sun, snowfall, aurora');
 for(const w of weathers){
  for(const key of ['fog','sun','air'])assert.ok(Number.isInteger(w[key]),w.name+' '+key);
  for(const key of ['sunPower','airPower','sunHeight'])assert.ok(w[key]>0,w.name+' '+key);
  for(const key of ['fresh','blow','night','glow'])assert.ok(w[key]>=0&&w[key]<=1,w.name+' '+key);
 }
 assert.ok(weathers[1].sunHeight<weathers[0].sunHeight/2,'the low sun is low');
 assert.ok(weathers[2].reach>100&&weathers[2].sunPower<weathers[0].sunPower/2,'snowfall is close and flat');
 assert.equal(weathers[3].night,1);
 for(let t=0;t<400;t+=3.7){
  assert.ok(gust(t)>=0&&gust(t)<=1);
  assert.ok(auroraPulse(t)>.2&&auroraPulse(t)<=1);
 }
 // Only the aurora tints the light from the sky, and only toward green.
 const day=airColor(weathers[0],5).getHex(),night=airColor(weathers[3],5);
 assert.equal(day,weathers[0].air);
 assert.ok(night.g>new T.Color(weathers[3].air).g);
 const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
 snowShader(shader);
 assert.ok(shader.fragmentShader.includes('uniform vec4 snowWeather')&&shader.fragmentShader.includes('uniform vec4 snowLamp'));
 assert.ok(snowWeather.value.isVector4);
});

test('snowfall is only drawn when it snows, thins out in Performance mode and streaks with speed',async()=>{
 const {createSnowfall}=await import('../src/snowfall.js');
 const scene=new T.Scene(),snowfall=createSnowfall(scene,1000),camera=new T.PerspectiveCamera(58,16/9,.1,700);
 const uniforms=snowfall.flakes.material.uniforms,still=new T.Vector3(),fast=new T.Vector3(0,-6,-30);
 assert.equal(scene.children.length,1);
 assert.equal(snowfall.flakes.visible,false,'nothing before the first snowfall');
 snowfall.update(3,camera,still,720,0,false);
 assert.equal(snowfall.flakes.visible,false,'no flakes in other weather');
 snowfall.update(3,camera,still,720,1,false);
 assert.ok(snowfall.flakes.visible&&snowfall.flakes.geometry.instanceCount===1000);
 const drift=uniforms.flow.value.length();
 assert.ok(drift>.02&&drift<.2,'a standing rider sees flakes drift a few centimetres a frame');
 snowfall.update(3,camera,fast,720,1,false);
 assert.ok(uniforms.flow.value.length()>drift*5,'at speed they draw out into streaks');
 assert.ok(uniforms.flow.value.z>0,'and streak back past the rider');
 snowfall.update(3,camera,still,720,1,true);
 assert.ok(snowfall.flakes.geometry.instanceCount<700,'fewer flakes in Performance mode');
 assert.ok(uniforms.pixel.value>0&&uniforms.pixel.value<.01);
 for(const source of [snowfall.flakes.material.vertexShader,snowfall.flakes.material.fragmentShader])assert.ok(!/undefined|NaN/.test(source));
});
