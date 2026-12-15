// The eastern skyline seen from Nordalsfjäll. Same origin, height correction
// and ArcticDEM release as export-valley.mjs. Only fetch the required window.
import {fromUrl,fromArrayBuffer} from 'geotiff';
import proj4 from 'proj4';
import {writeFileSync} from 'node:fs';

const origin=[628427.0638046312,7592954.810193707];
const utm=proj4('WGS84','+proj=utm +zone=33 +ellps=GRS80 +units=m');
const polar=proj4('WGS84','+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m');
const world=(x,y)=>utm.inverse([origin[0]+x,origin[1]+y]);
const corners=[2048,5120].flatMap(x=>[-4096,0].map(y=>world(x,y)));
async function sample(tile,transform){
 const [ox,oy]=tile.getOrigin(),[dx,dy]=tile.getResolution();
 const px=ll=>{
   const [x,y]=transform(ll);
   return [(x-ox)/dx-.5,(y-oy)/dy-.5];
 };
 const cs=corners.map(px),xs=cs.map(p=>p[0]),ys=cs.map(p=>p[1]);
 const left=Math.floor(Math.min(...xs))-3,top=Math.floor(Math.min(...ys))-3;
 const right=Math.ceil(Math.max(...xs))+3,bottom=Math.ceil(Math.max(...ys))+3;
 const w=right-left;
 console.log('Reading window',left,top,right,bottom);
 const z=await tile.readRasters({window:[left,top,right,bottom],interleave:true});
 return ll=>{
   const [x,y]=px(ll),i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,k=i-left+w*(j-top);
   return (1-b)*((1-a)*z[k]+a*z[k+1])+b*((1-a)*z[k+w]+a*z[k+w+1]);
 };
}
const file='https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/2m/30_62/30_62_1_1_2m_v4.1_dem.tif';
const correction=await fetch('https://cdn.proj.org/se_lantmateriet_SWEN17_RH2000.tif');
if(!correction.ok)throw Error('Missing geoid correction');
const geoid=await sample(await (await fromArrayBuffer(await correction.arrayBuffer())).getImage(),v=>v);
const height=await sample(await (await fromUrl(file,{allowFullFile:false,blockSize:262144})).getImage(),v=>polar.forward(v));
// Four-metre samples, so that the normals retain detail between the 8 m mesh vertices.
const width=769,rows=1025,buffer=Buffer.alloc(width*rows*2);
let lo=Infinity,hi=0;
for(let j=0;j<rows;j++)for(let i=0;i<width;i++){
 const ll=world(2048+4*i,-4096+4*j),h=height(ll)-geoid(ll);
 if(!(h>200&&h<2200))throw Error('Invalid DEM sample '+[i,j,h]);
 lo=Math.min(lo,h);hi=Math.max(hi,h);
 buffer.writeInt16LE(Math.round(h*10),2*(i+j*width));
}
console.log('Eastern skyline in metres',lo,hi);
writeFileSync('assets/east.bin',buffer);
