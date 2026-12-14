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
 const visible=selector=>page.waitForSelector(selector,{state:'visible'});
 const pic=name=>page.screenshot({path:'.check/'+name+'.jpg',quality:94});
 // A record from before the built jumps were removed must not survive the first load.
 await page.addInitScript(()=>{if(!localStorage.getItem('arctic-2:natural-terrain')){localStorage.setItem('arctic-2:pb-14','{"score":1,"raw":1,"gates":13}');localStorage.setItem('arctic-2:ghost-14','[[0,0,0,0,0,0,0]]')}});
 await page.goto(pathToFileURL(resolve('index.html')).href);
 assert.equal(await page.evaluate(()=>localStorage.getItem('arctic-2:pb-14')+'|'+localStorage.getItem('arctic-2:ghost-14')),'null|null');
 await page.evaluate(()=>document.fonts.ready);
 await click('help');await visible('#dialog.help');await key('Escape');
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
 await page.reload();await click('map');await visible('#mapArt');
 assert.match(await page.locator('.mapData').innerText(),/\d\d:\d\d\.\d\d/);
 assert.equal(errors.length,0);
 console.log('Passed offline menu, controls, free ski, pause, restart, race, results, replay ghost and record checks.');
}finally{
 console.log('Browser errors:',errors.length,errors.slice(0,2));await browser.close();
}
