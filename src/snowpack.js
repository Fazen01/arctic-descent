// A 20.48 m square of worked snow at 2 cm per sample. Build once so
// intersections, broken crust and powder ridges filter together at distance.
// The heights here affect normals and shading only.
import {seeded} from './ski.js';

export const snowSize=1024;
export function snowpack(){
 const rand=seeded(1914),n=snowSize,wrap=n-1;
 const {sin,cos,abs,min,max,floor,PI}=Math;
 const cut=new Float32Array(n*n),bank=new Float32Array(n*n);
 // Edged turns cut narrow paired grooves. A skidding turn ploughs a
 // broader fan of loose grains to the outside of its arc.
 for(let i=0;i<31;i++){
   const phase=rand()*2*PI,offset=rand()*n,period=rand()<.33?2:1;
   const swing=(34+rand()*138)/period,pitch=i%5===0?(i%2?1:-1):0;
   const depth=.27+rand()*.63,board=i%4===0,feet=board?[0]:[-1,1];
   const space=6+rand()*4,smear=rand()**2*(board?12:6);
   for(let j=0;j<n;j++){
     const t=j*2*PI/n,angle=t*period+phase;
     const line=offset+pitch*j+swing*sin(angle)+13*cos(3*t-phase);
     const tangent=pitch+2*PI/n*(swing*period*cos(angle)-39*sin(3*t-phase));
     const scale=Math.sqrt(1+tangent*tangent),outside=sin(angle)>0?1:-1;
     const load=depth*(.64+.29*abs(sin(angle))+.12*cos(5*t+phase));
     const width=(board?2.12:1.41)+smear*sin(angle)**4;
     for(const side of feet){
       const centre=line+side*scale*(space+1.4*cos(2*t+phase));
       const radius=(width+6)*scale;
       for(let x=floor(centre-radius);x<=centre+radius;x++){
         const k=(x&wrap)+j*n,d=(x-centre)/scale;
         const base=max(0,min(1,(width+.86-abs(d))*.86));
         const berm=max(0,1-abs(d*outside-width-1.6)/3.2);
         const grains=rand();
         const h=berm*(.28+grains*grains*.95)-base*(.94+.16*grains);
         if(h!==0)cut[k]=cut[k]*(1-.58*load)+load*h;
       }
     }
   }
 }
 // Wind scallops on ungroomed snow. The leading lip is steep with
 // a shallow hollow below it. The long tail tapers into the snowpack.
 for(let i=0;i<2500;i++){
   const x0=rand()*n,y0=rand()*n,len=8+rand()**2*98,w=2+rand()*len*.18;
   const strength=(.25+rand()*.74)*Math.min(1,len/36),tilt=(rand()-.5)*.49;
   for(let x=-floor(len);x<len;x++){
     const along=x/len,bell=1-along*along;
     const top=y0+tilt*x+w*(along*along+.1*sin(along*6));
     const span=w*(.3+.7*bell);
     for(let j=floor(top-span);j<=top+span*2;j++){
       const q=(j-top)/span;
       const crest=max(0,1-abs(q)*(q<0?3.8:.5));
       const lee=max(0,1-abs(q+.31)*2.1);
       const k=((floor(x0)+x)&wrap)+(j&wrap)*n;
       bank[k]+=strength*bell*(crest*crest-.37*lee)*(.92+.16*rand());
     }
   }
 }
 const rgba=new Uint8ClampedArray(n*n*4);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=i+j*n;
   rgba[k*4]=128+124*(cut[j*n+((i+1)&wrap)]-cut[j*n+((i-1)&wrap)]);
   rgba[k*4+1]=128+124*(cut[((j+1)&wrap)*n+i]-cut[((j-1)&wrap)*n+i]);
   rgba[k*4+2]=128+126*cut[k];
   rgba[k*4+3]=96+138*bank[k];
 }
 return new Uint8Array(rgba.buffer);
}
