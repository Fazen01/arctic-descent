import * as T from 'three';
import cover from '../assets/land.bin';
import regional from '../assets/region.bin';
import {elevation,edgeDistance} from './earth.js';
import {clamp,ease,mix,seeded} from './ski.js';
import {distantValley} from './valley.js';
import {occlusionGLSL,sunPosition} from './sun.js';
import {settlementGLSL} from './access.js';
import {iceMaps,iceGLSL} from './ice.js';

const {floor,round,abs,min,max,hypot}=Math;
export function landClass(x,y){
 if(abs(x)>4500||abs(y)>4500)return 0;
 return cover[round(y/9+500)*1001+round(x/9+500)];
}

const region=new DataView(regional.buffer,regional.byteOffset,regional.byteLength);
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
varying vec3 worldPos;
varying vec3 worldNorm;
varying vec3 climateMask;
uniform sampler2D randomField;
uniform float under;
float noise(vec2 p){return texture2D(randomField,p).r;}
void main(){
 float d=distance(worldPos,cameraPosition);
 // The near terrain, drawn afterwards, covers everything this close: no need to shade it twice.
 if(d<under)discard;
 vec3 n=normalize(worldNorm);
 vec3 dir=normalize(worldPos-cameraPosition);
 float air=1.-exp(-d*.000087);
 vec2 p=worldPos.xz+worldPos.y*vec2(.13,.5);
 float high=noise(p*.000155);
 float grain=noise(p*.00085);
 float rough=noise(p*.003);
 float fine=noise(p*.0133);
 float wind=(high-.5)*.11+(grain-.5)*.12+(rough-.5)*.084+(fine-.5)*.07;
 float steep=1.-n.y;
 // Bare rock from about 40 degrees, all rock near 55: the same angles as the near ground (terrain.js).
 float stone=smoothstep(.234,.426,steep+wind+(high-.5)*.12+.071*climateMask.z);
 // Dither the cover boundary at the scale of a stand of mountain birch.
 float scrub=noise(vec2(p.x*.0028,p.y*.0046));
 float canopy=noise(vec2(p.x*.0012,p.y*.0017));
 float stand=climateMask.x+.68*(canopy-.5)+.78*(scrub-.5)+.36*(high-.5);
 float woodland=smoothstep(.08,.86,stand)*smoothstep(0.,.3,climateMask.x);
 float glow=max(0.,dot(dir,sunlight));
 float lambert=dot(n,sunlight);
 float inShade=max(ridgeShade(worldPos),homeShade(worldPos));
 float lit=smoothstep(-.03,.41,lambert+wind)*(1.-inShade*.88);
 vec3 shade=vec3(.079,.193,.372);
 vec3 light=vec3(1.,.945,.84);
 if(climate==1.){shade=vec3(.093,.174,.35);light=vec3(1.,.78,.53);}
 vec3 snow=mix(shade*(.93+.37*n.y),light,lit*(.63+.37*max(0.,lambert)));
 // Wind scours broken dark bands into the lee faces below the snow line.
 float cracks=smoothstep(.24,.76,noise(p*.008+worldPos.y*.036)+.32*(fine-.5));
 vec3 rock=vec3(.034,.051,.095)+lit*vec3(.14,.125,.11);
 vec3 material=mix(snow,rock*(.65+.54*cracks),stone*(.76+.23*cracks));
 material=mix(material,vec3(.023,.055,.095)+lit*.046,woodland*(.23+.19*canopy+.24*scrub));
 material*=.945+wind+.105*grain+.043*(fine-.5);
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
 const N=600,half=N/2,sz=N+1,rows=sz*sz;
 const pos=new Float32Array(rows*3),surface=new Float32Array(rows*3);
 const rnd=seeded(9128);
 const tex=new T.DataTexture(Uint8Array.from({length:256*256},()=>floor(rnd()*256)),256,256,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;
 const sun=new T.Vector3();
 Object.assign(shadows.uniforms,iceMaps(cover,tex),{sunlight:{value:sun},climate:sky.material.uniforms.climate});
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
    uniforms:{randomField:{value:tex},under:{value:0},...shadows.uniforms}});
 const valley=distantValley(scene,material.uniforms,regionalHeight,landClass,shadows);
 function coord(i){
  const u=abs(i-half);
  return Math.sign(i-half)*(min(128,u)*16+clamp(u-128,0,80)*48+max(0,u-208)*200);
 }
 for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
  const x=coord(i),y=coord(j),k=(i+sz*j)*3;
  const z=regionalHeight(x,y),type=landClass(x,y);
  pos[k]=x;pos[k+1]=z;pos[k+2]=-y;
  surface[k]=+(type===10||type===20);
  surface[k+1]=+(type===80);
  surface[k+2]=+(type===60);
 }
 const normals=new Float32Array(rows*3);
 for(let j=0;j<sz;j++)for(let i=0;i<sz;i++){
   const k=(i+sz*j)*3,left=k-(i?3:0),right=k+(i<N?3:0),top=k+(j<N?3*sz:0),bottom=k-(j?3*sz:0);
   normals[k]=(pos[left+1]-pos[right+1])/(pos[right]-pos[left]);
   normals[k+1]=1;
   normals[k+2]=(pos[top+1]-pos[bottom+1])/(pos[bottom+2]-pos[top+2]);
 }
 // The mesh is cut into pieces of 60 by 60 cells, so that whatever lies outside the view is
 // left out piece by piece. (Pieces of 30 were measured: 100 more draw calls for a sixth fewer triangles.)
 const all=[],C=60,W=C+1;
 function indices(step){
  const idx=[];
  for(let a=step;a<=C;a+=step)for(let b=step;b<=C;b+=step){
   const n=a*W+b,r=n-W*step;idx.push(r-step,r,n,r-step,n,n-step);
  }
  return new T.Uint16BufferAttribute(idx,1);
 }
 const hi=indices(1),lo=indices(2);
 for(let j=0;j<N;j+=C)for(let i=0;i<N;i+=C){
   const geo=new T.BufferGeometry();
   for(const [name,data] of [['position',pos],['normal',normals],['surface',surface]]){
    const part=new Float32Array(W*W*3);
    for(let n=0;n<W;n++){
     const start=(i+(j+n)*sz)*3;
     part.set(data.subarray(start,start+W*3),n*W*3);
    }
    geo.setAttribute(name,new T.BufferAttribute(part,3));
   }
   geo.setIndex(hi);all.push({geo,hi,lo});
   shadows.ridges.add(geo);
   scene.add(new T.Mesh(geo,material));
 }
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
