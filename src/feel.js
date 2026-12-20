// Sense of speed and close calls. simulate() calls feel() every step. It leaves these
// values on the run state for the camera, effects and display to read:
//  p.rush    0..1.3  how fast the ride feels: speed, tuck and a recent close call
//  p.gees    sideways load in g, positive in a right turn
//  p.rumble  0..1    roughness under the skis: deep snow, skidding and landings
//  p.near    0..1    how close the nearest thing ahead is right now, before it is passed
//  p.thrill  0..1    jumps up on a close call and fades in about a second
//  p.close   the last close call: {kind,gap,side,power,points,flow,time}; side is -1 left, 1 right
//  p.flow    1..5    multiplier built by close calls in a row; p.score is the points so far
//  p.draft   0..1    how deep the rider sits in the slipstream of a rider just ahead
// Every close call also pushes the event 'close'. Tucking in behind another rider pushes
// 'draft' once, and slipstream() gives the pull the rider gets from it.
import {angleDiff} from './earth.js';
import {modeOf} from './modes.js';
import {crash,bump,strike,touch} from './crash.js';
const {abs,sin,cos,min,max,hypot,floor,exp,round}=Math;
const clamp=(n,a,b)=>max(a,min(n,b));
const cell=12,key=(east,north)=>floor(east/cell)+4096*floor(north/cell);
// Scenery builders call mark() for each thing a rider can pass close to: a tree, a
// lift pylon, a rock. Positions are world metres east and north, r is its radius.
export function mark(c,kind,east,north,r=.3){
 const map=c.hazards??=new Map(),k=key(east,north),item={kind,east,north,r};
 if(!map.has(k))map.set(k,[]);
 map.get(k).push(item);
 return item;
}
// Moving things, such as other riders, go in c.movers as {kind,east,north,r} and are
// updated in place by whoever moves them.
function seed(c){
 c.seeded=true;c.hazards??=new Map();
 // simulate() already stops the rider at the course's own rocks and cabins.
 for(const o of c.rocks??[])mark(c,'rock',...c.xy(o.x,o.s),o.r).own=true;
 for(const o of c.huts??[])mark(c,'hut',...c.xy(o.x,o.s),o.r).own=true;
}
const body=.3;   // half the width of a rider
const draftReach=11,draftWidth=1.5;   // how far behind and to the side a slipstream is felt, in metres
// Trees, pylons and loose rocks are solid. Running into one is a crash (crash.js). A
// rider in the air clears a rock but not a tree or a pylon.
const tall={tree:5,pylon:9,train:4.2};
// Big things from the scenery, such as cabins and boulders, are as solid as the course's
// own rocks on the open mountain, where a place in the world maps straight back to the
// course. The rider is kept out of them, crashes into them at speed and side-steps round
// them when slow (strike in crash.js). solid is the least radius in metres.
const solid=.8,big=item=>item.r>=solid&&!item.own&&item.kind!=='rider';
const placed=(c,item)=>item.at??=(([x,s])=>({x,s,r:item.r}))(c.nearest(item.east,item.north));
function around(c,east,north){
 const list=[...(c.obstacles??[])],a=floor(east/cell),b=floor(north/cell);
 for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++)for(const item of c.hazards.get(i+4096*j)??[])if(big(item))list.push(placed(c,item));
 return list;
}
function pass(c,p,m,item,east,north,ve,vn,dt,from){
 const de=item.east-east,dn=item.north-north,ahead=de*ve+dn*vn;
 if(c.open&&!p.vehicle&&big(item)&&p.air<(tall[item.kind]??item.r*1.5+.3)&&de*de+dn*dn<(item.r+touch(p))**2){
   strike(c,p,placed(c,item),item.kind,dt,from,around(c,east,north));
   p.y=p.ground=c.height(p.x,p.s);p.air=p.lift=0;p.vy=-13;
   item.ahead=null;
   return;
 }
 if(abs(ahead)>20)return;
 const side=de*vn-dn*ve,gap=abs(side)-item.r-body;
 if(gap<0&&ahead>-.2&&ahead<item.r+body&&!item.own&&item.kind!=='rider'&&!p.crash&&!p.safe&&p.speed>bump(p)
    &&p.air<(item.clearance??tall[item.kind]??item.r*1.5+.3)&&de*de+dn*dn<(item.r+body)**2){
   // Thrown to the side away from it, with a glancing change of direction.
   const away=side>0?-1:1;
   if(crash(p,'hit',{side:away,what:item.kind})){p.yaw+=away*.3*(c.open?1:max(0,1-abs(p.yaw)));p.turn=away*.5;p.events.push('hit')}
   item.ahead=null;
   return;
 }
 if(ahead>0){
   item.ahead=p;
   if(gap<3)p.near=max(p.near,(1-max(0,gap)/3)*(1-ahead/20));
   // Right behind another rider, in the hole they punch in the air.
   if(item.kind==='rider'&&ahead>1.2&&ahead<draftReach&&abs(side)<draftWidth)
     p.wake=max(p.wake,(1-(ahead-1.2)/(draftReach-1.2))*(1-abs(side)/draftWidth));
   return;
 }
 if(item.ahead!==p)return;
 item.ahead=null;
 // Just passed it. It counts when the rider was fast, on their feet and missed it narrowly.
 if(gap<=0||gap>=m.margin||p.speed<8||p.crash||p.air>2)return;
 const power=(1-gap/m.margin)*clamp((p.speed-6)/16,.2,1.2);
 const points=round(100*power*p.flow/5)*5;
 p.close={kind:item.kind,gap,side:side>0?1:-1,power,points,flow:p.flow,time:p.time};
 p.closeCalls++;p.score+=points;
 p.flow=min(5,p.flow+.5);p.flowTime=4;
 p.thrill=max(p.thrill,min(1,.45+power));
 p.speed=max(p.speed,min(m.speed[1],p.speed+m.kick*power));   // never slows a rider the rocket has taken past the limit
 p.events.push('close');
}
export function startFeel(p){
 Object.assign(p,{rush:0,gees:0,rumble:0,near:0,thrill:0,close:null,closeCalls:0,flow:1,flowTime:0,score:0,head:null,draft:0,wake:0});
}
// from is where the rider stood before this step, [x,s] in course metres.
export function feel(c,p,dt,from){
 const m=modeOf(p.mode),grounded=p.air<=.001;
 if(!c.seeded)seed(c);
 const [east,north]=c.xy(p.x,p.s),head=c.bearing(p.s)+p.yaw,ve=sin(head),vn=cos(head);
 p.near=0;p.wake=0;
 const a=floor(east/cell),b=floor(north/cell);
 for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   const list=c.hazards.get(i+4096*j);
   if(list)for(const item of list)pass(c,p,m,item,east,north,ve,vn,dt,from);
 }
 if(c.structures)for(const wall of c.structures.values()){
   if(wall.approach(east,north))pass(c,p,m,wall,east,north,ve,vn,dt,from);
   else wall.ahead=null;
 }
 if(c.movers)for(const item of c.movers)pass(c,p,m,item,east,north,ve,vn,dt,from);
 const k=r=>1-exp(-dt*r);
 // The slipstream builds and fades over about half a second, and only counts at speed on the snow.
 const wake=grounded&&!p.crash&&p.speed>9?p.wake:0,was=p.draft;
 p.draft+=(wake-p.draft)*k(wake>p.draft?4:2.5);
 if(was<.45&&p.draft>=.45)p.events.push('draft');
 p.thrill*=exp(-dt*1.7);
 if(p.flowTime>0&&(p.flowTime-=dt)<=0)p.flow=1;
 const turning=p.head===null||!grounded?0:angleDiff(head,p.head)/dt*p.speed/9.81;
 p.head=head;
 p.gees+=(clamp(turning,-4,4)-p.gees)*k(8);
 const pace=clamp((p.speed-5)/29,0,1.15);
 p.rush+=(pace**.85*(.86+.14*p.tuck)+.22*p.thrill+.25*(p.rocket?.burn??0)-p.rush)*k(3.2);
 p.rumble+=(clamp(pace*(.5*p.off+.7*p.skid)+.7*p.spring,0,1)-p.rumble)*k(10);
}
// The pull a rider gets from another rider's slipstream, in m/s². m.draft is [a steady
// pull, a share of the air drag removed] at the heart of the slipstream.
export const slipstream=(p,m)=>p.draft?p.draft*(m.draft[0]+m.draft[1]*p.speed*p.speed):0;
