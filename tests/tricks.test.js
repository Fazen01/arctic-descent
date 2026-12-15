import test from 'node:test';
import assert from 'node:assert/strict';
import {newRun,simulate,replayAt} from '../src/ski.js';
import {slope} from './helpers.js';

const turn=2*Math.PI;
// Ride to speed, jump, and give the chosen input for a number of steps while in the air.
function hop(mode,input,hold=9999,c=slope(s=>-.2*s,3000),lead={}){
 const p=newRun(c,{mode}),seen=[];
 for(let i=0;i<600;i++)simulate(c,p,lead);
 p.events.length=0;
 simulate(c,p,{...lead,jump:true});
 let most={pitch:0,roll:0};
 for(let k=0;p.air>0&&k<3000;k++){
  simulate(c,p,k<hold?input:{});
  if(Math.abs(p.pitch)>Math.abs(most.pitch))most.pitch=p.pitch;
  if(Math.abs(p.roll)>Math.abs(most.roll))most.roll=p.roll;
 }
 seen.push(...p.events);p.events.length=0;
 return Object.assign(p,{seen,most,c});
}
// A real drop: the ground falls away from a 10 % slope to a 70 % slope. About 1.6 s of air in Realistic.
const edge=()=>slope(s=>s<300?-.1*s:-30-.7*(s-300),900);
function drop(mode,input,hold){
 const c=edge(),p=newRun(c,{mode}),seen=[];let start=null;
 for(let i=0;i<9000&&!p.done;i++){
  const air=p.air>0;if(air&&start===null)start=i;
  simulate(c,p,air&&start!==null?(i-start<hold?input:{}):{tuck:true});
  seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen});
}

test('Fun: a backflip, a front flip and side flips land from a simple jump',()=>{
 for(const [input,name,key,dir] of [[{brake:true},'Backflip','pitch',1],[{tuck:true},'Front flip','pitch',-1],
   [{side:1},'Side flip right','roll',1],[{side:-1},'Side flip left','roll',-1],
   [{hold:true,steer:-1},'Side flip left','roll',-1],[{flip:1},'Backflip','pitch',1],[{flip:-1},'Front flip','pitch',-1]]){
  const p=hop('fun',input);
  assert.ok(p.seen.includes('trick')&&p.seen.includes('land')&&!p.seen.includes('slam'),name+': '+p.seen);
  assert.equal(p.trick.name,name);
  assert.ok(p.trick.clean&&p.trick.points>=500);
  assert.equal(p.score,p.trick.points);assert.equal(p.tricks,1);
  assert.ok(Math.abs(p.most[key]*dir-turn)<.3,'one full turn: '+p.most[key]);
  assert.equal(p.crash,0);
  // Back on the snow the rider is upright again.
  for(let i=0;i<60;i++)simulate(p.c,p,{});
  assert.ok(Math.abs(p.pitch)<.01&&Math.abs(p.roll)<.01);
 }
});
test('Fun: a short tap is enough, and a flip and a side flip together score more',()=>{
 const tap=hop('fun',{brake:true},20);
 assert.equal(tap.trick.name,'Backflip');assert.ok(tap.trick.clean);
 const both=hop('fun',{brake:true,side:1});
 assert.equal(both.trick.name,'Backflip + side flip right');
 assert.ok(both.trick.points>tap.trick.points*2);
});
test('keys held since before take-off do not start a flip',()=>{
 for(const mode of ['fun','realistic']){
  const tucked=hop(mode,{tuck:true},9999,undefined,{tuck:true});
  assert.equal(tucked.most.pitch,0);assert.ok(!tucked.seen.includes('slam'),mode);
  const braking=hop(mode,{brake:true},9999,undefined,{brake:true});
  assert.equal(braking.most.pitch,0);
  // Steering in the air without jump held stays steering.
  const steer=hop(mode,{steer:1});
  assert.equal(steer.most.roll,0);
 }
});
test('Fun does not start a flip when there is too little air for it',()=>{
 const c=slope(s=>-.2*s,3000),p=newRun(c,{mode:'fun'});
 for(let i=0;i<600;i++)simulate(c,p,{});
 simulate(c,p,{jump:true});
 let k=0;for(;p.air>0&&k<2000;k++)simulate(c,p,k>90?{brake:true}:{});   // asks 0.75 s into a 1.2 s jump
 assert.ok(Math.abs(p.pitch)<.3&&p.crash===0);
 assert.ok(!p.events.includes('slam'));
});
test('Fun: a long air fits two flips and the multiplier grows with each landed trick',()=>{
 const p=drop('fun',{brake:true},9999);
 assert.ok(p.seen.includes('trick')&&!p.seen.includes('slam'));
 assert.ok(/^(Double|Triple|Quad) backflip$/.test(p.trick.name)&&p.trick.flips>=2,p.trick.name);
 assert.ok(p.trick.points>1300);
 // The same trick again straight away is worth less than a different one.
 const c=slope(s=>-.2*s,6000),q=newRun(c,{mode:'fun'}),got=[];
 for(let i=0;i<600;i++)simulate(c,q,{});
 for(const input of [{brake:true},{brake:true},{tuck:true}]){
  simulate(c,q,{jump:true});
  for(let k=0;q.air>0&&k<2000;k++)simulate(c,q,input);
  got.push(q.trick.points/q.trick.flow);
  for(let i=0;i<90;i++)simulate(c,q,{});
 }
 assert.ok(got[1]<got[0]*.7&&got[2]>got[1]*1.4,got.join());
 assert.equal(q.trick.flow,2);assert.equal(q.flow,2.5);   // third landed trick in a row
});
test('Realistic: a jump on the flat has no room for a flip, so trying one is a wipeout',()=>{
 const p=hop('realistic',{brake:true,hold:true});
 assert.ok(p.seen.includes('slam')&&!p.seen.includes('trick'));
 assert.ok(p.trick.crashed&&p.trick.points===0&&p.score===0);
 assert.ok(p.crash>0);
 // Without asking for a flip the same jump is landed.
 const plain=hop('realistic',{});
 assert.ok(plain.seen.includes('land')&&!plain.seen.includes('slam'));
});
test('Realistic: off a real drop a backflip lands when it is held the right time',()=>{
 const result={};
 for(const hold of [60,135,200]){
  const p=drop('realistic',{brake:true,hold:true},hold);
  result[hold]=p.seen.includes('slam')?'crash':p.trick?.clean?'clean':'sketchy';
  if(hold===135){assert.equal(p.trick.name,'Backflip');assert.ok(p.trick.points>=500)}
 }
 assert.deepEqual(result,{60:'crash',135:'clean',200:'crash'});   // too little, right, too much
 // The rotation has to be thrown at take-off. Asking half a second late does not bring it round.
 const c=edge(),late=newRun(c,{mode:'realistic'});let start=null,seen=[];
 for(let i=0;i<9000&&!late.done;i++){
  const air=late.air>0;if(air&&start===null)start=i;
  simulate(c,late,air?{brake:i-start>60,hold:true}:{tuck:true});
  seen.push(...late.events);late.events.length=0;
 }
 assert.ok(seen.includes('slam'));
});
test('a landing that is not quite upright is sketchy: fewer points and lost speed',()=>{
 const p=drop('realistic',{brake:true,hold:true},120);
 assert.ok(p.seen.includes('sketchy')&&p.seen.includes('trick')&&!p.seen.includes('slam'));
 assert.ok(!p.trick.clean&&p.trick.points>0);
 assert.ok(p.trick.points<drop('realistic',{brake:true,hold:true},135).trick.points);
 assert.equal(p.flow,1);
});
test('big air without a flip is worth a little, and flips are saved in the replay',()=>{
 const p=drop('fun',{},0);
 assert.equal(p.trick.name,'Big air');assert.ok(p.trick.points>0&&p.trick.points<400);
 // A time trial records the rotation for the ghost.
 const c={...slope(s=>-.2*s,900),free:false},q=newRun(c,{mode:'fun'});
 for(let i=0;i<600;i++)simulate(c,q,{});
 simulate(c,q,{jump:true});
 let half=0;
 for(let k=0;q.air>0&&k<2000;k++){simulate(c,q,{brake:true});if(!half&&q.pitch>3)half=q.time}
 const ghost=replayAt(q.record,half);
 assert.ok(ghost.pitch>2&&ghost.pitch<4.5&&ghost.roll===0);
 assert.equal(replayAt([[0,0,0,0,0,0,0],[100,0,0,0,0,0,0]],.05).pitch,0);   // older replays have no rotation
});
// Spins on skis: a fresh press of swap in the air is a 360.
function spin(mode,presses,extra={},gear){
 const c=slope(s=>s<300?-.1*s:-30-.7*(s-300),900),p=newRun(c,{mode,gear}),seen=[];let first=null,most=0;
 for(let i=0;i<12000&&!p.done;i++){
  const air=p.air>0;if(air&&first===null)first=i;
  const k=first===null?-1:i-first;
  simulate(c,p,air?{swap:presses.includes(k),...(k<40?extra:{})}:{tuck:true});
  most=Math.max(most,Math.abs(p.stance));
  seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen,most});
}
test('skis spin a 360 in the air, the way the rider steers, and land pointing downhill',()=>{
 for(const mode of ['fun','realistic']){
  const p=spin(mode,[8]);
  assert.ok(p.seen.includes('trick')&&!p.seen.includes('crash'),mode+': '+p.seen);
  assert.equal(p.trick.name,'360');assert.equal(p.trick.spins,2);assert.ok(p.trick.clean);
  assert.ok(Math.abs(p.most-turn)<.01,'one whole turn: '+p.most);
  assert.equal(p.stance,0);assert.equal(p.switch,false);
  assert.deepEqual(p.best,{name:'360',points:p.trick.points});
 }
 // Two presses are a 720, worth more, and a spin with a flip is a combination.
 const one=spin('fun',[8]),two=spin('fun',[8,60]);
 assert.equal(two.trick.name,'720');assert.ok(two.trick.points>one.trick.points*1.8);
 const combo=spin('fun',[8],{brake:true});
 assert.equal(combo.trick.name,'Backflip + 360');
 assert.ok(combo.trick.points>(one.trick.points+500)*1.3);
 // Steering left spins the other way.
 const c=slope(s=>s<300?-.1*s:-30-.7*(s-300),900),left=newRun(c);
 let low=0;
 for(let i=0,first=null;i<12000&&!left.done;i++){
  const air=left.air>0;if(air&&first===null)first=i;
  simulate(c,left,air?{swap:i-first===8,steer:-1}:{tuck:true});low=Math.min(low,left.stance);left.events.length=0;
 }
 assert.ok(Math.abs(low+turn)<.01);
});
test('a spin thrown too late: Fun does not start it, Realistic lands across the skis',()=>{
 const clean=mode=>Math.round(spin(mode,[]).airtime*120);
 const fun=spin('fun',[clean('fun')-30]);
 assert.ok(!fun.seen.includes('crash')&&!fun.seen.includes('sketchy'));
 assert.ok(!fun.trick||fun.trick.name==='Big air');
 assert.equal(fun.most,0);
 const real=spin('realistic',[clean('realistic')-40]);
 assert.ok(real.seen.includes('slam')&&real.seen.includes('crash'),String(real.seen));
 assert.ok(real.trick.crashed);
 // Back on their feet the skier faces downhill again.
 assert.equal(real.stance,0);
});
test('on the snow skis do not spin, and a snowboard still turns half a turn at a time',()=>{
 const c=slope(s=>-.2*s,3000),p=newRun(c);
 for(let i=0;i<300;i++)simulate(c,p,{swap:i===100});
 assert.equal(p.stance,0);assert.equal(p.spins,0);
 const board=spin('fun',[8],{},'board');
 assert.equal(board.trick.name,'180');
});
// Grabs: hold grab in the air. `plan(k,p)` gives the input k steps after take-off off the drop.
function grabRun(mode,plan,gear){
 const c=edge(),p=newRun(c,{mode,gear}),seen=[];let first=null,most=0,air=0;
 for(let i=0;i<12000&&!p.done&&!(first!==null&&p.air===0&&i-first>air+240);i++){
  const up=p.air>0;if(up&&first===null)first=i;
  if(up)air=i-first;
  simulate(c,p,up?plan(i-first,p):{tuck:first===null});
  most=Math.max(most,p.grab);
  seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen,most});
}
test('a grab held in the air is a trick, named by the steering as the hand goes down',()=>{
 for(const [gear,steer,name] of [['ski',0,'Safety grab'],['ski',1,'Mute grab'],['ski',-1,'Japan grab'],
   ['board',0,'Indy grab'],['board',1,'Mute grab'],['board',-1,'Melon grab']])for(const mode of ['fun','realistic']){
  const p=grabRun(mode,k=>({grab:k<90,steer:k<12?steer:0}),gear);
  assert.ok(p.seen.includes('trick')&&!p.seen.includes('slam')&&!p.seen.includes('sketchy'),mode+' '+name+': '+p.seen);
  assert.equal(p.trick.name,name);assert.equal(p.trick.grab,name);
  assert.ok(p.trick.clean&&p.trick.points>=250&&p.trick.points<900,name+' '+p.trick.points);
  assert.ok(p.most>.95,'the hand went all the way down');
  assert.equal(p.grab,0,'and came back');
  assert.equal(p.grabKind,null);assert.equal(p.best.name,name);
 }
});
test('a longer grab is worth more, and a touch that is too short is no grab at all',()=>{
 const short=grabRun('fun',k=>({grab:k<60})),long=grabRun('fun',k=>({grab:k<150}));
 assert.ok(long.trick.held>short.trick.held+.6);
 assert.ok(long.trick.points>short.trick.points+150,short.trick.points+' against '+long.trick.points);
 const tap=grabRun('fun',k=>({grab:k<25}));
 assert.equal(tap.trick.name,'Big air');assert.equal(tap.trick.grab,null);
 // Let go too early, the rider can reach down again for a different grab.
 const again=grabRun('fun',k=>({grab:k<20||(k>50&&k<130),steer:k>45&&k<60?1:0}));
 assert.equal(again.trick.name,'Mute grab');
});
test('a grab with a flip or a spin scores more than the two apart',()=>{
 const flip=grabRun('fun',k=>({brake:k<30})),grab=grabRun('fun',k=>({grab:k<80}));
 const both=grabRun('fun',k=>({brake:k<30,grab:k<80}));
 assert.equal(both.trick.name,'Backflip + Safety');
 assert.ok(both.trick.points>flip.trick.points+grab.trick.points-80,both.trick.points+' against '+flip.trick.points+' and '+grab.trick.points);
 const spun=grabRun('fun',k=>({swap:k===2,grab:k<80}));
 assert.equal(spun.trick.name,'360 + Safety');
 const board=grabRun('fun',k=>({swap:k===2,grab:k<80}),'board');
 assert.equal(board.trick.name,'180 + Indy');
});
test('Fun lets go before the snow; in Realistic a rider still holding on lands sketchy',()=>{
 const fun=grabRun('fun',()=>({grab:true}));
 assert.ok(fun.trick.clean&&fun.trick.grab&&!fun.seen.includes('sketchy'));
 const held=grabRun('realistic',()=>({grab:true}));
 assert.ok(held.seen.includes('sketchy')&&!held.seen.includes('slam'));
 assert.ok(!held.trick.clean&&held.trick.points>0);
 const freed=grabRun('realistic',k=>({grab:k<100}));
 assert.ok(freed.trick.clean&&freed.trick.points>held.trick.points);
 // Held on the snow it does nothing, and the next air starts it at once.
 const c=slope(s=>-.2*s,3000),p=newRun(c,{mode:'fun'});
 for(let i=0;i<600;i++)simulate(c,p,{grab:true});
 assert.equal(p.grab,0);assert.equal(p.tricks,0);
 simulate(c,p,{grab:true,jump:true});
 for(let k=0;p.air>0&&k<3000;k++)simulate(c,p,{grab:true});
 assert.equal(p.trick.name,'Safety grab');
});
test('Realistic: a grab keeps the body small, so a rotation keeps its speed',()=>{
 const rate=grab=>{
  const c=edge(),p=newRun(c,{mode:'realistic'});let first=null,out=0;
  for(let i=0;i<9000&&!p.done;i++){
   const up=p.air>0;if(up&&first===null)first=i;
   const k=first===null?-1:i-first;
   simulate(c,p,up?{brake:k<40,hold:k<40,grab:grab&&k>=30}:{tuck:true});
   if(k===110)out=p.pitchRate;
  }
  return out;
 };
 assert.ok(rate(true)>rate(false)*1.8,rate(true)+' against '+rate(false));
});
test('a crash lets go of a grab',()=>{
 const p=grabRun('realistic',k=>({grab:true,brake:k<200,hold:true}));
 assert.ok(p.seen.includes('slam'));
 assert.equal(p.grab,0);assert.equal(p.grabKind,null);assert.equal(p.grabTime,0);
 assert.ok(p.trick.crashed);
});
test('Realistic: tuck or brake pressed in the air is only a flip with jump held, a stick always is',()=>{
 // Reaching for the tuck or the brake in the air must not throw a rotation by accident.
 for(const input of [{brake:true},{tuck:true}]){
  const p=hop('realistic',input);
  assert.ok(p.seen.includes('land')&&!p.seen.includes('slam')&&!p.seen.includes('sketchy'),JSON.stringify(input)+': '+p.seen);
  assert.ok(Math.abs(p.most.pitch)<.01,'no rotation: '+p.most.pitch);
  assert.equal(p.crashes,0);
 }
 // Tucking in the air still tucks.
 const c=edge(),q=newRun(c,{mode:'realistic'});let tucked=0;
 for(let i=0;i<9000&&!q.done;i++){const air=q.air>0;simulate(c,q,{tuck:air||i%2===0});if(air)tucked=Math.max(tucked,q.tuck);q.events.length=0}
 assert.ok(tucked>.6,'tuck in the air '+tucked);assert.equal(q.crashes,0);
 // With jump held, or on a stick, the same press is a flip (and on a hop there is no room for one).
 for(const input of [{brake:true,hold:true},{tuck:true,hold:true},{flip:1},{flip:-1}]){
  const p=hop('realistic',input);
  assert.ok(Math.abs(p.most.pitch)>1,JSON.stringify(input)+' turned '+p.most.pitch);
 }
 // Fun needs no second key.
 assert.equal(hop('fun',{brake:true}).trick.name,'Backflip');
});
