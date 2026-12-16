// The alpine skyline and buildings cast long shadows outside the small,
// moving shadow camera that follows the skier. Their geometry and lighting
// only change at load or when the weather changes. Render each depth map
// just once, then share it between the snow and the mountain background.
import * as T from 'three';
import {settlementField} from './access.js';

export function sunPosition(bearing,climate,out=new T.Vector3()){
 const az=bearing-(climate===0?.71:.45);
 return out.set(Math.sin(az),climate===1?.245:climate===0?.423:.56,-Math.cos(az)).normalize();
}

function layer(width,height,focus,distance){
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,1,2*distance+1);
 const material=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
 const depth=new T.DepthTexture(2048,1024,T.UnsignedIntType);
 const target=new T.WebGLRenderTarget(2048,1024,{depthTexture:depth});
 const matrix=new T.Matrix4(),uv=new T.Matrix4().makeScale(.5,.5,.5).setPosition(.5,.5,.5);
 function add(geometry){
   // The geometry and index are shared with the visible mesh.
   scene.add(new T.Mesh(geometry,material));
 }
 function capture(renderer,sun){
   camera.position.copy(focus).addScaledVector(sun,distance);
   camera.lookAt(focus);camera.updateMatrixWorld();
   matrix.multiplyMatrices(uv,camera.projectionMatrix).multiply(camera.matrixWorldInverse);
   renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
 }
 return {add,capture,matrix,depth};
}

export function sunlightMaps(){
 const ridges=layer(25500,13200,new T.Vector3(0,700,0),36000);
 const homes=layer(3490,1720,new T.Vector3(110,530,-420),3100);
 const uniforms={
   settlement:{value:settlementField()},
   ridgeTransform:{value:ridges.matrix},ridgeDepth:{value:ridges.depth},
   homeTransform:{value:homes.matrix},homeDepth:{value:homes.depth},sunStrength:{value:1}
 };
 let last='';
 function update(renderer,sun,climate){
   uniforms.sunStrength.value=climate===2?.14:climate===3?.34:1;
   const key=sun.x+','+sun.y+','+sun.z;
   if(key===last)return;
   const previous=renderer.getRenderTarget();
   ridges.capture(renderer,sun);homes.capture(renderer,sun);
   renderer.setRenderTarget(previous);last=key;
 }
 return {ridges,homes,update,uniforms};
}

// Compare before filtering so the edge of a shadow stays local even where
// the sample next to it is empty sky. Each map has its own metre-scale bias.
export const occlusionGLSL=`
 uniform sampler2D ridgeDepth,homeDepth;
 uniform mat4 ridgeTransform,homeTransform;
 uniform float sunStrength;
 float shadeAt(sampler2D depths,vec3 p,vec2 bias) {
   vec2 rim=min(p.xy,1.-p.xy);
   if(min(rim.x,rim.y)<=0.)return 0.;
   vec2 size=vec2(2048.,1024.),base=p.xy*size-.5;
   vec2 f=fract(base),uv=(floor(base)+.5)/size;
   vec4 diff=p.z-vec4(texture2D(depths,uv).r,
       texture2D(depths,uv+vec2(1.,0.)/size).r,
       texture2D(depths,uv+vec2(0.,1.)/size).r,
       texture2D(depths,uv+1./size).r);
   vec4 a=smoothstep(vec4(bias.x),vec4(bias.y),diff);
   return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y)*smoothstep(0.,.04,min(rim.x,rim.y));
 }
 float ridgeShade(vec3 p){
   vec3 uv=(ridgeTransform*vec4(p,1.)).xyz;
   vec2 bias=vec2(32.,104.)/72000.;
   #ifdef CLOSE_SNOW
   return sunStrength*shadeAt(ridgeDepth,uv,bias);
   #else
   // The distant valleys see long penumbras. Average four offset
   // comparisons to soften the steps in the 12 metre skyline map.
   vec3 o=vec3(.69/2048.,.69/1024.,0.);
   return sunStrength*.25*(shadeAt(ridgeDepth,uv+o.xzz,bias)+shadeAt(ridgeDepth,uv-o.xzz,bias)
                           +shadeAt(ridgeDepth,uv+o.zyz,bias)+shadeAt(ridgeDepth,uv-o.zyz,bias));
   #endif
 }
 float homeShade(vec3 p){
   return sunStrength*shadeAt(homeDepth,(homeTransform*vec4(p,1.)).xyz,vec2(1.7,4.7)/6200.);
 }`;
