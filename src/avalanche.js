// Avalanche escape: where a slab can break away on the real mountain, how the slide runs
// and whether it catches the rider. This file is the logic; avalancheview.js draws it.
//
// Slides happen only in the three avalanche-prone areas marked on the resort map: on the
// faces of Nordalsfjäll, in the off-piste bowl in the middle of the ski area and on the
// Björnfjell side. Inside those areas the release points are read from the elevation data
// (ground steep enough for a slab to break), each path follows the real fall line from
// there and ends where the real ground levels out. No slide starts on, or runs onto, a
// groomed piste, and nothing here changes the terrain.
//
// The slide is a line down the fall line with a width, kept on the run state as p.slide:
//   {state:'crack'|'run'|'settle'|'done', time, path:[{east,north,width}], step, head, tail, speed, depth}
// path runs from the crown downhill with `step` metres between points and `width` the half
// width there. head and tail are metres along it: the front, and the upper end of the snow
// that is still moving.
import {elevation,covered,nearestPiste,pistes,highestPoint,village} from './earth.js';

const {abs,sin,cos,atan,atan2,hypot,min,max,sqrt,floor,round,PI}=Math;
const clamp=(v,a,b)=>max(a,min(v,b));
const mix=(a,b,t)=>a+(b-a)*t;
const G=9.81;

export const slideRules={
 steep:[30,52],   // a slab breaks away on ground this steep, in degrees
 grid:20,         // metres between the points tried as a crown
 off:40,          // a crown is at least this far outside the edge of any groomed piste
 clear:10,        // and no part of a slide comes closer to a groomed piste than this
 built:12,        // nor closer than this to a building, the road or the railway
 step:5,          // metres between the points of a path
 reach:1200,      // no path is followed further than this
 runout:.03,      // where the ground drops less than this per metre over 40 m it is level:
 coast:160,       // the path is followed straight on across level ground for this far, then ends
 // How big a slab is. The big one is tried first at every release point; where its snow
 // would not come to rest before a piste, a building, the road or the railway, the small
 // one is tried, and where that does not stop either no slide is offered.
 //  crown, spread, widest   half the width where the slab breaks, how much the path widens per metre, and the most
 //  mu, xi, depth           the moving snow as a Voellmy flow: dry friction, turbulent drag (m/s²), flow depth (m).
 //                          Small slides lose their speed sooner, as they do on a real mountain.
 //  slab                    metres from the crown down to the lower edge of the slab: all of it lets go at once
 //  lead                    the rider stands this far below the lower edge of the slab when it breaks
 sizes:[
  {id:'large',name:'Large slab',crown:42,spread:.06,widest:80,mu:.17,xi:1800,depth:1.6,slab:60,lead:25},
  {id:'small',name:'Small slab',crown:28,spread:.04,widest:44,mu:.28,xi:1700,depth:1.2,slab:35,lead:15}
 ],
 shortest:250,    // a path to escape from is at least this long,
 rush:170,        // and steep enough at the top for a big slide to run this far in its first 15 seconds
 apart:280,       // crowns of two escapes are at least this far apart
 count:[3,2,2],   // how many escapes each area offers, in the order of the areas
 crack:1.5,       // seconds between the crack and the snow starting to move
 push:2,          // m/s the slab moves at the moment it lets go
 stretch:.3,longest:200,   // the moving snow grows this much longer per metre the front has run, up to this
 pile:14,         // m/s the rear closes up on the front once the front has stopped
 nose:4,tongue:.3,// the shape of the front: it lags this far behind `head` in the middle and more toward the edges
 bend:[120,.12],  // the way out is the outside of the bend the path makes over this many metres, if it turns
                  // this many radians or more; on a straighter path it is the nearer edge
 aside:25,        // a rider this far beyond the edge of the path is clear of it at once
 passed:15,       // otherwise they are safe once the front has gone this far past them,
 beyond:10,       // or once they are this far below the end of the path
 after:{caught:1.7,escaped:2.6}   // seconds the run goes on after the verdict
};

// ---- The avalanche-prone areas of the resort map ----
// Their edges are real lines of the map data, so the areas follow the place:
//  Nordalsfjäll   the faces of the mountain that look toward the ski area, within 1,100 m of
//                 its summit (the highest point of the data)
//  The bowl       the off-piste ground enclosed by Kanan (2), Skimastern (1), Apelsinklyftan (15),
//                 the top of Blåbärsbacken (7) and Transporten (17)
//  Björnfjell     the ground within 900 m west and north of Gränsleden 1 and 2 (3, 4) and
//                 Skimastern (1): the side of Riksgränsfjället that faces Björnfjell in Norway,
//                 where the resort map draws its off-piste runs 25 to 29
const ring={bowl:[1157359296,1157359295,-1157359317,-1157359298,-1157359315],west:[97207535,1157359297,97207531,1157359295]};
let areaList=null;
function inside(poly,e,n){
 let odd=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];
   if((a[1]>n)!==(b[1]>n)&&e<a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1]))odd=!odd;
 }
 return odd;
}
// Metres from a point to a line of points.
function offLine(line,e,n){
 let best=Infinity;
 for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((e-a[0])*dx+(n-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
   best=min(best,hypot(e-a[0]-t*dx,n-a[1]-t*dy));
 }
 return best;
}
export function avalancheAreas(){
 if(areaList)return areaList;
 // The points of a way in downhill order, or uphill for a negative id.
 const way=id=>{const pts=pistes.find(p=>p.id===abs(id)).line.pts;return id<0?pts.slice().reverse():pts};
 const top=highestPoint(),bowl=ring.bowl.flatMap(way),west=ring.west.flatMap(way),far=1e4;
 // The Björnfjell side runs from that line of pistes to the west and north edges of the data.
 const side=[...west,[west.at(-1)[0],far],[-far,far],[-far,west[0][1]]];
 const box=poly=>[min(...poly.map(p=>p[0])),min(...poly.map(p=>p[1])),max(...poly.map(p=>p[0])),max(...poly.map(p=>p[1]))];
 const radius=1100,reach=900;
 // Nordalsfjäll: the faces that look toward the ski area, as the resort map shows them. The
 // middle of the ski area is the mean of the top and bottom of every groomed piste.
 const groomed=pistes.filter(p=>p.groomed),ends=groomed.flatMap(p=>[p.top,p.bottom]);
 const mid=[0,1].map(k=>ends.reduce((sum,q)=>sum+q[k],0)/ends.length),toward=hypot(mid[0]-top.east,mid[1]-top.north);
 const ue=(mid[0]-top.east)/toward,un=(mid[1]-top.north)/toward;
 areaList=[
  {id:'nordalsfjall',name:'Nordalsfjäll',centre:[top.east,top.north],radius,box:[top.east-radius,top.north-radius,top.east+radius,top.north+radius],
   contains:(e,n)=>hypot(e-top.east,n-top.north)<radius&&(e-top.east)*ue+(n-top.north)*un>0},
  {id:'bowl',name:'The bowl',outline:bowl,box:box(bowl),contains:(e,n)=>inside(bowl,e,n)},
  {id:'bjornfjell',name:'Björnfjell side',outline:side,line:west,reach,box:box(west).map((v,i)=>v+(i<2?-reach:reach)),
   contains:(e,n)=>inside(side,e,n)&&hypot(e-top.east,n-top.north)>=radius&&offLine(west,e,n)<reach}
 ];
 return areaList;
}
// The marked area a point lies in, or null: no avalanche anywhere else.
export const areaAt=(east,north)=>avalancheAreas().find(a=>a.contains(east,north))??null;

// ---- Reading the release points and paths from the terrain ----
const slopeAt=(e,n,d=10)=>hypot(elevation(e+d,n)-elevation(e-d,n),elevation(e,n+d)-elevation(e,n-d))/(2*d);
export const steepness=(east,north)=>atan(slopeAt(east,north))*180/PI;   // degrees
// Metres from the edge of the nearest groomed piste (negative on it), or Infinity when none is near.
function pisteGap(e,n){const hit=nearestPiste(e,n);return hit?abs(hit.x)-hit.piste.halfWidth:Infinity}
// Buildings, the road and the railway, as points a slide must stay away from, kept in
// squares of 128 m so a path only looks at the ones near it.
const square=128;
let builtPoints=null;
function builtNear(e,n,reach){
 if(!builtPoints){
   builtPoints=new Map();
   const put=b=>{const k=floor(b[0]/square)+4096*floor(b[1]/square);if(!builtPoints.has(k))builtPoints.set(k,[]);builtPoints.get(k).push(b)};
   for(const h of village.houses)put([h[0],h[1],h[2]??6]);
   for(const line of village.lines)for(let s=0;s<=line.length;s+=8)put([...line.at(s),4]);
 }
 const a=floor(e/square),b=floor(n/square);
 for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   const list=builtPoints.get(i+4096*j);
   if(list)for(const q of list)if(hypot(q[0]-e,q[1]-n)<reach+q[2])return true;
 }
 return false;
}
const halfWidth=(size,d)=>min(size.widest,size.crown+size.spread*d);
// The way down from a point: the steepest way down the real ground, a few metres at a time,
// until the ground is level, the elevation data ends, `reach` metres have been covered, or
// a groomed piste or something built is in the way (`stop` says which). `careful` checks
// the whole width of the slide against the pistes and the buildings, not just its centre line.
export function slidePath(east,north,careful=true,size=slideRules.sizes[0]){
 const R=slideRules,step=R.step,back=round(40/step),path=[];
 let e=east,n=north,de=0,dn=0,natural=false,blocked=false,stop='reach',level=0;
 for(let d=0;d<=R.reach;d+=step){
   const width=halfWidth(size,d),height=elevation(e,n);
   if(pisteGap(e,n)<R.clear+(careful?0:width)){stop='piste';break}
   if(careful&&path.length){
    // The edges of the slide, at right angles to the way it runs.
    const prev=path.at(-1),l=hypot(e-prev.east,n-prev.north)||1,tx=(e-prev.east)/l,ty=(n-prev.north)/l;
    let near=false;
    for(const u of [-1,-.5,.5,1])if(pisteGap(e+ty*u*width,n-tx*u*width)<R.clear){near=true;break}
    if(near){stop='piste';break}
    if(builtNear(e,n,width+R.built)){blocked=true;stop='built';break}
   }
   path.push({east:e,north:n,width,height});
   level=path.length>back&&path.at(-1-back).height-height<R.runout*40?level+step:0;
   if(level>=R.coast){natural=true;stop='runout';break}
   // The slope over a few metres, so the line does not catch on every small bump. The
   // gentler the ground, the more the snow keeps the way it was going.
   const gx=(elevation(e+6,n)-elevation(e-6,n))/12,gy=(elevation(e,n+6)-elevation(e,n-6))/12,g=hypot(gx,gy);
   const turn=path.length>1?.5*clamp(g/.12,0,1):1;
   if(g>1e-4){de=mix(de,-gx/g,turn);dn=mix(dn,-gy/g,turn)}
   let l=hypot(de,dn);
   if(l<1e-4){natural=true;stop='runout';break}
   de/=l;dn/=l;
   e+=de*step;n+=dn*step;
   if(!covered(e,n,40)){stop='edge';break}
 }
 const length=max(0,path.length-1)*step,drop=path.length?path[0].height-path.at(-1).height:0;
 return {path,step,length,drop,natural,blocked,stop};
}
// How far a slide released at the top of a path runs before the snow stops by itself, in
// metres along the path, or Infinity when it is still moving at the end of the path.
export function runLength(path,step,size){
 const slide=newSlide({path,step,size});
 slide.time=slideRules.crack;
 for(let i=0;i<120*180&&slide.state!=='settle'&&slide.state!=='done';i++)stepSlide(slide,1/60);
 return slide.head<slide.total-step/2?slide.head:Infinity;
}
// How far down a path the front of a big slide gets in its first `seconds` after letting go.
function rush(path,step,seconds=15){
 const slide=newSlide({path,step});
 slide.time=slideRules.crack;
 for(let i=0;i<seconds*30;i++)stepSlide(slide,1/30);
 return slide.head;
}
const winds=['north','north-east','east','south-east','south','south-west','west','north-west'];
let found=null;
// Every escape the game offers, Nordalsfjäll first. Each is a release point found in the
// elevation data inside one of the marked areas, with the path the slide takes from it:
//  id, name, area         'slide-nordalsfjall-1', 'Nordalsfjäll north face', the area (avalancheAreas)
//  size                   how big the slab is (slideRules.sizes)
//  crown                  [east, north] where the slab breaks
//  path, step             the centre line from the crown down, [{east,north,width,height}] every `step` metres
//  length, drop           metres along the path and metres of height it loses
//  runs                   metres along the path at which the snow comes to rest by itself
//  top, bottom, steep     height at the crown and at the end, and the slope at the crown in degrees
//  aspect                 the way the face looks, in words
//  start, heading         where the rider stands when the slab breaks, below the crown, and
//                         which way they face (radians clockwise from north): down the path
//  end                    [east, north] of the end of the path
export function escapes(){
 if(found)return found;
 const R=slideRules;
 found=[];
 avalancheAreas().forEach((area,k)=>{
   const [w,s,e1,n1]=area.box,list=[];
   for(let n=Math.ceil(s/R.grid)*R.grid;n<=n1;n+=R.grid)for(let e=Math.ceil(w/R.grid)*R.grid;e<=e1;e+=R.grid){
    if(!covered(e,n,60)||!area.contains(e,n))continue;
    const steep=steepness(e,n);
    if(steep<R.steep[0]||steep>R.steep[1]||pisteGap(e,n)<R.off)continue;
    const quick=slidePath(e,n,false);
    if(quick.length>=R.shortest)list.push({e,n,steep,drop:quick.drop,quick});
   }
   // The biggest faces first, each well away from the ones already taken. Big slabs are
   // looked for over the whole area before any small one.
   list.sort((a,b)=>b.drop-a.drop);
   const taken=[];
   for(const size of R.sizes)for(const c of list){
    if(taken.length>=R.count[k])break;
    if(found.concat(taken).some(o=>hypot(o.crown[0]-c.e,o.crown[1]-c.n)<R.apart))continue;
    c.rush??=rush(c.quick.path,c.quick.step);
    if(c.rush<R.rush)continue;   // not steep enough at the top to get going
    // The slide must come to rest by itself, on the real ground, before anything stops the path:
    // no slide reaches a groomed piste, a building, the road, the railway or the edge of the data.
    const full=slidePath(c.e,c.n,true,size),runs=runLength(full.path,full.step,size);
    if(runs<R.shortest||runs===Infinity)continue;
    // The path is kept to where the snow stops, and a little beyond for the pile.
    const path=full.path.slice(0,min(full.path.length,Math.ceil(runs/R.step)+3)),length=(path.length-1)*R.step;
    const end=path.at(-1),at=min(path.length-2,round((size.slab+size.lead)/R.step)),a=path[at],b=path[at+1];
    const aspect=winds[((round(atan2(end.east-c.e,end.north-c.n)/(PI/4))%8)+8)%8];
    taken.push({area,size,crown:[c.e,c.n],path,step:full.step,length,runs:round(runs),drop:round(path[0].height-end.height),
      top:round(path[0].height),bottom:round(end.height),steep:round(c.steep),aspect,
      start:[a.east,a.north],heading:atan2(b.east-a.east,b.north-a.north),end:[end.east,end.north]});
   }
   taken.forEach((t,i)=>{
    // Two faces that look the same way are told apart as the upper and the lower one.
    const same=taken.filter(o=>o.aspect===t.aspect),which=same.length<2?'':t===same.reduce((a,b)=>b.top>a.top?b:a)?'upper ':t===same.reduce((a,b)=>b.top<a.top?b:a)?'lower ':'';
    t.id='slide-'+area.id+'-'+(i+1);t.name=area.name+' '+which+t.aspect+' face';
   });
   found.push(...taken);
 });
 return found;
}
export const escapeOf=id=>escapes().find(e=>e.id===id)??null;

// ---- The slide ----
// A fresh slide on a path: the slab has cracked at the crown and has not moved yet. Its
// lower edge is where the front starts from when the whole slab lets go.
export function newSlide(release){
 const {path,step}=release,size=release.size??slideRules.sizes[0],n=path.length,fall=new Float32Array(n);
 // Drop per metre along the path, over 30 m, for the forces on the flow.
 for(let i=0;i<n;i++){
   const a=max(0,i-3),b=min(n-1,i+3);
   fall[i]=(path[a].height-path[b].height)/((b-a)*step||1);
 }
 const total=(n-1)*step;
 return {state:'crack',time:0,path,step,head:min(size.slab,total),tail:0,speed:0,depth:size.depth,total,fall,size,release};
}
// Moves the slide on by dt seconds. Returns its state.
export function stepSlide(slide,dt){
 const R=slideRules;
 slide.time+=dt;
 if(slide.state==='crack'){
   if(slide.time<R.crack)return slide.state;
   slide.state='run';slide.speed=R.push;
 }
 if(slide.state==='run'){
   const f=clamp(slide.head/slide.step,0,slide.path.length-1),i=min(slide.path.length-2,floor(f));
   const fall=mix(slide.fall[i],slide.fall[i+1],f-i),flat=1/sqrt(1+fall*fall);   // cosine of the slope
   // Gravity along the slope against dry friction and turbulent drag.
   const v=slide.speed,size=slide.size,a=G*flat*(fall-size.mu)-G*v*v/(size.xi*size.depth);
   slide.speed=max(0,v+a*dt);
   slide.head=min(slide.total,slide.head+slide.speed*flat*dt);
   slide.tail=max(slide.tail,slide.head-min(R.longest,size.slab+R.stretch*slide.head));
   if(slide.head>=slide.total||(slide.speed<.6&&a<=0)){slide.state='settle';slide.speed=0}
 }else if(slide.state==='settle'){
   slide.tail=min(slide.head,slide.tail+R.pile*dt);
   if(slide.tail>=slide.head)slide.state='done';
 }
 return slide.state;
}
// Where a point lies in a slide: `along` metres down the path, `across` metres to the right
// of its centre line, `width` the half width there, `ahead` metres still to go before the
// front arrives (negative once it has passed), `in` when the point is within the path's
// width, and `under` when the moving snow covers it.
export function slidePlace(slide,east,north){
 const {path,step}=slide,R=slideRules;
 let best=Infinity,at=0;
 for(let i=0;i<path.length;i++){
   const d=(path[i].east-east)**2+(path[i].north-north)**2;
   if(d<best){best=d;at=i}
 }
 const a=path[max(0,at-1)],b=path[min(path.length-1,at+1)],p=path[at];
 const l=hypot(b.east-a.east,b.north-a.north)||1,tx=(b.east-a.east)/l,ty=(b.north-a.north)/l;
 const along=at*step+(east-p.east)*tx+(north-p.north)*ty,across=(east-p.east)*ty-(north-p.north)*tx;
 const f=clamp(along/step,0,path.length-1),i=min(path.length-2,floor(f)),width=mix(path[i].width,path[i+1].width,f-i);
 const u=across/width,within=abs(u)<1&&along>=0&&along<=slide.total;
 // The front is a tongue: furthest ahead in the middle, as it is drawn.
 const front=slide.head-R.nose-R.tongue*path[0].width*u*u;
 return {along,across,width,ahead:along-slide.head,in:within,under:within&&slide.state!=='crack'&&along<front&&along>slide.tail};
}

// The better way out of a slide's path for someone at a place in it (from slidePlace): the
// side the path bends away from, because the snow follows the bend, or on a straight
// stretch the nearer edge. side is -1 for the left of the way the slide runs and 1 for the
// right, metres the distance to that edge and bearing the compass direction straight to it.
export function wayOut(slide,place){
 const {path,step}=slide,n=path.length,[ahead,least]=slideRules.bend;
 const way=i=>{const a=path[clamp(i-2,0,n-1)],b=path[clamp(i+2,0,n-1)];return atan2(b.east-a.east,b.north-a.north)};
 const i=clamp(round(place.along/step),0,n-1),here=way(i),turn=way(min(n-1,i+round(ahead/step)))-here;
 const bend=atan2(sin(turn),cos(turn));
 const side=abs(bend)>=least?-Math.sign(bend):Math.sign(place.across)||1;
 return {side,metres:max(0,place.width-side*place.across),bearing:here+side*PI/2};
}

// ---- The escape ----
// Starts an escape on a run state: the slab cracks above the rider.
export function startEscape(p,release){
 p.slide=newSlide(release);
 p.escape={release,clock:p.time??0,closest:Infinity,clear:false,verdict:null,how:'',at:0,gap:(release.size??slideRules.sizes[0]).lead,place:null,out:null};
 p.events?.push('slab');
}
// Called once per step of the run, after the rider has moved. powder is 0 on a groomed
// piste. Sets p.escape.verdict to 'caught' or 'escaped' when it is decided and returns
// true when the run is over, a moment later. Events: 'slab' (start), 'release' (the snow
// moves), 'clear' (out of the path, the front still to come), 'caught', 'escaped'.
export function stepEscape(p,east,north,powder=1){
 const E=p.escape,slide=p.slide,R=slideRules;
 if(!E||!slide)return false;
 const dt=max(0,p.time-E.clock);E.clock=p.time;
 const before=slide.state;
 stepSlide(slide,dt);
 if(before==='crack'&&slide.state==='run')p.events.push('release');
 if(E.verdict)return p.time-E.at>=R.after[E.verdict];
 const at=slidePlace(slide,east,north);
 E.place=at;
 E.out=at.in?wayOut(slide,at):null;
 E.gap=at.ahead;   // metres from the rider back to the front
 if(at.in&&slide.state==='run')E.closest=min(E.closest,max(0,at.ahead));
 const decide=(verdict,how)=>{E.verdict=verdict;E.how=how;E.at=p.time;p.events.push(verdict)};
 if(at.under&&p.air<slide.depth){decide('caught','');return false}
 const out=abs(at.across)-at.width;   // metres outside the edge of the path
 if(slide.state==='settle'||slide.state==='done')decide('escaped','The slide stopped short of you');
 else if(at.along>slide.total+R.beyond)decide('escaped','You outran it to the runout');
 else if(out>R.aside)decide('escaped','You rode out of its path');
 else if(out>0&&powder<=0)decide('escaped','You reached the groomed piste');
 else if(out>0&&at.ahead<-R.passed)decide('escaped','It went past beside you');
 else if(out>0&&!E.clear){E.clear=true;p.events.push('clear')}
 else if(out<=0)E.clear=false;
 return false;
}
// What the HUD says about the slide during an escape: {text, tone, out}. tone is 'danger',
// 'warn' or 'safe'. out, while the rider is in the path, is the way out of it as the rider
// sees it: {metres, arrow} with arrow one of ← ↑ → ↓. distance(m) formats metres in the player's units.
export function slideStatus(p,distance=m=>round(m)+' m'){
 const E=p.escape,s=p.slide;
 if(!E||!s)return null;
 if(E.verdict==='caught')return {text:'Caught',tone:'danger'};
 if(E.verdict==='escaped')return {text:'Escaped',tone:'safe'};
 let out=null;
 if(E.out&&!E.clear){
   const turn=E.out.bearing-(p.heading??E.out.bearing),to=atan2(sin(turn),cos(turn));
   out={metres:E.out.metres,arrow:abs(to)<PI/4?'↑':abs(to)>3*PI/4?'↓':to>0?'→':'←'};
 }
 if(s.state==='crack')return {text:'The slab is cracking',tone:'warn',out};
 const gap=max(0,E.gap);
 return {text:(E.clear?'Clear · ':'')+'Slide '+distance(gap)+' behind',tone:E.clear?'safe':gap<40?'danger':'warn',out};
}
