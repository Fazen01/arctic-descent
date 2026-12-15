// A plain snowboard look for the rider model (rider.js), added by the riding agent so a
// snowboard run can be seen as one: a board under both feet, the rider standing sideways
// on it, no poles. The graphics agent's snowboarder can replace all of it.
// Regular stance: left foot forward, toes on the right-hand edge. p.stance (board.js)
// turns rider and board together when the board is swung round to ride switch.
import * as T from 'three';

const {PI,abs,min,max}=Math;
const smooth=u=>{u=max(0,min(1,u));return u*u*(3-2*u)};
// A twin-tip board: rounded ends that turn up, a little narrower at the waist.
function boardShape(length=1.56,width=.27,thick=.018){
 const verts=[],tri=[],n=22,half=length/2;
 for(let i=0;i<=n;i++){
  const u=i/n*2-1,z=u*half,end=1-abs(u);
  const w=width/2*(1-.06*(1-u*u))*Math.sqrt(min(1,end*9+.02));
  const y=.012+.085*smooth((abs(u)-.72)/.28)**1.5;
  verts.push(-w,y+thick,z,w,y+thick,z,-w,y,z,w,y,z);
  if(!i)continue;
  const k=i*4;
  for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])tri.push(k+a-4,k+a,k+b,k+a-4,k+b,k+b-4);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(tri);geo.computeVertexNormals();
 return geo;
}
// How far apart the feet stand on the board, in metres from the middle.
export const boardStance=.27;
// mesh(group,geometry,colour) is the rider model's own mesh maker, so the ghost gets its ghost material.
export function makeBoardLook(root,limbs,mesh){
 const board=new T.Group();root.add(board);
 mesh(board,boardShape(),0xec3724);
 const deck=mesh(board,boardShape(1.2,.2,.004),0x102239);deck.position.y=.017;
 const stripe=mesh(board,boardShape(.5,.2,.004),0xffb521);stripe.position.set(0,.019,0);stripe.scale.x=.22;
 // Bindings: a base plate, two straps and a highback behind the heel, set duck-footed like the boots.
 const box=new T.BoxGeometry();
 for(const side of [-1,1]){
  const binding=new T.Group();binding.position.set(0,.03,-side*boardStance);binding.rotation.y=-(.05-side*.15);board.add(binding);
  const part=(color,x,y,z,w,h,d,tilt=0)=>{const m=mesh(binding,box,color,x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;return m};
  part(0x071626,0,.005,0,.3,.02,.15);
  part(0x244061,-.05,.11,0,.03,.05,.17);part(0x244061,.07,.07,0,.03,.045,.17);
  part(0x071626,.165,.15,0,.02,.27,.14,-.2);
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
   m.pole.visible=!yes;
  }
 }
 // Called after the rider's own pose is set, for a rider on a board. Tips rider and board
 // onto the edge they are carving on and turns them sideways to the line of travel.
 // (Shoulders, head and arms are posed in rider.js.)
 function pose(p){
  lean.setFromAxisAngle(forward,-(p.lean||0)*.42);
  turn.setFromAxisAngle(up,-PI/2-(p.stance||0));
  root.quaternion.multiply(lean).multiply(turn);
 }
 // The board comes up with the feet when the rider pulls them in (a grab or a flip).
 function raise(y){board.position.set(0,y,0);board.rotation.set(0,PI/2,0)}
 return {wear,pose,raise,board};
}
