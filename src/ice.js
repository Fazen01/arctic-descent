// The same, stationary ice sheet is visible from a summit and from the bank.
// The shoreline comes from WorldCover. Snow drifts and fractures are illustrative.
import * as T from 'three';

const {min,max,round,hypot,sin,cos}=Math;
export function coastDistance(land,n=1001){
 // Distance inland from the ice edge in approximate 9 m map pixels.
 const field=Uint8Array.from(land,v=>v===80?255:0);
 for(let dir of [1,-1]){
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     const k=dir>0?j*n+i:field.length-1-j*n-i;
     if(field[k])field[k]=!i||!j?0:min(field[k],field[k-dir]+9,field[k-dir*n]+9,
       field[k-dir*(n+1)]+13,i===n-1?255:field[k-dir*(n-1)]+13);
   }
 }
 return field;
}

// Two-metre texels over the broad lake basin. A line is light along its
// snow-packed lip with a narrower blue seam at its centre. Generate on
// load to avoid evaluating a distance to every fracture on every frame.
export function fractureField(){
 const width=1536,height=896,field=new Uint8Array(width*height*2);
 let seed=90331;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function fault(x,y,angle,length,gain){
   for(let d=0;d<length;){
     const span=min(length-d,8+round(random()*18));
     angle+=(random()-.5)*.49;
     const dx=cos(angle),dy=sin(angle);
     for(let i=0;i<=span;i++){
       const a=x+i*dx,b=y+i*dy,k0=round(a),j0=round(b);
       const weight=gain*min(1,(length-d-i)/17,(d+i)/8);
       for(let j=j0-2;j<=j0+2;j++)for(let k=k0-2;k<=k0+2;k++){
         if(j<0||j>=height||k<0||k>=width)continue;
         const r=hypot(k-a,j-b),index=2*(j*width+k);
         field[index]=max(field[index],255*weight*max(0,1-r*.45));
         field[index+1]=max(field[index+1],255*weight*max(0,1-r));
       }
     }
     x+=dx*span;y+=dy*span;d+=span;
     if(gain>.6&&random()<.18)fault(x,y,angle+(random()<.5?1:-1)*1.13,26+random()*54,.49);
   }
 }
 for(let i=0;i<95;i++)fault(random()*width,random()*height,random()*6.283,65+random()*185,.54+.46*random());
 return {field,width,height};
}

export function iceMaps(land,noise){
 const {field,width,height}=fractureField();
 const fractures=new T.DataTexture(field,width,height,T.RGFormat);
 const coast=new T.DataTexture(coastDistance(land),1001,1001,T.RedFormat);
 for(const tex of [coast,fractures]){
   tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=8;tex.generateMipmaps=true;tex.needsUpdate=true;
 }
 return {iceCoast:{value:coast},iceFractures:{value:fractures},iceNoise:{value:noise}};
}

export const driftGLSL=`
 uniform sampler2D iceNoise;
 float drift(vec2 p){
   vec2 cell=floor(p),f=fract(p);
   return texture2D(iceNoise,(cell+f*f*(3.-2.*f)+.5)/256.,-1.6).r;
 }
`;

export const iceGLSL=`
 ${driftGLSL}
 uniform sampler2D iceCoast,iceFractures;
 uniform vec3 sunlight;
 uniform float climate;
 vec3 frozenLake(vec3 ground,vec3 p,float shade){
   vec2 xy=vec2(p.x,-p.z);
   float shore=255.*texture2D(iceCoast,xy/9009.+.5).r;
   if(shore<.2)return ground;
   vec2 basin=(xy-vec2(-768.,704.))/vec2(3072.,1792.);
   float local=(1.-smoothstep(2.,6.,abs(p.y-460.5)));
   // Snow gathers against the banks and over the shallow shelves. Mask
   // raised banks missed by the coarser land-cover raster at the village.
   if(basin.x>0.&&basin.x<1.&&basin.y>0.&&basin.y<1.&&p.y<468.)shore*=1.-smoothstep(1.2,3.3,abs(p.y-460.5));
   vec2 w=mat2(.895,.446,-.446,.895)*xy;
   float broad=drift(w/218.+7.4);
   float flow=drift(w/106.+broad*.8);
   vec2 twisted=w+vec2(flow*33.,broad*43.+flow*21.);
   float crustIce=drift(twisted/vec2(67.,44.));
   float streak=drift(twisted/vec2(27.,13.)+crustIce*.86);
   float flake=drift(twisted/vec2(9.,5.7)+streak*.33);
   float flecks=drift(xy/3.6+flake*.8);
   float dust=texture2D(iceNoise,xy/385.,-.5).r;
   float margin=1.-smoothstep(6.,72.,shore);
   float load=.33*broad+.19*flow+.18*crustIce+.16*streak+.09*flake+.05*flecks;
   float frost=smoothstep(.362,.534,load+.115*margin+.053*(dust-.5));
   vec3 look=normalize(p-cameraPosition);
   float sheen=pow(max(0.,dot(reflect(look,vec3(0.,1.,0.)),sunlight)),82.);
   float horizon=pow(1.-clamp(abs(look.y),0.,1.),5.);
   vec3 clearIce=mix(vec3(.136,.274,.388),vec3(.405,.582,.70),.12+flow*.49+.2*horizon+.21*streak);
   vec3 sheet=mix(clearIce,vec3(.65,.766,.865),frost*.93);
   sheet=mix(sheet,vec3(.11,.209,.312),.43*exp(-abs(shore-10.-6.*streak)*.089));
   sheet*=.927+.075*crustIce+.054*streak+.086*(flake-.5)+.083*(flecks-.5)+.085*(dust-.5);
   vec2 cracks=texture2D(iceFractures,basin,-.74).rg*local*(1.-.32*frost);
   float lip=texture2D(iceFractures,basin+vec2(.00039,.00135),-.74).r*local;
   sheet+=vec3(.54,.51,.51)*cracks.x-vec3(.41,.44,.49)*cracks.y-vec3(.23,.24,.25)*lip;
   if(climate==1.)sheet*=mix(vec3(.82,.93,1.),vec3(.921,.888,.883),frost);
   sheet+=sheen*(1.-frost)*vec3(.21,.17,.1);
   sheet*=1.-shade*vec3(.59,.48,.29);
   #ifdef CLOSE_SNOW
   if(climate==3.)sheet*=vec3(.067,.142,.312);
   #endif
   return mix(ground,sheet,smoothstep(.3,10.+4.*crustIce,shore));
 }`;
