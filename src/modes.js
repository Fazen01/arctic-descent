// Physics modes. Fun keeps the original arcade handling, with lighter gravity for bigger air.
// Realistic follows the forces on a real skier: gravity along the line of travel,
// snow friction, air drag, limited edge grip and landings that have to be absorbed.
const {abs,sqrt,cos,min,max}=Math;
const clamp=(n,a,b)=>max(a,min(n,b));
const fade=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
const G=9.81;
// Free skiing uses SI units. Mass includes gear. These are tuning
// assumptions for a compact skier at altitude, not a measured rider.
export const glideModel={mass:52,density:1.2,standingArea:.39,tuckedArea:.21,
 packed:.035,soft:.115};
export function downhillForce(p,m,grade,powder){
 const skier=glideModel,v=p.speed,soft=powder*m.sink;
 // grade is tan(theta) along the skis. A traverse still carries the
 // normal load of the full slope, even on a nearly level traverse.
 const sin=grade/Math.hypot(1,grade),normal=G/Math.hypot(1,max(abs(grade),p.steep||0));
 const area=skier.standingArea+(skier.tuckedArea-skier.standingArea)*p.tuck;
 const drag=.5*skier.density*area/skier.mass*v*v;
 const friction=(skier.packed+(skier.soft-skier.packed)*soft)*normal+.0016*soft*v*v;
 // Edge wash and braking dissipate energy. Clean carves cost much
 // less speed than a sideways skid. A push only comes from input.
 const edge=abs(p.turn)**2*(.32+.019*v)*m.scrub;
 const skid=p.skid*(1.9+.105*v);
 const brake=p.brake*(3.25+.17*v)*m.stop;
 const push=3.45*m.push*p.tuck*fade(6.6,1.4,v)*(1-p.brake);
 return G*sin-friction-drag-edge-skid-brake+push;
}
export const modes={
 fun:{
  id:'fun',name:'Fun',note:'Extra push on gentle slopes, forgiving turns and bigger air',
  slope:[-.095,.56],speed:[1.9,37],
  gravity:8.6,hop:5,reach:.22,airYaw:5,airControl:.5,steer:()=>8.6,
  grip:0,heavy:10,heavyKeep:.9,
  hitKeep:.29,hitTime:1.35,
  // Slower than this, in m/s, a rock, a cabin or a tree is only a bump and no crash (crash.js).
  bump:5.5,
  // A crash (crash.js): seconds down for a light and a heavy one, how long getting up takes,
  // the share of speed kept by kind, sliding friction (constant, per m/s), how much of the
  // slope's pull acts on a fallen rider, and the seconds of safety after getting up.
  fall:{time:[1.15,1.5],up:.45,keep:{slam:.5,hit:.55,collide:.45},slide:[2,.5],pull:0,safe:.9},
  // The rocket (rocket.js): thrust in m/s², seconds a full tank burns, seconds to refill it,
  // the pause before it refills, the least fuel that lights it, the share of thrust that
  // lifts the rider in the air, how far it raises the top speed, and the share of the
  // gold time that earns Gold with a rocket (about what a rider gains by using it well).
  rocket:{thrust:13,burn:2.6,refill:8,rest:.8,spark:.12,lift:.32,top:1.3,gold:.92},
  // Carving (carve.js): how much lean counts as being on an edge, seconds an arc must be
  // held and the longest pause between edges for a linked turn, the speed in m/s a linked
  // turn gives back, how much quicker the edge goes in through the flat of the ski and in
  // the light moment after a linked turn, and the share of full lean shown at walking pace.
  carve:{edge:.35,hold:.35,quick:.32,kick:.8,bite:.3,float:.5,upright:.55},
  // Slipstream behind another rider (feel.js): a steady pull in m/s² and the air drag taken away.
  // deepSteer is how much slower the edges answer in deep snow.
  draft:[1.2,0],deepSteer:.3,
  // A close call counts inside this gap in metres, and gives this much speed at most.
  margin:1.6,kick:1.5,
  // Flips: top rate in rad/s, how fast it builds, and how far from upright a landing may be.
  // spin is how fast skis turn a 360 about the upright axis, in rad/s.
  flip:{rate:7.6,rush:1.3,set:7,assist:true,window:0,clean:.6,sketchy:1.15,spin:9.5},
  // The original arcade force: a steady pull, a strong slope term and heavy drag.
  drive(p,fall,off){
   // push is the share of the steady pull a rider without poles gets while slow.
   return 1.84*(1-(1-this.push)*fade(9,3,p.speed))+fall*11.4+p.tuck*.46-(.011-.004*p.tuck+.016*off*this.sink)*p.speed*p.speed
    -abs(p.turn)**1.7*2.7*this.scrub-p.brake*(10+p.speed*.46)*this.stop;
  },
  glide(p,fall){return fall*5}
 },
 realistic:{
  id:'realistic',name:'Realistic',note:'Glide with the slope, tuck for speed and land upright',
  slope:[-.4,1.1],speed:[.8,50],
  gravity:G,hop:3.2,reach:.18,airYaw:.35,airControl:.12,
  // Edge changes take longer at speed, so a short tap makes a small correction.
  steer:v=>8.6/(1+v/14),
  // Sideways acceleration the edges can hold, on the piste and in deep snow, in m/s².
  grip:17,gripDeep:9,slip:[.34,1.05],heavy:4.6,heavyKeep:.72,
  hitKeep:.1,hitTime:2.1,margin:1.2,kick:0,bump:4,
  fall:{time:[1.8,2.8],up:.7,keep:{slam:.5,hit:.45,collide:.45},slide:[2.5,.6],pull:1,safe:.6},
  rocket:{thrust:9,burn:2,refill:13,rest:1.2,spark:.2,lift:.15,top:1.2,gold:.85},
  carve:{edge:.35,hold:.45,quick:.6,kick:.3,bite:.15,float:.8,upright:.4},
  draft:[0,.0011],deepSteer:.4,
  // A rotation is set in the first moments after take-off. Later the rider can only
  // stay tucked to keep it fast or open up to slow it (open is the share of the rate kept).
  // hold: on the keys a flip needs jump held as well, so it is never thrown by accident.
  flip:{rate:5.6,set:6,assist:false,hold:true,window:.3,late:.22,open:.45,clean:.32,sketchy:.62,spin:8},
  friction:.03,deep:.085,drag:.0042,tuckDrag:.0028,
  drive(p,fall,off){
   const flat=1/sqrt(1+fall*fall),v=p.speed;
   return G*flat*(fall*cos(p.yaw)-this.friction-this.deep*off*this.sink)
    -(this.drag-this.tuckDrag*p.tuck+.002*off*this.sink)*v*v
    -abs(p.turn)**1.6*(.6+.024*v)*this.scrub-p.skid*(1.6+.09*v)-p.brake*(3.4+.21*v)*this.stop
    +1.7*this.push*fade(8,2,v)*(1-p.brake);   // poling and skating away from a standstill
  },
  glide(p){return -(this.drag-this.tuckDrag*p.tuck)*p.speed*p.speed}
 }
};
// What the gear changes (board.js). These are the values for skis.
for(const m of Object.values(modes))Object.assign(m,{push:1,sink:1,scrub:1,stop:1,arc:1,leanRate:10});
export const modeList=[modes.realistic,modes.fun];
// Difficulty levels for time trials. They set the gates, not the physics: how wide a gate
// is and how far the gates swing from side to side (shares of the Medium course), the
// seconds a missed gate costs, and the share of the Medium gold time that earns Gold.
export const trialLevels=[
 {id:'easy',name:'Easy',note:'Wide gates on a straighter line, 1 s for a miss',gate:1.35,swing:.74,penalty:1,gold:1.08},
 {id:'medium',name:'Medium',note:'The standard course, 2 s for a miss',gate:1,swing:1,penalty:2,gold:1},
 {id:'hard',name:'Hard',note:'Narrow gates set wider apart, 4 s for a miss',gate:.8,swing:1.12,penalty:4,gold:.96}
];
export const trialOf=id=>trialLevels.find(l=>l.id===id)??trialLevels[1];
export const modeOf=id=>modes[id]??modes.fun;
// Records, ghosts and gold times are kept apart for every setup that changes how fast a run can be.
export function slot(trailId,setup={}){
 const level=trialOf(setup.level).id;
 return trailId+'-'+modeOf(setup.mode).id+(setup.gear==='board'?'-board':'')+(setup.rocket?'-rocket':'')+(level!=='medium'?'-'+level:'');
}
// Time for a straight, tucked descent of a height profile. It compares what the
// same slope gives in each mode, so a gold time set for one can be scaled to another.
// mode is a mode id, or the physics a rider is on (rigOf in board.js) to allow for the gear.
export function pace(profile,length,mode){
 const m=typeof mode==='object'?mode:modeOf(mode),p={speed:6.5,tuck:1,turn:0,brake:0,yaw:0,skid:0},dt=1/30;
 let s=0,t=0;
 while(s<length&&t<1200){
  const fall=clamp((profile(s-3)-profile(s+3))/6,...m.slope);
  p.speed=clamp(p.speed+m.drive(p,fall,0)*dt,...m.speed);
  s+=p.speed*dt/sqrt(1+fall*fall);t+=dt;
 }
 return t;
}
