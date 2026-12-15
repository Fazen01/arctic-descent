import * as T from 'three';

// Falling snow. Each flake is a small soft sprite in a block of air that
// repeats around the camera. At speed the flakes draw out into streaks along
// the way they pass the eye, like snow in headlights.
const box=28;
const vertexShader=`
attribute vec3 seed;
uniform vec3 flow;
uniform float time;
uniform float pixel;
varying vec2 shape;
varying float fade;
varying float stretch;
varying float pale;
void main(){
 // A few flakes are large and close, most are small.
 float size=.012+.045*seed.z*seed.z*seed.z;
 vec3 fall=vec3(time*(1.5+seed.y)+sin(time*.9+seed.x*40.)*.32,-time*(1.7+1.5*seed.z),time*.45+cos(time*.7+seed.y*31.)*.27);
 vec3 head=mod(seed*${box}.+fall-cameraPosition+${box/2}.,${box}.)-${box/2}.;
 vec3 a=(viewMatrix*vec4(head,0.)).xyz,b=(viewMatrix*vec4(head+flow,0.)).xyz;
 vec2 along=b.xy/max(.05,-b.z)-a.xy/max(.05,-a.z);
 float moved=length(along);
 along=moved>1e-6?along/moved:vec2(0.,1.);
 // Never thinner than a pixel, never a blob wider than a dozen: a flake that close would hide the view.
 float r=clamp(size,-a.z*pixel,-a.z*pixel*11.);
 float t=position.y;
 vec3 centre=mix(a,b,t);
 centre.xy+=(along*(t*2.-1.)+vec2(-along.y,along.x)*position.x)*r;
 stretch=distance(a,b)/r;
 shape=vec2(position.x,(t*2.-1.)*(1.+.5*stretch));
 float range=length(head);
 fade=smoothstep(.35,1.3,range)*(1.-smoothstep(${(box*.3).toFixed(1)},${(box*.49).toFixed(1)},range))*(.55+.45*seed.x);
 pale=step(.42,fract(seed.x*11.));
 gl_Position=projectionMatrix*vec4(centre,1.);
}`;
const fragmentShader=`
uniform float amount;
varying vec2 shape;
varying float fade;
varying float stretch;
varying float pale;
void main(){
 float d=length(vec2(shape.x,max(abs(shape.y)-.5*stretch,0.)));
 float soft=1.-smoothstep(.25,1.,d);
 // Most flakes are white and show against rock, trees and riders. The rest
 // are in shade, the way flakes look against a bright sky and bright snow.
 // A streak spreads its light over more of the picture, so it is fainter.
 gl_FragColor=vec4(mix(vec3(.34,.43,.58),vec3(1.),pale),amount*fade*soft*mix(.5,1.,pale)/(1.+.035*stretch));
 #include <colorspace_fragment>
}`;
export function createSnowfall(scene,count=3600){
 const geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
 geometry.setIndex([0,1,2,0,2,3]);
 let n=161;
 const random=()=>(n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296;
 geometry.setAttribute('seed',new T.InstancedBufferAttribute(Float32Array.from({length:count*3},random),3));
 geometry.instanceCount=count;
 const uniforms={flow:{value:new T.Vector3()},time:{value:0},pixel:{value:.001},amount:{value:0}};
 const flakes=new T.Mesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,side:T.DoubleSide}));
 flakes.frustumCulled=false;flakes.visible=false;flakes.renderOrder=2;scene.add(flakes);
 const wind=new T.Vector3(2,-2.4,.45);
 // velocity is the camera's own movement in metres a second, height the picture height in pixels.
 function update(time,camera,velocity,height,amount,eco){
  flakes.visible=amount>0;
  if(!flakes.visible)return;
  geometry.instanceCount=eco?Math.round(count*.55):count;
  uniforms.time.value=time;uniforms.amount.value=amount;
  // How far a flake moves across the eye while the picture is taken.
  uniforms.flow.value.copy(wind).sub(velocity).multiplyScalar(.022);
  uniforms.pixel.value=1.15*Math.tan(camera.fov*Math.PI/360)/Math.max(1,height);
 }
 return {update,flakes};
}
