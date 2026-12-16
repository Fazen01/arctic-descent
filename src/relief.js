// One continuous local sheet across Nordalsfjäll and the basin south of
// Klunken. Bounds are metres east and north. The last row/column abut
// the coarser regional mesh. The 4 m eastern window has its own projection.
export const basin={west:-2048,south:-3072,east:2048,north:0,step:2};
export const skyline={west:2048,south:-4096,east:5120,north:0,step:4};
export const columns=area=>(area.east-area.west)/area.step;
export const rows=area=>(area.north-area.south)/area.step;
export const width=columns(basin)+columns(skyline),height=Math.max(rows(basin),rows(skyline));

// Keep sharp rolls in the snow separate from the much broader hollows.
// The signed change of slope is zero on a plane, even a steep one. A
// positive value is a convex shoulder and a negative one a sheltered gully.
export function bakeRelief(bytes,stride,offset,area,read){
 const {step,west,south}=area,w=columns(area),h=rows(area);
 const z=new Float32Array(w*h);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)z[j*w+i]=read(west+i*step,south+j*step);
 const mid=8/step,wide=24/step;
 for(let j=mid;j<h-mid;j++)for(let i=mid;i<w-mid;i++){
   const k=j*w+i,u=4*(offset+i+j*stride);
   const a=z[k-1],b=z[k+1],c=z[k-w],d=z[k+w],centre=4*z[k];
   const l=z[k-mid],r=z[k+mid],s=z[k-mid*w],n=z[k+mid*w];
   const radius=Math.min(wide,i,w-i-1,j,h-j-1);
   const flank=(centre-z[k-radius]-z[k+radius]-z[k-radius*w]-z[k+radius*w])/(step*radius);
   const shoulder=(centre-l-r-s-n)/8;
   const lip=(centre-a-b-c-d)/step;
   // Preserve the measured gradient under changing light. Only its
   // horizontal components are needed to reconstruct an upward normal.
   const x=(a-b)/(2*step),y=(d-c)/(2*step),gain=127/Math.sqrt(1+x*x+y*y);
   bytes[u]=128+gain*x;bytes[u+1]=128+gain*y;
   bytes[u+2]=128+132*flank;
   bytes[u+3]=128+160*shoulder+92*lip;
 }
}
