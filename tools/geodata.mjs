import proj4 from 'proj4';
import {readFileSync as read} from 'node:fs';
const get=file=>JSON.parse(read('.check/'+file+'.json'));
const meta=get('dem'),geoid=get('geoid'),map=get('local-map');
export const ways=map.elements.filter(o=>o.type==='way');
const nodes=new Map(map.elements.filter(o=>o.type==='node').map(n=>[n.id,[n.lon,n.lat]]));
const raster=new Float32Array(read('.check/dem.raw').buffer);
const projection=proj4('WGS84',meta.crs);
const utm=proj4('WGS84','+proj=utm +zone=33 +ellps=GRS80 +units=m');
const [e0,n0]=utm.forward([18.13,68.42]);
export const centre=[e0,n0];
export function transform(x,y){
 const [lon,lat]=utm.inverse([e0+x,n0+y]);
 const [px,py]=projection.forward([lon,lat]);
 return [(px-meta.x)/meta.dx,(py-meta.y)/meta.dy,bilinear((lon-geoid.origin[0])/geoid.rx,(lat-geoid.origin[1])/geoid.ry,13,geoid.data)];
}
export {raster,meta};
function bilinear(u,v,w,grid){
 const i=Math.floor(u),j=Math.floor(v),k=i+j*w,a=u-i,b=v-j;
 if(i<0||i>w-2||j<0||k+w+1>=grid.length)return NaN;
 return (grid[k]*(1-a)+grid[k+1]*a)*(1-b)+(grid[k+w]*(1-a)+grid[k+w+1]*a)*b;
}
export function elevation(lon,lat){
 const [x,y]=projection.forward([lon,lat]);
 const correction=bilinear((lon-geoid.origin[0])/geoid.rx,(lat-geoid.origin[1])/geoid.ry,13,geoid.data);
 return bilinear((x-meta.x)/meta.dx,(y-meta.y)/meta.dy,meta.width,raster)-correction;
}
export function height(x,y){return elevation(...utm.inverse([e0+x,n0+y]))}
export function path(id){
 const way=ways.find(e=>e.id===id);
 return way.nodes.map(k=>{
   const [x,y]=utm.forward(nodes.get(k));
   return [x-e0,y-n0];
 });
}
export function line(points){
 let d=[0];
 for(let i=1;i<points.length;i++){
   d.push(d[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
 }
 function at(s){
  const i=d.findIndex(k=>k>=s);
  if(i===-1)return points.at(-1);
  if(i===0)return points[0];
  const t=(s-d[i-1])/(d[i]-d[i-1]);
  return points[i].map((v,j)=>v*t+points[i-1][j]*(1-t));
 }
 return {dist:d.at(-1),at};
}
