// Exercise a real offline build with Chrome. No server, extensions or network needed.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';

// CHROME_PATH names a Chrome binary to use instead of the installed one. CHROME_ARGS adds flags, separated by spaces.
const chrome=process.env.CHROME_PATH, extra=(process.env.CHROME_ARGS||'').split(' ').filter(Boolean);
const browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader',...extra]});
const errors=[];
mkdirSync('.check',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:896,height:504}});
 page.setDefaultTimeout(18000);
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))});
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('External dependency '+req.url())});
 const click=action=>page.locator('button[data-action="'+action+'"]:visible').last().click();
 const key=k=>page.keyboard.press(k);
 const visible=(selector,timeout)=>page.waitForSelector(selector,{state:'visible',...(timeout?{timeout}:{})});
 const pic=name=>page.screenshot({path:'.check/'+name+'.jpg',quality:94});
 // A record from before the built jumps were removed must not survive the first load.
 await page.addInitScript(()=>{if(!localStorage.getItem('arctic-2:natural-terrain')){localStorage.setItem('arctic-2:pb-14','{"score":1,"raw":1,"gates":13}');localStorage.setItem('arctic-2:ghost-14','[[0,0,0,0,0,0,0]]')}});
 await page.goto(pathToFileURL(resolve('index.html')).href);
 assert.equal(await page.evaluate(()=>localStorage.getItem('arctic-2:pb-14')+'|'+localStorage.getItem('arctic-2:ghost-14')),'null|null');
 await page.evaluate(()=>document.fonts.ready);
 // How to play lists the controls of every ride for keyboard, gamepad and touch.
 await click('help');await visible('#dialog.help');
 assert.match(await page.locator('#dialog.help').innerText(),/carve left \/ right/i);
 await page.locator('#dialog.help [data-on="snowmobile"]').click();await page.locator('#dialog.help [data-with="pad"]').click();
 assert.match(await page.locator('#dialog.help').innerText(),/throttle\s*RT[\s\S]*get off[\s\S]*\bA\b/i);
 await page.locator('#dialog.help [data-on="lift"]').click();await page.locator('#dialog.help [data-with="touch"]').click();
 assert.match(await page.locator('#dialog.help').innerText(),/fast-forward[\s\S]*Fast[\s\S]*Skip/i);
 await key('Escape');
 await click('settings');await page.locator('[data-key="performance"]').click();
 await page.locator('[data-key="metric"]').click();await key('Escape');
 await click('next');await click('prev');
 await click('map');await visible('.mapBody');
 await page.locator('button[data-index="6"]').click();
 assert.match(await page.locator('.mapData').innerText(),/1.49 MI/i);
 await click('credits');await visible('#dialog.credits');await click('back');
 await click('mapView');await visible('#mountain canvas');
 await page.locator('button[data-index="7"]').click();
 assert.match(await page.locator('#modeHelp').innerText(),/Skimastern/i);
 await page.locator('button[data-index="2"]').click();
 await click('mapView');await visible('#pistes');
 await click('free');await click('start');await visible('#world canvas');
 await key('ArrowUp');await page.waitForTimeout(1500);
 assert.match(await page.locator('#time').innerText(),/free ski/i);
 await key('c');await key('c');await key('Space');await page.waitForTimeout(300);
 await key('Escape');await visible('#dialog.pause');await click('resume');
 await key('c');await key('r');await page.waitForSelector('#overlay',{state:'hidden'});await key('Escape');
 await visible('#dialog.pause');await click('map');
 await page.locator('button[data-index="0"]').click();await click('trial');await click('start');
 await page.waitForSelector('#overlay',{state:'hidden'});
 await page.keyboard.down('w');
 console.log('Beginning timed run');
 await page.waitForFunction(()=>parseInt(document.querySelector('#velocity').textContent)>25,null,{timeout:20000});
 await page.keyboard.down('ArrowLeft');await page.waitForTimeout(240);await page.keyboard.up('ArrowLeft');
 await page.waitForTimeout(310);await page.keyboard.down('ArrowRight');await page.waitForTimeout(235);await page.keyboard.up('ArrowRight');
 await key('Space');await page.waitForTimeout(300);
 await pic('browserRace');
 await page.waitForSelector('#dialog.results',{timeout:210000});
 await page.keyboard.up('w');await page.waitForTimeout(350);await pic('results');
 console.log(await page.locator('#dialog.results').innerText());
 const length=await page.evaluate(()=>JSON.parse(localStorage.getItem('arctic-2:ghost-14-fun')).length);
 assert.ok(length>350);
 await click('retry');await page.waitForSelector('#overlay',{state:'hidden'});await key('Space');
 await page.waitForTimeout(3500);await key('Escape');await click('menu');await visible('#home');
 // Headless Chrome can hand a file:// page an empty storage area when it is reloaded straight
 // after a write, and the saved one is back on a later load. Let the writes settle first, and
 // reload again if the saved data is not there, before judging it.
 await page.waitForTimeout(2500);await page.reload();
 for(let i=0;i<4&&!(await page.evaluate(()=>localStorage.getItem('arctic-2:pb-14-fun')));i++){await page.waitForTimeout(2500);await page.reload()}
 await click('map');await visible('#mapArt');
 assert.match(await page.locator('.mapData').innerText(),/\d\d:\d\d\.\d\d/);
 // A Hard time trial on a snowboard with the rocket. The choices are made in Settings, the run
 // shows them, and its record is kept apart from the one on skis.
 // The ride and the rocket are chosen in the equipment menu, the level in Settings.
 const equip=async(...choices)=>{
  await click('equipment');await visible('#dialog.equipment');
  for(const [k,v] of choices)await page.locator('#dialog.equipment [data-key="'+k+'"][data-value="'+v+'"]').click();
  await key('Escape');await page.waitForSelector('#overlay',{state:'hidden'});
 };
 await key('Escape');await equip(['gear','board'],['rocket','on']);
 assert.match(await page.locator('#gear').innerText(),/snowboard \+ rocket/i);
 await click('settings');await page.locator('[data-key="trial"]').click();
 assert.match(await page.locator('[data-key="trial"]').innerText(),/hard/i);
 await key('Escape');await click('map');await visible('#mapArt');
 await page.locator('.tab',{hasText:/Skimastern\s*Expert/i}).click();await click('trial');
 assert.match(await page.locator('#modeHelp').innerText(),/\+4 s per miss.*Snowboard.*Rocket.*Hard/i);
 await click('start');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#hint').innerText(),/switch[\s\S]*rocket/i);
 await page.keyboard.down('w');await page.keyboard.down('Shift');await page.waitForTimeout(2500);
 assert.ok(await page.evaluate(()=>{const bar=document.querySelector('#fuel');return !!bar&&!bar.hidden&&parseFloat(bar.firstChild.style.width)<100}),'the fuel bar shows and has gone down');
 await pic('rocket');await page.keyboard.up('Shift');await key('x');
 await page.waitForSelector('#dialog.results',{timeout:150000});await page.keyboard.up('w');
 assert.match(await page.locator('#dialog.results .label').first().innerText(),/Snowboard.*Rocket.*Hard/i);
 assert.ok(await page.evaluate(()=>localStorage.getItem('arctic-2:pb-1-fun-board-rocket-hard')),'the run has its own record');
 await click('menu');await visible('#home');await equip(['gear','ski'],['rocket','off']);   // back to skis, no rocket
 await click('settings');
 for(const k of ['trial','trial'])await page.locator('[data-key="'+k+'"]').click();   // and Medium
 assert.match(await page.locator('[data-key="trial"]').innerText(),/medium/i);
 await key('Escape');await click('map');await visible('#mapArt');
 // Free ski to a lift, ride two lifts and choose a run at the top without returning to the menu.
 await page.locator('.tab',{hasText:/Skimastern\s*Expert/i}).click();await click('free');await click('start');
 await page.waitForSelector('#overlay',{state:'hidden'});
 await page.keyboard.down('w');
 // Without a graphics card the game runs at well under half speed, so allow for a slow descent.
 await page.waitForSelector('#dialog.results',{timeout:300000});
 await page.keyboard.up('w');
 assert.match(await page.locator('#dialog.results').innerText(),/Nedre stolliften/i);
 // Free ski results count the riding: air, close calls, tricks and the score.
 assert.match(await page.locator('#dialog.results .stats').innerText(),/air time[\s\S]*longest air[\s\S]*close calls[\s\S]*best trick[\s\S]*best score/i);
 await click('lift');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#trailHud').innerText(),/Nedre stolliften/i);
 await page.keyboard.down('ArrowUp');await page.waitForTimeout(4000);await pic('lift');await page.keyboard.up('ArrowUp');
 assert.ok(parseInt(await page.locator('#altitude').innerText())>parseInt('540'),'the chair has climbed');
 await key('c');await key('Escape');await visible('#dialog.pause');await click('resume');
 // Getting off at the top takes a few seconds of game time, which is slow without a graphics card.
 await key('Enter');await visible('#dialog.junction',90000);
 assert.match(await page.locator('#dialog.junction').innerText(),/Övre stolliften/i);
 await click('lift');await page.waitForSelector('#overlay',{state:'hidden'});
 await page.waitForTimeout(600);await key('Space');await visible('#dialog.junction',90000);await pic('liftTop');
 assert.match(await page.locator('#dialog.junction').innerText(),/Gränsleden/i);
 await page.locator('#dialog.junction button[data-action="goto"]').first().click();
 await page.waitForSelector('#overlay',{state:'hidden'});await page.waitForTimeout(1500);
 assert.match(await page.locator('#time').innerText(),/free ski/i);
 await key('Escape');await visible('#dialog.pause');await click('menu');await visible('#home');
 // A mass-start race against computer riders on the short Skimastern piste.
 await click('race');await visible('#dialog.race');
 for(let i=0;i<40&&!/Skimastern/i.test(await page.locator('.pickRow b').innerText());i++)await page.locator('[data-step="1"]').click();
 await page.locator('[data-key="rivals"]').click();
 const rivals=parseInt(await page.locator('[data-key="rivals"]').innerText());
 await click('startRace');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#gates').innerText(),new RegExp((rivals+1)+' riders','i'));
 await page.keyboard.down('w');await page.waitForTimeout(6000);await pic('race');
 assert.match(await page.locator('#gates').innerText(),/\d(st|nd|rd|th) of \d/i);
 await page.waitForSelector('#dialog.results',{timeout:180000});await page.keyboard.up('w');await pic('raceResults');
 const table=await page.locator('.standings').innerText();
 assert.match(table,/You/i);assert.equal(table.trim().split('\n').length,(rivals+1)*3);
 await click('menu');await visible('#home');
 // The snowmobile: chosen in the equipment menu, driven off from the foot of the piste,
 // braked to a stop and parked. The rider then skis on from where it stands.
 await equip(['gear','snowmobile']);
 assert.match(await page.locator('#gear').innerText(),/snowmobile/i);
 await click('start');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#hint').innerText(),/throttle/i);
 await page.keyboard.down('w');
 await page.waitForFunction(()=>parseInt(document.querySelector('#velocity').textContent)>20,null,{timeout:60000});
 assert.match(await page.locator('#trailHud').innerText(),/snowmobile/i);
 assert.match(await page.locator('#time').innerText(),/\d\d:\d\d\.\d\d/);
 await pic('snowmobile');
 await key('Enter');await page.waitForTimeout(300);   // too fast to get off
 assert.equal(await page.locator('#dialog.parked').count(),0);
 await page.keyboard.up('w');await page.keyboard.down('s');
 await page.waitForFunction(()=>parseInt(document.querySelector('#velocity').textContent)<=1,null,{timeout:60000});
 await page.keyboard.up('s');await key('Enter');await visible('#dialog.parked',30000);
 await click('skiHere');await page.waitForSelector('#overlay',{state:'hidden'});await page.waitForTimeout(1500);
 assert.match(await page.locator('#time').innerText(),/free ski/i);
 await key('Escape');await visible('#dialog.pause');await click('menu');await visible('#home');
 // The steering sled, steered down the short Skimastern piste to its finish. The page is
 // opened with #debug so the test can read where the sled is and turn the wheel.
 await page.goto(pathToFileURL(resolve('index.html')).href+'#debug');await page.reload();
 await page.evaluate(()=>document.fonts.ready);
 for(let i=0;i<40&&!/Skimastern/i.test(await page.locator('#trail').innerText());i++)await click('next');
 await equip(['gear','sled'],['physics','fun'],['rocket','off']);
 await click('start');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#hint').innerText(),/steer[\s\S]*brake/i);
 await page.evaluate(()=>{
  // Turn the wheel toward a point ahead on the middle of the piste.
  const press=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
  let held=0;
  window.sledPilot=setInterval(()=>{
   const {p,c}=window.arcticDebug;
   if(!p?.vehicle||!c?.guide||p.done){if(held)press(held>0?'ArrowRight':'ArrowLeft',false);held=0;return}
   const g=c.guide,q=g.nearest(p.east,p.north),s=q?q[1]:0,[te,tn]=g.xy(0,Math.min(c.trail.length+20,s+12+p.speed*1.2));
   const turn=Math.atan2(te-p.east,tn-p.north)-p.heading,want=Math.sin(turn)>.07?1:Math.sin(turn)<-.07?-1:0;
   if(want!==held){if(held)press(held>0?'ArrowRight':'ArrowLeft',false);if(want)press(want>0?'ArrowRight':'ArrowLeft',true);held=want}
  },20);
 });
 await page.keyboard.down('w');await page.waitForTimeout(3000);await pic('sled');
 assert.match(await page.locator('#time').innerText(),/\d\d:\d\d\.\d\d/);
 await page.waitForSelector('#dialog.results',{timeout:180000});await page.keyboard.up('w');
 await page.evaluate(()=>clearInterval(window.sledPilot));
 await pic('sledResults');
 assert.match(await page.locator('#dialog.results .label').first().innerText(),/Steering sled/i);
 assert.match(await page.locator('#dialog.results').innerText(),/first time down|new best/i);
 assert.ok(await page.evaluate(()=>Number(localStorage.getItem('arctic-2:sled-1-fun'))>5),'the sled descent has its own best time');
 // The sled goes up the lift with its rider, and sets off again from the top station.
 assert.match(await page.locator('#dialog.results').innerText(),/Nedre stolliften/i);
 await click('lift');await page.waitForSelector('#overlay',{state:'hidden'});
 await page.waitForTimeout(600);await key('Enter');await visible('#dialog.junction',90000);
 assert.match(await page.locator('#dialog.junction').innerText(),/sled from here/i);
 await click('skiTop');await page.waitForSelector('#overlay',{state:'hidden'});await page.waitForTimeout(1500);
 assert.match(await page.locator('#hint').innerText(),/steer[\s\S]*brake/i);
 assert.ok(await page.evaluate(()=>window.arcticDebug.p.vehicle?.kind==='sled'&&window.arcticDebug.p.ground>700),'on the sled at the top of the lift');
 await key('Escape');await visible('#dialog.pause');
 assert.match(await page.locator('#dialog.pause').innerText(),/controls/i);
 await click('menu');await visible('#home');
 // The equipment menu also opens with E, and its choices can be made from the keyboard.
 await key('e');await visible('#dialog.equipment');
 assert.match(await page.locator('#dialog.equipment .tile[aria-pressed="true"]').innerText(),/steering sled/i);
 await key('ArrowLeft');await key('ArrowLeft');await key('Enter');
 assert.match(await page.locator('#dialog.equipment .tile[aria-pressed="true"]').innerText(),/skis/i);
 await key('Escape');await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#gear').innerText(),/skis/i);
 // Off-piste: the descent from the summit of Nordalsfjäll is started from its own menu.
 await click('offpiste');await visible('#dialog.offpiste');
 await page.locator('#dialog.offpiste [data-action="descent"]').first().click();
 await page.waitForSelector('#overlay',{state:'hidden'});await key('Enter');
 assert.match(await page.locator('#trailHud').innerText(),/Nordalsfj/i);
 assert.match(await page.locator('#time').innerText(),/free ski/i);
 assert.ok(await page.evaluate(()=>{const {p}=window.arcticDebug;return Math.hypot(p.east+1571,p.north+1579)<150&&p.y>1030}),'the run starts at the summit');
 await page.keyboard.down('w');await page.waitForTimeout(4000);await pic('summit');await page.keyboard.up('w');
 assert.ok(await page.evaluate(()=>window.arcticDebug.p.dist>5),'and the rider is under way');
 await key('Escape');await visible('#dialog.pause');await click('menu');await visible('#home');
 // Avalanche escape: a slab cracks above the rider on Nordalsfjäll and comes down the fall line.
 // A rider who brakes in its path is caught, and the try is counted.
 await click('offpiste');await visible('#dialog.offpiste');
 assert.match(await page.locator('#dialog.offpiste').innerText(),/freeride line/i);
 assert.ok(await page.locator('#dialog.offpiste [data-action="descent"]').count()>10,'the freeride lines are listed');
 await page.locator('#dialog.offpiste [data-tab="slides"]').click();
 assert.match(await page.locator('#dialog.offpiste').innerText(),/slab breaks away[\s\S]*Nordalsfj[\s\S]*bowl[\s\S]*Björnfjell/i);
 await page.locator('#dialog.offpiste [data-action="descent"]').first().click();
 await page.waitForSelector('#overlay',{state:'hidden'});
 assert.match(await page.locator('#gates').innerText(),/slab is cracking/i);
 assert.ok(await page.evaluate(()=>{const {p}=window.arcticDebug;return p.slide.state==='crack'&&p.slide.path.length>50&&p.slide.head>0}),'the slab has cracked above the rider');
 await key('Enter');await page.keyboard.down('s');
 await page.waitForFunction(()=>window.arcticDebug.p.slide.state==='run'&&window.arcticDebug.p.escape.gap<30,null,{timeout:300000});
 assert.match(await page.locator('#gates').innerText(),/slide \d+ (m|ft) behind/i);
 await pic('avalanche');
 await visible('#dialog.results',300000);await page.keyboard.up('s');
 assert.match(await page.locator('#dialog.results h2').innerText(),/caught by the avalanche/i);
 assert.match(await page.locator('#dialog.results').innerText(),/escapes\s*0 of 1/i);
 assert.ok(await page.evaluate(()=>{const {p}=window.arcticDebug;return p.escape.verdict==='caught'&&p.where.kind==='caught'}),'caught');
 await click('offpiste');await visible('#dialog.offpiste');
 assert.match(await page.locator('#dialog.offpiste').innerText(),/escaped 0 of 1/i);
 // A marked freeride line is started from the other list.
 await page.locator('#dialog.offpiste [data-tab="lines"]').click();
 await page.locator('#dialog.offpiste [data-action="descent"]').nth(1).click();
 await page.waitForSelector('#overlay',{state:'hidden'});await key('Enter');
 assert.ok(await page.evaluate(()=>{const {p,c}=window.arcticDebug;return c.descent.kind==='freeride'&&!p.slide&&c.trail.marked.length===1}),'on a freeride line');
 await page.keyboard.down('w');await page.waitForTimeout(3000);await pic('freeride');await page.keyboard.up('w');
 assert.ok(await page.evaluate(()=>window.arcticDebug.p.dist>5),'and under way');
 await key('Escape');await visible('#dialog.pause');await click('menu');await visible('#home');
 assert.equal(errors.length,0);
 console.log('Passed offline menu, controls, free ski, pause, restart, race, results, replay ghost, record, snowboard, rocket, equipment, lift ride, race, snowmobile, sled, off-piste, avalanche escape and freeride line checks.');
}finally{
 console.log('Browser errors:',errors.length,errors.slice(0,2));await browser.close();
}
