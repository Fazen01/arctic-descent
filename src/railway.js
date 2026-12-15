// Malmbanan, including the snow galleries visible from Skimastern. Adjacent
// pieces share their end sections, including on bends and changes of grade.
import {elevation} from './earth.js';
import {face,galleries} from './resort.js';

const snow=0xe6eef7,bank=0xc7d6e4,steel=0x303f51;
function section(line,d,height){
 const [x,y]=line.at(d),a=line.at(d-2),b=line.at(d+2);
 const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;
 const h=height(x,y);
 const offset=(w,z)=>[x+w*dy/l,y-w*dx/l,h+z];
 return {offset,h};
}
export function roadPiece(batch,line,d,height=elevation){
 const end=Math.min(d+5,line.length);
 if(end<=d)return;
 const {offset:a,h}=section(line,d,height),{offset:b}=section(line,end,height);
 const ribbon=(color,l,r,z,right=z)=>face(batch,color,a(l,z),a(r,right),b(r,right),b(l,z));
 const line3=(color,p,q,r)=>batch.line(color,[p[0],p[2],p[1]],[q[0],q[2],q[1]],r);
 if(line.platform){
   ribbon(0xb7bdc3,-1.7,1.7,.73);
   ribbon(snow,-1.7,-1.33,.75);
   ribbon(0xf8d682,1.16,1.33,.75);
   for(const side of [-1,1]){
     const w=side*1.7;
     const wall=[a(w,-.75),b(w,-.75),b(w,.73),a(w,.73)];
     face(batch,0x596573,...(side<0?wall.reverse():wall));
   }
   if(d%25===5){
     const [x,y,z]=a(-1.37,0);
     line3(steel,a(-1.37,.7),a(-1.37,4.92),.072);
     line3(steel,a(-1.37,4.85),a(-.37,4.85),.066);
     batch.box(0x243b51,x,z+4.94,y,.57,.17,.55);
     batch.box(0xffdf9c,x,z+4.81,y,.47,.105,.44);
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
 ribbon(0x9caabb,-2.16,2.16,.19);
 ribbon(bank,-3.3,-2.16,-.7,.19);ribbon(bank,2.16,3.3,.19,-.7);
 for(const side of [-.76,.76]){
   ribbon(0x576574,side-.21,side+.21,.205);
   line3(steel,a(side,.25),b(side,.25),.068);
 }
 // Contact wire, messenger and short droppers.
 const sag=s=>.41*Math.sin(Math.PI*(s%40)/40);
 line3(steel,a(0,5.55),b(0,5.55),.024);
 line3(steel,a(0,6.45-sag(d)),b(0,6.45-sag(end)),.019);
 if(d%10===0)line3(steel,a(0,5.55),a(0,6.45-sag(d)),.017);
 if(d%40===0){
   const [x,y]=a(2.94,0);
   batch.box(0x455568,x,h+3.1,y,.18,7.7,.19);
   line3(steel,a(2.94,6.48),a(-.45,6.48),.06);
   line3(steel,a(2.94,5.16),a(1.05,6.48),.044);
   line3(steel,a(2.94,5.8),a(.02,5.55),.044);
 }
}
