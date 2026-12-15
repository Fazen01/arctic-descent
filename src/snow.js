import * as T from 'three';
import {seeded} from './ski.js';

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
const declare='varying vec2 snowGround;\nvarying vec4 snowLane;\n';
const surface=`#include <color_fragment>
 float dist=length(vViewPosition);
 float closeup=1.-smoothstep(3.,34.,dist);
 vec2 ground=snowGround;
 float u=snowLane.x;
 float north=snowLane.z;
 // 0 on the groomed piste, 1 in the untouched snow beside it.
 float rough=smoothstep(-1.,2.,snowLane.y);
 float rock=clamp((1.-vColor.b)*1.32,0.,1.);
 if(rock>.002){
  // Where the ground steepens the snow gives way to rock in patches with a
  // crisp edge: ledges that hold snow, and banded faces too steep for it.
  vec4 ledge=texture2D(snowMap,ground*.047+.6,1.);
  vec4 chip=texture2D(snowMap,ground.yx*.31);
  vec3 lying=vColor.rgb/vec3(1.-.95*rock*.758,1.-.88*rock*.758,1.-.76*rock*.758);
  float bare=smoothstep(.46,.54,rock+(ledge.b-.5)*.9+(chip.b-.5)*.22);
  float bands=.8+.3*chip.b+.25*sin(vViewPosition.y*0.+ground.x*.9+ground.y*.4+ledge.b*9.);
  diffuseColor.rgb=mix(lying,lying*vec3(.075,.14,.25)*bands,bare)*diffuse;
  rock=bare;
 }
 float powder=rough*(1.-rock);
 vec4 fine=texture2D(snowMap,ground*.93);
 vec4 mid=texture2D(snowMap,ground.yx*.23+.31);
 vec4 wind=texture2D(snowMap,vec2(ground.x*.035+ground.y*.01,ground.y*.11-ground.x*.03));
 vec4 dune=texture2D(snowMap,ground*.021+.37,2.);
 vec4 bank=texture2D(snowMap,ground.yx*.0043+.11);
 // Slope of the small relief in world east and south, used to bend the normal.
 // Powder lies in soft pillows. The wind has cut it into low terraces with a
 // crisp lip on one side, as on any open fell.
 vec2 windSlope=wind.rg*2.-1.;
 windSlope=vec2(.32*windSlope.x-.27*windSlope.y,.09*windSlope.x+windSlope.y);
 float level=wind.b*4.5+dune.b*2.;
 float blur=fwidth(level);
 float terrace=fract(level);
 float lip=smoothstep(0.,.05+blur,terrace)*(1.-smoothstep(.05+blur,.55,terrace))*(1.-smoothstep(.25,.8,blur))*smoothstep(.3,.62,bank.b+.5*(mid.b-.5));
 vec2 relief=(fine.rg*2.-1.)*(.04+.03*powder)
  +normalize(windSlope+1e-4)*lip*.42*powder
  +(dune.rg*2.-1.)*(.04+.34*powder);
 // Corduroy: the groomer combs ridges along the piste, a hand's width apart.
 vec2 dxg=dFdx(ground),dyg=dFdy(ground);
 float det=dxg.x*dyg.y-dxg.y*dyg.x;
 vec2 across=abs(det)>1e-12?vec2(dFdx(u)*dyg.y-dFdy(u)*dxg.y,dFdy(u)*dxg.x-dFdx(u)*dyg.x)/det:vec2(0.);
 float acrossLength=length(across);
 across=acrossLength>1e-4?across/acrossLength:vec2(0.);
 float comb=u*58.+sin(north*.35)*.8;
 float combed=(1.-rough)*(1.-smoothstep(.7,2.4,fwidth(u)*58.));
 // Each groomer pass is a lane. Neighbouring lanes are combed in opposite
 // directions and catch the light differently, with a low seam between them.
 float lanes=(u+sin(north*.021)*1.2)/4.7;
 float lane=fract(lanes);
 float seam=1.-smoothstep(0.,.03+dist*.0008,min(lane,1.-lane));
 float tone=(mod(floor(lanes),2.)-.5)*.045;
 // Old sinuous pairs of ski tracks cut into the corduroy.
 float trails=abs(abs(mod(u+sin(north*.062)*3.5+2.,7.)-3.5)-.16);
 float trails2=abs(abs(mod(u+cos(north*.11)*2.5+4.,11.)-5.5)-.18);
 float trails3=abs(abs(mod(u+cos(north*.172+1.6)*1.7+1.,5.9)-2.95)-.17);
 float trails4=abs(abs(mod(u+sin(north*.132+.7)*4.+6.,10.5)-5.25)-.165);
 float cut=min(min(trails,trails2),min(trails3,trails4));
 float etched=(1.-smoothstep(.022,.061+dist*.001,cut))*(1.-smoothstep(5.,40.,dist));
 float ridge=(1.-smoothstep(.002,.047+dist*.001,abs(cut-.08)))*closeup;
 // Where two pistes meet, the distance across flips from one to the other
 // between neighbouring points of the ground. Marks drawn from it would
 // zigzag there, so they fade wherever it does not change at walking pace.
 float joined=1.-smoothstep(.12,.45,abs(acrossLength-1.));
 // New snow lies over the grooming and softens every mark in it.
 float fresh=snowWeather.x,kept=joined*(1.-.75*fresh);
 combed*=joined*(1.-.72*fresh);etched*=kept;ridge*=kept;tone*=joined*(1.-.6*fresh);seam*=joined*(1.-.6*fresh);
 combed*=1.-.8*etched;
 relief+=across*cos(comb)*combed*.24;
 float grain=(fine.a-.5)*.07*closeup+(mid.b-.5)*.05+(dune.b-.5)*.06;
 float worked=sin(comb)*.022*combed+tone-.035*seam-(.07+.1*fine.a)*etched+.07*ridge;
 diffuseColor.rgb*=1.+grain*(1.+powder)+mix(worked,0.,rough);
 // Hollows between the drifts hold cold blue shade.
 float hollow=smoothstep(.43,.88,bank.b+.3*(dune.b-.5));
 diffuseColor.rgb*=1.-vec3(.2,.12,.04)*hollow*(1.+rough*.66);
 float dye=(1.-smoothstep(.055,.185+dist*.0017,abs(snowLane.y+.7)))*(1.-smoothstep(55.,108.,dist))*step(.5,snowLane.w);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.49,.79),dye*.66);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.86,.915,.99),rough);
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
 #if NUM_DIR_LIGHTS > 0
 {
  vec3 sun=directionalLights[0].color;
  float halfway=max(dot(normal,normalize(directionalLights[0].direction+toEye)),0.);
  // Share of direct sun that reaches this point, after slope and shadow.
  float lit=clamp(dot(reflectedLight.directDiffuse,vec3(1.))/(dot(diffuseColor.rgb*sun,vec3(1.))*RECIPROCAL_PI+1e-4),0.,1.);
  float sheen=pow(halfway,42.)*(.2-.11*rough)*(1.-rock);
  totalEmissiveRadiance+=sun*RECIPROCAL_PI*(sheen*lit+crystals*(.25+pow(halfway,5.))*smoothstep(0.,.15,lit));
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
 shader.vertexShader='attribute vec4 lane;\n'+declare+swap(shader.vertexShader,'#include <begin_vertex>','#include <begin_vertex>\n snowGround=position.xz;snowLane=lane;');
 let f=declare+'uniform sampler2D snowMap;\nuniform vec4 snowWeather;\nuniform vec4 snowLamp;\n'+shader.fragmentShader;
 f=swap(f,'#include <color_fragment>',surface);
 f=swap(f,'#include <normal_fragment_maps>',bend);
 f=swap(f,'#include <lights_fragment_end>',shine);
 shader.fragmentShader=swap(f,'#include <fog_fragment>',haze);
}

// The terrain supplies the vertex colour (shade and bare rock) and, in lane,
// the distance across the nearest groomed piste, the distance outside its
// edge, the distance along it and whether it is the course being raced.
export function snowMaterial(){
 const m=new T.MeshLambertMaterial({vertexColors:true,transparent:true});
 const texture=new T.DataTexture(snowField(256),256,256,T.RGBAFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
 m.addEventListener('dispose',()=>texture.dispose());
 m.onBeforeCompile=shader=>{shader.uniforms.snowMap={value:texture};shader.uniforms.snowWeather=snowWeather;shader.uniforms.snowLamp=snowLamp;snowShader(shader)};
 return m;
}
