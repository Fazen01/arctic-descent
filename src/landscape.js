// Mapped woodland outlines supplement WorldCover where the birch canopy
// is sparse. Rasterise once on the land grid. Never plant on ice or buildings.
import mapped from '../assets/stands.json' with {type:'json'};
import {route} from './earth.js';

export const cliff=route([mapped.cliff.points]);
// Local class distinct from ESA 10 (trees) and 20 (shrubland).
export const openWood=11;
export function coverWithStands(land){
 const result=Uint8Array.from(land);
 const cell=9,width=1001;
 for(const {rings} of mapped.woods){
   const yValues=rings.flat().map(p=>p[1]);
   for(let j=Math.ceil(Math.min(...yValues)/cell);j<=Math.floor(Math.max(...yValues)/cell);j++){
     const y=j*cell,hits=[];
     for(const points of rings)for(let k=1;k<points.length;k++){
       const [a,b]=points[k-1],[c,d]=points[k];
       if((b>y)!==(d>y))hits.push(a+(c-a)*(y-b)/(d-b));
     }
     hits.sort((a,b)=>a-b);
     for(let k=1;k<hits.length;k+=2){
       for(let i=Math.ceil(hits[k-1]/cell);i<=Math.floor(hits[k]/cell);i++){
         const index=i+500+(j+500)*width;
         if(land[index]===30||land[index]===100)result[index]=openWood;
       }
     }
   }
 }
 return result;
}
