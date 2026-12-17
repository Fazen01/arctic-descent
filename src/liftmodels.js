import * as T from 'three';

// Half widths of the foam wrap, the post and the profile exponent.
// The trestle needs a squarer wrap to clear its four splayed legs.
const shapes={
 tow:[.325,.304,.14,.14,2.52],
 drive:[.458,.449,.25,.25,2.95],
 chairDrive:[.595,.568,.39,.39,3.25],
 trestle:[.795,.724,.62,.538,5.6]
};
const {PI,abs,sin,cos,pow}=Math;
const cache=new Map();
const straps=[.4,1.235];
const web=0x32353a,hems=0x802714,steel=0x939fa7;
const orange=[0xc4411f,0xcc481e,0xc73c19,0xc74a24];

// One continuous skin. Cinch it under the webbing, puff the foam out
// between the belts and gather the vinyl into small diagonal folds.
export function guardGeometry(type,variant=0){
 const key=type+variant;
 if(cache.has(key))return cache.get(key);
 const [rx,rz,coreX,coreZ,shape]=shapes[type];
 const pos=[],col=[],idx=[],count=40,tint=new T.Color(),body=orange[variant];
 const phase=variant*1.93;
 let rows=0;
 function ring(y,dr,color=body,wrinkle=1,shade=1,cap=0){
   tint.set(color);
   const base=rows++*count;
   for(let i=0;i<count;i++){
     const a=i*PI*2/count,u=sin(a),v=cos(a);
     const radius=pow(pow(abs(u),shape)+pow(abs(v),shape),-1/shape);
     const gather=sin(9*a+phase+4*y)+.55*sin(16*a-5.3*y)+.52*cos(6*a+8.5*y+phase);
     const fold=.0047*wrinkle*gather;
     const seam=i===5||i===25;
     const swell=dr+fold+(seam?.005:0)*wrinkle;
     const snow=cap>0?.009*sin(5*a+phase)+.006*cos(9*a+phase):0;
     const sag=.008*sin(2*a+y+phase)+.006*cos(a+phase);
     const h=y+sag+snow;
     pos.push(u*radius*((rx+swell)*(1-cap)+coreX*cap),h,v*radius*((rz+swell)*(1-cap)+coreZ*cap));
     const light=shade*(1+.026*wrinkle*gather)*(seam&&wrinkle?.84:1);
     col.push(tint.r*light,tint.g*light,tint.b*light);
     if(base){
       const j=base+i,k=base+(i+1)%count;
       idx.push(j-count,k-count,j,j,k-count,k);
     }
   }
 }
 ring(-.76,0,hems);ring(-.19,.006,body,.5,.75);ring(.02,.012,body,.9,.85);
 ring(.145,.013);
 for(const y of straps){
   ring(y-.128,.009);ring(y-.073,.005,body,1.65);
   ring(y-.045,-.008,body,1.4,.74);ring(y-.033,-.017,hems,.15);
   ring(y-.031,-.006,web,0,.54);ring(y-.026,-.004,web,0,1.42);
   ring(y+.024,-.004,web,0);ring(y+.03,-.007,web,0,.76);
   ring(y+.032,-.017,hems,.2);ring(y+.045,-.009,body,1.6,.72);
   ring(y+.074,.001,body,1.75);ring(y+.132,.009);
   if(y===straps[0]){ring(.64,.015);ring(.815,.02);ring(.99,.016)}
 }
 ring(1.47,.014);ring(1.565,.009);ring(1.624,.006,body,1.25);
 ring(1.647,.008,hems,.75);ring(1.656,.01,body,.65);
 ring(1.688,.001);ring(1.714,-.023,body,.68);
 // A soft ridge of snow sits in the rolled top seam around the post.
 ring(1.722,-.041,body,.6,.75);ring(1.723,-.043,0xa6b3c2,.5,.9,.025);
 ring(1.748,-.034,0xe1e7ef,.5,1,.23);ring(1.759,-.03,0xe7edf5,.42,1,.65);
 ring(1.744,0,0xb7c4d2,0,.9,1);ring(1.633,-.02,0x444953,0,.62,1.12);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 geo.setIndex(idx);geo.computeVertexNormals();
 cache.set(key,geo);
 return geo;
}

export function guard(b,x,y,n,angle,type,height){
 const variant=Math.abs(Math.round(x*13+n*23))%4;
 const [rx,rz,,,power]=shapes[type];
 const rotate=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-angle);
 const start=b.glow.length;
 b.part(guardGeometry(type,variant),0xffffff,new T.Vector3(x,y,-n),1,1,1,rotate);
 b.glow.fill(-4,start);
 const at=(d,h,f)=>[x+cos(angle)*d+sin(angle)*f,y+h,n-sin(angle)*d+cos(angle)*f];
 const box=(c,d,h,f,w,t,l)=>b.box(c,...at(d,h,f),w,t,l,0,-angle);
 // Buckles on the accessible downhill face. Line the strap up with
 // the sag of the fabric and thread its loose end under a keeper.
 for(const h of straps){
   const z=h+.008*sin(h+variant*1.93)+.006*cos(variant*1.93);
   box(0x191f28,0,z,-rz-.009,.122,.073,.023);
   box(steel,0,z,-rz-.023,.097,.063,.017);
   box(0x333943,0,z,-rz-.033,.077,.043,.012);
   box(steel,.013,z,-rz-.042,.017,.049,.01);
   box(web,.088,z-.001,-rz-.005,.093,.042,.016);
   box(0x191f28,.111,z,-rz-.013,.017,.061,.012);
 }
 // Packed apron follows the local snow height, including the downhill
 // face. Its outer edge tapers back into the rendered snow surface.
 const count=32;
 const section=(i,offset)=>{
   const a=2*PI*i/count,u=sin(a),v=cos(a);
   const r=pow(pow(abs(u),power)+pow(abs(v),power),-1/power);
   const [e,,north]=at(u*r*(rx+offset),0,v*r*(rz+offset));
   return [e,height(e,north),north];
 };
 // Store in local coordinates for stable normals far from the origin.
 const pos=[],col=[],indices=[],tint=new T.Color();
 for(const [offset,up,color] of [[-.048,.074,0x8996ae],[.025,.114,0xb8c6df],[.136,.068,0xdbe3ef],[.33,-.046,0xdde5ee]]){
   tint.set(color);
   for(let i=0;i<count;i++){
     const a=2*PI*i/count,rough=1+.22*sin(3*a+variant)+.15*cos(7*a);
     const [e,z,north]=section(i,offset*rough);
     const j=pos.length/3,k=i===count-1?j-i:j+1;
     pos.push(e-x,z-y+up*rough,n-north);
     col.push(tint.r,tint.g,tint.b);
     if(j>=count)indices.push(j-count,j,k-count,k-count,j,k);
   }
 }
 const apron=new T.BufferGeometry();
 apron.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 apron.setAttribute('color',new T.Float32BufferAttribute(col,3));
 apron.setIndex(indices);apron.computeVertexNormals();
 b.part(apron,0xffffff,new T.Vector3(x,y,-n),1,1,1);
}
