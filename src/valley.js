// Seen from the upper pistes the settlement, Malmbanan, E10 and belts of
// leafless birch must still read through the snow. These inexpensive shapes
// share the distant terrain depth buffer, behind the detailed local scenery.
import * as T from 'three';
import {village,covered,elevation} from './earth.js';
import {face,buildings,drawBuilding,galleries} from './resort.js';
import {clearOf} from './scenery.js';
import {openWood} from './landscape.js';

export function valleyGeometry(height){
 const b={pos:[],norm:[],col:[],idx:[]};
 for(const house of buildings())drawBuilding(b,house,elevation,false);
 for(const line of village.lines){
   const roof=galleries.has(line.id);
   const width=roof?5:line.platform?1.7:line.rail?2.16:4.45;
   const section=d=>{
     const [x,y]=line.at(d),a=line.at(d-4),c=line.at(d+4);
     const angle=Math.atan2(c[0]-a[0],c[1]-a[1]);
     const z=height(x,y);
     return (side,h)=>[x+Math.cos(angle)*side*width,y-Math.sin(angle)*side*width,z+h];
   };
   for(let i=0;i<line.length;i+=9){
     if(!covered(...line.at(i),10))continue;
     const a=section(i),c=section(i+9),z=roof?2.1:.6;
     face(b,roof?0xd4e1ee:line.platform?0xb7bdc3:line.rail?0x536371:0x687385,a(-1,z),a(1,z),c(1,z),c(-1,z));
     if(roof){
       face(b,0x64555a,a(1,-2),c(1,-2),c(1,z),a(1,z));
       face(b,0x64555a,c(-1,-2),a(-1,-2),a(-1,z),c(-1,z));
     }
   }
 }
 const geo=new T.BufferGeometry();
 for(const [key,list] of [['position',b.pos],['normal',b.norm],['color',b.col]])geo.setAttribute(key,new T.Float32BufferAttribute(list,3));
 geo.setIndex(b.idx);
 return geo;
}

export function distantValley(scene,uniforms,height,landClass,shadows){
 const atmosphere=`
   uniform float climate;
   uniform float under;
   varying float distanceToEye;
   vec3 haze(vec3 c){
     vec3 tint=climate==1.?vec3(.69,.65,.63):vec3(.51,.68,.86);
     float dim=1.-exp(-distanceToEye*.00024);
     if(climate==2.)dim=1.-exp(-distanceToEye*.0025);
     vec3 lit=mix(c,tint,dim);
     if(climate==3.)lit*=vec3(.084,.137,.288);
     return lit;
   }`;
 const mat=new T.ShaderMaterial({uniforms,vertexColors:true,
   vertexShader:`
    varying vec3 vColor;varying float distanceToEye;uniform vec3 sunlight;
    void main(){
      distanceToEye=distance(position,cameraPosition);
      vColor=color*(vec3(.49,.57,.72)+vec3(1.,.89,.75)*max(0.,dot(normal,sunlight)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
   fragmentShader:atmosphere+`
    varying vec3 vColor;
    void main(){
      if(distanceToEye<max(100.,under*.9))discard;
      gl_FragColor=vec4(haze(vColor),1.);
      #include <colorspace_fragment>
    }`
 });
 const valley=valleyGeometry(height);
 scene.add(new T.Mesh(valley,mat));
 shadows.homes.add(valley);
 // The far stems use the same tree and scrub classes as the near mesh.
 // Make a single cloud of small crowns. Vertical relief breaks up the
 // flat land-cover boundaries against the snow and the lake.
 const xyz=[],sizes=[];
 let seed=488;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let y=-2300;y<4400;y+=10)for(let x=-4400;x<4400;x+=10){
    const e=x+rand()*10,n=y+rand()*10,code=landClass(e,n);
    if(code!==10&&code!==openWood)continue;
    const ground=height(e,n),h=(code===10?1:.6)*(2.1+rand()*4);
    if(ground>790||rand()<(code===openWood?.65:.16)||!clearOf(e,n,4))continue;
    xyz.push(e,ground+h*.28,-n);
    sizes.push(h);
 }
 const treeBuffer=new T.BufferGeometry();
 treeBuffer.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 treeBuffer.setAttribute('size',new T.Float32BufferAttribute(sizes,1));
 const scale={value:1};
 const trees=new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{...uniforms,scale},
   vertexShader:`
     uniform float scale;attribute float size;
     varying float distanceToEye;
     void main(){
       distanceToEye=distance(position,cameraPosition);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
       gl_PointSize=clamp(size*scale*projectionMatrix[1][1]/gl_Position.w,1.,15.);
     }`,
   fragmentShader:atmosphere+`
     void main(){
       vec2 q=gl_PointCoord*2.-1.;
       float branches=1.-smoothstep(.15,.86,length(q*vec2(1.48,.93)+vec2(0.,.21)));
       float trunk=(1.-smoothstep(.05,.21,abs(q.x)))*smoothstep(-.45,.22,q.y);
       float fade=smoothstep(max(110.,under*.82),max(182.,under*1.52),distanceToEye)*(1.-smoothstep(2150.,4050.,distanceToEye));
       gl_FragColor=vec4(haze(vec3(.045,.044,.067)),fade*(.72*branches+.48*trunk));
       #include <colorspace_fragment>
     }`
 });
 scene.add(new T.Points(treeBuffer,trees));
 return renderer=>scale.value=renderer.domElement.height*.5;
}
