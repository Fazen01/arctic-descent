// Regional mountains and land cover outside the race surface.
// Fetch only the public COG windows intersecting this landscape.
import {fromUrl, fromArrayBuffer} from 'geotiff';
import {writeFileSync as write} from 'node:fs';
import proj4 from 'proj4';

const origin=[628427.0638046312,7592954.810193707];
const utm=proj4('WGS84','+proj=utm +zone=33 +ellps=GRS80 +units=m');
const polar=proj4('WGS84','+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m');
const wgs=(x,y)=>utm.inverse([origin[0]+x,origin[1]+y]);
const [cx,cy]=polar.forward(wgs(0,0));
async function remote(url){
 const tif=await fromUrl(url,{allowFullFile:false,blockSize:262144});return tif.getImage();
}
async function windowed(tile,bounds,nearest=false){
 const [x,y]=tile.getOrigin(),[dx,dy]=tile.getResolution();
 const u=Math.max(0,Math.floor((bounds[0]-x)/dx)-2),v=Math.max(0,Math.floor((bounds[3]-y)/dy)-2);
 const r=Math.min(tile.getWidth(),Math.ceil((bounds[2]-x)/dx)+2),b=Math.min(tile.getHeight(),Math.ceil((bounds[1]-y)/dy)+2);
 const width=r-u;
 console.log('Reading',u,v,r,b);
 const values=await tile.readRasters({window:[u,v,r,b],interleave:true});
 return (X,Y)=>{
   const px=(X-x)/dx-u-.5,py=(Y-y)/dy-v-.5;
   if(nearest)return values[Math.floor(py+.5)*width+Math.floor(px+.5)];
   const i=Math.floor(px),j=Math.floor(py),tx=px-i,ty=py-j;
   if(i<0||i+1>=width||j<0||j+1>=b-v)return NaN;
   const k=j*width+i;
   return (1-ty)*(values[k]*(1-tx)+values[k+1]*tx)+ty*(values[k+width]*(1-tx)+values[k+width+1]*tx);
 };
}
const cover=await remote('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N66E018_Map.tif');
const land=await windowed(cover,[18.005,68.375,18.251,68.464],true);
const types=Buffer.alloc(1001*1001),counts={};
for(let j=0;j<=1000;j++)for(let i=0;i<=1000;i++){
 const val=land(...wgs(i*9-4500,j*9-4500));
 types[i+1001*j]=val;counts[val]=(counts[val]||0)+1;
}
console.log('ESA 2021',counts);write('assets/land.bin',types);
const correction=await (await fromArrayBuffer(await (await fetch('https://cdn.proj.org/se_lantmateriet_SWEN17_RH2000.tif')).arrayBuffer())).getImage();
const undulation=await windowed(correction,[17.3,68.14,18.96,68.72]);
const lookup=[];
for(let id of ['30_62','30_61']){
 const url='https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/32m/'+id+'/'+id+'_32m_v4.1_dem.tif';
 lookup.push(await windowed(await remote(url),[cx-26200,cy-26200,cx+26200,cy+26200]));
}
const range=335,step=i=>Math.sign(i)*(Math.min(160,Math.abs(i))*32+Math.max(0,Math.abs(i)-160)*112);
const result=Buffer.alloc((2*range+1)**2*2);
let misses=0,min=Infinity,max=0;
for(let j=-range;j<=range;j++)for(let i=-range;i<=range;i++){
 const x=step(i),y=step(j),radius=Math.hypot(x,y),k=Math.min(1,24800/radius);
 const coords=wgs(x*k,y*k);
 const [u,v]=polar.forward(coords);
 let h=lookup[0](u,v);
 if(!Number.isFinite(h))h=lookup[1](u,v);
 h-=undulation(...coords);
 if(!Number.isFinite(h)||h< -50){misses++;h=0}
 min=Math.min(min,h);max=Math.max(max,h);
 result.writeInt16LE(Math.round(h*4),((j+range)*(2*range+1)+(i+range))*2);
}
console.log('Regional DEM min, max and missing',min,max,misses);
if(misses>100)throw Error('Missing regional heights');
write('assets/region.bin',result);
