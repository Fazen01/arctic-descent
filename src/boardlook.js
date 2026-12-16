// Twin-tip snowboard. Feet stand across the deck with toes toward +X
// in deck coordinates. Switch and grabs rotate the whole assembly.
import * as T from 'three';
import {deck} from './kit.js';

const {PI,abs}=Math;
export const boardStance=.27;
export function makeBoardLook(root,limbs,mesh){
 const board=new T.Group();root.add(board);
 const profile=[];
 for(let i=-32;i<=32;i++){
   const u=abs(i)/32,a=Math.max(0,(u-.745)/.255);
   const width=(.131+.023*u*u)*Math.sqrt(1-.999*Math.max(0,(u-.83)/.17)**2);
   profile.push([i*.79/32,.025+.089*a*a,width]);
 }
 deck(mesh,board,profile,.018,0x122336,0x89bacc,0x9fe0c8);
 // A glacier pattern on both tips and the matching base graphic, laid
 // directly along the camber so it stays flush through a flip.
 const box=new T.BoxGeometry();
 for(const side of [-1,1]){
   const ends=profile.filter(p=>side*p[0]>.395);
   for(const bottom of [false,true]){
     const v=[],idx=[];
     for(const [z,y,w] of ends){
       const i=v.length/3,h=bottom?y-.019:y+.001;
       const zig=Math.sin(49*z)*.3+Math.sin(17*z)*.36;
       v.push(-w*.91,h,z,w*zig,h,z);
       if(i)idx.push(...(bottom?[i-2,i-1,i,i-1,i+1,i]:[i-2,i,i-1,i-1,i,i+1]));
     }
     const g=new T.BufferGeometry();
     g.setAttribute('position',new T.Float32BufferAttribute(v,3));
     g.setIndex(idx);g.computeVertexNormals();
     mesh(board,g,bottom?0x122336:side>0?0xcde32f:0x32b3c2);
   }
   for(let j=0;j<3;j++){
     const stripe=mesh(board,box,j===1?0x8dd3ca:0xf5f2e8,.035,.027,side*(.43+.036*j));
     stripe.scale.set(.159,.003,.012);stripe.rotation.y=.53*side;
   }
   const binding=new T.Group();binding.position.set(0,.028,side*boardStance);
   binding.rotation.y=.05-side*.15;board.add(binding);
   const part=(color,x,y,z,w,h,d,tilt=0)=>{const m=mesh(binding,box,color,x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;return m};
   part(0x151f2c,.02,.018,0,.303,.036,.159);
   part(0x0f1724,-.115,.12,0,.032,.221,.143,-.16);
   part(0x4f6979,-.129,.161,0,.017,.106,.107,-.16);
   for(const d of [-1,1]){
     part(0x172b3b,-.033,.079,.077*d,.157,.041,.018,-.43);
     part(0x1f3140,.141,.093,.066*d,.037,.106,.021);
     part(0xa6c8c9,.126,.107,.079*d,.034,.023,.02);
     part(0x87a0ac,.039,.159,.079*d,.042,.026,.014);
   }
   part(0x14202c,.097,.171,0,.044,.036,.162,-.64);
   part(0x223946,.149,.143,0,.041,.042,.143,-.56);
 }
 // The board lies across the rider's feet: the rider stands sideways on it.
 board.rotation.y=PI/2;board.visible=false;
 const lean=new T.Quaternion(),turn=new T.Quaternion(),forward=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0);
 let on=null;
 // Show the board and hide the skis and poles, or the other way round.
 function wear(yes){
  if(on===yes)return;
  on=yes;board.visible=yes;
  for(const m of limbs){
   for(const part of m.ski.children)if(part.isMesh)part.visible=!yes;
   m.boot.visible=!yes;m.softBoot.visible=yes;
   m.pole.visible=!yes;
  }
 }
 // Called after the rider's own pose is set, for a rider on a board. Tips rider and board
 // onto the edge they are carving on and turns them sideways to the line of travel.
 // (Shoulders, head and arms are posed in rider.js.)
 function pose(p,sit=0,checking=0){
  // A heel-side stop rotates the deck across the path of travel.
  // The boots, bindings and board pivot together beneath the rider.
  const stance=p.stance||0,heel=checking*(p.switch?-1:1);
  lean.setFromAxisAngle(forward,-(p.lean||0)*(.42+.1*(p.carve||0))*(1-checking));
  turn.setFromAxisAngle(up,(-PI/2-stance+heel*1.22)*(1-sit));
  root.quaternion.multiply(lean).multiply(turn);
  if(checking)root.rotateX(.17*checking);
 }
 // The board comes up with the feet when the rider pulls them in (a grab or a flip).
 function raise(y,sit=0){board.position.set(0,y+.088*sit,-.37*sit);board.rotation.set(0,PI/2,0)}
 return {wear,pose,raise,board};
}
