// Project roads onto both terrain meshes. A painted road follows the very
// same height samples as the snow even when the mesh changes resolution.
import * as T from 'three';
import access from '../assets/access.json' with {type:'json'};
import {buildings} from './resort.js';
export const streets=access.streets;

const {max,min,hypot,floor,ceil,abs}=Math;
const scale=1.25,width=3072,height=1408,left=-1920,bottom=-160;
export function settlementField(){
 const field=new Uint8Array(width*height*4);
 function stroke(a,b,r,paint){
   const vx=b[0]-a[0],vy=b[1]-a[1],d=vx*vx+vy*vy||1;
   const i0=max(0,floor((min(a[0],b[0])-r-left)/scale)),i1=min(width,ceil((max(a[0],b[0])+r-left)/scale));
   const j0=max(0,floor((min(a[1],b[1])-r-bottom)/scale)),j1=min(height,ceil((max(a[1],b[1])+r-bottom)/scale));
   for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
     const x=left+(i+.5)*scale-a[0],y=bottom+(j+.5)*scale-a[1];
     const t=min(1,max(0,(x*vx+y*vy)/d)),dist=hypot(x-vx*t,y-vy*t);
     if(dist<=r)paint((i+j*width)*4,dist);
   }
 }
 for(const {points,width:w} of streets){
   const r=w*.5;
   for(let j=1;j<points.length;j++)stroke(points[j-1],points[j],r+2,(k,d)=>{
     // R packed surface, G wheel marks, B the windrow left by a plough.
     field[k]=max(field[k],max(0,min(1,r+.55-d))*(w>=7?235:w>=5?164:100));
     field[k+1]=max(field[k+1],max(0,1-abs(d-r*.48))*154);
     field[k+2]=max(field[k+2],max(0,1-abs(d-r-.7)*.81)*173);
   });
 }
 // Ambient shade at the bases of walls, including their recessed corners.
 for(const h of buildings())for(const {a,b} of h.edges)stroke(a,b,5,(k,d)=>{
   field[k+3]=max(field[k+3],255*(1-d/5)**2);
 });
 const tex=new T.DataTexture(field,width,height,T.RGBAFormat);
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.needsUpdate=true;
 return tex;
}

export const settlementGLSL=`
 uniform sampler2D settlement;
 vec3 streetsOnSnow(vec3 snow,vec3 p,float roughness){
   vec2 uv=(vec2(p.x,-p.z)+vec2(1920.,160.))/vec2(3840.,1760.);
   vec4 m=texture2D(settlement,uv);
   float rim=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
   m*=smoothstep(0.,.016,rim);
   vec3 tracks=vec3(.27,.336,.41)*(.88+.21*roughness);
   vec3 tint=mix(vec3(1.),tracks,clamp(m.r+m.g*.24,0.,1.));
   tint+=vec3(.056,.067,.096)*m.b*(1.-m.r);
   return snow*tint*(1.-m.a*vec3(.49,.42,.31));
 }`;
