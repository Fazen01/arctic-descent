import geo from '../assets/geometry.json' with {type:'json'};

const {geometry,lifts,lattice,ox,oy,width}=geo;
const {floor,round,min,max,hypot,sin,cos,atan2}=Math;
const clamp=(v,lo,hi)=>max(lo,min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
let heights;
export function loadTerrain(data){
 if(heights)return;
 heights=new Uint16Array(data.length);
 let value=0,k=0;
 for(let i=0;i<data.length;i++){
   const code=data[i];
   value=code===255?data[++i]+256*data[++i]:value+code-127;
   heights[k++]=value;
 }
}
export function elevation(east,north){
 // Local SWEREF 99 TM -> ArcticDEM fractional pixel and geoid separation.
 // The 100 m lattice runs from 2,300 m west and south of the origin to 1,700 m east and
 // 1,300 m north (41 x 37 nodes, written by tools/export.mjs). Points outside read the edge.
 const gx=clamp(23+east*.01,0,39.99999),gy=clamp(23+north*.01,0,35.99999);
 const col=floor(gx),row=floor(gy),u=gx-col,v=gy-row;
 const a=lattice[row][col],b=lattice[row][col+1],c=lattice[row+1][col],d=lattice[row+1][col+1];
 const interp=i=>lerp(lerp(a[i],b[i],u),lerp(c[i],d[i],u),v);
 const px=interp(0)-ox,py=interp(1)-oy,ix=floor(px),iy=floor(py),k=iy*width+ix;
 return .1*lerp(lerp(heights[k],heights[k+1],px-ix),lerp(heights[k+width],heights[k+width+1],px-ix),py-iy)-interp(2);
}
export function route(ids){
 const pts=[],dist=[];
 let length=0;
 for(const id of ids)for(const p of geometry[id]){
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
export const village={houses:geo.buildings,lines:[...geo.rails,...geo.roads].map(id=>({...route([id]),rail:geo.rails.includes(id)}))};
export const angleDiff=(a,b)=>atan2(sin(a-b),cos(a-b));

export function survey(trail){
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
 for(let i=0;i<=L;i++){
   // Round bends without treating short OSM digitisation segments as sharp turns.
   let x=0,y=0;
   const span=min(32,i,L-i);
   for(let j=-span;j<=span;j+=2){
    const point=at(i+j);x+=point[0];y+=point[1];
   }
   path.push([x/(span+1),y/(span+1)]);
   heights.push(average(raw,i,min(12,i+2,L-i+2)));
 }
 // Endpoints at lift terminals often contain a U-turn into the queue.
 // Ease the last few metres into a straight run-out under the finish banner.
 const stretch=85,entry=path[L-stretch],finish=path[L];
 for(let i=L-stretch;i<L;i++){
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
