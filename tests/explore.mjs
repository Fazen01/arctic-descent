// Play through the continuous ski / lift / ski loop in the offline build.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';

mkdirSync('.check',{recursive:true});
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
 headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1200,height:675}});
 page.setDefaultTimeout(45000);
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-800))});
 const click=(action,idx='')=>page.locator('button[data-action="'+action+'"]'+idx+':visible').last().click();
 const key=k=>page.keyboard.press(k);
 const ready=()=>page.waitForSelector('#overlay',{state:'hidden'});
 const snap=async name=>{await page.waitForTimeout(300);await page.screenshot({path:'.check/explore-'+name+'.jpg',quality:94})};
 await page.goto(pathToFileURL(resolve(process.argv[2]||'index.html')).href+'#debug');
 await page.evaluate(()=>document.fonts.ready);
 await snap('home');await click('explore');await snap('map');
 assert.equal(await page.locator('.stations button').count(),6);
 assert.match(await page.locator('#pinHeight').innerText(),/1050/);
 await page.setViewportSize({width:390,height:844});await snap('mobile');
 await page.setViewportSize({width:1200,height:675});
 await click('zoom');await snap('full');await click('zoom');
 const map=await page.locator('#travelMap').boundingBox();
 await page.mouse.click(map.x+(1249+2130)/3800*map.width,map.y+(1190-26)/3300*map.height);
 assert.match(await page.locator('#pinHeight').innerText(),/Katterj/i);
 await click('preset','[data-index="0"]');
 assert.match(await page.locator('#pinHeight').innerText(),/1050/);
 await click('travelPin');await ready();await key('Enter');
 await page.waitForFunction(()=>window.arcticDebug.p.time>.3);
 await snap('top');
 assert.ok(await page.evaluate(()=>{const {p}=window.arcticDebug;return p.exploring&&!p.escape&&!p.slide&&p.y>1030}));
 await key('t');await page.waitForSelector('#travelMap');await key('Escape');await ready();
 await key('t');await page.waitForSelector('#travelMap');
 const box=await page.locator('#travelMap').boundingBox();
 // Open ground near the lower Katterjåkk station.
 await page.mouse.click(box.x+(1168+2130)/3800*box.width,box.y+(1190+15)/3300*box.height);
 await click('travelPin');await ready();await key('Enter');
 await page.waitForFunction(()=>window.arcticDebug.p.time>.2);
 // Simulate arriving in the queue from the selected drop point.
 await page.evaluate(()=>{const {p,c}=window.arcticDebug;c.place(p,1222,36,0,1)});
 await page.waitForSelector('#boardHere');
 assert.match(await page.locator('#boardHere').innerText(),/Katterj/i);
 await snap('board');await key('Enter');await ready();
 assert.ok(await page.evaluate(()=>!window.arcticDebug.p.onLift),'Enter cannot summon a lift');
 await page.evaluate(()=>{
   const {p,c}=window.arcticDebug;
   window.beforeLift={p,c};
   c.place(p,1254,34,-2.61,2); // Approach Katterjåkkliften from the side.
 });
 await page.waitForFunction(()=>window.arcticDebug.p.onLift?.phase==='approach');
 await snap('approach');
 await page.waitForFunction(()=>window.arcticDebug.p.onLift?.phase==='ride',null,{timeout:90000});
 await snap('tow');await key('Space');
 await page.waitForFunction(()=>!window.arcticDebug.p.onLift,null,{timeout:90000});
 assert.ok(await page.evaluate(()=>{const {p,c}=window.arcticDebug;
   return p===window.beforeLift.p&&c===window.beforeLift.c&&p.exploring&&!p.escape&&p.y>630&&document.querySelector('#overlay').hidden}));
 await key('t');await click('travelLift','[data-index="1"]');await ready();
 await page.waitForFunction(()=>!!window.arcticDebug.p.onLift);
 assert.match(await page.locator('#trailHud').innerText(),/Nordalsliften/i);
 await key('Space');
 await page.waitForFunction(()=>window.arcticDebug.p.exploring&&!window.arcticDebug.p.onLift,null,{timeout:90000});
 await key('Escape');await click('menu');await click('offpiste');
 await page.locator('#dialog.offpiste [data-action="descent"]').first().click();await ready();
 assert.ok(await page.evaluate(()=>{const {p,c}=window.arcticDebug;return c.descent.kind==='summit'&&p.exploring&&!p.escape&&!p.slide}));
 await key('t');await click('keepSkiing');await ready();
 await page.waitForFunction(()=>window.arcticDebug.p.exploring&&!window.arcticDebug.p.slide);
 await key('Enter');
 await page.waitForFunction(()=>window.arcticDebug.p.time>.15);
 await page.evaluate(()=>{const {p,c}=window.arcticDebug;c.place(p,120,-782,0,1)});
 await page.waitForSelector('#boardHere');
 await key('Enter');await ready();
 assert.equal(await page.locator('#dialog.localLifts').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Passed Explore map, two lift connections, Nordals summit and continuous skiing checks.');
}finally{
 await browser.close();if(errors.length)console.log(errors);
}
