// Natural jumps: the places where the real ground drops away under a rider. Nothing is
// built. The list comes from a scan of the elevation data and is the same on every run.
// Pure logic: the scan needs loadTerrain() to have run. jumpmarks.js draws the markers.
import {elevation,covered,nearestPiste,pistes,realLifts} from './earth.js';
import {surface} from './offpiste.js';

const {sin,cos,atan2,hypot,sqrt,min,max,round}=Math;
const G=9.81;
export const jumpRules={
 speed:18,      // the scan rates every spot for a rider arriving at this speed, in m/s (65 km/h)
 step:10,       // spacing of the scan in metres
 reach:300,     // the scan covers the ground this far around the pistes, freeride lines and lifts
 runIn:40,      // the ground must fall toward the take-off over this distance, so a rider arrives with speed
 least:9,       // a spot counts when the rider flies at least this many metres
 apart:70,      // two listed jumps are at least this far apart
 count:36,      // how many are listed,
 groomed:10     // of which up to this many are kept for the biggest ones on groomed pistes
};

// What happens to a rider who rides off a point in a compass direction (radians clockwise
// from north) at a steady speed: they leave along the slope of the last 6 m and fall
// freely until the ground comes back up to meet them.
// Returns null when the ground does not drop away, else
//  air     metres flown, measured along the ground
//  clear   greatest height above the ground on the way, in metres
//  drop    height lost between take-off and landing
//  time    seconds in the air
// `ground` is the height of the ground at a world point: the elevation data, or the
// evened-out snow of a groomed piste (surface() in offpiste.js).
export function flight(east,north,heading,speed=jumpRules.speed,ground=elevation){
 const u=sin(heading),v=cos(heading),h=d=>ground(east+u*d,north+v*d);
 const h0=h(0),lip=(h(-6)-h0)/6,vx=speed/sqrt(1+lip*lip);
 let clear=0,x=1;
 for(;x<=90;x++){
   const gap=h0-lip*x-G*x*x/(2*vx*vx)-h(x);
   if(gap<=0)break;
   clear=max(clear,gap);
 }
 // Legs soak up a few centimetres: that is not a jump.
 if(x<3||clear<.3)return null;
 return {air:x,clear,drop:h0-h(x),time:x/vx,lip};
}

let found=null;
// Every listed jump:
//  east, north, height   the take-off point, in local metres and metres above sea level
//  heading               direction of travel over it, radians clockwise from north (down the fall line)
//  air, clear, drop, time   the flight at jumpRules.speed, see flight()
//  kind                  'roller' (under 1.5 m of air below the skis), 'drop' or 'cliff' (over 5 m)
//  piste                 the groomed piste it lies on, or null
//  rank                  1 for the biggest
export function naturalJumps(){
 if(found)return found;
 const {step,reach,runIn,least,apart,count,groomed}=jumpRules;
 // The ground worth scanning: within reach of a real piste, freeride line or lift.
 const cell=100,wanted=new Set(),key=(i,j)=>i+4096*j,span=Math.ceil(reach/cell);
 for(const line of [...pistes.map(p=>p.line),...realLifts.map(l=>l.line)]){
   for(let d=0;d<=line.length;d+=cell/2){
     const [e,n]=line.at(d),i=Math.floor(e/cell),j=Math.floor(n/cell);
     for(let a=-span;a<=span;a++)for(let b=-span;b<=span;b++)wanted.add(key(i+a,j+b));
   }
 }
 const spots=[];
 for(const k of wanted){
   const i=((k+2048)%4096+4096)%4096-2048,j=Math.round((k-i)/4096);
   for(let n=j*cell;n<(j+1)*cell;n+=step)for(let e=i*cell;e<(i+1)*cell;e+=step){
     if(!covered(e,n,100))continue;
     const h0=elevation(e,n),gx=(elevation(e+6,n)-elevation(e-6,n))/12,gy=(elevation(e,n+6)-elevation(e,n-6))/12,steep=hypot(gx,gy);
     if(steep<.06)continue;
     // Looking down the fall line: is the ground beyond this point clearly steeper than the ground before it?
     const u=-gx/steep,v=-gy/steep;
     const before=(elevation(e-u*10,n-v*10)-h0)/10,after=(h0-elevation(e+u*10,n+v*10))/10;
     if(after-before<.16)continue;
     // The exact edge lies somewhere near: take the take-off point that flies furthest.
     // A rider must be able to arrive there at speed: the run-in comes down toward it.
     const heading=atan2(u,v);
     let best=null;
     for(let t=-6;t<=6;t+=1.5){
       const be=e+u*t,bn=n+v*t,top=elevation(be,bn);
       if(elevation(be-u*runIn,bn-v*runIn)-top<.1*runIn||elevation(be-u*runIn/2,bn-v*runIn/2)-top<.03*runIn)continue;
       const f=flight(be,bn,heading);
       if(f&&(!best||f.air>best.air))best={...f,east:be,north:bn};
     }
     if(!best||best.air<least)continue;
     const hit=nearestPiste(best.east,best.north),piste=hit&&Math.abs(hit.x)<=hit.piste.halfWidth?hit.piste:null;
     if(piste){
       // On a groomed piste the snow is evened out a little: rate the jump on the snow the rider meets.
       const f=flight(best.east,best.north,heading,jumpRules.speed,surface);
       if(!f||f.air<least)continue;
       Object.assign(best,f);
     }
     spots.push({...best,heading,piste,
       // Distance flown, and more for real height under the skis.
       score:best.air+5*min(best.clear,6)});
   }
 }
 // Biggest first, and only the biggest of any group that lies close together. Some
 // places are kept for the biggest on the groomed pistes, where most riders are.
 spots.sort((a,b)=>b.score-a.score||a.east-b.east||a.north-b.north);
 const kept=[];
 const take=(list,limit)=>{
   for(const s of list){
     if(kept.length>=limit)break;
     if(!kept.some(k=>hypot(k.east-s.east,k.north-s.north)<apart))kept.push(s);
   }
 };
 take(spots.filter(s=>s.piste),groomed);
 take(spots,count);
 kept.sort((a,b)=>b.score-a.score);
 found=kept.map((s,i)=>({east:s.east,north:s.north,height:elevation(s.east,s.north),heading:s.heading,
   air:s.air,clear:s.clear,drop:s.drop,time:s.time,lip:s.lip,
   kind:s.clear>5?'cliff':s.clear>1.5?'drop':'roller',piste:s.piste,rank:i+1}));
 return found;
}
// The listed jumps within `radius` metres of a point, nearest first.
export function jumpsNear(east,north,radius=300){
 return naturalJumps().map(j=>({jump:j,distance:hypot(j.east-east,j.north-north)}))
   .filter(o=>o.distance<=radius).sort((a,b)=>a.distance-b.distance).map(o=>o.jump);
}
