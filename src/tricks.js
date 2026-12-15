// Flips. In the air the rider can rotate forward, backward or sideways. The landing is
// judged by how close to upright the rider is when the skis meet the snow.
//  p.pitch  radians turned about the hips: positive is a backflip, negative a front flip
//  p.roll   radians turned about the line of travel: positive is a side flip to the right
//  p.trick  the last landing: {name,points,clean,crashed,flips,sides,spins,time}
// On a snowboard (board.js) half turns of the board in the air count too: a 180, a 360.
// A trick taken off switch is worth a quarter more. On skis a fresh press of input.swap in
// the air throws a whole spin, a 360, the way the rider is steering; p.stance is the angle.
//  p.best   the highest-scoring trick of the run, {name,points}, or null
//  p.tricks landed tricks so far. Points go to p.score with the p.flow multiplier.
// Inputs, all optional: input.flip (-1 front .. 1 back) and input.side (-1 left .. 1 right)
// for sticks and dedicated keys. On the keys, a fresh press of tuck in the air is a front
// flip and of brake a backflip. Holding jump and steering in the air is a side flip.
const {abs,sign,min,max,round,exp,PI}=Math;
const skis=p=>p.gear!=='board';
const clamp=(n,a,b)=>max(a,min(n,b));
const turn=2*PI;
export function startTricks(p){
 Object.assign(p,{pitch:0,roll:0,pitchRate:0,rollRate:0,armFront:false,armBack:false,trick:null,tricks:0,best:null});
}
// What the rider is asking for right now. Keys held since before take-off do not count,
// so tucking over a roller never becomes a flip by accident.
function wish(p,input,fresh){
 if(fresh){p.armFront=!input.tuck;p.armBack=!input.brake}
 if(!input.tuck)p.armFront=true;
 if(!input.brake)p.armBack=true;
 return [clamp((input.flip||0)+(p.armBack&&input.brake?1:0)-(p.armFront&&input.tuck?1:0),-1,1),
         clamp((input.side||0)+(input.hold?sign(input.steer||0):0),-1,1)];
}
// Fun brings every flip round for the rider. One only starts when there is air enough for
// it, it speeds up a little if the snow is coming, and it stops upright. left is the time
// to touchdown in seconds.
function assisted(angle,rate,ask,f,dt,left){
 const near=round(angle/turn)*turn,top=f.rate*f.rush;
 if(abs(angle-near)<.2){
   if(!ask||turn/top>left)return (near-angle)*9;   // upright, and no air left for another one
   if(abs(rate)<1.5)return rate+(ask*f.rate-rate)*(1-exp(-dt*f.set));
 }
 const dir=sign(rate)||sign(angle-near)||1;
 const base=(dir>0?Math.floor(angle/turn):Math.ceil(angle/turn))*turn,goal=base+dir*turn;
 const need=abs(goal-angle),more=ask===dir&&(need+turn)/top<=left;
 let want=clamp(need/max(left-.08,.02),f.rate,top);
 if(!more)want=min(want,need*9+.4);
 return rate+(dir*want-rate)*(1-exp(-dt*f.set*2));
}
// Realistic keeps turning: the rotation has to be set in the first moments after take-off,
// then held tucked to spin fast or opened up to slow it.
function thrown(rate,ask,f,dt,early){
 if(ask)return rate+(ask*f.rate-rate)*(1-exp(-dt*f.set*(early?1:f.late)));
 return rate+(rate*f.open-rate)*(1-exp(-dt*5));
}
// Skis spin whole turns. Fun only starts one when there is air enough to bring it round.
function skiSpin(p,input,f,dt,left){
 const togo=abs(p.stanceGoal-p.stance);
 if(input.swap&&togo<PI&&(!f.assist||left>=(togo+turn)/f.spin+.05)){
   p.stanceGoal+=(sign(input.steer||0)||1)*turn;p.spins+=2;
 }
 const d=p.stanceGoal-p.stance,step=f.spin*dt;
 if(d)p.stance=abs(d)<=step?p.stanceGoal:p.stance+sign(d)*step;
}
export function airTricks(p,input,dt,m,left=9){
 const fresh=p.flight<=dt*1.5,[flip,side]=wish(p,input,fresh),f=m.flip,early=p.flight<f.window;
 if(fresh)p.fakie=!!p.switch;   // p.spins is counted in the air only and cleared on every landing and crash
 if(skis(p))skiSpin(p,input,f,dt,left);
 p.pitchRate=f.assist?assisted(p.pitch,p.pitchRate,flip,f,dt,left):thrown(p.pitchRate,flip,f,dt,early);
 p.rollRate=f.assist?assisted(p.roll,p.rollRate,side,f,dt,left):thrown(p.rollRate,side,f,dt,early);
 p.pitch+=p.pitchRate*dt;p.roll+=p.rollRate*dt;
}
const lean=a=>abs(a-round(a/turn)*turn);   // how far from upright
const names=['','','Double ','Triple ','Quad '];
// Called when the skis touch down. slammed says the landing was too hard to ride out.
// Returns 0 for a clean landing, 1 for a sketchy one and 2 for a crash. A landed trick is
// scored and announced with the event 'trick'.
export function landTricks(p,m,slammed=false){
 const off=max(lean(p.pitch),lean(p.roll)),f=m.flip;
 const flips=round(p.pitch/turn),sides=round(p.roll/turn);
 // A board that has not come all the way round lands across the line of travel.
 const spins=p.spins||0,askew=abs((p.stanceGoal||0)-(p.stance||0));
 let verdict=slammed?2:off<f.clean?0:off<f.sketchy?1:2;
 if(verdict<2&&askew>.35)verdict=askew>1.1&&!f.assist?2:1;
 const parts=[];
 if(flips)parts.push((names[abs(flips)]??abs(flips)+'x ')+(flips>0?'backflip':'front flip'));
 if(sides)parts.push((names[abs(sides)]??abs(sides)+'x ')+'side flip '+(sides>0?'right':'left'));
 if(spins)parts.push(String(spins*180));
 let name=(p.fakie&&parts.length?'switch ':'')+parts.join(' + ');
 name=name.charAt(0).toUpperCase()+name.slice(1);
 p.spins=0;
 if(skis(p))p.stance=p.stanceGoal=0;   // skis land pointing down the hill: what is left of a spin is shaken out or becomes the fall
 if(verdict<2){
   const turns=abs(flips)+abs(sides)+spins,kinds=!!flips+!!sides+!!spins;
   let points=0;
   if(turns)points=((500*abs(flips)**1.4+600*abs(sides)**1.4+150*spins**1.3)*(kinds>1?1.5:1)+60*p.flight)*(p.fakie?1.25:1);
   else if(p.flight>1.5){points=80*p.flight;name='Big air'}
   if(turns&&name===p.trick?.name&&!p.trick.crashed)points*=.6;   // the same trick twice running is worth less
   points=round(points*(verdict?.5:1)*p.flow/10)*10;
   if(points){
     p.trick={name,points,clean:!verdict,crashed:false,flips,sides,spins,flow:p.flow,time:p.time};
     p.score+=points;p.tricks++;
     if(!p.best||points>p.best.points)p.best={name:(verdict?'Sketchy ':'')+name,points};
     if(turns&&!verdict){p.flow=min(5,p.flow+.5)}
     p.flowTime=4;
     p.events.push('trick');
   }
   // What is left of the lean is shaken out on the snow.
   p.pitch-=flips*turn;p.roll-=sides*turn;
 }else{
   p.trick={name:name||(off>.2?'Flip':'Landing'),points:0,clean:false,crashed:true,flips,sides,spins,flow:p.flow,time:p.time};
   p.flow=1;p.flowTime=0;
 }
 if(verdict<2)p.pitchRate=p.rollRate=0;   // a crash carries the rotation on (crash.js)
 return verdict;
}
// On the snow any small lean left over eases back to upright.
export function settleTricks(p,dt){
 if(p.crash)return;   // a rider who is down is turned by crash.js
 const k=exp(-dt*14);
 p.pitch*=k;p.roll*=k;
}
