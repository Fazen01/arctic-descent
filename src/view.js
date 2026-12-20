import * as T from 'three';
import {sunPosition,sunlightMaps} from './sun.js';
import {clamp,ease,mix,seeded} from './ski.js';
import {contactShadows} from './contact.js';
import {makeRider} from './rider.js';
import {buildMountain,createSky} from './mountain.js';
import {angleDiff,elevation,edgeDistance} from './earth.js';
import {makeRange} from './range.js';
import {createTracks,skiPrints} from './tracks.js';
import {riderVisibility} from './visibility.js';
import {weathers,gust,airColor,auroraPulse} from './weather.js';
import {createSnowfall} from './snowfall.js';
import {snowWeather,snowLamp} from './snow.js';
import {createSpeed,calm} from './speed.js';
import {createAvalancheView,traceSlide,slideAt} from './avalancheview.js';

function effects(scene){
 const n=512,rand=seeded(109);
 const positions=new Float32Array(3*n),spray=new Float32Array(2*n),puffs=[];
 for(let i=0;i<n;i++)puffs.push({age:0});
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));
 g.setAttribute('spray',new T.BufferAttribute(spray,2));
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{resolution:{value:640},tint:{value:new T.Color()}},
  vertexShader:`attribute vec2 spray;uniform float resolution;varying float strength,cloud;
   void main(){
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     strength=spray.y*smoothstep(.35,1.3,gl_Position.w);
     cloud=step(.12,spray.x);
     gl_PointSize=clamp(spray.x*resolution*projectionMatrix[1][1]/max(.5,gl_Position.w),1.,184.);
   }`,
  fragmentShader:`varying float strength,cloud;uniform vec3 tint;
   void main(){
     vec2 q=gl_PointCoord*2.-1.;
     float r=dot(q,q);
     float edge=1.-smoothstep(.21*(1.-cloud),1.,r);
     // Blue light along the dense foot, brighter grains in the sun.
     vec3 shade=mix(vec3(1.),vec3(.65,.78,.96),cloud*smoothstep(-.4,.74,q.y));
     gl_FragColor=vec4(tint*shade,strength*edge*mix(1.,edge,cloud));
   }`
 });
 const snow=new T.Points(g,mat);snow.frustumCulled=false;scene.add(snow);
 const tracks=createTracks(scene,6000,2),skis=skiPrints(tracks),board=tracks.emitter();
 let emit=0;
 const bursts=[];
 // A puff of loose snow thrown up at a point, for example where the rider brushed past a rock.
 function burst(x,y,z,amount,vx=0,vz=0){bursts.push({x,y,z,n:amount,vx,vz})}
 function reset(){
   tracks.reset();emit=0;bursts.length=0;
   puffs.forEach(p=>p.age=0);snow.visible=false;
 }
 function tick(c,p,dt,resolution,climate,limbs,groundAt){
   mat.uniforms.resolution.value=resolution*.5;
   mat.uniforms.tint.value.setRGB(...[[1,1,1],[1,.965,.94],[.95,.98,1],[.53,.71,1]][climate]);
   const {x,y,s,yaw,speed,air,brake,lean}=p;
   // 0 on the groomed piste, 1 in the deep snow beside it.
   const deep=c.powder?c.powder(x,s):clamp((Math.abs(x-c.center(s))-c.span(s)+1)/3,0,1);
   if(air>.03||p.vehicle||p.onLift?.seated||p.crash){skis.lift();board.lift()}   // a vehicle cuts its own tracks (vehicleview.js)
   else{
     const edge=(u,back)=>{
      const xx=x-back*Math.sin(yaw)+u*Math.cos(yaw),z=s-back*Math.cos(yaw)-u*Math.sin(yaw);
      const [wx,wn]=c.xy(xx,z);
      return [wx,c.height(xx,z),-wn];
     };
     if(p.gear==='board'||p.board){
      skis.lift();
      // A board cuts one line on its edge and smears wide when it skids.
      const smear=Math.abs(Math.sin(1.22*brake))*.58+.13*(p.skid||0);
      const half=mix(.087-.048*Math.abs(lean),.16,deep)+smear,u=lean*.1*(1-brake);
      board.mark(edge(u-half,.2),edge(u+half,.2),deep);
     }else{
      board.lift();
      // Repeated passes pack the tow lane even where it crosses powder.
      const onTow=p.onLift&&p.onLift.kind!=='chair'&&p.onLift.phase==='ride';
      skis.mark(limbs,groundAt,onTow?0:deep,p.skid||0);
     }
   }
   const cut=Math.min(1,Math.abs(lean)*.8+brake+p.spring+p.off*.5+.35*(p.skid||0));
   const motor=p.vehicle?.kind==='snowmobile';
   const amount=p.onLift?0:speed*(2.5+24*cut+deep*9+12*(p.down||0))*(motor?.52:1);
   if(air===0)emit+=dt*amount;
   const [east,north]=c.xy(x,s),angle=c.bearing(s);
   const dir=angle+yaw,co=Math.cos(dir),si=Math.sin(dir);
   // Spray leaves the edges at snow level, including on steep pitches
   // where a point at boot height well behind the skis would be buried.
   const dx=c.height(x+.5,s)-c.height(x-.5,s),ds=c.height(x,s+.5)-c.height(x,s-.5);
   const forward=dx*Math.sin(yaw)+ds*Math.cos(yaw),across=dx*Math.cos(yaw)-ds*Math.sin(yaw);
   let lastActive=-1;
   for(let i=0;i<n;i++){
     const a=puffs[i];
     if(a.age<=0&&bursts.length){
      const b=bursts[0];if(--b.n<=0)bursts.shift();
      a.x=b.x+(rand()-.5)*.5;a.y=b.y+rand()*.7;a.z=b.z+(rand()-.5)*.5;a.life=a.age=.3+rand()*.45;
      a.size=rand()<.5?.03+rand()*.05:.2+rand()*.3;
      a.vx=b.vx+(rand()-.5)*4;a.vy=1+rand()*3.4;a.vz=b.vz+(rand()-.5)*4;
      a.drag=0;
     }else if(a.age<=0&&emit>=1){
      emit--;const d=rand()>.5+.38*lean?1:-1;
      const tail=motor?1.16:.15+rand()*.52;
      const lateral=d*(p.gear==='board'?.115+.43*brake:.18+.12*brake);
      a.x=east+lateral*co-tail*si;a.z=-north+tail*co+lateral*si;
      a.y=y+.064+across*lateral-forward*tail;
      const dust=rand()<.47+.16*deep;
      a.life=a.age=.23+rand()*.23+.12*deep;
      a.size=dust?(.31+rand()*.48)*(.42+cut+.21*deep):.011+rand()*.035;
      const side=d*(.46+rand()*(1.2+cut*3.3))-lean*3.7;
      const run=speed*(motor?-.25:.32+rand()*.35);
      a.vy=.58+rand()*(.83+2.25*cut+.92*deep)+forward*run+across*side;
      a.vx=side*co+run*si;a.vz=-run*co+side*si;
      a.drag=dust?3.7:1.55;
     }
     a.age-=dt;
     if(a.age>0){
      lastActive=i;
      const drag=1/(1+dt*a.drag);
      a.vx*=drag;a.vz*=drag;a.vy=a.vy*drag-dt*9.81;
      a.y+=a.vy*dt;a.x+=a.vx*dt;a.z+=a.vz*dt;
      positions[3*i]=a.x;positions[3*i+1]=a.y;positions[3*i+2]=a.z;
      const life=a.age/a.life;
      spray[2*i]=a.size*(1.9-life*1.14);
      spray[2*i+1]=(a.size<.11?.92:.42)*life;
     }else positions[3*i+1]=-3000;
   }
   emit=Math.min(emit,1);
   snow.visible=lastActive>=0;
   g.setDrawRange(0,lastActive+1);
   if(snow.visible)g.attributes.position.needsUpdate=g.attributes.spray.needsUpdate=true;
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
 const shadows=sunlightMaps(),sky=createSky(),snowfall=createSnowfall(scene),hills=makeRange(sky,shadows);
 const hemi=new T.HemisphereLight(0xbddaff,0x8097cb,1.93);
 const light=new T.DirectionalLight(0xffefd2,2.52);
 light.castShadow=true;
 light.shadow.mapSize.set(1536,1536);light.shadow.normalBias=.034;light.shadow.bias=-.00032;
 Object.assign(light.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:.1,far:154});
 light.shadow.camera.updateProjectionMatrix();scene.add(hemi,light,light.target);
 const athlete=makeRider(scene),fx=effects(scene),rush=createSpeed(scene,root),slides=createAvalancheView(scene);
 // The drawn ground at a world point: the course's own surface where it has one, the elevation data elsewhere.
 const groundAt=(east,north)=>{const q=c.nearest(east,north),h=elevation(east,north);return q?c.height(q[0],q[1],h):h};
 // Match the exact diagonal and one-metre grid drawn by terrain.js.
 // Each nearby corner is sampled only once per frame for skis and marks.
 const corners=new Map();
 function corner(e,n){
   const key=e*65536+n;
   if(!corners.has(key))corners.set(key,Math.fround(groundAt(e,n)));
   return corners.get(key);
 }
 function skiGround(e,n){
   if(!c.open)return groundAt(e,n);
   const x=Math.floor(e),y=Math.floor(n),u=e-x,v=n-y;
   const a=corner(x,y),b=corner(x+1,y+1);
   return u>=v?a*(1-u)+b*v+corner(x+1,y)*(u-v):a*(1-v)+b*u+corner(x,y+1)*(v-u);
 }
 const contact=contactShadows(scene);
 const visibility=riderVisibility();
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
  if(c)scene.fog.far=reach();
  resize();
 }
 let exploring=false,orientation=0;
 function weather(condition=0){
   if(!c)return;
   climate=condition?condition-1:exploring?0:c.trail.climate;
   const w=weathers[climate];
   sky.material.uniforms.climate.value=climate;sky.material.uniforms.glow.value=w.glow;
   scene.fog=new T.Fog(w.fog,28,reach());
   light.color.set(w.sun);hemi.color.set(w.air);
   // Bright snow bounces daylight into the underside of jackets,
   // chair seats and helmets. Keep the much weaker night fill.
   hemi.groundColor.set(climate===3?0x8097cb:climate===1?0xd4c0bf:0xd9e5fc);
   light.intensity=w.sunPower;hemi.intensity=w.airPower;
 }
 // How far the near ground is drawn before it fades into the haze.
 const reach=()=>weathers[climate].reach||(eco?255:445);
 function load(course,low,condition,continuous=false){
   if(course!==c){
    disposeTree(group);c=course;group=new T.Group();scene.add(group);tick=buildMountain(c,group,shadows);
   }
   exploring=continuous;
   // Keep the sun in the south-east when changing pistes or riding uphill.
   orientation=exploring?3.13:c.bearing(0);
   sky.rotation.y=-orientation;
   weather(condition);quality(low);fx.reset();rush.reset();slides.reset();first=true;
   if(mirrorOn){mirrorOn=false;mirror.style.display='none'}
 }
 function draw(p,dt,options,elapsed){
  const {s,x,y,air,speed}=p;
  if(debug)Object.assign(debug,{p,c,camera,scene,renderer,view:api,traceSlide,slideAt});
  sky.material.uniforms.time.value=elapsed;
  // The weather of the moment: gusts close the view in during snowfall, the
  // northern lights tint the light on the snow, the wind moves loose snow.
  const w=weathers[climate];
  if(w.reach)scene.fog.far=w.reach*(.8+.36*gust(elapsed));
  hemi.color.copy(airColor(w,elapsed));
  snowWeather.value.set(w.fresh,eco?0:w.blow,w.night,elapsed%3600);   // Performance mode leaves the blowing snow out
  sky.material.uniforms.pulse.value=auroraPulse(elapsed);
  const helmet=options.view===2;
  athlete.root.visible=!helmet;
  corners.clear();
  if(!helmet||(!p.vehicle&&p.gear!=='board'))athlete.update(p,c,skiGround);
  fx.tick(c,p,dt,renderer.domElement.height,climate,athlete.parts.limbs,skiGround);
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
  camera.fov=(helmet?76:57)+kick.fov+p.tuck*1.5+clamp((1.3-camera.aspect)*24,0,20)+(danger?4*danger.threat:0)+(calm?0:3.2*burn);
  camera.updateProjectionMatrix();
  // Optional hook: lets a ride mode (lift, vehicle) place the camera itself.
  api.onCamera?.(camera,p,dt);
  sky.position.copy(camera.position);
  contact(c,p,east,north,angle);
  light.target.position.set(east+12*Math.sin(angle),y-3,-north-12*Math.cos(angle));
  sunPosition(orientation,climate,light.position).multiplyScalar(68).add(light.target.position);
  const visible=visibility(camera,light,renderer.shadowMap.enabled,danger?.show);
  tick(s,elapsed,eco,x,p.onLift,visible);
  api.onRiders?.(visible);
  fx.tracks.light(towardSun.set(light.position.x-light.target.position.x,light.target.position.z-light.position.z),
    trackLight[climate][0],trackLight[climate][1],scene.fog.far);
  // The rider's lamp points the way the rider faces.
  snowLamp.value.set(east,-north,Math.sin(angle+p.yaw),-Math.cos(angle+p.yaw));
  const brushed=rush.update(p,camera,dt,renderer.domElement.height,climate,eco);
  snowfall.update(elapsed,camera,rush.velocity,renderer.domElement.height,climate===2?1:0,eco);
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
 const api={draw,load,resize,quality,weather,resetCamera:()=>first=true,scene,camera,onCamera:null,onRiders:null,tracks:fx.tracks,burst:fx.burst};
 return api;
}
