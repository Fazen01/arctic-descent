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
import {daylightGLSL,skyVisibility} from './daylight.js';
import {settlementGLSL} from './access.js';
import {iceMaps,iceGLSL} from './ice.js';
import {cragsGLSL} from './crags.js';
import {basin,skyline,bakeRelief,width,height,columns,rows} from './relief.js';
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
// The rotated edge of the local DEM crosses the south-east corner of
// the basin. Use the same regional transition here and on the mesh.
function reliefAtlas(){
 const rgba=new Uint8ClampedArray(width*height*4);
 bakeRelief(rgba,width,0,basin,regionalHeight);
 bakeRelief(rgba,width,columns(basin),skyline,eastHeight);
 const texture=new T.DataTexture(new Uint8Array(rgba.buffer),width,height);
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.anisotropy=4;
 texture.needsUpdate=true;
 return texture;
}
function regionalHeight(x,y){
 const local=edgeDistance(x,y);
 if(local>=125)return elevation(x,y);
 const pixel=d=>335+Math.sign(d)*(min(abs(d),5120)/32+max(0,abs(d)-5120)/112);
 const u=pixel(x),v=pixel(y),i=floor(u),j=floor(v),k=2*(671*j+i);
 const read=id=>region.getInt16(id,true)*.25;
 const z=mix(mix(read(k),read(k+2),u-i),mix(read(k+1342),read(k+1344),u-i),v-j);
 // Inside the detailed elevation data the distant mesh follows it, easing in from its edge.
 return local<=0?z:mix(z,elevation(x,y),ease(0,125,local));
}

const origin=area=>`vec2(${area.west}.,${area.south}.)`;
const size=area=>`vec2(${columns(area)}.,${rows(area)}.)`;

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
${daylightGLSL}
${cragsGLSL}
varying vec3 worldPos;
varying vec3 worldNorm;
varying vec3 climateMask;
uniform sampler2D randomField,reliefAtlas,snowNormal,slabColor,slabNormal;
uniform float under;
float noise(vec2 p){return texture2D(randomField,p).r;}
void main(){
 float d=distance(worldPos,cameraPosition);
 // The near terrain, drawn afterwards, covers everything this close: no need to shade it twice.
 if(d<under)discard;
 vec3 n=normalize(worldNorm);
 float lip=climateMask.y;
 bool east=worldPos.x>=${skyline.west}.;
 vec2 meters=worldPos.xz*vec2(1.,-1.);
 vec2 uv=east?(meters-${origin(skyline)})/${skyline.step}.:(meters-${origin(basin)})/${basin.step}.;
 vec2 margin=min(uv,(east?${size(skyline)}:${size(basin)})-uv);
 float blend=smoothstep(7.,32.,min(margin.x,margin.y));
 vec4 facet=texture2D(reliefAtlas,(uv+vec2(east?${columns(basin)}.5:.5,.5))/vec2(${width}.,${height}.),-.4);
 vec2 slopes=(facet.rg*255.-128.)/127.;
 vec3 measured=vec3(slopes.x,sqrt(max(.001,1.-dot(slopes,slopes))),slopes.y);
 n=normalize(mix(n,measured,.91*blend));
 float flank=mix(lip,(facet.b*255.-128.)/132.,blend);
 lip=mix(lip,(facet.a*255.-128.)/128.,blend);
 vec3 dir=normalize(worldPos-cameraPosition);
 float valley=1.-smoothstep(450.,1150.,worldPos.y);
 float air=1.-exp(-d*(.000034+.000041*valley+.000067*smoothstep(3400.,17000.,d)));
 vec2 p=worldPos.xz+worldPos.y*vec2(.13,.5);
 float high=noise(p*.000155);
 float grain=noise(p*.00085);
 float rough=noise(p*.003);
 float fine=noise(p*.0133);
 float wind=((high-.5)*.05+(grain-.5)*.032+(rough-.5)*.028+(fine-.5)*.026)*(1.-.56*blend);
 float steep=1.-n.y;
 float breakaway=smoothstep(.04,.40,steep+.11*flank+.15*lip);
 // Broken slabs follow height across slopes. The snow above them is
 // drawn out by wind, with a smoother surface in sheltered depressions.
 vec2 strata=vec2(dot(worldPos.xz,vec2(.81,.59)),worldPos.y+.08*worldPos.x-.12*worldPos.z);
 strata+=vec2(10.*high+2.7*grain,4.*grain+.5*rough);
 vec2 ledgeUV=strata*vec2(.005,.009);
 vec2 crack=texture2D(slabNormal,ledgeUV,-.45).rg*2.-1.;
 float stone=texture2D(slabColor,ledgeUV,-.45).g;
 float fractured=clamp(breakaway+.43*max(0.,flank)+.6*max(0.,lip),0.,1.);
 // Jointed rock is most visible at a break in slope. Keep snow on
 // rounded benches and break up the flanks of the harder bands.
 float shoulder=smoothstep(.12,.56,flank+.31*lip)*smoothstep(.025,.109,steep);
 // A smooth, steep snow face still holds a continuous apron. Prefer
 // measured rolls and rims to isolated holes in the middle of the apron.
 float apron=smoothstep(.058,.17,steep)*(1.-smoothstep(.19,.35,steep))
            *(1.-smoothstep(.04,.31,flank+.46*lip));
 float exposure=steep+.051*climateMask.z+.068*lip+
                blend*(.082*breakaway+.118*shoulder+.061*flank-.091*apron+
                       fractured*(.29*(stone-.43)+.19*crack.y));
 vec2 rockFace=bedrock(worldPos,exposure);
 vec2 flow=mat2(.932,-.362,.362,.932)*worldPos.xz;
 vec2 driftUV=(flow+vec2(3.*grain,1.4*high+grain)+worldPos.y*vec2(.25,-.32))*vec2(.0038,.0068);
 vec2 driftSlope=texture2D(snowNormal,driftUV,-.65).rg*2.-1.;
 vec2 ripple=texture2D(snowNormal,vec2(.006,.014)*strata.yx,-.4).rg*2.-1.;
 vec2 crust=(driftSlope*.29+ripple*.18)*(.42+.51*fractured+.17*high);
 vec2 outcrop=crack*fractured*(.20+rockFace.x*.55);
 vec3 windNormal=normalize(n+vec3(crust.x+outcrop.x,0.,crust.y+outcrop.y));
 // Dither the cover boundary at the scale of a stand of mountain birch.
 float scrub=noise(vec2(p.x*.0028,p.y*.0046));
 float canopy=noise(vec2(p.x*.0012,p.y*.0017));
 float stand=climateMask.x+.68*(canopy-.5)+.78*(scrub-.5)+.36*(high-.5);
 float woodland=smoothstep(.08,.86,stand)*smoothstep(0.,.3,climateMask.x);
 float glow=max(0.,dot(dir,sunlight));
 float lambert=dot(windNormal,sunlight);
 vec2 sky=skyView(worldPos);
 float terrainShadow=max(ridgeShade(worldPos),homeShade(worldPos));
 float inShade=1.-(1.-terrainShadow)*(1.-cloudShadow(worldPos));
 float beam=max(0.,lambert+wind)*(1.-inShade);
 float lit=smoothstep(.0,.48,beam);
 // Cold diffuse skylight and a low, warmer sun. Let pitch affect the
 // whole sunlit slope, even beyond the bright edge of a cast shadow.
 vec3 shade=vec3(.134,.216,.373);
 vec3 light=vec3(1.59,1.37,1.05);
 if(climate==1.){shade=vec3(.124,.178,.331);light=vec3(2.07,1.42,.84);}
 if(climate>1.){shade=vec3(.24,.34,.51);light=vec3(.86,.87,.82);}
 float bounce=dot(windNormal,vec3(-.44,.85,-.29));
 vec3 snow=shade*skyFill(sky)*(.36+.34*n.y+.49*bounce+.21*lambert-.1*terrainShadow)+light*beam;
 // Cold, fractured rock with a snow lip above the break and a shaded toe.
 vec3 rock=vec3(.012,.019,.032)+lit*vec3(.081,.088,.101)*(.36+.64*max(0.,lambert));
 rock*=clamp(.08+2.18*stone+.80*crack.x+.46*crack.y,.22,2.35);
 // Blue skylight falls off in concavities. Snow catches on the lip
 // above the rock, so a ledge can still read on the shaded side.
 snow*=1.+.17*lip+.08*flank;
 snow*=1.-vec3(.25,.21,.15)*smoothstep(.0,.56,-flank-.36*lip)*blend;
 snow*=1.+dot(crust+outcrop,vec2(.31,.44))+.16*lip;
 snow*=1.-vec3(.30,.26,.20)*smoothstep(.125,.37,exposure)*smoothstep(-.24,.31,-crack.y);
 // Leave room for specular snow highlights even on sun-facing ledges.
 float excess=max(0.,max(snow.r,max(snow.g,snow.b))-.63);
 snow*=1.-excess*excess/((.63+excess)*(.45+excess));
 vec3 material=mix(snow,rock*rockFace.y,rockFace.x);
 material=mix(material,vec3(.023,.043,.071)+lit*.054,woodland*(.28+.24*canopy+.31*scrub));
 material*=.975+wind+.05*grain+.023*(fine-.5);
 material=frozenLake(material,worldPos,inShade);
 material=streetsOnSnow(material,worldPos,fine);
 vec3 horizon=mix(vec3(.245,.428,.706),vec3(.83,.805,.765),pow(glow,12.));
 if(climate==1.)horizon=mix(vec3(.49,.54,.73),vec3(.95,.67,.42),pow(glow,8.));
 // Cold air in the shade scatters less direct light into view.
 vec3 color=mix(material,horizon,air*(1.-.33*terrainShadow));
 color+=pow(glow,41.)*vec3(.067,.056,.043)*smoothstep(0.,4200.,d);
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
 shadows.uniforms.horizonMap={value:skyVisibility((x,y)=>
   x>=skyline.west&&x<=skyline.east&&y>=skyline.south&&y<=skyline.north?eastHeight(x,y):regionalHeight(x,y))};
 // Poly Haven Snow 02 and Rock 3, CC0. Keep data maps in linear space.
 for(const [name,url] of Object.entries({snowNormal,slabColor,slabNormal})){
   const map=new T.TextureLoader().load(url);
   map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
   shadows.uniforms[name]={value:map};
 }
 Object.assign(shadows.uniforms,iceMaps(cover,tex),{sunlight:{value:sun},climate:sky.material.uniforms.climate});
 sky.material.uniforms.iceNoise=shadows.uniforms.iceNoise;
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
 // Refine the basin and the eastern massif. The regular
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
 const refined=[basin,skyline];
 for(let j=0;j<N;j+=C)for(let i=0;i<N;i+=C){
   const x=coord(i),y=coord(j);
   if(refined.some(a=>x>=a.west&&x<a.east&&y>=a.south&&y<a.north))continue;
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
 function detail({west:x0,south:y0,east:x1,north:y1},height){
   const step=8,B=64,high=indices(1,B),low=indices(2,B);
   function sample(x,y){
     const edge=min(x-x0,x1-x,y-y0,y1-y);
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
 detail(basin,regionalHeight);
 detail(skyline,eastHeight);
 let previous=false;
 // covered is the distance from the camera within which the near terrain hides this mesh completely.
 return function draw(renderer,camera,orientation,climate,eco,covered=0){
  if(eco!==previous){for(const obj of all)obj.geo.setIndex(eco?obj.lo:obj.hi);previous=eco}
  material.uniforms.under.value=covered;
  valley(renderer);
  cam.position.copy(camera.position);cam.quaternion.copy(camera.quaternion);
  cam.fov=camera.fov;cam.aspect=camera.aspect;cam.near=52;cam.far=42000;cam.updateProjectionMatrix();
  sunPosition(orientation,climate,sun);
  sunPosition(0,climate,sky.material.uniforms.toSun.value);
  shadows.update(renderer,sun,climate);
  renderer.autoClear=false;renderer.clear();renderer.render(scene,cam);renderer.clearDepth();
 };
}
