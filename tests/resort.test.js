import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,nearestPiste,byInfrastructure,village} from '../src/earth.js';
import {buildings,structures,galleries,drawBuilding,registerBuilding,perimeter} from '../src/resort.js';
import {roadPiece} from '../src/railway.js';
import {valleyGeometry} from '../src/valley.js';
import {trails,course,openCourse,newRun} from '../src/ski.js';
import {feel} from '../src/feel.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
const batch=()=>({pos:[],col:[],norm:[],idx:[],line(){},box(){}});
test('all mapped outlines are accounted for and the surviving walls clear groomed snow',()=>{
 const raw=JSON.parse(read(new URL('../assets/resort.json',import.meta.url)));
 assert.equal(raw.buildings.length,village.houses.length);
 for(const [i,h] of raw.buildings.entries()){
   const [e,n]=village.houses[i],centre=j=>h.points.reduce((s,p)=>s+p[j],0)/h.points.length;
   assert.ok(Math.hypot(e-centre(0),n-centre(1))<.03,'footprint '+h.id);
 }
 assert.equal(structures.length,77);
 assert.equal(buildings().length,61);
 for(const id of [430805045,430805046,214784305,717736427,970732947])assert.ok(buildings().some(h=>h.id===id));
 for(const id of [717736434,1083272977,1083272980])assert.ok(!buildings().some(h=>h.id===id));
 for(const h of buildings())perimeter(h,.25,(x,y)=>{
   const q=nearestPiste(x,y);
   assert.ok(!q||Math.abs(q.x)>q.halfWidth+1,'wall over piste '+h.id);
 });
});
test('every course uses terrain obstacles only, keeping the lift and rail clear',()=>{
 for(const t of trails){
   for(const c of [course(t),openCourse(t)]){
     assert.deepEqual(c.huts,[]);
     assert.deepEqual(c.obstacles,c.rocks);
     for(const r of c.rocks)assert.equal(byInfrastructure(...c.xy(r.x,r.s),r.r),false,t.name);
   }
 }
});
test('snow roofs close over their exact footprints including the hotel wings',()=>{
 for(const h of buildings()){
   const b=batch();
   drawBuilding(b,h,elevation,true);
   assert.equal(b.pos.length,b.norm.length);
   assert.equal(b.pos.length,b.col.length);
   assert.ok(b.pos.every(Number.isFinite)&&b.norm.every(Number.isFinite));
   assert.ok(b.idx.every(i=>i>=0&&i*3<b.pos.length));
   let covered=0;
   for(let i=0;i<b.idx.length;i+=3){
     const [a,c,d]=b.idx.slice(i,i+3).map(n=>n*3);
     if(b.norm[a+1]<.5)continue;
     const x=n=>b.pos[n]-b.pos[a],y=n=>b.pos[a+2]-b.pos[n+2];
     covered+=(x(c)*y(d)-x(d)*y(c))*.5;
   }
   const area=h.edges.reduce((v,{a,b})=>v+(a[0]*b[1]-b[0]*a[1])*.5,0);
   assert.ok(covered>=area-.01&&covered<area*1.35,'roof '+h.id+' '+covered+' for '+area);
 }
 const mesh=valleyGeometry(elevation);
 assert.ok(mesh.index.count>1000);
 assert.ok(mesh.attributes.position.array.every(Number.isFinite));
 mesh.dispose();
});
test('one train sits beside the Katterjåkk platform, clear of the pistes',()=>{
 const labels=[],marks=[],lamps=[],b=batch();
 b.box=(...args)=>assert.ok(args.every(Number.isFinite));
 b.line=(colour,a,z,r)=>{
   assert.ok([...a,...z,r].every(Number.isFinite));
   if(colour===0xffe6b3)lamps.push(a);
 };
 for(const line of village.lines.filter(l=>l.rail)){
   for(let d=0;d<line.length;d+=5)roadPiece(b,line,d,elevation,
     name=>labels.push(name),(x,y,r)=>marks.push([x,y,r]));
 }
 assert.equal(lamps.length,4);
 assert.ok(labels.includes('Katterjåkk')&&labels.includes('Riksgränsen')&&labels.includes('Spår 1'));
 assert.ok(b.pos.every(Number.isFinite)&&b.norm.every(Number.isFinite)&&marks.length>60);
 for(const [x,y,r] of marks){
   assert.ok(x>1250&&x<1350&&y<85&&y>-40);
   const hit=nearestPiste(x,y);
   if(hit)assert.ok(Math.abs(hit.x)>hit.halfWidth+r);
 }
});
test('five mapped railway sections are snow galleries, with no rails across their roofs',()=>{
 const sections=village.lines.filter(l=>galleries.has(l.id));
 assert.equal(sections.length,5);
 for(const line of sections){
   const b=batch();let wires=0;
   b.line=(_,a,z,r)=>{if(r<.1)wires++};
   for(let i=0;i<line.length;i+=5)roadPiece(b,line,i);
   assert.ok(b.pos.length>0&&b.pos.every(Number.isFinite));
   assert.equal(wires,0);
 }
});
test('a skier hits a real wall, with only one collision outline per building',()=>{
 const h=buildings().find(b=>b.id===430805046);
 const {a,b,dx,dy}=h.long;
 const c=openCourse(trails[0]),p=newRun(c);
 registerBuilding(c,h);registerBuilding(c,h);
 assert.equal(c.structures.size,1);
 c.place(p,(a[0]+b[0])/2+dy*.29,(a[1]+b[1])/2-dx*.29,Math.atan2(-dy,dx),13);
 p.safe=0;
 feel(c,p,1/120);
 assert.ok(p.events.includes('hit'));
 assert.equal(p.wreck.what,'hut');
});
test('parking at a finish lets the rider ski away before a fresh finish counts',()=>{
 const c=openCourse(trails.find(t=>t.id===1)),p=newRun(c);
 const [x,y]=c.finish;
 c.place(p,x+4,y,0,2);
 assert.equal(c.arrive(p),false);
 assert.equal(p.where,null);
 [p.x,p.s]=c.nearest(...c.guide.xy(0,c.length-60));
 assert.equal(c.arrive(p),false);
 [p.x,p.s]=c.nearest(x,y);
 assert.equal(c.arrive(p),true);
 assert.equal(p.where.kind,'finish');
});
