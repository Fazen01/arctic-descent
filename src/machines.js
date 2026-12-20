// The models of the machines the player rides: the snowmobile and the steering sled.
// vehicleview.js places them on the slope and draws their tracks; rider.js seats the rider on
// them using `mounts`. In a machine's own frame -z is forward, +x is to the right and the
// origin is on the snow under the seat.
import * as T from 'three';

const {PI,sin,cos,abs,sign,min,max}=Math;
const up=new T.Vector3(0,1,0);

// Where the rider touches each machine, in the machine's frame:
//  hip    the middle of the pelvis when seated
//  foot   the right foot's sole (the left mirrors it)
//  grip   the right hand, before the steering turns it about `pivot` by `swing` radians per unit of steer
//  bow    how far the back leans (negative forward), lean: how much of the turn the body leans into
export const mounts={
 snowmobile:{hip:[0,.775,.4],foot:[.3,.29,-.14],grip:[.3,1.03,-.13],pivot:[0,.74,-.22],axis:[0,1,0],swing:-.5,bow:-.36,lean:.5,knee:[.25,1,-.5]},
 sled:{hip:[0,.43,.24],foot:[.25,.2,-.4],grip:[.118,.535,-.262],pivot:[0,.5,-.3],axis:[0,.81,.59],swing:-1.5,bow:.1,lean:.3,knee:[.55,1,-.2]}
};

const materials=new Map();
function mat(color,o={}){
 const key=color+JSON.stringify(o);
 if(!materials.has(key))materials.set(key,new T.MeshPhongMaterial({color,flatShading:true,shininess:14,specular:0x1c1c1c,...o}));
 return materials.get(key);
}
const boxGeo=new T.BoxGeometry(),rodGeo=new T.CylinderGeometry(1,1,1,8),wheelGeo=new T.CylinderGeometry(1,1,1,10);
function add(parent,geometry,material,shadow=true){
 const m=new T.Mesh(geometry,material);m.castShadow=shadow;parent.add(m);return m;
}
function box(parent,color,x,y,z,w,h,d,o){
 const m=add(parent,boxGeo,mat(color,o));m.position.set(x,y,z);m.scale.set(w,h,d);return m;
}
const dir=new T.Vector3();
function rod(parent,color,a,b,r,o){
 const m=add(parent,rodGeo,mat(color,o)),from=new T.Vector3(...a),to=new T.Vector3(...b);
 dir.subVectors(to,from);const length=dir.length();
 m.position.lerpVectors(from,to,.5);m.scale.set(r,length,r);m.quaternion.setFromUnitVectors(up,dir.divideScalar(length));
 return m;
}
// A tube bent through several points.
function tube(parent,color,points,r,o){for(let i=1;i<points.length;i++)rod(parent,color,points[i-1],points[i],r,o)}
// A body panel: rounded cross-sections [z, half width, bottom, top, squareness] joined along z.
// squareness 1 is an ellipse, nearer 0 a box with rounded corners.
export function hull(sections,n=12,squareness=.5){
 const verts=[],tri=[];
 sections.forEach(([z,w,y0,y1,e=squareness],j)=>{
  for(let i=0;i<n;i++){
   const a=(i+.5)/n*2*PI,c=cos(a),s=sin(a);
   verts.push(w*sign(c)*abs(c)**e,(y0+y1)/2+(y1-y0)/2*sign(s)*abs(s)**e,z);
   if(j){const l=j*n+i,o=j*n+(i+1)%n;tri.push(l-n,l,o-n,l,o,o-n)}
  }
 });
 const last=(sections.length-1)*n;
 for(let i=1;i<n-1;i++)tri.push(0,i,i+1,last,last+i+1,last+i);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);geo.computeVertexNormals();
 return geo;
}
const panel=(parent,color,sections,o)=>add(parent,hull(sections),mat(color,{side:T.DoubleSide,...o}));
// A ski or runner lying along z with its tip turned up at the front (-z).
function runner(length,width,rise=.11,thick=.028){
 const verts=[],tri=[],n=12,w=width/2;
 for(let i=0;i<=n;i++){
  const u=i/n,z=length*(u-.42),front=max(0,(.2-u)/.2),y=rise*front*front,taper=1-.55*front*front;
  verts.push(-w*taper,y+thick,z,w*taper,y+thick,z,-w*taper,y,z,w*taper,y,z);
  if(!i)continue;
  const k=i*4;
  for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])tri.push(k+a-4,k+a,k+b,k+a-4,k+b,k+b-4);
 }
 tri.push(0,2,1,1,2,3,n*4,n*4+1,n*4+2,n*4+1,n*4+3,n*4+2);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);geo.computeVertexNormals();
 return geo;
}

// Fuses the parts of each stiff piece of a model that share a material into one mesh, so a
// machine is drawn in a dozen steps instead of a hundred. Parts listed in `loose` move on their own.
const point=new T.Vector3();
function fuse(group,loose=[]){
 for(const child of [...group.children])if(child.isGroup)fuse(child,loose);
 const sets=new Map();
 for(const m of group.children)if(m.isMesh&&!loose.includes(m)){if(!sets.has(m.material))sets.set(m.material,[]);sets.get(m.material).push(m)}
 for(const [material,parts] of sets){
  if(parts.length<2)continue;
  const position=[],index=[];
  for(const m of parts){
   m.updateMatrix();
   const p=m.geometry.attributes.position,start=position.length/3;
   for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(m.matrix);position.push(point.x,point.y,point.z)}
   if(m.geometry.index)for(const i of m.geometry.index.array)index.push(i+start);else for(let i=0;i<p.count;i++)index.push(i+start);
   group.remove(m);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setIndex(index);geometry.computeVertexNormals();
  add(group,geometry,material);
 }
}
const yellow=0xffc21a,amber=0xf29d12,black=0x10161d,dark=0x1d2935,slate=0x2b3847,steel=0x8a97a6,red=0xd8321f,rubber=0x1a2029;

// The snowmobile: track and tunnel, a long seat, the engine cowl with its headlight and
// windshield, handlebars, and two steered skis on sprung wishbones.
export function makeSnowmobile(){
 const group=new T.Group(),body=new T.Group();group.add(body);
 // The track and the rails it runs on.
 panel(group,rubber,[[-.24,.17,.15,.3,.3],[-.1,.19,.02,.33,.3],[1.2,.19,.02,.33,.3],[1.34,.17,.13,.3,.3]]);
 // A single instanced belt. The paddles wrap around both idlers,
 // including the visible back of the track below the mud flap.
 const belt=new T.InstancedMesh(boxGeo,mat(0x37434d),32);
 const pad=new T.Object3D(),radius=.145,run=1.28,arc=PI*radius;
 pad.scale.set(.405,.038,.046);belt.castShadow=true;group.add(belt);
 const idlers=[];
 for(const side of [-1,1]){
  box(group,steel,side*.2,.09,.55,.02,.035,1.15);
  for(const z of [.0,.38,.76]){const w=add(group,wheelGeo,mat(slate));w.position.set(side*.205,.1,z);w.scale.set(.075,.03,.075);w.rotation.z=PI/2}
  const wheel=new T.Group();wheel.position.set(side*.207,.162,1.19);group.add(wheel);
  idlers.push(wheel);
  rod(wheel,rubber,[-.021,0,0],[.021,0,0],.124);
  rod(wheel,steel,[-.026,0,0],[.026,0,0],.086);
  for(let i=0;i<5;i++){
    const y=.057*sin(i*2*PI/5),z=.057*cos(i*2*PI/5);
    rod(wheel,rubber,[0,y,z],[side*.03,y,z],.019);
  }
 }
 // Tunnel, running boards with toe stops, rear bumper, tail light and snow flap.
 box(body,dark,0,.36,.62,.5,.07,1.5);
 for(const side of [-1,1]){
  box(body,dark,side*.31,.27,.2,.17,.03,1.12);
  box(body,slate,side*.31,.285,.2,.13,.012,1.0);
  box(body,dark,side*.31,.33,-.4,.17,.03,.2).rotation.x=.9;
  box(body,dark,side*.39,.31,.2,.02,.09,1.1);
  for(let i=0;i<11;i++)box(body,steel,side*.31,.3,-.28+i*.095,.142,.014,.026).rotation.y=.22*side;
  tube(body,amber,[[side*.39,.32,-.28],[side*.39,.32,.7],[side*.235,.38,1.25]],.017);
  for(let i=0;i<5;i++)box(body,steel,.258*side,.36,.71+i*.134,.015,.029,.03);
  tube(body,black,[[side*.2,.42,1.28],[side*.26,.5,1.42],[0,.5,1.46]],.016);
 }
 // Radiused rear cowling, tail lamp and ribbed mud flap.
 panel(body,yellow,[[.83,.218,.36,.45],[1.09,.212,.36,.55],[1.32,.194,.36,.47],[1.4,.158,.36,.41]]);
 box(body,black,0,.431,1.38,.297,.102,.069);
 const light=box(body,red,0,.433,1.421,.246,.054,.03,{emissive:0x841207});
 light.material=light.material.clone();
 for(let i=-3;i<=3;i++)box(body,steel,i*.034,.435,1.437,.004,.046,.006);
 const flap=new T.Group();body.add(flap);flap.position.set(0,.37,1.4);
 box(flap,black,0,-.139,0,.43,.294,.025);
 for(let i=-3;i<=3;i++)box(flap,slate,i*.052,-.15,.016,.018,.22,.009);
 // The seat, rising to a backrest.
 panel(body,black,[[-.02,.16,.38,.6,.6],[.25,.2,.38,.66,.6],[.75,.21,.38,.665,.6],[.98,.2,.4,.74,.6],[1.12,.17,.46,.79,.7],[1.2,.12,.56,.76,.8]]);
 panel(body,slate,[[.1,.15,.64,.675,.7],[.5,.17,.655,.69,.7],[.85,.16,.66,.695,.7]]);
 // Belly pan and engine cowl, two-tone, tapering to the nose.
 panel(body,dark,[[.05,.27,.2,.42,.4],[-.3,.31,.17,.42,.4],[-.75,.3,.17,.4,.4],[-1.1,.22,.2,.38,.5],[-1.25,.12,.26,.36,.6]]);
 panel(body,yellow,[[.06,.24,.38,.66,.55],[-.2,.3,.36,.77,.55],[-.5,.33,.35,.76,.5],[-.85,.31,.34,.64,.5],[-1.1,.23,.33,.5,.55],[-1.24,.11,.34,.42,.7]]);
 panel(body,amber,[[-.3,.335,.4,.5,.4],[-.6,.345,.39,.5,.4],[-.9,.3,.38,.47,.4]]);
 for(const side of [-1,1]){
  tube(body,steel,[[side*.164,.603,.03],[side*.204,.641,.24],[side*.21,.65,.79],[side*.179,.733,1.]],.007);
  tube(body,dark,[[side*.23,.47,.02],[side*.321,.555,-.31],[side*.33,.521,-.68],[side*.26,.472,-1.02]],.033);
  tube(body,steel,[[side*.25,.426,.012],[side*.34,.514,-.31],[side*.334,.488,-.71]],.009);
  for(let i=0;i<3;i++)box(body,black,side*.325,.6-i*.02,-.34-i*.1,.03,.1,.035).rotation.x=-.5;   // cooling vents
  box(body,black,side*.2,.47,-1.19,.14,.05,.08,{emissive:0x111111});
  box(body,0xfff3c0,side*.13,.47,-1.215,.13,.06,.03,{emissive:0xd9c060});                        // headlights
 }
 box(body,black,0,.64,.03,.3,.1,.1);                                                             // console
 // Swept smoked screen with a rubber rim and twin recessed dials.
 const screen=[],lip=[];
 for(let i=-8;i<=8;i++){
   const f=i/8,x=.274*f,y=1.071-.116*f*f,z=-.49+.135*f*f;
   screen.push(x,.737-.043*f*f,z-.184,x,y,z);
   lip.push([x,y,z]);
 }
 const glass=new T.BufferGeometry(),indices=[];
 for(let i=0;i<32;i+=2)indices.push(i,i+1,i+2,i+1,i+3,i+2);
 glass.setIndex(indices);glass.setAttribute('position',new T.Float32BufferAttribute(screen,3));glass.computeVertexNormals();
 add(body,glass,mat(0x7096ae,{transparent:true,opacity:.49,side:T.DoubleSide,shininess:66}),false);
 tube(body,black,lip,.008);
 for(const side of [-1,1]){
   const x=.072*side;
   rod(body,black,[x,.736,-.388],[x,.828,-.319],.071);
   rod(body,steel,[x,.828,-.319],[x,.834,-.314],.057);
   rod(body,dark,[x,.834,-.314],[x,.837,-.311],.05);
   rod(body,amber,[x,.846,-.3],[x+side*.029,.855,-.313],.005);
 }
 box(body,black,0,.775,-.44,.52,.03,.04);
 tube(body,black,[[-.2,.34,-1.2],[-.24,.3,-1.3],[.24,.3,-1.3],[.2,.34,-1.2]],.018);             // front bumper
 // Steering post, handlebar, grips and hand guards. They turn together.
 const steering=new T.Group();steering.position.set(...mounts.snowmobile.pivot);body.add(steering);
 rod(steering,black,[0,-.1,-.03],[0,.24,.07],.026);
 box(steering,black,0,.26,.08,.14,.05,.07);
 rod(steering,slate,[-.25,.29,.09],[.25,.29,.09],.017);
 for(const side of [-1,1]){
  rod(steering,rubber,[side*.23,.29,.09],[side*.36,.29,.09],.025);
  box(steering,black,side*.3,.3,.02,.15,.09,.02).rotation.y=side*.25;
  rod(steering,steel,[side*.2,.3,.07],[side*.3,.31,.04],.007);
 }
 // Wishbones, spring and ski on each side.
 const skis=[];
 for(const side of [-1,1]){
  for(const [z,y] of [[-.72,.3],[-1.02,.3],[-.74,.42],[-1.,.42]])rod(body,steel,[side*.22,y,z],[side*.5,y>.4?.3:.16,-.9],.016);
  rod(body,slate,[side*.25,.56,-.84],[side*.47,.2,-.9],.02);
  const spring=[];
  for(let i=0;i<=56;i++){
    const t=i/56;
    spring.push([side*(.29+.14*t+.03*cos(i*.78)),.5-.23*t+.019*cos(i*.78),-.85-.04*t+.033*sin(i*.78)]);
  }
  tube(body,yellow,spring,.009);
  const ski=new T.Group();ski.position.set(side*.5,0,-.9);group.add(ski);
  add(ski,runner(1.08,.15,.13),mat(black));
  box(ski,steel,0,-.006,.12,.02,.02,.6);                                                         // wear bar
  box(ski,slate,0,.09,0,.045,.14,.09);                                                           // spindle
  tube(ski,slate,[[0,.03,-.28],[0,.13,-.33],[0,.15,-.47]],.012);                                // loop at the tip
  skis.push(ski);
 }
 // V is p.vehicle (vehicles.js), time the run's clock.
 function set(V,time=0){
  steering.rotation.y=mounts.snowmobile.swing*V.steer;
  const compression=V.compression||0;
  for(const ski of skis){
    ski.rotation.y=-(V.lock??V.steer*.45);
    ski.rotation.x=max(-.09,min(.14,1.5*compression));
  }
  const length=2*(run+arc),beltTravel=V.belt??V.travel??0,travel=(beltTravel%length+length)%length;
  for(const wheel of idlers)wheel.rotation.x=-beltTravel/radius;
  for(let i=0;i<belt.count;i++){
    const s=(travel+length*i/belt.count)%length;
    const rear=s>run&&s<run+arc,front=s>2*run+arc;
    const angle=rear?(s-run)/radius:front?PI+(s-2*run-arc)/radius:s<run?0:PI;
    const z=rear?run:front?0:s<run?s:2*run+arc-s;
    pad.position.set(0,.162-radius*cos(angle),z-.09+radius*sin(angle));
    pad.rotation.x=-angle;pad.updateMatrix();belt.setMatrixAt(i,pad.matrix);
  }
  belt.instanceMatrix.needsUpdate=true;
  light.material.emissiveIntensity=.85+(V.brake||0)*4;
  flap.rotation.x=-.18-.38*(V.throttle||0)-.055*sin(time*19)*Math.min(1,abs(V.v||0)*.1);
  // The body squats on its springs under power, dips under braking and trembles with the engine.
  body.rotation.x=.035*(V.throttle||0)-.04*(V.brake||0);
  body.position.y=-compression+.0025*sin(time*70)*(.4+.6*(V.throttle||0));
 }
 fuse(group,[belt,light]);
 return {group,set};
}

// The steering sled: two runners and a steered front ski, a moulded seat on a tube frame,
// a steering wheel, foot rests and brake claws that dig into the snow.
export function makeSled(){
 const group=new T.Group(),tilt=new T.Group();group.add(tilt);
 const frame=0xd8321f;
 const fork=new T.Group(),wheel=new T.Group(),claws=[];
 for(const side of [-1,1]){
  const ski=add(tilt,runner(.95,.085,.09,.024),mat(black));ski.position.set(side*.25,0,.2);
  box(tilt,frame,side*.25,.03,.22,.035,.015,.62);
  // Legs from the runners up to the seat, and the side rails running forward to the steering head.
  tube(tilt,frame,[[side*.25,.03,-.02],[side*.17,.26,.06],[side*.17,.26,.44],[side*.25,.03,.52]],.017);
  tube(tilt,frame,[[side*.17,.26,.06],[side*.06,.21,-.5]],.017);
  // Foot rests.
  rod(tilt,steel,[side*.05,.2,-.4],[side*.31,.17,-.4],.015);
  box(tilt,rubber,side*.25,.185,-.4,.13,.02,.08);
  // Brake claws beside the seat: they swing down into the snow.
  const claw=new T.Group();claw.position.set(side*.31,.2,.1);tilt.add(claw);
  rod(claw,steel,[0,0,0],[0,.16,-.03],.013);
  rod(claw,rubber,[0,.16,-.03],[0,.25,-.03],.021);
  box(claw,steel,0,-.08,.05,.03,.17,.05);
  claws.push(claw);
 }
 rod(tilt,frame,[-.17,.26,.44],[.17,.26,.44],.017);
 // Moulded seat with a low back.
 panel(tilt,black,[[-.02,.17,.265,.31,.4],[.2,.21,.26,.325,.4],[.42,.2,.265,.34,.4],[.5,.19,.29,.5,.45],[.54,.15,.36,.52,.6]]);
 panel(tilt,slate,[[.04,.15,.31,.33,.5],[.36,.17,.32,.345,.5]]);
 // Steering: the front ski, its fork and the column turn together; the wheel also spins.
 fork.position.set(0,0,-.56);tilt.add(fork);
 add(fork,runner(.62,.095,.09,.024),mat(black)).position.z=.06;
 box(fork,frame,0,.03,.08,.04,.015,.36);
 rod(fork,steel,[0,.03,.04],[0,.21,.05],.02);
 box(tilt,frame,0,.21,-.51,.09,.05,.07);
 rod(tilt,steel,[0,.21,-.51],[0,.5,-.3],.019);
 wheel.position.set(...mounts.sled.pivot);wheel.rotation.x=-.63;tilt.add(wheel);
 const rim=add(wheel,new T.TorusGeometry(.125,.019,6,18),mat(black));rim.rotation.x=PI/2;
 for(const a of [0,2.1,4.2])rod(wheel,steel,[0,0,0],[sin(a)*.12,0,cos(a)*.12],.011);
 const hub=add(wheel,wheelGeo,mat(frame));hub.scale.set(.03,.03,.03);
 // V is p.vehicle (vehicles.js); tip is -1..1, how far a hard turn has lifted the inside runner.
 function set(V,time=0,tip=0){
  fork.rotation.y=-V.steer*.5;
  wheel.rotation.y=mounts.sled.swing*V.steer;
  for(const claw of claws)claw.rotation.x=-(V.brake||0)*.85;
  tilt.rotation.z=-tip*.3;
 }
 fuse(group);
 return {group,set};
}
