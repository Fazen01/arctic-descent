import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeRider} from '../src/rider.js';
import {crash,fallen} from '../src/crash.js';
import {stepRagdoll} from '../src/ragdoll.js';
import {newRun} from '../src/ski.js';
import {slope} from './helpers.js';
import {boardStance} from '../src/boardlook.js';
import {guestLook} from '../src/kit.js';

const c={...slope(s=>-.31*s,3000),axis:0};
test('different guest jackets and heights survive reuse without recolouring the player',()=>{
 const player=makeRider(new T.Scene()),guest=makeRider(new T.Scene(),false,true);
 const colours=model=>{
   const set=new Set();
   model.root.traverse(o=>{const rgb=o.geometry?.attributes.color;if(rgb)for(let i=0;i<rgb.count;i++)set.add(new T.Color().fromBufferAttribute(rgb,i).getHex())});
   return set;
 };
 const original=colours(player),heights=[],styles=new Set(),shapes=new Set();
 for(let i=0;i<12;i++){
   const coat=0xd82517;
   guest.dress(coat,i);
   const look=guestLook(coat,i);
   assert.ok(colours(guest).has(coat));
   heights.push(guest.root.scale.y);
   styles.add([...look.colours.values()].slice(0,5).join(','));
   const shell=guest.parts.body.children.find(m=>m.geometry?.userData.shell).geometry;
   shell.computeBoundingBox();
   shapes.add(shell.boundingBox.min.y.toFixed(4));
 }
 assert.ok(Math.max(...heights)>1.09&&Math.min(...heights)<1);
 assert.ok(styles.size>=5);
 assert.ok(shapes.size>=5);
 player.dress(0xd82517,0);
 assert.equal(player.root.scale.y,1);
 assert.deepEqual(colours(player),original);
});
test('kit has finite sewn panels, two ski boots and a full deck across the bindings',()=>{
 for(const guest of [true,false]){
   const rider=makeRider(new T.Scene(),false,guest);
   if(guest)rider.dress(0xb22f44);
   const p=newRun(c);
   for(const gear of ['ski','board','ski']){
     p.gear=gear;rider.update(p,c);
     rider.root.updateMatrixWorld(true);
     for(const m of rider.parts.limbs){
       assert.equal(m.boot.visible,gear==='ski');
       assert.equal(m.softBoot.visible,gear==='board');
       assert.equal(m.pole.visible,gear==='ski');
     }
     rider.root.traverse(o=>{
       if(!o.isMesh)return;
       for(const attribute of Object.values(o.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite));
     });
     if(gear==='board'){
       const deck=rider.parts.deck.children.find(part=>part.isMesh);
       deck.geometry.computeBoundingBox();
       const box=deck.geometry.boundingBox;
       assert.ok(box.max.z>.76&&box.min.z<-.76);
     }
   }
 }
});

test('a physical fall keeps the limbs attached and both board boots planted, including recovery',()=>{
 for(const gear of ['ski','board']){
   const rider=makeRider(new T.Scene()),p=newRun(c,{gear});
   Object.assign(p,{exploring:true,speed:14});
   rider.update(p,c);
   const standing=rider.parts.body.position.y;
   Object.assign(p,{roll:2.55,rollRate:4.7});
   crash(p,'slam');
   const dt=1/120;
   for(let i=0;p.crash>0&&i<500;i++){
     p.time+=dt;p.crash=Math.max(0,p.crash-dt);p.s+=8*dt;p.y=p.ground=c.height(p.x,p.s);
     fallen(p,dt);stepRagdoll(c,p,dt);
     if(i%3)continue;
     rider.update(p,c);
     const {body,deck,limbs}=rider.parts;
     const points=p.wreck.body;
     for(const point of points.points)assert.ok(point.pos.y>=point.floor-1e-6);
     for(const m of limbs){
       for(const name of ['arm','upper','calf','thigh']){
         const length=m[name].scale.y;
         assert.ok(length>.235&&length<.424,[i,gear,p.wreck.phase,name,length]);
       }
       if(gear==='board'){
         const socket=new T.Vector3(0,.03,boardStance*m.side).applyQuaternion(deck.quaternion).add(deck.position);
         assert.ok(socket.distanceTo(m.ski.position)<.001);
       }
     }
     if(p.crash&&p.wreck.phase!=='up'&&p.time-p.wreck.time>.1){
       const hip=body.getWorldPosition(new T.Vector3());
       assert.ok(hip.distanceTo(points.hip.pos.clone().add(new T.Vector3(p.x,p.ground,-p.s)))<.001);
     }
   }
   assert.equal(p.crash,0);
   rider.update(p,c);assert.ok(Math.abs(rider.parts.body.position.y-standing)<.001);
 }
});
