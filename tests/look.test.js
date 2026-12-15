// The rider model with the riding agent's additions: the snowboard, the rocket pack and
// the sprawl of a crash. These run the real model code without a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeRider} from '../src/rider.js';
import {newRun,simulate} from '../src/ski.js';
import {crash} from '../src/crash.js';
import {slope} from './helpers.js';

const course=()=>slope(s=>-.2*s,3000);
const visibleMeshes=group=>{let n=0;group.traverse(o=>{let shown=o.isMesh;for(let q=o;q&&shown;q=q.parent)shown=q.visible;if(shown)n++});return n};
const sound=root=>{let ok=true;root.updateMatrixWorld(true);root.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))ok=false});return ok};

test('a skier shows skis and poles, a snowboarder shows a board and stands sideways on it',()=>{
 const scene=new T.Scene(),model=makeRider(scene),c=course();
 const ski=newRun(c),snow=newRun(c,{gear:'board'});
 for(let i=0;i<240;i++){simulate(c,ski,{steer:.5});simulate(c,snow,{steer:.5})}
 model.update(ski,c);
 const facing=()=>new T.Vector3(0,0,-1).applyQuaternion(model.root.quaternion);
 const asSkier=visibleMeshes(model.root),ahead=facing();
 model.update(snow,c);
 const asBoarder=visibleMeshes(model.root),side=facing();
 assert.notEqual(asSkier,asBoarder,'different parts are shown');
 assert.ok(sound(model.root));
 // The skier faces down the hill, the snowboarder across it.
 const down=new T.Vector3(0,0,-1);   // the test slope runs north, which is -z on screen
 assert.ok(ahead.dot(down)>.7,'skier faces the way they travel');
 assert.ok(Math.abs(side.dot(down))<.6,'snowboarder is side-on: '+side.dot(down));
 // Riding switch the rider faces the other side.
 for(let i=0;i<120;i++)simulate(c,snow,{swap:i===0});
 assert.equal(snow.switch,true);
 model.update(snow,c);
 assert.ok(facing().dot(side)<-.3,'turned round with the board');
 // And the same model goes back to skis for the next run.
 model.update(ski,c);
 assert.equal(visibleMeshes(model.root),asSkier);
});
test('the rocket pack is there only with a rocket, and the flame only while it burns',()=>{
 const scene=new T.Scene(),model=makeRider(scene),c=course();
 const plain=newRun(c),p=newRun(c,{rocket:true});
 model.update(plain,c);const without=visibleMeshes(model.root);
 model.update(p,c);const idle=visibleMeshes(model.root);
 for(let i=0;i<60;i++)simulate(c,p,{boost:true});
 model.update(p,c);const firing=visibleMeshes(model.root);
 assert.ok(idle>without,'the pack shows');
 assert.ok(firing>idle,'the flame shows');
 assert.ok(sound(model.root));
 // The ghost has the pack but no flame to draw.
 const ghost=makeRider(scene,true);
 ghost.update(p,c);assert.ok(sound(ghost.root));
});
test('a rider who is down lies on the snow with limbs apart, on skis and on a board',()=>{
 for(const gear of ['ski','board']){
  const scene=new T.Scene(),model=makeRider(scene),c=course(),p=newRun(c,{gear});
  for(let i=0;i<360;i++)simulate(c,p,{});
  // The torso is the model's first part. Its height above the snow tells standing from lying.
  const hips=()=>{model.update(p,c);model.root.updateMatrixWorld(true);return model.root.children[0].getWorldPosition(new T.Vector3()).y-p.y};
  const standing=hips();
  crash(p,'hit');
  for(let i=0;i<70;i++){simulate(c,p,{});hips();assert.ok(sound(model.root),gear)}
  assert.ok(p.down>.99);
  const lying=hips();
  assert.ok(standing>.6&&lying<.45,gear+' hips '+standing.toFixed(2)+' standing, '+lying.toFixed(2)+' lying');
 }
});
