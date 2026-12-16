// Diffuse contact shadows on the snow. One draw call also works on
// machines that can't afford the moving directional shadow map.
import * as T from 'three';
export function contactShadows(scene){
 const resolution=64,pixels=new Uint8Array(resolution*resolution*4);
 for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
   const k=(y*resolution+x)*4;
   const square=((x+.5)/32-1)**2+((y+.5)/32-1)**2;
   pixels[k]=pixels[k+1]=pixels[k+2]=255;
   pixels[k+3]=255*Math.max(0,1-square)**2;
 }
 const map=new T.DataTexture(pixels,resolution,resolution);
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
 const g=new T.BufferGeometry(),n=24,t=[];
 const pos=new T.BufferAttribute(new Float32Array(12*n),3);
 const color=new T.BufferAttribute(new Float32Array(16*n).fill(1),4);
 const uv=new T.BufferAttribute(new Float32Array(8*n),2);
 for(let i=0;i<4*n;i+=4){
   // Corners run clockwise as seen from above in the XZ plane.
   t.push(i,i+2,i+1,i+2,i,i+3);
   uv.setXY(i,0,0);uv.setXY(i+1,1,0);uv.setXY(i+2,1,1);uv.setXY(i+3,0,1);
 }
 g.setIndex(t);g.setAttribute('position',pos);g.setAttribute('color',color);g.setAttribute('uv',uv);
 const shadow=new T.Mesh(g,new T.MeshBasicMaterial({map,color:0x314b75,vertexColors:true,
   transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 scene.add(shadow);shadow.frustumCulled=false;
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
 return function update(c,p,east,north,angle){
   const {x,s,air}=p;
   shadow.visible=air<2.8&&!p.onLift?.seated;
   if(!shadow.visible)return;
   const co=Math.cos(angle),si=Math.sin(angle),ground=c.height(x,s);
   const slope=c.height(x+.5,s)-c.height(x-.5,s),grade=c.height(x,s-.5)-c.height(x,s+.5);
   let count=0;
   function spot(dx,z,w,h,opacity,a=0,y=0){
     const u=Math.cos(a),v=Math.sin(a);
     const alpha=opacity/(1+Math.max(0,y-slope*dx-grade*z)*3);
     for(const [i,j] of corners){
       const r=dx+i*w*u-j*h*v,b=z+j*h*u+i*w*v;
       pos.setXYZ(count,east+co*r-si*b,ground+slope*r+grade*b+.022,-north+si*r+co*b);
       color.setW(count++,alpha);
     }
   }
   const board=p.gear==='board'||p.board,fall=p.crash&&p.wreck?.body;
   const brake=p.brake||0;
   const checking=board&&!p.onLift?brake*(1-(p.swung||0))*(p.switch?-1:1):0;
   const drift=p.exploring&&!board&&!p.vehicle?(p.turn||0)*(.082+brake*.41+(p.skid||0)*.32):0;
   const a=p.yaw+drift+(board?(p.stance||0)-1.22*checking:0);
   const weight=fall?p.down:0,ride=(1-weight)/(1+air*2);
   if(ride>.005){
     if(p.vehicle){
       const motor=p.vehicle.kind==='snowmobile';
       spot(0,0,motor?.82:.55,motor?1.79:1.04,.46*ride,a);
       if(motor)spot(-.46*Math.sin(a),.46*Math.cos(a),.39,1.12,.52*ride,a);
     }else{
       spot(0,0,.57,.72,.24*ride,a);
       if(board)spot(0,0,.26,.98,ride*.53,a);
       else for(const side of [-1,1]){
         const foot=side*(.17+.115*brake);
         spot(Math.cos(a)*foot,Math.sin(a)*foot,.14,.97,ride*.53,a-side*brake*.25);
       }
     }
   }
   if(weight){
     const joint=(a,w,h=w)=>spot(a.pos.x,a.pos.z,w,h,.44*weight,0,a.pos.y-a.r);
     joint(fall.hip,.409);joint(fall.chest,.446);joint(fall.head,.28);
     for(const arm of fall.arms){joint(arm.elbow,.216);joint(arm.hand,.177)}
     for(const leg of fall.legs){
       joint(leg.knee,.237);joint(leg.foot,.194);
       if(leg.tip){joint(leg.tip,.175);joint(leg.tail,.164)}
     }
     if(fall.deck)for(const edge of fall.deck)joint(edge,.264);
   }
   g.setDrawRange(0,count*1.5);
   color.needsUpdate=pos.needsUpdate=true;
 };
}
