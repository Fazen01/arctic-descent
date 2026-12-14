import * as T from 'three';
import {route,liftLines,elevation} from './earth.js';
import {clamp,trails} from './ski.js';

// The overview is a reduced-resolution display of the same elevation grid.
// One horizontal world unit and one vertical unit both represent one metre.
function mountainBlock(){
 const cols=376,rows=321,x0=-1500,y0=-1440,step=8;
 const vertices=[],colors=[],faces=[];
 function point(x,y,z,color){
   vertices.push(x,z,-y);colors.push(color.r,color.g,color.b);return vertices.length/3-1;
 }
 const snowy=new T.Color(0xf5f8ff),ice=new T.Color(0xb1cce2),slate=new T.Color(0x415471);
 for(let j=0;j<rows;j++){
  const y=y0+j*step;
  for(let i=0;i<cols;i++){
   const x=x0+i*step,z=elevation(x,y);
   const slope=Math.hypot(z-elevation(x+6,y),z-elevation(x,y+6))/6;
   const shade=ice.clone().lerp(snowy,clamp((z-445)/360,0,1)).lerp(slate,clamp((slope-.44)*2.1,0,.91));
   const k=point(x,y,z,shade);
   if(i&&j)faces.push(k-cols-1,k-cols,k,k-cols-1,k,k-1);
  }
 }
 const wall=new T.Color(0x345672),bottom=new T.Color(0x16385a);
 function edge(x,y,u,v){
  let a,b;
  for(let i=0;i<=(u?cols:rows)-1;i++){
   const top=point(x,y,elevation(x,y),wall),base=point(x,y,390,bottom);
   if(i)faces.push(a,b,base,a,base,top);
   a=top;b=base;x+=step*u;y+=step*v;
  }
 }
 edge(-1500,-1440,1,0);edge(1500,-1440,0,1);edge(1500,1120,-1,0);edge(-1500,1120,0,-1);
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(faces);g.computeVertexNormals();
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
   shader.vertexShader='varying float altitude;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\naltitude=position.y;');
   shader.fragmentShader='varying float altitude;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float contour=abs(fract(altitude/50.+.5)-.5)*50.;
    diffuseColor.rgb*=.79+.21*smoothstep(0.,max(.85,1.3*fwidth(altitude)),contour);`);
 };
 return new T.Mesh(g,material);
}
function ribbon(line,rise,thickness,color){
 const verts=[],tri=[];
 for(let i=0;i<line.length+4;i+=4){
  const [x,y]=line.at(i),a=line.at(i-4),b=line.at(i+4),z=elevation(x,y)+rise;
  const angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
  const index=verts.length/3;
  for(const d of [-1,1])verts.push(x+d*thickness*Math.cos(angle),z,-y+d*thickness*Math.sin(angle));
  if(i)tri.push(index-2,index-1,index,index,index-1,index+1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(tri);
 return new T.Mesh(g,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
}
function pin(line,end){
 const group=new T.Group(),[x,y]=line.at(end?line.length:0);
 group.position.set(x,elevation(x,y),-y);
 const shaft=new T.Mesh(new T.CylinderGeometry(5,5,72,8),new T.MeshBasicMaterial({color:0x0b2540}));
 const cap=new T.Mesh(new T.SphereGeometry(28,14,10),new T.MeshBasicMaterial({color:end?0x0a304c:0xffa51b}));
 shaft.position.y=35;cap.position.y=72;group.add(shaft,cap);
 return group;
}
export function createOverview(){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 const canvas=renderer.domElement,scene=new T.Scene();
 const cam=new T.OrthographicCamera(-1,1,1,-1,1,14000);
 scene.add(mountainBlock(),new T.HemisphereLight(0xb1ceff,0x5384cc,1.32));
 const sun=new T.DirectionalLight(0xffefd6,4.27);sun.position.set(1,.48,-.42);scene.add(sun);
 const controls=trails.map(t=>{
   const line=route(t.ways),active=new T.Group();
   const base=ribbon(line,6,9,[0x008956,0x067ec4,0xd53535,0x0d1526][t.grade]);
   active.add(ribbon(line,9,24,0x092442),ribbon(line,14,13,0xffb414),pin(line,false),pin(line,true));
   scene.add(base,active);return {base,active};
 });
 for(const line of liftLines)scene.add(ribbon(line,5,4,0x526783));
 let azimuth=-.24,tilt=.61,zoom=1,selected=0;
 const touches=new Map();
 function draw(){
  if(!canvas.isConnected||!canvas.clientWidth)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,span=3950/zoom;
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));renderer.setSize(w,h,false);
  cam.left=-span/2;cam.right=span/2;cam.top=span*.5*h/w;cam.bottom=-cam.top;
  cam.updateProjectionMatrix();
  const centre=new T.Vector3(0,626,160);
  if(zoom>1){
   const line=route(trails[selected].ways),[x,y]=line.at(line.length/2);
   centre.lerp(new T.Vector3(x,elevation(x,y),-y),clamp((zoom-1)/1.8,0,1));
  }
  cam.position.set(Math.sin(azimuth)*Math.cos(tilt),Math.sin(tilt),-Math.cos(azimuth)*Math.cos(tilt)).multiplyScalar(7500).add(centre);
  cam.lookAt(centre);renderer.render(scene,cam);
 }
 function show(el,index){
  if(el!==canvas.parentElement)el.append(canvas);
  selected=index;
  controls.forEach(({base,active},i)=>{
   base.visible=i!==index&&!trails[i].legs&&!trails[index].legs?.includes(i);
   active.visible=i===index;
  });draw();
 }
 canvas.addEventListener('pointerdown',e=>{
   canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);e.preventDefault();
 });
 const separation=()=>{const [a,b]=Array.from(touches.values());return Math.hypot(a[0]-b[0],a[1]-b[1])};
 canvas.addEventListener('pointermove',e=>{
   const prev=touches.get(e.pointerId);if(!prev)return;
   const pinch=touches.size===2?separation():0;
   touches.set(e.pointerId,[e.clientX,e.clientY]);
   if(pinch)zoom=clamp(zoom*separation()/pinch,.8,4);
   else{
     azimuth+=(e.clientX-prev[0])*.009;
     tilt=clamp(tilt+(e.clientY-prev[1])*.007,.23,1.54);
   }
   draw();
 });
 canvas.addEventListener('lostpointercapture',e=>touches.delete(e.pointerId));
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),.8,4);draw()},{passive:false});
 canvas.addEventListener('dblclick',()=>{azimuth=-.24;tilt=.61;zoom=1;draw()});
 canvas.setAttribute('aria-label','3D mountain. Drag to rotate, scroll or pinch to zoom.');
 window.addEventListener('resize',draw);
 return {show};
}
