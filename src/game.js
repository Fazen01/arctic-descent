import {trails,levels,openCourse,newRun,simulate,stepSize,format,clamp,mix,measureTrails} from './ski.js';
import {modeOf,modeList,slot} from './modes.js';
import {gearOf,gearList} from './board.js';
import {loadTerrain,route,elevation,nearestPiste} from './earth.js';
import {travelMap,dropPoint,liftDirection,boardingDistance,stationOrder} from './explore.js';
import nativeGrid from '../assets/terrain.bin';
import {createView} from './view.js';
import {showKit} from './fitting.js';
import {createOverview} from './overview.js';
import {audioEngine} from './sound.js';
import {lifts,skipLift,junction,trailsFrom,pistesBeside,liftLabels,liftHeights,liftProgress,liftMotion} from './lifts.js';
import {board,entrance,canBoard,dismount,walkingSpeed} from './boarding.js';
import {createLiftView} from './liftview.js';
import {createTraffic,createBystanders,withNeighbours} from './riders.js';
import {surface} from './offpiste.js';
import {createRidersView} from './ridersview.js';
import {createRace,raceLevels,levelOf,fieldSizes,ordinal} from './race.js';
import {drive,rigValues} from './vehicles.js';
import {snowmobile,newSnowmobile,trailRadar,trailName,highest,lowestGround} from './snowmobile.js';
import {sled,newSled,tipping} from './sled.js';
import {createVehicleView} from './vehicleview.js';
import {devices,controlList,controlsOf,controlRows,caps,hintHtml,airHintHtml,touchButtons} from './controls.js';
import {descents} from './descents.js';
import {thumbControl} from './thumb.js';
import {slideStatus} from './avalanche.js';

loadTerrain(nativeGrid);
measureTrails();
const $=id=>document.getElementById(id);
const icon=name=>'<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
document.querySelectorAll('i[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
const badge=t=>t.legs||t.mark?'<span class="summitBadge" aria-label="'+(t.legs?'Full descent':'Off-piste')+'"><svg viewBox="0 0 86 48"><use href="#i-mark"/></svg></span>':'<span class="badge b'+t.grade+'"><span>'+t.id+'</span></span>';
const button=(action,label,image,gold=false)=>'<button data-action="'+action+'" class="bar'+(gold?' gold':'')+'">'+(image?icon(image):'')+'<span>'+label+'</span></button>';
const row=(label,value)=>'<div class="row"><span>'+label+'</span>'+value+'</div>';
const close='<button class="round close" aria-label="Close" data-action="back">'+icon('close')+'</button>';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('arctic-2:'+key))??fallback}catch{return fallback}};
function save(key,value){try{localStorage.setItem('arctic-2:'+key,JSON.stringify(value));return true}catch{return false}}
const settings={sound:true,metric:true,performance:false,view:0,climate:0,physics:'realistic',hand:'right',gear:'ski',rocket:false,rivals:5,raceLevel:'medium',...read('options',{})};
delete settings.music;
// The previous build automatically saved Fun even if the player
// never picked it. Start the new handling once, then remember choices.
const freshRide=!settings.rideDefaults;
if(freshRide){settings.physics='realistic';settings.hand='right';settings.rideDefaults=true}
const setup=()=>({mode:settings.physics,gear:gearOf(settings.gear).id,rocket:!!settings.rocket});
// What the rider can choose to ride: skis and snowboard (board.js), and the vehicles (vehicles.js).
// settings.gear holds the id. A vehicle is ridden on the open mountain, whatever kind of run is chosen.
const vehicles={sled,snowmobile};
const rides=[...gearList,...Object.values(vehicles)];
const rideOf=id=>rides.find(r=>r.id===id)??rides[0];
const vehicleOf=id=>vehicles[id]??null;
// The picture of each ride in the equipment menu (symbols in shell.html), and what it can carry.
const rideIcons={ski:'ski',board:'board',sled:'sled',snowmobile:'mobile'};
const shortName=r=>({sled:'Sled'})[r.id]??r.name;
const rocketFits=ride=>ride.id!=='snowmobile';   // the snowmobile has an engine of its own
const weather=['Trail default','Clear sky','Low sun','Snowfall','Aurora'];
const views=['Chase','Wide','First person'];
const audio=audioEngine(settings);
const home=$('home'),hud=$('hud'),world=$('world'),overlay=$('overlay'),dialog=$('dialog');
const homeRun=trails.findIndex(t=>t.id===14);
let selected=freshRide?homeRun:clamp(Number(read('selected',homeRun))||0,0,trails.length-1);
let state='menu',page='',lastFocus=null,menuIndex=0,modeIndex=selected;
let c,p,view,previous,goTime=0,acc=0,clock=0,flash=0,elapsed=0,frames=0,frameSum=0;
let ride,skier;
let overview,show3D=false;
// Lift rides: the carrier model, the fast-forward rate and the state to return to after a pause.
let liftView,rate=1,resumeTo='';
// The machine the player rides (vehicleview.js). `afoot` is true while a rider who chose a vehicle
// is on skis or a board, after getting off it. `lastStart` is how the present run was started.
let vehicleView,afoot=false,lastStart={};
let exploring=false,travelPin,travel;
// Other riders on the piste (riders.js) and their models. `watchers` are the riders on the
// pistes beside a lift, seen from the ride up.
let traffic=null,ridersView,watchers=null,cuedPush=false,hintPage=0;
// Racing against computer riders (race.js). `racing` is the mode of the next start.
let racing=false,race=null,lastPlace=0;
const raceKey=t=>'race-'+slot(t.id,setup())+'-'+levelOf(settings.raceLevel).id+'-'+settings.rivals;
const keys=new Set(),pointers=new Map();
const thumb=thumbControl($('pad'),document.querySelector('#touch [data-key="Space"]'),(side,flip)=>{
 // Keep a quick swipe even if the pointer lifts between animation frames.
 input.tapSide=side;input.tapFlip=flip;
});
const hands={right:'Right thumb',left:'Left thumb',buttons:'Buttons'};
const airGrab=document.querySelector('#touch [data-key="KeyG"]');
const airSpin=document.querySelector('#touch [data-key="KeyX"]');
const touchUp=document.querySelector('#touch [data-key="ArrowUp"]');
const touchMode=()=>matchMedia('(pointer:coarse)').matches;
const input={steer:0,tuck:false,brake:false,jump:false,swap:false,boost:false,hold:false,flip:0,side:0};
const pad={steer:0,buttons:[],squeeze:[1,1],x:0,y:0,flip:0,side:0,live:false};   // live: the gamepad was the last thing the player touched
const motion=!matchMedia('(prefers-reduced-motion:reduce)').matches;
const showSpeed=v=>Math.round(v*(settings.metric?3.6:2.23694));
const unit=()=>settings.metric?'km/h':'mph';
const distance=m=>settings.metric?Math.round(m)+' m':Math.round(m*3.28084)+' ft';
const length=m=>settings.metric?(m/1000).toFixed(2)+' km':(m/1609.344).toFixed(2)+' mi';
function saveSettings(){
 hud.dataset.hand=settings.hand;
 hud.classList.toggle('scenic',!!settings.scenic);
 save('options',settings);audio.mute();const sound=document.querySelector('.audio');
 sound.innerHTML=icon(settings.sound?'audio':'mute');sound.setAttribute('aria-label',settings.sound?'Mute sound':'Enable sound');
 sound.title=sound.getAttribute('aria-label')+' (M)';
 $('units').textContent=unit();
}
function updatePicker(){
 const t=trails[selected];
 $('trail').innerHTML=badge(t)+'<span><small>'+(vehicleOf(settings.gear)?.name??'Free ski')+'</small>'+t.name+'</span>';
 // The chip beside it shows what the rider has chosen in the equipment menu.
 $('gear').innerHTML=icon(rideIcons[rideOf(settings.gear).id])+'<span><small>Equipment</small>'+equipped()+'</span>';
 save('selected',selected);
}
function pick(index){selected=(index+trails.length)%trails.length;updatePicker()}
function focusButton(el){
 if(el&&!el.disabled)el.focus({preventScroll:true});
}
function panel(name,html){
 if(!page)lastFocus=document.activeElement;
 page=name;overlay.hidden=false;dialog.className=name;dialog.innerHTML=html;dialog.scrollTop=0;
 home.inert=true;hud.inert=true;
 if(name!=='loading')focusButton(dialog.querySelector('.gold')||dialog.querySelector('.tab.active')||dialog.querySelector('.row button'));
}
function dismiss(){
 overlay.hidden=true;page='';home.inert=false;hud.inert=false;
 if(state==='menu'&&lastFocus?.isConnected)focusButton(lastFocus);
}
function canTravel(){return c?.open&&p.vehicle?.kind!=='snowmobile'&&!p.escape}
const travelHint=()=>({keys:'Press T',pad:'Press Select',touch:'Tap the map button'}[device()]);
function exploreScreen(){
 if(state==='race'||state==='ready'||state==='lift')pause();
 const rider=state==='paused'&&canTravel()?p:null;
 const summit=descents().find(d=>d.kind==='summit');
 const presets=[{east:summit.start[0],north:summit.start[1],heading:summit.heading},
   dropPoint(...route(trails[6].ways).at(20)),dropPoint(...route(trails[0].ways).at(0))];
 const preset=(name,i)=>'<button data-action="preset" data-index="'+i+'">'+name+'</button>';
 const station=(l,i)=>'<button data-action="travelLift" data-index="'+i+'"><b>'+(i+1)+'</b>'+l.name+'<small>'+distance(liftHeights(l).top)+'</small></button>';
 panel('explore',close+'<h2 id="heading">Explore the mountain</h2><div class="journey">'+
   '<div><div class="chart"><canvas id="travelMap" aria-label="Select a starting point on the terrain"></canvas><button data-action="zoom" id="zoom"></button></div>'+
   '<div class="pins">'+['Nordalsfjäll','Riksgränsfjället','Smygarn'].map(preset).join('')+'</div></div>'+
   '<div class="destinations"><div class="label" id="pinHeight" aria-live="polite"></div>'+
   button('travelPin',settings.gear==='board'?'Ride from pin':'Ski from pin','play',true)+
   '<p>Pick a spot or select a numbered lift. Ski across pistes and past finishes. '+travelHint()+' to return here.</p>'+
   '<div class="label">'+icon('lift')+' Ride a lift</div><div class="stations">'+stationOrder.map(station).join('')+'</div>'+
   (rider?button('keepSkiing',p.onLift?'Resume lift':'Resume skiing','ski'):'')+
   '</div></div>');
 travel=travelMap($('travelMap'),rider,presets,(pin,wide)=>{
   travelPin=pin;
   $('zoom').textContent=wide?'Resort view':'Full area';
   $('pinHeight').textContent=pin?'Start · '+distance(elevation(pin.east,pin.north))+' elevation':'Pick open ground inside the map';
   const go=dialog.querySelector('[data-action="travelPin"]');
   go.disabled=!pin;delete go.dataset.lift;
   go.innerHTML=icon('play')+'<span>'+(settings.gear==='board'?'Ride':'Ski')+' from pin</span>';
   dialog.querySelectorAll('.pins button').forEach((el,i)=>el.setAttribute('aria-pressed',presets[i]===pin));
 },i=>{
   const row=dialog.querySelectorAll('.stations button')[i];
   row.focus();row.scrollIntoView({block:'nearest'});
   $('pinHeight').textContent='Lift '+(i+1)+' · '+stationOrder[i].name;
   travelPin=null;
   const go=dialog.querySelector('[data-action="travelPin"]');
   go.disabled=false;go.innerHTML=icon('lift')+'<span>Ride lift '+(i+1)+'</span>';
   go.dataset.lift=i;
 });
}
// Map requests are explicit fast travel. Drop into the marked approach
// lane and let the same boarding logic take over as on a normal descent.
function travelLift(lift){
 const at=entrance(lift);
 racing=false;
 pick(trailsFrom([at.east,at.north],trails,5000)[0]?.index??selected);
 start(true,{at,foot:true});
}
function pickerScreen(){
 modeIndex=selected;
 panel('map',close+'<h2 id="heading">Trail map</h2><div class="mapBody"><div><div id="mapArt"><img id="pistes" alt="Riksgränsen and Katterjåkk ski area"><svg viewBox="0 0 1283 825" aria-label="Choose a highlighted trail"><g class="paths"></g></svg></div><div class="mapData"></div></div><div class="mapControls"><div class="trails"></div><p id="modeHelp"></p>'+button('start','Start run','play',true)+'</div></div>');
 $('pistes').src=$('sourceMap').src;
 $('mapArt').insertAdjacentHTML('beforeend','<div id="mountain"><small>Drag to rotate</small></div><button id="mapView" data-action="mapView" aria-label="Toggle 3D terrain"></button>');
 dialog.querySelector('#mapArt').insertAdjacentHTML('afterend','<div id="profile"></div>');
 dialog.insertAdjacentHTML('beforeend','<div class="sources">Routes © <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ArcticDEM v4.1 · SWEN17 <button data-action="credits">Terrain &amp; credits</button></div>');
 dialog.querySelector('.trails').innerHTML=trails.map((t,i)=>'<button class="tab" data-action="choose" data-index="'+i+'">'+badge(t)+t.name+'<small>'+(t.legs?'Full descent':levels[t.grade])+'</small></button>').join('');
 refreshMap();
}
function refreshMap(){
 const t=trails[modeIndex];
 const path=t.path.split(' '),end=path.slice(-2).join(' ').replace('L',''),start=path.slice(0,2).join(' ').slice(1);
 const dot=pt=>'<circle cx="'+pt.split(' ')[0]+'" cy="'+pt.split(' ')[1]+'" r="13"/>';
 dialog.querySelector('.paths').innerHTML='<path d="'+t.path+'" stroke="#061d3a" stroke-width="14"/><path d="'+t.path+'" stroke="#ffbf36" stroke-width="7"/>'+dot(start)+dot(end)+trails.map((r,i)=>r.legs?'':'<path d="'+r.path+'" class="select" data-action="choose" data-index="'+i+'"/>').join('');
 dialog.querySelectorAll('.tab').forEach((el,i)=>{el.classList.toggle('active',i===modeIndex);el.setAttribute('aria-pressed',i===modeIndex)});
 dialog.querySelector('.mapData').innerHTML=[['Finish',t.base],['Length',length(t.length)],['Drop',distance(t.drop)],['Start',distance(t.start)]].map(([label,value])=>'<span>'+label+'<b class="value">'+value+'</b></span>').join('');
 const r=route(t.ways),profile=Array.from({length:121},(_,i)=>[i*4,4+39*(t.start-elevation(...r.at(r.length*i/120)))/t.drop].join(',')).join(' ');
 $('profile').innerHTML='<span>'+distance(t.start)+'</span><svg aria-label="Elevation profile" viewBox="0 0 480 52" preserveAspectRatio="none"><polygon points="0,52 '+profile+' 480,52" fill="#68b7ed26"/><polyline points="'+profile+'" fill="none" stroke="#ffc147" stroke-width="2.6"/></svg><span>'+distance(t.end)+'</span>';
 const via=t.legs?t.legs.map(i=>trails[i].name).join(' → '):'';
 $('modeHelp').textContent=(via||levels[t.grade])+' · Ski anywhere. Slow down near a lift to board.';
 $('mountain').hidden=!show3D;
 $('mapView').innerHTML=show3D?icon('map')+' Piste map':'<svg width="28" height="16" viewBox="0 0 86 48"><use href="#i-mark"/></svg> 3D terrain';
 if(show3D){
   try{overview??=createOverview();overview.show($('mountain'),modeIndex)}
   catch(err){console.error(err);show3D=false;$('mountain').hidden=true;$('mapView').textContent='3D unavailable'}
 }
}
// Which device the player is using right now: a touch screen, a gamepad that was the last
// thing pressed, or the keyboard. The hint bar and How to play follow it.
const device=()=>matchMedia('(pointer:coarse)').matches?'touch':pad.live?'pad':'keys';
// How to play: the controls of each thing the rider can be on, for keyboard, gamepad or touch
// (controls.js). It opens on what is being ridden and the device in use.
let helpOn='',helpWith='';
function helpScreen(on=helpOn||(state==='paused'?(p.onLift?'lift':p.vehicle?.kind??p.gear):settings.gear),using=helpWith||device()){
 const set=controlsOf(on);
 helpOn=set.id;helpWith=using;
 const about={
  ski:'Glide up to the lower wheel from either side to catch a lift. Tap Jump for a hop or hold for extra height. Start tricks early and land upright. Hard drops cost speed. Avalanches only happen in Avalanche Escape.',
  board:'Rides like skis with one edge at a time: slower from edge to edge, a tighter arc, better in deep snow. Riding switch swaps the toe and heel sides.',
  sled:'No engine: the real slope moves it. Fastest on the groomed pistes, slow in deep snow. In Realistic physics a turn held at full lock tips it over.',
  snowmobile:'Drives anywhere the map reaches, up Nordalsfjäll too. The marked trails (red crosses on poles, orange on the map) are packed and fastest.',
  lift:'Glide slowly towards the lower wheel from either side, or stop beside it. Follow the lift up and ski away from the top. Use the map to move to another station.'
 }[set.id];
 const tab=(action,key,id,name,active)=>'<button data-action="'+action+'" data-'+key+'="'+id+'" aria-pressed="'+active+'">'+name+'</button>';
 panel('help',close+'<h2 id="heading">How to play</h2>'+
  '<div class="choice wrap" role="group" aria-label="Riding">'+controlList.map(k=>tab('helpOn','on',k.id,k.name,k===set)).join('')+'</div>'+
  '<p>'+about+'</p>'+
  '<div class="choice" role="group" aria-label="Controls for">'+devices.map(d=>tab('helpWith','with',d.id,d.name,d.id===using)).join('')+'</div>'+
  (using==='touch'&&settings.hand!=='buttons'&&set.id!=='lift'?'<p class="note">Drag the pad sideways to turn. Slide up to accelerate or down to brake. Swipe from Jump to flip or roll. Tap Rocket for a short burst or hold for a longer one.</p>':'')+
  controlRows(set.id,{rocket:true,touch:using==='touch'}).map(r=>'<div class="row keys"><span>'+r.does+'</span><span>'+caps(using==='touch'&&settings.hand!=='buttons'?thumbHelp(r):r,using)+'</span></div>').join('')+
  '<div class="stack after">'+button('back','Got it','check',true)+'</div>');
}
function thumbHelp(r){
 const touch={'‹ ›':'Drag_sideways',Tuck:'Slide_up',Push:'Slide_up',Gas:'Slide_up',Brake:'Slide_down',
 'Tuck Brake':'Jump_+_↑_↓','Jump_+_‹ ›':'Jump_+_←_→'}[r.touch]??r.touch;
 return {...r,touch};
}
function settingsScreen(){
 const toggle=(key,val,on)=>'<button data-action="option" data-key="'+key+'" class="'+(on?'on':'')+'">'+val+icon('right')+'</button>';
 panel('settings',close+'<h2 id="heading">Settings</h2>'+
 (touchMode()?row('Controls',toggle('hand',hands[settings.hand])):'')+
 row('Game sound',toggle('sound',settings.sound?'On':'Off',settings.sound))+
 row('Camera',toggle('view',views[settings.view]))+row('Conditions',toggle('climate',weather[settings.climate]))+row('Units',toggle('metric',settings.metric?'Metric':'Imperial'))+
 row('Scenic view (H)',toggle('scenic',settings.scenic?'On':'Off',settings.scenic))+
 row('Graphics',toggle('performance',settings.performance?'Performance':'Auto'))+
 row('Equipment','<button data-action="equipment">'+equipped()+icon('right')+'</button>')+

 '<div class="stack after">'+button('back','Done','check',true)+'</div>');
}
// What the rider has chosen, in a few words.
function equipped(){
 const ride=rideOf(settings.gear);
  return shortName(ride)+(rocketFits(ride)&&settings.rocket?' + rocket':'')+' · '+modeOf(settings.physics).name;
}
// The equipment menu: what to ride, the rocket on or off, and the physics mode.
// `equipFrom` is the panel it was opened from, to go back to.
let equipFrom='';
function equipmentScreen(){
 const ride=rideOf(settings.gear),veh=vehicleOf(settings.gear),fits=rocketFits(ride);
 const pick=(key,value,label,on,off=false)=>'<button data-action="equip" data-key="'+key+'" data-value="'+value+'" aria-pressed="'+on+'"'+(off?' disabled':'')+'>'+label+'</button>';
 const tile=r=>'<button class="tile" data-action="equip" data-key="gear" data-value="'+r.id+'" aria-pressed="'+(r===ride)+'">'+icon(rideIcons[r.id])+'<b>'+r.name+'</b></button>';
 const stage=veh?'':'<div class="fitting"><div class="turntable"><span>Drag to rotate</span><button type="button">Zoom in</button></div></div>';
 panel('equipment',close+stage+'<div class="setup"><h2 id="heading">Equipment</h2>'+
  '<div class="tiles" role="group" aria-label="Ride">'+rides.map(tile).join('')+'</div>'+
  '<p class="note">'+ride.note+'.'+(veh?' Start run rides it on the open mountain, from the '+(veh.kind==='sled'?'top':'foot')+' of the chosen piste. Races are ridden on skis.':'')+'</p>'+
  row('Rocket boost','<span class="choice" role="group" aria-label="Rocket boost">'+pick('rocket','off','Off',!fits||!settings.rocket,!fits)+pick('rocket','on','On',fits&&!!settings.rocket,!fits)+'</span>')+
  row('Physics','<span class="choice" role="group" aria-label="Physics">'+modeList.map(m=>pick('physics',m.id,m.name,m.id===modeOf(settings.physics).id)).join('')+'</span>')+
  '<p class="note">'+modeOf(settings.physics).note+'. '+(!fits?'The snowmobile runs on its own engine':settings.rocket?(touchMode()?'Tap Rocket for a burst or hold for sustained thrust':'Hold Shift or B for a burst of thrust'):'The rocket is off')+'. Records are kept apart for each choice. A change applies from the next run.</p>'+
  '<div class="stack after">'+button('back','Done','check',true)+'</div></div>');
 showKit(dialog.querySelector('.fitting'),settings);
 focusButton(dialog.querySelector('.tile[aria-pressed="true"]'));
}
function pauseScreen(){
 const mobile=p.vehicle?.kind==='snowmobile';
 panel('pause','<div class="label">'+(p.onLift?icon('lift'):mobile?icon('mobile'):badge(c.trail))+(p.onLift?.name??(mobile?snowmobile.name:c.trail.name))+'</div><h2 id="heading">Paused</h2><div class="stack">'+button('resume','Resume','play',true)+(p.onLift?button('skipLift','Skip to the top','fast'):(mobile?button('getOff','Get off here','flag'):'')+button('retry','Restart run','retry'))+button('settings','Settings','settings')+button('help','Controls','control')+button('map','Trail map','map')+button('menu','Main menu','home')+'</div>');
 if(canTravel()||p.onLift)dialog.querySelector('[data-action="resume"]').insertAdjacentHTML('afterend',button('explore','Explore','map'));
 if(p.exploring)dialog.querySelector('.label').innerHTML=icon('peak')+length(p.dist)+' · '+showSpeed(p.top)+' '+unit()+' peak · '+p.tricks+' tricks · '+p.score+' pts';
}
function clearInput(){
 if(p?.rocket)p.rocket.pulse=0;
 thumb.clear();keys.clear();pointers.clear();input.jump=input.swap=false;input.tapFlip=input.tapSide=0;
 document.querySelectorAll('[data-key].active').forEach(el=>el.classList.remove('active'));
}
function pause(){
 if(!['race','ready','lift'].includes(state))return;
 resumeTo=state==='lift'?'lift':'';
 state='paused';clearInput();audio.update(null);pauseScreen();
}
function resume(){
 if(state!=='paused')return;
 state=resumeTo||(goTime>0?'ready':'race');dismiss();previous=performance.now();audio.open();
}
function main(){
 exploring=false;
 state='menu';dismiss();hud.hidden=world.hidden=true;home.hidden=false;
 audio.update(null);updatePicker();clearInput();menuIndex=0;fitTitle();
}
function results(){
 if(c.race){raceResults();return}
 state='results';audio.update(null);clearInput();
 const t=c.trail,key=slot(t.id,p);
 let persisted=true;
 // An avalanche escape (avalanche.js): what happened, and how many tries on this slide ended in an escape.
 const fled=p.escape?.verdict?p.escape:null,tally=fled?read('escape-'+key,{tries:0,wins:0}):null;
 if(fled){tally.tries++;if(fled.verdict==='escaped')tally.wins++;persisted=save('escape-'+key,tally)}
 const stats=fled?[['Time',format(fled.at)],['Closest it came',fled.closest<Infinity?distance(fled.closest):'—'],['Top speed',showSpeed(p.top)+' '+unit()],['Distance',length(p.dist)],['Slide',fled.release.size.name],['Escapes',tally.wins+' of '+tally.tries]]:
  [['Distance',length(p.dist)],['Top speed',showSpeed(p.top)+' '+unit()]];
 const next=hops(junction([p.east,p.north],trails));
 const result=fled?'<p>'+(fled.verdict==='escaped'?fled.how+'.':'The snow overtook you. Follow the arrow toward the edge of the slide.')+'</p>':'';
 panel('results','<div class="label">'+badge(t)+t.name+' · '+(t.legs?"Full descent":t.base)+' · '+modeOf(p.mode).name+(p.gear==='board'?' · Snowboard':'')+(p.rocket?' · Rocket':'')+'</div><h2 id="heading">'+(p.where&&p.where.kind!=='finish'?p.where.name:'Run complete')+'</h2>'+result+'<div class="stats">'+stats.map(([k,v])=>'<div>'+k+'<div class="value">'+v+'</div></div>').join('')+'</div>'+(!persisted?'<p>Local saving is unavailable in this browser.</p>':'')+(next&&'<div class="label">Where next?</div>')+'<div class="stack">'+next+(afoot?button('start','Back on the '+rideOf(settings.gear).name.toLowerCase(),'play'):'')+button('retry',fled?'Try again':p.vehicle?'Ride again':'Ski again','retry',!next)+(c.descent?button('offpiste','Off-piste runs','peak'):'')+button('map','Trail map','map')+'</div><button class="textButton" data-action="menu">Main menu</button>');
}
function back(){
 if(page==='loading')return;
 if(page==='explore'&&state==='paused'){resume();return}
 if(page==='credits'){pickerScreen();return}
 if(page==='equipment'&&equipFrom==='settings'){settingsScreen();focusButton(dialog.querySelector('[data-action="equipment"]'));return}
 if(page==='pause'){resume();return}
 if(page==='parked'){driveOn();return}
 if(page==='results'||page==='error'){main();return}
 if(state==='paused'){if(!p.onLift&&trails.includes(c.trail)){pick(trails.indexOf(c.trail));updatePicker()}pauseScreen();return}
 if(state==='results'){main();return}
 dismiss();
}
function notice(text,duration=1,color=''){
 flash=duration;$('notice').textContent=text;$('notice').style.opacity=1;$('notice').style.color=color;
}
function action(a,el){
 if(page==='loading')return;
 audio.open();
 if(!['start','retry','audio'].includes(a))audio.play('menu');
 switch(a){
  case 'next':pick(selected+1);break;
  case 'prev':pick(selected-1);break;
  case 'help':helpOn=helpWith='';helpScreen();break;
  case 'helpOn':helpScreen(el.dataset.on);focusButton(dialog.querySelector('[data-on="'+el.dataset.on+'"]'));break;
  case 'helpWith':helpScreen(helpOn,el.dataset.with);focusButton(dialog.querySelector('[data-with="'+el.dataset.with+'"]'));break;
  case 'map':pickerScreen();break;
  case 'explore':exploreScreen();break;
  case 'zoom':travel.zoom();break;
  case 'preset':travel.preset(+el.dataset.index);break;
  case 'travelLift':travelLift(stationOrder[+el.dataset.index]);break;
  case 'travelPin':{
   if(el.dataset.lift!==undefined){travelLift(stationOrder[+el.dataset.lift]);break}
   if(!travelPin)break;
   const near=trailsFrom([travelPin.east,travelPin.north],trails,5000)[0];
   racing=false;pick(near?.index??selected);
   start(true,{explore:true,at:travelPin,foot:true});break;
  }
  case 'keepSkiing':
   resume();break;
  case 'mapView':show3D=!show3D;refreshMap();break;
  case 'credits':panel('credits',close+'<h2 id="heading">The terrain</h2><p>The slopes use a 2 m elevation grid. The eastern massif uses a 4 m height grid. More distant ridges use 32 m and 112 m samples. Heights are approximate, with smoothing on the pistes and turns. Individual rocks and birches are estimated from slope, land cover and mapped outlines. There are no built jumps.</p><p>Routes, lifts and valley features © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> under the ODbL. Blåbärsbacken uses connected blue segments identified from the resort map.</p><p>Porter, Claire, et al., 2023, <a target="_blank" rel="noopener" href="https://doi.org/10.7910/DVN/3VDC4W">ArcticDEM, Version 4.1</a>, Harvard Dataverse, V1. Accessed 14–15 December 2026. Height correction from Lantmäteriet SWEN17_RH2000.</p><p>DEMs provided by the Polar Geospatial Center under NSF-OPP awards 1043681, 1559691, 1542736, 1810976, and 2129685.</p><p>Land cover adapted from <a target="_blank" rel="noopener" href="https://doi.org/10.5281/zenodo.7254221">Zanaga et al. (2022), WorldCover 2021 v200</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.</p><p>Snow and rock materials by Poly Haven, CC0 · <a target="_blank" rel="noopener" href="https://polyhaven.com/a/snow_02">Snow 02</a> · <a target="_blank" rel="noopener" href="https://polyhaven.com/a/rock_3">Rock 3</a></p><div class="stack after">'+button('back','Trail map','map',true)+'</div>');break;
  case 'choose':modeIndex=+el.dataset.index;pick(modeIndex);refreshMap();break;

  case 'camera':settings.view=(settings.view+1)%3;saveSettings();view.resetCamera();notice(views[settings.view]);break;
  case 'settings':settingsScreen();break;
  case 'equipment':equipFrom=page==='settings'?'settings':'';equipmentScreen();break;
  case 'equip':{
   // A choice in the equipment menu: the ride, the rocket or the physics mode.
   const key=el.dataset.key,value=el.dataset.value;
   if(key==='gear')settings.gear=rideOf(value).id;
   if(key==='rocket')settings.rocket=value==='on';
   if(key==='physics')settings.physics=modeOf(value).id;
   saveSettings();updatePicker();equipmentScreen();
   focusButton(dialog.querySelector('[data-key="'+key+'"][data-value="'+value+'"]'));break;
  }
  case 'option':{
   const key=el.dataset.key;
   if(key==='hand'){thumb.clear();settings.hand=({right:'left',left:'buttons',buttons:'right'})[settings.hand]}
   else settings[key]=key==='view'?(settings.view+1)%3:key==='climate'?(settings.climate+1)%weather.length:!settings[key];
   saveSettings();
   if(key==='performance'&&view)view.quality(settings.performance);
   if(key==='view'&&view)view.resetCamera();
   if(key==='climate'&&view)view.weather(settings.climate);
   settingsScreen();focusButton(dialog.querySelector('[data-key="'+key+'"]'));break;
  }
  case 'audio':settings.sound=!settings.sound;saveSettings();audio.play('menu');if(page==='settings')settingsScreen();break;
  case 'expand':toggleScreen();break;
  case 'start':racing=false;start();break;
  case 'retry':start(false,lastStart);break;
  case 'getOff':if(state==='paused')resume();getOff();break;
  case 'driveOn':driveOn();break;
  case 'skiHere':racing=false;updatePicker();start(true,{at:{east:p.east,north:p.north,heading:p.heading},foot:true});break;
  case 'offpiste':if(state==='menu')offTab='lines';offpisteScreen();break;
  case 'offTab':offTab=el.dataset.tab;offpisteScreen();focusButton(dialog.querySelector('[data-tab="'+offTab+'"]'));break;
  // An off-piste descent (descents.js) is ridden in Free ski, on skis, a board or the sled.
  case 'descent':racing=false;start(false,{descent:descents()[+el.dataset.index],foot:vehicleOf(settings.gear)?.kind==='snowmobile'});break;
  case 'race':raceScreen();break;
  case 'startRace':racing=true;start();break;
  case 'racePiste':pick(selected+ +el.dataset.step);raceScreen();focusButton(dialog.querySelector('[data-step="'+el.dataset.step+'"]'));break;
  case 'raceOption':{
   const key=el.dataset.key;
   if(key==='rivals')settings.rivals=fieldSizes[(fieldSizes.indexOf(settings.rivals)+1)%fieldSizes.length];
   else settings.raceLevel=raceLevels[(raceLevels.indexOf(levelOf(settings.raceLevel))+1)%raceLevels.length].id;
   saveSettings();raceScreen();focusButton(dialog.querySelector('[data-key="'+key+'"]'));break;
  }
  case 'lift':if(p?.vehicle?.kind==='snowmobile')afoot=true;travelLift(lifts[+el.dataset.index]);break;   // the snowmobile stays behind
  case 'goto':{const foot=afoot||p?.vehicle?.kind==='snowmobile';pick(+el.dataset.index);racing=false;updatePicker();start(true,{foot,explore:exploring});break}
  case 'skipLift':if(state==='paused')resume();if(state==='lift')elapsed+=skipLift(p);break;
  case 'menu':main();break;
  case 'pause':pause();break;
  case 'resume':resume();break;
  case 'back':back();break;
 }
}
// opts.foot rides skis or a board even when a vehicle is chosen (after getting off it).
// opts.at starts a Free ski run at {east,north,heading} instead of the top of the piste.
// opts.descent is an off-piste descent (descents.js): Free ski from its start, wherever that is.
function start(hop=false,opts={}){
 state='loading';clearInput();audio.play('start');liftView?.hide();
 const d=opts.descent??null,t=d?d.trail:trails[selected],rig=racing||opts.foot?null:vehicleOf(settings.gear);
 const open=()=>d?openCourse(trails[d.guide],d):openCourse(t);
 exploring=!racing&&rig?.kind!=='snowmobile'&&d?.kind!=='avalanche';
 lastStart=opts;afoot=!!opts.foot&&!!vehicleOf(settings.gear);
 panel('loading','<div class="label">'+badge(t)+(t.legs?"Full descent":d?(d.kind==='avalanche'?'Avalanche escape · '+d.slide.area.name:'Off-piste · to '+t.base):t.base)+'</div><h2 id="heading">'+t.name+'</h2><p>Preparing the slope…</p>');
 if(exploring){
   $('heading').textContent=opts.at?'Explore':t.name;
   dialog.querySelector('.label').innerHTML=icon('peak')+'Riksgränsen · Katterjåkk';
 }
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{
   if(!view)view=createView(world);
   ridersView??=createRidersView(view.scene);
   view.onRiders=drawRiders;
   ride=skier=watchers=null;cuedPush=false;
   if(racing){
    // A mass-start race: the rivals line up beside the player on the same piste, without gates.
    race=createRace(t,{mode:settings.physics,level:settings.raceLevel,opponents:settings.rivals,course:c?.race&&c.trail===t?c:undefined});
    c=race.course;traffic=c.traffic=race;
   }else{
    race=null;
    if(!c?.open||c.trail!==t||c.descent!==d)c=open();
    traffic=c.traffic=createTraffic(c,{mode:settings.physics,count:settings.performance?3:undefined});
   }
   // On the open mountain the pistes beside the one the run starts on have riders too.
   if(c.open)traffic=c.traffic=withNeighbours(traffic,pistesBeside(t,trails,settings.performance?1:2),{mode:settings.physics,ground:surface,count:settings.performance?2:3});
   c.movers=traffic.movers;
   p=rig?(rig.kind==='sled'?newSled(c,setup(),opts.at):newSnowmobile(c,setup())):newRun(c,setup());
   p.exploring=exploring;
   if(opts.at&&c.open&&!rig)c.place(p,opts.at.east,opts.at.north,opts.at.heading,2);
   vehicleView??=createVehicleView(view);view.onCamera=aimCamera;
   if(racing){p.x=race.playerSlot;p.y=p.ground=c.height(p.x,p.s);lastPlace=0}
   goTime=racing||p.escape?2.55:0;acc=elapsed=flash=frames=frameSum=0;
   view.load(c,settings.performance,settings.climate,exploring);
   radarPath=makeRadarPath();
   home.hidden=true;world.hidden=hud.hidden=false;
   $('trailHud').innerHTML=rig?.kind==='snowmobile'?icon('mobile')+rig.name:badge(t)+t.name;   // a snowmobile ride belongs to no piste
   $('gates').dataset.value='';
   $('notice').textContent='';$('count').textContent=goTime?'3':'';$('hint').innerHTML=hintHtml(controlRows(rig?.kind??p.gear,{rocket:!!p.rocket}),device());hintPage=0;
   touchLabels(rig?.kind??p.gear,{rocket:!!p.rocket});
   vehicleView.update(p,c);drawHud();view.draw(p,0,settings,elapsed);dismiss();
   state=goTime?'ready':'race';previous=performance.now();if(goTime)audio.play('count');
  }catch(error){
    console.error(error);state='error';home.hidden=false;hud.hidden=world.hidden=true;
    panel('error','<h2 id="heading">Unable to start</h2><p>The 3D game needs WebGL 2. Try opening the file in Chrome or Edge with graphics acceleration enabled.</p><div class="stack after">'+button('menu','Main menu','home',true)+'</div>');
  }
 }));
}

// Off-piste: descents on the open mountain that do not start at the top of a groomed piste
// (descents.js). Each is ridden in Free ski.
// It has two lists: the freeride descents (the summit of Nordalsfjäll and the marked freeride
// lines of the map data) and the avalanche escapes.
let offTab='lines';
function offpisteScreen(){
 const ride=vehicleOf(settings.gear)?.kind,all=descents();
 const bar=(d,gold,extra='')=>'<button data-action="descent" data-index="'+all.indexOf(d)+'" class="bar hop'+(gold?' gold':'')+'">'+badge(d.trail)+'<span>'+d.name+'<small>'+d.note+' · '+length(d.length)+' · '+distance(d.drop)+' drop'+extra+'</small></span></button>';
 // How many tries on a slide ended in an escape, with the equipment chosen now.
 const tally=d=>{const t=read('escape-'+slot(d.id,setup()),null);return t?' · escaped '+t.wins+' of '+t.tries:''};
 const runs=all.filter(d=>d.kind!=='avalanche'),slides=all.filter(d=>d.kind==='avalanche');
 if(!slides.length)offTab='lines';
 const tab=(id,label)=>'<button data-action="offTab" data-tab="'+id+'" aria-pressed="'+(offTab===id)+'">'+label+'</button>';
 panel('offpiste',close+'<h2 id="heading">Off-piste</h2>'+
  (slides.length?'<div class="choice" role="group" aria-label="Off-piste">'+tab('lines','Freeride lines')+tab('slides','Avalanche escape')+'</div>':'')+
  (offTab==='slides'?'<p>A slab breaks away above you in one of the avalanche-prone areas of the resort map and comes down the real fall line. Ride out of its path to the side, or outrun it to where it stops. The map shows its path in red.</p>'+
   '<div class="stack after">'+slides.map((d,i)=>bar(d,!i,tally(d))).join('')+'</div>':
   '<p>Real descents outside the groomed pistes, ridden in Free ski: the summit of Nordalsfjäll and the marked freeride lines. No gates and no timer: deep snow, the real shape of the mountain and your own line. The gold dashes on the map show the way down.</p>'+
   '<div class="stack after">'+runs.map((d,i)=>bar(d,!i)).join('')+'</div>')+
  (ride==='snowmobile'?'<p class="note">These are ridden on skis: the snowmobile stays in the valley.</p>':''));
}
// Race setup: piste, number of rivals and their level.
function raceScreen(){
 const t=trails[selected],best=read(raceKey(t),null);
 const toggle=(key,val)=>'<button data-action="raceOption" data-key="'+key+'">'+val+icon('right')+'</button>';
 const arrow=(step,image,label)=>'<button data-action="racePiste" data-step="'+step+'" aria-label="'+label+'">'+icon(image)+'</button>';
 panel('race',close+'<h2 id="heading">Race</h2><p>A mass start down the piste against computer riders. No gates: first across the line wins. Run into a rival and you both go down.</p>'+
  row('Piste','<span class="pickRow">'+arrow(-1,'left','Previous piste')+'<b>'+badge(t)+t.name+'</b>'+arrow(1,'right','Next piste')+'</span>')+
  row('Rivals',toggle('rivals',settings.rivals))+row('Level',toggle('raceLevel',levelOf(settings.raceLevel).name))+
  row('Best result','<b class="value">'+(best?ordinal(best.place)+' · '+format(best.time):'—')+'</b>')+
  '<p class="note">'+length(t.length)+' · '+distance(t.drop)+' drop · '+modeOf(settings.physics).name+' physics'+(vehicleOf(settings.gear)?' · ridden on skis':settings.gear==='board'?' · on your snowboard':'')+'</p>'+
  '<div class="stack after">'+button('startRace','Start race','flag',true)+'</div>');
}
function raceResults(){
 state='results';audio.update(null);clearInput();
 race.settle();
 const t=c.trail,rows=race.standings(p),me=rows.find(r=>r.you),place=me.place,winner=rows[0];
 const key=raceKey(t),old=read(key,null),better=!old||place<old.place||(place===old.place&&p.time<old.time);
 const persisted=!better||save(key,{place,time:p.time});
 const medal=['Gold','Silver','Bronze'][place-1]??'Finished';
 const gap=r=>r===winner?format(r.time):'+'+(r.time-winner.time).toFixed(2)+' s';
 panel('results','<div class="label">'+badge(t)+t.name+' · Race · '+race.level.name+' · '+modeOf(p.mode).name+'</div><h2 id="heading">'+(place===1?'You win':ordinal(place)+' place')+'</h2>'+
  '<div class="resultTime">'+format(p.time)+'</div><div class="medal">'+icon('cup')+medal+(better&&old?' · New best':'')+'</div>'+
  '<div class="standings">'+rows.map(r=>'<span'+(r.you?' class="you"':'')+'>'+r.place+'</span><b'+(r.you?' class="you"':'')+'>'+r.name+'</b><span'+(r.you?' class="you"':'')+'>'+gap(r)+'</span>').join('')+'</div>'+
  (!persisted?'<p>Local saving is unavailable in this browser.</p>':'')+'<div class="stack">'+button('startRace','Race again','retry',true)+button('race','Race setup','cup')+button('map','Trail map','map')+'</div><button class="textButton" data-action="menu">Main menu</button>');
}
// Where a rider can go next from the end of a run or the top of a lift: lifts first, then runs.
function hops(j){
 const hop=(action,index,mark,label,detail,gold)=>'<button data-action="'+action+'" data-index="'+index+'" class="bar hop'+(gold?' gold':'')+'">'+mark+'<span>'+label+'<small>'+detail+'</small></span></button>';
 return j.lifts.map(({lift},i)=>hop('lift',lifts.indexOf(lift),icon('lift'),lift.name,liftLabels[lift.kind]+' · up to '+distance(liftHeights(lift).top),!i)).join('')+
  j.runs.map(({trail,index},i)=>hop('goto',index,badge(trail),trail.name,(trail.legs?'Full descent':levels[trail.grade])+' · '+length(trail.length),!i&&!j.lifts.length)).join('');
}
// The touch buttons say what they do on what is being ridden ('ski', 'board', 'sled',
// 'snowmobile' or 'lift'), and the ones with nothing to do there are put away (controls.js).
function touchLabels(ride,o={}){
 const used=touchButtons(controlRows(ride,o));
 hud.dataset.ride=ride;
 const lifting=ride==='lift';
 if(lifting){
   touchUp.setAttribute('role','switch');
   touchUp.setAttribute('aria-checked','false');
   touchUp.setAttribute('aria-label','Fast-forward lift');
 }else{
   touchUp.removeAttribute('role');
   touchUp.removeAttribute('aria-checked');
   touchUp.removeAttribute('aria-label');
 }
 $('pushLabel').textContent=lifting?(o.drag?'Balance':'Look'):used.get('ArrowUp')||'';
 $('stopLabel').textContent=used.get('ArrowDown')||'';
 $('pad').setAttribute('aria-label',lifting?'Drag sideways to '+(o.drag?'balance':'look around'):'Drag sideways to steer, up for '+$('pushLabel').textContent+($('stopLabel').textContent?' and down to brake':''));
 thumb.clear();
 let extras=false;
 for(const b of document.querySelectorAll('#touch [data-key]')){
   const code=b.dataset.key;
   if(code==='ArrowLeft'||code==='ArrowRight')continue;
   const label=used.get(code);
   if(label)b.textContent=label;
   if(b.classList.contains('extra')){b.hidden=!label;extras||=!!label}
   else b.style.visibility=label?'':'hidden';
 }
 hud.classList.toggle('extras',extras);
 touchAir(false);
}
function touchAir(air){
 const ride=hud.dataset.ride,board=ride==='board';
 const tricks=air&&(ride==='ski'||board);
 if(airGrab.hidden===tricks)airGrab.hidden=!tricks;
 if(airSpin.hidden===(board||tricks))airSpin.hidden=!(board||tricks);
 const label=board&&!tricks?'Switch':'Spin';
 if(airSpin.textContent!==label)airSpin.textContent=label;
}
function boardLift(lift){
 skier=p;ride=board(c,skier,lift,elapsed);p=ride.p;
 liftView??=createLiftView(view.scene);
 vehicleView.hide();
 watchers=createBystanders(pistesBeside(lift,trails),{ground:elevation,count:settings.performance?2:4});
 state='lift';rate=1;acc=flash=0;
 $('trailHud').innerHTML=icon('lift')+lift.name;
 $('gates').dataset.value='';$('notice').textContent='';$('count').textContent='';
 const drag=lift.kind!=='chair';
 $('hint').innerHTML=hintHtml(controlRows('lift',{drag,touch:touchMode()}),device());
 touchLabels('lift',{drag});clearInput();
}
function liftEvent(e){
 if(e==='board')audio.play('jump');
 if(e==='fall'){audio.play('hit');notice('Slipped off · catch the next one',1.7,'#ffb094')}
 if(e==='hook'){audio.play('jump');notice('Back on the lift',1)}
 if(e==='unload')notice('Gliding off the lift',1);
 if(e==='top')liftTop();
}
function liftTop(){
 dismount(c,skier,p);p=skier;ride=skier=watchers=null;
 liftView.hide();state='race';acc=0;
 touchLabels(p.vehicle?.kind??p.gear,{rocket:!!p.rocket});
 $('hint').textContent='';$('gates').dataset.value='';
 audio.play('gate',2);notice('Ride away · '+travelHint()+' for the map',2.2);
}

// Lift rides and vehicles place or adjust the camera themselves, after the view has set it.
function aimCamera(camera,rider){
 liftView?.aim(camera,rider,settings.view);vehicleView?.aim(camera,rider,c,settings.view);
}
// Getting off the snowmobile: ski from where it stands, take a lift that starts here, or drive on.
function getOff(){
 if(p?.vehicle?.kind!=='snowmobile'||!['race','ready'].includes(state))return;
 if(p.speed>3||p.air>0){notice('Stop first to get off',1.1,'#ffe08a');return}
 state='parked';audio.update(null);clearInput();audio.play('gate',2);
 const on=p.vehicle.trail,next=hops(junction([p.east,p.north],trails));
 panel('parked','<div class="label">'+icon('up')+distance(p.ground)+' · '+(on?trailName(on):'Off trail')+' · '+length(p.dist)+' driven</div><h2 id="heading">Snowmobile parked</h2>'+
  '<p>'+(p.vehicle.summit?'You reached the summit of Nordalsfjäll in '+format(p.vehicle.summit)+'. ':'')+'Ski down from here in Free ski, or drive on.</p><div class="stack after">'+button('skiHere','Ski from here','play',true)+next+button('driveOn','Drive on','right')+button('map','Trail map','map')+'</div><button class="textButton" data-action="menu">Main menu</button>');
}
function driveOn(){
 if(state!=='parked')return;
 state='race';dismiss();previous=performance.now();audio.open();
}

const mini=$('route').getContext('2d');
let radarPath;
function makeRadarPath(){
 const L=c.length,a=c.xy(0,0),b=c.xy(0,L),angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
 const project=([e,n])=>[(e-a[0])*Math.cos(angle)-(n-a[1])*Math.sin(angle),(e-a[0])*Math.sin(angle)+(n-a[1])*Math.cos(angle)];
 const line=Array.from({length:151},(_,i)=>project(c.xy(0,i*L/150)));
 const max=Math.max(...line.map(p=>p[0])),min=Math.min(...line.map(p=>p[0]));
 const length=project(b)[1],mid=(max+min)*.5,scale=Math.min(175/(max-min+35),960/length);
 return (s,x=0)=>{
   const [u,v]=project(c.xy(x,s));return [108+(u-mid)*scale,394-v*(366/length)];
 };
}
function minimap(){
 if(c.open){
   c.radar(mini,p,216,420);   // off-piste: the pistes and lifts around the rider
   if(p.vehicle?.kind==='snowmobile')trailRadar(c,mini,p,216,420);   // and the marked snowmobile trails
   return;
 }
 const L=c.trail.length;
 const coords=radarPath;
 function line(color,width){
  mini.strokeStyle=color;mini.lineWidth=width;mini.lineCap='round';mini.beginPath();
  for(let i=0;i<=150;i++)mini.lineTo(...coords(i*L/150));
  mini.stroke();
 }
 function dot(x,y,r,color){mini.fillStyle=color;mini.beginPath();mini.arc(x,y,r,0,Math.PI*2);mini.fill()}
 mini.clearRect(0,0,216,420);line('#b9deff49',30);line('#bfdaef',3);

 if(c.race)for(const r of race.riders)dot(...coords(Math.min(r.q.s,L),r.q.x),7,'#'+r.coat.toString(16).padStart(6,'0'));
 dot(...coords(L),9,'white');dot(...coords(p.s,p.x),15,'#0c2940');dot(...coords(p.s,p.x),11,'#ffb833');
}
function drawHud(){
 touchAir(!p.onLift&&!p.crash&&p.air>.005);
 hud.classList.toggle('exploring',!!p.exploring);
 $('travelButton').hidden=!canTravel()&&!p.onLift;
 $('boardHere').hidden=true;
 if(p.onLift){liftHud();return}
 const V=p.vehicle,mobile=V?.kind==='snowmobile',sledding=V?.kind==='sled';
 $('time').textContent=mobile||sledding?format(p.time):p.escape?format(p.escape.verdict?p.escape.at:p.time):c.free?(p.score?p.score+' pts':'Free ski'):format(p.time+p.penalty);
 // A sled turning too hard lifts its inside runner: say so while there is time to ease off.
 if(sledding&&Math.abs(tipping(p))>.45&&flash<=.1)notice('Tipping · ease off the wheel or brake',.45,'#ffe08a');
 // A sled that has come to rest: say once how to get it going again, on the device in use.
 if(sledding&&!cuedPush&&p.time>3&&p.speed<.2&&!p.crash&&!p.done&&flash<=0){
   cuedPush=true;
   notice({keys:'Hold ↑ to push off · ← → turn it round',pad:'Hold RT to push off · stick turns it round',touch:'Hold Push to get going · arrows turn it round'}[device()],2.4);
 }
 if(c.race){
   // Position, and the rider to beat: the one just ahead, or the one chasing when in the lead.
   const rows=race.standings(p),at=rows.findIndex(r=>r.you),place=at+1,other=rows[at?at-1:1];
   const gap=other&&!p.done&&!other.done?Math.round(Math.abs(other.s-rows[at].s)/2)*2:-1;
   const tag='race'+place+(gap<0?'':other.name+gap);
   if(p.time>=.6&&$('gates').dataset.value!==tag){
     $('gates').innerHTML=icon('cup')+ordinal(place)+' of '+(race.riders.length+1)+(gap<0?'':'<small>'+(at?other.name+' +'+distance(gap):'lead '+distance(gap))+'</small>');
     $('gates').dataset.value=tag;
   }
   // On the start line everyone is level.
   if(p.time<.6&&$('gates').dataset.value!=='grid'){$('gates').innerHTML=icon('cup')+(race.riders.length+1)+' riders';$('gates').dataset.value='grid'}
   // Say so when the player gains or loses a place, once the start has shaken out.
   if(lastPlace&&place!==lastPlace&&p.time>4&&!p.done)notice(place<lastPlace?'Up to '+ordinal(place):'Down to '+ordinal(place),.9,place<lastPlace?'#acffdf':'#ffb094');
   lastPlace=place;
 }else if(p.exploring){
   const hit=nearestPiste(p.east,p.north);
   const trail=hit&&Math.abs(hit.x)<=hit.halfWidth?hit.piste.name:null;
   $('trailHud').textContent=trail||(c.descent&&p.dist<180?c.trail.name:'Off-piste');
   $('time').textContent=p.score?p.score+' pts':'Free ski';
   const {lift,arrow,metres}=liftDirection(p);
   const label=arrow+' '+lift.name+' · '+distance(metres);
   if($('gates').dataset.value!==label){$('gates').textContent=label;$('gates').dataset.value=label}
 }else if(mobile){
   // On a marked trail the HUD names it, as the signs do.
   const where=V.reverse?'Reverse':V.trail?trailName(V.trail):'Off trail';
   if($('gates').dataset.value!=='on'+where){$('gates').innerHTML=icon(V.trail&&!V.reverse?'flag':'up')+where;$('gates').dataset.value='on'+where}
 }else if(sledding&&V.walking){
   if($('gates').dataset.value!=='walking'){$('gates').innerHTML=icon('up')+'Pushing the sled';$('gates').dataset.value='walking'}
 }else if(p.escape){
   // An avalanche escape (avalanche.js): how far behind the front of the slide is.
   // While the rider is in its path, the second line points the better way out of it.
   const status=slideStatus(p,distance),out=status.out?'Way out '+status.out.arrow+' '+distance(Math.ceil(status.out.metres/5)*5):'',tag=status.text+out;
   if($('gates').dataset.value!==tag){$('gates').innerHTML=icon(status.tone==='safe'?'check':'peak')+status.text+(out&&'<small>'+out+'</small>');$('gates').dataset.value=tag}
 }else if($('gates').dataset.value!=='base'){
   $('gates').innerHTML=icon('flag')+c.trail.base;$('gates').dataset.value='base';
 }
 $('velocity').textContent=goTime>0?'0':showSpeed(p.speed);
 fuelGauge();
 $('altitude').textContent=distance(c.open?p.ground:c.base(p.s))+' alt';
 document.querySelector('.meter div').style.width=Math.min(100,p.speed*2.9)+'%';
 // On the open mountain the bar and the distance count down to the finish of the piste the run started on.
 // On a snowmobile the bar is the climb, from the valley floor to the top of Nordalsfjäll, beside the distance driven.
 $('barFill').style.width=(mobile?clamp((p.ground-lowestGround())/(highest().height-lowestGround()),0,1)*100:c.open?c.progress(p)*100:clamp(p.s/c.trail.length*100,0,100))+'%';
 $('remaining').textContent=mobile||p.exploring?length(p.dist):distance(c.open?c.remaining(p):Math.max(0,c.trail.length-p.s));
 if(canTravel()){
   const {metres,lift,arrow}=liftDirection(p);
   if(metres<=boardingDistance){
     const cue=$('boardHere');cue.hidden=false;
     const verb=p.speed>walkingSpeed?'Slow down':'Glide toward lift';
     const label=verb+' · '+arrow+' '+lift.name+' '+distance(metres);
     if(cue.textContent!==label)cue.textContent=label;
   }
 }
 // Never advertise a trick while riding on the snow. Ignore small
 // terrain ripples so the prompts don't blink on each bump.
 const airHelp=c.free&&!p.vehicle&&!p.escape&&!p.crash&&p.air>.005&&(p.launch||p.flight>.16);
 const show=airHelp?1:p.time<7?0:2;
 if(show!==hintPage){
   hintPage=show;
   const rows=controlRows(p.vehicle?.kind??p.gear,{rocket:!!p.rocket});
   $('hint').innerHTML=show===1?airHintHtml(rows,device(),p.mode==='realistic'):show===0?hintHtml(rows,device()):'';
 }
 if(p.time>.67)$('count').textContent='';
 minimap();
}
// The rocket's fuel: a second bar under the speed, there only when a rocket is worn.
function fuelGauge(){
 let bar=$('fuel');
 if(!p.rocket){if(bar)bar.hidden=true;return}
 if(!bar){
   $('speed').insertAdjacentHTML('beforeend','<div class="meter" id="fuel" title="Rocket fuel"><div></div></div>');
   bar=$('fuel');
 }
 bar.hidden=false;
 const r=p.rocket,fill=bar.firstChild;
 const needs=r.fuel<modeOf(p.mode).rocket.spark;
 const state=r.on?'Boost':r.spent?'Release':needs?'Charging':'Ready';
 if(bar.dataset.state!==state)bar.dataset.state=state;
 fill.style.width=Math.round(r.fuel*100)+'%';
 fill.style.background=r.on?'#fff3c4':needs?'#fa7359':'#ff8a3c';
}
function liftHud(){
 if($('fuel'))$('fuel').hidden=true;
 const L=p.onLift,left=Math.max(0,L.total-Math.max(0,L.u)),seconds=Math.ceil(left/liftMotion.speed);
 $('time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 const fast=rate>1.5?'x'+Math.round(rate):'';
 if($('gates').dataset.value!=='lift'+fast){
   $('gates').innerHTML=fast?icon('fast')+'Fast-forward':icon('up')+'Top '+distance(liftHeights(ride.lift).top);
   $('gates').dataset.value='lift'+fast;
 }
 $('velocity').textContent=showSpeed(p.speed);
 $('altitude').textContent=distance(p.y)+' alt';
 document.querySelector('.meter div').style.width=Math.min(100,p.speed*2.9)+'%';
 $('barFill').style.width=liftProgress(p)*100+'%';
 $('remaining').textContent=distance(left);
 if(p.time>9)$('hint').textContent='';
 minimap();
}
// A gamepad that can rumble shakes with crashes, hard landings, close calls and the rocket.
function rumble(strength,ms){
 if(!motion)return;
 try{navigator.getGamepads?.()?.[0]?.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms,strongMagnitude:strength,weakMagnitude:strength*.6})?.catch?.(()=>{})}catch{}
}
function onEvent(e){
 audio.play(e,p.streak);
 if(e==='crash')rumble(1,380);
 if(e==='heavy'||e==='sketchy')rumble(.6,200);
 if(e==='land'&&p.spring>.5)rumble(.35,120);
 if(e==='close')rumble(.3,90);
 if(e==='boost')rumble(.25,160);
 if(e==='powder'&&!p.escape)notice('Deep snow',.7);   // an avalanche escape has more urgent news
 if(e==='edge')notice('Edge of the map ahead',1.6,'#ffe08a');
 if(e==='wall')notice('Edge of the map · hold ↓ to back up',2.2,'#ffe08a');
 if(e==='bump'){audio.play('hit');notice('Bump',.7,'#ffb094')}
 if(e==='roll'){audio.play('hit');notice('Rolled over',1.3,'#ffb094')}
 if(e==='tip'){audio.play('hit');notice('Tipped over',1.3,'#ffb094')}
 if(e==='summit'){
   // The top of Nordalsfjäll by snowmobile: the best time from the foot of each piste is kept, per physics mode.
   const key='summit-'+c.trail.id+'-'+p.mode,old=read(key,null),best=!lastStart.at&&(!old||p.vehicle.summit<old);
   if(best)save(key,p.vehicle.summit);
   audio.play('gate',3);
   notice('Summit of Nordalsfjäll · '+distance(highest().height)+' · '+format(p.vehicle.summit)+(best&&old?' · New best':''),3.2,'#acffdf');
 }
 // An avalanche escape (avalanche.js).
 if(e==='slab')notice('Avalanche · ride out of its path',2.6,'#ffb094');
 if(e==='release'){audio.play('hit');rumble(.5,300)}
 if(e==='clear'&&flash<=0)notice('Out of its path · keep clear',1.2,'#acffdf');
 if(e==='caught'){audio.play('hit');rumble(1,600);notice('Caught by the avalanche',1.7,'#ffb094')}
 if(e==='escaped'){audio.play('gate',3);notice(p.escape.how,2.4,'#acffdf')}
 if(e==='natural')notice({roller:'Roller ahead',drop:'Drop ahead',cliff:'Cliff ahead'}[p.called.kind],1.2,p.called.kind==='cliff'?'#ffb094':'#ffe08a');
 if(e==='hit')notice({tree:'Hit a tree',pylon:'Hit a lift pylon',hut:'Hit a cabin',rock:'Hit a rock'}[p.wreck?.what]??'Crash',1.1,'#ffb094');
 if(e==='collide'){audio.play('hit');notice('Collision',1.1,'#ffb094')}
 const scored=p.trick&&p.time-p.trick.time<.2;   // a trick was just announced: keep its notice
 // How far the rider flew, for any air worth the name (ski.js measures it).
 const flown=p.jump&&p.time-p.jump.at<.2&&p.jump.length>=10?distance(p.jump.length):'';
 const rough=p.events.includes('heavy')||p.events.includes('sketchy');   // those have a notice of their own
 if(e==='land'&&!scored&&!rough&&(flown||p.spring>.7))notice(flown?'Air · '+flown:'Landed',flown?.8:.6);
 if(e==='heavy'&&!scored)notice('Heavy landing'+(flown&&' · '+flown),.9,'#ffb094');
 if(e==='sketchy'&&!scored)notice('Sketchy landing'+(flown&&' · '+flown),.9,'#ffb094');
 if(e==='trick')notice((p.trick.clean?'':'Sketchy ')+p.trick.name+(flown?' · '+flown:'')+'  +'+p.trick.points+(p.trick.flow>1?'  ×'+p.trick.flow:''),1.3,p.trick.clean?'#acffdf':'#ffe08a');
 if(e==='close')notice('Close call  +'+p.close.points+(p.close.flow>1?'  ×'+p.close.flow:''),.8,'#ffe08a');
 if(e==='slam'){audio.play('hit');notice('Wipeout',1.2,'#ffb094')}
 if(e==='switch')notice('Riding switch',.8);
 if(e==='draft'&&flash<=0)notice('Slipstream',.7,'#acffdf');
 if(e==='link'&&p.links>=4&&p.links%4===0&&flash<=0)notice('Linked turns  ×'+p.links,.6,'#acffdf');
 if(e==='boost')audio.play('boost');
 if(e==='empty')notice('Rocket empty',.9,'#ffb094');
 if(e==='regular')notice('Regular',.6);
 if(e==='finish')results();
}
function readInput(){
 const held=(...codes)=>codes.some(k=>keys.has(k)||[...pointers.values()].includes(k));
 input.steer=clamp(held('ArrowRight','KeyD')-held('ArrowLeft','KeyA')+pad.steer+thumb.steer,-1,1);
 // A key, a touch button or the D-pad is all or nothing. A gamepad trigger says how far it is
 // squeezed, so the rider can feather the brake or tuck part of the way (ski.js takes an amount).
 input.brake=held('ArrowDown','KeyS')||!!pad.buttons[13]||(pad.buttons[6]?pad.squeeze[0]:thumb.brake);
 const touchTuck=p.onLift?!!ride.touchFast:thumb.tuck;
 input.tuck=held('ArrowUp','KeyW')||!!pad.buttons[12]||(pad.buttons[7]?pad.squeeze[1]:touchTuck);
 // Flips, see tricks.js. In the air a fresh press of tuck or brake is a front flip or a backflip.
 // Q and E, the shoulder buttons, or jump held with left or right, are side flips.
 input.hold=held('Space')||!!pad.buttons[0];
 // Both shoulder buttons together are a grab, so one alone counts as a side flip only once
 // it has been down for a moment by itself.
 const lb=!!pad.buttons[4],rb=!!pad.buttons[5],now=performance.now();
 if(lb===rb)pad.alone=now;
 input.side=clamp(held('KeyE')-held('KeyQ')+(now-(pad.alone??now)>70?rb-lb:0)+pad.side+thumb.side,-1,1);
 input.flip=input.tapFlip||thumb.flip||pad.flip;
 if(input.tapSide)input.side=input.tapSide;
 input.grab=held('KeyG')||(lb&&rb);   // a grab in the air (tricks.js)
 // The rocket (rocket.js): Shift or B, or a click of either stick.
 input.boost=held('ShiftLeft','ShiftRight','KeyB')||!!(pad.buttons[10]||pad.buttons[11]);
}
function keyAction(code,repeated=false){
 if(code==='KeyH'&&!page&&!hud.hidden&&!repeated){
   settings.scenic=!settings.scenic;saveSettings();return;
 }
 if(code==='KeyM'){action('audio');return}
 if(code==='KeyF'&&document.fullscreenEnabled){action('expand');return}
 if(code==='KeyT'&&!repeated){
   if(page==='explore'){back();return}
   if(!page&&(state==='menu'||state==='lift'||(['ready','race'].includes(state)&&canTravel())))action('explore');
   return;
 }
 if(page){
  if(code==='Escape'){back();return}
  if(page==='pause'&&code==='KeyR'&&!p.onLift){start(false,lastStart);return}
  if(page==='pause'&&code==='KeyP'){resume();return}
  if(code==='ArrowUp'||code==='ArrowDown'){
    const list=Array.from(dialog.querySelectorAll('button:not(.close)'));
    let k=list.indexOf(document.activeElement);
    focusButton(list[(k+(code==='ArrowDown'?1:-1)+list.length)%list.length]);
    document.activeElement?.scrollIntoView?.({block:'nearest'});
  }else if(page==='equipment'&&(code==='ArrowLeft'||code==='ArrowRight')){
    // Left and right step through the choices of the row in focus.
    const group=document.activeElement?.closest('.tiles,.choice'),list=group?Array.from(group.querySelectorAll('button:not(:disabled)')):[];
    if(list.length)focusButton(list[(list.indexOf(document.activeElement)+(code==='ArrowRight'?1:-1)+list.length)%list.length]);
  }else if(page==='race'&&(code==='ArrowLeft'||code==='ArrowRight')){
    pick(selected+(code==='ArrowRight'?1:-1));raceScreen();
  }else if(page==='map'&&(code==='ArrowLeft'||code==='ArrowRight')){
    modeIndex=(modeIndex+trails.length+(code==='ArrowRight'?1:-1))%trails.length;pick(modeIndex);refreshMap();focusButton(dialog.querySelector('.tab.active'));
  }else if((code==='Enter'||code==='Space')&&!repeated)document.activeElement?.click();
  return;
 }
 if(state==='menu'){
  if(code==='ArrowRight')action('next');
  if(code==='ArrowLeft')action('prev');
  if(code==='KeyE'){action('equipment');return}
  if(code==='ArrowDown'||code==='ArrowUp'){
    const list=$('menu').querySelectorAll('button'),bars=list.length;
    menuIndex=(menuIndex+bars+(code==='ArrowDown'?1:-1))%bars;focusButton(list[menuIndex]);
  }
  if((code==='Enter'||code==='Space')&&!repeated){
   if(document.activeElement?.matches('button'))document.activeElement.click();else action('start');
  }
  return;
 }
 if(state==='lift'){
   if(code==='Escape'||code==='KeyP'){pause();return}
   if(code==='KeyC'){action('camera');return}
   if(code==='Space'&&!repeated){elapsed+=skipLift(p);notice('Skipping to the top',1)}
   return;
 }
 if(state==='ready'||state==='race'){

   if(code==='Escape'||code==='KeyP'){pause();return}
   if(code==='KeyR'){start(false,lastStart);return}
   if(code==='KeyC'){action('camera');return}
   if(state==='ready'&&['Enter','ArrowUp','KeyW','Space'].includes(code)){goTime=0;return}
   if(p.vehicle?.kind==='snowmobile'){if((code==='Enter'||code==='Space')&&!repeated)getOff();return}
   if(code==='Space'&&!repeated)input.jump=true;
   // Preserve a quick tap between render frames, including a direction
   // pressed in the same frame immediately after the take-off button.
   if(!repeated&&!p.vehicle&&p.exploring&&(p.air>0||input.jump)){
     if(code==='KeyQ'||code==='KeyE')input.tapSide=code==='KeyQ'?-1:1;
     if(p.mode==='fun'||keys.has('Space')||[...pointers.values()].includes('Space')||pad.buttons[0]){
       if(code==='KeyW'||code==='ArrowUp')input.tapFlip=-1;
       if(code==='KeyS'||code==='ArrowDown')input.tapFlip=1;
     }
   }
   if(code==='KeyX'&&!repeated)input.swap=true;   // snowboard: swing the board round (board.js)
 }
}
function gamepad(){
 const g=navigator.getGamepads?.()?.[0];
 if(!g){pad.steer=pad.flip=pad.side=0;pad.buttons=[];pad.squeeze=[1,1];return}
 const stick=v=>Math.abs(v||0)>.35?Math.sign(v):0;
 pad.flip=stick(g.axes[3]);pad.side=stick(g.axes[2]);   // right stick: forward and back flip, left and right side flip
 const x=g.axes[0]||0,y=g.axes[1]||0;
 pad.steer=Math.abs(x)>.15?Math.sign(x)*(Math.abs(x)-.15)/.85:0;
 const b=g.buttons.map(v=>v.pressed);
 // How far the left and right triggers are squeezed. One that only reports on and off counts as all the way.
 pad.squeeze=[6,7].map(i=>{const v=g.buttons[i]?.value;return b[i]&&v>0&&v<1?Math.max(.2,v):1});
 if(b.some(Boolean)||Math.abs(x)>.5||Math.abs(y)>.5)pad.live=true;
 if(b[14]||b[15])pad.steer=+b[15]-b[14];
 if(b[9]&&!pad.buttons[9])keyAction('Escape');
 if(b[0]&&!pad.buttons[0])keyAction(page||state==='menu'?'Enter':'Space');
 if(b[1]&&!pad.buttons[1])keyAction('Escape');
 if(b[3]&&!pad.buttons[3])keyAction(state==='menu'&&!page?'KeyE':'KeyC');   // Y or triangle: equipment in the menu, camera on the slope
 if(b[2]&&!pad.buttons[2])keyAction('KeyX');
 if(!page&&b[8]&&!pad.buttons[8]&&(state==='race'||state==='ready'||state==='lift')){
   keyAction('KeyT');
 }
 if(state==='menu'||page){
  if((y>.58&&pad.y<=.58)||(b[13]&&!pad.buttons[13]))keyAction('ArrowDown');
  if((y<-.58&&pad.y>=-.58)||(b[12]&&!pad.buttons[12]))keyAction('ArrowUp');
  if((x>.58&&pad.x<=.58)||(b[15]&&!pad.buttons[15]))keyAction('ArrowRight');
  if((x<-.58&&pad.x>=-.58)||(b[14]&&!pad.buttons[14]))keyAction('ArrowLeft');
 }
 pad.buttons=b;pad.x=x;pad.y=y;
}
function frame(now){
 requestAnimationFrame(frame);
 const delta=Math.max(0,(now-(previous||now))/1000);previous=now;
 const dt=Math.min(.1,delta);
 gamepad();
 if(state==='menu'){if(!page&&motion)drift(dt);return}
 if(state==='lift'){liftFrame(dt);return}
 if(state!=='race'&&state!=='ready')return;
 elapsed+=dt;
 if(state==='ready'){
   goTime-=dt;
   const val=String(Math.ceil(goTime/.85));
   if(goTime<=0){state='race';$('count').textContent='Go!';audio.play('go')}
   else if($('count').textContent!==val){$('count').textContent=val;audio.play('count')}
 }else{
   readInput();acc+=dt;
   while(acc>=stepSize&&!p.done){
    if(p.vehicle)drive(c,p,input);else simulate(c,p,input);
    acc-=stepSize;input.jump=input.swap=false;
    input.tapFlip=input.tapSide=0;
    if(traffic){const [east,north]=c.xy(p.x,p.s);traffic.step({east,north,y:p.y,speed:p.speed,state:p,r:p.vehicle?rigValues(p).body:undefined})}
   }
   for(const e of p.events)onEvent(e);p.events.length=0;
   liftCue();
   if(state==='lift'){liftFrame(0);return}
   if(!p.done)audio.update(p);
   if(p.time>1&&frames<60){
    frameSum+=dt;frames++;
    if(frames===60&&frameSum>2.3&&!settings.performance)view.quality(true);
   }
 }
 flash-=dt;if(flash<=0)$('notice').style.opacity=0;
 vehicleView?.update(p,c,dt);view.draw(p,dt,settings,elapsed);drawHud();
}
function drawRiders(visible){
 if(!ridersView)return;
 if(p.onLift){
   if(watchers)ridersView.update(watchers,...c.xy(p.x,p.s),settings.performance?220:340,visible);else ridersView.hide();
   return;
 }
 if(!traffic){ridersView.hide();return}
 ridersView.update(traffic,...c.xy(p.x,p.s),settings.performance?130:190,visible);
}
function liftCue(){
 if(!p.exploring||p.done)return;
 const {lift}=liftDirection(p);
 if(canBoard(p,lift))boardLift(lift);
}
// Fast-forward runs the whole scene as a time-lapse, so the other chairs keep pace.
function liftFrame(dt){
 readInput();
 rate=mix(rate,input.tuck&&p.onLift.phase!=='approach'?16:1,1-Math.exp(-dt*2.6));
 if(!input.tuck&&rate<1.04)rate=1;
 const step=dt*rate;
 elapsed+=step;acc+=step;input.assist=rate>1.5;
 let n=0;
 while(acc>=stepSize&&!p.done){
   ride.step(input,stepSize);acc-=stepSize;
   if(watchers&&(rate<1.5||n++%4===0))watchers.step();   // in a time-lapse the skiers below only hurry a little
 }
 const events=p.events.splice(0);
 audio.update(p);
 flash-=dt;if(flash<=0)$('notice').style.opacity=0;
 liftView.update(p,c);view.draw(p,dt,settings,elapsed);drawHud();
 for(const e of events)liftEvent(e);
}
document.addEventListener('click',event=>{
 const el=event.target.closest('[data-action]');
 if(el){action(el.dataset.action,el);return}
 if(event.target===overlay&&page!=='results')back();
});
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 const code=e.code;
 if(code==='Tab'&&state!=='menu'&&!page){e.preventDefault();return}
 if(['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Enter','Space'].includes(code))e.preventDefault();
 if(e.repeat)return;
 if(e.isTrusted)pad.live=false;
 keys.add(code);keyAction(code,e.repeat);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
// A long press is continuous input, even over text inside a button.
// Keep native menus on links in the credits and any editable fields.
for(const name of ['contextmenu','selectstart','dragstart']){
 document.addEventListener(name,e=>{
   if(!e.target.closest?.('a,input,textarea,[contenteditable=true]')&&
      (touchMode()||e.target.closest?.('#touch,#hud')))e.preventDefault();
 });
}
// The switch belongs to this lift ride. Pausing keeps it on, dismounting discards it.
touchUp.addEventListener('click',()=>{
 if(state!=='lift')return;
 ride.touchFast=!ride.touchFast;
 touchUp.setAttribute('aria-checked',String(ride.touchFast));
});
for(const b of document.querySelectorAll('#touch button')){
 b.addEventListener('pointerdown',e=>{
   if(b===touchUp&&state==='lift')return;
   // Tap to fire a short pulse while returning the thumb to the pad.
   // Keeping the button held burns normally until release.
   if(b.dataset.key==='ShiftLeft'&&p?.rocket&&!p.crash&&!p.rocket.spent)p.rocket.pulse=.85;
   e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);b.classList.add('active');keyAction(b.dataset.key);
 });
 b.addEventListener('lostpointercapture',e=>{pointers.delete(e.pointerId);b.classList.remove('active')});
}
window.addEventListener('blur',()=>{clearInput();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
const screenButtons=[$('expand'),$('rideScreen')];
function syncScreen(){
 const label=full()?'Exit full screen':'Full screen';
 for(const b of screenButtons){
   b.innerHTML=icon(full()?'contract':'expand');
   b.title=label+(touchMode()?'':' (F)');b.setAttribute('aria-label',label);
 }
 resize();
}
function screenHelp(){
 if(!hud.hidden)pause();
 panel('screenHelp',close+'<h2 id="heading">Full screen</h2><p>This browser can’t expand the game here.</p><p>On iPhone, open the game in Safari. Tap Share, then Add to Home Screen. Turn on Open as Web App if offered, and tap Add.</p><p>On Android, choose Install app or Add to Home screen from the browser menu. Open the game from its icon.</p>'+button('back','Done','check',true));
}
async function toggleScreen(){
 const doc=document.documentElement;
 try{
   if(full())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
   else if(document.fullscreenEnabled&&doc.requestFullscreen)await doc.requestFullscreen({navigationUI:'hide'});
   else if(document.webkitFullscreenEnabled&&doc.webkitRequestFullscreen)await doc.webkitRequestFullscreen();
   else screenHelp();
 }catch{screenHelp()}
}
document.addEventListener('fullscreenchange',syncScreen);
document.addEventListener('webkitfullscreenchange',syncScreen);
if(location.protocol==='https:'){
 const link=document.createElement('link');
 link.rel='manifest';link.href='manifest.webmanifest';document.head.appendChild(link);
}
if(navigator.standalone||matchMedia('(display-mode: standalone)').matches||
 (!touchMode()&&!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)){
 for(const b of screenButtons)b.hidden=true;
}
const snowCanvas=$('flakes'),flakes=snowCanvas.getContext('2d');
const dust=Array.from({length:89},()=>[Math.random(),Math.random(),Math.random()]);
function resize(){
 snowCanvas.width=innerWidth;snowCanvas.height=innerHeight;
 if(view){view.resize();if(['paused','results','parked'].includes(state))view.draw(p,0,settings,elapsed)}
 fitTitle();
}
function fitTitle(){
 const title=document.querySelector('h1');
 if(title.offsetWidth)title.style.transform='skew(-9deg) scaleX('+(.988*title.parentElement.offsetWidth/title.offsetWidth)+')';
}
function drift(dt){
 clock+=dt;flakes.clearRect(0,0,innerWidth,innerHeight);
 for(const a of dust){
   a[0]=(a[0]+dt*(.014+a[2]*.019))%1;a[1]=(a[1]+dt*(.012+a[2]*.038))%1;
   const x=a[0]*innerWidth+Math.sin(clock+a[1]*8)*7,y=a[1]*innerHeight;
   flakes.fillStyle='rgba(255,255,255,'+(.14+a[2]*.53)+')';flakes.beginPath();
   flakes.ellipse(x,y,.62+a[2]*1.18,.54+a[2]*.85,.7,0,Math.PI*2);flakes.fill();
 }
}
window.addEventListener('resize',resize);
saveSettings();updatePicker();resize();document.fonts.ready.then(fitTitle);
requestAnimationFrame(frame);
// The off-piste descents and avalanche paths are read from the terrain, which takes a
// moment: do it while the menu is up, so the Off-piste menu opens at once.
(window.requestIdleCallback??(f=>setTimeout(f,1200)))(()=>{try{descents()}catch(error){console.error(error)}});
