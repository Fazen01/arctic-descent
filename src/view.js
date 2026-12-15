import * as T from 'three';
import {clamp,ease,mix,replayAt,seeded} from './ski.js';
import {makeRider} from './rider.js';
import {buildMountain,createSky} from './mountain.js';
import {angleDiff,elevation,edgeDistance} from './earth.js';
import {makeRange} from './range.js';
import {createTracks} from './tracks.js';
import {createSpeed,calm} from './speed.js';
import {createAvalancheView,traceSlide,slideAt} from './avalancheview.js';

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
 const tracks=createTracks(scene),skis=[tracks.emitter(),tracks.emitter()],board=tracks.emitter();
 let emit=0;
 const bursts=[];
 // A puff of loose snow thrown up at a point, for example where the rider brushed past a rock.
 function burst(x,y,z,amount,vx=0,vz=0){bursts.push({x,y,z,n:amount,vx,vz})}
 function reset(){
   tracks.reset();emit=0;bursts.length=0;
   puffs.forEach(p=>p.age=0);snow.visible=false;
 }
 function tick(c,p,dt,resolution,climate){
   mat.uniforms.resolution.value=resolution*.5;
   mat.uniforms.tint.value.setRGB(...[[1,1,1],[1,.965,.94],[.95,.98,1],[.53,.71,1]][climate]);
   const {x,y,s,yaw,speed,air,brake,lean}=p;
   // 0 on the groomed piste, 1 in the deep snow beside it.
   const deep=c.powder?c.powder(x,s):clamp((Math.abs(x-c.center(s))-c.span(s)+1)/3,0,1);
   if(air>.03||p.vehicle){skis.forEach(e=>e.lift());board.lift()}   // a vehicle cuts its own tracks (vehicleview.js)
   else{
     const edge=(u,back)=>{
      const xx=x-back*Math.sin(yaw)+u*Math.cos(yaw),z=s-back*Math.cos(yaw)-u*Math.sin(yaw);
      const [wx,wn]=c.xy(xx,z);
      return [wx,c.height(xx,z),-wn];
     };
     if(p.gear==='board'||p.board){
      // A board cuts one line on its edge and smears wide when it skids.
      const half=mix(.05+brake*.3+Math.abs(lean)*.03,.17+brake*.2,deep),u=lean*.1;
      board.mark(edge(u-half,.2),edge(u+half,.2),deep);
     }else skis.forEach((e,i)=>{
      const u=(.176+brake*.2)*(i*2-1),half=mix(.04+brake*.12+Math.abs(lean)*.016,.13+brake*.1,deep);
      e.mark(edge(u-half,.57),edge(u+half,.57),deep);
     });
   }
   snow.visible=true;
   const cut=Math.min(1,Math.abs(lean)*.8+brake+p.spring+p.off*.5);
   const amount=speed*(2.5+17*cut);
   if(air===0)emit+=dt*amount;
   const [east,north]=c.xy(x,s),angle=c.bearing(s);
   for(let i=0;i<n;i++){
     const a=puffs[i];
     if(a.age<=0&&bursts.length){
      const b=bursts[0];if(--b.n<=0)bursts.shift();
      a.x=b.x+(rand()-.5)*.5;a.y=b.y+rand()*.7;a.z=b.z+(rand()-.5)*.5;a.life=a.age=.3+rand()*.45;
      a.size=rand()<.5?.03+rand()*.05:.2+rand()*.3;
      a.vx=b.vx+(rand()-.5)*4;a.vy=1+rand()*3.4;a.vz=b.vz+(rand()-.5)*4;
     }else if(a.age<=0&&emit>=1){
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
 return {tick,reset,tracks,burst};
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

// Opening the game with #debug in the address exposes the live run to test scripts.
const debug=location.hash==='#debug'?(window.arcticDebug={}):null;
// Colour of the sunlit and the shaded side of a track in each kind of weather.
const trackLight=[[0xffffff,0x4d76b3],[0xfff0dc,0x5468ad],[0xeef4ff,0x7f9cc4],[0x5a80c8,0x08122f]].map(pair=>pair.map(c=>new T.Color(c)));
const towardSun=new T.Vector2(),exhaust=new T.Vector3();
export function createView(root){
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});
 renderer.setClearColor(0xaccfe7);renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 // The ground is see-through only at its far edge. Its tiles (render order -2) are drawn nearest
 // first, so ground hidden behind nearer ground is never shaded. Everything else see-through
 // keeps the usual order, farthest first.
 renderer.setTransparentSort((a,b)=>a.groupOrder!==b.groupOrder?a.groupOrder-b.groupOrder:a.renderOrder!==b.renderOrder?a.renderOrder-b.renderOrder:
   a.z!==b.z?(a.renderOrder===-2?a.z-b.z:b.z-a.z):a.id-b.id);
 root.append(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.065,740);
 const sky=createSky(),flakes=storm(scene),hills=makeRange(sky);
 const hemi=new T.HemisphereLight(0xbddaff,0x8097cb,1.93);
 const light=new T.DirectionalLight(0xffefd2,2.52);
 light.castShadow=true;
 light.shadow.mapSize.set(1536,1536);light.shadow.normalBias=.034;light.shadow.bias=-.00032;
 Object.assign(light.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:.1,far:154});
 light.shadow.camera.updateProjectionMatrix();scene.add(hemi,light,light.target);
 const athlete=makeRider(scene),ghost=makeRider(scene,true),fx=effects(scene),rush=createSpeed(scene,root),slides=createAvalancheView(scene);
 // The drawn ground at a world point: the course's own surface where it has one, the elevation data elsewhere.
 const groundAt=(east,north)=>{const q=c.nearest(east,north),h=elevation(east,north);return q?c.height(q[0],q[1],h):h};
 const contact=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x466492,opacity:.2,transparent:true,depthWrite:false}));
 scene.add(contact);ghost.root.visible=false;
 let group,tick,c,eco=false,heading=0,pitch=0,bounce=0,roll=0,first=true,dpr=1,climate=0;
 // A look behind while an avalanche is coming down on the rider: a small picture in the corner.
 const rear=new T.PerspectiveCamera(60,16/9,.3,740),mirror=document.createElement('div');
 mirror.style.cssText='position:absolute;display:none;pointer-events:none;box-sizing:border-box;border:3px solid #fff6e3;border-radius:6px;box-shadow:0 5px 0 #04182e62,inset 0 0 0 1px #071e3560;font:clamp(11px,1vw,18px)/1 Race,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#fff6e3';
 mirror.innerHTML='<span style="position:absolute;left:0;top:0;background:#c8321f;padding:.35em .6em .3em;border-radius:2px 0 4px 0">Behind you</span>';
 mirror.setAttribute('aria-hidden','true');root.append(mirror);
 let mirrorOn=false,mirrorBox='';
 // How an avalanche (p.slide) bears on the rider: null without one, else where the rider is in
 // its path and `threat`, 0..1, which grows as the front closes in.
 function slideDanger(p,east,north){
  const s=p.slide;
  if(!s||!s.path||s.path.length<2||!(s.head>=0)||(s.state!=='run'&&s.state!=='crack'))return null;
  const at=slideAt(s,east,north),beside=ease(at.width+70,at.width+5,Math.abs(at.across));
  at.threat=s.state==='run'?beside*ease(170,8,at.ahead)*ease(-45,-5,at.ahead):0;
  at.show=at.ahead>-45&&at.ahead<600&&Math.abs(at.across)<at.width+140;
  return at;
 }
 function lookBehind(p,danger,east,north,y,orientation,hidden){
  const show=!!danger&&danger.show;
  if(show!==mirrorOn){mirrorOn=show;mirror.style.display=show?'block':'none'}
  if(!show)return;
  const W=innerWidth,H=innerHeight,w=Math.round(clamp(W*.25,150,430)),h=Math.round(w*.56),left=Math.round(W-w-clamp(W*.024,14,48)),top=Math.round(H*.145);
  const box=left+'px;'+top+'px;'+w+'px;'+h+'px';
  if(box!==mirrorBox){mirrorBox=box;Object.assign(mirror.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'})}
  // From just below the rider, looking back up at the front of the slide.
  const s=p.slide,f=s.path[clamp(Math.floor(s.head/s.step),0,s.path.length-1)];
  const dx=east-f.east,dz=f.north-north,l=Math.hypot(dx,dz)||1;
  rear.position.set(east+dx/l*6,y+2.4,-north+dz/l*6);
  rear.position.y=Math.max(rear.position.y,groundAt(rear.position.x,-rear.position.z)+1.2);
  rear.lookAt(f.east,Math.max(groundAt(f.east,f.north)+3,y+1+Math.min(l,60)*.04),-f.north);
  rear.aspect=w/h;rear.updateProjectionMatrix();
  const streaks=rush.streaks.visible;
  rush.streaks.visible=false;renderer.shadowMap.autoUpdate=false;
  renderer.setScissorTest(true);renderer.setScissor(left,H-top-h,w,h);renderer.setViewport(left,H-top-h,w,h);
  sky.position.copy(rear.position);
  hills(renderer,rear,orientation,climate,eco,hidden);
  renderer.render(scene,rear);
  renderer.setScissorTest(false);renderer.setViewport(0,0,W,H);
  sky.position.copy(camera.position);rush.streaks.visible=streaks;renderer.shadowMap.autoUpdate=true;
 }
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
   weather(condition);quality(low);fx.reset();rush.reset();slides.reset();first=true;
   if(mirrorOn){mirrorOn=false;mirror.style.display='none'}
 }
 function draw(p,dt,options,record,elapsed){
  const {s,x,y,air,speed}=p;
  if(debug)Object.assign(debug,{p,c,camera,scene,renderer,view:api,traceSlide,slideAt});
  tick(s,elapsed,eco,x);
  sky.material.uniforms.time.value=elapsed;
  flakes(elapsed,dpr,climate===2);
  const helmet=options.view===2;
  athlete.root.visible=!helmet;
  if(!helmet)athlete.update(p,c);
  let sample=record&&options.ghost&&!c.free&&p.time>1?replayAt(record,p.time):null;
  ghost.root.visible=!!(sample&&Math.abs(sample.s-s)<100&&Math.hypot(sample.x-x,sample.s-s)>1.5);
  if(ghost.root.visible){sample.gear=p.gear;ghost.update(sample,c)}   // the ghost rode what the rider rides: records are kept per gear
  fx.tick(c,p,dt,renderer.domElement.height,climate);
  // An avalanche (p.slide, set by the mountain agent's logic): see avalancheview.js.
  slides.update(p.slide||null,dt,groundAt,climate,scene.fog);
  // On an open course (offpiste.js) the rider holds a line of their own, p.line, and p.yaw is the
  // whole heading. The camera follows the line and part of the turn about it, as it does on a piste.
  const open=c.open,line=open?p.line:0;
  const grade=clamp(Math.atan(open?c.grade(p):(c.base(s-4)-c.base(s+14))/18),-.07,.42);
  const [east,north]=c.xy(x,s),angle=c.bearing(s);
  // A burning rocket (rocket.js) leaves a trail of steam and blown snow behind the rider.
  const burn=p.rocket?.burn||0;
  if(burn>.08&&!helmet&&dt>0){
   const dir=angle+p.yaw,back=speed*.35-9-6*burn;
   athlete.parts.body.localToWorld(exhaust.copy(athlete.exhaust));
   fx.burst(exhaust.x,exhaust.y-.25,exhaust.z,burn>.5?2:1,Math.sin(dir)*back,-Math.cos(dir)*back);
  }
  const ahead=angleDiff(c.bearing(s+10),angle);
  const want=angle+line+ahead*.38+(open?angleDiff(p.yaw,line):p.yaw)*(helmet?.68:.41);
  const scale=options.view===1?1.52:1;
  const damp=k=>first?1:1-Math.exp(-dt*k);
  heading+=angleDiff(want,heading)*damp(7.5);
  pitch=mix(pitch,grade+(helmet?.049:.14),damp(5.6));
  bounce=mix(bounce,air,damp(8));roll=mix(roll,p.lean*(helmet?.081:.042),damp(6));
  first=false;
  // Faster rides pull the camera in and low, widen the view and shake it on rough snow.
  const kick=rush.kick(p,dt);
  const back=helmet?-.22:4.15*scale*(1-.1*kick.pull);
  const camX=x-Math.sin(heading-angle)*back,camS=s-Math.cos(heading-angle)*back;
  const gnd=c.height(x,s)-c.lip(x,s)+c.lip(x,s)*.37;
  const z=helmet?y+1.56-.28*p.tuck:Math.max(c.height(camX,camS)+1.18,gnd+bounce*.76+(2.18-.2*kick.pull+Math.tan(grade)*back/scale)*scale);
  camera.position.set(east-Math.sin(heading)*back,z,-north+Math.cos(heading)*back);
  camera.rotation.set(-pitch,-heading,roll+kick.roll*(helmet?1.4:1),'YXZ');
  camera.translateX(kick.x);camera.translateY(kick.y);
  // The ground shakes harder and harder as an avalanche closes in from behind.
  const danger=slideDanger(p,east,north),quake=danger&&!calm?danger.threat*danger.threat*.07:0;
  if(quake){camera.translateX(quake*Math.sin(elapsed*47));camera.translateY(quake*Math.sin(elapsed*61+1));camera.rotateZ(quake*.12*Math.sin(elapsed*39+2))}
  camera.fov=(helmet?76:57)+kick.fov+p.tuck*1.5+clamp((1.3-camera.aspect)*24,0,20)+(danger?4*danger.threat:0);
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
  fx.tracks.light(towardSun.set(light.position.x-light.target.position.x,light.target.position.z-light.position.z),
    trackLight[climate][0],trackLight[climate][1],scene.fog.far);
  const brushed=rush.update(p,camera,dt,renderer.domElement.height,climate,eco);
  if(brushed){
   // Snow flies where the rider just missed something.
   const dir=angle+p.yaw,reach=brushed.side*(brushed.gap+.5);
   fx.burst(east+Math.cos(dir)*reach,y+.3,-north+Math.sin(dir)*reach,26,Math.sin(dir)*speed*.3,-Math.cos(dir)*speed*.3);
  }
  // The near ground is solid out to about half the fog distance (see the fade in snow.js) wherever
  // the elevation data reaches, so the distant mountains need not be shaded underneath it.
  const hidden=clamp(Math.min(scene.fog.far*.5,edgeDistance(east,north)+40),0,230);
  hills(renderer,camera,orientation,climate,eco,hidden);
  renderer.render(scene,camera);
  lookBehind(p,danger,east,north,y,orientation,hidden);
 }
 // scene and camera let other modules (lift carrier, vehicles, other riders) add their own objects.
 // tracks lets them cut their own tracks in the snow (see src/tracks.js).
 // burst(x,y,z,amount,vx,vz) throws up a puff of loose snow at a point (three.js coordinates).
 const api={draw,load,resize,quality,weather,resetCamera:()=>first=true,scene,camera,onCamera:null,tracks:fx.tracks,burst:fx.burst};
 return api;
}
