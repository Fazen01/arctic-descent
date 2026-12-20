// Flips. In the air the rider can rotate forward, backward or sideways. The landing is
// judged by how close to upright the rider is when the skis meet the snow.
//  p.pitch  radians turned about the hips: positive is a backflip, negative a front flip
//  p.roll   radians turned about the line of travel: positive is a side flip to the right
//  p.trick  the last landing: {name,points,clean,crashed,flips,sides,spins,grab,held,time}
// On a snowboard (board.js) half turns of the board in the air count too: a 180, a 360.
// A trick taken off switch is worth a quarter more. On skis a fresh press of input.swap in
// the air throws a whole spin, a 360, the way the rider is steering; p.stance is the angle.
//  p.best   the highest-scoring trick of the run, {name,points}, or null
//  p.tricks landed tricks so far. Points go to p.score with the p.flow multiplier.
// Grabs. Holding input.grab in the air reaches down for a ski or the board. The longer it is
// held the more it is worth, and it is scored with whatever flips and spins go with it.
// Which grab it is depends on the steering as the hand goes down (grabsFor below).
//  p.grab      0..1  how far into the grab the rider is (smooth, for the pose)
//  p.grabTime  seconds the grab has been held in this air
//  p.grabKind  the grab of this air, {name,hand,edge}, or null. hand is 1 for the leading
//              hand (the right hand on skis) and -1 for the other; edge is 1 for the toe
//              edge of a board or the same-side ski, -1 for the heel edge or the other ski.
// Fun lets go by itself before the snow. In Realistic a rider still holding on at
// touchdown lands sketchy, and a grab keeps the body small, so a rotation keeps its speed.
// Inputs, all optional: input.flip (-1 front .. 1 back) and input.side (-1 left .. 1 right)
// for sticks and dedicated keys. On the keys, a fresh press of tuck in the air is a front
// flip and of brake a backflip: by itself in Fun, with jump held (input.hold) in Realistic.
// Holding jump and steering in the air is a side flip.
const {abs,sign,min,max,round,exp,PI}=Math;
const skis=p=>p.gear!=='board';
const clamp=(n,a,b)=>max(a,min(n,b));
const turn=2*PI;
// The grabs of each gear: with no steering, steering right and steering left.
export const grabs={
 ski:[{name:'Safety grab',hand:1,edge:1},{name:'Mute grab',hand:1,edge:-1},{name:'Japan grab',hand:-1,edge:-1}],
 board:[{name:'Indy grab',hand:-1,edge:1},{name:'Mute grab',hand:1,edge:1},{name:'Melon grab',hand:1,edge:-1}]
};
export const grabsFor=p=>grabs[skis(p)?'ski':'board'];
// Seconds a grab must be held to count, the points it starts at and gains per second held,
// the longest hold that still adds to it, and how fast the hand goes down and comes back.
const grabbing={least:.25,points:[120,260],most:2.5,reach:11};
export function startTricks(p){
 Object.assign(p,{pitch:0,roll:0,pitchRate:0,rollRate:0,armFront:false,armBack:false,trick:null,tricks:0,best:null,
  grab:0,grabTime:0,grabKind:null,grabHeld:false});
}
// What the rider is asking for right now. Keys held since before take-off do not count,
// so tucking over a roller never becomes a flip by accident.
// In Realistic (f.hold) a press of tuck or brake only throws a flip while jump is held: a
// rotation there has to be meant, and reaching for the tuck or the brake in the air must
// never be a wipeout by accident. A stick (input.flip) is always meant.
function wish(p,input,fresh,f){
 // Jumping mid-carve must not commit the rider to a side flip. Q/E and
 // the right stick still work immediately, even during a hard turn.
 if(fresh){p.armFront=!input.tuck;p.armBack=!input.brake;p.armSide=!p.exploring||!input.steer}
 if(!input.steer)p.armSide=true;
 if(!input.tuck)p.armFront=true;
 if(!input.brake)p.armBack=true;
 const keyed=f.hold&&!input.hold?0:(p.armBack&&input.brake?1:0)-(p.armFront&&input.tuck?1:0);
 return [clamp((input.flip||0)+keyed,-1,1),
         clamp((input.side||0)+(input.hold&&p.armSide?sign(input.steer||0):0),-1,1)];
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
function thrown(rate,ask,f,dt,early,small=0){
 if(ask)return rate+(ask*f.rate-rate)*(1-exp(-dt*f.set*(early?1:f.late)));
 return rate+(rate*(f.open+(1-f.open)*small)-rate)*(1-exp(-dt*5));   // small: held in a grab, the body stays compact
}
// The hand goes down while grab is held and comes back when it is let go. A grab that was
// let go before it counted can be thrown again as a different one.
function reach(p,input,f,dt,left){
 // Fun lets go in time for the landing.
 const ask=!!input.grab&&!(f.assist&&left<.16);
 if(ask&&!p.grabHeld&&p.grabTime<grabbing.least){
   const steer=input.hold?0:sign(input.steer||0);   // jump held: the steering is a side flip
   p.grabKind=grabsFor(p)[steer>0?1:steer<0?2:0];p.grabTime=0;
 }
 p.grabHeld=!!input.grab;
 p.grab+=((ask&&p.grabKind?1:0)-p.grab)*(1-exp(-dt*grabbing.reach));
 if(p.grab>.8)p.grabTime+=dt;
}
// Skis spin whole turns. Fun only starts one when there is air enough to bring it round.
function skiSpin(p,input,f,dt,left){
 const togo=abs(p.stanceGoal-p.stance);
 if(input.swap&&togo<PI&&(p.exploring||!f.assist||left>=(togo+turn)/f.spin+.05)){
   p.stanceGoal+=(sign(input.steer||0)||1)*turn;p.spins+=2;
 }
 const d=p.stanceGoal-p.stance,step=(p.exploring?max(10.3,f.spin):f.spin)*dt;
 if(d)p.stance=abs(d)<=step?p.stanceGoal:p.stance+sign(d)*step;
}
// In free ski a tap commits to a rotation even if it's too late to make
// it. Release and press again to chain. The last quarter turn opens out.
function freestyle(p,key,angle,rate,ask,dt,real){
 if(!ask)p[key+'Held']=false;
 if(ask&&!p[key+'Held']){
   p[key+'Held']=true;
   p[key+'Aim']+=sign(ask)*turn;
 }
 const remaining=p[key+'Aim']-angle;
 // On a normal hop a rotation needs to be set early. The angular
 // speed is bounded so a last-second flick cannot right the body.
 const limit=real?9.55:8.7;
 const target=clamp(remaining*12,-limit,limit);
 return rate+(target-rate)*(1-exp(-dt*21));
}
export function airTricks(p,input,dt,m,left=9){
 const fresh=p.flight<=dt*1.5,f=m.flip,[flip,side]=wish(p,input,fresh,f),early=p.flight<f.window;
 if(fresh){
   p.pitchAim=p.rollAim=0;p.pitchHeld=p.rollHeld=false;
 }
 if(fresh)p.fakie=!!p.switch;   // p.spins is counted in the air only and cleared on every landing and crash
 if(fresh){p.grabTime=0;p.grabKind=null;p.grabHeld=false}   // a grab held since before take-off goes in at once
 if(skis(p))skiSpin(p,input,f,dt,left);
 reach(p,input,f,dt,left);
 const rotate=(key,angle,rate,ask)=>p.exploring&&!p.escape
   ?freestyle(p,key,angle,rate,ask,dt,!f.assist)
   :f.assist?assisted(angle,rate,ask,f,dt,left):thrown(rate,ask,f,dt,early,p.grab);
 p.pitchRate=rotate('pitch',p.pitch,p.pitchRate,flip);
 p.rollRate=rotate('roll',p.roll,p.rollRate,side);
 p.pitch+=p.pitchRate*dt;p.roll+=p.rollRate*dt;
}
const lean=a=>abs(a-round(a/turn)*turn);   // how far from upright
const names=['','','double ','triple ','quad '];   // the name as a whole gets its capital below
// Called when the skis touch down. The legs can absorb a straight drop.
// Returns 0 for a clean landing, 1 for a sketchy one and 2 for a crash. A landed trick is
// scored and announced with the event 'trick'.
export function landTricks(p,m){
 const off=max(lean(p.pitch),lean(p.roll)),f=m.flip;
 const flips=round(p.pitch/turn),sides=round(p.roll/turn);
 // A board that has not come all the way round lands across the line of travel.
 const spins=p.spins||0,askew=abs((p.stanceGoal||0)-(p.stance||0));
 let verdict=off<f.clean?0:off<f.sketchy?1:2;
 if(verdict<2&&askew>.35)verdict=askew>1.1&&(p.exploring||!f.assist)?2:1;
 // A grab counts once it has been held a moment. Still holding on when the snow arrives is sketchy.
 const held=min(p.grabTime||0,grabbing.most),grab=held>=grabbing.least&&p.grabKind?p.grabKind.name:null;
 if(!verdict&&!f.assist&&p.grab>.6)verdict=1;
 p.grabTime=0;p.grabKind=null;p.grabHeld=false;
 const parts=[];
 if(flips)parts.push((names[abs(flips)]??abs(flips)+'x ')+(flips>0?'backflip':'front flip'));
 if(sides)parts.push((names[abs(sides)]??abs(sides)+'x ')+'side flip '+(sides>0?'right':'left'));
 if(spins)parts.push(String(spins*180));
 if(grab)parts.push(parts.length?grab.replace(' grab',''):grab);
 let name=(p.fakie&&parts.length?'switch ':'')+parts.join(' + ');
 name=name.charAt(0).toUpperCase()+name.slice(1);
 p.spins=0;
 if(verdict===2)p.impactStance=p.stance||0;
 if(skis(p))p.stance=p.stanceGoal=0;
 if(verdict<2){
   const turns=abs(flips)+abs(sides)+spins+(grab?1:0),kinds=!!flips+!!sides+!!spins+!!grab;
   let points=0;
   if(turns)points=((500*abs(flips)**1.4+600*abs(sides)**1.4+150*spins**1.3+(grab?grabbing.points[0]+grabbing.points[1]*held:0))*(kinds>1?1.5:1)+60*p.flight)*(p.fakie?1.25:1);
   else if(p.flight>1.5){points=80*p.flight;name='Big air'}
   if(turns&&name===p.trick?.name&&!p.trick.crashed)points*=.6;   // the same trick twice running is worth less
   points=round(points*(verdict?.5:1)*p.flow/10)*10;
   if(points){
     p.trick={name,points,clean:!verdict,crashed:false,flips,sides,spins,grab,held,flow:p.flow,time:p.time};
     p.score+=points;p.tricks++;
     if(!p.best||points>p.best.points)p.best={name:(verdict?'Sketchy ':'')+name,points};
     if(turns&&!verdict){p.flow=min(5,p.flow+.5)}
     p.flowTime=4;
     p.events.push('trick');
   }
   // What is left of the lean is shaken out on the snow.
   p.pitch-=flips*turn;p.roll-=sides*turn;
 }else{
   p.trick={name:name||(off>.2?'Flip':'Landing'),points:0,clean:false,crashed:true,flips,sides,spins,grab,held,flow:p.flow,time:p.time};
   p.flow=1;p.flowTime=0;
 }
 if(verdict<2)p.pitchRate=p.rollRate=0;   // a crash carries the rotation on (crash.js)
 return verdict;
}
// On the snow any small lean left over eases back to upright.
export function settleTricks(p,dt){
 if(p.grab)p.grab=p.grab<.002?0:p.grab*exp(-dt*grabbing.reach);   // the hand comes back up
 if(p.crash)return;   // a rider who is down is turned by crash.js
 const k=exp(-dt*14);
 p.pitch*=k;p.roll*=k;
}
