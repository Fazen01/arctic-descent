// The open mountain: data extent, real piste and lift lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {loadTerrain,elevation,extent,covered,edgeDistance,gridHeight,pistes,realLifts,snowmobileTrails,nearestPiste} from '../src/earth.js';

loadTerrain(read(new URL('../assets/terrain.bin',import.meta.url)));
const geo=JSON.parse(read(new URL('../assets/geometry.json',import.meta.url)));
const osm=JSON.parse(read(new URL('../assets/pistes-osm.json',import.meta.url)));

// Independent decoder: the samples exactly as stored in the file.
const stored=[];
{
 const data=read(new URL('../assets/terrain.bin',import.meta.url));
 let value=0;
 for(let i=0;i<data.length;i++){const code=data[i];value=code===255?data[++i]+256*data[++i]:value+code-127;stored.push(value)}
}

test('the extent of the elevation data is read from the data',()=>{
 assert.equal(extent.width,geo.width);
 assert.equal(extent.rows,stored.length/geo.width);
 assert.ok(extent.spacing>1.9&&extent.spacing<2.1);
 const centre=extent.corners.reduce((a,c)=>[a[0]+c[0]/4,a[1]+c[1]/4],[0,0]);
 for(const corner of extent.corners){
   // A step toward the middle is inside the data, a step away from it is outside.
   const dx=centre[0]-corner[0],dy=centre[1]-corner[1],l=Math.hypot(dx,dy);
   assert.ok(covered(corner[0]+5*dx/l,corner[1]+5*dy/l));
   assert.ok(!covered(corner[0]-5*dx/l,corner[1]-5*dy/l));
   assert.ok(Math.abs(edgeDistance(...corner))<.05);
 }
 assert.ok(covered(0,0,1000));
 assert.ok(!covered(extent.east+10,0)&&!covered(0,extent.north+10));
 assert.ok(Number.isFinite(elevation(extent.east+500,extent.north+500)));
});
test('heights recorded with the pistes and lifts agree with the grid',()=>{
 let checked=0;
 for(const way of [...osm.pistes,...osm.lifts]){
   for(const [point,height] of [[way.points[0],way.startHeight],[way.points.at(-1),way.endHeight]]){
    if(height==null||!covered(...point,4))continue;
    assert.ok(Math.abs(elevation(...point)-height)<1.5,way.id+' '+point);
    checked++;
   }
 }
 assert.ok(checked>100);
});
test('elevation at a grid sample is the stored sample',()=>{
 // Walk the whole grid, including the corners the 100 m lattice does not reach.
 for(let sy=3;sy<extent.rows-3;sy+=97)for(let sx=3;sx<extent.width-3;sx+=89){
   const [east,north]=extent.local(sx,sy);
   assert.ok(covered(east,north));
   assert.ok(Math.abs(elevation(east,north)-gridHeight(sx,sy))<.02,'sample '+sx+','+sy);
   const raw=.1*stored[sy*extent.width+sx];
   // The geoid separation is about 31.7 m here and varies by centimetres.
   assert.ok(Math.abs(raw-gridHeight(sx,sy)-31.74)<.2);
 }
});
test('every numbered piste on the resort map is present, except Mössan',()=>{
 const names={1:'Skimastern',2:'Kanan',3:'Gränsleden 1',4:'Gränsleden 2',5:'BH-löpan',7:'Blåbärsbacken',8:'Lingonstigen',
  9:'Vargtassen',10:'Lämmeln',11:'Ripan',12:'Fjällräven',13:'Klunken',14:'Smygarn',15:'Apelsinklyftan',16:'Yankee',17:'Transporten'};
 for(const [number,name] of Object.entries(names)){
   const found=pistes.filter(p=>p.number===+number);
   assert.ok(found.length,name);
   for(const p of found){
    assert.equal(p.name,name);
    assert.ok(p.groomed&&p.inside);
    assert.ok(p.topHeight>p.bottomHeight);
    assert.ok(Math.abs(elevation(...p.top)-p.topHeight)<.01&&Math.abs(elevation(...p.bottom)-p.bottomHeight)<.01);
   }
 }
 assert.ok(!pistes.some(p=>p.number===6||/mössan/i.test(p.name||'')));
 assert.equal(pistes.length,osm.pistes.length);
 assert.ok(pistes.filter(p=>!p.groomed).length>=40);
});
test('the six lifts run from the lower station to the upper one',()=>{
 assert.equal(realLifts.length,6);
 for(const lift of realLifts){
   assert.ok(lift.name&&['platter','drag_lift','chair_lift'].includes(lift.type));
   assert.ok(elevation(...lift.top)-elevation(...lift.bottom)>80);
   assert.deepEqual(lift.line.at(0),lift.bottom);
 }
 assert.equal(realLifts.filter(l=>l.chair).length,2);
 assert.ok(snowmobileTrails.length>=10&&snowmobileTrails.some(t=>t.inside));
});
test('the nearest groomed piste is found from any point',()=>{
 for(const piste of pistes.filter(p=>p.groomed&&p.length>60)){
   for(let s=20;s<piste.length-20;s+=37){
    const hit=nearestPiste(...piste.path[s]);
    assert.ok(hit&&Math.abs(hit.x)<.5,piste.name+' at '+s);
   }
 }
 assert.equal(nearestPiste(extent.east,extent.north),null);
 const smygarn=pistes.find(p=>p.number===14),[a,b]=[smygarn.path[400],smygarn.path[410]];
 const right=[a[0]+(b[1]-a[1]),a[1]-(b[0]-a[0])];
 const hit=nearestPiste(...right);
 assert.ok(hit.x>8&&hit.x<12);
});
