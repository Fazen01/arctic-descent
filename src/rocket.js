// Rocket boost. Optional and off by default: newRun(course,{rocket:true}) straps a
// rocket pack on, for skis or a snowboard. Holding boost burns fuel for a burst of thrust
// along the line of travel. The tank refills by itself a moment after the burn stops.
// In the air the rocket also carries the rider a little further.
//  p.rocket  null without a rocket, or {fuel,burn,on,rest,spent,used}:
//            fuel   0..1, what is left in the tank
//            burn   0..1, how hard the rocket is firing right now (smooth, for the flame)
//            on     true while it fires
//            rest   seconds until the tank starts to refill
//            spent  true after running dry, until the rider lets go of boost
//            used   seconds of burn so far in this run
//            pulse  seconds remaining on a one-thumb burst
// Input: input.boost held. Tuck and brake held together do the same, for touch screens.
// Events: 'boost' when it lights, 'boostEnd' when it stops and 'empty' when the tank runs dry.
const {min,max,exp}=Math;
export function startRocket(p,on){
 p.rocket=on?{fuel:1,burn:0,on:false,rest:0,spent:false,used:0,pulse:0}:null;
}
// True when the rider is asking for the rocket.
export function boosting(p,input){
 const r=p.rocket;
 if(!r)return false;
 if(input.brake||p.crash)r.pulse=0;
 return !!(input.boost||r.pulse>0||(input.tuck&&input.brake));
}
// Called every step by simulate(). k is the mode's rocket values (modes.js), ask says
// whether boost is held. Returns the thrust in m/s² along the line of travel.
export function rocket(p,k,ask,dt){
 const r=p.rocket;
 if(!r)return 0;
 r.pulse=max(0,r.pulse-dt);
 if(p.crash||p.done){ask=false;r.pulse=0}
 if(!ask)r.spent=false;
 if(ask&&!r.on&&!r.spent&&r.fuel>=k.spark){r.on=true;p.events.push('boost')}
 if(r.on&&(!ask||r.fuel<=0)){
   r.on=false;r.rest=k.rest;
   if(r.fuel<=0){r.pulse=0;r.spent=true;p.events.push('empty')}else p.events.push('boostEnd');
 }
 if(r.on){r.fuel=max(0,r.fuel-dt/k.burn);r.used+=dt}
 else if(r.rest>0)r.rest=max(0,r.rest-dt);
 else r.fuel=min(1,r.fuel+dt/k.refill);
 r.burn+=((r.on?1:0)-r.burn)*(1-exp(-dt*(r.on?15:11)));
 if(r.burn<.001&&!r.on)r.burn=0;
 // Keep a short visual afterglow without continuing to accelerate,
 // or leaving the raised top speed active when the tank is empty.
 return r.on?r.burn*k.thrust:0;
}
// The highest speed the rider may reach on this step. While it fires, the rocket lifts
// the mode's limit. Afterwards the rider keeps the extra speed until drag takes it away,
// but cannot add to it.
export function topSpeed(p,m,thrust){
 const usual=m.speed[1];
 if(!p.rocket)return usual;
 const lifted=usual*m.rocket.top;
 return thrust>0?lifted:max(usual,min(p.speed,lifted));
}
