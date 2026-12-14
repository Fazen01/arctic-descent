import {survey,route,elevation,angleDiff} from './earth.js';
// s is distance along the mapped piste, x is lateral displacement to its right.
// World coordinates are east, elevation and negative north, all in metres.
export const trails = [
 {id:14,name:'Smygarn',base:'Katterjåkk',grade:0,ways:[97207539],n:13,target:57,
  side:-1,width:19,climate:0,
  path:'M200 472 C167 477 148 503 118 523 Q81 552 64 606 L29 667'},
 {id:7,name:'Blåbärsbacken',base:'Katterjåkkliften',grade:1,ways:[1157359320,1157359298,1157359299],n:17,target:64,
  side:-1,width:17,climate:1,
  path:'M559 220 C470 244 437 291 404 324 S353 362 316 382 L220 448'},
 {id:15,name:'Apelsinklyftan',base:'Riksgränsen',grade:1,ways:[1157359317],n:20,target:86,
  side:1,width:15,climate:2,
  path:'M322 438 Q307 479 341 523 T387 584 Q393 624 477 621 T598 634 L699 615'},
 {id:3,name:'Gränsleden 1 + 2',base:'Skimastern',grade:2,ways:[97207535,1157359297,97207531],n:17,target:58,
  side:1,width:16,climate:0,
  path:'M606 226 C652 241 687 225 717 250 S771 280 758 307 C805 339 919 352 884 412 L861 485'},
 {id:9,name:'Vargtassen',base:'Nordals',grade:2,ways:[1157359321],n:16,target:55,
  side:1,width:17,climate:1,
  path:'M547 220 Q393 243 329 322 T199 453'},
 {id:1,name:'Skimastern',base:'Riksgränsen',grade:3,ways:[1157359295],n:5,target:17,
  side:-1,width:14,climate:1,
  path:'M861 485 Q858 535 871 551 L850 580'}
].map(t=>({...t,length:route(t.ways).length,seed:t.id}));
// The junctions are part of the continuous course. Only the final station
// gets a finish area, so the two legs share a clock, gates and one replay.
function fullDescent(upper,lower,target){
 const top=trails[upper],bottom=trails[lower];
 const ways=top.ways.concat(bottom.ways),id=top.id*100+bottom.id;
 const path=top.path+' L'+bottom.path.slice(1);
 const grade=Math.max(top.grade,bottom.grade);
 return {...top,ways,id,seed:id,grade,path,target,name:bottom.base,base:bottom.base,
    n:top.n+bottom.n,legs:[upper,lower],length:route(ways).length};
}
trails.push(fullDescent(1,0,125),fullDescent(3,5,72));
export function measureTrails(){
 for(const t of trails){
   const line=route(t.ways);
   t.start=Math.round(elevation(...line.at(0)));
   t.end=Math.round(elevation(...line.at(line.length)));
   t.drop=t.start-t.end;
 }
}
export const levels=['Easy','Intermediate','Advanced','Expert'];
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const mix=(a,b,t)=>a+(b-a)*t;
export const ease=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
export function seeded(s){return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
export const format=t=>{
 const hundredths=Math.floor(t*100+.0001),pair=v=>String(v).padStart(2,'0');
 return pair(Math.floor(hundredths/6000))+':'+pair(Math.floor(hundredths/100)%60)+'.'+pair(hundredths%100);
};
const {abs,sin,cos,min,max,sqrt}=Math;
export function course(trail,free=false){
 const {length:L,n,side,grade:g,width,seed}=trail;
 const data=survey(trail),{base,xy,bearing}=data;
 const rnd=seeded(seed*7919),gates=[],bumps=[],rocks=[],huts=[];
 const center=()=>0;
 function span(s){return width+sin(s*.027)*1.45+cos(s*.011)*1.9+ease(L-65,L,s)*4}
 // Each jump has a smooth approach and a lip. Skiers can ride it or pop early.
 function lip(x,s){
   let h=0;
   for(const r of bumps){
     let d=s-r.s;
     if(d< -8||d>4||abs(x-r.x)>r.w)continue;
     h+=r.h*ease(r.w,r.w*.58,abs(x-r.x))*(d<=0?((d+8)/8)**1.65:1-ease(0,4,d));
   }
   return h;
 }
 function height(x,s,source){
   const ground=source??elevation(...xy(x,s));
   const edge=abs(x)-span(s);
   if(edge>18)return ground;
   const profile=base(s);
   const tilt=clamp(ground-profile,-abs(x)*.085,abs(x)*.085)*(.58-.5*ease(L-60,L,s));
   const packed=profile+tilt+.055*sin(.15*s+x*.15)+lip(x,s);
   return mix(packed,ground,max(ease(-3,17,edge),ease(-20,-42,s),ease(L+15,L+57,s)));
 }
 const spacing=(L-100)/(n-1);
 for(let i=0;i<n;i++){
   const s=50+i*spacing,offset=i?((i%2?-1:1)*(.88+.12*sin(i*1.6))*(7.1+g*.64)):0;
   gates.push({s,x:center(s)+offset,w:[5.6,5.4,5.1,4.6][g],passed:0});
   if(i%4===2&&i<n-1){
     let at=s+spacing*.45;
     bumps.push({s:at,x:center(at)+(g>1?1:-1)*cos(i)*2,w:4.7,h:1.55+g*.18});
   }
 }
 for(let s=23;s<L+45;s+=4+rnd()*6){
   let sign=rnd()<.5?1:-1;
   let d=span(s)+1.3+rnd()**1.7*28;
   let r=.42+rnd()**2*2.45;
   rocks.push({x:center(s)+d*sign,s,r});
   if(rnd()<.45)rocks.push({x:center(s)+(d+2.6)*sign,s:s+1.4,r:r*.57});
 }
 for(let i=0;i<7;i++){
   const s=L-36+Math.floor(i/2)*23,sign=(i%2?1:-1);
   huts.push({x:(span(s)+15+rnd()*14)*sign,s,r:5});
 }
 return {...data,trail,free,gates,bumps,rocks,huts,center,span,lip,height,obstacles:[...rocks,...huts]};
}
export const stepSize=1/120;
export function newRun(course){
 const state={s:0,x:0,speed:6.5,y:course.height(0,0),air:0,vy:0,turn:0,lean:0,yaw:0,tuck:0,brake:0,
  crash:0,off:false,spring:0,lock:0,time:0,penalty:0,passed:0,next:0,streak:0,longest:0,
  jumps:0,top:0,airtime:0,flight:0,done:false,record:[],events:[]};
 for(const gate of course.gates)gate.passed=0;
 sample(state);
 return state;
}
function sample(p){
 p.record.push([p.s,p.x,p.y,p.air,p.lean,p.yaw,p.tuck].map(v=>Math.round(v*100)));
}
export function replayAt(record,t){
 if(!record||t*10>=record.length-1)return null;
 const i=Math.floor(t*10),a=record[i],b=record[i+1],f=t*10-i;
 const [s,x,y,air,lean,yaw,tuck]=a.map((v,k)=>mix(v,b[k],f)*.01);
 return {s,x,y,air,lean,yaw,tuck,brake:0,crash:0,spring:0};
}
export function simulate(c,p,input,dt=stepSize){
 if(p.done)return;
 const {trail:t,center,height,span,lip}=c;
 p.time+=dt;
 p.lock=max(0,p.lock-dt);
 p.crash=max(0,p.crash-dt);
 p.spring*=Math.exp(-dt*8);
 const grounded=p.air<=.001;
 const x=p.x,s=p.s,dx=x-center(s),w=span(s);
 const off=ease(w-1,w+7,abs(dx));
 if(off>.65&&!p.off)p.events.push('powder');
 p.off=off>.65;
 const control=grounded?1:.21;
 let steering=input.steer||0;
 if(p.crash>.42)steering=0;
 const returnForce=ease(w+1,w+9,abs(dx));
 steering=mix(steering,-Math.sign(dx),returnForce);
 p.turn=mix(p.turn,steering,1-Math.exp(-dt*control*8.6));
 p.lean=mix(p.lean,p.turn,1-Math.exp(-dt*10));
 p.tuck=mix(p.tuck,input.tuck&&!input.brake?1:0,1-Math.exp(-dt*6.5));
 p.brake=mix(p.brake,input.brake&&grounded?1:0,1-Math.exp(-dt*9));
 const fall=clamp((c.base(s-3)-c.base(s+3))/6,-.095,.56);
 const resistance=.011-.004*p.tuck+.016*off;
 const pull=1.84+fall*11.4+p.tuck*.46;
 const force=pull-resistance*p.speed*p.speed-abs(p.turn)**1.7*2.7-p.brake*(10+p.speed*.46);
 p.speed=clamp(p.speed+(grounded?force:fall*5)*dt,1.9,37);
 const homestretch=ease(t.length-65,t.length-10,s);
 const finishSteer=-Math.sign(dx)*ease(8,12,abs(dx))*homestretch;
 const heading=mix(p.turn*(.84+.22*p.brake-.10*p.tuck),finishSteer,Math.abs(finishSteer));
 p.yaw=mix(p.yaw,clamp(heading,-1.15,1.15),1-Math.exp(-dt*(grounded?10:2.4)));
 p.s+=p.speed*cos(p.yaw)*dt/sqrt(1+fall*fall);
 p.yaw-=angleDiff(c.bearing(p.s),c.bearing(s))*(c.free?1:.76);
 p.x+=p.speed*sin(p.yaw)*dt;
 p.x=clamp(p.x,center(p.s)-span(p.s)-11,center(p.s)+span(p.s)+11);
 const floor=height(p.x,p.s);
 const jump=c.bumps.find(r=>s<r.s&&p.s>=r.s&&abs(r.x-p.x)<r.w*.85);
 if(grounded&&!p.lock&&!p.crash&&(input.jump||jump)){
   const power=(input.jump?4.7:2.5)+(jump?min(5.5,.205*p.speed*lip(p.x,p.s)):0);
   p.vy=power-fall*p.speed*cos(p.yaw);
   p.y=Math.max(p.y,floor+.055);p.air=.01;p.lock=.62;p.jumps++;p.events.push('jump');
 }
 if(p.air>0){
   p.vy-=11.8*dt;p.y+=p.vy*dt;
   p.air=max(0,p.y-floor);
   p.airtime+=dt;p.flight+=dt;
   if(p.air<=.001){
     p.y=floor;p.air=0;p.spring=1;p.vy=0;
     if(p.flight>.25)p.events.push('land');
     p.flight=0;
   }
 }else p.y=floor;
 if(!p.crash&&off>.01&&p.air<1.6){
   for(const obj of c.obstacles){
     if(abs(obj.s-p.s)>obj.r+1)continue;
     if((obj.s-p.s)**2+(obj.x-p.x)**2<(obj.r+.22)**2){
       p.crash=1.35;p.speed=max(4,p.speed*.29);p.streak=0;
       p.turn=-Math.sign(dx)*.93;p.yaw=p.turn*.88;
       p.x=center(p.s)+Math.sign(dx)*min(abs(dx),w-1.6);
       p.y=height(p.x,p.s);p.air=0;p.events.push('hit');break;
     }
   }
 }
 p.top=max(p.top,p.speed);
 if(!c.free&&p.next<c.gates.length){
   const gate=c.gates[p.next];
   if(p.s>=gate.s){
     p.next++;
     const clean=abs(mix(x,p.x,(gate.s-s)/(p.s-s))-gate.x)<=gate.w+.12;
     gate.passed=clean?1:-1;
     if(clean){p.passed++;p.streak++;p.longest=max(p.streak,p.longest);p.events.push('gate')}
     else{p.streak=0;p.penalty+=2;p.events.push('miss')}
   }
 }
 if(!c.free&&p.time*10>=p.record.length&&p.record.length<7200)sample(p);
 if(p.s>=t.length){p.done=true;p.events.push('finish')}
}
