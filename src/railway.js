// Malmbanan, including the snow galleries visible from Skimastern. Adjacent
// pieces share their end sections, including on bends and changes of grade.
import {elevation} from './earth.js';
import {face,galleries} from './resort.js';
import {stationHeight,stationTrain} from './station.js';

const snow=0xe6eef7,bank=0xc7d6e4,steel=0x303f51;
function section(line,d,height){
 const [x,y]=line.at(d),a=line.at(d-2),b=line.at(d+2);
 const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;
 const h=stationHeight(line,d,height(x,y));
 const offset=(w,z)=>[x+w*dy/l,y-w*dx/l,h+z];
 return {offset,h};
}
export function roadPiece(batch,line,d,height=elevation,sign,obstacle){
 const end=Math.min(d+5,line.length);
 if(end<=d)return;
 const {offset:a,h}=section(line,d,height),{offset:b}=section(line,end,height);
 const ribbon=(color,l,r,z,right=z)=>face(batch,color,a(l,z),a(r,right),b(r,right),b(l,z));
 const line3=(color,p,q,r)=>batch.line(color,[p[0],p[2],p[1]],[q[0],q[2],q[1]],r);
 const start=a(0,0),finish=b(0,0),yaw=Math.atan2(finish[0]-start[0],finish[1]-start[1]);
 const block=(color,p,w,h,l)=>batch.box(color,p[0],p[2],p[1],w,h,l,0,-yaw);
 if(line.platform){
   ribbon(0xd0dbe6,-1.7,1.7,.73);
   ribbon(snow,-1.7,-1.33,.75);
   ribbon(0xf8d682,1.16,1.33,.75);
   for(const side of [-1,1]){
     const w=side*1.7;
     const wall=[a(w,-.75),b(w,-.75),b(w,.73),a(w,.73)];
     face(batch,0x596573,...(side<0?wall.reverse():wall));
   }
   // Timber guard along the outer platform and warm downlights.
   const katter=line.id!==232939899;
   if(katter){
     for(const z of [.97,1.64])line3(0x574a43,a(-1.59,z),b(-1.59,z),.053);
     line3(snow,a(-1.59,1.703),b(-1.59,1.703),.041);
     block(0x4c4946,a(-1.59,1.2),.12,1.07,.12);
     const len=end-d;
     const from=a(-1.59,1.3),to=b(-1.59,1.3);
     for(let i=1;i<Math.round(4*len);i++){
       block(0x65544a,from.map((x,j)=>x+(to[j]-x)*i/(4*len)),.05,.69,.05);
     }
   }
   if(d%25===5){
     line3(steel,a(-1.37,.7),a(-1.37,4.86),.066);
     line3(steel,a(-1.37,4.8),a(-.37,4.8),.05);
     block(0x243b51,a(-.55,4.8),.76,.17,.47);
     block(snow,a(-.55,4.91),.81,.079,.52);
     block(0xffc252,a(-.55,4.69),.59,.094,.36);
     if(d%75===5){
       line3(steel,a(-1.37,3.98),a(1.42,3.98),.06);
       block(steel,a(.08,3.56),2.49,.62,.155);
       const name=katter?'Katterjåkk':'Riksgränsen';
       const label=dir=>[start[0]+.08*Math.cos(yaw)+dir*.081*Math.sin(yaw),
         start[1]-.08*Math.sin(yaw)+dir*.081*Math.cos(yaw),h+3.56];
       sign?.(name,label(-1),-yaw,2.4);
       sign?.('Spår 1',label(1),Math.PI-yaw,2.4);
     }
   }
   return;
 }
 if(!line.rail){
   ribbon(0x758497,-4,4,.2);
   for(const side of [-1,1]){
     const l=side<0?-5.25:4;
     ribbon(bank,l,l+1.25,side<0?.85:.22,side<0?.22:.85);
     ribbon(snow,l+(side<0?-1.5:1.25),l+(side<0?0:2.75),side<0?-.65:.85,side<0?.85:-.65);
     ribbon(0x687785,side*2-.5,side*2+.5,.212);
     if(d%30===0)line3(0xbe3822,a(4.6*side,.2),a(4.6*side,1.56),.052);
   }
   return;
 }
 if(galleries.has(line.id)){
   // The surface model already includes some of the roof. Interpolate the
   // track datum between the open ends rather than stacking a second tunnel
   // on top of it. Follow the actual snow surface wherever it sits higher.
   const roof=(s,p)=>{
     const t=s/line.length;
     const ground=p(0,0)[2],portals=line.id===1431488048?[519,520]:[519.6,517.2];
     const u=line.id===40698556||line.id===583382144?1:line.id===1431488052?0:t;
     return Math.max(.56,portals[0]+(portals[1]-portals[0])*u+6.6-ground);
   };
   const ha=roof(d,a),hb=roof(end,b);
   for(const side of [-1,1]){
     const x=4.94*side;
     const p=[a(x,-6),b(x,-6),b(x,hb-.42),a(x,ha-.42)];
     face(batch,d%15===0?0x60585b:0x6a6261,...(side<0?p.reverse():p));
     const r=[a(0,ha+.27),a(x*1.04,ha-.14),b(x*1.04,hb-.14),b(0,hb+.27)];
     face(batch,snow,...(side<0?r.reverse():r));
     line3(0x544e50,a(x,ha-.37),b(x,hb-.37),.19);
     line3(bank,a(x,ha-.12),b(x,hb-.12),.23);
     line3(0x494549,a(x,-5),a(x,ha-.28),.125);
   }
   const atPortal=(p,z,sign)=>{
     const ends=[p(-4.94,-5),p(4.94,-5),p(4.94,z-.15),p(-4.94,z-.15)];
     face(batch,0x293443,...(sign<0?ends.reverse():ends));
     line3(steel,p(-4.94,z-.33),p(4.94,z-.33),.32);
   };
   if(!d&&(line.id===1431488052||line.id===1431488048))atPortal(a,ha,1);
   if(end===line.length&&line.id===1431488048)atPortal(b,hb,-1);
   return;
 }
 stationTrain(batch,line,d,obstacle);
 // Buried sleepers, narrow scoured grooves and snow thrown clear
 // of the rails. Vary bank height continuously between sections.
 ribbon(0xd0dce8,-2.16,2.16,.19);
 const drift=s=>.49+.15*Math.sin(.31*s)+.115*Math.sin(.082*s);
 const near=line.id===179888828||line.id===232939896||line.id===232939888;
 for(const side of [-1,1]){
   const rise=s=>side>0&&near?.27:drift(s);
   const bankFace=(color,inner,y1,y2,outer,y3,y4)=>{
     const p=[a(side*inner,y1),a(side*outer,y3),b(side*outer,y4),b(side*inner,y2)];
     face(batch,color,...(side<0?p.reverse():p));
   };
   bankFace(bank,1.68,.2,.2,2.18,rise(d),rise(end));
   bankFace(snow,2.18,rise(d),rise(end),2.64,rise(d)-.05,rise(end)-.05);
   bankFace(0xc2d0df,2.64,rise(d)-.05,rise(end)-.05,3.75,-.72,-.72);
 }
 for(const side of [-.76,.76]){
   ribbon(0x95a4b8,side-.16,side+.16,.197);
   line3(0x424652,a(side,.231),b(side,.231),.055);
   line3(0xa6b6c3,a(side,.28),b(side,.28),.026);
 }
 // Contact wire, messenger and short droppers.
 const sag=s=>.41*Math.sin(Math.PI*(s%40)/40);
 const mast=start[0]>500?-1:1;
 line3(steel,a(0,5.55),b(0,5.55),.024);
 line3(steel,a(0,6.45-sag(d)),b(0,6.45-sag(end)),.019);
 line3(steel,a(3.55*mast,7.74-sag(d)),b(3.55*mast,7.74-sag(end)),.019);
 if(d%10===0)line3(steel,a(0,5.55),a(0,6.45-sag(d)),.017);
 if(d%40===0){
   const p=(u,z)=>a(u*mast,z),post=2.98;
   block(0x818991,p(post,0),.55,1.16,.54);
   for(const u of [2.83,3.13])block(steel,p(u,4.11),.085,8.06,.155);
   for(let j=0;j<8;j++){
     line3(0x536171,p(j%2?2.84:3.12,j+.27),p(j%2?3.12:2.84,j+1.27),.028);
   }
   block(steel,p(3.15,8.1),1.31,.15,.13);
   block(0x386150,p(post,2.95),.52,.23,.21);
   line3(steel,p(3,6.63),p(-.36,6.45),.049);
   line3(steel,p(3,4.41),p(.69,6.52),.04);
   line3(steel,p(1.71,5.59),p(0,5.55),.034);
   line3(steel,p(-.04,6.46),p(0,5.55),.023);
   for(let j=0;j<4;j++){
     const u=2.33+.113*j;
     line3(0x693735,p(u,6.596),p(u+.058,6.598),.086);
     line3(0x583835,p(3.55,7.74+.087*j),p(3.55,7.79+.087*j),.085);
   }
 }
}
