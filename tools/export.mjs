// Run after fetch-height.mjs and obtaining the OSM map extract documented in README.
import {writeFileSync as write} from 'node:fs';
import {ways,path,line,height,transform,raster,meta,centre} from './geodata.mjs';

const round=v=>Math.round(v*100)/100;
const ids=[97207539,1157359320,1157359298,1157359299,1157359317,97207535,1157359297,97207531,1157359295,1157359321];
const lifts=ways.filter(w=>['platter','chair_lift','drag_lift'].includes(w.tags?.aerialway)).map(w=>w.id);
const roads=[425860273];
const rails=[40698556,179888823,179888828,232939887,232939888,232939890,232939896,1431488047,1431488048,1431488049,1431488050,1431488052];
const buildings=[];
for(const w of ways.filter(w=>w.tags?.building)){
 const p=path(w.id).slice(1);
 if(!p.length)continue;
 const x=p.reduce((a,v)=>a+v[0],0)/p.length,y=p.reduce((a,v)=>a+v[1],0)/p.length;
 if(x< -1400||x>1560||y< -1450||y>1220)continue;
 buildings.push([round(x),round(y),round(Math.min(9,Math.max(3,Math.max(...p.map(v=>Math.hypot(x-v[0],y-v[1])))*.75)))]);
}
const geometry={};
for(const id of [...ids,...lifts,...roads,...rails]){
 const pts=path(id);
 geometry[id]=pts.map(p=>p.map(round));
 const l=line(pts);
 console.log(id,Math.round(l.dist),Math.round(height(...l.at(0))),Math.round(height(...l.at(l.dist))));
}
// Compact 2m native grid. Keep 0.1 m precision in the stored samples.
// Apply the height correction at runtime using the same transformation lattice.
// The lattice has a node every 100 m from 2,300 m west and south of the origin to 1,700 m east
// and 1,300 m north, which takes in Nordalsfjäll. src/earth.js assumes the same start (-23,-23) and size.
let minX=1e5,maxX=0,minY=1e5,maxY=0;
const lattice=[];
for(let j=-23;j<=13;j++){
 let row=[];
 for(let i=-23;i<=17;i++){
   const [u,v,g]=transform(i*100,j*100);
   if(!Number.isFinite(g))throw Error('Missing geoid data');
   minX=Math.min(minX,u);minY=Math.min(minY,v);maxX=Math.max(maxX,u);maxY=Math.max(maxY,v);
   row.push([u,v,g].map(n=>Math.round(n*1e4)/1e4));
 }
 lattice.push(row);
}
const ox=Math.max(0,Math.floor(minX)-1),oy=Math.max(0,Math.floor(minY)-1);
const width=Math.min(meta.width-ox,Math.ceil(maxX)-ox+2),heightCount=Math.min(meta.width-oy,Math.ceil(maxY)-oy+2);
const bytes=[];
let invalid=0,previous=0;
for(let j=oy;j<oy+heightCount;j++){
 for(let i=ox;i<ox+width;i++){
   let h=Math.round(10*raster[j*meta.width+i]);
   if(!Number.isFinite(h)||h<1000||h>20000){invalid++;h=previous}
   const diff=h-previous;
   if(diff>=-127&&diff<128)bytes.push(diff+127);
   else bytes.push(255,h&255,h>>8);
   previous=h;
 }
}
console.log('grid',ox,oy,width,heightCount,'invalid',invalid);
if(invalid>1000)throw Error('DEM missing in area');
write('assets/terrain.bin',Buffer.from(bytes));
write('assets/geometry.json',JSON.stringify({geometry,lifts,roads,rails,buildings,centre,lattice,ox,oy,width}));
