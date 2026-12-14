// Export every downhill piste, freeride line, lift and snowmobile trail in the OSM extract
// to assets/pistes-osm.json, in the game's local metre coordinates. Run after fetch-height.mjs
// and obtaining the OSM map extract documented in README.
import {writeFileSync as write} from 'node:fs';
import {ways,path,line,height} from './geodata.mjs';

const round=v=>Math.round(v*100)/100;
const inGame=new Set([97207539,1157359320,1157359298,1157359299,1157359317,97207535,1157359297,97207531,1157359295,1157359321]);
function entry(w,extra){
 const pts=path(w.id),l=line(pts);
 const top=height(...l.at(0)),bottom=height(...l.at(l.dist));
 return {id:w.id,name:w.tags.name||w.tags['piste:name']||null,...extra,length:Math.round(l.dist),
  startHeight:Number.isFinite(top)?Math.round(top):null,endHeight:Number.isFinite(bottom)?Math.round(bottom):null,
  points:pts.map(p=>p.map(round))};
}
const tagged=ways.filter(w=>w.tags);
const pistes=tagged.filter(w=>w.tags['piste:type']==='downhill').map(w=>entry(w,{
 difficulty:w.tags['piste:difficulty']||null,
 groomed:w.tags['piste:difficulty']!=='freeride',
 alreadyInGame:inGame.has(w.id)}));
const lifts=tagged.filter(w=>['platter','chair_lift','drag_lift'].includes(w.tags.aerialway)).map(w=>entry(w,{type:w.tags.aerialway}));
const banned=w=>w.tags.snowmobile==='no'||/förbud/i.test(w.tags.name||'');
const snowmobile=tagged.filter(w=>['yes','designated'].includes(w.tags.snowmobile)&&!banned(w)).map(w=>entry(w,{kind:w.tags.note||null}));
const snowmobileBanned=tagged.filter(banned).map(w=>entry(w,{}));
write('assets/pistes-osm.json',JSON.stringify({
 note:'Local metres east and north of the game origin (see README). Heights are metres above sea level from the bundled elevation data, null outside it. Points run in OSM order, which is not always downhill. Names are as tagged in OpenStreetMap; unnamed ways have name null.',
 attribution:'Map data © OpenStreetMap contributors, Open Database License 1.0',
 pistes,lifts,snowmobile,snowmobileBanned}));
const named=pistes.filter(p=>p.name);
console.log('pistes',pistes.length,'| groomed',pistes.filter(p=>p.groomed).length,'| freeride',pistes.filter(p=>!p.groomed).length,'| named',named.length,'| lifts',lifts.length,'| snowmobile trails',snowmobile.length,'| snowmobile ban areas',snowmobileBanned.length);
for(const p of named)console.log(String(p.name).padEnd(16),String(p.difficulty).padEnd(13),String(p.length).padStart(5)+' m',String(p.startHeight).padStart(5),'->',String(p.endHeight).padEnd(5),p.alreadyInGame?'in game':'NEW');
for(const l of lifts)console.log('lift',String(l.name).padEnd(18),l.type.padEnd(11),String(l.length).padStart(5)+' m',l.startHeight,'->',l.endHeight);
