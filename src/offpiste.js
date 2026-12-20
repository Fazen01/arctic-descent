// Off-piste Free ski: the whole mountain as one open course.
// A piste course bends its (x, s) frame along the piste. The open course keeps the same
// interface on a straight frame that never folds: the origin is the top of the piste the
// run starts on, s points at that piste's finish and x to its right. xy() and nearest()
// are exact inverses everywhere, so the rider can go wherever the elevation data reaches.
// The ground is the source elevation. On the groomed pistes it is lightly smoothed, as
// groomed snow is, by averaging the elevation over a few metres. Nothing else is reshaped.
// The `guide` is the course of the piste the run starts on: scenery is built along it and
// the other riders use it, on this same ground.
import {elevation,edgeDistance,nearestPiste,pistes,realLifts,angleDiff} from './earth.js';
import {naturalJumps} from './jumps.js';
import {startEscape,stepEscape} from './avalanche.js';
import {crash} from './crash.js';

const {abs,sin,cos,atan2,hypot,min,max,sign,PI}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};

export const openRules={
 groom:3,       // metres over which the snow of a groomed piste is evened out
 sweep:.85,     // rad/s the rider's line turns while the steering is held
 seek:1.9,      // how strongly the skis swing toward the fall line, per unit of slope
 track:.25,     // a groomed piste guides the skis along it at least as strongly as a slope this steep
 lead:1.25,     // the line never runs further ahead of the skis than this, in radians
 edge:12,       // the run ends this many metres inside the edge of the elevation data
 warn:110,      // and the rider is warned this far from it
 finish:6,      // the run ends within this distance of the finish point of the piste it started on,
 zone:30,       // or on crossing that piste's finish line, or anywhere in the zone this deep below it
 station:32,    // coming to a stop this close to a lift's bottom station ends the run there
 stop:3.6,      // "a stop" is slower than this, in m/s
 away:150,      // metres to travel before a lift station can end the run
 spot:85        // a natural jump is called out when it is this close and the rider is heading for it
};

// The snow surface of the open mountain at a point in world metres. `source` is the
// elevation there when the caller already has it. Off the groomed pistes this is the
// elevation data itself. Within a groomed piste it is the mean of the elevation at the
// point and 3 m to each side, and the two blend over the 8 m across the piste's edge, so
// the surface has no steps anywhere.
export function surface(east,north,source,hit=nearestPiste(east,north)){
 const ground=source??elevation(east,north);
 if(!hit)return ground;
 const groomed=1-ease(-1,7,abs(hit.x)-hit.halfWidth);
 if(groomed<=0)return ground;
 const r=openRules.groom;
 const mean=(ground+elevation(east+r,north)+elevation(east-r,north)+elevation(east,north+r)+elevation(east,north-r))/5;
 return ground+(mean-ground)*groomed;
}

// guide: the course of the piste the run starts on, built by course() in ski.js.
// descent (descents.js): a run that starts somewhere else on the mountain. The frame then
// has its origin at the descent's start and points at its finish, and the guide is the
// piste the descent comes out on.
export function openMountain(guide,descent=null){
 const trail=descent?.trail??guide.trail,L=guide.trail.length;
 const [e0,n0]=descent?.start??guide.xy(0,0),[e1,n1]=descent?.finish??guide.xy(0,L);
 // A descent that ends where its guide piste does shares that piste's finish area.
 // Any other ends within `reach` metres of its finish point, or on passing it close by.
 // Count the queue beside the lift as the finish, before the loading wheel.
 const [ge,gn]=guide.xy(0,L),joins=hypot(e1-ge,n1-gn)<40,reach=descent?.radius??(descent?24:guide.queue?10:openRules.finish);
 const length=hypot(e1-e0,n1-n0),axis=atan2(e1-e0,n1-n0),sa=sin(axis),ca=cos(axis);
 const xy=(x,s)=>[e0+x*ca+s*sa,n0-x*sa+s*ca];
 const nearest=(east,north)=>{const de=east-e0,dn=north-n0;return [de*ca-dn*sa,de*sa+dn*ca]};
 const bearing=()=>axis;
 const height=(x,s,source)=>surface(e0+x*ca+s*sa,n0-x*sa+s*ca,source);
 // The guide stands on the same ground, so its markers, finish area and riders meet the snow.
 guide.height=(x,s,source)=>surface(...guide.xy(x,s),source);
 const base=s=>elevation(e0+s*sa,n0+s*ca);
 // 0 on a groomed piste, 1 in the deep snow everywhere else.
 // The last answer is kept, because one step of the simulation asks about the same point twice.
 const memo={x:NaN,s:NaN,hit:null,depth:1};
 function snow(x,s){
   if(memo.x===x&&memo.s===s)return memo;
   const hit=nearestPiste(e0+x*ca+s*sa,n0-x*sa+s*ca);
   memo.x=x;memo.s=s;memo.hit=hit;memo.depth=hit?ease(-1,7,abs(hit.x)-hit.halfWidth):1;
   return memo;
 }
 const powder=(x,s)=>snow(x,s).depth;
 // Drop per metre along a direction (yaw is measured from the frame axis, like p.yaw),
 // between `back` metres behind the point and `front` metres ahead. Positive is downhill.
 function slope(x,s,yaw,back=3,front=3){
   const u=sin(yaw),v=cos(yaw);
   return (height(x-u*back,s-v*back)-height(x+u*front,s+v*front))/(back+front);
 }
 // Direction of the fall line as a yaw, and how steep the ground is, a few metres around a point.
 function fallLine(x,s,d=4){
   const gx=(height(x+d,s)-height(x-d,s))/(2*d),gs=(height(x,s+d)-height(x,s-d))/(2*d);
   return {yaw:atan2(-gx,-gs),steep:hypot(gx,gs)};
 }
 // The line the rider holds. It turns while the steering is held. Left alone on a slope
 // the skis swing toward the fall line: the steeper, the faster. On a groomed piste they
 // settle along the piste instead, as long as the rider is already going roughly its way,
 // so a piste still carries a rider who does not steer. Steering always wins.
 // p.yaw is the rider's whole heading from the frame axis; simulate() steers it about this line.
 function follow(p,dt,grounded){
   if(grounded){
     const d=4,x=p.x,s=p.s;
     const gx=(height(x+d,s)-height(x-d,s))/(2*d),gs=(height(x,s+d)-height(x,s-d))/(2*d);
     const steep=min(hypot(gx,gs),.7),{hit,depth}=snow(x,s);
     let rate=openRules.sweep*(p.crash>.42?0:p.turn),groomed=0;
     if(hit&&depth<1){
       // Direction of the piste here, leaning back toward its middle from the outer half.
       const path=hit.piste.path,i=clamp(Math.round(hit.s),0,path.length-1),a=path[max(0,i-4)],b=path[min(path.length-1,i+6)];
       const along=atan2(b[0]-a[0],b[1]-a[1])-axis-clamp(hit.x/40,-.35,.35),away=angleDiff(p.line,along);
       groomed=(1-depth)*max(0,cos(away))**2;
       rate-=groomed*openRules.seek*max(steep,openRules.track)*sin(away);
     }
     // Quicker short turns at walking speed, longer arcs as speed rises.
     // Keep the new heading when the player releases the edge.
     if(p.exploring&&!p.vehicle){
       const pivot=clamp(1-p.speed/8,0,1);
       const board=p.gear==='board';
       const rolling=ease(4,13,p.speed);
       // Short edge changes stay precise. A sustained carve tightens
       // once loaded, while powder and a tucked stance open the radius.
       const bite=1+rolling*(.12*p.carve-.14*(1-abs(p.turn))-depth*(board?.052:.12));
       const response=(1.34+1.42*pivot-.46*clamp((p.speed-13)/20,0,1))*
         (1+.28*p.brake-.09*p.tuck)*bite*(board?1.09+.066*p.edge:1);
       // An edged ski follows an arc. Shorten it smoothly as the
       // rider rolls onto edge, then limit lateral force in simulate.
       const radius=(board?10.5:13.6)+depth*3.4+2.3*p.tuck;
       const carve=min(1.48,p.speed/radius+.42)*(1+.22*p.brake);
       const turnRate=mix(response,carve,rolling*(p.mode==='realistic'?.68:.25));
       const guide=.21*(1-pivot)*(1-ease(.03,.46,abs(p.turn)));
       rate=guide*(rate-p.turn*openRules.sweep)+p.turn*turnRate;
       groomed=1-(1-groomed)*guide;
     }
     if(steep>.015)rate-=(1-groomed)*openRules.seek*steep*sin(angleDiff(p.line,atan2(-gx,-gs)));
     p.line=angleDiff(p.line+rate*dt,0);
     p.steep=steep;
     const lead=angleDiff(p.line,p.yaw);
     // Unload the previous edge when changing direction. Otherwise a
     // long turn at the grip limit can keep steering for another second.
     const limit=p.exploring&&!p.vehicle
       ? .017+(.245+.17*p.brake)*max(0,p.turn*sign(lead)) : openRules.lead;
     if(abs(lead)>limit)p.line=angleDiff(p.yaw+sign(lead)*limit,0);
   }
   return p.line;
 }
 function inFinish(east,north,x,s,toGo){
   if(toGo<reach)return true;
   if(!joins)return s>=length&&abs(x)<2*reach;
   const q=guide.nearest(east,north);
   return !!q&&q[1]>=L&&q[1]<L+openRules.zone&&abs(q[0])<guide.span(L)+14;
 }
 // Called once per step after the rider has moved. Keeps the world position on the run
 // state and says whether the run is over at the finish, a lift or the edge of the data.
 function arrive(p){
   const east=e0+p.x*ca+p.s*sa,north=n0-p.x*sa+p.s*ca;
   p.east=east;p.north=north;p.heading=axis+p.yaw;
   p.toGo=hypot(east-e1,north-n1);
   // p.edge is the snowboard edge pressure, always in [-1,1].
   const edge=p.boundary=edgeDistance(east,north);
   if(edge<openRules.warn&&!p.warned){p.warned=true;p.events.push('edge')}
   else if(edge>openRules.warn+60)p.warned=false;
   // A natural jump coming up (jumps.js): say so once, while the rider can still choose.
   if(p.speed>7)for(const j of naturalJumps()){
     const de=j.east-east,dn=j.north-north,d=hypot(de,dn);
     if(d>openRules.spot||d<12||p.called===j)continue;
     if(abs(angleDiff(atan2(de,dn),p.heading))<.3&&abs(angleDiff(j.heading,p.heading))<.7){p.called=j;p.events.push('natural');break}
   }
   // An avalanche escape (avalanche.js) ends with its verdict and nowhere else but the edge of the data.
   if(p.escape){
     const decided=p.escape.verdict,over=stepEscape(p,east,north,snow(p.x,p.s).depth);
     if(!decided&&p.escape.verdict==='caught')crash(p,'hit',{what:'avalanche',power:1.3,time:3});   // knocked down and buried
     if(over||(edge<openRules.edge&&!p.escape.verdict)){
      const v=p.escape.verdict;
      p.where={kind:v??'edge',name:v==='caught'?'Caught by the avalanche':v?'Escaped the avalanche':'Edge of the map',east,north};
      return true;
     }
     return false;
   }
   if(p.exploring){
     p.where=null;
     // Let the player turn back at the map edge without ending the session.
     if(edge<openRules.edge){
       const dx=edgeDistance(east+2,north)-edgeDistance(east-2,north);
       const dy=edgeDistance(east,north+2)-edgeDistance(east,north-2);
       const a=atan2(dx,dy);
       if(cos(p.heading-a)<.15){
         p.heading=a;p.yaw=p.line=angleDiff(a,axis);p.speed=min(p.speed,3);
       }
     }
     return false;
   }
   let where=null;
   const finish=inFinish(east,north,p.x,p.s,p.toGo);
   if(!finish)p.leavingFinish=false;
   if(finish&&!p.leavingFinish)where={kind:'finish',name:trail.base};
   else if(edge<openRules.edge)where={kind:'edge',name:'Edge of the map'};
   else if(p.speed<openRules.stop&&p.air<=0&&p.dist>openRules.away){
     for(const lift of realLifts){
       if(hypot(east-lift.bottom[0],north-lift.bottom[1])<openRules.station){where={kind:'lift',name:lift.name,lift};break}
     }
   }
   if(where)p.where={...where,east,north};
   return !!where;
 }
 // Start of a run: at the top of the guide piste, looking down it, or where a descent starts.
 function begin(p){
   p.leavingFinish=false;
   p.line=p.yaw=angleDiff(descent?.heading??guide.bearing(0),axis);
   Object.assign(p,{dist:0,steep:0,where:null,warned:false,called:null,east:e0,north:n0,heading:axis+p.yaw,toGo:length,boundary:edgeDistance(e0,n0)});
   if(descent?.kind==='avalanche'&&descent.slide)startEscape(p,descent.slide);
 }
 // Put the rider anywhere on the mountain, for example at the top of a lift.
 // heading is in radians clockwise from north.
 function place(p,east,north,heading=axis+p.yaw,speed=p.speed){
   [p.x,p.s]=nearest(east,north);
   p.line=p.yaw=angleDiff(heading,axis);
   p.y=p.ground=height(p.x,p.s);p.lift=p.air=0;p.vy=-13;p.speed=speed;
   Object.assign(p,{east,north,heading,toGo:hypot(east-e1,north-n1),boundary:edgeDistance(east,north)});
   // Parking a snowmobile in a finish area is a valid starting point.
   // The finish arms on leaving it, then works normally on re-entry.
   p.leavingFinish=inFinish(east,north,p.x,p.s,p.toGo);
 }
 // Slope for the camera: along the line the rider holds, looking further ahead than behind.
 const grade=p=>slope(p.x,p.s,p.line,4,14);
 const remaining=p=>p.toGo??length;
 const progress=p=>clamp(1-remaining(p)/length,0,1);
 // Rocks and cabins beside the guide piste, moved into the straight frame.
 const moved=list=>list.map(o=>{const [x,s]=nearest(...guide.xy(o.x,o.s));return {x,s,r:o.r}});
 const rocks=moved(guide.rocks),huts=moved(guide.huts),hazards=new Map();
 // Scenery built along the guide reports its trees, pylons and rocks to the same list.
 guide.hazards=hazards;guide.seeded=true;
 const c={open:true,free:true,trail,guide,descent,length,axis,start:[e0,n0],finish:[e1,n1],
   xy,nearest,bearing,base,height,worldSurface:surface,powder,slope,fallLine,follow,arrive,begin,place,grade,remaining,progress,
   pts:guide.pts,pieces:guide.pieces,gates:[],bumps:[],rocks,huts,obstacles:[...rocks,...huts],hazards,
   center:()=>0,span:()=>1e6,lip:()=>0};
 c.radar=(g,p,w,h)=>radar(c,g,p,w,h);
 return c;
}

// The map beside the HUD on an open course: the real pistes and lifts around the rider,
// turned so that the line the rider holds points up the screen.
let sketch=null;
function lines(){
 if(sketch)return sketch;
 const thin=(pts,step)=>pts.filter((_,i)=>i%step===0||i===pts.length-1);
 const boxed=(pts,extra)=>{
   const es=pts.map(p=>p[0]),ns=pts.map(p=>p[1]);
   return {pts,...extra,box:[min(...es),min(...ns),max(...es),max(...ns)]};
 };
 sketch={
  groomed:pistes.filter(p=>p.groomed&&p.path).map(p=>boxed(thin(p.path,8),{piste:p})),
  freeride:pistes.filter(p=>!p.groomed&&p.inside).map(p=>boxed(p.line.pts,{piste:p})),
  lifts:realLifts.map(l=>boxed(l.line.pts,{lift:l}))
 };
 return sketch;
}
export function radar(c,g,p,w=216,h=420){
 const scale=.3,cx=w/2,cy=h*.72,a=c.axis+(p.line??0),sa=sin(a),ca=cos(a);
 const east=p.east??c.start[0],north=p.north??c.start[1],reach=hypot(w,h)/scale;
 const to=(e,n)=>{const de=e-east,dn=n-north;return [cx+(de*ca-dn*sa)*scale,cy-(de*sa+dn*ca)*scale]};
 const near=b=>b[0]<east+reach&&b[2]>east-reach&&b[1]<north+reach&&b[3]>north-reach;
 const stroke=(pts,color,width,dash=[])=>{
   g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash);g.beginPath();
   for(const pt of pts)g.lineTo(...to(pt[0],pt[1]));
   g.stroke();
 };
 const dot=(e,n,r,color)=>{const [x,y]=to(e,n);g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,PI*2);g.fill()};
 const {groomed,freeride,lifts}=lines();
 g.clearRect(0,0,w,h);g.lineCap=g.lineJoin='round';
 for(const l of groomed)if(near(l.box))stroke(l.pts,'#b9deff49',30*scale+4);
 // The run's own line is gold: the piste it started on, or the freeride lines of a descent.
 const own=p.exploring?[]:c.trail.marked??c.trail.ways;
 for(const l of freeride)if(near(l.box)){
   if(own.includes(l.piste.id))stroke(l.pts,'#ffbf36',3.5,[7,7]);else stroke(l.pts,'#ffe7a070',2.5,[3,9]);
 }
 for(const l of groomed)if(near(l.box))stroke(l.pts,own.includes(l.piste.id)?'#ffbf36':'#bfdaef',3);
 for(const l of lifts)if(near(l.box)){
   stroke(l.pts,'#0c2940',5);stroke(l.pts,'#8fa6c2',2,[10,8]);
   dot(...l.lift.bottom,6,'#0c2940');dot(...l.lift.bottom,3.5,'#8fa6c2');
 }
 g.setLineDash([]);
 // An avalanche (avalanche.js): the whole path it can take in outline, the snow that has come
 // to rest in grey and the snow that is moving in white with a red front.
 if(p.slide){
   const s=p.slide,n=s.path.length;
   const rim=(i,side)=>{
     const a=s.path[max(0,i-1)],b=s.path[min(n-1,i+1)],q=s.path[i],l=hypot(b.east-a.east,b.north-a.north)||1;
     return to(q.east+(b.north-a.north)/l*side*q.width,q.north-(b.east-a.east)/l*side*q.width);
   };
   const patch=(from,upto,fill,line)=>{
     const i0=clamp(Math.floor(from/s.step),0,n-1),i1=clamp(Math.ceil(upto/s.step),0,n-1);
     if(i1<=i0)return;
     g.beginPath();
     for(let i=i0;i<=i1;i++)g.lineTo(...rim(i,1));
     for(let i=i1;i>=i0;i--)g.lineTo(...rim(i,-1));
     g.closePath();
     if(fill){g.fillStyle=fill;g.fill()}
     if(line){g.strokeStyle=line;g.lineWidth=2;g.stroke()}
   };
   patch(0,s.total,'#ff5a4626','#ff6b55');
   patch(0,s.tail,'#dfe9f5b0');
   if(s.state!=='crack')patch(s.tail,s.head,'#ffffff');
   else patch(s.tail,s.head,'#ffffff80');
   const k=clamp(Math.round(s.head/s.step),0,n-1);
   g.strokeStyle='#e0321f';g.lineWidth=4;g.beginPath();g.moveTo(...rim(k,1));g.lineTo(...rim(k,-1));g.stroke();
 }
 // Natural jumps: a small arrowhead pointing the way the rider flies.
 for(const j of naturalJumps()){
   if(hypot(j.east-east,j.north-north)>reach)continue;
   const [x,y]=to(j.east,j.north),d=j.heading-a,ux=sin(d),uy=-cos(d);
   g.fillStyle=j.kind==='cliff'?'#ffc21a':j.kind==='drop'?'#ff7a1a':'#6fc0ff';
   g.beginPath();g.moveTo(x+ux*7,y+uy*7);g.lineTo(x-ux*4-uy*5,y-uy*4+ux*5);g.lineTo(x-ux*4+uy*5,y-uy*4-ux*5);g.fill();
 }
 // The finish of the piste the run started on. When it is off the map a marker on the rim points to it.
 // An avalanche escape has no finish: getting clear of the slide is the aim.
 let [fx,fy]=to(...c.finish);
 if(!p.escape&&!p.exploring){
 const inside=fx>12&&fx<w-12&&fy>12&&fy<h-12;
 if(!inside){
   const k=min((fx<cx?cx-12:w-12-cx)/max(1e-3,abs(fx-cx)),(fy<cy?cy-12:h-12-cy)/max(1e-3,abs(fy-cy)));
   fx=cx+(fx-cx)*k;fy=cy+(fy-cy)*k;
 }
 g.fillStyle='#0c2940';g.beginPath();g.arc(fx,fy,inside?11:8,0,PI*2);g.fill();
 g.fillStyle='white';g.beginPath();g.arc(fx,fy,inside?8:5,0,PI*2);g.fill();
 }
 // The rider, with a tick showing where the skis point.
 const turn=angleDiff(p.yaw??0,p.line??0);
 g.strokeStyle='#ffb833';g.lineWidth=4;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+sin(turn)*26,cy-cos(turn)*26);g.stroke();
 g.fillStyle='#0c2940';g.beginPath();g.arc(cx,cy,15,0,PI*2);g.fill();
 g.fillStyle='#ffb833';g.beginPath();g.arc(cx,cy,11,0,PI*2);g.fill();
}
