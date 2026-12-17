import * as T from 'three';
import {elevation,edgeDistance,nearestPiste} from './earth.js';
import {clamp,ease} from './ski.js';
import {lifts,liftGeometry} from './lifts.js';

// The snow surface near the rider, cut into 64 m tiles on a fixed grid. A tile
// is drawn fine (one metre between points) where the rider is or may race, and
// coarse (four metres) out to the limit of sight. Tiles are made as the rider
// approaches, so the surface reaches wherever the elevation data does.
// Heights come straight from the course (and through it from the elevation
// data): nothing here changes the shape of the ground.
export const tileSize=64;
const {abs,min,max,hypot,sin,cos,floor,sqrt}=Math;
const levels=[{step:1,skirt:.8},{step:4,skirt:2.5}];
for(const level of levels){
 // One index list serves every tile of a level: the grid, then a skirt that
 // hangs from the four edges and hides the hairline gaps between levels.
 const n=tileSize/level.step,w=n+1,index=[];
 for(let j=1;j<=n;j++)for(let i=1;i<=n;i++){
  const k=i+j*w;index.push(k-w-1,k-w,k,k-w-1,k,k-1);
 }
 const edges=[];
 for(let i=0;i<=n;i++)edges.push(i);
 for(let j=1;j<=n;j++)edges.push(n+j*w);
 for(let i=n-1;i>=0;i--)edges.push(i+n*w);
 for(let j=n-1;j>0;j--)edges.push(j*w);
 const base=w*w;
 edges.forEach((k,e)=>{
  const next=edges[(e+1)%edges.length],low=base+e,lowNext=base+(e+1)%edges.length;
  index.push(k,low,next,next,low,lowNext);
 });
 Object.assign(level,{n,w,edges,count:base+edges.length,index:new T.BufferAttribute(new Uint16Array(index),1)});
}

// What the snow material needs to know about one point of the ground:
// [distance across the piste, distance outside its edge, distance along it,
//  1 on the course being raced (its edges are dyed blue) else 0].
// Far from any groomed piste the edge distance is large and the rest is unused.
const open=[0,60,0];
// The nearest real groomed piste other than the one being raced, as [across, outside, along].
function otherPiste(c,east,north){
 const found=nearestPiste(east,north);
 // The piste being raced is in the list of real pistes too. The course knows its own width best.
 if(!found||(!c.open&&c.trail.ways?.includes(found.piste.id)))return open;
 return [found.x,abs(found.x)-found.halfWidth,found.s];
}
function combine(c,onCourse,other){
 if(onCourse&&!c.open){
  const edge=abs(onCourse[0]-c.center(onCourse[1]))-c.span(onCourse[1]);
  if(edge<18&&edge<=other[1])return [onCourse[0],edge,onCourse[1],1];
 }
 return [other[0],other[1],other[2],0];
}
export const laneAt=(c,east,north)=>combine(c,c.nearest(east,north),otherPiste(c,east,north));

// Only the uphill strand of a surface lift wears a continuous path.
// Project onto the same spans and offset as the occupied carriers. Keep
// signed distances past both ends for a soft fade in the station areas.
export function towSpans(){
 const spans=[];
 for(const lift of lifts)if(lift.tow){
   const g=liftGeometry(lift);
   for(let i=0;i<g.n;i++){
     const a=g.position(1,i*g.step),b=g.position(1,(i+1)*g.step);
     const len=hypot(b.x-a.x,b.y-a.y);
     spans.push({x:a.x,y:a.y,u:(b.x-a.x)/len,v:(b.y-a.y)/len,len,
       start:i*g.step,step:g.step,total:g.total,
       west:min(a.x,b.x)-14,east:max(a.x,b.x)+14,south:min(a.y,b.y)-14,north:max(a.y,b.y)+14});
   }
 }
 return spans;
}
export function towAt(spans,x,y,out,k=0){
 let best=Infinity;
 for(const s of spans){
   const dx=x-s.x,dy=y-s.y,along=dx*s.u+dy*s.v,across=dx*s.v-dy*s.u;
   const d=across*across+(along-clamp(along,0,s.len))**2;
   if(d>=best)continue;
   best=d;
   const r=s.start+along*s.step/s.len;
   out[k]=across;out[k+1]=r;out[k+2]=d<100?min(r+5,s.total+4-r):0;
 }
}

// Fills one tile, a few rows at a time so a ride is never held up.
function tileWork(c,a,b,level,landClass,spans){
 const {step,n,w,edges,count,skirt}=level,pad=w+2;
 const heights=new Float32Array(pad*pad),lanes=new Float32Array(pad*pad*4);
 // On the open mountain the world-space piste sample is already the
 // final lane. Only a race needs a second set of course coordinates.
 const race=c.open?null:new Float32Array(pad*pad*2);
 const position=new Float32Array(count*3),normal=new Float32Array(count*3),color=new Float32Array(count*3),lane=new Float32Array(count*4);
 const continuous=new Uint8Array(count);
 const tow=new Float32Array(count*3);
 const nearby=spans.filter(s=>s.west<a+tileSize&&s.east>a&&s.south<b+tileSize&&s.north>b);
 // Tiles with no groomed piste near skip the search for one. On a fine tile
 // the search runs on every other point and is filled in between.
 let pisted=false;
 for(let j=0;j<=4&&!pisted;j++)for(let i=0;i<=4&&!pisted;i++){
  const found=nearestPiste(a+i*16,b+j*16);
  pisted=!!found&&abs(found.x)<found.halfWidth+32;
 }
 const sparse=step===1;
 let row=0,low=Infinity,high=-Infinity,groomed=false;
 function measure(j){
  const y=b+(j-1)*step;
  for(let i=0;i<pad;i++){
   const x=a+(i-1)*step,k=i+j*pad,ground=elevation(x,y);
   const sample=pisted&&(!sparse||!(i&1||j&1));
   const hit=(c.worldSurface||sample)?nearestPiste(x,y):null;
   if(c.worldSurface){
     // Reuse the search for the groomed height and the shader. No
     // round trip through the local skier coordinate system.
     heights[k]=c.worldSurface(x,y,ground,hit);
   }else{
     const q=c.nearest(x,y);
     heights[k]=q?c.height(q[0],q[1],ground):ground;
     if(race){race[k*2]=q?q[0]:NaN;race[k*2+1]=q?q[1]:0}
   }
   if(sample&&hit&&(!race||!c.trail.ways?.includes(hit.piste.id))){
     lanes[k*4]=hit.x;lanes[k*4+1]=abs(hit.x)-hit.halfWidth;lanes[k*4+2]=hit.s;
   }else lanes[k*4+1]=open[1];
  }
 }
 function finish(){
  // Interpolate the same two or four neighbours directly in the
  // typed buffer. Avoid building arrays per vertex while skiing.
  const horizontal=[-1,1],vertical=[-pad,pad],diagonal=[-pad-1,-pad+1,pad-1,pad+1];
  if(pisted&&sparse)for(let j=0;j<pad;j++)for(let i=0;i<pad;i++){
   const k=i+j*pad;
   if(!(i&1||j&1))continue;
   const around=i&1&&j&1?diagonal:i&1?horizontal:vertical;
   let u=0,v=0,s=0,minU=Infinity,minV=Infinity,maxU=-Infinity,maxV=-Infinity;
   for(let d=0;d<around.length;d++){
     const off=(k+around[d])*4,across=lanes[off],outside=lanes[off+1];
     u+=across;v+=outside;s+=lanes[off+2];
     minU=min(minU,across);maxU=max(maxU,across);
     minV=min(minV,outside);maxV=max(maxV,outside);
   }
   // Where the neighbours lie on different pistes an average means nothing, so ask.
   if(maxU-minU>4||maxV-minV>4)lanes.set(otherPiste(c,a+(i-1)*step,b+(j-1)*step),k*4);
   else{
     lanes[k*4]=u/around.length;lanes[k*4+1]=v/around.length;lanes[k*4+2]=s/around.length;
   }
  }
  if(race)for(let k=0;k<pad*pad;k++){
   const x=race[k*2],s=race[k*2+1];
   if(Number.isNaN(x))continue;
   const edge=abs(x-c.center(s))-c.span(s);
   if(edge<18&&edge<=lanes[k*4+1]){
     lanes[k*4]=x;lanes[k*4+1]=edge;lanes[k*4+2]=s;lanes[k*4+3]=1;
   }
  }
  // Fade grooming coordinates before a fork, where the nearest piste
  // changes abruptly. A one-vertex halo also covers the tile seams.
  const neighbours=[1,-1,pad,-pad,pad+1,pad-1,1-pad,-pad-1];
  for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   const k=i+j*w,g=i+1+(j+1)*pad,x=a+i*step,y=b+j*step,z=heights[g];
   const east=(heights[g+1]-heights[g-1])/(2*step),north=(heights[g+pad]-heights[g-pad])/(2*step);
   const length=sqrt(east*east+north*north+1);
   position[k*3]=x;position[k*3+1]=z;position[k*3+2]=-y;
   normal[k*3]=-east/length;normal[k*3+1]=1/length;normal[k*3+2]=north/length;
   for(let d=0;d<4;d++)lane[k*4+d]=lanes[g*4+d];
   if(nearby.length)towAt(nearby,x,y,tow,k*3);
   // Wind can move the grooming edge by up to 3.8 m. Include that
   // margin even where the narrower continuity mask is already zero.
   if(lanes[g*4+1]<7)groomed=true;
   if(lanes[g*4+1]<4){
     let gap=0;
     for(const d of neighbours){
       const h=(g+d)*4;
       gap=max(gap,abs(lanes[g*4]-lanes[h]),abs(lanes[g*4+2]-lanes[h+2]));
     }
     continuous[k]=255*(1-ease(1.65,2.4,gap/step));
   }
   // Bare rock shows on steep ground, especially on convex, windward
   // shoulders. Prevailing drift travels east and south in snow.js.
   const edge=lanes[g*4+1],cover=landClass(x,y);
   const slope=edge<=9?0:hypot(east,north);
   const lip=clamp((4*z-heights[g-1]-heights[g+1]-heights[g-pad]-heights[g+pad])/step,-1,1);
   const windward=clamp(.923*east-.384*north,-.4,.4);
   const scour=ease(.01,.19,lip/step)*(.051+.076*windward);
   const exposure=ease(6,19,edge)*max(0,1-1/length+.09*lip+scour+(cover===60?.043:0));
   const shade=clamp(.055+.02*cos(x*.1-y*.12)+.027*sin(.25*y+.095*x)+slope*.16+(cover===10&&edge>8?.28:0),0,.62);
   // The blue channel transports the exposure to the stone shader.
   color[k*3]=.936-shade*.81;color[k*3+1]=.976-shade*.47;color[k*3+2]=1-exposure;
   low=min(low,z);high=max(high,z);
  }
  edges.forEach((k,e)=>{
   const to=w*w+e;
   continuous[to]=continuous[k];
   tow.copyWithin(to*3,k*3,k*3+3);
   position.copyWithin(to*3,k*3,k*3+3);position[to*3+1]-=skirt;
   normal.copyWithin(to*3,k*3,k*3+3);color.copyWithin(to*3,k*3,k*3+3);lane.copyWithin(to*4,k*4,k*4+4);
  });
  const geometry=new T.BufferGeometry();
  // Constant across each draw, including skirts. A whole tile can
  // skip fine material layers which have already faded to zero.
  const tile=new Int16Array(count*3),flags=(groomed?1:0)+(nearby.length?2:0);
  for(let i=0;i<tile.length;i+=3){
    tile[i]=a+tileSize/2;tile[i+1]=-b-tileSize/2;tile[i+2]=flags;
  }
  geometry.setAttribute('tileInfo',new T.BufferAttribute(tile,3));
  geometry.setAttribute('continuity',new T.BufferAttribute(continuous,1,true));
  geometry.setAttribute('tow',new T.BufferAttribute(tow,3));
  for(const [name,data,size] of [['position',position,3],['normal',normal,3],['color',color,3],['lane',lane,4]])geometry.setAttribute(name,new T.BufferAttribute(data,size));
  geometry.setIndex(level.index);
  const half=tileSize/2,rise=(high-low)/2+skirt;
  geometry.boundingSphere=new T.Sphere(new T.Vector3(a+half,(high+low)/2,-b-half),hypot(half*Math.SQRT2,rise));
  return geometry;
 }
 // Returns the finished geometry, or null while rows remain.
 return function work(rows=Infinity){
  for(let done=0;row<pad&&done<rows;done++)measure(row++);
  return row<pad?null:finish();
 };
}

// landClass(east, north) gives the land cover code of a point (see range.js).
export function createTerrain(c,material,group,landClass=()=>0){
 const tiles=new Map(),key=(i,j)=>i+4096*j;
 // A race keeps to its piste, so its fine tiles are known in advance: every
 // tile within reach of the course line. An open course follows the rider.
 const fixed=!c.open,pieces=c.pieces.filter((_,i)=>i%5===0);
 const fineReach=fixed?104:88;
 function nearCourse(x,y){
  let d=Infinity;
  for(const p of pieces)d=min(d,(x-p.x)**2+(y-p.y)**2);
  return d<fineReach*fineReach;
 }
 function tile(i,j){
  const k=key(i,j);
  let t=tiles.get(k);
  if(!t){
   const x=(i+.5)*tileSize,y=(j+.5)*tileSize;
   // Nothing is drawn more than a tile beyond the edge of the elevation data.
   t={i,j,x,y,meshes:[null,null],work:[null,null],fine:fixed&&nearCourse(x,y),blank:edgeDistance(x,y)<-tileSize*1.5};
   tiles.set(k,t);
  }
  return t;
 }
 function mesh(t,level,geometry){
  const m=new T.Mesh(geometry,material);
  m.renderOrder=-2;m.receiveShadow=level===0;m.visible=false;group.add(m);t.meshes[level]=m;
  return m;
 }
 const spans=towSpans();
 const work=(t,level)=>tileWork(c,t.i*tileSize,t.j*tileSize,levels[level],landClass,spans);
 const make=(t,level)=>mesh(t,level,work(t,level)());
 const queue=[];
 function ask(t,level){
  if(t.work[level])return;
  t.work[level]=work(t,level);queue.push({t,level});
 }
 let first=true;
 // Call every frame with the rider's place and how far the view reaches.
 // budget is the time in milliseconds that may go into preparing new tiles.
 function update(x,y,limit,budget=3){
  const started=performance.now();
  if(first&&fixed){
   // Every fine tile of a race is made before the start, so nothing is built during a run.
   const xs=pieces.map(p=>p.x),ys=pieces.map(p=>p.y);
   for(let i=floor((min(...xs)-fineReach)/tileSize);i<=floor((max(...xs)+fineReach)/tileSize);i++){
    for(let j=floor((min(...ys)-fineReach)/tileSize);j<=floor((max(...ys)+fineReach)/tileSize);j++){
     const t=tile(i,j);
     if(t.fine&&!t.blank)make(t,0);
    }
   }
  }
  const reach=limit+50,i0=floor((x-reach)/tileSize),i1=floor((x+reach)/tileSize),j0=floor((y-reach)/tileSize),j1=floor((y+reach)/tileSize);
  for(const t of tiles.values())for(const m of t.meshes)if(m)m.visible=false;
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const t=tile(i,j);
   if(t.blank)continue;
   const d=hypot(t.x-x,t.y-y);
   if(d>reach)continue;
   const wantFine=fixed?t.fine:d<fineReach+(t.meshes[0]?32:0);
   if(wantFine&&!t.meshes[0]){
    // A fine tile is prepared over several frames while its coarse version stands in.
    if(first&&d<fineReach)make(t,0);else ask(t,0);
   }
   const level=wantFine&&t.meshes[0]?0:1;
   if(!t.meshes[level]){
    // The far edge of the view is faded out, so a coarse tile there can wait its turn.
    if(first||d<limit*.8)make(t,level);else{ask(t,level);continue}
   }
   t.meshes[level].visible=true;
  }
  first=false;
  // Nearest unfinished tile first.
  if(queue.length>1)queue.sort((p,q)=>(p.t.x-x)**2+(p.t.y-y)**2-(q.t.x-x)**2-(q.t.y-y)**2);
  while(queue.length&&performance.now()-started<budget){
   const {t,level}=queue[0];
   if(t.meshes[level]){queue.shift();continue}
   const geometry=t.work[level](8);
   if(geometry){mesh(t,level,geometry);t.work[level]=null;queue.shift()}
  }
  // Forget tiles left far behind.
  if(tiles.size>900)for(const [k,t] of tiles){
   if(hypot(t.x-x,t.y-y)<reach+400||t.fine)continue;
   for(const m of t.meshes)if(m){group.remove(m);m.geometry.dispose()}
   for(let at=queue.length-1;at>=0;at--)if(queue[at].t===t)queue.splice(at,1);
   tiles.delete(k);
  }
 }
 // The height of the drawn surface is the course height: other modules need no lookup here.
 return {update,get size(){return tiles.size},tiles};
}
