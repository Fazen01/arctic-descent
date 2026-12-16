// Shared by the vehicle tests. Not a test itself.
// An open course (the interface of offpiste.js) over a made-up height field, far from the
// real pistes and trails, to check the vehicle physics on a known slope.
// height(x,s) is the ground; o.powder is the snow depth 0..1 and o.obstacles the rocks and cabins.
export function field(height,o={}){
 const far=1e5,{sin,cos,atan2,hypot}=Math;
 return {open:true,free:true,trail:{id:0,name:'Test field',length:1e6},length:1e6,axis:0,start:[far,far],finish:[far,far+1e6],
  gates:[],bumps:[],rocks:[],huts:[],obstacles:o.obstacles??[],hazards:new Map(),seeded:true,
  xy:(x,s)=>[x+far,s+far],nearest:(e,n)=>[e-far,n-far],bearing:()=>0,height,base:s=>height(0,s),center:()=>0,span:()=>1e6,lip:()=>0,
  powder:()=>o.powder??0,edgeDistance:()=>1e5,
  slope(x,s,yaw,back=3,front=3){const u=sin(yaw),v=cos(yaw);return (height(x-u*back,s-v*back)-height(x+u*front,s+v*front))/(back+front)},
  fallLine(x,s,d=4){const gx=(height(x+d,s)-height(x-d,s))/(2*d),gs=(height(x,s+d)-height(x,s-d))/(2*d);return {yaw:atan2(-gx,-gs),steep:hypot(gx,gs)}},
  begin(p){p.line=p.yaw=0;Object.assign(p,{dist:0,steep:0,where:null,east:far,north:far,heading:0,toGo:1e6,edge:1e5})},
  place(p,east,north,heading=0,speed=0){p.x=east-far;p.s=north-far;p.line=p.yaw=heading;p.y=p.ground=height(p.x,p.s);p.lift=p.air=0;p.vy=-13;p.speed=speed},
  arrive(p){p.east=p.x+far;p.north=p.s+far;p.heading=p.yaw;p.boundary=1e5;p.toGo=1e6;return false}};
}
// Run a vehicle for `seconds` with a fixed input or a function of the run state. Returns the events seen.
export function run(step,c,p,input,seconds){
 const events=[];
 for(let i=0;i<seconds*120&&!p.done;i++){
   step(c,p,typeof input==='function'?input(p):input);
   events.push(...p.events.splice(0));
 }
 return events;
}
