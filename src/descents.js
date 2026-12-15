// Off-piste descents: Free ski runs on the open mountain (offpiste.js) that do not start
// at the top of a groomed piste. Every one is a real place in the map and elevation data.
// The first is the summit of Nordalsfjäll, the highest point of the data, from where the
// real freeride lines lead down to the ski area at Nordals.
import {highestPoint,elevation,route,pistes} from './earth.js';
import {trails} from './ski.js';
import {escapes} from './avalanche.js';

const {atan2,hypot,round}=Math;

// The marked off-piste route from the summit to the ski area, as two ways of the map
// data: the short line east off the summit and the long line it joins, which runs round
// the south side of the mountain and comes out on Ripan (11) just above Nordals.
const summitWays=[1157359329,97207528];

let list=null;
// Every descent:
//  id, name, base        what the run is called and where it ends, as on the HUD
//  note                  a line about it for the menu
//  kind                  'summit', or 'avalanche' for an avalanche escape (avalanche.js): the
//                        rider starts below the crown of a slab that breaks as the run begins
//  slide                 for an avalanche escape, the release and its path (escapes() in avalanche.js)
//  start, heading        where the rider sets off, in local metres, and which way they face
//                        (radians clockwise from north)
//  finish                the point the run is counted to, in local metres
//  height, end, drop     metres above sea level at the start and the finish, and the difference
//  length                metres along the marked route
//  guide                 index in `trails` of the groomed piste the run comes out on: its
//                        finish area and its other riders are the ones the rider meets
//  ways                  ids of the freeride lines of the map data that mark the route
//  trail                 what the game shows and keeps scores under, shaped like a trail
// The list needs loadTerrain() and measureTrails() to have run.
export function descents(){
 if(list)return list;
 list=[];
 const add=d=>{
   const g=trails[d.guide];
   d.height=round(elevation(...d.start));d.end=round(elevation(...d.finish));d.drop=d.height-d.end;
   d.trail={...g,id:d.id,seed:g.seed,name:d.name,base:d.base,grade:d.grade,legs:undefined,mark:true,descent:d.kind,
     marked:d.ways,length:d.length,start:d.height,end:d.end,drop:d.drop,climate:d.climate??g.climate};
   list.push(d);
 };
 // Nordalsfjäll: from the highest point of the data to the finish of Ripan at Nordals.
 const top=highestPoint(),guide=trails.findIndex(t=>t.id===11),ripan=route(trails[guide].ways);
 const lines=summitWays.map(id=>pistes.find(p=>p.id===id)),first=lines[0].top;
 // The long line is joined part of the way down it, where the short one ends.
 const joined=lines[1].line,from=lines[0].bottom;
 let at=0,best=Infinity;
 for(let s=0;s<=joined.length;s+=2){const q=joined.at(s),d=hypot(q[0]-from[0],q[1]-from[1]);if(d<best){best=d;at=s}}
 add({id:'nordalsfjall',name:'Nordalsfjäll',base:trails[guide].base,kind:'summit',grade:3,climate:0,guide,ways:summitWays,
   note:'From the summit to '+trails[guide].base,
   start:[top.east,top.north],heading:atan2(first[0]-top.east,first[1]-top.north),finish:ripan.at(ripan.length),
   length:round(hypot(first[0]-top.east,first[1]-top.north)+lines[0].length+joined.length-at)});
 // Avalanche escapes: one for each release found in the marked avalanche-prone areas,
 // Nordalsfjäll first. The run starts below the crown and is counted to where the snow stops.
 // The piste nearest to the end of the path is the one whose riders and finish area are near.
 const single=trails.map((t,i)=>t.legs?null:{i,line:route(t.ways)}).filter(Boolean);
 const nearest=pt=>{
   let best=Infinity,at=0;
   for(const {i,line} of single)for(let s=0;s<=line.length;s+=20){const q=line.at(s),far=hypot(q[0]-pt[0],q[1]-pt[1]);if(far<best){best=far;at=i}}
   return at;
 };
 for(const e of escapes())add({id:e.id,name:e.name,base:'Avalanche escape',kind:'avalanche',grade:3,climate:0,guide:nearest(e.end),ways:[],slide:e,
   note:e.size.name+' · crown at '+e.top+' m',
   start:e.start,heading:e.heading,finish:e.end,length:round(e.runs-e.size.slab-e.size.lead)});
 return list;
}
export const descentOf=id=>descents().find(d=>d.id===id)??null;
