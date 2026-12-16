// The snowmobile. It drives anywhere the elevation data reaches, Nordalsfjäll included,
// on the open course of offpiste.js with the vehicle physics of vehicles.js.
// The real marked snowmobile trails (assets/pistes-osm.json, through earth.js) are packed
// snow: the machine runs faster on them than in the deep snow beside them. They are shown
// by marker posts on the mountain, on the map beside the HUD and on the 3D terrain map.
// Pure logic. vehicleview.js draws the machine and trailmarks.js the posts.
//
// Controls: tuck is the throttle, brake brakes and, held at a standstill, backs up.
// Event: 'summit' the first time a ride reaches the highest point of the elevation data,
// the top of Nordalsfjäll.
import {snowmobileTrails,covered,elevation,extent,village,byInfrastructure} from './earth.js';
import {newRun} from './ski.js';
import {mount,drive,G} from './vehicles.js';

const {abs,sin,cos,atan2,hypot,min,max,floor,PI}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};

// The numbers for each physics mode:
//  thrust    m/s² of drive at a standstill; it fades to nothing at `top` m/s
//  max       the most it can reach downhill, in m/s
//  reverse   top speed backward in m/s, and `back` the drive in reverse in m/s²
//  roll      resistance of the snow as a share of the machine's weight, [packed, deep]
//  drag      air resistance in 1/m, and `deep` what deep snow adds to it
//  engine    engine braking with the throttle closed, in m/s²
//  brake     braking in m/s²
//  park      what holds a standing machine on a slope, in m/s² (it stays put on about 30 degrees)
//  wheelbase metres from the skis to the middle of the track, and `lock` the steering angle in radians
//  grip      sideways acceleration the snow holds in a turn, packed and `gripDeep` in deep snow
//  hold      cross slope (drop per metre) the machine holds before it slides, and `drift`
//            the m/s it slides per unit of slope beyond that
//  rollover  cross slope beyond which it rolls over
//  reach     metres of suspension that soak up a drop before the machine is in the air
//  heavy, slam   landing speeds into the snow that cost speed and that throw the rider off
//  bump      m/s above which hitting a rock or a cabin throws the rider off
//  body      radius of the machine in metres, `span` and `half` the lengths over which the
//            slope along and across it is measured
export const snowmobile={
 id:'snowmobile',kind:'snowmobile',name:'Snowmobile',note:'Drives anywhere on the mountain, uphill too. Fastest on the marked trails',
 fun:{thrust:10.5,top:36,max:44,reverse:4,back:3,roll:[.035,.1],drag:.0012,deep:.0012,engine:1.5,brake:8.5,park:3.2,
   wheelbase:1.15,lock:.6,grip:12,gripDeep:9.5,steerRate:7,hold:.55,drift:5,rollover:Infinity,
   reach:.3,heavy:11,slam:Infinity,heavyKeep:.9,bump:7,body:.8,span:1.3,half:.6,airTurn:.5,lean:.55,wall:true,wreck:7},
 realistic:{thrust:7.2,top:31,max:40,reverse:3.5,back:2.6,roll:[.045,.17],drag:.0016,deep:.002,engine:1.3,brake:5.5,park:3.2,
   wheelbase:1.15,lock:.6,grip:7.5,gripDeep:5.5,steerRate:5,hold:.38,drift:9,rollover:1.05,
   reach:.26,heavy:6,slam:10.5,heavyKeep:.75,bump:4.5,body:.8,span:1.3,half:.6,airTurn:.12,lean:.5,wall:true,wreck:6},
 // The snow is packed on a marked trail, whatever lies beside it.
 snow(c,p,off){
   const on=trailAt(p.east??c.start[0],p.north??c.start[1]);
   p.vehicle.trail=on&&on.distance<trailRules.width?on.trail:null;
   return on?min(off,ease(trailRules.packed,trailRules.width+3,on.distance)):off;
 },
 force(V,p,k,sine,off,flat){
   const v=V.v,back=V.reverse&&v<=.5;
   // Drive fades as the machine nears its top speed. In reverse there is a gentle push backward.
   const engine=back?-k.back*max(0,1-(v/k.reverse)**2):V.throttle*k.thrust*max(0,1-(max(v,0)/k.top)**2);
   const roll=k.roll[0]+(k.roll[1]-k.roll[0])*off;
   // Left standing with the throttle closed, the track holds the machine on a slope.
   const parked=!back&&abs(v)<.6&&V.throttle<.05?k.park:0;
   return {pull:engine+G*sine,
     resist:roll*G*flat+(k.drag+k.deep*off)*v*v+(back?0:V.brake*k.brake)+(1-V.throttle)*(back?0:k.engine)+parked};
 },
 crouch:V=>.25+.3*V.throttle,
 // A snowmobile ride has no finish: it goes on until the rider gets off. The first time it
 // comes to the highest point of the mountain the ride notes the time (p.vehicle.summit).
 arrive(c,p){
   p.where=null;
   const V=p.vehicle;
   if(!V.summit&&p.ground>highest().height-trailRules.summit[1]&&hypot(p.east-highest().east,p.north-highest().north)<trailRules.summit[0]){V.summit=p.time;p.events.push('summit')}
   return false;
 }
};

export const trailRules={
 packed:2.5,   // metres from the middle of a marked trail that are fully packed
 width:6,      // and where the deep snow begins
 posts:40,     // metres between marker posts
 aside:3.2,    // metres from the middle of the trail to its posts
 summit:[30,6] // the summit is reached within this many metres of the highest point, and of its height
};
export const trailName=trail=>trail?.name||trail?.kind||'Snowmobile trail';

// Every marked trail cut into 8 m pieces in a grid, so a point finds the nearest one fast.
const cell=48,key=(a,b)=>a+4096*b;
let grid=null;
function index(){
 grid=new Map();
 for(const trail of snowmobileTrails){
   const L=trail.line.length;
   for(let d=0;d<L;d+=8){
     const a=trail.line.at(d),b=trail.line.at(min(L,d+8)),dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;
     if(l2<.01)continue;
     const k=key(floor((a[0]+dx/2)/cell),floor((a[1]+dy/2)/cell));
     if(!grid.has(k))grid.set(k,[]);
     grid.get(k).push({x:a[0],y:a[1],dx,dy,l2,d,trail});
   }
 }
 return grid;
}
// The marked trail nearest a point, within about 48 m: {trail,distance,along,heading}, or null.
// `along` is metres from the start of the trail's line and `heading` its direction there.
export function trailAt(east,north){
 const map=grid??index(),a=floor(east/cell),b=floor(north/cell);
 let best=cell*cell,found=null,t=0;
 for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   const list=map.get(key(i,j));
   if(!list)continue;
   for(const piece of list){
     const u=east-piece.x,v=north-piece.y,f=clamp((u*piece.dx+v*piece.dy)/piece.l2,0,1);
     const d=(u-f*piece.dx)**2+(v-f*piece.dy)**2;
     if(d<best){best=d;found=piece;t=f}
   }
 }
 return found&&{trail:found.trail,distance:Math.sqrt(best),along:found.d+8*t,heading:atan2(found.dx,found.dy)};
}
// Marker posts beside the marked trails, where the elevation data covers them:
// {east,north,height,heading,trail}. The height is the real ground at the post.
let posts=null;
export function trailPosts(){
 if(posts)return posts;
 posts=[];
 for(const trail of snowmobileTrails){
   const L=trail.line.length;
   for(let d=trailRules.posts/2,i=0;d<L;d+=trailRules.posts,i++){
     const [x,y]=trail.line.at(d),a=trail.line.at(d-3),b=trail.line.at(d+3),heading=atan2(b[0]-a[0],b[1]-a[1]);
     const east=x+cos(heading)*trailRules.aside,north=y-sin(heading)*trailRules.aside;
     if(!covered(east,north,vehicleEdge))continue;
     // Not where another trail runs: a post never stands in a track.
     if(trailAt(east,north).distance<trailRules.aside-1)continue;
     posts.push({east,north,height:elevation(east,north),heading,trail});
   }
 }
 return posts;
}
const vehicleEdge=20;
// The parts of the marked trails inside the elevation data, as lists of [east,north]
// points a few metres apart, for maps.
let drawn=null;
export function trailLines(step=10){
 if(drawn)return drawn;
 drawn=[];
 for(const trail of snowmobileTrails){
   const L=trail.line.length;
   let run=null;
   for(let d=0;d<=L;d+=step){
     const pt=trail.line.at(d);
     if(covered(pt[0],pt[1],2)){if(!run)drawn.push(run={trail,pts:[]});run.pts.push(pt)}
     else run=null;
   }
 }
 return drawn;
}
// Check the first stretch as well as the spawn. Some runs finish
// right by Malmbanan, with a snow gallery across the natural runout.
function trainClearance(x,y){
 for(const line of village.lines)if(line.rail){
   for(let i=1;i<line.pts.length;i++){
     const [a,b]=line.pts[i-1],[u,v]=line.pts[i];
     const dx=u-a,dy=v-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);
     if((x-a-t*dx)**2+(y-b-t*dy)**2<81)return false;
   }
 }
 return true;
}
export function snowmobileStart(c){
 const g=c.guide,L=g.trail.length,[upX,upY]=g.xy(0,L-72);
 let best=null,low=Infinity;
 for(const distance of [26,12,0,-12,-23,-33])for(const side of [0,8,-8,16,-16]){
   const [east,north]=g.xy(side,L+distance);
   if(!covered(east,north,60)||hypot(east-c.finish[0],north-c.finish[1])>=39)continue;
   // The final few metres often curve sharply into the lift queue.
   // Aim back up the slope instead of following that last bend.
   const heading=atan2(upX-east,upY-north);
   let cost=abs(side)+.19*(26-distance);
   for(let s=-6;s<=50;s+=4){
     const x=east+s*sin(heading),y=north+s*cos(heading);
     if(!trainClearance(x,y))cost+=500;
     if(byInfrastructure(x,y,2))cost+=5;
     if(village.houses.some(([a,b,r])=>(x-a)**2+(y-b)**2<(r+3)**2))cost+=100;
   }
   if(cost<low){best={east,north,heading};low=cost}
   if(!cost)return best;
 }
 return best??{east:c.finish[0],north:c.finish[1],heading:g.bearing(L)+PI};
}
// A fresh ride. setup.mode is the physics mode. at is {east,north,heading}; the default is snowmobileStart.
export function newSnowmobile(c,setup={},at){
 return mount(c,newRun(c,{mode:setup.mode}),snowmobile,at??snowmobileStart(c));
}
export const stepSnowmobile=drive;
// The highest point of the elevation data: the summit of Nordalsfjäll. Found once from the data.
let summit=null;
export function highest(){
 if(summit)return summit;
 summit={east:0,north:0,height:-Infinity};
 for(let n=extent.south;n<=extent.north;n+=20)for(let e=extent.west;e<=extent.east;e+=20){
   if(!covered(e,n,vehicleEdge+10))continue;
   const h=elevation(e,n);
   if(h>summit.height)summit={east:e,north:n,height:h};
 }
 // Refine around the best coarse point.
 const {east,north}=summit;
 for(let n=north-20;n<=north+20;n+=2)for(let e=east-20;e<=east+20;e+=2){
   const h=elevation(e,n);
   if(h>summit.height)summit={east:e,north:n,height:h};
 }
 return summit;
}
// The lowest ground of the data, for the climb bar in the HUD.
let lowest=null;
export function lowestGround(){
 if(lowest!==null)return lowest;
 lowest=Infinity;
 for(let n=extent.south;n<=extent.north;n+=40)for(let e=extent.west;e<=extent.east;e+=40)if(covered(e,n))lowest=min(lowest,elevation(e,n));
 return lowest;
}
// The map beside the HUD: the marked trails drawn over the open course's radar (offpiste.js),
// with the same scale and the rider's line pointing up.
export function trailRadar(c,g,p,w=216,h=420){
 const scale=.3,cx=w/2,cy=h*.72,a=c.axis+(p.line??0),sa=sin(a),ca=cos(a);
 const east=p.east??c.start[0],north=p.north??c.start[1],reach=hypot(w,h)/scale;
 g.save();g.lineCap=g.lineJoin='round';
 for(const pass of [['#0c2940',6,[]],['#ff9d2e',3,[7,6]]]){
   g.strokeStyle=pass[0];g.lineWidth=pass[1];g.setLineDash(pass[2]);
   for(const line of trailLines()){
     g.beginPath();
     let open=false;
     for(const pt of line.pts){
       const de=pt[0]-east,dn=pt[1]-north;
       if(abs(de)>reach||abs(dn)>reach){open=false;continue}
       const X=cx+(de*ca-dn*sa)*scale,Y=cy-(de*sa+dn*ca)*scale;
       if(open)g.lineTo(X,Y);else g.moveTo(X,Y);
       open=true;
     }
     g.stroke();
   }
 }
 g.restore();
}
