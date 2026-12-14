// Fetch the relevant window of one Cloud Optimized GeoTIFF via byte ranges.
import {fromUrl, fromArrayBuffer} from 'geotiff';
import {writeFileSync as write, mkdirSync} from 'node:fs';
import proj4 from 'proj4';
mkdirSync('.check',{recursive:true});
const DEM='https://pgc-opendata-dems.s3.us-west-2.amazonaws.com/arcticdem/mosaics/v4.1/2m/30_62/30_62_1_1_2m_v4.1_dem.tif';
const geoid='https://cdn.proj.org/se_lantmateriet_SWEN17_RH2000.tif';
const crs='+proj=stere +lat_0=90 +lat_ts=70 +lon_0=-45 +datum=WGS84 +units=m';
const [x,y]=proj4(crs,[18.13,68.42]);
const res=await fetch(geoid);
if(!res.ok)throw Error(res.status);
const grid=await (await fromArrayBuffer(await res.arrayBuffer())).getImage();
const [gx,gy]=grid.getOrigin(),[rx,ry]=grid.getResolution();
const xg=Math.floor((18.13-gx)/rx),yg=Math.floor((68.42-gy)/ry);
const uv=await grid.readRasters({window:[xg-6,yg-8,xg+7,yg+9],interleave:true});
console.log('Geoid',gx,gy,rx,ry,uv[8*13+6]);
write('.check/geoid.json',JSON.stringify({origin:[gx+(xg-6)*rx,gy+(yg-8)*ry],rx,ry,data:Array.from(uv)}));
const tif=await fromUrl(DEM,{allowFullFile:false,blockSize:262144});
const tile=await tif.getImage();
const [ox,oy]=tile.getOrigin(),[dx,dy]=tile.getResolution();
// 3400 px (6.8 km) centred on the origin reaches about 600 m past the Nordalsfjäll summit.
// The window stays on the tile's own pixel grid and is shifted, never resampled, to stay inside the tile.
const width=3400,inside=(v,size)=>Math.max(0,Math.min(size-width,v));
const X=inside(Math.round((x-ox)/dx)-width/2,tile.getWidth()),Y=inside(Math.round((y-oy)/dy)-width/2,tile.getHeight());
console.log('Tile',ox,oy,dx,dy,'size',tile.getWidth(),tile.getHeight(),'requested window',X,Y,width);
const values=await tile.readRasters({window:[X,Y,X+width,Y+width],interleave:true});
const data=Buffer.from(values.buffer,values.byteOffset,values.byteLength);
write('.check/dem.raw',data);write('.check/dem.json',JSON.stringify({crs,x:ox+dx*(X+.5),y:oy+dy*(Y+.5),dx,dy,width}));
console.log('Local DEM',data.length,values[(width/2)*width+width/2]);
