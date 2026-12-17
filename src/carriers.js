// Fixed-grip carriers. Each rigid piece is one shared vertex-coloured
// mesh, including on the empty strand. -Z is the direction of travel.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {liftMotion} from './lifts.js';
import {ease} from './ski.js';

const cache=new Map(),up=new T.Vector3(0,1,0);
const zinc=0x9ca6ad,steel=0x566879,iron=0x303940,black=0x171f2a,red=0xad3224;
const pivot=.58-liftMotion.seat;

export function barAngle(L){
 if(L.empty||L.phase!=='ride')return 1.92;
 const clearance=Math.min(L.r,L.total-L.r);
 return 1.92*(1-ease(3,10,clearance));
}

export function carrierGeometry(kind,seats=0){
 const key=kind+seats;
 if(cache.has(key))return cache.get(key);
 const parts=[];
 function add(piece,color){
   const g=piece.index?piece.toNonIndexed():piece;
   const col=new T.Color(color),n=g.attributes.position.count,colors=new Float32Array(3*n);
   for(let i=0;i<n;i++)col.toArray(colors,3*i);
   g.setAttribute('color',new T.BufferAttribute(colors,3));g.deleteAttribute('uv');
   parts.push(g);
 }
 function box(color,x,y,z,w,h,d,r=0){
   const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
   add(g.translate(x,y,z),color);
 }
 function tube(color,a,b,r,n=10){
   const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start);
   const g=new T.CylinderGeometry(r,r,dir.length(),n);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
   add(g.translate(...start.lerp(end,.5)),color);
 }
 function rail(color,path,r){
   const line=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
   add(new T.TubeGeometry(line,path.length*3,r,8),color);
 }
 const pole=(color,a,b,r,n)=>tube(color,[0,a,0],[0,b,0],r,n);
 const axle=(color,y,z,w,r,n)=>tube(color,[-w,y,z],[w,y,z],r,n);
 const w=seats*.343+.052,base=-liftMotion.seat;
 if(kind==='chair'||kind==='reel'){
   // Cable jaw, two clamp bolts and a pivot pin just below the cable.
   box(iron,0,-.013,0,.174,.116,.357,.026);
   for(const z of [-.126,.126])axle(zinc,-.027,z,.103,.032,6);
   pole(steel,-.22,-.065,.06);
   axle(iron,-.18,0,.121,.071);
   axle(zinc,-.18,0,.142,.037,8);
 }
 if(kind==='chair'){
   // The hanger sweeps behind the riders' helmets and joins the
   // crosspiece above the backrest. Two bent rails cradle the bench.
   rail(steel,[[0,-.18,0],[0,-.48,.018],[0,-.92,.17],[0,-1.23,.26]],.055);
   axle(zinc,-1.24,.26,w,.04);
   box(iron,0,-1.232,.244,.268,.125,.138,.02);
   for(const side of [-1,1]){
     const x=side*w;
     rail(steel,[[side*(w-.22),-1.24,.26],[x,-1.24,.26],[x+side*.083,-1.345,.26],
       [x+side*.087,-1.63,.26],[x+side*.087,base+.126,.265],[x,base-.098,.172],[x,base-.115,-.26]],.038);
     tube(zinc,[x,pivot,.23],[x+side*.15,pivot,.23],.071);
     tube(iron,[x,pivot,.23],[x+side*.17,pivot,.23],.039,6);
     tube(iron,[side*(w-.15),base-.13,.26],[side*(w-.15),base+.5,.362],.029);
     for(const z of [-.223,.235])tube(zinc,[x,base-.174,z],[x,base-.058,z],.02,6);
   }
   box(steel,0,base-.112,0,w*2+.05,.073,.576,.018);
   for(let i=0;i<seats;i++){
     const x=(i-(seats-1)/2)*.686;
     box(black,x,base-.04,0,.681,.098,.616,.039);
     box(0x263344,x,base+.28,.253,.674,.401,.118,.049);
     box(0x445363,x,base+.43,.191,.65,.012,.007);
   }
   // Powder-coated steel back slats with bright fasteners. The gaps
   // expose the upholstery from the usual chase camera.
   for(let i=0;i<3;i++){
     const y=base+.145+i*.137;
     box(i===2?red:steel,0,y,.342,2*w,.116,.046,.013);
     for(const side of [-1,1]){
       const x=side*(w-.145);
       tube(zinc,[x,y,.357],[x,y,.379],.019,8);
     }
   }
 }else if(kind==='rail'){
   // Origin at the hinge so bar and footrests move as a unit.
   const arm=w+.132;
   for(const side of [-1,1]){
     const x=side*arm;
     rail(zinc,[[x,0,0],[x,-.037,-.53],[x,-.065,-.699],[side*w,-.069,-.759],[side*(w-.13),-.069,-.759]],.027);
     const foot=side*w*.59;
     tube(steel,[foot,-.069,-.759],[foot,-1.026,-.713],.02);
     box(black,foot,-1.026,-.713,.42,.041,.092,.016);
   }
   axle(iron,-.069,-.759,w,.034);
 }else if(kind==='reel'){
   axle(iron,-.31,0,.096,.151,16);
   axle(steel,-.31,0,.106,.133,16);
   axle(0x94604b,-.31,0,.112,.094,16);
   axle(iron,-.31,0,.137,.041,8);
   pole(black,-.493,-.415,.047);
 }else if(kind==='platter'){
   // Moulded dish, rolled outer lip and stepped rubber neck.
   const profile=[[.001,-.034],[.081,-.034],[.142,-.013],[.163,.006],[.163,.021],
     [.155,.027],[.115,.009],[.046,.003],[.034,.047],[.001,.047]];
   add(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),20),0xca3821);
   pole(black,.032,.115,.039);pole(zinc,.091,.11,.041);
 }else if(kind==='tbar'){
   axle(iron,0,0,.512,.033);
   for(const side of [-1,1]){
     tube(black,[side*.056,0,0],[side*.526,0,0],.052);
     tube(red,[side*.488,0,0],[side*.508,0,0],.053);
   }
   pole(zinc,0,.118,.042);
 }else if(kind==='stem'){
   pole(steel,-.5,.5,.023);
   pole(iron,-.317,.263,.029);
   pole(zinc,.258,.291,.031);pole(zinc,-.328,-.306,.031);
   pole(black,.43,.5,.036);
 }
 const geo=mergeGeometries(parts);
 cache.set(key,geo);
 return geo;
}

const material=new T.MeshLambertMaterial({vertexColors:true});
export function carrierMesh(kind,seats=0){
 function part(name){
   const m=new T.Mesh(carrierGeometry(name,seats),material);
   m.castShadow=m.receiveShadow=true;
   return m;
 }
 const body=part(kind);
 if(kind==='chair'){
   const rail=part('rail');
   rail.position.set(0,pivot,.23);body.add(rail);
   rail.rotation.x=1.92;
 }
 return body;
}
