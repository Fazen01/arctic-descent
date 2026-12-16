// A second, on-demand view of the playable rig. Render only on a change
// of equipment, size or viewing angle. No background loop in the menu.
import * as T from 'three';
import {makeRider} from './rider.js';

let preview=null;
function studio(){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.05,12);
 const rider=makeRider(scene);
 const course={xy:()=>[0,0],height:()=>0,bearing:()=>0};
 const sun=new T.DirectionalLight(0xfff6e8,2.62),rim=new T.DirectionalLight(0xc3e6ff,3.8);
 sun.position.set(5,5,-3);rim.position.set(-4,4,5);
 scene.add(sun,rim,new T.HemisphereLight(0xf6fcff,0xaabdd8,1.25));
 const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.2,color:0x274771}));
 floor.rotation.x=-Math.PI*.5;floor.receiveShadow=true;scene.add(floor);
 sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:.1,far:16});
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.003;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 rider.root.traverse(m=>{if(m.isMesh)m.receiveShadow=true});
 const canvas=renderer.domElement;
 canvas.tabIndex=0;
 canvas.setAttribute('aria-label','Rotate rider with left and right arrows or drag');
 let angle=.37,detail=false,drag=null,anchor,board=false;
 function draw(){
   if(!canvas.isConnected||!canvas.clientWidth||!canvas.clientHeight)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const ratio=Math.min(2.5,Math.max(1.6,window.devicePixelRatio));
   const width=Math.round(w*ratio),height=Math.round(h*ratio);
   if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
   camera.aspect=w/h;
   const target=detail?new T.Vector3(0,1.404,-.09):new T.Vector3(0,.863,-.08);
   const a=angle+(board?.37:0),e=detail?.066:.192;
   const distance=detail?Math.max(1.32,1.37/camera.aspect):Math.max(4.33,3.98/camera.aspect);
   camera.position.set(Math.sin(a)*Math.cos(e),Math.sin(e),-Math.cos(a)*Math.cos(e)).multiplyScalar(distance).add(target);
   camera.lookAt(target);camera.updateProjectionMatrix();renderer.render(scene,camera);
 }
 const observer=new ResizeObserver(draw);observer.observe(canvas);
 canvas.onpointerdown=e=>{
   drag=e.clientX;anchor=angle;canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{if(drag!==null){angle=anchor+(e.clientX-drag)*5/canvas.clientWidth;draw()}};
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.code))return;
   e.stopPropagation();e.preventDefault();angle+=(e.code==='ArrowRight'?1:-1)*Math.PI/8;draw();
 };
 return (stage,settings)=>{
   board=settings.gear==='board';
   const zoom=stage.querySelector('button');
   function label(){zoom.textContent=detail?'Full view':'Zoom in';zoom.setAttribute('aria-pressed',String(detail))}
   zoom.onclick=()=>{detail=!detail;label();draw()};
   label();stage.prepend(canvas);
   rider.update({x:0,s:0,y:0,yaw:0,speed:0,gear:settings.gear,rocket:settings.rocket?{burn:0}:null},course);
   draw();
 };
}
export function showKit(stage,settings){
 if(!stage)return;
 preview??=studio();
 preview(stage,settings);
}
