import geo from '../assets/geometry.json' with {type:'json'};
import osm from '../assets/pistes-osm.json' with {type:'json'};
import resort from '../assets/resort.json' with {type:'json'};
import access from '../assets/access.json' with {type:'json'};

const {geometry,lifts,lattice,ox,oy,width}=geo;
const {floor,round,min,max,hypot,sin,cos,atan2,abs}=Math;
const clamp=(v,lo,hi)=>max(lo,min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
// The lattice holds, for every 100 m of local east and north, the matching sample
// position in the elevation grid and the geoid separation. Its size and the size of
// the grid are read from the data, so a larger terrain file needs no change here.
const latticeRows=lattice.length,latticeCols=lattice[0].length;
// The same numbers in one flat array (three per node), for the lookups made many times a frame.
const nodes=new Float64Array(latticeRows*latticeCols*3),stride=latticeCols*3;
for(let j=0;j<latticeRows;j++)for(let i=0;i<latticeCols;i++)nodes.set(lattice[j][i],(j*latticeCols+i)*3);
let heights,rows=0;
// Lattice node of the local origin. Confirmed against the surveyed heights in
// pistes-osm.json when the terrain loads (see locate).
let i0=23,j0=23;
export const extent={ready:false};
export function loadTerrain(data){
 if(heights)return;
 // The file is delta coded, so the sample count is only known after reading it.
 let count=0;
 for(let i=0;i<data.length;i++){count++;if(data[i]===255)i+=2}
 heights=new Uint16Array(count);
 let value=0,k=0;
 for(let i=0;i<data.length;i++){
   const code=data[i];
   value=code===255?data[++i]+256*data[++i]:value+code-127;
   heights[k++]=value;
 }
 rows=floor(count/width);
 locate();
 measureExtent();
 prepareMap();
}
// Local SWEREF 99 TM -> fractional sample position in the elevation grid and geoid
// separation. Outside the lattice the outermost cell is extended in a straight line,
// which reaches the corners of the grid that the lattice rectangle leaves out.
function sample(east,north){
 const gx=i0+east*.01,gy=j0+north*.01;
 const col=clamp(floor(gx),0,latticeCols-2),row=clamp(floor(gy),0,latticeRows-2),u=gx-col,v=gy-row;
 const a=lattice[row][col],b=lattice[row][col+1],c=lattice[row+1][col],d=lattice[row+1][col+1];
 const interp=i=>lerp(lerp(a[i],b[i],u),lerp(c[i],d[i],u),v);
 return [interp(0)-ox,interp(1)-oy,interp(2)];
}
// elevation() and edgeDistance() are called many times a frame, so they do the work of
// sample() in place, with the same arithmetic in the same order, without making an array.
export function elevation(east,north){
 const gx=i0+east*.01,gy=j0+north*.01;
 const col=clamp(floor(gx),0,latticeCols-2),row=clamp(floor(gy),0,latticeRows-2),u=gx-col,v=gy-row;
 const a=(row*latticeCols+col)*3,c=a+stride;   // the node below left; b and d follow them
 const sx=lerp(lerp(nodes[a],nodes[a+3],u),lerp(nodes[c],nodes[c+3],u),v)-ox,sy=lerp(lerp(nodes[a+1],nodes[a+4],u),lerp(nodes[c+1],nodes[c+4],u),v)-oy;
 const geoid=lerp(lerp(nodes[a+2],nodes[a+5],u),lerp(nodes[c+2],nodes[c+5],u),v);
 // Beyond the grid the nearest edge sample repeats, so the result is always finite.
 const px=clamp(sx,0,width-1.0001),py=clamp(sy,0,rows-1.0001),ix=floor(px),iy=floor(py),k=iy*width+ix;
 return .1*lerp(lerp(heights[k],heights[k+1],px-ix),lerp(heights[k+width],heights[k+width+1],px-ix),py-iy)-geoid;
}
// Metres from the nearest edge of the elevation data. Negative outside it.
export function edgeDistance(east,north){
 const gx=i0+east*.01,gy=j0+north*.01;
 const col=clamp(floor(gx),0,latticeCols-2),row=clamp(floor(gy),0,latticeRows-2),u=gx-col,v=gy-row;
 const a=(row*latticeCols+col)*3,c=a+stride;
 const sx=lerp(lerp(nodes[a],nodes[a+3],u),lerp(nodes[c],nodes[c+3],u),v)-ox,sy=lerp(lerp(nodes[a+1],nodes[a+4],u),lerp(nodes[c+1],nodes[c+4],u),v)-oy;
 return min(sx,width-1-sx,sy,rows-1-sy)*extent.spacing;
}
// True where the detailed elevation data covers the point, optionally at least
// `margin` metres inside its edge.
export const covered=(east,north,margin=0)=>edgeDistance(east,north)>=margin;
// The stored lattice does not say which node is the local origin. Find the node for
// which the heights recorded with the pistes and lifts agree with the grid.
function locate(){
 const marks=[];
 for(const way of [...osm.lifts,...osm.pistes]){
   if(way.startHeight!=null)marks.push([...way.points[0],way.startHeight]);
   if(way.endHeight!=null)marks.push([...way.points.at(-1),way.endHeight]);
 }
 const score=()=>{
   let sum=0;
   for(const [e,n,h] of marks){
    const [sx,sy]=sample(e,n);
    sum+=sx<0||sy<0||sx>width-1||sy>rows-1?50:min(50,abs(elevation(e,n)-h));
   }
   return sum/marks.length;
 };
 let best=score(),at=[i0,j0];
 if(best<8)return;
 for(let j=0;j<latticeRows;j++)for(let i=0;i<latticeCols;i++){
   i0=i;j0=j;
   const value=score();
   if(value<best){best=value;at=[i,j]}
 }
 [i0,j0]=at;
}
// The grid is a rectangle in its own projection, so in local coordinates the covered
// area is a rotated rectangle. Work out its corners and bounding box from the data.
function measureExtent(){
 const a=sample(0,0),e=sample(100,0),n=sample(0,100);
 const ue=(e[0]-a[0])/100,ve=(e[1]-a[1])/100,un=(n[0]-a[0])/100,vn=(n[1]-a[1])/100,det=ue*vn-un*ve;
 extent.spacing=1/hypot(ue,ve);
 function locate(sx,sy){
   let east=0,north=0;
   for(let i=0;i<4;i++){
    const [x,y]=sample(east,north),du=sx-x,dv=sy-y;
    east+=(du*vn-dv*un)/det;north+=(ue*dv-ve*du)/det;
   }
   return [east,north];
 }
 extent.local=locate;
 extent.corners=[[0,0],[width-1,0],[width-1,rows-1],[0,rows-1]].map(([x,y])=>locate(x,y));
 extent.west=min(...extent.corners.map(c=>c[0]));extent.east=max(...extent.corners.map(c=>c[0]));
 extent.south=min(...extent.corners.map(c=>c[1]));extent.north=max(...extent.corners.map(c=>c[1]));
 extent.width=width;extent.rows=rows;extent.origin=[i0,j0];extent.ready=true;
}
// Raw grid access for scans of the whole data set (natural jumps, avalanche paths).
// `sx` and `sy` are sample indices; the result is metres above sea level.
export function gridHeight(sx,sy){
 const [east,north]=extent.local(sx,sy);
 return .1*heights[sy*width+sx]-sample(east,north)[2];
}
// The highest point of the detailed elevation data: the summit of Nordalsfjäll
// (Gátterjohkka). Found once from the data, so it follows a new terrain file.
let peak=null;
export function highestPoint(){
 if(peak)return peak;
 let k=0;
 for(let i=1,n=rows*width;i<n;i++)if(heights[i]>heights[k])k=i;
 const [east,north]=extent.local(k%width,floor(k/width));
 return peak={east,north,height:elevation(east,north)};
}
const ways=new Map(Object.entries(geometry).map(([id,pts])=>[+id,pts]));
for(const way of osm.pistes)if(!ways.has(way.id))ways.set(way.id,way.points);
export function route(ids){
 const pts=[],dist=[];
 let length=0;
 for(const id of ids)for(const p of Array.isArray(id)?id:ways.get(+id)){
   if(pts.length){
    const prev=pts.at(-1),d=hypot(prev[0]-p[0],prev[1]-p[1]);
    if(d<.1)continue;
    length+=d;
   }
   pts.push(p);dist.push(length);
 }
 function at(s){
   if(s>=round(length))return pts.at(-1).slice();
   s=clamp(s,0,length);
   let i=1;while(i<pts.length-1&&dist[i]<s)i++;
   const a=pts[i-1],b=pts[i],t=(s-dist[i-1])/(dist[i]-dist[i-1]);
   return [lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
 }
 return {pts,at,length:round(length)};
}
export const liftLines=lifts.map(id=>({...route([id]),id,tow:id!==97207529&&id!==97207544}));
// Every real piste, freeride line, lift and snowmobile trail in the area, from
// assets/pistes-osm.json. The lists are filled when the terrain loads, because
// putting each line in downhill order needs the elevation data.
// Names and numbers follow the resort map (assets/pistes.png), which spells a few
// names differently from the map data.
const printed={Skimasten:[1,'Skimastern'],Kannan:[2,'Kanan'],'Gränsleden 1':[3],'Gränsleden 2':[4],'BH-löpan':[5],
 Lingonstigen:[8],Vargtassen:[9],'Lämmeln':[10],Ripan:[11],'Fjällräven':[12],Klunken:[13],Smygaren:[14,'Smygarn'],
 Apelsinklyftan:[15],Yankee:[16],Transporten:[17]};
// Unnamed ways whose place on the resort map is certain (see README).
const identified={1157359320:[7,'Blåbärsbacken'],1157359298:[7,'Blåbärsbacken'],1157359299:[7,'Blåbärsbacken'],97207535:[3,'Gränsleden 1']};
export const pistes=[],realLifts=[],snowmobileTrails=[];
// Bends are rounded the same way for race courses and for the groomed corridors of
// the open mountain, without treating short digitisation segments as sharp turns.
export const katterTow=34386598,smygarn=97207539;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
// The mapped line turns back into the queue at Katterjåkk. It passes
// within a metre of the chalet corner. Groom the *outside* of this bend,
// keeping the survey points and both ends of the lift exactly as mapped.
function rounded(at,L,queue=false){
 const path=[];
 for(let i=0;i<=L;i++){
   let x=0,y=0;
   const left=L-i;
   const span=min(queue?4+round(28*smooth((left-46)/42)):32,i,left);
   for(let j=-span;j<=span;j+=2){
    const point=at(i+j);x+=point[0];y+=point[1];
   }
   const outside=queue?smooth((65-left)/28)*smooth((left-9)/22):0;
   path.push([x/(span+1)+4*outside,y/(span+1)-3.5*outside]);
 }
 return path;
}
export function pisteWidth(piste,s){
 return piste.id===smygarn?approachWidth(piste.length-s,piste.halfWidth):piste.halfWidth;
}
export const approachWidth=(left,width)=>lerp(3.2,width,smooth((left-46)/47));
const cell=48,corridors=new Map();
const cellKey=(a,b)=>a+4096*b;
// For every 48 m square near a piste, the pieces of piste in it and in the eight squares
// round it, in one list: nearestPiste() then needs a single look-up for any point.
let blocks=[],blockWest=0,blockSouth=0,blockCols=0,blockRows=0;
function prepareMap(){
 const height=(point,recorded)=>covered(...point)?elevation(...point):recorded;
 const ordered=way=>{
   const a=height(way.points[0],way.startHeight),b=height(way.points.at(-1),way.endHeight);
   const points=b>a?way.points.slice().reverse():way.points;
   return {points,line:route([points]),topHeight:max(a,b),bottomHeight:min(a,b),
     inside:way.points.every(point=>covered(...point))};
 };
 for(const way of osm.pistes){
   const {points,line,topHeight,bottomHeight,inside}=ordered(way);
   const [number,name]=printed[way.name]??identified[way.id]??[null,way.name];
   pistes.push({id:way.id,name:name??way.name,number,difficulty:way.difficulty,groomed:way.groomed,
     length:line.length,line,top:points[0],bottom:points.at(-1),topHeight,bottomHeight,inside,halfWidth:15});
 }
 for(const way of osm.lifts){
   const {points,line,topHeight,bottomHeight}=ordered(way);
   // Lifts run uphill: the line starts at the bottom station.
   const up=points.slice().reverse();
   realLifts.push({id:way.id,name:way.name,type:way.type,chair:way.type==='chair_lift',length:line.length,
     line:route([up]),bottom:up[0],top:up.at(-1),bottomHeight,topHeight});
 }
 for(const way of osm.snowmobile){
   snowmobileTrails.push({id:way.id,name:way.name,kind:way.kind,length:way.length,line:route([way.points]),
     inside:way.points.every(point=>covered(...point))});
 }
 // Index the groomed pistes in 6 m pieces so any point can find the nearest one fast.
 for(const piste of pistes){
   if(!piste.groomed)continue;
   const L=piste.length,path=rounded(piste.line.at,L,piste.id===smygarn);
   piste.path=path;
   for(let i=0;i<L;i+=6){
    const a=path[i],b=path[min(L,i+6)],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;
    if(l2<.01)continue;
    const piece={x:a[0],y:a[1],dx,dy,l2,i,n:min(L,i+6)-i,piste};
    const key=cellKey(floor((a[0]+dx/2)/cell),floor((a[1]+dy/2)/cell));
    if(!corridors.has(key))corridors.set(key,[]);
    corridors.get(key).push(piece);
   }
 }
 let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
 for(const list of corridors.values())for(const piece of list){
   const a=floor((piece.x+piece.dx/2)/cell),b=floor((piece.y+piece.dy/2)/cell);
   a0=min(a0,a);a1=max(a1,a);b0=min(b0,b);b1=max(b1,b);
 }
 blockWest=a0-1;blockSouth=b0-1;blockCols=a1-a0+3;blockRows=b1-b0+3;
 blocks=new Array(blockCols*blockRows);
 for(let b=blockSouth;b<blockSouth+blockRows;b++)for(let a=blockWest;a<blockWest+blockCols;a++){
   // The same order the nine squares were searched in before, so ties fall the same way.
   const near=[];
   for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){const list=corridors.get(cellKey(i,j));if(list)near.push(...list)}
   if(near.length)blocks[a-blockWest+blockCols*(b-blockSouth)]=near;
 }
}
// Nearest groomed piste within about 48 m of a point, or null. `x` is the distance
// from its centre line in metres (positive to the right when facing downhill) and
// `s` the distance along it from the top.
export function nearestPiste(east,north){
 const a=floor(east/cell)-blockWest,b=floor(north/cell)-blockSouth;
 if(a<0||b<0||a>=blockCols||b>=blockRows)return null;
 const list=blocks[a+blockCols*b];
 if(!list)return null;
 let best=cell*cell,found=null,side=1,s=0;
 for(let k=0;k<list.length;k++){
   const piece=list[k],u=east-piece.x,v=north-piece.y;
   const t=clamp((u*piece.dx+v*piece.dy)/piece.l2,0,1);
   const d=(u-t*piece.dx)**2+(v-t*piece.dy)**2;
   if(d<best){best=d;found=piece;s=piece.i+piece.n*t;side=u*piece.dy-v*piece.dx>0?1:-1}
 }
 return found&&{piste:found.piste,x:Math.sqrt(best)*side,s,halfWidth:pisteWidth(found.piste,s)};
}
export const village={houses:geo.buildings,lines:[
 ...[...geo.rails,...geo.roads].map(id=>({...route([id]),id,rail:geo.rails.includes(id)})),
 ...resort.extensions.map(({id,points})=>({...route([points]),id,rail:true})),
 ...access.platforms.map(({id,points})=>{
   const closed=id===232939899;
   // The Riksgränsen platform is a polygon. Its two sides run in
   // opposite directions. Katterjåkk has two connected centre lines.
   const line=closed?points.slice(0,7).map(([e,n],i)=>{
     const [x,y]=points[[14,13,11,10,9,8,7][i]];
     return [(x+e)/2,(y+n)/2];
   }):points;
   return {...route([line]),id,rail:true,platform:true};
 })
]};

// Keep procedural rocks away from the mapped tow tracks and railway,
// including at the ends of runs shared by several different pistes.
export function byInfrastructure(x,y,padding=0){
 for(const line of [...liftLines,...village.lines]){
   const room=padding+(line.tow===false?3:6);
   for(let i=1;i<line.pts.length;i++){
     const [a,b]=line.pts[i-1],[u,v]=line.pts[i];
     if(x<min(a,u)-room||x>max(a,u)+room||y<min(b,v)-room||y>max(b,v)+room)continue;
     const dx=u-a,dy=v-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1);
     if((a+t*dx-x)**2+(b+t*dy-y)**2<room*room)return true;
   }
 }
 return false;
}
export const angleDiff=(a,b)=>atan2(sin(a-b),cos(a-b));

export function survey(trail,queue=false){
 const {at,length:L,pts}=route(trail.ways);
 const raw=[],path=[],heights=[];
 const average=(series,i,k)=>{
   let h=0,weight=0;
   for(let j=max(0,i-k);j<=min(i+k,L);j++){
    const w=k+1-Math.abs(j-i);h+=w*series[j];weight+=w;
   }
   return h/weight;
 };
 for(let i=0;i<=L;i++)raw.push(elevation(...at(i)));
 path.push(...rounded(at,L,queue));
 for(let i=0;i<=L;i++)heights.push(average(raw,i,min(12,i+2,L-i+2)));
 // Endpoints at lift terminals often contain a U-turn into the queue.
 // Ease the last few metres into a straight run-out under the finish banner.
 const stretch=85,entry=path[L-stretch],finish=path[L];
 for(let i=queue?L:L-stretch;i<L;i++){
   const u=(i-L+stretch)/stretch,t=clamp(2*u,0,1),k=t*t*(3-2*t);
   path[i]=entry.map((a,j)=>lerp(path[i][j],lerp(a,finish[j],u),k));
 }
 const frames=[];
 for(let i=0;i<=L;i++){
   let a=path[max(0,i-10)],b=path[min(L,i+10)];
   frames.push(atan2(b[0]-a[0],b[1]-a[1]));
 }
 function bearing(s){
   const f=clamp(s,0,L),i=min(L-1,floor(f));return frames[i]+(f-i)*angleDiff(frames[i+1],frames[i]);
 }
 function xy(x,s){
   const f=clamp(s,0,L),i=min(L-1,floor(f)),a=path[i],b=path[i+1],angle=bearing(f);
   return [lerp(a[0],b[0],f-i)+x*cos(angle)+(s-f)*sin(angle),
           lerp(a[1],b[1],f-i)-x*sin(angle)+(s-f)*cos(angle)];
 }
 function base(s){
   if(s<0)return heights[0]+s*(heights[20]-heights[0])/20;
   if(s>L)return heights[L]-.03*(s-L);
   const i=min(L-1,floor(s));return lerp(heights[i],heights[i+1],s-i);
 }
 // Short segments and a spatial hash keep projection work local to the ski trail.
 const cell=32,bins=new Map();
 const key=(x,y)=>x+512*y;
 const pieces=[];
 for(let i=-48;i<L+65;i+=5){
   const [x,y]=xy(0,i),[xx,yy]=xy(0,i+5);
   const dx=xx-x,dy=yy-y,l2=dx*dx+dy*dy;
   const seg={x,y,dx,dy,i,l2};pieces.push(seg);
   for(let a=floor(x/cell)-2;a<=floor(x/cell)+2;a++){
    for(let b=floor(y/cell)-2;b<=floor(y/cell)+2;b++){
     const hash=key(a,b);
     if(!bins.has(hash))bins.set(hash,[]);
     bins.get(hash).push(seg);
    }
   }
 }
 function nearest(x,y){
   const list=bins.get(key(floor(x/cell),floor(y/cell)));
   if(!list)return null;
   let best=Infinity,side=1,s=0;
   for(const a of list){
     const u=x-a.x,v=y-a.y;
     const t=clamp((u*a.dx+v*a.dy)/a.l2,0,1);
     const d=(u-t*a.dx)**2+(v-t*a.dy)**2;
     if(d<best){best=d;s=a.i+5*t;side=(u*a.dy-v*a.dx)>0?1:-1}
   }
   return [Math.sqrt(best)*side,s];
 }
 return {xy,bearing,base,nearest,pts,pieces,length:L};
}
