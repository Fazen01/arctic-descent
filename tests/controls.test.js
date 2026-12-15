import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {devices,controlList,controlsOf,controlRows,caps,hintHtml,airHintHtml,touchButtons} from '../src/controls.js';

const shell=read(new URL('../src/shell.html',import.meta.url),'utf8');
const touchCodes=[...shell.matchAll(/<button data-key="(\w+)"/g)].map(m=>m[1]);

test('every ride and the lifts list their controls for keyboard, gamepad and touch',()=>{
 assert.deepEqual(controlList.map(k=>k.id),['ski','board','sled','snowmobile','lift']);
 assert.deepEqual(devices.map(d=>d.id),['keys','pad','touch']);
 for(const set of controlList)for(const o of [{},{rocket:true},{drag:true},{drag:false}]){
   const rows=controlRows(set.id,o);
   assert.ok(rows.length>=5,set.name);
   for(const row of rows){
     assert.ok(row.does.length>3);
     for(const d of devices){
       assert.ok(typeof row[d.id]==='string'&&row[d.id].length>0,set.name+': '+row.does+' on '+d.name);
       assert.match(caps(row,d.id),/^<kbd>[^<]+<\/kbd>/);
     }
   }
   // Steering, pause and camera are always there.
   assert.ok(rows.some(r=>r.keys.includes('←')&&r.pad.includes('Left_stick')&&r.touch.includes('‹')),set.name+' steers');
   assert.ok(rows.some(r=>/pause/i.test(r.does))&&rows.some(r=>/camera/i.test(r.does)));
 }
 assert.equal(controlsOf('nothing'),controlsOf('ski'));
});
test('the rocket row is there only with a rocket, and never on the snowmobile or a lift',()=>{
 const has=(id,o)=>controlRows(id,o).some(r=>/rocket/i.test(r.does));
 for(const id of ['ski','board','sled']){assert.ok(has(id,{rocket:true}),id);assert.ok(!has(id,{}),id)}
 assert.ok(!has('snowmobile',{rocket:true})&&!has('lift',{rocket:true}));
});
test('the hint bar shows one way to do each main thing, with the caps of the device in use',()=>{
 const ski=hintHtml(controlRows('ski',{}),'keys');
 assert.equal(ski,'<kbd>←</kbd><kbd>→</kbd> Carve <kbd>↑</kbd> Tuck <kbd>↓</kbd> Brake <kbd>Space</kbd> Jump');
 assert.match(hintHtml(controlRows('board',{rocket:true}),'keys'),/<kbd>X<\/kbd> Switch <kbd>Shift<\/kbd> Rocket$/);
 assert.equal(hintHtml(controlRows('ski',{}),'pad'),'<kbd>Left stick</kbd> Carve <kbd>RT</kbd> Tuck <kbd>LT</kbd> Brake <kbd>A</kbd> Jump');
 assert.match(hintHtml(controlRows('snowmobile'),'keys'),/Steer.*Throttle.*Brake, hold to reverse.*<kbd>Enter<\/kbd> Get off/);
 assert.match(hintHtml(controlRows('sled'),'pad'),/<kbd>RT<\/kbd> Lean forward, push off when slow <kbd>LT<\/kbd> Brake/);
 assert.match(hintHtml(controlRows('lift',{drag:true}),'keys'),/Hold to fast-forward.*Skip to the top.*Balance$/);
 assert.match(hintHtml(controlRows('lift',{drag:false}),'keys'),/Look around$/);
 // Nothing in a hint can break the page.
 for(const set of controlList)for(const d of devices)assert.ok(!/<(?!\/?kbd>)/.test(hintHtml(controlRows(set.id,{rocket:true,drag:true}),d.id)));
});
test('touch: every button a ride uses exists on the page, and each ride names its own',()=>{
 for(const set of controlList)for(const o of [{},{rocket:true}]){
   for(const [code,label] of touchButtons(controlRows(set.id,o))){
     assert.ok(touchCodes.includes(code),set.name+' uses a touch button that is not in shell.html: '+code);
     assert.ok(label.length<=7,'the label fits a round button: '+label);
   }
 }
 const label=(id,code,o)=>touchButtons(controlRows(id,o)).get(code);
 assert.equal(label('ski','ArrowUp'),'Tuck');assert.equal(label('sled','ArrowUp'),'Push');
 assert.equal(label('snowmobile','ArrowUp'),'Gas');assert.equal(label('lift','ArrowUp'),'Fast');
 assert.equal(label('snowmobile','Space'),'Get off');assert.equal(label('lift','Space'),'Skip');
 assert.equal(label('sled','Space'),undefined,'a sled does not jump');
 assert.equal(label('lift','ArrowDown'),undefined,'a lift has no brake');
 assert.equal(label('ski','KeyX'),'Spin');assert.equal(label('board','KeyX'),'Switch');
 assert.equal(label('ski','ShiftLeft',{rocket:true}),'Rocket');assert.equal(label('ski','ShiftLeft',{}),undefined);
 // The steering arrows are always on the page.
 assert.ok(touchCodes.includes('ArrowLeft')&&touchCodes.includes('ArrowRight'));
});
test('the second page of the hint bar lists what can be done in the air, for skis and a snowboard only',()=>{
 assert.equal(airHintHtml(controlRows('ski',{}),'keys'),
  '<span>In the air</span> <kbd>↑</kbd><kbd>↓</kbd> Flip <kbd>Q</kbd><kbd>E</kbd> Side flip <kbd>G</kbd> Grab <kbd>X</kbd> Spin');
 // In Realistic a flip on the keys needs Jump held as well. A stick does not.
 assert.match(airHintHtml(controlRows('ski',{}),'keys',true),/^<span>In the air<\/span> <kbd>Space<\/kbd> \+ <kbd>↑<\/kbd><kbd>↓<\/kbd> Flip <kbd>Q<\/kbd>/);
 assert.equal(airHintHtml(controlRows('board',{rocket:true}),'pad',true),
  '<span>In the air</span> <kbd>Right stick ↑</kbd><kbd>↓</kbd> Flip <kbd>LB</kbd><kbd>RB</kbd> Side flip <kbd>LB + RB</kbd> Grab <kbd>X</kbd> Spin');
 for(const id of ['sled','snowmobile','lift'])for(const d of devices)assert.equal(airHintHtml(controlRows(id,{rocket:true,drag:true}),d.id),'');
 // Nothing in it can break the page.
 for(const d of devices)assert.ok(!/<(?!\/?(kbd|span)>)/.test(airHintHtml(controlRows('board',{}),d.id,true)));
});
