// The six real lifts of Riksgränsen–Katterjåkk: where they run, how a rider
// travels up them and which runs and lifts connect at each end.
// Pure logic. No rendering, so the Node tests can exercise it.
import osm from '../assets/pistes-osm.json' with {type:'json'};
import {route,elevation,survey,katterTow} from './earth.js';
import {newRun,clamp,mix} from './ski.js';

const {floor,ceil,sin,cos,atan2,hypot,abs,max,min,PI,exp}=Math;
const kinds={chair_lift:'chair',drag_lift:'tbar',platter:'platter'};
export const liftLabels={chair:'Chairlift',tbar:'T-bar lift',platter:'Button lift'};
// Shared with the lift scenery in mountain.js (liftCars), which draws the towers,
// cables and passing chairs. Keep the two in step.
export const liftMotion={speed:2.9,inset:34,offset:2.1,sag:.57,seat:2.935,
 spacing:{chair:32,tow:18},gap:{chair:50,tow:51},mast:{chair:11.18,tow:6.88},station:{chair:3.5,tow:3.2}};

export const lifts=osm.lifts.map(l=>{
 const line=route([l.id]),kind=kinds[l.type]||'tbar';
 return {id:l.id,name:l.name,type:l.type,kind,tow:kind!=='chair',line,length:line.length,
   bottom:line.at(0),top:line.at(line.length)};
});
export const liftById=id=>lifts.find(l=>l.id===id);

// Towers and the moving cable between two distances along a lift line.
// The first and last supports are the low station terminals where riders get on and off.
// The scenery (mountain.js) and the ride below both use this one layout.
export function cableLine(line,tow,start,finish){
 const n=ceil((finish-start)/(tow?liftMotion.gap.tow:liftMotion.gap.chair)),step=(finish-start)/n,towers=[];
 const kind=tow?'tow':'chair';
 for(let i=0;i<=n;i++){
   const at=start+i*step,[x,y]=line.at(at),[u,v]=line.at(at-2),[j,k]=line.at(at+2),ground=elevation(x,y);
   const station=i===0||i===n;
   towers.push({x,y,at,ground,station,h:ground+(station?liftMotion.station:liftMotion.mast)[kind],angle:atan2(j-u,k-v)});
 }
 // d is +1 for the side travelling up and -1 for the side coming down.
 // u is the distance along the cable from the bottom station.
 function position(d,u){
   const idx=clamp(floor(u/step),0,n-1),f=u/step-idx,a=towers[idx],b=towers[idx+1],g=clamp(f,0,1);
   const angle=mix(a.angle,b.angle,g);
   return {x:mix(a.x,b.x,f)+cos(angle)*d*liftMotion.offset,y:mix(a.y,b.y,f)-sin(angle)*d*liftMotion.offset,
     z:mix(a.h,b.h,g)-sin(g*PI)*liftMotion.sag,angle};
 }
 return {towers,n,step,total:n*step,start,position};
}
// At Katterjåkk the bottom wheel is beside the chalet. Use the actual
// endpoint here, or the default queue allowance leaves a 34 m gap.
export const liftGeometry=lift=>cableLine(lift.line??lift,lift.tow,lift.id===katterTow?0:liftMotion.inset,lift.length-liftMotion.inset);

// A course-shaped description of a lift line so the 3D view can build the real
// terrain around it. s runs uphill along the travelling side of the cable.
// The ground is the source elevation everywhere. Nothing is smoothed or built.
export function liftCourse(lift,climate=0){
 const data=survey({ways:[lift.id]}),o=liftMotion.offset,w=lift.tow?.4:-3;
 const xy=(x,s)=>data.xy(x+o,s);
 const nearest=(e,n)=>{const q=data.nearest(e,n);return q&&[q[0]-o,q[1]]};
 const height=(x,s,source)=>source??elevation(...xy(x,s));
 // A negative trail length tells the scenery there is no finish area, gates or piste markers.
 const trail={id:lift.id,name:lift.name,base:lift.name,grade:0,ways:[lift.id],n:0,target:0,side:1,width:w,
   climate,seed:lift.id%9973,length:-1e4,lift:true};
 return {...data,xy,nearest,height,trail,lift,free:false,gates:[],bumps:[],rocks:[],huts:[],obstacles:[],
   center:()=>0,span:()=>w,lip:()=>0,geo:liftGeometry(lift)};
}

// The ride. `clock` is the view's running time, which also drives the scenery
// chairs, so the rider's own carrier keeps its place between them.
// setup.gear ('ski' or 'board') is what the rider has on their feet, for the model.
export function newLiftRide(course,clock=0,setup={}){
 const p=newRun(course,{gear:setup.gear}),{lift,geo}=course;
 const spacing=lift.tow?liftMotion.spacing.tow:liftMotion.spacing.chair;
 const phase=(clock*liftMotion.speed+spacing/2)%spacing;
 p.record=[];p.speed=0;
 p.onLift={id:lift.id,name:lift.name,kind:lift.kind,seated:false,phase:'wait',spacing,
   u:phase-spacing,r:0,v:0,lat:1.7,vlat:0,look:0,off:0,falls:0,total:geo.total,clearance:0,slope:0,
   carrier:{x:0,y:0,z:0,angle:0,visible:false},grip:{x:0,y:0,z:0}};
 place(course,p);
 return p;
}
function place(course,p){
 const L=p.onLift,{geo}=course,chair=L.kind==='chair';
 const car=geo.position(1,L.u),here=geo.position(1,L.r);
 // Bring the incoming grip around the lower bullwheel, tangent to the
 // departing cable. It should never approach through the queue.
 const radius=liftMotion.offset;
 if(L.u<0){
   const t=geo.towers[0],a=L.u/radius;
   car.x=t.x+radius*cos(t.angle-a);car.y=t.y-radius*sin(t.angle-a);
   car.z=t.h;car.angle=t.angle-a;
 }
 Object.assign(L.carrier,{x:car.x,y:car.y,z:car.z,angle:car.angle,visible:L.u>=-PI*radius&&L.u<geo.total+6&&L.off<2.8});
 const east=here.x+cos(here.angle)*L.lat,north=here.y-sin(here.angle)*L.lat;
 const ground=elevation(east,north),q=course.nearest(east,north);
 if(q){p.x=q[0];p.s=q[1]}
 const riding=chair&&L.phase==='ride';
 // On a chair the rider sits just above the hanging seat. At the low station terminals that is the snow.
 p.y=riding?max(ground,here.z-liftMotion.seat-.55):ground;
 L.clearance=p.y-ground;L.seated=riding;
 // The chase camera rises with p.air*.76. Passing the clearance this way keeps it level with the chair.
 p.air=L.clearance>.02?L.clearance/.76:0;
 // Rise per metre travelled: the cable for a chair, the snow for a drag lift.
 const a=geo.position(1,L.r-4),b=geo.position(1,L.r+4);
 L.slope=chair?(b.z-a.z)/8:(elevation(b.x,b.y)-elevation(a.x,a.y))/8;
 L.east=east;L.north=north;L.ground=ground;L.bearing=here.angle;
 Object.assign(L.grip,{x:car.x,y:car.y,z:car.z});
}
export const liftProgress=p=>clamp(p.onLift.r/p.onLift.total,0,1);
export function skipLift(p){
 const L=p.onLift;
 if(L.phase==='unload'||L.phase==='done')return;
 L.phase='ride';L.u=L.total-.5;L.r=L.u-(L.kind==='chair'?0:1.6);L.v=liftMotion.speed;L.lat=L.vlat=0;p.crash=0;
}
// One step of dt seconds of lift time. Fast-forward calls this more often.
// input.steer looks around on a chair and balances on a drag lift.
// input.assist keeps a drag-lift rider centred (used while fast-forwarding).
export function stepLift(course,p,input={},dt=1/120){
 const L=p.onLift,{geo}=course,chair=L.kind==='chair',speed=liftMotion.speed;
 if(L.phase==='done')return;
 p.time+=dt;p.crash=max(0,p.crash-dt);p.spring*=exp(-dt*8);
 const steer=clamp(input.steer||0,-1,1);
 if(L.phase!=='unload')L.u+=speed*dt;
 if(L.phase==='wait'){
   // Stand beside the track until the rider's own carrier comes round, then step in.
   L.v=0;L.lat=mix(L.lat,L.u>-5?0:1.7,1-exp(-dt*3));
   if(L.u>=L.r){L.phase='ride';L.lat=0;p.events.push('board')}
 }else if(L.phase==='fall'){
   // The rider has let go and waits beside the track for the next bar.
   L.v=max(0,L.v-6*dt);L.r+=L.v*dt;
   L.vlat=0;L.lat=mix(L.lat,L.u>L.r-5?0:Math.sign(L.lat)*1.7,1-exp(-dt*2.4));
   if(!p.crash&&L.u>=L.r){L.phase='ride';p.events.push('hook')}
 }else if(L.phase==='ride'){
   if(chair){
     L.r=L.u;L.v=speed;L.lat=0;
     L.look=mix(L.look,steer,1-exp(-dt*4));
   }else{
     // The bar hangs from a sprung line. It only pulls, and the platter is livelier than the T-bar.
     const platter=L.kind==='platter',stretch=L.u-L.r-1.6;
     const k=platter?9:6,c=platter?2.6:3.5;
     const pull=stretch>0?k*stretch+c*(speed-L.v):-2.2*L.v;
     L.v=max(0,L.v+pull*dt);L.r+=L.v*dt;
     // Cross slope of the real ground under the track pushes the skis sideways.
     const a=geo.position(1,L.r),e=a.x+cos(a.angle)*L.lat,n=a.y-sin(a.angle)*L.lat;
     const cross=(elevation(e+cos(a.angle),n-sin(a.angle))-elevation(e-cos(a.angle),n+sin(a.angle)))/2;
     const want=input.assist?clamp(-L.lat*2.2-L.vlat*.8,-1,1):steer;
     L.vlat+=(want*3.4-1.15*L.lat-clamp(cross,-.6,.6)*3.1-1.7*L.vlat)*dt;
     L.lat+=L.vlat*dt;
     if(abs(L.lat)>2.3){
       L.phase='fall';L.falls++;L.u-=L.spacing;p.crash=1.35;p.events.push('fall');
     }
   }
   if(L.u>=L.total&&L.phase==='ride'){L.phase='unload';L.off=0;L.r=max(L.r,L.total-2.5);p.events.push('unload')}
 }else if(L.phase==='unload'){
   // Glide clear of the unloading point and stop.
   L.v=max(1.1,L.v-.55*dt);L.r+=L.v*dt;L.off+=L.v*dt;
   L.lat=mix(L.lat,0,1-exp(-dt*2));L.look=mix(L.look,0,1-exp(-dt*3));
   if(L.off>=11){L.phase='done';L.v=0;p.done=true;p.events.push('top')}
 }
 place(course,p);
 p.speed=L.v;p.top=max(p.top,p.speed);
 p.turn=p.lean=chair?0:clamp(L.vlat*.35+L.lat*.08,-.6,.6);
 p.yaw=chair?L.look*.9-.16:clamp(atan2(L.vlat,max(1,L.v)),-.5,.5);
 p.tuck=mix(p.tuck,chair&&L.seated?.3:0,1-exp(-dt*5));
 p.brake=0;p.off=false;
}

// Junctions. Heights come from the elevation data, so call these after loadTerrain.
const reach=new Map();
function ends(trail){
 if(!reach.has(trail.id)){
   const r=route(trail.ways),start=r.at(0),end=r.at(r.length);
   reach.set(trail.id,{start,end,top:elevation(...start),bottom:elevation(...end)});
 }
 return reach.get(trail.id);
}
const gap=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
// Lifts that can be boarded from a point: the bottom station is close and not uphill.
export function liftsFrom(point,radius=260){
 const h=elevation(...point);
 return lifts.map(lift=>({lift,distance:gap(point,lift.bottom),height:elevation(...lift.bottom)}))
   .filter(o=>o.distance<=radius&&o.height<=h+6&&o.height>=h-45).sort((a,b)=>a.distance-b.distance);
}
// Runs that can be started from a point: the start is close and not uphill.
export function trailsFrom(point,trails,radius=170){
 const h=elevation(...point);
 return trails.map((trail,index)=>({trail,index,distance:gap(point,ends(trail).start),height:ends(trail).top}))
   .filter(o=>o.distance<=radius&&o.height<=h+8).sort((a,b)=>a.distance-b.distance||a.index-b.index);
}
// The pistes that run beside a lift (the ones a rider on it looks down on) or beside
// another piste: at least a fifth of the piste lies within 120 m of that line. Longest
// stretch alongside first. A piste is never beside itself or a descent it is part of.
const beside=new Map();
export function pistesBeside(thing,trails,limit=2){
 const own=thing.ways??[],key=(thing.ways?'T':'L')+thing.id;
 if(!beside.has(key)){
   const along=thing.line??route(own),line=[];
   for(let u=0;u<=along.length;u+=10)line.push(along.at(u));
   const rows=[];
   for(const trail of trails){
     if(trail.legs||trail===thing||trail.ways.some(id=>own.includes(id)))continue;
     const r=route(trail.ways);
     let near=0,n=0;
     for(let d=0;d<=r.length;d+=20,n++){
       const at=r.at(d);
       if(line.some(pt=>gap(pt,at)<120))near++;
     }
     if(near/n>=.2)rows.push({trail,alongside:near*20});
   }
   beside.set(key,rows.sort((a,b)=>b.alongside-a.alongside).map(o=>o.trail));
 }
 return beside.get(key).slice(0,limit);
}
// Everything a rider can do from the end of a run or the top of a lift.
export function junction(point,trails,from=null){
 let runs=trailsFrom(point,trails),up=liftsFrom(point).filter(o=>o.lift!==from);
 // A lift top with no playable run yet: offer the nearest runs that start lower down.
 if(from&&!runs.length&&!up.length)runs=trailsFrom(point,trails,900).slice(0,3);
 return {runs,lifts:up};
}
export const trailEnd=trail=>ends(trail).end;
export const liftHeights=lift=>({bottom:elevation(...lift.bottom),top:elevation(...lift.top)});
