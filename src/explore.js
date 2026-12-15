// Free navigation uses the same local metres as the skiing simulation.
import {pistes,covered,elevation,nearestPiste,angleDiff,byInfrastructure} from './earth.js';
import {queue} from './boarding.js';
import {lifts} from './lifts.js';
import {buildings} from './resort.js';

const {round,min,max,hypot,atan2}=Math;
// Numbers on the posted resort map, from Katterjåkk to the upper chair.
export const stationOrder=['Katterjåkkliften','Nordalsliften','Solliften','Vinkelliften','Nedre stolliften','Övre stolliften'].map(name=>lifts.find(l=>l.name===name));
export const boardingDistance=55;
export function nearbyLift(east,north){
 let best;
 for(const lift of lifts){
   const q=queue(lift),dx=q.east-east,dy=q.north-north;
   const metres=hypot(dx,dy);
   if(!best||metres<best.metres)best={lift,metres,angle:atan2(dx,dy)};
 }
 return best;
}
export function liftDirection(p){
 const near=nearbyLift(p.east,p.north);
 const offset=angleDiff(near.angle,p.heading);
 return {...near,arrow:['↑','↗','→','↘','↓','↙','←','↖'][(round(offset*4/Math.PI)+8)%8]};
}
export function dropPoint(east,north){
 if(!covered(east,north,35))return null;
 // Do not spawn inside a roof, in the wheel, or on a lift tower.
 if(byInfrastructure(east,north)||buildings().some(h=>east>h.x0-2&&east<h.x1+2&&north>h.y0-2&&north<h.y1+2))return null;
 const hit=nearestPiste(east,north);
 let heading=atan2(elevation(east-12,north)-elevation(east+12,north),
                   elevation(east,north-12)-elevation(east,north+12));
 if(hit&&Math.abs(hit.x)<hit.halfWidth){
   const a=hit.piste.line.at(hit.s-4),b=hit.piste.line.at(hit.s+8);
   heading=atan2(b[0]-a[0],b[1]-a[1]);
 }
 return {east,north,heading};
}

// North-up hillshade. Cache the two map scales and repaint only the rider and pin.
const W=760,H=660,bases=[];
function drawBase(point,metres,west,northEdge){
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d'),im=g.createImageData(W,H),v=im.data;
 const z=new Float32Array(W*H);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++)z[j*W+i]=elevation(west+i*metres,northEdge-j*metres);
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
   const k=i+j*W,h=z[k],a=i&&i<W-1?(z[k+1]-z[k-1])/(2*metres):0,b=(z[k+W]-z[k-W])/(2*metres)||0;
   const sun=(.56+a*.7+b*.56)/hypot(1,a,b);
   const contour=(h%50)<max(1,hypot(a,b)*4)?17:0;
   const light=min(170,max(10,55+sun*85+(h-650)*.11-contour));
   const visible=covered(west+i*metres,northEdge-j*metres,35);
   v.set(visible?[light+40,light*.87+90,light*.74+123,255]:[42,67,92,255],k*4);
 }
 g.putImageData(im,0,0);g.lineJoin=g.lineCap='round';
 const line=(pts,w,color)=>{
   g.beginPath();for(const p of pts)g.lineTo(...point(...p));g.lineWidth=w;g.strokeStyle=color;g.stroke();
 };
 for(const p of pistes)if(p.groomed){
   line(p.line.pts,6,'#f3fcffbf');line(p.line.pts,2.7,'#1685af');
 }
 g.font='bold 19px sans-serif';g.textAlign='center';g.textBaseline='middle';
 for(const [i,l] of stationOrder.entries()){
   line(l.line.pts,6,'#f4fcff');line(l.line.pts,3.8,'#0e3653');
   const [x,y]=point(...l.bottom);
   g.beginPath();g.arc(x+(i===1?10:i===2?-10:0),y,13,0,Math.PI*2);g.fillStyle='#ffcb48';g.fill();
   g.strokeStyle='#0a2941';g.lineWidth=2;g.stroke();g.fillStyle='#0a2941';g.fillText(String(i+1),x+(i===1?10:i===2?-10:0),y);
 }
 for(const [name,x,y] of [['Riksgränsen',-522,1050],['Katterjåkk',1252,310],['Nordalsfjäll',-1510,metres===5?-1740:-1875],['Nordals',134,-483]]){
   g.lineWidth=5;g.strokeStyle='#edf8ff';g.strokeText(name,...point(x,y));
   g.fillStyle='#0b3047';g.fillText(name,...point(x,y));
 }
 g.textAlign='left';g.fillStyle='#0b3047';g.fillRect(14,H-48,148,34);g.fillStyle='#fff';
 g.fillText('↑ N',23,H-31);g.fillRect(66,H-24,80,2);g.fillText(80*metres+' m',78,H-35);
 return canvas;
}

export function travelMap(canvas,rider,initial,change,selectLift){
 canvas.width=W;canvas.height=H;
 const g=canvas.getContext('2d');
 let wide=!!rider&&(rider.east< -2090||rider.east>1630||rider.north>1150||rider.north< -2070);
 let metres,west,northEdge,pin;
 const point=(x,y)=>[(x-west)/metres,(northEdge-y)/metres];
 function draw(next){
   pin=next;
   [metres,west,northEdge]=wide?[11,-4500,3120]:[5,-2130,1190];
   bases[+wide]??=drawBase(point,metres,west,northEdge);
   g.drawImage(bases[+wide],0,0);
   if(rider){
     const [x,y]=point(rider.east,rider.north);
     g.save();g.translate(x,y);g.rotate(rider.heading);
     g.beginPath();g.moveTo(0,-18);g.lineTo(11,11);g.lineTo(0,6);g.lineTo(-11,11);g.closePath();
     g.fillStyle='#007dfc';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke();g.restore();
   }
   if(pin){
     const [x,y]=point(pin.east,pin.north);
     g.lineWidth=4;g.strokeStyle='#fff';g.fillStyle='#e93636';
     g.beginPath();g.arc(x,y,10,0,Math.PI*2);g.fill();g.stroke();
   }
   change(pin,wide);
 }
 canvas.onclick=e=>{
   const box=canvas.getBoundingClientRect();
   const x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height;
   for(const [i,lift] of stationOrder.entries()){
     const [a,b]=point(...lift.bottom);
     if(hypot(a+(i===1?10:i===2?-10:0)-x,b-y)<=13){
       draw(null);
       g.beginPath();g.arc(a+(i===1?10:i===2?-10:0),b,16,0,Math.PI*2);
       g.strokeStyle='#e93636';g.lineWidth=4;g.stroke();
       selectLift(i);return;
     }
   }
   draw(dropPoint(west+x*metres,northEdge-y*metres));
 };
 draw(initial[0]);
 return {preset:index=>draw(initial[index]),zoom(){wide=!wide;draw(pin)}};
}
