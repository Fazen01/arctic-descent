// Crashes. A bad landing, an obstacle or a collision puts the rider down. The rider
// tumbles, slides to a near stop on the snow and gets back on their feet.
//  crash(p,kind,{side,power,what})  puts a rider down. kind is 'slam' (bad landing),
//           'hit' (an obstacle) or 'collide' (another rider). Returns false if already down.
//  p.crash  seconds until the rider is back in control, 0 while riding
//  p.down   0..1  how far off their feet: 0 upright, 1 lying on the snow
//  p.pitch, p.roll  the body's rotation, as in a flip. The tumble turns them, leaves the
//           rider lying (a quarter turn from upright) and brings them back to 0 on the way up.
//  p.wreck  the crash in progress or the last one:
//           {kind,what,time,total,side,power,speed,axis,phase,over}
//           side is -1 when the rider is thrown to the left, 1 to the right, 0 straight over.
//           phase is 'tumble', 'slide' or 'up'. what names the thing that was hit, if any.
//  p.safe   seconds after getting up in which nothing can knock the rider down again
//  p.crashes  how many so far
// Events: 'crash' when it starts and 'up' when the rider is back on their feet.
import {modeOf} from './modes.js';
const {abs,sign,min,max,round,sin,cos,atan2,hypot,sqrt,PI}=Math;
const clamp=(n,a,b)=>max(a,min(n,b));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
const turn=2*PI;
// Control comes back this long before the rider is fully upright.
export const stunned=.42;
export function startCrash(p){
 Object.assign(p,{crash:0,down:0,safe:0,crashes:0,wreck:null});
}
const upright=a=>round(a/turn)*turn;
// The next angle at which the body lies flat when it keeps turning in direction dir.
function lying(from,dir,turns){
 let a=upright(from)+dir*PI/2;
 while(dir*(a-from)<.5)a+=dir*turn;
 return a+dir*turn*turns;
}
export function crash(p,kind='hit',o={}){
 if(p.done||(p.crash>0&&p.wreck&&!p.wreck.over))return false;
 const m=modeOf(p.mode),f=m.fall;
 const power=clamp(o.power??p.speed/22,.25,1.3);
 const total=o.time??mix(f.time[0],f.time[1],min(1,power));
 const side=sign(o.side||0);
 // Which way the body goes over. A rotation already under way carries on; a knock from
 // another rider is a roll to the side; otherwise the rider goes over the tips.
 const offPitch=p.pitch-upright(p.pitch),offRoll=p.roll-upright(p.roll);
 const rolling=kind==='collide'||abs(p.rollRate)>abs(p.pitchRate)+.5||(abs(offRoll)>abs(offPitch)+.2&&abs(p.rollRate)>=abs(p.pitchRate));
 const axis=rolling?'roll':'pitch',from=[p.pitch,p.roll],rest=[upright(p.pitch),upright(p.roll)];
 const k=rolling?1:0,rate=rolling?p.rollRate:p.pitchRate,off=rolling?offRoll:offPitch;
 const dir=kind==='collide'&&side?side:sign(abs(rate)>1?rate:0)||sign(abs(off)>.2?off:0)||(rolling?side||1:-1);
 rest[k]=lying(from[k],dir,power>.8&&kind!=='slam'?1:0);
 // Start turning as fast as the rider already was, and never slower than a fall.
 const far=abs(rest[k]-from[k]),spin=clamp(2*far/max(abs(rate),3.2+3*power),.3,max(.3,total-f.up-.1));
 p.wreck={kind,what:o.what??null,time:p.time,total,side,power,speed:p.speed,axis,phase:'tumble',over:false,from,rest,spin};
 p.crash=total;p.crashes++;p.streak=0;p.flow=1;p.flowTime=0;
 p.speed=max(m.speed[0],p.speed*(f.keep[kind]??f.keep.hit));
 p.pitchRate=p.rollRate=0;p.lock=0;p.spins=0;
 p.grab=0;p.grabTime=0;p.grabKind=null;   // lets go of a grab (tricks.js)
 p.events.push('crash');
 return true;
}
// Called every step by simulate(). Moves the tumble along and gets the rider up.
export function fallen(p,dt){
 if(p.safe>0)p.safe=max(0,p.safe-dt);
 let w=p.wreck;
 if(p.crash>0&&(!w||w.over)){
   // Something set p.crash by hand (older code): make it a proper crash of that length.
   const left=p.crash,speed=p.speed;p.crash=0;
   if(crash(p,'hit',{time:left})){p.speed=speed;p.events.pop()}   // no second knock and no second 'crash' event
   w=p.wreck;
 }
 if(!w||w.over)return;
 const f=modeOf(p.mode).fall,since=p.time-w.time,left=p.crash;
 if(left<=0){
   w.over=true;w.phase='up';p.down=0;p.pitch=p.roll=0;p.safe=f.safe;p.events.push('up');
   return;
 }
 const rise=ease(0,f.up,left);   // 1 while down, falling to 0 as the rider stands up
 p.down=min(ease(0,.2,since),rise);
 w.phase=left<=f.up?'up':since<w.spin?'tumble':'slide';
 const u=min(1,since/w.spin),out=1-(1-u)*(1-u);
 for(const [k,key] of [[0,'pitch'],[1,'roll']]){
   const lie=mix(w.from[k],w.rest[k],out);
   p[key]=mix(upright(w.rest[k]),lie,rise)-(rise<=0?upright(w.rest[k]):0);
 }
}
// What the snow does to a rider who is down, in m/s²: sliding friction, and in
// Realistic the pull of the slope, so a fall on a steep face keeps sliding.
export function slide(p,m,fall){
 if(p.air>0)return 0;
 const f=m.fall;
 return -(f.slide[0]+f.slide[1]*p.speed)+f.pull*9.81*fall/sqrt(1+fall*fall);
}
// The rider has run into something solid: obj is {x,s,r} in course metres. The rider is
// put back on its surface, glances off it and, unless already down, crashes.
export function strike(c,p,obj,what='rock'){
 let nx=p.x-obj.x,ns=p.s-obj.s;const d=hypot(nx,ns)||1;
 nx/=d;ns/=d;
 const R=obj.r+.24;
 p.x=obj.x+nx*R;p.s=obj.s+ns*R;
 const vx=sin(p.yaw),vs=cos(p.yaw),into=-(vx*nx+vs*ns);
 const fresh=!p.crash&&!p.safe;
 let glance=1;
 if(into>0){
   // Lose the speed that was going into it and keep a little bounce.
   const bx=vx+nx*into*1.25,bs=vs+ns*into*1.25;
   glance=clamp(hypot(bx,bs),.2,1);
   p.yaw=c.open?atan2(bx,bs):clamp(atan2(bx,max(bs,.05)),-1.1,1.1);
 }
 if(fresh){
   crash(p,'hit',{side:sign(nx)||1,what});
   p.turn=sign(nx)*.5;p.events.push('hit');
 }
 p.speed=max(modeOf(p.mode).speed[0],p.speed*glance);
 return fresh;
}
