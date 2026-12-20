import {garment} from './tailoring.js';
// The ski kit is modelled in metres in the rider's local frame. +X is the
// wearer's right, +Z is the back. The rear panel layout is inferred from
// the front of the jacket. No photo textures are used.
import * as T from 'three';
const {cos,sin,PI,abs,sqrt,exp}=Math;
const v=(x,y,z)=>new T.Vector3(x,y,z);
const black=0x0b121d,ink=0x0c1a29,blue=0x10467e,shade=0x0c3059,edge=0x2a70b1,
 lime=0xd4e915,mitten=0xb3d723,lens=0x661b0d,cream=0xe6eced,metal=0xa9bbc8,bootBlue=0x138bca;
export const glass=lens;
// Guests have continuous front and back panels. Separate material keys
// let us recolour the cut without changing boots, straps or hardware.
const waist=0x21435e,yoke=0x1f4267,sleevesTone=0x407799,pants=0x213246;
export function guestLook(coat,id){
 const n=Math.abs(id|0),cut=n%5,accent=[0xe9e5d8,0x243b53,0x172931,0xe87b39][(n>>2)%4];
 const charcoal=0x1a2836,hem=0x10232e;
 // Plain shell, contrast yoke, two-tone anorak, varsity, dark lower panel.
 const [bottom,mid,top,arm,band]=[
   [coat,coat,coat,coat,coat],
   [coat,coat,charcoal,charcoal,coat],
   [charcoal,coat,accent,coat,accent],
   [coat,coat,coat,accent,accent],
   [hem,coat,coat,coat,hem]
 ][cut];
 const height=[1.11,1.055,.905,1.085,1.025,1.067,1.035,.967][n%8];
 const helmet=[0x132030,0xf5f2eb,0x353b47,0x1d2c49,0x901e28,0xee712f][(n+coat)%6];
 const trousers=[0x1a2636,0x192224,0x283941,0x41414f,0x273c5c,0x6a382f,0x364038][(n+coat)%7];
 // Independent silhouettes. The taper and hem affect the shell only.
 const [hemWidth,shoulders,length,loft]=[
   [.94,1.04,.91,.94],[1.09,1,1.24,1.08],[1.03,1.1,1.08,1.15],
   [.97,1.08,.96,1.05],[1.09,.97,1.39,1]
 ][cut];
 return {height,width:height*(.94+.04*(n%4)),hemWidth,shoulders,length,loft,colours:new Map([
   [waist,bottom],[blue,mid],[yoke,top],[sleevesTone,arm],[edge,band],
   [shade,top],[pants,trousers],[lime,helmet],[mitten,n%2?0x1a202a:0x343d4a],
   [bootBlue,n%3?0x252f37:0xb04c2d],[0x679333,accent]
 ])};
}

// Curved pieces of a shell, with optional partial arcs for sewn panels.
// A fifth ring coordinate slopes the seam from the front to the back.
function shell(rings,n,start=0,end=2*PI,wrinkle=0){
 const points=[],indices=[];
 for(let j=0;j<rings.length;j++){
  const [y,a,b,z=0,tilt=0]=rings[j];
  for(let i=0;i<=n;i++){
   const k=start+(end-start)*i/n,u=sin(k),w=cos(k);
   const fold=wrinkle*(sin(5*k+9*y)+.45*sin(9*k-11*y));
   points.push((a+fold)*u,y+tilt*w+wrinkle*1.6*sin(k*3+y*17),(b+fold)*w+z);
   const l=j*(n+1)+i;
   if(i&&j)indices.push(l-n-2,l-n-1,l-1,l-1,l-n-1,l);
  }
 }
 return geometry(points,indices);
}
function geometry(points,indices){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setIndex(indices);g.computeVertexNormals();return g;
}
// The frame and lens have identical curved outlines, offset from each
// other along the bridge. Both follow the wrap of the cheekbones.
function goggles(frame,n){
 const points=[],tri=[];
 for(let i=0;i<=n;i++){
  const t=2*i/n-1,r=abs(t),x=t*(frame?.142:.129);
  const nose=exp(-t*t*31);
  const top=(frame?.055:.039)-.009*t*t-.024*r**12;
  const bottom=(frame?-.082:-.068)+.047*nose+.015*t*t+.052*r**8;
  for(let j=0;j<=8;j++){
   const f=j/8,y=bottom+f*(top-bottom);
   const z=(frame?-.173:-.178)+3.42*x*x+.007*(2*f-1)**2+.01*nose*(1-f);
   points.push(x,y,z);
   const k=i*9+j;
   if(i&&j)tri.push(k-10,k-9,k-1,k-1,k-9,k);
  }
 }
 if(frame){
   // Roll the soft rubber seal back to the cheeks and temples.
   const edge=[];
   for(let i=0;i<=n;i++)edge.push(9*i);
   for(let j=1;j<=8;j++)edge.push(n*9+j);
   for(let i=n-1;i>=0;i--)edge.push(9*i+8);
   for(let j=7;j>=0;j--)edge.push(j);
   for(let i=0;i<edge.length;i++){
    const a=edge[i],k=points.length/3;
    points.push(.93*points[a*3],points[a*3+1]*.92,points[a*3+2]+.034);
    if(i)tri.push(edge[i-1],a,k,k,k-1,edge[i-1]);
   }
 }
 return geometry(points,tri);
}
// Shape the lower face in one surface so the nose, lips and cheekbones
// blend into the jaw even under low, oblique sunlight.
function face(n){
 const rows=[[-.164,.002,.003,-.085],[-.16,.038,.045,-.061],[-.15,.058,.068,-.052],
  [-.136,.069,.083,-.044],[-.117,.08,.096,-.034],[-.099,.089,.1,-.032],
  [-.074,.099,.111,-.024],[-.045,.105,.115,-.022],[.03,.099,.107,-.017]];
 const p=[],t=[];
 for(let j=0;j<=n;j++){
   const y=-.164+j*.192/n;
   let b=1;while(rows[b][0]<y)b++;
   const blend=(y-rows[b-1][0])/(rows[b][0]-rows[b-1][0]);
   const [,w,h,off]=rows[b].map((x,i)=>x*blend+rows[b-1][i]*(1-blend));
   for(let i=0;i<=n;i++){
     const a=PI*(i/n*1.22+.39),x=w*sin(a);
     const arch=(w,cy,r)=>exp(-((x/w)**2+((y-cy)/r)**2));
     const z=off+h*cos(a)-.021*arch(.016,-.075,.015)-.012*arch(.011,-.055,.031)
       -.009*arch(.023,-.082,.006)-.004*arch(.028,-.115,.004)-.003*arch(.032,-.107,.004)-.003*arch(.023,-.14,.011);
     const k=p.length/3;
     p.push(x,y,z);
     if(i&&j)t.push(k-n-2,k-n-1,k-1,k-1,k-n-1,k);
   }
 }
 return geometry(p,t);
}
function helmet({mesh,ell,box,rod,head,guest}){
 const n=guest?20:80;
 const arc=(c,rings,angle=PI)=>mesh(head,shell(rings,n,-angle,angle),c);
 ell(head,black,0,-.032,.023,.123,.133,.125);
 mesh(head,face(guest?18:86),0xd0997f).userData.face=true;

 // The helmet shell rises over the brow. The strap ends at each temple.
 arc(lime,[[-.003,.143,.157,0,-.063],[.025,.148,.161,0,-.037],[.055,.149,.166,0,-.014],
  [.081,.143,.157],[.098,.136,.148],[.115,.126,.137],[.131,.114,.125],[.145,.098,.109],[.157,.079,.089],[.166,.058,.068],[.172,.035,.043],[.175,.018,.02],[.176,.0003,.0003]]);
 arc(black,[[-.016,.12,.126,0,-.061],[-.012,.139,.151,0,-.061],
   [-.002,.143,.157,0,-.058],[.005,.143,.158,0,-.055]]);
 arc(black,[[-.038,.15,.167,0,.001],[.018,.153,.17,0,.003]],2.19);
 arc(0xf1ad35,[[-.032,.151,.169,0,.002],[-.026,.152,.17,0,.002]],2.17);
 arc(cream,[[-.021,.152,.17,0,.002],[-.019,.152,.17,0,.002]],2.17);
 box(head,ink,0,-.004,.17,.036,.076,.011);
 box(head,0x404c53,0,-.019,.178,.028,.018,.006);
 for(const d of [-1,1]){
   ell(head,black,d*.116,-.068,.011,.025,.064,.067);
   rod(head,black,v(d*.121,-.029,-.05),v(d*.051,-.158,-.084),.013);
   rod(head,0xa1b819,v(d*.127,-.025,-.054),v(d*.057,-.157,-.087),.006);
   box(head,0x232e36,d*.151,.001,-.017,.011,.057,.015);
   if(guest)continue;
   // Paired slotted vents over the brow and at the back, set on the dome.
   for(const back of [-1,1])for(let row=0;row<2;row++)for(let i=0;i<4;i++){
     const a=.28+i*.115+row*.045,y=.077+row*.019;
     const lat=row?.134:.144,depth=row?.148:.158;
     const slit=ell(head,black,d*sin(a)*lat,y,back*cos(a)*depth,.0044,.008,.0035);
     slit.rotation.set(-back*(row?.47:.31),back*d*a,d*.38,'YXZ');
   }
   for(let j=0;j<3;j++){
     const a=.138+j*.077;
     const tab=box(head,cream,d*.154*cos(a),.002,.17*sin(a),.004,.012,.007);
     tab.rotation.y=-d*a;tab.rotation.x=-.26;
   }
 }
 mesh(head,goggles(true,guest?18:42),black);
 mesh(head,goggles(false,guest?18:42),lens);
 for(const d of [-1,1]){
   ell(head,black,d*.13,-.004,-.078,.017,.046,.039);
   if(!guest)box(head,cream,d*.006,.05,-.168,.015,.003,.003).rotation.z=d*.43;
 }
}
// A slight moving reflection in the amber shield, brightest at the edge.
export function lensFinish(mat){
 mat.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 eye=normalize(vViewPosition);
    vec3 reflection=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float rim=pow(1.-clamp(dot(eye,normal),0.,1.),2.);
    float band=reflection.y+.018+.084*sin(reflection.x*9.)+.025*sin(reflection.z*37.);
    float skyGlow=exp(-abs(band)*13.);
    float brow=smoothstep(.22,.74,reflection.y);
    outgoingLight=outgoingLight*(.32-.16*brow)+vec3(.023,.002,.0008)
     +vec3(.038,.013,.008)*skyGlow
     +vec3(.085,.012,.007)*(.26+.74*rim)*(1.-smoothstep(-.05,.08,band))
     +vec3(.13,.051,.041)*rim;
    #include <opaque_fragment>`);
 };
}

// Separate panels meet down the front zipper and the centre back.
// Keep the cut asymmetric, including the reversed band on the chest.
function jacket({mesh,body,ell,rod,box,guest}){
 const n=guest?11:35;
 const rows=[
  [-.137,.006,.005,0,-.013],[-.128,.19,.143,0,-.013],[-.114,.221,.16,0,-.014],
  [-.08,.22,.164,0,-.017],[-.044,.217,.151,0,-.003],[-.024,.228,.167,0,.013],
  [.027,.224,.165,0,.019],[.046,.208,.153,0,.006],[.058,.214,.16,0,.006],
  [.122,.205,.157],[.204,.21,.157],[.313,.222,.158],[.39,.229,.155],
  [.434,.226,.151],[.473,.201,.144],[.509,.167,.138],[.546,.111,.099]
 ];
 for(const d of [-1,1]){
   const half=(c,i,j)=>mesh(body,shell(rows.slice(i,j+1),n,d>0?0:PI,d>0?PI:2*PI,.004),c);
   half(ink,0,1);
   if(guest){
     half(waist,1,9);half(blue,9,11);half(yoke,11,16);
     continue;
   }
   half(d>0?ink:blue,1,10);half(d>0?blue:ink,10,11);half(d>0?ink:blue,11,16);
   // Angled hip zip on each side and a chest pocket on the left.
   rod(body,black,v(.176*d,.166,-.089),v(.114*d,.035,-.146),.006);
   rod(body,0x40525c,v(.176*d,.166,-.092),v(.166*d,.143,-.102),.004);
 }
 for(let i=2;i<rows.length;i++){
   const zip=k=>v(0,rows[k][0]-(rows[k][4]??0),-rows[k][2]-.004);
   rod(body,black,zip(i-1),zip(i),.009);
 }
 box(body,0xd9472c,.003,.417,-.164,.009,.038,.007).rotation.z=.095;
 if(!guest){
   rod(body,black,v(-.048,.173,-.156),v(-.048,.351,-.157),.005);
   for(let j=0;j<4;j++)box(body,metal,-.143+j*.012,.299,-.128-j*.005,.008,.009,.004).rotation.y=.52;
 }
 // A snug neck gaiter, then the outside and inside of a folded hood.
 // The back hem drops to the shoulder blades. The lining curves back
 // towards the neck so there is no exposed edge, even from above.
 const collar=(c,rows)=>mesh(body,shell(rows,2*n,0,2*PI,.004),c);
 collar(black,[[.419,.08,.113,-.038],[.493,.139,.133,-.061],[.516,.134,.119,-.07],
    [.531,.147,.122,-.066],[.562,.136,.116,-.061],[.594,.115,.098,-.056]]);
 collar(shade,[[.388,.068,.071,.074,-.113],[.403,.123,.114,.075,-.119],[.425,.159,.124,.067,-.124]]);
 collar(guest?yoke:blue,[[.425,.159,.124,.067,-.124],[.449,.179,.137,.061,-.12],
   [.465,.185,.134,.058,-.122],[.474,.179,.136,.058,-.121],
   [.485,.188,.161,.048,-.109],[.5,.189,.166,.043,-.092],[.511,.18,.16,.047,-.077],
   [.519,.171,.151,.041,-.068],[.543,.178,.166,.028,-.051],
   [.561,.172,.168,.026,-.036],[.573,.16,.151,.019,-.03]]);
 collar(ink,[[.573,.16,.151,.019,-.03],[.566,.148,.142,.017,-.036],
    [.532,.134,.139,.013,-.064],[.524,.1,.132,.007,-.08],[.501,.058,.09,.015,-.077]]);
 if(!guest)for(const d of [-1,1]){
   ell(body,0x243849,d*.093,.511,-.158,.013,.012,.008);
   rod(body,black,v(.092*d,.51,-.161),v(.077*d,.458,-.168),.004);
   rod(body,ink,v(.077*d,.458,-.168),v(.078*d,.436,-.166),.006);
 }
}

export function buildKit(tools){
 const {root,head,mesh,group,ell,box,rod,guest}=tools;
 jacket(tools);helmet(tools);
 const limbs=[],n=guest?10:20;
 for(const side of [-1,1]){
   const ski=group(root),boot=group(ski),softBoot=group(ski);
   buildSkis(tools,side,ski,boot);
   // A soft snowboard boot has a padded tongue and laces in place of
   // the hard shell and buckles of an alpine boot.
   softBoot.visible=false;
   mesh(softBoot,shell([[.026,.061,.137,-.03],[.058,.084,.162,-.027],
      [.101,.082,.157,-.03],[.143,.083,.119,-.012],[.183,.088,.098,-.021],
      [.226,.095,.104,-.03],[.242,.077,.098,-.035]],n),0x1e2d3f);
   mesh(softBoot,shell([[.017,.067,.145,-.028],[.028,.084,.16,-.028],[.048,.084,.16,-.028]],n),0x0b121d);
   mesh(softBoot,shell([[.048,.084,.16,-.028],[.058,.085,.164,-.028]],n),0x9caab3);
   for(let j=0;j<4;j++)for(const d of [-1,1]){
     const y=.112+j*.021,z=-.18+.019*j;
     rod(softBoot,metal,v(.046*d,y,z),v(-.046*d,y+.021,z+.017),.0032);
   }
   const sleeve=guest?sleevesTone:side>0?ink:blue,cuffTone=guest?edge:side>0?blue:ink;
   const upper=group(root),arm=group(root),elbow=group(root),shoulder=group(root);
   const thigh=group(root),calf=group(root),cuff=group(root);
   const trousers=garment(root,[calf,thigh],[
     [-.074,.021,.022,guest?pants:black],[-.038,.105,.113],[-.014,.113,.121],[.032,.115,.124],
     [.1,.101,.112],[.24,.105,.114],[.29,.097,.106],[.33,.102,.107],
     [.54,.092,.098],[.62,.088,.09],[.7,.1,.107],[.81,.101,.104],[.9,.096,.11],
     [1,.098,.12],[1.1,.104,.118],[1.19,.099,.107],[1.26,.105,.113],
     [1.52,.113,.123],[1.74,.116,.129],[1.85,.115,.129],[2,.107,.116],[2.12,.01,.01]
   ],side>0?2:0,tools);
   const sleeves=garment(root,[upper,arm],[
     [-.32,.006,.008,sleeve],[-.28,.031,.051],[-.206,.052,.071],[-.104,.069,.086],[.035,.082,.096],
     [.3,.092,.104],[.49,.093,.106],[.61,.091,.102],[.75,.086,.093],[.8,.093,.1],
     [.91,.085,.092],[.948,.094,.097],[1,.09,.094],[1.12,.091,.097,cuffTone],
     [1.23,.088,.087],[1.26,.092,.094],[1.38,.086,.087],[1.45,.082,.086,sleeve],
     [1.58,.081,.083],[1.67,.074,.078],[1.72,.083,.086],[1.79,.075,.078],
     [1.864,.072,.077,ink],[1.905,.066,.07],[1.93,.035,.043]
   ],side>0?1:0,tools);
   const hand=group(root);
   mesh(hand,shell([[-.103,.005,.006],[-.096,.034,.044],[-.08,.049,.064],
     [-.045,.056,.073],[-.011,.058,.074],[.02,.054,.072],[.051,.053,.064],
     [.071,.064,.073],[.094,.056,.064],[.112,.031,.042],[.121,.004,.003]],n),mitten);
   mesh(hand,shell([[.026,.057,.072],[.039,.056,.073],[.055,.058,.069]],n),black);
   ell(hand,mitten,-side*.045,.002,-.04,.028,.049,.037).rotation.x=.64;
   if(!guest)box(hand,0x344351,side*.055,.043,0,.011,.025,.038);
   const pole=group(hand);
   rod(pole,black,v(0,.099,0),v(0,-.149,0),.017);
   rod(pole,ink,v(0,-.14,0),v(0,-.43,0),.011);
   rod(pole,cream,v(0,-.43,0),v(0,-1.156,0),.009);
   if(!guest)for(const y of [-.207,-.232,-.37,-.414])rod(pole,cream,v(0,y,0),v(0,y-.012,0),.012);
   ell(pole,black,0,-1.131,0,.051,.009,.051);
   rod(pole,metal,v(0,-1.14,0),v(0,-1.223,0),.006);
   limbs.push({side,ski,boot,softBoot,thigh,calf,cuff,upper,arm,elbow,shoulder,hand,pole,sleeves,trousers});
 }
 return limbs;
}

// A continuous sidewall, base and top sheet on the same curved profile.
// Each row holds distance along the deck, top height and half width.
export function deck(mesh,g,profile,thickness,top,base,wall){
 const strip=(a,b,c)=>{
   const points=[],indices=[];
   for(const [z,y,w] of profile){
     const n=points.length/3;
     for(const [d,lower] of [a,b])points.push(w*d,y-thickness*lower,z);
     if(n)indices.push(n-2,n,n+1,n-2,n+1,n-1);
   }
   mesh(g,geometry(points,indices),c);
 };
 strip([-1,0],[1,0],top);
 strip([1,1],[-1,1],base);
 strip([1,0],[1,1],wall);
 strip([-1,1],[-1,0],wall);
}
function buildSkis({mesh,ell,box,rod,guest},side,ski,boot){
 const profile=[[-1.02,.148,.001],[-1.003,.14,.037],[-.978,.119,.059],[-.93,.074,.068],[-.88,.044,.072],
  [-.82,.029,.073],[-.71,.022,.069],[-.36,.022,.06],[0,.025,.054],[.38,.022,.059],[.67,.022,.066],
  [.76,.029,.066],[.826,.056,.055],[.855,.075,.033],[.863,.08,.001]];
 deck(mesh,ski,profile,.021,cream,ink,black);
 for(const d of [-1,1]){
   const y=d<0?-.49:.47;
   box(ski,ink,0,.024,y,.103,.005,.292);
   box(ski,0x679333,.035*side,.027,y,.012,.003,.29);
   for(let j=0;j<3;j++){
     box(ski,j===2?lime:cream,0,.028,y+d*(.076-j*.028),.102,.003,.014).rotation.y=d*.39;
   }
 }
 // The toe and heel pieces belong to the skis so they come off on a board.
 for(const d of [-1,1]){
   box(ski,black,0,.049,d*.204,.112,.049,.107);
   box(ski,d>0?bootBlue:cream,0,.081,d*.193,.112,.042,.076).rotation.x=.22*d;
   box(ski,metal,0,.109,d*.196,.073,.017,.025);
 }
 // Moulded toe shell, sole and a tilted cuff with metal ratchet buckles.
 box(boot,black,0,.047,-.034,.137,.039,.30);
 ell(boot,bootBlue,0,.094,-.047,.082,.07,.159);
 mesh(boot,shell([[.057,.069,.104],[.115,.085,.118,-.012],[.165,.08,.097,-.017],
   [.213,.082,.093,-.035],[.273,.088,.096,-.045],[.29,.068,.071,-.052]],guest?10:18),bootBlue);
 ell(boot,cream,0,.127,-.11,.055,.034,.072).rotation.x=.52;
 for(const y of [.135,.17,.218,.255]){
   const z=-.025-(y-.16)*.2;
   mesh(boot,shell([[y-.012,.084,.103,z],[y+.012,.084,.103,z]],guest?10:18),cream);
   if(!guest){
     box(boot,0x354153,side*.084,y,z,.015,.024,.062);
     box(boot,metal,side*.094,y,z-.012,.009,.014,.049);
     box(boot,cream,side*.099,y,z+.014,.008,.021,.012);
   }
 }
 box(boot,cream,0,.152,.092,.04,.106,.017).rotation.x=-.26;
 if(!guest){
   for(const d of [-1,1]){
     rod(boot,0x41586c,v(d*.075,.132,.029),v(d*.102,.132,.029),.021);
     rod(boot,metal,v(d*.101,.132,.029),v(d*.106,.132,.029),.012);
   }
   for(let j=0;j<3;j++)box(boot,0xadc3d2,0,.135+j*.016,.108-j*.004,.032,.006,.008);
   box(ski,ink,0,.111,.202,.078,.057,.032).rotation.x=.31;
   box(ski,metal,0,.138,.222,.08,.008,.029);
 }
}
