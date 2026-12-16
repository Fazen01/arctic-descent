// Sweep a single sleeve (or trouser leg) over two posed bones. The
// ring at the joint rotates half way between them. The colour panels,
// creases and reflective print follow the fabric through a deep tuck.
import * as T from 'three';
const {cos,sin,PI,min,max,abs}=Math;
const sat=x=>min(1,max(0,x));
const V=T.Vector3;
export function garment(parent,bones,profile,mark,tools){
 const {guest,tintOf,fusedPlain,fused,ghost}=tools;
 const n=guest?10:32;
 const p=[],t=[],c=[],spans=[],rings=[],weave=[];
 // A sharp colour change shares a ring position but no interpolated dye.
 function ring(row,color,connect){
   const [s,a,b,,offset=0]=row;
   const start=p.length/3,values=[];
   const pigment=tintOf(color);
   spans.push({start,count:n,tint:color});
   const bend=sat((s-.66)/.68);
   for(let i=0;i<n;i++){
     const k=2*PI*i/n;
     const crease=(.5+.5*cos(s*5.7))*sin(s*16+3.1*cos(k+.8))+.58*sin(5*k+s*7)+.39*sin(9*k-11*s);
     const f=.0054*crease*sat(a*12);
     const along=s+sat(a*15)*(.027*sin(3*k+s*4.9)+.016*cos(k*2-6*s));
     const x=sin(k)*(a+f),z=cos(k)*(b+f)+offset;
     values.push(x,along-s,z);
     p.push(x,along*.32,z);weave.push(x,along*.32,z,guest?0:mark);
     c.push(pigment.r,pigment.g,pigment.b);
     if(connect){
       const l=start+i,r=start+(i+1)%n;
       t.push(l-n,r-n,l,l,r-n,r);
     }
   }
   rings.push({start,s,bend,values});
 }
 let previous;
 for(let j=0;j<profile.length;j++){
   const row=profile[j],col=row[3]??previous;
   if(j&&previous!==col)ring(profile[j-1],col,false);
   ring(row,col,j>0);previous=col;
 }
 const g=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(p,3);
 pos.setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',pos);
 g.setAttribute('color',new T.Float32BufferAttribute(c,3));
 g.setAttribute('cloth',new T.Float32BufferAttribute(weave,4));
 g.setIndex(t);g.userData.spans=spans;fused.push(g);
 const cloth=new T.Mesh(g,fusedPlain);
 cloth.castShadow=!ghost;cloth.frustumCulled=false;parent.add(cloth);
 const centre=new V(),off=new V(),q=new T.Quaternion(),line=new V(0,1,0);
 function drape(){
   const [a,b]=bones;
   for(const ring of rings){
     const {s,bend,values,start}=ring,bone=s<1?a:b;
     centre.copy(line).multiplyScalar((s<1?s:s-1)*bone.scale.y).applyQuaternion(bone.quaternion).add(bone.position);
     q.copy(a.quaternion).slerp(b.quaternion,bend);
     for(let i=0;i<n;i++){
       off.fromArray(values,3*i);off.y*=bone.scale.y;
       off.applyQuaternion(q).add(centre);pos.setXYZ(start+i,off.x,off.y,off.z);
     }
   }
   pos.needsUpdate=true;g.computeVertexNormals();
 }
 return drape;
}

// Object-space cloth grain stays fixed to the wearer. Attenuate the weave
// before it becomes subpixel. Rigid parts use the same material with a zero
// cloth coordinate, so this doesn't cost any extra draws per rider.
export function fabricFinish(material){
 material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec4 cloth; varying vec4 vFabric;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n vFabric=cloth;');
   shader.fragmentShader='varying vec4 vFabric;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 weave=vFabric.xyz;
    float mark=vFabric.w;
    float footprint=max(length(dFdx(weave)),length(dFdy(weave)));
    if(mark<-.5){
      // Soft shadow under the foam seal, ruddy cheeks and a curved lip
      // line on the skin surface, independent of the ambient light colour.
      float x=abs(weave.x), y=weave.y;
      float shade=smoothstep(.058,.107,-y+.035*exp(-pow(x*39.,2.)));
      diffuseColor.rgb*=mix(vec3(.48,.39,.39),vec3(.98,.85,.82),shade);
      diffuseColor.rgb*=1.-vec3(.05,.21,.18)*exp(-pow(abs(x-.054)*31.,2.)-pow(abs(y+.089)*44.,2.));
      float dy=y+.11-4.1*x*x;
      float lips=1.-smoothstep(.76,1.,length(vec2(x/.036,dy/.0086)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.073,.065),lips*.82);
      diffuseColor.rgb*=1.-.73*(1.-smoothstep(.0008,.0029,abs(dy)))*(1.-smoothstep(.024,.037,x));
      diffuseColor.rgb*=1.-.74*exp(-pow(abs(x-.009)*226.,2.)-pow(abs(y+.086)*430.,2.));
    }else if(dot(vFabric,vFabric)>.0000001){
      float a=weave.y*69.+4.*sin(13.*weave.x+6.*weave.y)+2.5*sin(26.*weave.z+9.*weave.x);
      float b=weave.y*127.+sin(40.*weave.x-12.*weave.z)+4.*sin(14.*weave.z-23.*weave.y);
      float fold=sin(a)*.5+.5;
      float puckers=.5+.5*sin(b+cos(a)*1.6);
      float gather=.5+.5*sin(23.*weave.y+13.*weave.x-6.*weave.z);
      float thread=(sin(weave.y*1700.)+sin((weave.x+weave.z)*1540.))*.045;
      diffuseColor.rgb*=.94+gather*(.14*fold-.34*pow(fold,7.)+.135*puckers-.23*pow(puckers,8.))
         +thread*(1.-smoothstep(.0006,.0023,footprint));
      if(mark>.5){
        bool sleeve=mark<1.5;
        vec2 uv=vec2(dot(weave.xz,sleeve?vec2(.65,-.76):vec2(.72,.69)),weave.y-(sleeve?.116:.05));
        float crossDist=max(max(abs(uv.x),abs(uv.y))-.038,abs(abs(uv.x)-abs(uv.y))-.016);
        float mask=1.-smoothstep(-.001,.001+min(.007,footprint),crossDist);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.73,.76),mask*step(.03,weave.x)*step(.03,sleeve?weave.z:-weave.z));
      }
    }`);
 };
}
