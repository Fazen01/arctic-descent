// Take screenshots of the built game for visual checks. Not part of `npm test`.
//   node tests/look.mjs [name] [key=value ...]
// Options: trail=<index> free=0|1 climate=0..4 view=0..2 perf=0|1 wait=<ms,ms,...>
//          keys=<codes held down, comma separated> w=<px> h=<px> steer=1 (weave left and right)
//          options=<JSON merged into the saved settings, e.g. {"gear":"snowmobile"}> enter=0 (do not press Enter at the start)
//          set=<JS run before each screenshot with p (run state), c (course), d (debug handle) and
//               put(s,x) (move the rider there) in scope>
//          descent=<text> (start the off-piste descent or avalanche escape whose menu button holds that text)
//          aerial=<metres up>,<metres back> (look down on the rider instead of the game camera)
//          eval=<JS expression evaluated in the page at the end and printed>
// Screenshots go to .check/<name>-<n>.jpg. Uses CHROME_PATH and CHROME_ARGS like tests/browser.mjs.
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';

const [name='look',...rest]=process.argv.slice(2);
const opt=Object.fromEntries(rest.map(a=>[a.slice(0,a.indexOf('=')),a.slice(a.indexOf('=')+1)]));
const num=(k,d)=>opt[k]===undefined?d:Number(opt[k]);
const chrome=process.env.CHROME_PATH,extra=(process.env.CHROME_ARGS||'').split(' ').filter(Boolean);
const browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader',...extra]});
mkdirSync('.check',{recursive:true});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:num('w',1120),height:num('h',630)}});
 page.setDefaultTimeout(30000);
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-600))});
 await page.addInitScript(o=>{
  const set=(k,v)=>localStorage.setItem('arctic-2:'+k,JSON.stringify(v));
  const old=JSON.parse(localStorage.getItem('arctic-2:options')||'{}');
  set('options',{...old,sound:false,music:false,climate:o.climate,view:o.view,performance:!!o.perf,...o.extra});
  set('selected',o.trail);set('free',!!o.free);
 },{trail:num('trail',1),free:num('free',1),climate:num('climate',0),view:num('view',0),perf:num('perf',0),extra:opt.options?JSON.parse(opt.options):{}});
 await page.goto(pathToFileURL(resolve('index.html')).href+'#debug');
 await page.evaluate(()=>document.fonts.ready);
 const clicked=Date.now();
 if(opt.descent){
  // descent=<text> starts the off-piste descent or avalanche escape whose button holds that text.
  await page.locator('button[data-action="offpiste"]:visible').last().click();
  await page.waitForSelector('#dialog.offpiste',{state:'visible'});
  // The menu has two lists (freeride lines, avalanche escapes): look in each in turn.
  const wanted=()=>page.locator('button[data-action="descent"]').filter({hasText:opt.descent});
  for(const tab of await page.locator('#dialog.offpiste [data-tab]').all()){
   if(await wanted().count())break;
   await tab.click();
  }
  console.log((await page.locator('button[data-action="descent"]').allInnerTexts()).map(t=>t.replace(/\s+/g,' ')).join(' | '));
  await wanted().first().click();
 }else await page.locator('button[data-action="start"]:visible').last().click();
 await page.waitForSelector('#world canvas',{state:'visible'});
 await page.waitForSelector('#overlay',{state:'hidden'});
 console.log('Slope ready after',Date.now()-clicked,'ms');
 if(opt.enter!=='0')await page.keyboard.press('Enter');
 const held=(opt.keys||'ArrowUp').split(',').filter(Boolean);
 for(const k of held)await page.keyboard.down(k);
 const waits=(opt.wait||'2500,6000').split(',').map(Number);
 let n=0,total=0;
 for(const w of waits){
  if(opt.steer){
   for(let t=0;t<w;t+=700){
    const k=(Math.floor((total+t)/700)%2)?'ArrowLeft':'ArrowRight';
    await page.keyboard.down(k);await page.waitForTimeout(Math.min(700,w-t));await page.keyboard.up(k);
   }
  }else await page.waitForTimeout(w);
  total+=w;
  if(opt.aerial)await page.evaluate(([up,back])=>{
    // Look down on the rider from behind: aerial=<metres up>,<metres back>
    const d=window.arcticDebug;
    d.view.onCamera=camera=>{
     const {p,c}=d,[e,n]=c.xy(p.x,p.s),a=c.bearing(p.s);
     camera.position.set(e-Math.sin(a)*back,p.y+up,-n+Math.cos(a)*back);camera.lookAt(e+Math.sin(a)*back*.4,p.y,-n-Math.cos(a)*back*.4);
     camera.fov=58;camera.updateProjectionMatrix();
    };
   },opt.aerial.split(',').map(Number));
  if(opt.set){await page.evaluate(code=>{
    const d=window.arcticDebug,{p,c}=d;
    // put(s,x) moves the rider onto the snow at that place without a false take-off.
    const put=(s,x=0)=>{p.s=s;p.x=x;p.y=p.ground=c.height(x,s);p.lift=p.air=0;p.vy=-13;p.yaw=0};
    new Function('p','c','d','put',code)(p,c,d,put);
   },opt.set);await page.waitForTimeout(num('settle',400))}
  if(opt.press)for(const k of opt.press.split(','))await page.keyboard.press(k);
  await page.screenshot({path:'.check/'+name+'-'+(n++)+'.jpg',quality:90});
 }
 if(opt.eval)console.log(await page.evaluate(opt.eval));
}finally{
 console.log('Browser errors:',errors.length,errors.slice(0,3));await browser.close();
}
