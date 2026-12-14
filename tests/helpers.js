// Shared by the test files. Not a test itself.
import {modeOf} from '../src/modes.js';
// A straight test slope with a chosen height profile, to check the physics on its own.
export const slope=(profile,length=600)=>({trail:{length},length,free:true,gates:[],obstacles:[],bumps:[],
 center:()=>0,span:()=>30,lip:()=>0,base:profile,height:(x,s)=>profile(s),bearing:()=>0,xy:(x,s)=>[x,s]});
// A careful rider: aims inside the next gate and brakes when the turn cannot be made.
export function careful(c,p,i,memo){
 if(i%18===0){
  const t=c.trail,m=modeOf(p.mode),g=c.gates[p.next]??{s:t.length,x:0,w:5},n=c.gates[p.next+1];
  const aim=g.x+(n?Math.sign(n.x-g.x)*g.w*.35:0),ds=Math.max(3,g.s-p.s);
  memo.steer=Math.max(-1,Math.min(1,(Math.atan2(aim-p.x,ds)*1.6-p.yaw*.6)/.8));
  const time=ds/Math.max(p.speed,1);
  memo.brake=Math.abs(g.x-p.x)-g.w*.7>.5*(m.grip||60)*.55*time*time;
 }
 return {steer:memo.steer,brake:memo.brake,tuck:!memo.brake};
}

