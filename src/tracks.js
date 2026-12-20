import * as T from 'three';

// Tracks cut into the snow by skis, boards and runners. Every emitter lays a
// ribbon of quads into one shared ring buffer, so the oldest tracks fade out
// as new ones are cut. The shader draws each ribbon as a groove: a shaded
// floor, one sunlit and one shadowed wall, and a rim of pushed-up snow.
const vertexShader=`
attribute vec4 track;
varying vec4 groove;
varying float range;
void main(){
 groove=track;
 vec4 eye=modelViewMatrix*vec4(position,1.);
 range=length(eye.xyz);
 gl_Position=projectionMatrix*eye;
}`;
const fragmentShader=`
uniform vec3 sunlit;
uniform vec3 shaded;
uniform float newest;
uniform float capacity;
uniform float far;
varying vec4 groove;
varying float range;
void main(){
 // groove: position across the track from -1 to 1, depth of the snow from
 // packed piste (0) to powder (1), sequence number, sun on the left wall.
 float across=groove.x,deep=groove.y,side=abs(across);
 float blur=fwidth(across);
 float bed=mix(.42,.56,deep);
 float trench=1.-smoothstep(bed,bed+.22+blur,side);
 float wall=smoothstep(bed-.18,bed+.08,side)*(1.-smoothstep(.74,.88+blur,side));
 float rim=smoothstep(.6,.8,side)*(1.-smoothstep(.84,1.,side));
 float sun=-sign(across)*groove.w;
 float dark=trench*(.32+.3*deep)+wall*max(0.,-sun)*(.38+.42*deep);
 float bright=wall*max(0.,sun)*(.55+.35*deep)+rim*(.2+.3*deep);
 float age=(newest-groove.z)/capacity;
 float alpha=clamp(dark+bright,0.,1.)*(1.-smoothstep(.82,1.,age))*clamp(1.6/(blur+.01),0.,1.)*(1.-smoothstep(far*.5,far*.9,range));
 gl_FragColor=vec4(mix(shaded,sunlit,bright/(bright+dark+1e-4)),alpha);
 #include <colorspace_fragment>
}`;

export function createTracks(parent,capacity=6000,feet=0){
 // Each moving ski gets three temporary quads from its last permanent
 // mark to its tail, binding and tip. They don't age the history ring.
 const slots=capacity+feet*3;
 const position=new T.BufferAttribute(new Float32Array(slots*18),3);
 const track=new T.BufferAttribute(new Float32Array(slots*24),4);
 position.setUsage(T.DynamicDrawUsage);track.setUsage(T.DynamicDrawUsage);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',position);geometry.setAttribute('track',track);
 // Draw only written history, then the live bases. A short moving
 // tail of indices keeps the alpha order without moving either buffer.
 const live=feet*18;
 const Index=slots*6>65535?Uint32Array:Uint16Array;
 const order=live?new T.BufferAttribute(new Index(slots*6),1).setUsage(T.DynamicDrawUsage):null;
 if(order)geometry.setIndex(order);
 function range(used){
   const end=used*6;
   geometry.setDrawRange(0,end+live);
   if(!order)return;
   const start=Math.max(0,end-6);
   for(let j=start;j<end;j++)order.array[j]=j;
   for(let j=0;j<live;j++)order.array[end+j]=capacity*6+j;
   order.addUpdateRange(start,end+live-start);
   order.needsUpdate=true;
 }
 range(0);
 const uniforms={sunlit:{value:new T.Color(1,1,1)},shaded:{value:new T.Color(.3,.46,.7)},newest:{value:0},capacity:{value:capacity},far:{value:445}};
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
 const mesh=new T.Mesh(geometry,material);
 mesh.frustumCulled=false;parent.add(mesh);
 const emitters=[],sun=new T.Vector2(.6,.8);
 let count=0;
 function quad(a,b,deep,slot=count%capacity){
  const p=position.array,t=track.array;
  // a and b are cross-sections {left:[x,y,z],right:[x,y,z],lit}.
  const corners=[[a.left,-1,a.lit],[b.left,-1,b.lit],[b.right,1,b.lit],[a.left,-1,a.lit],[b.right,1,b.lit],[a.right,1,a.lit]];
  corners.forEach(([point,across,lit],i)=>{
   p.set(point,slot*18+i*3);t.set([across,deep,count,lit],slot*24+i*4);
  });
  position.addUpdateRange(slot*18,18);track.addUpdateRange(slot*24,24);
  position.needsUpdate=track.needsUpdate=true;
  if(slot<capacity){
    uniforms.newest.value=++count;
    if(count<=capacity)range(count);
  }
 }
 // An emitter is one ski, board or runner. Call mark with the left and right
 // edge of the cut on the snow, as [east, height, -north], and how deep the
 // snow is there (0 packed piste, 1 powder). Call lift when it leaves the snow.
 function emitter(spacing=.22,foot=-1){
  if(foot>=feet)throw new RangeError('Missing live track slot');
  // Keep the live portion just below the edges of the moving ski.
  const clearance=foot<0?.03:.008;
  function section(left,right){
   const east=(left[0]+right[0])/2,south=(left[2]+right[2])/2;
   const dx=right[0]-left[0],dz=right[2]-left[2],width=Math.hypot(dx,dz)||1;
   return {east,south,left:[left[0],left[1]+clearance,left[2]],right:[right[0],right[1]+clearance,right[2]],lit:(dx*sun.x-dz*sun.y)/width};
  }
  let previous=null,contact=null;
  const e={
   mark(left,right,deep){
    const next=section(left,right),{east,south}=next;
    const moved=previous?(east-previous.east)**2+(south-previous.south)**2:Infinity;
    if(moved<spacing*spacing)return;
    // A jump in position (a restart or a lift ride) starts a new stroke.
    if(moved<25)quad(previous,next,deep);
    previous=next;
   },
   print(tail,boot,tip,deep){
     if(foot<0)throw new RangeError('A ski print requires a live slot');
     e.mark(...tail,deep);
     const a=section(...tail),b=section(...boot),c=section(...tip),slot=capacity+foot*3;
     quad(previous,a,deep,slot);quad(a,b,deep,slot+1);quad(b,c,deep,slot+2);
     contact={a,b,c,deep};
   },
   lift(){
     if(previous&&foot>=0){
       // Leave the entire last footprint at takeoff, including the
       // area under the binding that the tail hasn't swept over yet.
       if(contact){
         const {a,b,c,deep}=contact;
         if(previous.east!==a.east||previous.south!==a.south)quad(previous,a,deep);
         quad(a,b,deep);quad(b,c,deep);
         contact=null;
       }
       const start=18*(capacity+foot*3);
       position.array.fill(0,start,start+54);
       position.addUpdateRange(start,54);position.needsUpdate=true;
     }
     previous=null;
   }
  };
  emitters.push(e);return e;
 }
 function reset(){
  emitters.forEach(e=>e.lift());
  position.array.fill(0);track.array.fill(0);
  position.clearUpdateRanges();track.clearUpdateRanges();
  position.needsUpdate=track.needsUpdate=true;
  count=0;uniforms.newest.value=0;
  order?.clearUpdateRanges();range(0);
 }
 // towardSun is the horizontal direction to the sun as (east, north).
 function light(towardSun,sunlit,shaded,far){
  sun.copy(towardSun).normalize();
  uniforms.sunlit.value.copy(sunlit);uniforms.shaded.value.copy(shaded);uniforms.far.value=far;
 }
 return {emitter,reset,light,mesh,get count(){return count}};
}

// Project the actual animated ski bases onto the snow. Stop at the
// rocker, where the curved tips and tails no longer touch. Keep a
// narrow compressed line at the engaged edge on a hard carve.
export function skiPrints(tracks){
 const feet=[tracks.emitter(.085,0),tracks.emitter(.085,1)];
 const point=new T.Vector3();
 function mark(limbs,groundAt,deep,skid){
   for(let i=0;i<2;i++){
     const {ski,recovery}=limbs[i],foot=feet[i];
     if(recovery>.38){foot.lift();continue}
     ski.updateWorldMatrix(true,false);
     const edge=Math.sin(ski.rotation.z),load=Math.abs(edge);
     const offset=-.044*Math.max(-1,Math.min(1,edge*3));
     const section=(z,width)=>{
       const r=width*(1.28-.6*load)+.039*deep+.043*skid;
       const at=u=>{
         point.set(offset+u,0,z).applyMatrix4(ski.matrixWorld);
         return [point.x,groundAt(point.x,-point.z),point.z];
       };
       return [at(-r),at(r)];
     };
     foot.print(section(.69,.066),section(0,.054),section(-.75,.069),deep);
   }
 }
 return {mark,lift:()=>feet.forEach(foot=>foot.lift())};
}
