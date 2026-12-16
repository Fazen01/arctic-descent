// The rider model's poses (src/rider.js): skiing, flips, a crash, the lifts and the snowboard.
// These run the real model code without a screen and measure where the body parts end up.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeRider,joint} from '../src/rider.js';
import {replayAt,newRun,simulate} from '../src/ski.js';
import {slope} from './helpers.js';

const flat=slope(()=>0,3000);
const base={x:0,s:0,y:0,yaw:0,tuck:0,air:0,lean:0,brake:0,crash:0,spring:0,speed:20,time:1.3,down:0};
// Pose a fresh model and let the eased lift poses settle.
function posed(state,ghost=false){
 const model=makeRider(new T.Scene(),ghost),p={...base,...state};
 for(let i=0;i<80;i++)model.update(p,flat);
 model.root.updateMatrixWorld(true);
 return model;
}
// Positions in the rider's own frame: x to their right, y up from the snow under the feet, -z ahead.
const local=(model,object)=>model.root.worldToLocal(object.getWorldPosition(new T.Vector3()));
const sound=model=>{let ok=true;model.root.updateMatrixWorld(true);model.root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))ok=false});return ok};
const hips=model=>model.parts.body.position.y;

test('a knee or elbow sits at both bone lengths from the joints it connects',()=>{
 const a=new T.Vector3(0,.84,.09),b=new T.Vector3(.17,.2,-.03),k=joint(a,b,.383,.383,new T.Vector3(0,0,-1));
 assert.ok(Math.abs(k.distanceTo(a)-.383)<1e-6&&Math.abs(k.distanceTo(b)-.383)<1e-6);
 assert.ok(k.z<Math.min(a.z,b.z),'the knee bends forward');
 // Out of reach: the limb is drawn straight, with the joint on the line between the ends.
 const far=new T.Vector3(0,-.4,0),straight=joint(a,far,.383,.383,new T.Vector3(0,0,-1));
 assert.ok(straight.distanceTo(a)+straight.distanceTo(far)-a.distanceTo(far)<1e-3);
 // Bending toward the line itself still gives a usable point.
 assert.ok(joint(a,b,.383,.383,b.clone().sub(a)).toArray().every(Number.isFinite));
});

test('the inside edges of the shovel tips stay apart in a full snowplough',()=>{
 const model=posed({brake:1,speed:0});
 for(const {ski,side} of model.parts.limbs){
   ski.updateMatrix();
   for(const [z,width] of [[-.978,.059],[-.93,.068],[-.88,.072]]){
     const edge=new T.Vector3(-side*width,0,z).applyMatrix4(ski.matrix);
     assert.ok(edge.x*side>.018,'ski tip crossed the centre line');
   }
 }
});

test('pushing off alternates unloaded skis without tucking or skating while coasting',()=>{
 const state={exploring:true,speed:2.6,tuck:1};
 const stroke=posed({...state,dist:Math.PI*.75/1.83}),next=posed({...state,dist:Math.PI*1.75/1.83});
 for(const [m,i] of [[stroke,1],[next,0]]){
   const lifted=m.parts.limbs[i],loaded=m.parts.limbs[1-i];
   assert.ok(lifted.recovery>.95&&loaded.recovery===0);
   assert.ok(lifted.ski.position.y>loaded.ski.position.y+.055);
   assert.ok(m.parts.body.position.x*loaded.side>0,'over gliding foot');
   assert.ok(hips(m)>hips(posed({tuck:1}))+.05);
 }
 const [l,r]=posed({...state,tuck:0,dist:1.28}).parts.limbs;
 assert.equal(l.recovery+r.recovery,0);
 assert.equal(l.ski.position.y,r.ski.position.y);
 assert.equal(l.ski.position.x,-r.ski.position.x);
});

test('a skier crouches in a tuck, leans into a turn and skates away from a standstill',()=>{
 const stand=posed({}),tuck=posed({tuck:1});
 assert.ok(hips(tuck)<hips(stand)-.08,'lower in a tuck');
 const right=posed({lean:.8,carve:1});
 assert.ok(right.parts.body.position.x>.1,'hips inside the turn');
 const [l,r]=right.parts.limbs;
 assert.ok(r.hand.position.y<l.hand.position.y,'inside hand lower');
 // Skating: the feet move apart and back in as the rider travels.
 const widths=[0,.4,.8,1.2,1.6].map(dist=>{const m=posed({speed:2.6,dist});return m.parts.limbs[1].ski.position.x-m.parts.limbs[0].ski.position.x});
 assert.ok(Math.max(...widths)-Math.min(...widths)>.04,'stride: '+widths.map(w=>w.toFixed(2)));
 const fast=[0,.8].map(dist=>posed({speed:20,dist}).parts.limbs[1].ski.position.x);
 assert.equal(fast[0],fast[1],'no skating at speed');
});

test('in a flip the rider tucks up small and holds the knees',()=>{
 const layout=posed({air:2.5}),flip=posed({air:2.5,pitch:2.2,pitchRate:6});
 const feet=m=>m.parts.limbs[0].ski.position.y;
 assert.ok(feet(flip)>feet(layout)+.15,'feet pulled up');
 for(const m of flip.parts.limbs)assert.ok(m.hand.position.distanceTo(m.thigh.position)<.2,'hand at the knee');
 // A replayed flip has no rates: the angle alone tucks the ghost.
 const ghost=posed({air:2.5,pitch:3.1},true);
 assert.ok(feet(ghost)>feet(layout)+.15);
 assert.ok(sound(flip)&&sound(ghost));
});

test('a crash throws the limbs about and leaves the rider flat on the snow',()=>{
 const at=time=>posed({down:.6,pitch:1.2,pitchRate:5,crash:2,wreck:{time}}).parts.limbs.map(m=>m.hand.position.clone());
 const a=at(.3),b=at(.5);
 assert.ok(a[0].distanceTo(b[0])+a[1].distanceTo(b[1])>.1,'arms move during the tumble');
 for(const [name,state] of Object.entries({back:{pitch:Math.PI/2},front:{pitch:-Math.PI/2},side:{roll:Math.PI/2},other:{roll:-Math.PI/2}})){
  const model=posed({down:1,pitchRate:0,rollRate:0,crash:1.5,wreck:{time:2},...state});
  assert.ok(sound(model),name);
  // Nothing of the rider is far under the snow or left standing in the air.
  const box=new T.Box3();
  for(const m of model.parts.limbs)for(const part of [m.thigh,m.calf,m.upper,m.arm,m.hand])box.expandByPoint(part.getWorldPosition(new T.Vector3()));
  box.expandByPoint(model.parts.head.getWorldPosition(new T.Vector3()));
  assert.ok(box.min.y>-.25&&box.max.y<.75,name+' lies between '+box.min.y.toFixed(2)+' and '+box.max.y.toFixed(2));
 }
});

test('on a chairlift the rider sits, on a drag lift they stand and hold on',()=>{
 const stand=posed({});
 const chair=posed({onLift:{kind:'chair',seated:true,phase:'ride',look:0},air:3,tuck:.3});
 assert.ok(Math.abs(hips(chair)-.665)<.02,'hips on the seat: '+hips(chair));
 for(const m of chair.parts.limbs){
  // Thighs lie level and the lower legs hang down in front of the seat.
  const knee=m.calf.position.clone().add(new T.Vector3(0,1,0).applyQuaternion(m.calf.quaternion).multiplyScalar(m.calf.scale.y));
  assert.ok(Math.abs(knee.y-hips(chair))<.14,'level thigh');
  assert.ok(m.ski.position.z<-.25&&m.ski.position.y>.05,'feet hang ahead');
  assert.ok(m.hand.position.y<hips(chair)+.3,'hands in the lap');
 }
 // Looking round turns head and shoulders, not the whole rider on the seat.
 const looking=posed({onLift:{kind:'chair',seated:true,phase:'ride',look:.9},air:3,yaw:.65});
 const facing=m=>new T.Vector3(0,0,-1).applyQuaternion(m.root.quaternion);
 assert.ok(facing(looking).angleTo(facing(chair))<.35);
 assert.ok(Math.abs(looking.parts.head.rotation.y)>.4);
 // Free ski stores yaw in the mountain frame, including on a chair.
 for(const gear of ['ski','board']){
   const seated=posed({gear,yaw:2.13,onLift:{kind:'chair',phase:'ride',bearing:2.13}});
   assert.ok(facing(seated).angleTo(new T.Vector3(Math.sin(2.13),0,-Math.cos(2.13)))<.02);
   if(gear==='board')assert.ok(seated.parts.deck.position.z<-.3);
 }
 // Before the chair arrives and after getting off, the rider stands.
 const waiting=posed({onLift:{kind:'chair',seated:false,phase:'wait',look:0}});
 assert.ok(hips(waiting)>.75);
 const tbar=posed({onLift:{kind:'tbar',seated:false,phase:'ride',look:0},speed:2.9});
 assert.ok(hips(tbar)>=hips(stand)&&tbar.parts.body.rotation.x>stand.parts.body.rotation.x+.2,'stands upright, not in a skiing crouch');
 assert.ok(tbar.parts.limbs[1].hand.position.distanceTo(new T.Vector3(.33,1.08,-.02))<.03,'right hand on the stem');
 const button=posed({onLift:{kind:'platter',seated:false,phase:'ride',look:0},speed:2.9});
 for(const m of button.parts.limbs)assert.ok(Math.abs(m.hand.position.x)<.08&&m.hand.position.z<-.2,'both hands on the stem in front');
 assert.ok(sound(chair)&&sound(tbar)&&sound(button));
});

test('a snowboarder stands low with knees out, leads with one arm and grabs the board in a big air',()=>{
 const rider=posed({gear:'board',stance:0,edge:0}),skier=posed({});
 assert.ok(hips(rider)<hips(skier));
 const [left,right]=rider.parts.limbs;
 const kneeX=m=>m.calf.position.x+new T.Vector3(0,1,0).applyQuaternion(m.calf.quaternion).x*m.calf.scale.y;
 assert.ok(kneeX(left)<left.ski.position.x-.01&&kneeX(right)>right.ski.position.x+.01,'knees out over the toes');
 // Regular: the left arm leads and is held lower than the trailing one. Switch swaps them.
 assert.ok(left.hand.position.y>right.hand.position.y);
 const swapped=posed({gear:'board',stance:Math.PI,switch:true}).parts.limbs;
 assert.ok(swapped[0].hand.position.y<swapped[1].hand.position.y);
 // Heel side sits back, toe side leans in over the toes.
 assert.ok(posed({gear:'board',stance:0,lean:-.8,edge:-1}).parts.body.position.z>posed({gear:'board',stance:0,lean:.8,edge:1}).parts.body.position.z+.1);
 const grab=posed({gear:'board',stance:0,air:2});
 const trailing=grab.parts.limbs[1],feet=trailing.ski.position.y;
 assert.ok(feet>.1,'board pulled up');
 assert.ok(trailing.hand.position.y-feet<.2&&trailing.hand.position.z<-.1,'hand on the toe edge');
 assert.ok(sound(rider)&&sound(grab));
});

test('the model stays sound through a whole ride, its replay and every odd state',()=>{
 const c=slope(s=>-.25*s+3*Math.sin(s*.05),4000),model=makeRider(new T.Scene()),ghost=makeRider(new T.Scene(),true);
 for(const gear of ['ski','board']){
  const p=newRun(c,{gear,rocket:true});
  for(let i=0;i<1500;i++){
   simulate(c,p,{steer:Math.sin(i*.02),tuck:i%400<200,brake:i%700>640,jump:i%300===0,flip:i%600<300?1:0,boost:i%500<60});
   if(i%7===0){model.update(p,c);assert.ok(sound(model),gear+' step '+i)}
  }
  for(let t=0;t<p.time-1;t+=.37){
   const sample=replayAt(p.record,t);
   if(sample){sample.gear=gear;ghost.update(sample,c);assert.ok(sound(ghost),gear+' replay '+t)}
  }
 }
 for(const state of [{down:.5},{pitch:7,roll:9},{speed:0},{air:40},{lean:3},{onLift:{kind:'tbar',phase:'fall'},crash:1.3},{gear:'board',down:1,roll:1.57}]){
  model.update({...base,...state},flat);assert.ok(sound(model),JSON.stringify(state));
 }
});

test('on a snowmobile or a sled the rider sits on the seat, feet on the rests and hands on the steering',async()=>{
 const {mounts,makeSnowmobile,makeSled,hull}=await import('../src/machines.js');
 const vehicle=(kind,more={})=>({kind,v:10,steer:0,throttle:.5,brake:0,pitch:0,bank:0,travel:1,...more});
 for(const kind of ['snowmobile','sled']){
  const mount=mounts[kind],rider=posed({vehicle:vehicle(kind)});
  assert.ok(Math.abs(hips(rider)-mount.hip[1])<.04,kind+' hips on the seat');
  for(const m of rider.parts.limbs){
   assert.ok(m.ski.position.distanceTo(new T.Vector3(m.side*mount.foot[0],mount.foot[1],mount.foot[2]))<1e-6,kind+' foot on its rest');
   assert.ok(m.hand.position.distanceTo(new T.Vector3(m.side*mount.grip[0],mount.grip[1],mount.grip[2]))<.02,kind+' hand on the grip');
   assert.equal(m.pole.visible,false,'no poles on a machine');
  }
  // Turning the bars or the wheel moves the hands with them.
  const turned=posed({vehicle:vehicle(kind,{steer:1})});
  const [left,right]=turned.parts.limbs;
  assert.ok(left.hand.position.distanceTo(rider.parts.limbs[0].hand.position)>.05,kind+' hands follow the steering');
  assert.ok(Math.abs(left.hand.position.distanceTo(right.hand.position)-rider.parts.limbs[0].hand.position.distanceTo(rider.parts.limbs[1].hand.position))<1e-6,'and stay the same distance apart');
  assert.ok(sound(rider)&&sound(turned));
  // Thrown off, the rider tumbles like anyone else.
  const thrown=posed({down:1,pitch:1.57,pitchRate:0,crash:1.5,wreck:{time:2},vehicle:vehicle(kind)});
  assert.ok(hips(thrown)>.6,'no longer folded onto the seat');
 }
 // A sled is pushed along with the feet when it is slow.
 const walking=[1,1.3].map(travel=>posed({vehicle:vehicle('sled',{walking:true,travel})}).parts.limbs[0].ski.position.z);
 assert.notEqual(walking[0],walking[1]);
 // The models: the steering turns, the track runs, and every part is a sound shape.
 const mobile=makeSnowmobile(),sled=makeSled();
 const snapshot=model=>{
   model.group.updateMatrixWorld(true);const all=[];
   model.group.traverse(o=>{
     all.push(...o.matrixWorld.elements);
     if(o.isInstancedMesh)all.push(...o.instanceMatrix.array);
   });
   return all;
 };
 for(const [model,name] of [[mobile,'snowmobile'],[sled,'sled']]){
  model.set(vehicle(name),0,0);const straight=snapshot(model);
  model.set(vehicle(name,{steer:1}),0,0);const steered=snapshot(model);
  model.set(vehicle(name,{travel:1.07}),0,0);const rolled=snapshot(model);
  assert.ok(straight.every(Number.isFinite)&&steered.every(Number.isFinite));
  assert.ok(straight.some((v,i)=>Math.abs(v-steered[i])>.01),name+' steers');
  if(name==='snowmobile')assert.ok(straight.some((v,i)=>Math.abs(v-rolled[i])>.01),'the track runs');
  // Parts that share a material are fused, so a machine is a few dozen meshes of many triangles.
  let meshes=0,triangles=0;
  model.group.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite))}});
  assert.ok(meshes>8&&meshes<45&&triangles>400,name+' has '+meshes+' meshes, '+triangles+' triangles');
  // It stands on the snow: nothing far below it, and it is about as long as the real thing.
  const size=new T.Box3().setFromObject(model.group);
  assert.ok(size.min.y>-.05&&size.min.y<.05,name+' rests on the snow: '+size.min.y);
  const length=size.max.z-size.min.z;
  assert.ok(name==='snowmobile'?length>2.6&&length<3.2:length>1.1&&length<1.6,name+' is '+length.toFixed(2)+' m long');
 }
 // The sled leans over when a hard turn lifts a runner.
 sled.set(vehicle('sled'),0,1);
 assert.ok(sled.group.children.find(o=>o.isGroup).rotation.z<-.2);
 const shell=hull([[0,.3,0,.4],[1,.2,.1,.3]],8);
 assert.equal(shell.attributes.position.count,16);
 assert.ok(shell.index.count>=3*(16+12));
});
