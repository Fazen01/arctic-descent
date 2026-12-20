// Exercise a real single pointer in Chrome's phone emulation.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
mkdirSync('.check',{recursive:true});
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
 headless:true,args:['--enable-unsafe-swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const session=await page.context().newCDPSession(page);
 const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y,id:1}]});
 const tap=selector=>page.locator(selector).first().tap();
 const shot=name=>page.screenshot({path:'.check/phone-'+name+'.jpg',quality:90});
 const box=selector=>page.locator(selector).boundingBox();
 const visible=selector=>page.locator(selector).isVisible();
 const grab='#touch [data-key=KeyG]',spin='#touch [data-key=KeyX]',jump='#touch [data-key=Space]';
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-350))});
 await page.goto(pathToFileURL(resolve(process.argv[2]||'index.html')).href+'#debug');
 await page.evaluate(()=>document.fonts.ready);
 for(const [width,height] of [[320,568],[667,375],[844,390],[390,844]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(170);
   const layout=await page.evaluate(()=>['header','.mainTitle','#menu','.dock'].map(s=>{
     const {top,bottom,left,right}=document.querySelector(s).getBoundingClientRect();return {top,bottom,left,right};
   }));
   if(height<600)await shot('home-'+width);
   const [header,title,menu,dock]=layout;
   assert.ok(menu.bottom<=dock.top+1&&dock.bottom<=height+1&&menu.top>header.bottom&&menu.top>title.top,JSON.stringify(layout));
 }
 await tap('#menu [data-action=start]');await page.waitForFunction(()=>window.arcticDebug?.p?.time>.2);
 assert.equal(await page.evaluate(()=>arcticDebug.p.mode),'realistic');
 assert.equal(await page.evaluate(()=>arcticDebug.c.trail.name),'Smygarn');
 assert.ok(await visible('#pad'));assert.ok(!await visible(spin)&&!await visible(grab));
 for(const [width,height] of [[640,320],[844,390],[390,844]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(180);
   assert.ok((await box('#pad')).x>width/2);
   assert.ok((await box('.radar')).x<width/4&&(await box('#speed')).x<width/4);
   if(width>height)await shot('landscape-'+width);
 }
 await shot('play');
 const pad=await box('#pad'),x=pad.x+pad.width/2,y=pad.y+pad.height/2;
 await touch('Start',x,y);
 await page.waitForTimeout(700);
 assert.ok(await page.evaluate(()=>{
   const label=document.querySelector('#pad span')||document.getElementById('pad');
   return !String(getSelection())&&getComputedStyle(label).userSelect==='none'&&
     ['contextmenu','selectstart'].every(name=>!label.dispatchEvent(new Event(name,{cancelable:true,bubbles:true})));
 }));
 await touch('Move',x+47,y-41);await page.waitForFunction(()=>arcticDebug.p.turn>.42&&arcticDebug.p.tuck>.38);
 await touch('Move',x-46,y+48);await page.waitForFunction(()=>arcticDebug.p.turn<-.4&&arcticDebug.p.brake>.38);
 await touch('End');await page.waitForFunction(()=>Math.abs(arcticDebug.p.turn)<.04&&arcticDebug.p.brake<.05);
 await tap(jump);
 await page.waitForFunction(()=>arcticDebug.p.air>.12);
 assert.ok(await visible(grab)&&await visible(spin));
 await shot('air');
 await page.waitForFunction(()=>arcticDebug.p.air===0&&!document.querySelector('#touch [data-key=KeyG]').getClientRects().length);
 assert.ok(!await visible(spin));
 const j=await box(jump),jx=j.x+j.width/2,jy=j.y+j.height/2;
 await touch('Start',jx,jy);
 await touch('Move',jx,jy-37);
 await page.waitForFunction(()=>arcticDebug.p.pitch<-.45);
 await touch('End');
 await page.waitForFunction(()=>arcticDebug.p.air===0);
 assert.ok(!await visible(grab)&&!await visible(spin));
 if(await page.evaluate(()=>document.fullscreenEnabled)){
   await tap('#rideScreen');await page.waitForFunction(()=>!!document.fullscreenElement);
   await tap('#rideScreen');await page.waitForFunction(()=>!document.fullscreenElement);
 }
 await tap('.hudtop [data-action=pause]');await tap('#dialog [data-action=settings]');
 await tap('#dialog [data-key=hand]');await tap('#dialog [data-action=back]:not(.close)');await tap('#dialog [data-action=resume]');
 assert.ok((await box('#pad')).x<50);
 await page.setViewportSize({width:844,height:390});await page.waitForTimeout(300);
 await shot('left');
 await tap('.hudtop [data-action=pause]');await tap('#dialog [data-action=menu]');
 await tap('#gear');await tap('#dialog [data-value=board]');await tap('#dialog [data-value=fun]');
 await page.keyboard.press('Escape');
 await tap('#menu [data-action=start]');await page.waitForFunction(()=>arcticDebug.p.gear==='board'&&arcticDebug.p.time>.22);
 assert.equal(await page.evaluate(()=>arcticDebug.p.mode),'fun');
 assert.ok(!await visible(grab)&&await visible(spin));assert.equal(await page.locator(spin).textContent(),'Switch');
 await shot('board');
 await tap(jump);await page.waitForFunction(()=>arcticDebug.p.air>.12);
 assert.equal(await page.locator(spin).textContent(),'Spin');
 await page.waitForFunction(()=>arcticDebug.p.air===0);
 assert.equal(await page.locator(spin).textContent(),'Switch');
 await tap('.hudtop [data-action=pause]');await tap('#dialog [data-action=settings]');
 await tap('#dialog [data-key=hand]');await tap('#dialog [data-key=hand]');
 await tap('#dialog [data-action=back]:not(.close)');await tap('#dialog [data-action=menu]');
 await tap('#gear');await tap('#dialog [data-key=rocket][data-value=on]');
 await page.keyboard.press('Escape');
 await tap('#menu [data-action=start]');await page.waitForFunction(()=>arcticDebug.p.rocket&&arcticDebug.p.time>.22);
 await tap('#touch [data-key=ShiftLeft]');
 await page.waitForFunction(()=>arcticDebug.p.rocket.on);
 await page.waitForFunction(()=>arcticDebug.p.rocket.used>.6&&!arcticDebug.p.rocket.on);
 assert.ok((await box('#pad')).x>422&&(await box('.radar')).x<100);
 const radar=await box('.radar');
 assert.ok(radar.y+radar.height<(await box('#speed')).y);
 await shot('boost');
 // A tap latches fast-forward after the finger is released. Each new ride
 // starts at normal speed, even when skipping off a fast lift.
 const fast='#touch [role=switch]';
 for(const index of [4,0]){
   await tap('#travelButton');await tap('[data-action=travelLift][data-index="'+index+'"]');
   await page.waitForFunction(()=>!!arcticDebug.p.onLift);
   assert.ok(await visible(fast));
   assert.equal(await page.locator(fast).getAttribute('aria-checked'),'false');
   assert.equal(await page.locator(jump).textContent(),'Skip');
   await tap(fast);
   await page.waitForFunction(()=>document.querySelector('#gates').textContent.includes('Fast-forward'));
   assert.equal(await page.locator(fast).getAttribute('aria-checked'),'true');
   if(index===4){
     await shot('lift-fast');
     await tap('.hudtop [data-action=pause]');await tap('#dialog [data-action=resume]');
     assert.equal(await page.locator(fast).getAttribute('aria-checked'),'true');
     await tap(fast);
     await page.waitForFunction(()=>document.querySelector('#gates').textContent.includes('Top'));
     assert.equal(await page.locator(fast).getAttribute('aria-checked'),'false');
     await tap(fast);
   }
   await tap(jump);
   await page.waitForFunction(()=>!arcticDebug.p.onLift);
   assert.ok(!await visible(fast));
   assert.equal(await page.locator('#pushLabel').textContent(),'Tuck');
 }
 assert.deepEqual(errors,[]);
 console.log('Passed portrait, landscape, touch steering, simultaneous speed control, jump, air buttons, fullscreen, left hand, snowboard and lift switch checks.');
}finally{
 if(errors.length)console.error(errors);
 await browser.close();
}
