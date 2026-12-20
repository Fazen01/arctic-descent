// A stopped electric passenger service at Katterjåkk. The centre line
// comes from the two joined station ways. Vehicle details and stopping
// position are interpretations of the supplied winter reference.
import {route,village} from './earth.js';
const {sin,cos,atan2}=Math;
const platform=232939898,west=179888828,east=232939896;
const lines=[east,west].map(id=>village.lines.find(l=>l.id===id));
const track=route(lines.map(l=>l.pts));
const join=lines[0].length;
const vehicles=[[116,16],[96,23],[72,23],[48,23],[24,23]];
// Flatten the small DEM bumps under the parked consist and gently
// return to the mapped snow at either end of the halt.
export function stationHeight(line,d,h){
 const s=line.id===east?d:line.id===west?d+join:line.id===platform?134-d:null;
 if(s===null)return h;
 const t=Math.max(0,Math.min(1,s/12,(134-s)/10));
 return h+(515.94-h)*t*t*(3-2*t);
}
const under=0x202838,iron=0x404c59,red=0x9b2433,deep=0x73192c,roof=0x525d6b,
 body=0xb7c2ce,snow=0xe6edf3,rim=0xd7dfe4,glass=0x203749,brass=0xf5bd43;
export function stationTrain(batch,line,d,obstacle){
 if(line.id!==east&&line.id!==west)return;
 for(const [i,[at,length]] of vehicles.entries()){
   const offset=line.id===east?at:at-join;
   if(offset<d||offset>=Math.min(d+5,line.length))continue;
   const cab=i===0,end=length/2;
   const [e,n]=track.at(at),a=track.at(at-end),b=track.at(at+end);
   const yaw=atan2(b[0]-a[0],b[1]-a[1]),dx=sin(yaw),dn=cos(yaw);
   const point=(x,y,z)=>[e+x*dn+z*dx,516.19+y,n-x*dx+z*dn];
   const box=(c,x,y,z,w,h,l)=>batch.box(c,...point(x,y,z),w,h,l,0,-yaw);
   const rod=(c,a,b,r)=>batch.line(c,point(...a),point(...b),r);
   // Both bogies, their axle boxes, draw gear and a shadow at the snow.
   if(obstacle)for(let f=1.15-end;f<end;f+=1.36){
     const [x,,y]=point(0,0,f);obstacle(x,y,1.42);
   }
   box(under,0,.81,0,2.77,.46,length);
   box(iron,0,.52,0,2.09,.57,length-6);
   for(const sign of [-1,1]){
     const z=sign*(end-2.8);
     box(under,0,.39,z,2.37,.64,3.8);
     for(const side of [-1,1])for(const w of [-1,1]){
       rod(0x121b25,[.65*side,.415,z+w],[1.23*side,.415,z+w],.42);
       rod(iron,[1.22*side,.415,z+w],[1.29*side,.415,z+w],.164);
     }
   }
   box(body,0,2.26,0,2.99,2.66,length-.11);
   box(roof,0,3.68,0,2.96,.28,length-.07);
   box(iron,0,3.88,0,2.63,.18,length-.22);
   box(snow,0,3.99,0,2.38,.085,length-.32);
   box(under,0,1.88,-end-.39,1.34,2.66,1.06);
   for(const side of [-1,1]){
     const x=side*1.5;
     box(cab?deep:0x366078,x,1.19,0,.042,.12,length-.22);
     box(0xe4e9ec,x,3.46,0,.052,.044,length-.27);
     // Corrugated stainless steel sides and recessed passenger doors.
     for(let k=0;k<4;k++)box(0x93a0b0,x,1.37+.133*k,0,.033,.036,length-.38);
     for(const s of [-1,1]){
       const z=s*(end-1.42);
       box(cab?red:iron,x,2.18,z,.09,2.43,1.3);
       box(cab?rim:body,x*1.024,2.19,z,.044,2.32,1.17);
       box(glass,x*1.04,2.65,z,.043,.93,.8);
       box(under,x,1.01,z,.24,.1,1.3);
       rod(rim,[x*1.053,1.4,z+.55],[x*1.053,2.52,z+.55],.024);
     }
     if(!cab){
       for(let j=0;j<10;j++){
         const z=-8.19+1.82*j;
         box(iron,x,2.61,z,.064,1.1,1.54);
         box((j+i)%7===2?0xc0a37b:(j%3?glass:0x374b5e),x*1.022,2.6,z,.043,.95,1.41);
         box(0x506273,x*1.041,2.61,z+.41,.02,.97,.036);
       }
       box(0x25516b,x,3.24,0,.054,.089,length-4.38);
     }else{
       box(iron,x,3.11,0,.093,.69,10.75);
       for(let j=0;j<7;j++)box(0x1e2b38,x*1.032,2.85+j*.087,0,.032,.045,10.62);
       for(const s of [-1,1])box(glass,x,2.86,s*(end-.55),.08,.96,.78);
     }
   }
   if(!cab){
     box(0x9eabb6,0,4.07,0,1.42,.14,4.48);
     box(snow,0,4.15,0,1.38,.045,4.46);
     continue;
   }
   // The cab has a red belt, a dark skirt and inset paired windscreens.
   box(red,0,1.8,end,3.02,1.05,.21);
   box(under,0,.98,end,3.04,.59,.22);
   box(iron,0,3.65,end,2.96,.38,.28);
   box(snow,0,3.85,end,2.79,.084,.31);
   box(deep,0,.46,end+.08,3.09,.55,.39);
   box(under,0,.28,end+.24,3.08,.086,.14);
   box(under,0,.72,end+.28,.61,.48,.59);
   box(iron,0,.74,end+.6,.41,.22,.11);
   box(under,0,.78,end+.65,.28,.14,.08);
   box(brass,0,1.07,end+.12,.36,.076,.035);
   box(roof,0,3.48,end+.178,2.95,.067,.25);
   box(under,0,2.34,end+.12,2.96,.053,.08);
   for(const side of [-1,1]){
     const x=.72*side;
     box(iron,x,2.91,end,1.34,1.064,.135);
     box(rim,x,2.91,end+.07,1.26,.98,.054);
     box(glass,x,2.91,end+.1,1.19,.902,.045);
     box(0x556b7e,x,3.23,end+.13,1.16,.22,.022);
     rod(rim,[side*.195,2.08,end+.116],[side*.053,1.86,end+.116],.025);
     rod(rim,[side*.195,2.08,end+.116],[side*.25,1.86,end+.116],.022);
     for(let j=0;j<4;j++){
       const h=.29+.104*j;
       rod(brass,[side*1.39,h+.07,end+.31],[side*1.519,h,end+.31],.026);
     }
     rod(iron,[side*1.36,3.34,end],[side*1.64,3.34,end-.2],.03);
     box(under,side*1.64,3.14,end-.2,.105,.39,.2);
     rod(iron,[side*1.32,1.21,end+.15],[side*1.31,.53,end+.42],.031);
     rod(under,[x+side*.37,2.29,end+.14],[x-side*.19,2.88,end+.14],.018);
     for(const [u,y] of [[1.02,1.76],[.22,3.66]]){
       rod(iron,[side*u,y,end+.1],[side*u,y,end+.19],.171);
       rod(rim,[side*u,y,end+.19],[side*u,y,end+.21],.133);
       rod(0xffe6b3,[side*u,y,end+.21],[side*u,y,end+.23],.104);
     }
     rod(under,[side*1.11,.84,end+.08],[side*1.11,.84,end+.49],.174);
     // Roof bus and single-arm pantograph touching the contact wire.
     for(let j=-5;j<=5;j+=2)box(deep,x,4.14,j,.13,.24,.14);
     rod(red,[x,4.27,-5.1],[x,4.27,5.1],.035);
     rod(iron,[side*.47,4.09,2],[side*.48,4.62,.18],.046);
     rod(red,[side*.48,4.62,.18],[side*.55,5.23,1.9],.038);
   }
   box(under,0,5.27,1.9,1.98,.065,.24);
   for(const f of [-4,-2,4])box(iron,0,4.13,f,.85,.23,1.39);
 }
}
