import {survey,route,elevation,angleDiff,nearestPiste,byInfrastructure,smygarn,approachWidth} from './earth.js';
import {modeOf,pace,trialOf,downhillForce} from './modes.js';
import {feel,startFeel,slipstream} from './feel.js';
import {startTricks,airTricks,landTricks,settleTricks} from './tricks.js';
import {startCrash,crash,fallen,slide,strike,stunned,touch} from './crash.js';
import {startGear,rigOf,board,edgeHold,arcOf} from './board.js';
import {startRocket,rocket,boosting,topSpeed} from './rocket.js';
import {startCarve,carving,bite,bank} from './carve.js';
import {stepRagdoll} from './ragdoll.js';
import {openMountain} from './offpiste.js';
// s is distance along the mapped piste, x is lateral displacement to its right.
// World coordinates are east, elevation and negative north, all in metres.
export const trails = [
 {id:14,name:'Smygarn',base:'Katterjåkk',grade:0,ways:[97207539],n:13,target:57,
  side:-1,width:19,climate:0,
  path:'M200 472 C167 477 148 503 118 523 Q81 552 64 606 L29 667'},
 {id:7,name:'Blåbärsbacken',base:'Katterjåkkliften',grade:1,ways:[1157359320,1157359298,1157359299],n:17,target:64,
  side:-1,width:17,climate:1,
  path:'M559 220 C470 244 437 291 404 324 S353 362 316 382 L220 448'},
 {id:15,name:'Apelsinklyftan',base:'Riksgränsen',grade:1,ways:[1157359317],n:20,target:86,
  side:1,width:15,climate:2,
  path:'M322 438 Q307 479 341 523 T387 584 Q393 624 477 621 T598 634 L699 615'},
 {id:3,name:'Gränsleden 1 + 2',base:'Skimastern',grade:2,ways:[97207535,1157359297,97207531],n:17,target:58,
  side:1,width:16,climate:0,
  path:'M606 226 C652 241 687 225 717 250 S771 280 758 307 C805 339 919 352 884 412 L861 485'},
 {id:9,name:'Vargtassen',base:'Nordals',grade:2,ways:[1157359321],n:16,target:55,
  side:1,width:17,climate:1,
  path:'M547 220 Q393 243 329 322 T199 453'},
 {id:1,name:'Skimastern',base:'Riksgränsen',grade:3,ways:[1157359295],n:5,target:17,
  side:-1,width:14,climate:1,
  path:'M861 485 Q858 535 871 551 L850 580'}
].map(t=>({...t,length:route(t.ways).length,seed:t.id}));
// The junctions are part of the continuous course. Only the final station
// gets a finish area, so the two legs share a clock, gates and one replay.
function fullDescent(upper,lower,target){
 const top=trails[upper],bottom=trails[lower];
 const ways=top.ways.concat(bottom.ways),id=top.id*100+bottom.id;
 const path=top.path+' L'+bottom.path.slice(1);
 const grade=Math.max(top.grade,bottom.grade);
 return {...top,ways,id,seed:id,grade,path,target,name:bottom.base,base:bottom.base,
    n:top.n+bottom.n,legs:[upper,lower],length:route(ways).length};
}
trails.push(fullDescent(1,0,125),fullDescent(3,5,72));
// The other named pistes of the resort map, added after the first eight so saved choices
// keep their place. Mössan (6) is left out: no line in the map data matches it without doubt.
// `base` is what the piste runs into at the bottom: a lift station or the piste it joins.
trails.push(...[
 {id:2,name:'Kanan',base:'Gränsleden 2',grade:2,ways:[1157359296],n:6,target:21,
  side:1,width:15,climate:0,
  path:'M750 335 C773 360 798 380 826 389 S868 402 880 413'},
 {id:5,name:'BH-löpan',base:'Övre stolliften',grade:1,ways:[1157359282],n:7,target:28,
  side:-1,width:16,climate:1,
  path:'M500 257 C491 280 513 300 540 313 C583 335 613 360 648 371 L703 388'},
 {id:8,name:'Lingonstigen',base:'Nordals',grade:2,ways:[1157359294],n:10,target:37,
  side:1,width:15,climate:0,
  path:'M370 367 L336 387 Q298 402 276 415 Q238 437 203 457'},
 {id:10,name:'Lämmeln',base:'Vinkelliften',grade:2,ways:[1157359323],n:13,target:48,
  side:-1,width:16,climate:2,
  path:'M548 218 C483 228 403 255 350 282 S243 350 198 368'},
 {id:11,name:'Ripan',base:'Nordals',grade:0,ways:[34386482],n:6,target:30,
  side:1,width:18,climate:0,
  path:'M151 363 C136 366 129 380 139 395 S159 428 179 453'},
 {id:12,name:'Fjällräven',base:'Nordals',grade:0,ways:[97207543],n:7,target:34,
  side:-1,width:18,climate:1,
  path:'M165 360 C188 368 205 392 207 412 S199 442 192 452'},
 {id:13,name:'Klunken',base:'Nordals',grade:0,ways:[34386605],n:8,target:41,
  side:1,width:17,climate:0,
  path:'M275 468 Q253 482 233 480 Q205 478 170 466'},
 {id:16,name:'Yankee',base:'BH-löpan',grade:1,ways:[1157359319],n:4,target:14,
  side:1,width:15,climate:3,
  path:'M540 313 C555 325 561 345 560 362 Q565 374 603 373 L648 371'},
 {id:17,name:'Transporten',base:'Blåbärsbacken',grade:0,ways:[1157359315],n:9,target:50,
  side:-1,width:13,climate:1,
  path:'M748 332 Q693 358 643 371 T539 388 L443 396 L373 398'}
].map(t=>({...t,length:route(t.ways).length,seed:t.id})));
export function measureTrails(){
 for(const t of trails){
   const line=route(t.ways);
   t.start=Math.round(elevation(...line.at(0)));
   t.end=Math.round(elevation(...line.at(line.length)));
   t.drop=t.start-t.end;
 }
}
// The hand-set gold times belong to Fun. Other modes scale them by how much slower or
// faster a straight tucked descent of the same real profile is, plus room for turning.
const golds=new Map();
// gear is 'ski' or 'board' (board.js). A board gets the ski time scaled the same way.
// With the rocket the bar is higher (rocket.gold in modes.js). level is the time-trial difficulty (modes.js).
// The first argument after the trail may also be a setup or a run state: {mode,gear,rocket,level}.
export function goldTime(trail,mode,gear,rocket,level){
 if(mode&&typeof mode==='object')return goldTime(trail,mode.mode,mode.gear,mode.rocket,mode.level);
 const share=(rocket?modeOf(mode).rocket.gold:1)*trialOf(level).gold;
 if(share!==1)return Math.round(goldTime(trail,mode,gear)*share);
 const m=rigOf({mode,gear}),key=trail.id+m.id+(m.board?'board':'');
 if(m.id==='fun'&&!m.board)return trail.target;
 if(!golds.has(key)){
   const line=route(trail.ways),h=[];
   for(let i=-8;i<=line.length+8;i+=4)h.push(elevation(...line.at(i)));
   for(let k=0;k<3;k++)for(let i=h.length-2,next=h.at(-1);i>0;i--){const old=h[i];h[i]=(h[i-1]+2*old+next)/4;next=old}
   const profile=s=>{const f=clamp(s/4+2,0,h.length-1.001),i=Math.floor(f);return mix(h[i],h[i+1],f-i)};
   golds.set(key,Math.round(trail.target*(m.id==='fun'?1:1.1)*(m.board?1.02:1)*pace(profile,line.length,m)/pace(profile,line.length,'fun')));
 }
 return golds.get(key);
}
export const levels=['Easy','Intermediate','Advanced','Expert'];
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const mix=(a,b,t)=>a+(b-a)*t;
export const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
export function seeded(s){return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
export const format=t=>{
 const hundredths=Math.floor(t*100+.0001),pair=v=>String(v).padStart(2,'0');
 return pair(Math.floor(hundredths/6000))+':'+pair(Math.floor(hundredths/100)%60)+'.'+pair(hundredths%100);
};
const {abs,sin,cos,min,max,sqrt,hypot}=Math;
// level is the time-trial difficulty, 'easy', 'medium' or 'hard' (trialLevels in modes.js).
export function course(trail,free=false,level){
 const {length:L,n,side,grade:g,width,seed}=trail,trial=trialOf(level);
 const queue=free&&trail.ways.at(-1)===smygarn;
 const data=survey(trail,queue),{base,xy,bearing}=data;
 const rnd=seeded(seed*7919),gates=[],bumps=[],rocks=[],huts=[];
 const center=()=>0;
 function span(s){
   const wide=width+sin(s*.027)*1.45+cos(s*.011)*1.9+ease(L-65,L,s)*4;
   return queue?approachWidth(L-s,wide):wide;
 }
 // No built jumps: only the real terrain gives air. `bumps` stays empty and
 // `lip` stays zero so code that still asks for them keeps working.
 const lip=()=>0;
 function height(x,s,source){
   const ground=source??elevation(...xy(x,s));
   const edge=abs(x)-span(s);
   if(edge>18)return ground;
   const profile=base(s);
   const tilt=clamp(ground-profile,-abs(x)*.085,abs(x)*.085)*(.58-.5*ease(L-60,L,s));
   const packed=profile+tilt+.055*sin(.15*s+x*.15);
   return mix(packed,ground,max(ease(-3,17,edge),ease(-20,-42,s),ease(L+15,L+57,s)));
 }
 const spacing=(L-100)/(n-1);
 for(let i=0;i<n;i++){
   const s=50+i*spacing,offset=i?((i%2?-1:1)*(.88+.12*sin(i*1.6))*(7.1+g*.64))*trial.swing:0;
   gates.push({s,x:center(s)+offset,w:[5.6,5.4,5.1,4.6][g]*trial.gate,passed:0});
 }
 for(let s=23;s<L+45;s+=4+rnd()*6){
   let sign=rnd()<.5?1:-1;
   let d=span(s)+1.3+rnd()**1.7*28;
   let r=.42+rnd()**2*2.45;
   rocks.push({x:center(s)+d*sign,s,r});
   if(rnd()<.45)rocks.push({x:center(s)+(d+2.6)*sign,s:s+1.4,r:r*.57});
 }
 // Scenery owns the mapped buildings. A run can end at another piste, well
 // above the village. Never generate extra cabins or hitboxes at its finish.
 const elsewhere=o=>{
   if(queue&&o.s>L-100)return true;
   const point=xy(o.x,o.s);
   if(byInfrastructure(...point,o.r))return true;
   // The old guide sprinkled rocks along both sides of every run. On
   // open snow keep only large blocks at real breaks of slope. The
   // surrounding outcrops are generated from the land in scenery.js.
   if(free){
     const [a,b]=point;
     const rise=hypot(elevation(a+3,b)-elevation(a-3,b),elevation(a,b+3)-elevation(a,b-3));
     if(o.r<1.45||rise<2.16)return true;
   }
   const hit=nearestPiste(...point);
   return !!hit&&!trail.ways.includes(hit.piste.id)&&abs(hit.x)<hit.halfWidth+o.r+1;
 };
 for(let i=rocks.length-1;i>=0;i--)if(elsewhere(rocks[i]))rocks.splice(i,1);
 return {...data,trail,free,queue,gates,bumps,rocks,huts,center,span,lip,height,obstacles:[...rocks,...huts],level:trial.id,penalty:trial.penalty};
}
// Free ski: the whole mountain as an open course, entered at the top of the chosen piste.
// The rider may leave the piste and go wherever the elevation data reaches (see offpiste.js).
// With a descent (descents.js) the run starts somewhere else on the mountain and `trail` is
// the piste it comes out on.
export const openCourse=(trail,descent)=>openMountain(course(trail,true),descent);
export const stepSize=1/120;
const limp={steer:0},amount=v=>v===true?1:clamp(+v||0,0,1);
// setup.mode is the physics mode, 'fun' or 'realistic' (see modes.js). The game supplies the selected mode.
// setup.gear is 'ski' or 'board' (see board.js). Skis are the default.
// setup.rocket straps on the rocket pack (see rocket.js). It is off by default.
// The time-trial difficulty comes from the course (course(trail,false,level)) and is kept as state.level.
export function newRun(course,setup={}){
 const state={mode:modeOf(setup.mode).id,level:trialOf(course.level).id,s:0,x:0,speed:6.5,y:course.height(0,0),air:0,lift:0,vy:-13,ground:0,
  turn:0,lean:0,yaw:0,skid:0,tuck:0,brake:0,
  crash:0,off:false,spring:0,lock:0,time:0,penalty:0,passed:0,next:0,streak:0,longest:0,
  jumps:0,airs:0,launch:0,top:0,airtime:0,flight:0,leap:null,jump:null,far:0,done:false,record:[],events:[]};
 state.ground=state.y;startFeel(state);startTricks(state);startCrash(state);startGear(state,setup.gear);startRocket(state,setup.rocket);startCarve(state);
 course.begin?.(state);   // an open course sets the rider's line and world position
 for(const gate of course.gates)gate.passed=0;
 sample(state);
 return state;
}
function sample(p){
 p.record.push([p.s,p.x,p.y,p.air,p.lean,p.yaw,p.tuck,p.pitch,p.roll,p.down,p.stance].map(v=>Math.round(v*100)));
}
export function replayAt(record,t){
 if(!record||t*10>=record.length-1)return null;
 const i=Math.floor(t*10),a=record[i],b=record[i+1],f=t*10-i;
 // A flip or tumble that passes upright drops whole turns from its angle: take the short way round.
 const whole=628.3185,near=(v,k)=>k===7||k===8||k===10?v-Math.round((v-a[k])/whole)*whole:v;
 const [s,x,y,air,lean,yaw,tuck,pitch=0,roll=0,down=0,stance=0]=a.map((v,k)=>mix(v,near(b[k]??v,k),f)*.01);
 return {s,x,y,air,lean,yaw,tuck,pitch,roll,down,stance,brake:0,crash:0,spring:0};
}
export function simulate(c,p,input,dt=stepSize){
 if(p.done)return;
 const {trail:t,center,height,span}=c,m=rigOf(p),open=!!c.open;   // the mode's physics, adjusted for the gear
 p.time+=dt;
 p.lock=max(0,p.lock-dt);
 p.crash=max(0,p.crash-dt);
 // A rider who is down (crash.js) has no control until they are nearly back on their feet.
 const out=p.crash>stunned;
 if(out)input=limp;
 // The rocket (rocket.js). Tuck and brake together also fire it, and then neither tucks nor brakes.
 const boost=boosting(p,input);
 if(boost&&input.tuck&&input.brake)input={...input,tuck:false,brake:false};
 // Load the knees over several frames, then extend. The response peaks
 // roughly 90 ms after landing instead of snapping into a squat.
 p.spring=(p.spring+(p.compressionRate||0)*dt)*Math.exp(-dt*11);
 if(p.compressionRate)p.compressionRate*=Math.exp(-dt*11);
 const grounded=p.air<=.001;
 const free=open&&p.exploring&&!p.escape;
 // A short buffer tolerates input just before contact and small gaps over
 // ripples. One press still produces one take-off, even at low frame rates.
 if(free){
   p.jumpBuffer=p.crash?0:input.jump?.155:max(0,(p.jumpBuffer||0)-dt);
   if(grounded)p.snowTime=p.time;
 }
 const x=p.x,s=p.s,dx=x-center(s),w=span(s);
 // On an open course (offpiste.js) the deep snow is wherever there is no groomed piste.
 const off=open?c.powder(x,s):ease(w-1,w+7,abs(dx));
 if(off>.65&&!p.off)p.events.push('powder');
 p.off=off>.65;
 const control=grounded?1:m.airControl;
 let steering=input.steer||0;
 if(out||(!grounded&&input.hold))steering=0;   // jump held in the air: steering becomes a side flip
 const returnForce=open?0:ease(w+1,w+9,abs(dx));
 steering=mix(steering,-Math.sign(dx),returnForce);
 // Unload the old edge promptly. A reversal should cross neutral
 // before building pressure on the opposite ski, even at speed.
 const realRide=free&&m.id==='realistic';
 const release=free&&grounded&&(steering*p.turn<0||abs(steering)<abs(p.turn));
 const response=realRide?max(m.steer(p.speed),m.board?5.8:7.8):m.steer(p.speed);
 const pressure=realRide?mix(1,bite(p,m,off),.6):bite(p,m,off);
 const change=release?(realRide?1.82:1.55):1;
 if(release&&(abs(steering)<.03||steering*p.turn<0)){
   p.line=angleDiff(p.yaw+angleDiff(p.line,p.yaw)*Math.exp(-dt*12),0);
 }
 p.turn=mix(p.turn,steering,1-Math.exp(-dt*control*response*pressure*change));
 p.lean=mix(p.lean,p.turn*bank(p,m),1-Math.exp(-dt*m.leanRate));
 // input.tuck and input.brake are true or false, or an amount from 0 to 1 from an analogue trigger.
 p.tuck=mix(p.tuck,input.brake?0:amount(input.tuck),1-Math.exp(-dt*6.5));
 p.brake=mix(p.brake,grounded?amount(input.brake):0,1-Math.exp(-dt*9));
 const swung=m.board&&board(p,m,input,dt,grounded);   // a snowboard: edges, stance and riding switch
 if(swung)p.jumpBuffer=0;
 // Open course: the rider holds a line of their own instead of the piste's. `line` is that
 // line and `yaw` the skis' angle from it, so the steering below works the same way for both.
 // p.yaw itself is then the whole heading from the course's fixed frame, and the slope that
 // drives the rider is the real one under the skis, uphill included.
 const line=open?c.follow(p,dt,grounded&&!out):0,yaw=open?angleDiff(p.yaw,line):p.yaw;
 const fall=open?clamp(c.slope(x,s,p.yaw),-1.1,m.slope[1]):clamp((c.base(s-3)-c.base(s+3))/6,...m.slope);
 if(open)p.yaw=0;   // the slope is already measured along the skis
 const thrust=p.rocket?rocket(p,m.rocket,boost,dt):0,rebound=carving(p,m,dt,grounded,off);   // linked turns give a little back
 let accel=out?slide(p,m,fall):grounded?m.drive(p,fall,off):m.glide(p,fall);
 if(free&&grounded&&!out){
   // On flats, pole forward with tuck. Full braking holds both edges on
   // the snow and allows a standing pivot, including on steep approaches.
   if(realRide)accel=downhillForce(p,m,fall,off);
   else accel+=p.tuck*ease(5,0,p.speed)*3.2;
   // Blend a stop in progressively even on a steep face. The last
   // bit of lever travel holds stationary skis against gravity.
   accel=mix(accel,min(accel,-5),ease(.58,.93,p.brake));
 }
 p.speed=clamp(p.speed+(accel+thrust+slipstream(p,m))*dt+(realRide?0:rebound),free?0:m.speed[0],topSpeed(p,m,thrust));
 if(thrust&&p.air>0)p.vy+=thrust*m.rocket.lift*dt;   // in the air it carries the rider further
 if(open)p.yaw=line+yaw;
 const homestretch=open?0:ease(t.length-65,t.length-10,s);
 const finishSteer=-Math.sign(dx)*ease(8,12,abs(dx))*homestretch;
 // On the open mountain, integrate the turn into the rider's line.
 // Returning the stick to centre releases the edge without undoing it.
 const heading=free?0:mix(p.turn*(.84+.22*p.brake-.10*p.tuck)*arcOf(p,m),finishSteer,Math.abs(finishSteer));
 let swing=(clamp(heading,-1.15,1.15)-yaw)*(1-Math.exp(-dt*(grounded?(free?17:10):m.airYaw)));
 if(m.grip){
   // Edges hold only so much sideways force. Asking for more makes the skis skid and scrub speed.
   // skid is how far the skis point away from the line of travel, from 0 (carving) to 1 (sideways).
   const limit=(grounded?mix(m.grip,m.gripDeep,off)*edgeHold(p,m):1.5)/max(p.speed,4)*dt;
   const slip=abs(clamp(heading,-1.15,1.15)-yaw)*(free?2.45:1);
   // A turn at the limit of grip is still a carve while the skis point close to the way they
   // travel (m.slip, radians: where a skid starts and where it is complete). Braking in a turn
   // throws the skis across on purpose, so it skids sooner.
   const early=.45*p.brake;
   p.skid=mix(p.skid,grounded&&abs(swing)>limit?ease(m.slip[0]*(1-early),m.slip[1]*(1-early),slip):0,1-Math.exp(-dt*9));
   swing=clamp(swing,-limit,limit);
 }
 if(free){
   if(!grounded)swing=0;
   else if(!m.grip)swing=-yaw*(1-Math.exp(-dt*21));
 }
 if(out)swing=0;   // sliding on the snow: the rider keeps going the way they were thrown
 p.yaw+=swing;
 if(open){
   // The frame is straight, so the rider simply moves along their heading, wherever it points.
   // In flight the ground angle can change underneath the rider.
   // Preserve the launch direction of the horizontal velocity.
   if(realRide&&grounded)p.horizontal=1/sqrt(1+fall*fall);
   const run=p.speed*dt*(realRide&&p.horizontal?p.horizontal:1/sqrt(1+fall*fall));
   p.s+=run*cos(p.yaw);p.x+=run*sin(p.yaw);p.dist+=run;
   p.yaw=angleDiff(p.yaw,0);
 }else{
   p.s+=p.speed*cos(p.yaw)*dt/sqrt(1+fall*fall);
   p.yaw-=angleDiff(c.bearing(p.s),c.bearing(s))*(c.free?1:.76);
   p.x+=p.speed*sin(p.yaw)*dt;
   p.x=clamp(p.x,center(p.s)-span(p.s)-11,center(p.s)+span(p.s)+11);
 }
 // While the rider is on the snow, vy follows the vertical speed of the ground under them.
 const floor=height(p.x,p.s),drop=(floor-p.ground)/dt,flying=p.air>0;
 p.ground=floor;
 const push=free?p.jumpBuffer>0&&(grounded||(!p.launch&&p.time-p.snowTime<.083)):grounded&&input.jump;
 if(push&&!p.lock&&!p.crash&&!swung){
   p.jumpBuffer=0;
   // Launch relative to the moving surface. Taking the vertical component
   // of the actual speed avoids losing the jump on a steep descent.
   // Preserve the launch velocity on a lip. Do not copy the sudden
   // downward motion of a cliff into a last-moment takeoff.
   const base=grounded?max(drop,-fall*p.speed/sqrt(1+fall*fall)-.55):p.vy;
   const vertical=free?clamp(base,-p.speed,p.speed):-fall*p.speed*(open?1:cos(p.yaw))/sqrt(1+fall*fall);
   p.vy=vertical+m.hop+(realRide?.36:0);
   p.lift=max(p.lift,m.reach+.055);p.lock=free?.23:.62;p.jumps++;p.launch=1;p.events.push('jump');
 }
 if(p.lift>0||p.vy-m.gravity*dt>drop){
   // In flight, or the real ground is dropping away faster than gravity can follow.
   // lift is the height of the rider's weight above the snow. Legs reach down over the
   // first part of it, so the skis only leave the snow (air) beyond that.
   // A short extension through takeoff adds a little pop to a held
   // jump. There is no second impulse after the launch window.
   if(free&&p.launch&&input.hold&&p.flight<.14)p.vy+=dt*8*(1-p.flight/.14);
   p.vy-=m.gravity*dt;
   p.lift=max(0,p.lift+(p.vy-drop)*dt);
   p.air=max(0,p.lift-m.reach);
   if(p.air>0){
     const rise=p.vy-drop;   // time to touchdown if the ground keeps its slope
     p.airtime+=dt;p.flight+=dt;
     // The air is measured: metres flown over the ground, the greatest height above it and the height dropped.
     const leap=p.leap??={length:0,high:0,from:p.y};
     leap.length+=hypot(p.s-s,p.x-x);leap.high=max(leap.high,p.air);
     if(!p.crash)airTricks(p,input,dt,m,(rise+sqrt(rise*rise+2*m.gravity*p.air))/m.gravity);
   }
   else if(flying){
     // The harder the rider meets the snow, the more it costs. A landing slope that falls away is soft.
     // landed is the verdict on the rider's rotation: 0 clean, 1 sketchy, 2 not on their feet.
     // What counts is the speed into the snow, at right angles to the slope the rider lands on.
     const run=max(1,hypot(p.x-x,p.s-s)/dt),impact=max(0,drop-p.vy)/Math.hypot(1,drop/run);
     // Speed normal to the snow sets compression and lost energy.
     // Orientation alone decides whether the rider can stay up.
     const landed=p.crash?0:landTricks(p,m);
     const load=ease(1,10,impact);
     p.compressionRate=max(p.compressionRate||0,30*(.23*ease(0,3,impact)+.77*load));
     if(p.flight>.25||landed){
       if(!p.launch&&p.flight>.25)p.airs++;   // air from the real terrain, not from a jump
       if(landed>1){crash(p,'slam',{impact});p.events.push('slam')}
       else{
         if(impact>m.heavy||landed){
           const loss=max(landed?.76:0,ease(m.heavy,m.heavy+8,impact));
           p.speed*=mix(1,m.heavyKeep,loss);
           p.lock=max(p.lock,.12+.31*loss);p.events.push(landed?'sketchy':'heavy');
         }
         p.events.push('land');
       }
     }
     // p.jump is the last air the rider rode away from, {length,height,drop,time,at}, and p.far the longest so far.
     if(p.leap&&p.flight>.25&&landed<2&&!p.crash){
       p.jump={length:p.leap.length,height:p.leap.high,drop:p.leap.from-floor,time:p.flight,at:p.time};
       p.far=max(p.far,p.jump.length);
     }
     p.flight=p.launch=0;
   }
   if(!p.lift)p.vy=drop;
 }else p.vy=drop;
 p.y=floor+p.air;
 if(!p.air)p.leap=null;
 if(!p.air)settleTricks(p,dt);
 if(off>.01&&p.air<1.6){
   const near=touch(p);
   for(const obj of c.obstacles){
     if(abs(obj.s-p.s)>obj.r+1)continue;
     if((obj.s-p.s)**2+(obj.x-p.x)**2<(obj.r+near)**2){
       // Solid: the rider glances off it and, unless already down, crashes (crash.js).
       strike(c,p,obj,obj.r>4?'hut':'rock',dt,[x,s]);
       if(!open)p.x=clamp(p.x,center(p.s)-span(p.s)-11,center(p.s)+span(p.s)+11);   // never pushed past the edge of the course
       p.y=p.ground=height(p.x,p.s);p.air=p.lift=0;p.vy=-13;break;
     }
   }
 }
 fallen(p,dt);
 if(free&&p.crash)stepRagdoll(c,p,dt);
 if(open&&out)p.line=p.yaw;   // a rider who is down has been turned by the fall: they get up facing that way
 feel(c,p,dt,[x,s]);   // sense of speed and close calls, see feel.js
 p.top=max(p.top,p.speed);
 if(!c.free&&p.next<c.gates.length){
   const gate=c.gates[p.next];
   if(p.s>=gate.s){
     p.next++;
     const clean=abs(mix(x,p.x,(gate.s-s)/(p.s-s))-gate.x)<=gate.w+.12;
     gate.passed=clean?1:-1;
     if(clean){p.passed++;p.streak++;p.longest=max(p.streak,p.longest);p.events.push('gate')}
     else{p.streak=0;p.penalty+=c.penalty??2;p.events.push('miss')}
   }
 }
 if(!c.free&&p.time*10>=p.record.length&&p.record.length<7200)sample(p);
 if(open?c.arrive(p):p.s>=t.length){p.done=true;p.events.push('finish')}
}
