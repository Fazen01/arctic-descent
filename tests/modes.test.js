import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain} from '../src/earth.js';
import {trails,measureTrails,course,newRun,simulate,goldTime} from '../src/ski.js';
import {modes,modeOf,slot,pace} from '../src/modes.js';
import {slope,careful} from './helpers.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
measureTrails();
const run=(c,mode,input,steps,each)=>{
 const p=newRun(c,{mode}),seen=[];
 for(let i=0;i<steps&&!p.done;i++){
  simulate(c,p,typeof input==='function'?input(p,i):input);
  each?.(p,i);seen.push(...p.events);p.events.length=0;
 }
 return Object.assign(p,{seen});
};
test('a run is Fun unless Realistic is asked for, and unknown modes fall back to Fun',()=>{
 const c=slope(s=>-.2*s);
 assert.equal(newRun(c).mode,'fun');
 assert.equal(newRun(c,{mode:'realistic'}).mode,'realistic');
 assert.equal(newRun(c,{mode:'nonsense'}).mode,'fun');
 assert.equal(modeOf().id,'fun');
});
test('records are kept apart for each mode',()=>{
 assert.equal(slot(14,{mode:'fun'}),'14-fun');
 assert.equal(slot(14,{mode:'realistic'}),'14-realistic');
 assert.equal(slot(14,{}),'14-fun');
 assert.notEqual(slot(714,{mode:'fun'}),slot(714,{mode:'realistic'}));
 // The run state itself names its slot, so a result is saved under the mode it was ridden in.
 assert.equal(slot(7,newRun(slope(s=>-.1*s),{mode:'realistic'})),'7-realistic');
});
test('Realistic never gains more speed than the height lost can give',()=>{
 for(const grade of [.08,.2,.45]){
  const c=slope(s=>-grade*s,900);
  run(c,'realistic',{tuck:true},20000,p=>{
   const drop=c.base(0)-c.base(p.s);
   assert.ok(p.speed**2<=6.5**2+2*9.81*drop+1,'speed at '+p.s.toFixed(0)+' m on a '+grade+' slope');
  });
 }
});
test('Realistic speeds are true to life and Fun is faster on a gentle slope',()=>{
 // 15 % is a typical blue run. A tucked skier settles near 100 km/h; standing up costs a third of that.
 const c=slope(s=>-.15*s,3000);
 const tucked=run(c,'realistic',{tuck:true},40000),upright=run(c,'realistic',{},40000);
 assert.ok(tucked.top*3.6>85&&tucked.top*3.6<115,'tucked '+tucked.top*3.6);
 assert.ok(upright.top*3.6>50&&upright.top*3.6<75,'upright '+upright.top*3.6);
 // On the flat a real skier slows to a skating pace. Fun keeps gliding.
 const flat=slope(()=>0,400),real=run(flat,'realistic',{tuck:true},6000),fun=run(flat,'fun',{tuck:true},6000);
 assert.ok(real.speed<8.5&&real.speed>1);
 assert.ok(fun.speed>real.speed+3);
 assert.ok(pace(c.base,3000,'fun')>0&&pace(flat.base,400,'realistic')>pace(flat.base,400,'fun'));
});
test('Realistic edges have limited grip, so a hard turn at speed skids and scrubs speed',()=>{
 const c=slope(s=>-.3*s,2500);
 for(const mode of ['realistic','fun']){
  const p=newRun(c,{mode});
  for(let i=0;i<1500;i++)simulate(c,p,{tuck:true});
  const before=p.speed;let skid=0,swing=0;
  // Throw the skis one way, then hard the other way.
  for(let i=0;i<240;i++){
   const yaw=p.yaw;simulate(c,p,{steer:i<120?1:-1,brake:true});
   skid=Math.max(skid,p.skid);swing=Math.max(swing,Math.abs(p.yaw-yaw)*120*p.speed);
  }
  if(mode==='fun'){assert.equal(skid,0);assert.ok(swing>40)}
  else{
   assert.ok(skid>.1,'skid '+skid);
   assert.ok(swing<=modes.realistic.grip*1.001,'sideways acceleration '+swing);
   assert.ok(p.speed<before);
  }
 }
});
test('small bumps are soaked up by the legs, a real drop gives air',()=>{
 const ripples=slope(s=>-.2*s+.04*Math.sin(s*.9));
 for(const mode of ['fun','realistic']){
  const p=run(ripples,mode,{tuck:true},3000);
  assert.equal(p.airtime,0);assert.equal(p.airs,0);assert.ok(!p.seen.includes('land'));
 }
 // The ground falls away from a 10 % slope to a 60 % slope within a few metres.
 const edge=slope(s=>s<300?-.1*s:-30-.6*(s-300),700);
 for(const mode of ['fun','realistic']){
  const p=run(edge,mode,{tuck:true},6000);
  assert.ok(p.airtime>.5,mode+' air time '+p.airtime);
  assert.equal(p.airs,1);assert.equal(p.jumps,0);
  assert.ok(p.seen.includes('land'));
 }
});
test('Fun gives bigger air than Realistic from the same jump',()=>{
 const c=slope(s=>-.2*s),air={};
 for(const mode of ['fun','realistic']){
  const p=newRun(c,{mode});let high=0;
  for(let i=0;i<600;i++)simulate(c,p,{tuck:true});
  simulate(c,p,{jump:true});
  for(let i=0;i<400;i++){simulate(c,p,{});high=Math.max(high,p.air)}
  assert.equal(p.air,0);assert.equal(p.jumps,1);
  air[mode]={high,time:p.airtime};
 }
 assert.ok(air.fun.high>air.realistic.high*2);
 assert.ok(air.fun.time>air.realistic.time*1.5);
 assert.ok(air.realistic.high>.25&&air.realistic.high<.7);
});
test('a straight drop on flat snow loads the legs without an automatic wipeout',()=>{
 // A 3.5 m step down onto level snow.
 const step=slope(s=>s<200?-.12*s:-27.5,500);
 const real=run(step,'realistic',{tuck:true},20000),fun=run(step,'fun',{tuck:true},20000);
 assert.ok(real.seen.includes('heavy')&&real.seen.includes('land')&&!real.seen.includes('slam'));
 assert.ok(!fun.seen.includes('slam')&&fun.seen.includes('land'));
 // The same height lost onto a slope that keeps falling away is ridden out in both.
 const roll=slope(s=>s<200?-.12*s:-24-.55*(s-200),500);
 for(const mode of ['fun','realistic']){
  const p=run(roll,mode,{tuck:true},3000);
  assert.ok(p.seen.includes('land')&&!p.seen.includes('slam'),mode);
 }
 // The drop should also count as a landed jump.
 assert.ok(real.jump&&real.far>0);
 assert.ok(real.done&&real.crash===0);
});
test('an obstacle costs more in Realistic',()=>{
 const left={};
 for(const mode of ['fun','realistic']){
  const c={...slope(s=>-.2*s),obstacles:[{s:250,x:27,r:3}],span:()=>20};
  const p=run(c,mode,pp=>({steer:pp.x<26?1:0}),4000,pp=>{if(pp.crash&&!left[mode])left[mode]={speed:pp.speed,crash:pp.crash}});
  assert.ok(p.seen.includes('hit'),mode);
 }
 assert.ok(left.realistic.crash>left.fun.crash);
});
// Every course: the pistes and full descents the game started with and the nine added since.
// A course gets its Fun gold time by hand and its Realistic one from the same scaling.
for(const t of trails){
 test(t.name+' has a reachable gold time in both modes',()=>{
  assert.equal(goldTime(t,'fun'),t.target);
  assert.equal(goldTime(t),t.target);
  const gold=goldTime(t,'realistic');
  // On a flat traverse such as Transporten, Fun's steady pull is worth far more than on a steep piste.
  assert.ok(gold>t.target*.8&&gold<t.target*2.3,'realistic gold '+gold);
  const c=course(t),memo={};
  const p=run(c,'realistic',(p,i)=>careful(c,p,i,memo),60000);
  assert.ok(p.done,'finished');
  assert.ok(p.passed>=t.n-1,'gates '+p.passed);
  assert.ok(p.time+p.penalty<=gold*1.14,'careful run '+(p.time+p.penalty).toFixed(1)+' s against gold '+gold);
  assert.ok(p.top<=50);
  // In Fun the same careful rider is inside the gold time, and not by so much that it means nothing.
  const easy={},f=run(c,'fun',(p,i)=>careful(c,p,i,easy),60000),took=f.time+f.penalty;
  assert.ok(f.done&&f.passed>=t.n-1,'fun gates '+f.passed);
  assert.ok(took<=t.target&&took>=t.target*.6,'fun careful run '+took.toFixed(1)+' s against gold '+t.target);
 });
}
test('every air is measured: how far, how high and how far down, and the longest is kept',()=>{
 // The ground falls away from a 10 % slope to a 60 % slope within a few metres.
 const edge=slope(s=>s<300?-.1*s:-30-.6*(s-300),700);
 for(const mode of ['fun','realistic']){
  const p=newRun(edge,{mode});let before=null,flying=null,high=0;
  assert.equal(p.jump,null);assert.equal(p.far,0);
  for(let i=0;i<6000&&!p.done&&!p.jump;i++){
   const s=p.s,y=p.y;simulate(edge,p,{tuck:true});
   if(p.air>0&&!flying)flying={s,y,time:p.time};
   high=Math.max(high,p.air);
  }
  const j=p.jump;
  assert.ok(j,mode+': a landed air is on the run state');
  assert.ok(Math.abs(j.length-(p.s-flying.s))<.6,mode+' length '+j.length+' against '+(p.s-flying.s));
  assert.ok(j.length>8,mode+' flew '+j.length);
  assert.ok(Math.abs(j.height-high)<1e-9&&high>.3);
  assert.ok(Math.abs(j.drop-(flying.y-p.y))<.3&&j.drop>2,mode+' dropped '+j.drop);
  assert.ok(Math.abs(j.time-(p.time-flying.time))<.05);
  assert.equal(j.at,p.time);assert.equal(p.far,j.length);assert.equal(p.leap,null);
  // A hop on the way down is shorter and does not replace the longest.
  for(let i=0;i<300;i++)simulate(edge,p,{});
  const far=p.far;simulate(edge,p,{jump:true});
  for(let i=0;i<400&&p.jump===j;i++)simulate(edge,p,{});
  assert.notEqual(p.jump,j);assert.equal(p.far,Math.max(far,p.jump.length));
 }
});
test('an air that ends in a wipeout is not counted as a jump',()=>{
 // Rotate into the landing on a 3.5 m step down.
 const step=slope(s=>s<200?-.12*s:-27.5,500),p=newRun(step,{mode:'realistic'}),seen=[];
 for(let i=0;i<6000&&!p.done&&!seen.includes('slam');i++){simulate(step,p,p.air?{flip:1}:{tuck:true});seen.push(...p.events);p.events.length=0}
 assert.ok(seen.includes('slam'));
 assert.equal(p.jump,null);assert.equal(p.far,0);
});
test('an analogue trigger feathers the brake and the tuck: half way slows and tucks half as much',()=>{
 const c=slope(s=>-.2*s,4000);
 for(const mode of ['fun','realistic']){
  const after=input=>{const p=newRun(c,{mode});p.speed=22;for(let i=0;i<240;i++)simulate(c,p,input);return p};
  const none=after({}),half=after({brake:.5}),whole=after({brake:1}),key=after({brake:true});
  assert.ok(Math.abs(half.brake-.5)<.01&&Math.abs(whole.brake-1)<.01,mode);
  assert.equal(whole.speed,key.speed,'all the way is the same as the key');
  assert.ok(none.speed>half.speed+.5&&half.speed>whole.speed+.5,mode+' '+[none.speed,half.speed,whole.speed].map(v=>v.toFixed(1)));
  const part=after({tuck:.5}),full=after({tuck:true});
  assert.ok(Math.abs(part.tuck-.5)<.01&&Math.abs(full.tuck-1)<.01);
  assert.ok(full.speed>part.speed&&part.speed>none.speed,mode+' tuck');
  // Out of range or odd values are harmless.
  assert.ok(Math.abs(after({brake:7}).brake-1)<.01);assert.equal(after({brake:NaN,tuck:-3}).brake,0);
 }
});
