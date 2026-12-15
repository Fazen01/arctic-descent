import * as T from 'three';
import cover from '../assets/land.bin';
import regional from '../assets/region.bin';
import eastern from '../assets/east.bin';
import snowNormal from '../assets/snow-normal.jpg';
import slabColor from '../assets/rock-color.jpg';
import slabNormal from '../assets/rock-normal.jpg';
import {elevation,edgeDistance} from './earth.js';
import {clamp,ease,mix,seeded} from './ski.js';
import {distantValley} from './valley.js';
import {occlusionGLSL,sunPosition} from './sun.js';
import {settlementGLSL} from './access.js';
import {iceMaps,iceGLSL} from './ice.js';
import {cragsGLSL} from './crags.js';
import {coverWithStands,openWood} from './landscape.js';

const {floor,round,abs,min,max,hypot}=Math;
const wooded=coverWithStands(cover);
export function landClass(x,y){
 if(abs(x)>4500||abs(y)>4500)return 0;
 return wooded[round(y/9+500)*1001+round(x/9+500)];
}

const region=new DataView(regional.buffer,regional.byteOffset,regional.byteLength);
const eastDEM=new DataView(eastern.buffer,eastern.byteOffset,eastern.byteLength);
function eastHeight(x,y){
 return eastDEM.getInt16(2*((x-2048)/4+(y+4096)/4*769),true)*.1;
}
// Bake the slope and the break of slope from every measured pixel, including
// those between the mesh vertices. Left half of the atlas is Nordalsfjäll
// at 2 m, right half the eastern skyline at 4 m. No extra geometry per frame.
function reliefAtlas(){
 const width=1792,height=1024,rgba=new Uint8ClampedArray(width*height*4);
 function bake(start,w,step,x0,y0,read){
   const z=new Float32Array(w*height);
   for(let j=0;j<height;j++)for(let i=0;i<w;i++)z[j*w+i]=read(x0+i*step,y0+j*step);
   for(let j=1;j<height-1;j++)for(let i=1;i<w-1;i++){
     const k=j*w+i,u=4*(start+i+j*width);
     const a=z[k-1],b=z[k+1],c=z[k-w],d=z[k+w],x=(a-b)/(2*step),y=(d-c)/(2*step);
     const gain=127/Math.sqrt(1+x*x+y*y);
     rgba[u]=128+gain*x;rgba[u+1]=128+gain*y;rgba[u+2]=gain;
     rgba[u+3]=128+(4*z[k]-a-b-c-d)*122/step;
   }
 }
 bake(0,1024,2,-2048,-2048,elevation);
 bake(1024,768,4,2048,-4096,eastHeight);
 const texture=new T.DataTexture(new Uint8Array(rgba.buffer),width,height);
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.needsUpdate=true;
 return texture;
}
function regionalHeight(x,y){
 const pixel=d=>335+Math.sign(d)*(min(abs(d),5120)/32+max(0,abs(d)-5120)/112);
 const u=pixel(x),v=pixel(y),i=floor(u),j=floor(v),k=2*(671*j+i);
 const read=id=>region.getInt16(id,true)*.25;
 const z=mix(mix(read(k),read(k+2),u-i),mix(read(k+1342),read(k+1344),u-i),v-j);
 // Inside the detailed elevation data the distant mesh follows it, easing in from its edge.
 const local=edgeDistance(x,y);
 return local<=0?z:mix(z,elevation(x,y),ease(0,125,local));
}

const vertex=`
attribute vec3 surface;
varying vec3 worldPos;
varying vec3 worldNorm;
varying vec3 climateMask;
void main(){
 worldPos=position;worldNorm=normal;climateMask=surface;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragment=`
${occlusionGLSL}
${settlementGLSL}
${iceGLSL}
${cragsGLSL}
varying vec3 worldPos;
varying vec3 worldNorm;
varying vec3 climateMask;
uniform sampler2D randomField,reliefAtlas;
uniform float under;
float noise(vec2 p){return texture2D(randomField,p).r;}
void main(){
 float d=distance(worldPos,cameraPosition);
 // The near terrain, drawn afterwards, covers everything this close: no need to shade it twice.
 if(d<under)discard;
 vec3 n=normalize(worldNorm);
 float lip=climateMask.y;
 bool east=worldPos.x>1024.;
 vec2 meters=worldPos.xz*vec2(1.,-1.);
 vec2 uv=east?(meters+vec2(-2048.,4096.))*.25:(meters+2048.)*.5;
 vec2 margin=min(uv,vec2(east?768.:1024.,1024.)-uv);
 float blend=smoothstep(3.,25.,min(margin.x,margin.y));
 vec4 facet=texture2D(reliefAtlas,(uv+vec2(east?1024.5:.5,.5))/vec2(1792.,1024.),-.35);
 vec3 measured=vec3(facet.r-0.502,facet.b,facet.g-0.502)*2.;
 n=normalize(mix(n,measured,.79*blend));
 lip=mix(lip,2.*facet.a-1.,blend);
 vec3 dir=normalize(worldPos-cameraPosition);
 float air=1.-exp(-d*(.000048+.000033*smoothstep(5000.,18000.,d)));
 vec2 p=worldPos.xz+worldPos.y*vec2(.13,.5);
 float high=noise(p*.000155);
 float grain=noise(p*.00085);
 float rough=noise(p*.003);
 float fine=noise(p*.0133);
 float wind=(high-.5)*.087+(grain-.5)*.06+(rough-.5)*.038+(fine-.5)*.024;
 float steep=1.-n.y;
 vec2 rockFace=bedrock(worldPos,steep+.033*climateMask.z+.092*lip);
 // Dither the cover boundary at the scale of a stand of mountain birch.
 float scrub=noise(vec2(p.x*.0028,p.y*.0046));
 float canopy=noise(vec2(p.x*.0012,p.y*.0017));
 float stand=climateMask.x+.68*(canopy-.5)+.78*(scrub-.5)+.36*(high-.5);
 float woodland=smoothstep(.08,.86,stand)*smoothstep(0.,.3,climateMask.x);
 float glow=max(0.,dot(dir,sunlight));
 float lambert=dot(n,sunlight);
 float inShade=max(ridgeShade(worldPos),homeShade(worldPos));
 float lit=smoothstep(-.03,.41,lambert+wind)*(1.-inShade*.88);
 vec3 shade=vec3(.122,.221,.371);
 vec3 light=vec3(.98,.951,.907);
 if(climate==1.){shade=vec3(.093,.174,.35);light=vec3(1.,.78,.53);}
 vec3 snow=mix(shade*(.84+.43*n.y+.18*lambert),light,lit*(.55+.45*max(0.,lambert)));
 // Cold, fractured rock with a snow lip above the break and a shaded toe.
 vec3 rock=vec3(.013,.023,.042)+lit*vec3(.066,.073,.082)*(.52+.48*max(0.,lambert));
 snow*=1.+.19*lip;
 vec3 material=mix(snow,rock*rockFace.y,rockFace.x);
 material=mix(material,vec3(.023,.055,.095)+lit*.046,woodland*(.23+.19*canopy+.24*scrub));
 material*=.975+wind+.05*grain+.023*(fine-.5);
 material=frozenLake(material,worldPos,inShade);
 material=streetsOnSnow(material,worldPos,fine);
 vec3 horizon=mix(vec3(.39,.605,.83),vec3(.84,.80,.69),pow(glow,13.));
 if(climate==1.)horizon=mix(vec3(.49,.54,.73),vec3(.95,.67,.42),pow(glow,8.));
 vec3 color=mix(material,horizon,air);
 color+=pow(glow,36.)*vec3(.064,.039,.014);
 if(climate==2.)color=mix(color,vec3(.45,.55,.69),1.-exp(-d*.0034));
 if(climate==3.)color*=vec3(.067,.142,.312);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`;

// Far field rendered with a separate depth range to keep edge and ski detail
// stable centimetres from the chase camera while seeing peaks 25 km away.
export function makeRange(sky,shadows){
 const scene=new T.Scene(),cam=new T.PerspectiveCamera();
 scene.add(sky);
 const N=704,half=N/2,sz=N+1,rows=sz*sz;
 const pos=new Float32Array(rows*3),surface=new Float32Array(rows*3);
 const rnd=seeded(9128);
 const tex=new T.DataTexture(Uint8Array.from({length:256*256},()=>floor(rnd()*256)),256,256,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
 const sun=new T.Vector3();
 // Poly Haven Snow 02 and Rock 3, CC0. Keep data maps in linear space.
 for(const [name,url] of Object.entries({snowNormal,slabColor,slabNormal})){
   const map=new T.TextureLoader().load(url);
   map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
   shadows.uniforms[name]={value:map};
 }
 Object.assign(shadows.uniforms,iceMaps(cover,tex),{sunlight:{value:sun},climate:sky.material.uniforms.climate});
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:{randomField:{value:tex},reliefAtlas:{value:reliefAtlas()},under:{value:0},...shadows.uniforms}});
 const valley=distantValley(scene,material.uniforms,regionalHeight,landClass,shadows);
 function coord(i){
  const u=abs(i-half);
  return Math.sign(i-half)*(min(128,u)*16+clamp(u-128,0,96)*32+clamp(u-224,0,80)*112+max(0,u-304)*220);
 }
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const x=coord(i),y=coord(j),k=(i+sz*j)*3;
  const z=regionalHeight(x,y),type=landClass(x,y);
  pos[k]=x;pos[k+1]=z;pos[k+2]=-y;
  surface[k]=type===openWood?.46:+(type===10);
  surface[k+2]=+(type===60);
 }
 const normals=new Float32Array(rows*3);
 for(let j=0;j<sz;j++)for(let i=0;i<sz;i++){
   const k=(i+sz*j)*3,left=k-(i?3:0),right=k+(i<N?3:0),top=k+(j<N?3*sz:0),bottom=k-(j?3*sz:0);
   normals[k]=(pos[left+1]-pos[right+1])/(pos[right]-pos[left]);
   normals[k+1]=1;
   normals[k+2]=(pos[top+1]-pos[bottom+1])/(pos[bottom+2]-pos[top+2]);
   surface[k+1]=clamp((4*pos[k+1]-pos[left+1]-pos[right+1]-pos[top+1]-pos[bottom+1])*.05,-1,1);
 }
 // Refine two blocks only: Nordalsfjäll and the eastern massif. The regular
 // grid steps at 16/32 m within 5 km, then follows the 112 m regional samples.
 const all=[],C=32,W=C+1;
 function indices(step,C){
  const W=C+1;
  const idx=[];
  for(let a=step;a<=C;a+=step)for(let b=step;b<=C;b+=step){
   const n=a*W+b,r=n-W*step;
   if(step===2&&(a===2||b===2||a===C||b===C)){
     // Keep every sample on the perimeter shared with a finer patch.
     const centre=r+W-1,ring=[r-2];
     if(a===2)ring.push(r-1);
     ring.push(r);if(b===C)ring.push(r+W);
     ring.push(n);if(a===C)ring.push(n-1);
     ring.push(n-2);if(b===2)ring.push(r+W-2);
     for(let i=0;i<ring.length;i++)idx.push(centre,ring[i],ring[(i+1)%ring.length]);
   }else idx.push(r-step,r,n,r-step,n,n-step);
  }
  return new T.Uint16BufferAttribute(idx,1);
 }
 const hi=indices(1,C),lo=indices(2,C);
 function add(geo,hi,lo){
   geo.setIndex(hi);all.push({geo,hi,lo});
   shadows.ridges.add(geo);
   scene.add(new T.Mesh(geo,material));
 }
 for(let j=0;j<N;j+=C)for(let i=0;i<N;i+=C){
   const x=coord(i),y=coord(j);
   if(x>=-2048&&x<0&&y>=-2048&&y<0||x>=2048&&x<5120&&y>=-4096&&y<0)continue;
   const geo=new T.BufferGeometry();
   for(const [name,data] of [['position',pos],['normal',normals],['surface',surface]]){
    const part=new Float32Array(W*W*3);
    for(let n=0;n<W;n++){
     const start=(i+(j+n)*sz)*3;
     part.set(data.subarray(start,start+W*3),n*W*3);
    }
    geo.setAttribute(name,new T.BufferAttribute(part,3));
   }
   add(geo,hi,lo);
 }
 // Keep the outside edges on the regional triangles, including their
 // coarser performance setting, so a change of resolution never opens a slit.
 function detail(x0,y0,x1,y1,height){
   const step=8,B=64,high=indices(1,B),low=indices(2,B);
   function sample(x,y){
     const edge=min(x-x0,x1-x,y-y0,-y);
     if(edge>=64)return height(x,y);
     const u=x>=2048?32:16,v=y< -2048?32:16;
     const a=floor(x/u)*u,b=floor(y/v)*v;
     const z=mix(mix(regionalHeight(a,b),regionalHeight(a+u,b),(x-a)/u),
       mix(regionalHeight(a,b+v),regionalHeight(a+u,b+v),(x-a)/u),(y-b)/v);
     return edge<=0?z:mix(z,height(x,y),ease(0,64,edge));
   }
   for(let b=y0;b<y1;b+=step*B)for(let a=x0;a<x1;a+=step*B){
     const geo=new T.BufferGeometry(),size=(B+1)**2*3;
     const points=new Float32Array(size),norms=new Float32Array(size),mask=new Float32Array(size);
     for(let j=0;j<=B;j++)for(let i=0;i<=B;i++){
       const x=a+i*step,y=b+j*step,k=3*(i+j*(B+1)),z=sample(x,y),type=landClass(x,y);
       const l=sample(x-4,y),r=sample(x+4,y),d=sample(x,y-4),u=sample(x,y+4);
       points[k]=x;points[k+1]=z;points[k+2]=-y;
       norms[k]=(l-r)/8;norms[k+1]=1;norms[k+2]=(u-d)/8;
       mask[k]=type===openWood?.46:+(type===10);
       mask[k+1]=clamp((4*z-l-r-d-u)*.27,-1,1);
       mask[k+2]=+(type===60);
     }
     for(const [name,data] of [['position',points],['normal',norms],['surface',mask]])geo.setAttribute(name,new T.BufferAttribute(data,3));
     add(geo,high,low);
   }
 }
 detail(-2048,-2048,0,0,elevation);
 detail(2048,-4096,5120,0,eastHeight);
 let previous=false;
 // covered is the distance from the camera within which the near terrain hides this mesh completely.
 return function draw(renderer,camera,orientation,climate,eco,covered=0){
  if(eco!==previous){for(const obj of all)obj.geo.setIndex(eco?obj.lo:obj.hi);previous=eco}
  material.uniforms.under.value=covered;
  valley(renderer);
  cam.position.copy(camera.position);cam.quaternion.copy(camera.quaternion);
  cam.fov=camera.fov;cam.aspect=camera.aspect;cam.near=52;cam.far=42000;cam.updateProjectionMatrix();
  sunPosition(orientation,climate,sun);
  shadows.update(renderer,sun,climate);
  renderer.autoClear=false;renderer.clear();renderer.render(scene,cam);renderer.clearDepth();
 };
}
