import * as T from 'three';
import {seeded} from './ski.js';
import {occlusionGLSL} from './sun.js';
import {settlementGLSL} from './access.js';
import {iceGLSL} from './ice.js';
import {cragsGLSL} from './crags.js';

// One tileable texture drives every snow detail. Red and green hold the slope
// of a smooth drift field, blue its height and alpha loose grain for sparkle.
export function snowField(size=256){
 const rnd=seeded(610),height=new Float32Array(size*size);
 for(const [cells,gain] of [[8,.5],[16,.27],[32,.15],[64,.08]]){
  const lattice=Float32Array.from({length:cells*cells},rnd),k=cells/size;
  const fade=t=>t*t*t*(t*(t*6-15)+10);
  for(let y=0;y<size;y++){
   const fy=y*k,y0=Math.floor(fy),sy=fade(fy-y0),ya=(y0%cells)*cells,yb=((y0+1)%cells)*cells;
   for(let x=0;x<size;x++){
    const fx=x*k,x0=Math.floor(fx),sx=fade(fx-x0),xa=x0%cells,xb=(x0+1)%cells;
    height[y*size+x]+=gain*((lattice[ya+xa]*(1-sx)+lattice[ya+xb]*sx)*(1-sy)+(lattice[yb+xa]*(1-sx)+lattice[yb+xb]*sx)*sy);
   }
  }
 }
 const data=new Uint8Array(size*size*4),at=(x,y)=>height[((y+size)%size)*size+(x+size)%size];
 let steepest=0,low=Infinity,high=-Infinity;
 for(let i=0;i<height.length;i++){
  const x=i%size,y=(i-x)/size;
  steepest=Math.max(steepest,Math.abs(at(x+1,y)-at(x-1,y)),Math.abs(at(x,y+1)-at(x,y-1)));
  low=Math.min(low,height[i]);high=Math.max(high,height[i]);
 }
 for(let i=0;i<height.length;i++){
  const x=i%size,y=(i-x)/size;
  data[4*i]=Math.round(127.5+127.5*(at(x+1,y)-at(x-1,y))/steepest);
  data[4*i+1]=Math.round(127.5+127.5*(at(x,y+1)-at(x,y-1))/steepest);
  data[4*i+2]=Math.round(255*(height[i]-low)/(high-low));
  data[4*i+3]=Math.floor(rnd()*256);
 }
 return data;
}

// The weather on the snow, shared by every snow material and set once a frame:
// fresh snow on the piste (0..1), snow blowing over the ground (0..1),
// darkness (0..1) and the time in seconds.
export const snowWeather={value:new T.Vector4()};
// The rider's lamp after dark: where it is (east, south) and the way it points (east, south).
export const snowLamp={value:new T.Vector4()};
// Shader chunks, exported so the test can check that they still fit three's Lambert shader.
const declare='varying vec3 snowGround;\nvarying vec4 snowLane;\n';
const surface=`#include <color_fragment>
 float dist=length(vViewPosition);
 float closeup=1.-smoothstep(3.,34.,dist);
 vec2 ground=snowGround.xz;
 float u=snowLane.x;
 float north=snowLane.z;
 // 0 on the groomed piste, 1 in the untouched snow beside it.
 float rough=smoothstep(-2.2,2.8,snowLane.y);
 vec2 rockFace=bedrock(snowGround,1.-vColor.b);
 float rock=rockFace.x*smoothstep(.055,.15,1.-vColor.b);
 diffuseColor.rgb=mix(vec3(vColor.rg,1.),vec3(.068,.087,.124)*rockFace.y,rock)*diffuse;
 float powder=rough*(1.-rock);
 vec4 fine=texture2D(snowMap,ground*.93);
 vec4 mid=texture2D(snowMap,ground.yx*.23+.31);
 vec4 wind=texture2D(snowMap,vec2(ground.x*.035+ground.y*.01,ground.y*.11-ground.x*.03));
 vec4 dune=texture2D(snowMap,ground*.021+.37,2.);
 vec4 bank=texture2D(snowMap,ground.yx*.0043+.11);
 // Scanned powder at two scales. Offset and rotate the second pass with
 // the underlying wind field so it never traces a repeating grid.
 vec2 scarp=ground+vec2(.74,-.39)*(bank.b-.5);
 vec2 ripples=texture2D(snowNormal,scarp*.48).rg*2.-1.;
 vec2 folds=texture2D(snowNormal,vec2(.037*ground.x+.016*ground.y,-.034*ground.x+.078*ground.y)+dune.b*.044,-.4).rg*2.-1.;
 vec2 hollows=texture2D(snowNormal,ground*.012+bank.b*.048,-.55).rg*2.-1.;
 vec2 scuffs=ripples*.24+folds*.39+hollows*.41;
 // Short wind lips break up into streaks along the prevailing wind. A
 // second field offsets the crests, avoiding the look of regular waves.
 vec2 flow=vec2(dot(ground,vec2(.923,.384)),dot(ground,vec2(-.384,.923)));
 vec4 crustField=texture2D(snowMap,flow*vec2(.085,.61)+.073*mid.bg);
 float ledge=crustField.b+.25*(wind.b-.5)+.095*(fine.b-.5);
 float margin=.024+min(.16,fwidth(ledge));
 float hollowLip=smoothstep(.57-margin,.59,ledge)*(1.-smoothstep(.59,.62+margin,ledge));
 float windBed=smoothstep(.34,.75,bank.b+.37*(mid.b-.5))*(1.-smoothstep(8.,54.,dist));
 // Let the blown snow cross the grooming line in soft, uneven scallops.
 float broken=(dune.b-.5)*5.+(wind.b-.5)*1.8+(mid.b-.5)*.8;
 rough=smoothstep(-2.2,2.8,snowLane.y+broken);
 powder=rough*(1.-rock);
 // Slope of the small relief in world east and south, used to bend the normal.
 // Powder lies in soft pillows. The wind has cut it into low terraces with a
 // crisp lip on one side, as on any open fell.
 vec2 windSlope=wind.rg*2.-1.;
 windSlope=vec2(.32*windSlope.x-.27*windSlope.y,.09*windSlope.x+windSlope.y);
 float level=wind.b*4.5+dune.b*2.;
 float blur=fwidth(level);
 float terrace=fract(level);
 float lip=smoothstep(0.,.08+blur,terrace)*(1.-smoothstep(.08+blur,.66+blur,terrace))*(1.-smoothstep(.18,.56,blur))*smoothstep(.3,.65,bank.b+.36*(mid.b-.5));
 vec2 relief=(fine.rg*2.-1.)*(.055+.036*powder)
  +normalize(windSlope+1e-4)*lip*.14*powder
  +(dune.rg*2.-1.)*(.047+.135*powder);
 // A blown crust drifts across the grooming, exposing narrow broken
 // patches of older ice. Its grain runs across the direction of travel.
 vec4 gust=texture2D(snowMap,vec2(ground.x*.037+ground.y*.101,ground.y*.24-ground.x*.64)+.031*mid.b);
 float crust=smoothstep(.33,.68,.52*bank.b+.29*wind.b+.19*gust.b);
 relief+=(gust.rg*2.-1.)*(.06+.075*powder)*crust;
 relief+=scuffs*(.24+.34*powder);
 relief+=vec2(-.38,.92)*(crustField.g-.5)*(.22+.55*hollowLip)*windBed*(.25+.75*powder);
 // Corduroy: the groomer combs ridges along the piste, a hand's width apart.
 vec2 dxg=dFdx(ground),dyg=dFdy(ground);
 float det=dxg.x*dyg.y-dxg.y*dyg.x;
 vec2 across=abs(det)>1e-12?vec2(dFdx(u)*dyg.y-dFdy(u)*dxg.y,dFdy(u)*dxg.x-dFdx(u)*dyg.x)/det:vec2(0.);
 float acrossLength=length(across);
 across=acrossLength>1e-4?across/acrossLength:vec2(0.);
 float comb=u*58.+sin(north*.35)*.8;
 // At a junction the nearest lane changes abruptly and its interpolated
 // coordinates stretch. Fade fine ridges there and where snow blew over them.
 float regular=1.-smoothstep(.09,.42,abs(acrossLength-1.));
 // Granular clumps pushed out by turns, with fine scuffs drawn out along
 // the direction of travel. Use world-space grain away from any piste.
 vec4 scuff=texture2D(snowMap,vec2(u*.83+north*.031,north*.094)+vec2(.075,.14)*wind.b);
 float wear=(1.-powder)*regular*smoothstep(.24,.62,mid.b*.55+wind.b*.45);
 float scoured=(scuff.b-.5)*wear;
 float chips=smoothstep(.54,.79,fine.b+.16*(mid.b-.5))*(.36+.64*wear);
 relief+=across*((scuff.r-.5)*.46*wear+scoured*.072);
 relief+=(mid.rg-.5)*(.21+.08*powder)+(fine.rg-.5)*chips*.34;
 float combed=(1.-rough)*regular*(1.-smoothstep(.52,1.85,fwidth(comb)));
 combed*=(.31+.46*smoothstep(.22,.74,wind.b))*(1.-crust*.67)*(1.-wear*.7);
 // Each groomer pass is a lane. Neighbouring lanes are combed in opposite
 // directions and catch the light differently, with a low seam between them.
 float lanes=(u+sin(north*.021)*1.2)/4.7;
 float lane=fract(lanes);
 float seam=1.-smoothstep(0.,.03+dist*.0008,min(lane,1.-lane));
 float tone=(mod(floor(lanes),2.)-.5)*.024*regular;
 // Old sinuous pairs of ski tracks cut into the corduroy.
 float track=u+.043*(mid.b-.5)+.095*(wind.b-.5);
 float turn=north+sin(u*.52+1.)*4.3;
 float trails=abs(abs(mod(track+sin(north*.062)*3.5+2.,7.)-3.5)-.16);
 float trails2=abs(abs(mod(track+cos(turn*.11)*2.5+4.,11.)-5.5)-.18);
 float trails3=abs(abs(mod(track+cos(turn*.172+1.6)*1.7+1.,5.9)-2.95)-.17);
 float trails4=abs(abs(mod(track+sin(north*.132+.7)*4.+6.,10.5)-5.25)-.165);
 float cut=min(min(trails,trails2),min(trails3,trails4));
 float width=.021+mid.b*.049;
 float etched=(1.-smoothstep(width*.4,width+.018+dist*.001,cut))*(1.-smoothstep(6.,49.,dist))*regular;
 float ridge=(1.-smoothstep(.002,.051+dist*.001,abs(cut-width-.027)))*closeup*regular;
 // New snow lies over the grooming and softens every mark in it.
 float fresh=snowWeather.x,kept=regular*(1.-.75*fresh);
 combed*=regular*(1.-.72*fresh);etched*=kept;ridge*=kept;tone*=regular*(1.-.6*fresh);seam*=regular*(1.-.6*fresh);
 combed*=1.-.8*etched;
 relief+=across*cos(comb)*combed*.13;
 // Leave a shallow cobalt shadow under each lip and a brighter crest.
 float sastrugi=(.078*smoothstep(.60,.66,ledge)-.102*hollowLip)*windBed;
 float grain=(fine.a-.5)*.104*closeup+(mid.b-.5)*.069+(dune.b-.5)*.052+(gust.b-.5)*.091*crust;
 grain+=sastrugi*(.18+.82*powder);
 float worked=sin(comb)*.034*combed+tone-.023*seam-(.082+.115*fine.a)*etched+.073*ridge;
 diffuseColor.rgb*=1.+grain*(1.+.21*powder)+mix(worked,0.,rough);
 // Hollows between the drifts hold cold blue shade.
 float hollow=smoothstep(.43,.88,bank.b+.3*(dune.b-.5));
 diffuseColor.rgb*=1.-vec3(.2,.12,.04)*hollow*(1.+rough*.66);
 float dye=(1.-smoothstep(.055,.185+dist*.0017,abs(snowLane.y+.7)))*(1.-smoothstep(55.,108.,dist))*step(.5,snowLane.w);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.49,.79),dye*.66);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.918,.953,1.),rough);
 // Dark slate fractures with snow pockets catching on the exposed ledges.
 float scree=rock*smoothstep(.28,.65,.38*wind.b+.4*mid.b+.22*fine.b);
 diffuseColor.rgb*=1.-scree*vec3(.65,.62,.56);
 diffuseColor.rgb=streetsOnSnow(diffuseColor.rgb,snowGround,mid.b);
 if(snowWeather.y>0.){
  // Loose snow snakes over the ground with the wind.
  float clock=snowWeather.w;
  vec2 blown=vec2(ground.x*.021+ground.y*.006-clock*.33,ground.y*.085-ground.x*.024+clock*.021);
  float snake=texture2D(snowMap,blown).b;
  // The snakes come and go in sheets as wide as the drifts (no further lookup: the drift field is to hand).
  float sheet=dune.b+.5*sin(clock*.4+bank.b*12.)*.3;
  float drifting=smoothstep(.5,.72,snake)*smoothstep(.36,.6,sheet)*snowWeather.y*(1.-rock)*(1.-smoothstep(60.,150.,dist));
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.06*snowWeather.y),vec3(1.04),drifting*.7);
  relief*=1.-.6*drifting;
 }
 // Loose crystals flash as the view moves across them.
 vec3 toEye=normalize(vViewPosition);
 float twinkle=fract(fine.a*23.+mid.a*7.+dot(toEye.xy,vec2(13.,17.))*5.);
 float crystals=(smoothstep(.95,.985,fine.a)*closeup+smoothstep(.972,.992,mid.a)*(1.-smoothstep(20.,90.,dist)))*step(.45,twinkle);
 crystals*=(.35+.65*powder)*(1.-rock)*(1.-dye);
`;
const bend=`#include <normal_fragment_maps>
 normal=normalize(normal-viewMatrix[0].xyz*relief.x-viewMatrix[2].xyz*relief.y);
`;
const shine=`#include <lights_fragment_end>
 float alpine=max(ridgeShade(snowGround),homeShade(snowGround)*smoothstep(12.,27.,dist));
 reflectedLight.directDiffuse*=1.-.91*alpine;
 reflectedLight.indirectDiffuse*=1.-vec3(.17,.13,.06)*alpine;
 #if NUM_DIR_LIGHTS > 0
 {
  vec3 sun=directionalLights[0].color;
  float halfway=max(dot(normal,normalize(directionalLights[0].direction+toEye)),0.);
  // Share of direct sun that reaches this point, after slope and shadow.
  float lit=clamp(dot(reflectedLight.directDiffuse,vec3(1.))/(dot(diffuseColor.rgb*sun,vec3(1.))*RECIPROCAL_PI+1e-4),0.,1.);
  float sheen=pow(halfway,54.)*(.063-.04*rough)*(1.-rock);
  totalEmissiveRadiance+=sun*RECIPROCAL_PI*sheen*lit;
  crystals*=smoothstep(0.,.15,lit)*(.18+.47*pow(halfway,5.));
 }
 #endif
 if(snowWeather.z>0.){
  // After dark the rider's lamp throws a pool of warm light on the snow ahead.
  vec2 reach=ground-snowLamp.xy;
  float ahead=dot(reach,snowLamp.zw),aside=abs(reach.x*snowLamp.w-reach.y*snowLamp.z);
  float beam=smoothstep(.4,4.,ahead)*(1.-smoothstep(.16,.66,aside/max(ahead,.01)))/(1.+ahead*ahead*.0045);
  totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.88,.68)*beam*snowWeather.z*(.36+.6*crystals);
 }
`;
// Keep colour and surface contrast on slopes that face the sun. Roll off
// the direct and sky contributions together in linear light, before sRGB.
const expose=`
 float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
 float excess=max(0.,peak-.56);
 outgoingLight*=1.-(excess-.49*excess/(.49+excess))/max(.001,peak);
 float textureLight=scoured*.21+(chips-.11)*.089+(fine.b-.5)*.098;
 // Compress the snow at the bottom of the cut and turn up a softer rim.
 textureLight+=regular*kept*(1.-powder)*(ridge-etched)*(.038+.068*scuff.b);
 textureLight+=(1.-rough)*(-.086*etched+.067*ridge+.054*combed*sin(comb));
 outgoingLight*=1.+textureLight*(1.-rock)*(1.-smoothstep(10.,48.,dist));
 float driftLight=clamp(dot(scuffs,vec2(.62,-.48))-.19*lip+.12*(wind.b-.5),-.24,.19);
 outgoingLight*=1.+driftLight*(.32+.68*powder);
 vec2 baseUv=(ground-shadeCenter+(wind.rg-.5)*1.8)/896.+.5;
 float foot=texture2D(rockShade,baseUv).r;
 float lee=texture2D(rockShade,baseUv+sunlight.xz*.0036).r;
 float toe=clamp(foot+.55*lee+.26*(dune.b-.48)*smoothstep(.0,.13,foot),0.,1.);
 outgoingLight*=1.-vec3(.68,.57,.45)*toe*(1.-smoothstep(245.,354.,dist));
 outgoingLight+=vec3(.86,.95,1.)*crystals;
 outgoingLight=frozenLake(outgoingLight,snowGround,alpine);
 #include <opaque_fragment>
`;
const haze=`
 float fade=smoothstep(fogFar*.52,fogFar*.94,length(vViewPosition));
 gl_FragColor.a=1.-fade;
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fade*.15);
`;
export function snowShader(shader){
 const swap=(source,mark,text)=>{
  if(!source.includes(mark))throw new Error('Snow shader: three.js no longer has '+mark);
  return source.replace(mark,text);
 };
 shader.vertexShader='attribute vec4 lane;\n'+declare+swap(shader.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n snowGround=position;snowLane=lane;');
 let f='#define CLOSE_SNOW\n'+declare+occlusionGLSL+settlementGLSL+iceGLSL+cragsGLSL+'uniform sampler2D snowMap,snowNormal,rockShade;\nuniform vec2 shadeCenter;\nuniform vec4 snowWeather;\nuniform vec4 snowLamp;\n'+shader.fragmentShader;
 f=swap(f,'#include <color_fragment>',surface);
 f=swap(f,'#include <normal_fragment_maps>',bend);
 f=swap(f,'#include <lights_fragment_end>',shine);
 f=swap(f,'#include <opaque_fragment>',expose);
 shader.fragmentShader=swap(f,'#include <fog_fragment>',haze);
}

// The terrain supplies the vertex colour (shade and bare rock) and, in lane,
// the distance across the nearest groomed piste, the distance outside its
// edge, the distance along it and whether it is the course being raced.
export function snowMaterial(shadows){
 const m=new T.MeshLambertMaterial({vertexColors:true,transparent:true});
 // Ground contact stays visible outside the skier's 52 m shadow camera.
 // Stamp only the neighbouring tiles, refreshing on travel, never per frame.
 const width=896,mask=new Uint8Array(width*width),center=new T.Vector2();
 const shade=new T.DataTexture(mask,width,width,T.RedFormat);
 shade.magFilter=shade.minFilter=T.LinearFilter;shade.needsUpdate=true;
 m.addEventListener('dispose',()=>shade.dispose());
 m.contacts=(east,north,tiles)=>{
   center.set(Math.round(east),-Math.round(north));mask.fill(0);
   for(const tile of tiles.values())for(const r of tile.outcrops??[]){
     const x=r.east-center.x+width/2,y=-r.north-center.y+width/2;
     const a=Math.sin(r.turn),b=Math.cos(r.turn),radius=r.size*2.35;
     for(let j=Math.max(0,Math.floor(y-radius));j<Math.min(width,y+radius);j++)
     for(let i=Math.max(0,Math.floor(x-radius));i<Math.min(width,x+radius);i++){
       const dx=i+.5-x,dy=j+.5-y;
       const u=(dx*b-dy*a)/r.size,v=(dx*a+dy*b)/r.size;
       const weight=Math.exp(-.62*u*u-1.15*v*v);
       mask[j*width+i]=Math.max(mask[j*width+i],Math.round(weight*(r.strength??250)));
     }
   }
   shade.needsUpdate=true;
 };
 const texture=new T.DataTexture(snowField(256),256,256,T.RGBAFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
 m.addEventListener('dispose',()=>texture.dispose());
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,shadows?.uniforms);
  shader.uniforms.rockShade={value:shade};shader.uniforms.shadeCenter={value:center};
  shader.uniforms.snowMap={value:texture};shader.uniforms.snowWeather=snowWeather;shader.uniforms.snowLamp=snowLamp;snowShader(shader);
 };
 return m;
}
