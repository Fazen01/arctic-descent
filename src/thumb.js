// A thumb can steer and regulate speed in the same gesture. Keep a
// small neutral zone and soften the first few degrees of edge pressure.
export function axes(dx,dy){
 const axis=t=>{
   const v=Math.max(0,Math.min(1,(Math.abs(t)-.125)/.75));
   return Math.sign(t)*v*(.65+.35*v);
 };
 const y=axis(dy);
 return {steer:axis(dx),tuck:Math.max(-y,0),brake:Math.max(y,0)};
}

export function thumbControl(pad,jump,onFlick){
 const knob=pad.querySelector('b');
 const state={...axes(0,0),flip:0,side:0,clear};
 let stick=null,air=null;
 function release(){
   stick=null;Object.assign(state,axes(0,0));
   knob.style.transform='';pad.classList.remove('pressed');
 }
 function endJump(){air=null;state.side=state.flip=0}
 function clear(){release();endJump()}
 function move(e){
   if(stick?.id!==e.pointerId)return;
   const x=(e.clientX-stick.x)/stick.r,y=(e.clientY-stick.y)/stick.r;
   const scale=stick.r*.68/Math.max(1,Math.hypot(x,y));
   knob.style.transform='translate('+x*scale+'px,'+y*scale+'px)';
   Object.assign(state,axes(x,y));
 }
 pad.addEventListener('pointerdown',e=>{
   if(stick)return;
   e.preventDefault();pad.setPointerCapture(e.pointerId);
   const b=pad.getBoundingClientRect();
   stick={id:e.pointerId,x:b.left+b.width/2,y:b.top+b.height/2,r:b.width/2};
   pad.classList.add('pressed');move(e);
 });
 pad.addEventListener('pointermove',move);
 // From Jump, slide up/down for a flip or sideways to roll. The
 // captured pointer keeps Jump held outside the original button.
 jump.addEventListener('pointerdown',e=>{
   if(jump.textContent==='Jump')air={id:e.pointerId,x:e.clientX,y:e.clientY};
 });
 jump.addEventListener('pointermove',e=>{
   if(air?.id!==e.pointerId||air.fired)return;
   const x=e.clientX-air.x,y=e.clientY-air.y;
   state.side=Math.abs(x)>Math.max(19,Math.abs(y))?Math.sign(x):0;
   state.flip=!state.side&&Math.abs(y)>19?Math.sign(y):0;
   if(state.side||state.flip){
     air.fired=true;
     onFlick(state.side,state.flip);
   }
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
   pad.addEventListener(type,e=>{if(stick?.id===e.pointerId)release()});
   jump.addEventListener(type,e=>{if(air?.id===e.pointerId)endJump()});
 }
 return state;
}
