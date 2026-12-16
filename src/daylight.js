// Sky visibility around the resort. Each horizon is the steepest angle to
// higher ground on that bearing, sampled over 12 to 432 metres. Measure it
// against the tangent plane so a long straight pitch lights evenly. Store
// shelter and the opposite effect (an open shoulder) separately.
import * as T from 'three';

const size=1024,step=12;
export function skyField(read,n=size,spacing=step){
 const z=new Float32Array(n*n),out=new Uint8ClampedArray(n*n*2);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)z[j*n+i]=read((i-n/2)*spacing,(j-n/2)*spacing);
 const reach=36;
 for(let j=reach;j<n-reach;j++)for(let i=reach;i<n-reach;i++){
   const k=i+j*n,h=z[k];
   let shelter=0,crest=0;
   for(let axis=0;axis<4;axis++){
     const d=axis===0?1:axis===1?n:axis===2?n-1:n+1;
     const unit=(axis<2?1:Math.SQRT1_2)/spacing;
     for(let sign=-1;sign<=1;sign+=2){
       const s=d*sign;
       const tangent=(z[k+s]-z[k-s])*.5;
       const near=z[k+s]-h,mid=(z[k+s*4]-h)/4,far=(z[k+s*12]-h)/12,horizon=(z[k+s*36]-h)/36;
       shelter+=Math.max(0,Math.max(near,mid,far,horizon)-tangent)*unit;
       crest+=Math.max(0,tangent-(near+mid+far+horizon)*.25)*unit;
     }
   }
   out[2*k]=shelter*114;
   out[2*k+1]=crest*143;
 }
 return new Uint8Array(out.buffer);
}

export function skyVisibility(read){
 const tex=new T.DataTexture(skyField(read),size,size,T.RGFormat);
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return tex;
}

// The sky and both terrain passes share a broken sheet of high cloud.
export const cloudGLSL=`
 vec2 cloudPlane(vec3 p,vec3 ray){
   vec2 q=p.xz+ray.xz*((2300.-p.y)/max(.025,ray.y));
   return vec2(dot(q,vec2(.93,.37)),dot(q,vec2(-.37,.93)));
 }
 float cloudLayer(vec2 uv){
   float broad=drift(uv/vec2(1510.,765.));
   float billow=drift(uv/vec2(562.,331.)+broad*.86);
   float fringe=drift(uv/vec2(236.,136.)+billow*.78);
   return .55*broad+.31*billow+.14*fringe;
 }
`;

export const daylightGLSL=`
 ${cloudGLSL}
 uniform sampler2D horizonMap;
 vec2 skyView(vec3 p){
   vec2 xy=p.xz*vec2(1.,-1.);
   float rim=max(abs(xy.x),abs(xy.y));
   return texture2D(horizonMap,xy/${size*step}.+.5+.5/${size}.).rg*(1.-smoothstep(4750.,5660.,rim));
 }
 float cloudShadow(vec3 p){
   if(climate>1.)return 0.;
   float cover=cloudLayer(cloudPlane(p,sunlight));
   return smoothstep(.47,.78,cover)*(climate==0.?.72:.45);
 }
 vec3 skyFill(vec2 sky){
   return (1.-vec3(.55,.48,.38)*sky.x)*(1.+.27*sky.y);
 }
`;
