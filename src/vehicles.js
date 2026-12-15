// Vehicles on the open mountain: the physics shared by the snowmobile (snowmobile.js)
// and the steering sled (sled.js). A vehicle is ridden on an open course (offpiste.js),
// so it can go wherever the elevation data reaches. The ground under it is the course's
// own surface: the real elevation, lightly evened out only on the groomed pistes.
// Pure logic. vehicleview.js draws the machines.
//
// The run state is the one newRun() makes, so the view, the HUD, crashes (crash.js) and
// close calls (feel.js) work unchanged. A vehicle adds p.vehicle:
//  kind      'snowmobile' or 'sled'
//  v         speed along the heading in m/s, negative when reversing (p.speed is its size)
//  steer     -1..1, where the skis or the steering wheel point, smoothed
//  throttle  0..1, smoothed (always 0 on a sled)
//  brake     0..1, smoothed
//  slip      m/s the machine slides sideways down a cross slope, positive to the right
//  load      sideways acceleration of the turn in m/s²
//  pitch     radians the nose points up (the real slope along the heading)
//  bank      radians the machine leans to the right (the real slope across it)
//  travel    metres moved, for turning the track
//  reverse   true while backing up
//  wall      true while the edge of the elevation data stops it
//  trail     the marked snowmobile trail it is on, or null (snowmobile only)
//  tipping   seconds a sled has been turning harder than it can stand (sled only)
//  walking   true while the rider pushes a sled along with the feet (sled only)
//  summit    the ride time at which it first reached the top of Nordalsfjäll (snowmobile only)
// Events: 'land', 'heavy', 'slam' (landings), 'hit' (a solid thing at speed), 'bump' (the
// same, slowly), 'roll' (rolled over on a steep side slope), 'tip' (a sled turned too hard),
// 'wall' (stopped by the edge of the data), 'finish' (when the rig says the ride is over).
import {angleDiff,edgeDistance} from './earth.js';
import {modeOf} from './modes.js';
import {crash,fallen,strike,stunned} from './crash.js';
import {feel} from './feel.js';
import {rocket,boosting} from './rocket.js';

const {abs,sin,cos,tan,atan,atan2,hypot,sqrt,min,max,sign,exp,PI}=Math;
const clamp=(v,a,b)=>max(a,min(v,b)),mix=(a,b,t)=>a+(b-a)*t;
export const G=9.81;
const idle={steer:0};
export const vehicleRules={
 wall:18,    // a vehicle that cannot leave the map stops this many metres inside the edge of the data
 slow:.6,    // and is held to this many m/s per metre left before that
 parked:.05  // slower than this with nothing pushing it, a machine stands still
};
// A rig describes one kind of vehicle. rig.fun and rig.realistic hold its numbers for the
// two physics modes (the fields are explained in snowmobile.js), rig.rocket says whether it
// can carry a rocket pack, and rig.force(V,p,k,sine,off)
// returns {pull,resist}: the acceleration along the heading from engine and gravity, and
// the size of everything that only ever opposes the motion (snow, air, brakes).
export const rigValues=p=>p.vehicle.rig[modeOf(p.mode).id];

// Put the rider of a fresh run state on a vehicle. `at` is {east,north,heading} in world
// metres and radians clockwise from north; without it the ride starts where the run does.
export function mount(c,p,rig,at){
 if(!c.open)throw new Error('Vehicles are ridden on the open mountain');
 p.vehicle={kind:rig.kind,rig,v:0,steer:0,throttle:0,brake:0,slip:0,load:0,skid:0,pitch:0,bank:0,travel:0,
   reverse:false,held:0,wall:false,trail:null,tipping:0,rest:0,push:0,walking:false};
 if(at)c.place(p,at.east,at.north,at.heading,0);
 p.speed=0;p.record=[];p.tuck=0;
 const k=rigValues(p);
 p.vehicle.v=p.speed=k.launch??0;
 c.arrive(p);p.where=null;   // world position, distance to the edge
 return p;
}
// One step of dt seconds. input: steer -1..1, tuck (throttle, or lean forward on a sled), brake.
export function drive(c,p,input={},dt=1/120){
 if(p.done)return;
 const V=p.vehicle,rig=V.rig,m=modeOf(p.mode),k=rig[m.id];
 // Speed taken off from outside since the last step (a collision with another rider,
 // riders.js) comes off the machine too.
 if(p.speed<abs(V.v)-1e-6)V.v=sign(V.v)*p.speed;
 p.time+=dt;p.lock=max(0,p.lock-dt);p.crash=max(0,p.crash-dt);
 const out=p.crash>stunned;
 if(out)input=idle;
 // A rocket pack (rocket.js) pushes a vehicle whose rig takes one. Tuck and brake together
 // also fire it, for touch screens, and then neither leans nor brakes.
 const boost=!!rig.rocket&&boosting(p,input);
 if(boost&&input.tuck&&input.brake)input={...input,tuck:false,brake:false};
 const thrust=p.rocket&&rig.rocket?rocket(p,m.rocket,boost,dt):0;
 p.spring*=exp(-dt*8);
 const blend=rate=>1-exp(-dt*rate);
 const grounded=p.air<=.001,x=p.x,s=p.s;
 // Deep snow everywhere except on groomed pistes, and on whatever else the rig knows is packed.
 const off=rig.snow?rig.snow(c,p,c.powder(x,s)):c.powder(x,s);
 p.off=off>.65;
 V.steer=mix(V.steer,clamp(input.steer||0,-1,1),blend(grounded?k.steerRate:k.steerRate*.3));
 V.throttle=mix(V.throttle,k.thrust&&input.tuck&&!input.brake?1:0,blend(6));
 V.brake=mix(V.brake,input.brake?1:0,blend(9));
 // Holding the brake at a standstill backs a machine with a reverse gear up.
 V.held=input.brake&&abs(V.v)<.5?V.held+dt:0;
 if(k.reverse&&V.held>.4)V.reverse=true;
 if(!input.brake)V.reverse=false;
 p.turn=V.steer;p.brake=grounded&&!V.reverse?V.brake:0;
 p.tuck=mix(p.tuck,rig.crouch?rig.crouch(V,input):0,blend(6.5));
 // The real slope under the machine: along the heading and across it, in drop per metre.
 const fall=clamp(c.slope(x,s,p.yaw,k.span,k.span),-1.6,1.6),flat=1/sqrt(1+fall*fall);
 const cross=clamp(c.slope(x,s,p.yaw+PI/2,k.half,k.half),-1.6,1.6);
 const was=V.v;
 if(out){
   // Thrown off: the machine comes to rest by itself.
   V.v-=sign(V.v)*min(abs(V.v),(k.wreck??7)*dt);
 }else if(grounded){
   const f=rig.force(V,p,k,fall*flat,off,flat);
   V.v+=(f.pull+thrust)*dt;
   // Snow, air and brakes can stop the machine but never push it backward.
   V.v-=sign(V.v)*min(abs(V.v),f.resist*dt);
 }else{
   V.v+=(thrust-k.drag*V.v*abs(V.v))*dt;
   if(thrust)p.vy+=thrust*m.rocket.lift*dt;   // in the air the rocket carries it further
 }
 // While it fires the rocket lifts the top speed. Afterwards the extra speed is kept until
 // drag takes it away, but cannot be added to (as on skis, rocket.js).
 const lifted=p.rocket?k.max*m.rocket.top:k.max;
 V.v=clamp(V.v,-(k.reverse||0),thrust>0?lifted:max(k.max,min(was,lifted)));
 // Steering: the front skis set the arc, and the snow holds only so much sideways force.
 let rate=0;
 if(grounded&&!out){
   const grip=mix(k.grip,k.gripDeep,off),speed=max(abs(V.v),.01);
   rate=V.v/k.wheelbase*tan(V.steer*k.lock);
   const most=abs(V.steer)*grip/speed;
   V.skid=mix(V.skid,abs(rate)>most&&speed>6?min(1,abs(V.steer)*(.35+V.brake)):0,blend(8));
   rate=clamp(rate,-most,most);
   // Slower than a walk, the rider of a sled turns it round on the spot with the feet.
   if(k.pivot&&speed<k.walk)rate+=V.steer*k.pivot*(1-speed/k.walk);
 }else if(!out){rate=V.steer*(k.airTurn??0);V.skid*=exp(-dt*6)}
 p.yaw=angleDiff(p.yaw+rate*dt,0);p.line=p.yaw;
 V.load=rate*V.v;
 p.lean=mix(p.lean,clamp(V.load/G,-1,1)*(k.lean??.5),blend(8));
 // A sled that turns harder than it can stand lifts its inside runner and, if the rider
 // keeps the wheel over, tips them out. With the brakes dug in it stays down.
 if(k.tip&&grounded&&!p.crash&&!p.safe&&abs(V.load)>k.tip&&V.brake<.5){
   V.tipping+=dt;
   if(V.tipping>k.tipTime&&crash(p,'slam',{side:sign(V.load),power:.5})){V.tipping=0;p.events.push('tip')}
 }else V.tipping=max(0,V.tipping-dt*2);
 // On a steep cross slope the machine slides sideways toward the low side.
 V.slip=mix(V.slip,grounded?sign(cross)*max(0,abs(cross)-k.hold)*k.drift:0,blend(2.5));
 // And on a very steep one it rolls over. It ends up pointing down the fall line.
 if(grounded&&abs(cross)>k.rollover&&abs(V.v)>1&&!p.crash&&!p.safe&&crash(p,'slam',{side:sign(cross),power:.6})){
   p.yaw=p.line=c.fallLine(x,s).yaw;V.v*=.3;V.slip=0;p.events.push('roll');
 }
 const run=V.v*flat*dt,sy=sin(p.yaw),cy=cos(p.yaw);
 let nx=x+run*sy+V.slip*dt*cy,ns=s+run*cy-V.slip*dt*sy;
 if(k.wall){
   // The snowmobile cannot leave the map: heading for the edge of the data it slows to a stop.
   const edge=(c.edgeDistance??edgeDistance)(...c.xy(nx,ns)),outward=edge<(p.edge??Infinity);
   const stopped=V.wall;
   V.wall=false;
   if(outward&&edge<vehicleRules.wall+40){
     const cap=max(0,edge-vehicleRules.wall)*vehicleRules.slow;
     if(abs(V.v)>cap)V.v=sign(V.v)*cap;
     if(edge<=vehicleRules.wall){nx=x;ns=s;V.v=V.slip=0;V.wall=true;if(!stopped)p.events.push('wall')}
   }
 }
 p.x=nx;p.s=ns;p.dist+=hypot(nx-x,ns-s);V.travel+=run;
 // While the machine is on the snow, vy follows the vertical speed of the ground under it.
 // It takes off where the real ground drops away faster than gravity (as a skier does in ski.js).
 const floor=c.height(p.x,p.s),drop=(floor-p.ground)/dt,flying=p.air>0;
 p.ground=floor;
 if(p.lift>0||p.vy-m.gravity*dt>drop){
   p.vy-=m.gravity*dt;
   p.lift=max(0,p.lift+(p.vy-drop)*dt);
   p.air=max(0,p.lift-k.reach);   // the suspension soaks up the first part
   if(p.air>0){p.airtime+=dt;p.flight+=dt}
   else if(flying){
     const along=max(1,abs(V.v)*flat),impact=max(0,drop-p.vy)/sqrt(1+(drop/along)**2);
     p.spring=max(p.spring,min(1,impact/4.5));
     if(p.flight>.25){
       p.airs++;
       if(impact>k.slam){crash(p,'slam');p.events.push('slam')}
       else{
         if(impact>k.heavy){V.v*=k.heavyKeep;p.events.push('heavy')}
         p.events.push('land');
       }
     }
     p.flight=0;
   }
   if(!p.lift)p.vy=drop;
 }else p.vy=drop;
 p.y=floor+p.air;
 p.speed=abs(V.v);
 // Rocks and cabins are solid. At speed the rider is thrown off; slowly the machine just stops against them.
 if(p.air<1.6)for(const obj of c.obstacles){
   if(abs(obj.s-p.s)>obj.r+k.body+.5)continue;
   const gap=hypot(obj.s-p.s,obj.x-p.x);
   if(gap>=obj.r+k.body)continue;
   const what=obj.r>4?'hut':'rock';
   if(p.speed>k.bump&&!p.crash&&!p.safe){
     strike(c,p,obj,what);
     V.v=sign(V.v||1)*p.speed*.4;
   }else{
     // Pushed back out to its surface, with a little bounce.
     const ux=(p.x-obj.x)/(gap||1),us=(p.s-obj.s)/(gap||1),into=-(sy*ux+cy*us)*sign(V.v||1);
     p.x=obj.x+ux*(obj.r+k.body);p.s=obj.s+us*(obj.r+k.body);
     if(into>0){if(abs(V.v)>1.5)p.events.push('bump');V.v*=-.25*into}
   }
   p.line=p.yaw;p.y=p.ground=c.height(p.x,p.s);p.air=p.lift=0;p.vy=-13;p.speed=abs(V.v);
   break;
 }
 fallen(p,dt);
 // Sense of speed, close calls, and the trees and pylons a rider can run into (feel.js).
 const before=p.speed;
 feel(c,p,dt);
 if(p.speed!==before)V.v=sign(V.v||1)*p.speed;
 if(p.crash>stunned)p.line=p.yaw;
 p.top=max(p.top,p.speed);
 // How the machine sits on the ground, for the model.
 V.pitch=mix(V.pitch,grounded?atan(-fall):clamp(atan2(p.vy,max(4,p.speed)),-.7,.5),blend(grounded?9:3));
 V.bank=mix(V.bank,grounded?atan(cross):0,blend(7));
 // The course keeps the world position, warns of the edge and says where a descent ends.
 const arrived=c.arrive(p);
 if(rig.arrive?rig.arrive(c,p,arrived,dt):arrived){p.done=true;p.events.push('finish')}
}
