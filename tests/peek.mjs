// Screenshots of the off-piste descents for visual checks. Not part of `npm test`.
//   node tests/peek.mjs [name] [index=0] [wait=2500,6000] [keys=ArrowUp] [w=1120] [h=630] [menu=1] [set=<JS with p,c,d>]
// Opens the Off-piste menu, starts descent <index> and saves .check/<name>-<n>.jpg.
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';

const [name='peek',...rest]=process.argv.slice(2);
const opt=Object.fromEntries(rest.map(a=>[a.slice(0,a.indexOf('=')),a.slice(a.indexOf('=')+1)]));
const num=(k,d)=>opt[k]===undefined?d:Number(opt[k]);
const chrome=process.env.CHROME_PATH,extra=(process.env.CHROME_ARGS||'').split(' ').filter(Boolean);
const browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader',...extra]});
mkdirSync('.check',{recursive:true});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:num('w',1120),height:num('h',630)}});
 page.setDefaultTimeout(60000);
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-600))});
 await page.addInitScript(o=>{
  const old=JSON.parse(localStorage.getItem('arctic-2:options')||'{}');
  localStorage.setItem('arctic-2:options',JSON.stringify({...old,sound:false,music:false,...o}));
 },opt.options?JSON.parse(opt.options):{});
 await page.goto(pathToFileURL(resolve('index.html')).href+'#debug');
 await page.evaluate(()=>document.fonts.ready);
 let n=0;
 const pic=()=>page.screenshot({path:'.check/'+name+'-'+(n++)+'.jpg',quality:90});
 if(opt.menu)await pic();
 await page.locator('button[data-action="offpiste"]:visible').click();
 await page.waitForSelector('#dialog.offpiste',{state:'visible'});
 if(opt.menu)await pic();
 await page.locator('#dialog.offpiste button[data-action="'+(opt.action||'descent')+'"]').nth(num('index',0)).click();
 await page.waitForSelector('#world canvas',{state:'visible'});
 await page.waitForSelector('#overlay',{state:'hidden'});
 await page.keyboard.press('Enter');
 const held=(opt.keys??'ArrowUp').split(',').filter(Boolean);
 for(const k of held)await page.keyboard.down(k);
 for(const w of (opt.wait||'2500,6000').split(',').map(Number)){
  await page.waitForTimeout(w);
  if(opt.set){await page.evaluate(code=>{const d=window.arcticDebug;new Function('p','c','d',code)(d.p,d.c,d)},opt.set);await page.waitForTimeout(num('settle',400))}
  await pic();
 }
 if(opt.eval)console.log(await page.evaluate(opt.eval));
}finally{
 console.log('Browser errors:',errors.length,errors.slice(0,3));await browser.close();
}
