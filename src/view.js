import * as T from 'three';
import {clamp,mix,replayAt,seeded} from './ski.js';
import {makeRider} from './rider.js';
import {buildMountain,createSky} from './mountain.js';
import {angleDiff} from './earth.js';
import {makeRange} from './range.js';

function effects(scene){
 const n=352,rand=seeded(109);
 const positions=new Float32Array(3*n),spray=new Float32Array(2*n),puffs=[];
 for(let i=0;i<n;i++)puffs.push({age:0});
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('spray',new T.BufferAttribute(spray,2));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{resolution:{value:640},tint:{value:new T.Color()}},
  vertexShader:`attribute vec2 spray;uniform float resolution;varying float strength;
   void main(){
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     strength=spray.y*smoothstep(.35,1.3,gl_Position.w);
     gl_PointSize=clamp(spray.x*resolution*projectionMatrix[1][1]/max(.5,gl_Position.w),1.,138.);
   }`,
  fragmentShader:`varying float strength;uniform vec3 tint;
   void main(){
     vec2 q=gl_PointCoord*2.-1.;
     gl_FragColor=vec4(tint,strength*(1.-smoothstep(.02,1.,dot(q,q))));
   }`
 });
 const snow=new T.Points(g,mat);snow.frustumCulled=false;scene.add(snow);
 const triangles=new Float32Array(18*2*150),trailGeo=new T.BufferGeometry();
 trailGeo.setAttribute('position',new T.BufferAttribute(triangles,3));
 const trail=new T.Mesh(trailGeo,new T.MeshBasicMaterial({color:0x6494b6,transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide}));
 trail.frustumCulled=false;scene.add(trail);
 let index=0,prev=null,ss=-20,emit=0;
 function reset(){
   triangles.fill(0);prev=null;ss=-20;emit=0;trailGeo.attributes.position.needsUpdate=true;
   puffs.forEach(p=>p.age=0);snow.visible=false;
 }
 function tick(c,p,dt,resolution,climate){
   mat.uniforms.resolution.value=resolution*.5;
   mat.uniforms.tint.value.setRGB(...[[1,1,1],[1,.965,.94],[.95,.98,1],[.53,.71,1]][climate]);
   const {x,y,s,yaw,speed,air,brake,lean}=p;
   if(air>.03)prev=null;
   else if(s-ss>.19){
     const marks=[];
     for(let i=0;i<2;i++){
      const side=i*2-1;
      for(const edge of [-1,1]){
       const u=(.176+brake*.2)*side+edge*(.037+brake*.12+Math.abs(lean)*.014);
       const xx=x-.57*Math.sin(yaw)+u*Math.cos(yaw),z=s-.57*Math.cos(yaw)-u*Math.sin(yaw);
       const [wx,wn]=c.xy(xx,z);
       marks.push([wx,c.height(xx,z)+.047,-wn]);
      }
      const k=i*2;
      if(prev){
        const off=(index*2+i)*18;
        [prev[k],marks[k],marks[k+1],prev[k],marks[k+1],prev[k+1]].forEach((a,j)=>triangles.set(a,off+j*3));
      }
     }
     ss=s;prev=marks;index=(index+1)%150;trailGeo.attributes.position.needsUpdate=true;
   }
   snow.visible=true;
   const cut=Math.min(1,Math.abs(lean)*.8+brake+p.spring+p.off*.5);
   const amount=speed*(2.5+17*cut);
   if(air===0)emit+=dt*amount;
   const [east,north]=c.xy(x,s),angle=c.bearing(s);
   for(let i=0;i<n;i++){
     const a=puffs[i];
     if(a.age<=0&&emit>=1){
      emit--;const d=rand()>.5?1:-1,dir=angle+yaw;
      a.x=east+d*.16*Math.cos(dir)-.4*Math.sin(dir);a.z=-north+.4*Math.cos(dir)+d*.16*Math.sin(dir);
      a.y=y+.09;a.life=a.age=.17+rand()*.27;
      a.size=(rand()<.55?.024+rand()*.045:.19+rand()*.24)*(.54+cut);
      const side=d*(.26+rand()*(1.3+cut*2))-lean*3.2;
      a.vy=rand()*(1.65+2.35*cut);
      const behind=speed*(.06+rand()*.22);
      a.vx=side*Math.cos(dir)+behind*Math.sin(dir);a.vz=-behind*Math.cos(dir)+side*Math.sin(dir);
     }
     a.age-=dt;
     if(a.age>0){
      a.vy-=dt*8.6;a.y+=a.vy*dt;a.x+=a.vx*dt;a.z+=a.vz*dt;
      positions[3*i]=a.x;positions[3*i+1]=a.y;positions[3*i+2]=a.z;
      const life=a.age/a.life;
      spray[2*i]=a.size*(1.7-life);
      spray[2*i+1]=(a.size<.11?.92:.34)*life;
     }else positions[3*i+1]=-3000;
   }
   emit=Math.min(emit,1);g.attributes.position.needsUpdate=true;g.attributes.spray.needsUpdate=true;
 }
 return {tick,reset};
}

function disposeTree(group){
 if(!group)return;
 group.removeFromParent();
 const items=new Set();
 group.traverse(o=>{
   if(o.geometry)items.add(o.geometry);
   if(o.material){items.add(o.material);if(o.material.map)items.add(o.material.map)}
 });
 items.forEach(item=>item.dispose());
}
function storm(scene){
 const rand=seeded(161),xyz=new Float32Array(1700*3);
 for(let i=0;i<xyz.length;i++)xyz[i]=rand()*49;
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(xyz,3));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{time:{value:0},pixel:{value:1}},
  vertexShader:`uniform float time;uniform float pixel;varying float opacity;
   void main(){
     vec3 wind=vec3(time*2.7+sin(time+position.x)*.35,-time*3.2,time*.49);
     vec3 point=mod(position+wind-cameraPosition+24.5,49.)-24.5;
     opacity=.76*(1.-smoothstep(8.,24.,length(point)));
     gl_Position=projectionMatrix*viewMatrix*vec4(point+cameraPosition,1.);
     gl_PointSize=clamp(pixel*21./gl_Position.w,1.,7.);
   }`,
   fragmentShader:`varying float opacity;void main(){gl_FragColor=vec4(1.,1.,1.,opacity*(1.-smoothstep(.2,.52,length(gl_PointCoord-.5))));}`
 });
 const flakes=new T.Points(geo,mat);flakes.frustumCulled=false;scene.add(flakes);
 return (t,pixel,visible)=>{flakes.visible=visible;mat.uniforms.time.value=t;mat.uniforms.pixel.value=pixel};
}

export function createView(root){
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.setClearColor(0xaccfe7);renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 root.append(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.065,740);
 const sky=createSky(),flakes=storm(scene),hills=makeRange(sky);
 const hemi=new T.HemisphereLight(0xbddaff,0x8097cb,1.93);
 const light=new T.DirectionalLight(0xffefd2,2.52);
 light.castShadow=true;
 light.shadow.mapSize.set(1536,1536);light.shadow.normalBias=.034;light.shadow.bias=-.00032;
 Object.assign(light.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:.1,far:154});
 light.shadow.camera.updateProjectionMatrix();scene.add(hemi,light,light.target);
 const athlete=makeRider(scene),ghost=makeRider(scene,true),fx=effects(scene);
 const contact=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x466492,opacity:.2,transparent:true,depthWrite:false}));
 scene.add(contact);ghost.root.visible=false;
 let group,tick,c,eco=false,heading=0,pitch=0,bounce=0,roll=0,first=true,dpr=1,climate=0;
 const phone=matchMedia('(pointer:coarse)').matches;
 function resize(){
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  dpr=Math.min(devicePixelRatio,Math.sqrt((eco?900000:phone?1450000:3000000)/(innerWidth*innerHeight)),2);
  renderer.setPixelRatio(dpr);renderer.setSize(innerWidth,innerHeight,false);
 }
 function quality(low){
  eco=low;renderer.shadowMap.enabled=!eco;
  if(c)scene.fog.far=climate===2?180:eco?255:445;
  resize();
 }
 function weather(condition=0){
   if(!c)return;
   climate=condition?condition-1:c.trail.climate;
   sky.material.uniforms.climate.value=climate;
   scene.fog=new T.Fog([0xb0cce6,0xcacbe1,0xc0d9eb,0x243b66][climate],28,climate===2?180:eco?255:445);
   light.color.set([0xfff0d7,0xffd5a5,0xf3f7ff,0x83a6ff][climate]);
   hemi.color.set([0xbad7ff,0xc2cbff,0xc3deff,0x86a0dd][climate]);
   light.intensity=[2.6,3.55,1.42,.97][climate];
   hemi.intensity=[1.93,1.6,2.4,1.1][climate];
 }
 function load(course,low,condition){
   if(course!==c){
    disposeTree(group);c=course;group=new T.Group();scene.add(group);tick=buildMountain(c,group);
    sky.material.uniforms.offset.value=-.12;
    sky.rotation.y=-c.bearing(0);
   }
   weather(condition);quality(low);fx.reset();first=true;
 }
 function draw(p,dt,options,record,elapsed){
  const {s,x,y,air,speed}=p;
  tick(s,elapsed,eco);
  sky.material.uniforms.time.value=elapsed;
  flakes(elapsed,dpr,climate===2);
  const helmet=options.view===2;
  athlete.root.visible=!helmet;
  if(!helmet)athlete.update(p,c);
  let sample=record&&options.ghost&&!c.free&&p.time>1?replayAt(record,p.time):null;
  ghost.root.visible=!!(sample&&Math.abs(sample.s-s)<100&&Math.hypot(sample.x-x,sample.s-s)>1.5);
  if(ghost.root.visible)ghost.update(sample,c);
  fx.tick(c,p,dt,renderer.domElement.height,climate);
  const grade=clamp(Math.atan((c.base(s-4)-c.base(s+14))/18),-.07,.42);
  const [east,north]=c.xy(x,s),angle=c.bearing(s);
  const ahead=angleDiff(c.bearing(s+10),angle);
  const want=angle+ahead*.38+p.yaw*(helmet?.68:.41);
  const scale=options.view===1?1.52:1;
  const damp=k=>first?1:1-Math.exp(-dt*k);
  heading+=angleDiff(want,heading)*damp(7.5);
  pitch=mix(pitch,grade+(helmet?.049:.14),damp(5.6));
  bounce=mix(bounce,air,damp(8));roll=mix(roll,p.lean*(helmet?.081:.042),damp(6));
  first=false;
  const back=helmet?-.22:4.15*scale;
  const camX=x-Math.sin(heading-angle)*back,camS=s-Math.cos(heading-angle)*back;
  const gnd=c.height(x,s)-c.lip(x,s)+c.lip(x,s)*.37;
  const z=helmet?y+1.56-.28*p.tuck:Math.max(c.height(camX,camS)+1.18,gnd+bounce*.76+(2.18+Math.tan(grade)*back/scale)*scale);
  camera.position.set(east-Math.sin(heading)*back,z,-north+Math.cos(heading)*back);
  camera.rotation.set(-pitch,-heading,roll,'YXZ');
  camera.fov=(helmet?76:57)+speed*.23+p.tuck*1.5+clamp((1.3-camera.aspect)*24,0,20);
  camera.updateProjectionMatrix();
  // Optional hook: lets a ride mode (lift, vehicle) place the camera itself.
  api.onCamera?.(camera,p,dt);
  sky.position.copy(camera.position);
  contact.position.set(east,c.height(x,s)+.028,-north);
  contact.rotation.set(-Math.PI/2-grade,-p.yaw-angle,0,'YXZ');
  contact.scale.set(.33,.56,1);contact.material.opacity=.124/(1+air*2);
  light.target.position.set(east+12*Math.sin(angle),y-3,-north-12*Math.cos(angle));
  const orientation=c.bearing(0);
  light.position.set(east-51*Math.cos(orientation)+36*Math.sin(orientation),y+(climate===1?23:49),-north-36*Math.cos(orientation)-51*Math.sin(orientation));
  hills(renderer,camera,orientation,climate,eco);
  renderer.render(scene,camera);
 }
 // scene and camera let other modules (lift carrier, vehicles, other riders) add their own objects.
 const api={draw,load,resize,quality,weather,resetCamera:()=>first=true,scene,camera,onCamera:null};
 return api;
}
