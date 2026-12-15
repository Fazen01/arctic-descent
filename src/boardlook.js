// A plain snowboard look for the rider model (rider.js), added by the riding agent so a
// snowboard run can be seen as one: a board under both feet, the rider standing sideways
// on it, no poles. The graphics agent's snowboarder can replace all of it.
// Regular stance: left foot forward, toes on the right-hand edge. p.stance (board.js)
// turns rider and board together when the board is swung round to ride switch.
import * as T from 'three';

const {PI,cos,abs,min,max}=Math;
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
 for(const z of [-.27,.27]){
  const strap=mesh(board,new T.BoxGeometry(.3,.012,.17),0x071626);strap.position.set(0,.04,z);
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
 function pose(p,body,head){
  lean.setFromAxisAngle(forward,-(p.lean||0)*.42);
  turn.setFromAxisAngle(up,-PI/2-(p.stance||0));
  root.quaternion.multiply(lean).multiply(turn);
  // Shoulders and head turn toward where the board is going: over the front shoulder,
  // which is the other one when riding switch.
  const ahead=cos(p.stance||0);
  body.rotation.y+=.42*ahead;
  head.rotation.y=.95*ahead;
 }
 return {wear,pose};
}
