import * as T from 'three';
import {clamp,mix} from './ski.js';

// Sense of speed and close calls, as seen. The riding simulation (src/feel.js)
// leaves rush, gees, rumble, near, thrill and close on the run state. This
// module turns them into camera movement, ice crystals streaking past, a
// tightening of the edges of the view and a flash on the side something passed.
export const calm=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
const {sin,cos,min,max,exp,PI}=Math;

// The values this module reads, with fallbacks for run states that lack them
// (a replay sample, a lift ride).
export function sensed(p){
 const pace=clamp(((p.speed||0)-5)/29,0,1.15);
 return {rush:p.rush??pace,gees:p.gees??0,rumble:p.rumble??0,near:p.near??0,thrill:p.thrill??0};
}
// How the camera answers: wider and closer as the ride gets faster, leaning
// with the turn, shaking on rough snow. Pure, so it can be tested.
export function cameraKick(feel,t,still=calm){
 const {rush,gees,rumble,thrill}=feel;
 const wobble=k=>sin(t*k)+.6*sin(t*k*2.3+1.3)+.4*sin(t*k*3.7+.5);
 const buzz=still?0:rumble*.02+rush*rush*.0035;
 return {
  fov:(still?6:15)*rush+(still?0:3.5*thrill),
  pull:still?0:clamp(rush,0,1.2),
  x:buzz*wobble(31)*.5,y:buzz*wobble(43)*.5,
  roll:clamp(gees,-4,4)*.016+(still?0:rumble*.005*wobble(27))
 };
}

const vertexShader=`
attribute vec3 seed;
uniform vec3 flow;
uniform float pixel;
uniform float time;
varying vec2 shape;
varying float fade;
varying float pale;
void main(){
 // Crystals hang in a block of air that repeats around the camera.
 vec3 air=vec3(time*.6,-time*.25,time*.2);
 vec3 head=mod(seed*18.+air-cameraPosition+9.,18.)-9.;
 vec3 a=(viewMatrix*vec4(head,0.)).xyz,b=(viewMatrix*vec4(head+flow*(.6+.8*seed.y),0.)).xyz;
 vec3 centre=mix(a,b,position.x);
 vec2 along=b.xy/max(.05,-b.z)-a.xy/max(.05,-a.z);
 along=normalize(along+vec2(1e-5,0.));
 float thick=max(.007+.009*seed.z,-centre.z*pixel*(1.4+1.6*seed.z));
 centre.xy+=vec2(-along.y,along.x)*position.y*thick;
 float range=length(head);
 fade=smoothstep(.7,2.4,range)*(1.-smoothstep(5.,9.,range));
 pale=step(.5,fract(seed.x*7.));
 shape=position.xy;
 gl_Position=projectionMatrix*vec4(centre,1.);
}`;
const fragmentShader=`
uniform vec3 tint;
uniform float strength;
varying vec2 shape;
varying float fade;
varying float pale;
void main(){
 float body=sin(shape.x*3.1416)*(1.-abs(shape.y));
 // Half the streaks are bright, to show against sky and shade. The other
 // half are cool shadow, to show against sunlit snow.
 gl_FragColor=vec4(mix(tint*vec3(.25,.42,.72),tint,pale),strength*fade*body*mix(.85,1.,pale));
 #include <colorspace_fragment>
}`;

export function createSpeed(scene,root){
 const count=420,geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3));
 geometry.setIndex([0,1,2,0,2,3]);
 let n=977;
 const random=()=>(n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
 geometry.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:count*3},random),3));
 geometry.instanceCount=count;
 const uniforms={flow:{value:new T.Vector3()},pixel:{value:.001},time:{value:0},strength:{value:0},tint:{value:new T.Color(1,1,1)}};
 const streaks=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,side:T.DoubleSide}));
 streaks.frustumCulled=false;streaks.visible=false;streaks.renderOrder=3;scene.add(streaks);

 // The edges of the view close in with speed and flash where something just passed.
 const veil=document.createElement('div'),layer=(style)=>{
  const el=document.createElement('div');el.style.cssText='position:absolute;inset:0;opacity:0;will-change:opacity;'+style;veil.append(el);return el;
 };
 veil.style.cssText='position:absolute;inset:0;pointer-events:none';
 veil.setAttribute('aria-hidden','true');
 const tunnel=layer('background:radial-gradient(ellipse 75% 80% at 50% 56%,transparent 48%,rgba(9,36,74,.5) 100%)');
 const flashes=[-1,1].map(side=>layer('background:linear-gradient('+(side<0?90:270)+'deg,rgba(255,222,128,.62),rgba(255,236,170,.16) 16%,transparent 36%)'));
 root.append(veil);

 const previous=new T.Vector3(),velocity=new T.Vector3();
 let seen=null,started=false,clock=0,flash=[0,0],last={};
 function reset(){started=false;seen=null;flash=[0,0];streaks.visible=false;for(const el of [tunnel,...flashes])el.style.opacity=0;last={}}
 function opacity(el,key,value){
  // Styles are only touched when the value moves by a visible amount.
  const v=Math.round(clamp(value,0,1)*50)/50;
  if(last[key]!==v){last[key]=v;el.style.opacity=v}
 }
 function kick(p,dt){
  clock+=dt;
  return cameraKick(sensed(p),clock);
 }
 // Call after the camera is placed. Returns the newest close call once, so
 // the caller can add its own effects (a puff of snow), otherwise null.
 function update(p,camera,dt,height,climate,eco){
  const feel=sensed(p);
  if(started&&dt>0){
   velocity.subVectors(camera.position,previous).divideScalar(dt);
   if(velocity.lengthSq()>90*90)velocity.set(0,0,0);
  }else velocity.set(0,0,0);
  previous.copy(camera.position);started=true;
  const strength=calm?0:clamp((feel.rush-.42)*1.25,0,.8)+.3*feel.thrill;
  streaks.visible=strength>.01&&!eco;
  uniforms.time.value=clock;
  uniforms.strength.value=strength*[1,1,1.1,.8][climate];
  uniforms.flow.value.copy(velocity).multiplyScalar(.03+.02*feel.rush);
  uniforms.pixel.value=.9*Math.tan(camera.fov*PI/360)/max(1,height);
  uniforms.tint.value.setRGB(...[[1,1,1],[1,.95,.88],[1,1,1],[.7,.85,1]][climate]);
  let fresh=null;
  if(p.close&&p.close!==seen){fresh=p.close;flash[p.close.side>0?1:0]=min(1,.55+.5*p.close.power)}
  seen=p.close||null;
  flash=flash.map(v=>v*exp(-dt*3.2));
  opacity(tunnel,'tunnel',calm?0:(feel.rush-.5)*.95+.3*feel.near+.2*feel.thrill);
  flashes.forEach((el,i)=>opacity(el,'flash'+i,flash[i]>.02?flash[i]:0));
  return fresh;
 }
 // velocity is the camera's own movement in metres a second, as of the last update.
 return {kick,update,reset,streaks,veil,velocity};
}
