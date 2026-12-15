// The look of an avalanche: the crown where the slab broke away, the flowing snow with its
// rolling front, the powder cloud above and ahead of it, tumbling blocks and the debris left
// behind. The slide itself (where it runs and how fast) is the mountain agent's logic; this
// file only draws the state it is given and never moves the terrain.
//
// The slide is a line down the fall line with a width:
//   {state:'crack'|'run'|'settle'|'done', time, path:[{east,north,width}], step, head, tail, speed, depth}
// path runs from the crown downhill with `step` metres between points; width is the half width
// there. head and tail are metres along the path: the front, and the upper end of the snow that
// is still moving. Everything above the tail has come to rest.
import * as T from 'three';
import {elevation,covered} from './earth.js';
import {clamp,ease,mix,seeded} from './ski.js';

const {sin,cos,sqrt,abs,min,max,hypot,exp,floor,PI}=Math;

// Where a point lies in a slide: `along` metres down the path, `across` metres to the right of
// its centre line, `width` the half width there, `ahead` metres still to go before the front
// arrives (negative once it has passed), and `inside` when the moving snow covers the point.
export function slideAt(slide,east,north){
 const {path,step}=slide;
 let best=Infinity,at=0;
 for(let i=0;i<path.length;i++){
  const d=(path[i].east-east)**2+(path[i].north-north)**2;
  if(d<best){best=d;at=i}
 }
 const a=path[max(0,at-1)],b=path[min(path.length-1,at+1)],p=path[at];
 const length=hypot(b.east-a.east,b.north-a.north)||1,tx=(b.east-a.east)/length,ty=(b.north-a.north)/length;
 const along=at*step+(east-p.east)*tx+(north-p.north)*ty,across=(east-p.east)*ty-(north-p.north)*tx;
 const f=clamp(along/step,0,path.length-1),i=min(path.length-2,floor(f)),width=mix(path[i].width,path[i+1].width,f-i);
 const within=abs(across)<=width&&along>=0&&along<=(path.length-1)*step;
 return {along,across,width,ahead:along-slide.head,inside:within&&along<=slide.head&&along>=slide.tail,covered:within&&along<=slide.head};
}

// A path for a slide released at a point: it follows the steepest way down the real ground,
// widens as it goes and ends where the ground levels out (less than `runout` of drop per metre
// over 40 m), at the edge of the elevation data or after `length` metres.
// For previews and tests; the mountain agent's own release logic may differ.
export function traceSlide(east,north,{length=600,step=5,width=18,spread=.05,runout=.1,ground=elevation}={}){
 const path=[],heights=[],back=Math.round(40/step);
 let e=east,n=north,de=0,dn=0;
 for(let d=0;d<=length;d+=step){
  path.push({east:e,north:n,width:width+spread*d});heights.push(ground(e,n));
  if(heights.length>back&&heights.at(-1-back)-heights.at(-1)<runout*40)break;
  // The slope over a few metres, so the line does not catch on every small bump.
  const gx=(ground(e+4,n)-ground(e-4,n))/8,gy=(ground(e,n+4)-ground(e,n-4))/8,g=hypot(gx,gy);
  if(g>1e-4){de=mix(de,-gx/g,.5);dn=mix(dn,-gy/g,.5)}
  const l=hypot(de,dn);
  if(l<1e-4)break;
  e+=de/l*step;n+=dn/l*step;
  if(!covered(e,n,20))break;
 }
 return path;
}

const acrossCount=23,puffCount=240,blockCount=220;
// A soft grey noise texture shared by every cloud.
let cloudTexture=null;
function noiseTexture(){
 if(cloudTexture)return cloudTexture;
 const size=64,rand=seeded(4471),coarse=Array.from({length:3},(_,o)=>{const n=4<<o;return {n,v:Float32Array.from({length:n*n},rand)}});
 const data=new Uint8Array(size*size);
 const smooth=u=>u*u*(3-2*u);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let sum=0,weight=0;
  coarse.forEach(({n,v},o)=>{
   const fx=x/size*n,fy=y/size*n,ix=floor(fx),iy=floor(fy),u=smooth(fx-ix),w=smooth(fy-iy);
   const at=(i,j)=>v[((j+n)%n)*n+(i+n)%n];
   sum+=mix(mix(at(ix,iy),at(ix+1,iy),u),mix(at(ix,iy+1),at(ix+1,iy+1),u),w)/(1<<o);weight+=1/(1<<o);
  });
  data[y*size+x]=255*sum/weight;
 }
 cloudTexture=new T.DataTexture(data,size,size,T.RedFormat);
 cloudTexture.wrapS=cloudTexture.wrapT=T.RepeatWrapping;cloudTexture.magFilter=cloudTexture.minFilter=T.LinearFilter;cloudTexture.needsUpdate=true;
 return cloudTexture;
}

// Light and shade of the cloud and the blocks in each kind of weather (clear, low sun, snowfall, night).
const cloudLight=[[0xffffff,0xa9c0e0],[0xfff1de,0xa7a9d6],[0xf2f6ff,0xb4c6dc],[0x7f9fdc,0x17264c]].map(pair=>pair.map(c=>new T.Color(c)));

export function createAvalancheView(scene){
 const group=new T.Group();group.visible=false;scene.add(group);
 const rand=seeded(9973);
 // The flowing snow and the debris: one sheet draped over the whole path, lifted where there is snow on it.
 const sheetMaterial=new T.MeshLambertMaterial({vertexColors:true});
 let sheet=null,rows=0,lines=0,gap=1,ground=null,seeds=null,slide=null,total=0;
 // The crown: the wall left where the slab broke off.
 const crownMaterial=new T.MeshLambertMaterial({color:0x9db9de,side:T.DoubleSide,flatShading:true});
 let crown=null;
 // Blocks of snow carried along and left behind.
 const blockGeometry=new T.IcosahedronGeometry(1,0);
 {
  const p=blockGeometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*(1+.3*sin(i*2.1)),p.getY(i)*(.7+.2*cos(i*1.3)),p.getZ(i)*(1+.25*sin(i*.7+1)));
  blockGeometry.computeVertexNormals();
 }
 const blocks=new T.InstancedMesh(blockGeometry,new T.MeshLambertMaterial({color:0xeef5ff,flatShading:true}),blockCount);
 blocks.castShadow=true;blocks.frustumCulled=false;group.add(blocks);
 const blockData=Array.from({length:blockCount},()=>({rest:rand(),side:rand()*2-1,size:.25+rand()*rand()*1.5,travel:20+rand()*70,spin:rand()*6.28,axis:new T.Vector3(rand()-.5,rand()-.5,rand()-.5).normalize()}));
 // The powder cloud: soft billboards that swell and thin out.
 const quad=new T.InstancedBufferGeometry();
 quad.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 quad.setIndex([0,1,2,0,2,3]);
 const centre=new Float32Array(puffCount*3),look=new Float32Array(puffCount*4);
 quad.setAttribute('centre',new T.InstancedBufferAttribute(centre,3));
 quad.setAttribute('look',new T.InstancedBufferAttribute(look,4));   // size, strength, turn, shade
 quad.instanceCount=puffCount;
 const cloudMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,
  uniforms:{map:{value:noiseTexture()},light:{value:new T.Color()},shade:{value:new T.Color()},fogColor:{value:new T.Color()},fogFar:{value:445}},
  vertexShader:`attribute vec3 centre;attribute vec4 look;varying vec2 at;varying vec4 puff;varying float depth;
   void main(){
    vec4 mv=viewMatrix*vec4(centre,1.);
    float c=cos(look.z),s=sin(look.z);
    mv.xy+=mat2(c,s,-s,c)*position.xy*look.x;
    at=position.xy;puff=look;depth=-mv.z;
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:`uniform sampler2D map;uniform vec3 light;uniform vec3 shade;uniform vec3 fogColor;uniform float fogFar;
   varying vec2 at;varying vec4 puff;varying float depth;
   void main(){
    float billow=texture2D(map,at*.31+puff.z).r,fine=texture2D(map,at*.83-puff.z*.7).r;
    float body=1.-smoothstep(.25,1.,length(at)+(billow-.5)*.75+(fine-.5)*.25);
    // Lit from above: the top of each billow is bright, its underside in blue shadow.
    float lit=clamp(.55+.45*at.y+.5*(billow-.5)+puff.w,0.,1.);
    vec3 color=mix(shade,light,lit);
    float far=smoothstep(fogFar*.55,fogFar,depth);
    // Close to the eye a puff thins out so the rider is never blinded by one flat square.
    float alpha=body*puff.y*(1.-far)*smoothstep(.6,5.,depth);
    if(alpha<.004)discard;
    gl_FragColor=vec4(mix(color,fogColor,far*.6),alpha);
    #include <colorspace_fragment>
   }`});
 const cloud=new T.Mesh(quad,cloudMaterial);cloud.frustumCulled=false;cloud.renderOrder=3;group.add(cloud);
 const puffs=Array.from({length:puffCount},()=>({age:0,life:0}));
 let spawn=0;

 const tangent=i=>{
  const a=slide.path[max(0,i-1)],b=slide.path[min(rows-1,i+1)],l=hypot(b.east-a.east,b.north-a.north)||1;
  return [(b.east-a.east)/l,(b.north-a.north)/l];
 };
 // A point of the path between its stored points: [east, north, half width, tangent east, tangent north].
 function along(d){
  const f=clamp(d/slide.step,0,rows-1.001),i=floor(f),t=f-i,a=slide.path[i],b=slide.path[i+1],[tx,ty]=tangent(i);
  return [mix(a.east,b.east,t),mix(a.north,b.north,t),mix(a.width,b.width,t),tx,ty];
 }
 // Builds the sheet for a new path. height(east,north) is the drawn ground.
 function adopt(next,height){
  release();
  slide=next;rows=slide.path.length;total=(rows-1)*slide.step;
  // The sheet has a line of points every two metres or so, however far apart the path's own points are.
  lines=min(700,floor(total/2.2)+1);gap=total/(lines-1);
  const count=lines*acrossCount,position=new Float32Array(count*3),color=new Float32Array(count*3),index=[];
  ground=new Float32Array(count);seeds=new Float32Array(count);
  for(let i=0;i<lines;i++){
   const [pe,pn,width,tx,ty]=along(i*gap),p={east:pe,north:pn,width};
   for(let j=0;j<acrossCount;j++){
    // A ragged edge: the outermost points wander in and out.
    const k=i*acrossCount+j,u=j/(acrossCount-1)*2-1,wobble=1+.13*sin(i*.31+j)+.1*sin(i*.12);
    const e=p.east+ty*u*p.width*wobble,n=p.north-tx*u*p.width*wobble;
    position[k*3]=e;position[k*3+2]=-n;ground[k]=height(e,n);position[k*3+1]=ground[k]-2;
    seeds[k]=rand();
    if(i&&j)index.push(k-acrossCount-1,k-acrossCount,k-1,k-acrossCount,k,k-1);
   }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(position,3));
  geometry.setAttribute('color',new T.BufferAttribute(color,3));
  geometry.setAttribute('normal',new T.BufferAttribute(new Float32Array(count*3),3));
  geometry.setIndex(index);
  sheet=new T.Mesh(geometry,sheetMaterial);sheet.frustumCulled=false;sheet.receiveShadow=true;group.add(sheet);
  // The crown wall across the top of the path, a little ragged.
  const first=slide.path[0],[tx,ty]=tangent(0),wall=[],faces=[],n=24;
  for(let j=0;j<=n;j++){
   const u=j/n*2-1,back=(1-u*u)*first.width*.35+sin(j*2.3)*.8,e=first.east+ty*u*first.width*1.05-tx*back,nn=first.north-tx*u*first.width*1.05-ty*back;
   const h=height(e,nn),tall=(.55+.5*rand())*sqrt(max(.05,1-u*u*.8));
   wall.push(e+tx*.5,h-.15,-(nn+ty*.5),e,h+tall,-nn);
   if(j)faces.push(j*2-2,j*2-1,j*2,j*2,j*2-1,j*2+1);
  }
  const wallGeometry=new T.BufferGeometry();
  wallGeometry.setAttribute('position',new T.Float32BufferAttribute(wall,3));wallGeometry.setIndex(faces);wallGeometry.computeVertexNormals();
  crown=new T.Mesh(wallGeometry,crownMaterial);crown.frustumCulled=false;group.add(crown);
  for(const p of puffs)p.age=0;
  spawn=0;
 }
 function release(){
  for(const mesh of [sheet,crown])if(mesh){group.remove(mesh);mesh.geometry.dispose()}
  sheet=crown=null;slide=null;
 }
 const matrix=new T.Matrix4(),quaternion=new T.Quaternion(),place=new T.Vector3(),scale=new T.Vector3(),white=new T.Color();
 // Call every frame. slide is the state described at the top of this file, or null when there is
 // no avalanche. height(east,north) is the drawn ground; fog is the scene's fog.
 function update(next,dt,height=elevation,climate=0,fog=null){
  if(!next||!next.path||next.path.length<2||!(next.step>0)){
   if(group.visible){group.visible=false;release()}
   return;
  }
  if(next.path!==slide?.path)adopt(next,height);
  slide=next;group.visible=true;
  const {state,time=0,step}=slide,depth=slide.depth||2,head=clamp(+slide.head||0,0,total),tail=clamp(min(+slide.tail||0,head),0,total);
  const running=state==='run',speed=slide.speed||0;
  // --- The sheet ---
  const position=sheet.geometry.attributes.position,color=sheet.geometry.attributes.color,normal=sheet.geometry.attributes.normal;
  const [light,shade]=cloudLight[climate]||cloudLight[0];
  for(let i=0;i<lines;i++){
   const d=i*gap;
   for(let j=0;j<acrossCount;j++){
    const k=i*acrossCount+j,u=j/(acrossCount-1)*2-1,seed=seeds[k],round=max(0,1-u*u)**.7;
    // The front is a tongue: ahead in the middle, with lobes along it.
    const front=head-d-(u*u*.3*slide.path[0].width+2.4*sin(u*9+1.3)+1.4*sin(u*23+.4)+3.8);
    let h=-2,tone=1;
    if(front>-gap){
     // Still moving: a steep rolling front, waves running down the flow behind it, churned all over.
     const moving=ease(tail-12,tail+4,d);
     const wave=.5+.5*sin(front*.42-time*5.5+u*2.)*cos(front*.17+u*4+time*2.2),boil=.5+.5*sin(time*(4+7*seed)+seed*40);
     const flow=depth*(1-exp(-max(0,front)/2.6))*(.5+.3*wave+.75*boil*seed)+depth*.55*exp(-max(0,front)/7);
     // Come to rest: a scoured, furrowed track below the crown, piled in lumps toward the runout.
     const lump=seed*seed,furrow=.5+.5*sin(u*17+sin(d*.05)*2);
     const pile=depth*((.1+.62*ease(.25,1,d/max(1,head)))*(.3+1.7*lump)+.1*furrow)*ease(0,7,front);
     h=mix(pile,flow,moving)*round*ease(-gap,gap*.6,front)-.1;
     tone=mix(.55+.45*lump+.1*furrow,.55+.2*wave+.4*boil*seed,moving)-.12*(1-round);
    }
    position.array[k*3+1]=ground[k]+h;
    white.copy(shade).lerp(light,clamp(tone,0,1));
    color.array[k*3]=white.r;color.array[k*3+1]=white.g;color.array[k*3+2]=white.b;
   }
  }
  // Smooth shading from the heights of the neighbouring points.
  const P=position.array,N=normal.array;
  for(let i=0;i<lines;i++)for(let j=0;j<acrossCount;j++){
   const k=i*acrossCount+j,a=(i?k-acrossCount:k)*3,b=(i<lines-1?k+acrossCount:k)*3,l=(j?k-1:k)*3,r=(j<acrossCount-1?k+1:k)*3;
   // Two edges across the point: down the path and across it. Their cross product points up.
   const ax=P[b]-P[a],ay=P[b+1]-P[a+1],az=P[b+2]-P[a+2],bx=P[r]-P[l],by=P[r+1]-P[l+1],bz=P[r+2]-P[l+2];
   let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
   if(ny<0){nx=-nx;ny=-ny;nz=-nz}
   const length=hypot(nx,ny,nz)||1;
   N[k*3]=nx/length;N[k*3+1]=ny/length;N[k*3+2]=nz/length;
  }
  position.needsUpdate=color.needsUpdate=normal.needsUpdate=true;
  crown.visible=true;
  // --- Blocks: each waits at its place on the path until the front reaches it, tumbles along
  // for a while and comes to rest.
  blockData.forEach((b,i)=>{
   const rest=b.rest*total*.92,passed=head-rest;
   if(passed<=0||state==='crack'){matrix.makeScale(0,0,0);blocks.setMatrixAt(i,matrix);return}
   const moved=min(b.travel,passed*.72),d=min(total,rest+moved),[e,n,w,tx,ty]=along(d),rolling=moved<b.travel&&d<total&&running;
   const u=b.side*.85,ee=e+ty*u*w,nn=n-tx*u*w,size=b.size*(.6+.4*depth/2);
   const hop=rolling?abs(sin(moved*.35+b.spin))*size*1.4:0;
   place.set(ee,height(ee,nn)+size*.35+hop+(rolling?depth*.5:depth*.12),-nn);
   quaternion.setFromAxisAngle(b.axis,b.spin+moved*.9);
   blocks.setMatrixAt(i,matrix.compose(place,quaternion,scale.setScalar(size)));
  });
  blocks.instanceMatrix.needsUpdate=true;
  // --- The powder cloud ---
  cloudMaterial.uniforms.light.value.copy(light);cloudMaterial.uniforms.shade.value.copy(shade);
  if(fog){cloudMaterial.uniforms.fogColor.value.copy(fog.color);cloudMaterial.uniforms.fogFar.value=fog.far}
  // More powder the faster the front runs; none once it has stopped.
  if(running)spawn+=dt*clamp(8+speed*3.2,0,90);
  for(let i=0;i<puffCount;i++){
   const p=puffs[i];
   if(p.age<=0&&spawn>=1&&running){
    spawn--;
    // Most of the cloud boils up at the front, the rest rises off the flow behind it.
    const back=rand()<.6?rand()*10:rand()*min(140,head-tail),[e,n,w,tx,ty]=along(max(0,head-back)),u=(rand()*2-1)*1.05;
    p.x=e+ty*u*w;p.z=-(n-tx*u*w);p.y=height(p.x,-p.z)+depth*.6+rand()*2;
    const drive=speed*(.55+.45*rand())*(back<10?1:.45);
    p.vx=tx*drive+(rand()-.5)*4;p.vz=-ty*drive+(rand()-.5)*4;p.vy=1.5+rand()*(3+speed*.18);
    p.life=p.age=2.6+rand()*3.2;p.size=1.6+rand()*2.6+depth*.6;p.grow=1.6+rand()*2.8+speed*.13;p.turn=rand()*6.28;p.spin=(rand()-.5)*.5;p.shade=(rand()-.5)*.3;
   }
   if(p.age>0){
    p.age-=dt;
    const drag=exp(-dt*.75);
    p.vx*=drag;p.vz*=drag;p.vy=p.vy*exp(-dt*.5)+dt*.35;
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.size+=p.grow*dt;p.turn+=p.spin*dt;
    const life=clamp(p.age/p.life,0,1);
    centre[i*3]=p.x;centre[i*3+1]=p.y+p.size*.35;centre[i*3+2]=p.z;
    look[i*4]=p.size;look[i*4+1]=.66*ease(1,.86,life)*ease(0,.55,life);look[i*4+2]=p.turn;look[i*4+3]=p.shade;
   }else look[i*4+1]=0;
  }
  spawn=min(spawn,6);
  quad.attributes.centre.needsUpdate=quad.attributes.look.needsUpdate=true;
 }
 return {update,reset(){group.visible=false;release()},group,get active(){return group.visible}};
}
