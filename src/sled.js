// The steering sled: a sled with a steering wheel, a turning front ski and foot brakes,
// to ride down the mountain. It has no engine. Gravity on the real slope moves it, on the
// open course of offpiste.js with the vehicle physics of vehicles.js. It runs well on the
// groomed pistes and bogs down in the deep snow beside them.
// Pure logic. vehicleview.js draws it.
//
// Controls: left and right turn the wheel, brake digs the brakes in, and tuck leans the
// rider forward out of the wind. At a standstill tuck pushes off with the feet, uphill too
// (the rider walks the sled), and the wheel turns the sled round on the spot. With the rocket
// pack on, boost fires it.
import {mount,drive,G} from './vehicles.js';
import {newRun} from './ski.js';

const {abs,max,min}=Math;

// The numbers for each physics mode (the ones shared with the snowmobile are explained there):
//  max       the most it can reach, in m/s
//  launch    m/s of the push-off at the start of a ride
//  roll      resistance of the snow as a share of the weight, [groomed, deep]
//  drag      air resistance in 1/m sitting up, `tuck` the share taken off by leaning
//            forward, and `deep` what deep snow adds
//  brake     braking in m/s²
//  walk      m/s the rider makes pushing with the feet or walking the sled, `push` the
//            m/s² of it, and `climb` the steepest slope (rise per metre) it goes up that way
//  pivot     rad/s the rider turns the sled round on the spot
//  wheelbase metres from the front ski to the runners, and `lock` the angle of the front ski
//  grip      sideways acceleration the runners hold in a turn, groomed and `gripDeep` in deep snow
//  tip       sideways acceleration that lifts the inside runner. Held for `tipTime` seconds
//            it tips the rider out (Realistic only; in Fun the sled never tips)
//  rollover  cross slope beyond which it rolls over
export const sled={
 id:'sled',kind:'sled',name:'Steering sled',note:'Sled with a steering wheel and brakes. No engine: it runs down the real slope, best on the groomed pistes',
 rocket:true,   // the rider can wear the rocket pack (rocket.js)
 fun:{thrust:0,max:28,launch:4.5,reverse:0,roll:[.03,.085],drag:.0034,tuck:.4,deep:.004,brake:8,walk:2.6,push:3.4,climb:.62,pivot:1.9,
   wheelbase:.78,lock:.52,grip:11,gripDeep:8.5,steerRate:7.5,hold:.6,drift:4,rollover:Infinity,
   reach:.16,heavy:10,slam:Infinity,heavyKeep:.9,bump:6,body:.55,span:.8,half:.4,airTurn:.4,lean:.6,wreck:6},
 realistic:{thrust:0,max:22,launch:2.6,reverse:0,roll:[.055,.24],drag:.006,tuck:.35,deep:.009,brake:5,walk:1.5,push:2.2,climb:.5,pivot:1.4,
   wheelbase:.78,lock:.52,grip:7.4,gripDeep:4.2,steerRate:5.5,hold:.42,drift:8,rollover:.95,
   tip:6.9,tipTime:.9,
   reach:.12,heavy:4.6,slam:7.8,heavyKeep:.72,bump:3.6,body:.55,span:.8,half:.4,airTurn:.1,lean:.55,wreck:5},
 force(V,p,k,sine,off,flat){
   const v=V.v;
   const roll=k.roll[0]+(k.roll[1]-k.roll[0])*off;
   let pull=G*sine,resist=roll*G*flat+(k.drag*(1-k.tuck*p.tuck)+k.deep*off)*v*v+V.brake*k.brake;
   // Slower than a walk with tuck held, the rider pushes with the feet, or gets off and
   // walks the sled: through deep snow and up a slope too, unless it is very steep.
   V.walking=V.push>.5&&V.brake<.3&&v<k.walk&&sine>-k.climb;
   if(V.walking){
     pull=max(pull,0)+k.push;
     resist=min(resist,k.push*.5)+k.push*v/k.walk;
   }
   return {pull,resist};
 },
 // Leaning forward out of the wind. The model crouches with it.
 crouch(V,input){V.push=input.tuck&&!input.brake?1:0;return V.push},
 // Where a ride ends is up to the open course: the finish of the piste it started on, a
 // stop at a lift's bottom station, or the edge of the elevation data.
 arrive:(c,p,arrived)=>arrived
};
// A fresh ride from the top of the piste the open course was made for, or from
// at={east,north,heading}. setup.mode is the physics mode and setup.rocket straps on the rocket pack.
export function newSled(c,setup={},at){
 const p=mount(c,newRun(c,{mode:setup.mode,rocket:setup.rocket}),sled,at);
 p.vehicle.push=0;p.vehicle.walking=false;
 return p;
}
export const stepSled=drive;
// How far the sled is from tipping its rider out, 0 (steady) to 1 (going over), and to
// which side it leans out: for the model and the HUD.
export function tipping(p){
 const V=p.vehicle,k=V?.rig?.[p.mode];
 if(!k?.tip)return 0;
 return min(1,V.tipping/k.tipTime)*(V.load<0?-1:1);
}
