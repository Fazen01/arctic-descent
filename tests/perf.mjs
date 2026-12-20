// Measure how the built game runs, for before-and-after comparisons. Not part of `npm test`.
//   node tests/perf.mjs [key=value ...]
// Options: file=<local build, defaults to index.html> trail=<index> free=0|1 perf=0|1 climate=0..4
//          w=<px> h=<px> warm=<ms> time=<ms> keys=<codes held>
//          options=<JSON merged into the saved settings> at=<east>,<north>,<heading> (Free ski: start there)
//          run=<JS run once before measuring, with d (the debug handle) in scope, for experiments>
// Prints frames per second, the time three.js and the game's own code take per frame (with the
// worst frame and the number of frames where the game's code took over 8 ms), and the
// draw calls and triangles of one frame. Headless Chrome without a graphics card draws on the
// processor, so frames per second here say most about the cost of shading pixels; the
// per-frame times and counts hold on any machine.
import {chromium} from 'playwright-core';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const opt=Object.fromEntries(process.argv.slice(2).map(a=>[a.slice(0,a.indexOf('=')),a.slice(a.indexOf('=')+1)]));
const num=(k,d)=>opt[k]===undefined?d:Number(opt[k]);
const chrome=process.env.CHROME_PATH,extra=(process.env.CHROME_ARGS||'').split(' ').filter(Boolean);
const browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader',...extra]});
try{
 const page=await browser.newPage({viewport:{width:num('w',896),height:num('h',504)}});
 page.setDefaultTimeout(60000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(o=>{
  const set=(k,v)=>localStorage.setItem('arctic-2:'+k,JSON.stringify(v));
  set('options',{rideDefaults:true,sound:false,climate:o.climate,view:0,performance:!!o.perf,...o.extra});
  set('selected',o.trail);set('free',!!o.free);
 },{trail:num('trail',1),free:num('free',1),climate:num('climate',0),perf:num('perf',0),extra:opt.options?JSON.parse(opt.options):{}});
 await page.goto(pathToFileURL(resolve(opt.file||'index.html')).href+'#debug');
 await page.evaluate(()=>document.fonts.ready);
 const clicked=Date.now();
 await page.locator('button[data-action="start"]:visible').last().click();
 await page.waitForSelector('#overlay',{state:'hidden'});
 const ready=Date.now()-clicked;
 for(const k of (opt.keys||'ArrowUp').split(',').filter(Boolean))await page.keyboard.down(k);
 await page.waitForTimeout(num('warm',4000));
 const result=await page.evaluate(async({time,low,at,run})=>{
  const d=window.arcticDebug,{renderer,view}=d;
  if(at)d.c.place?.(d.p,at[0],at[1],at[2]||0,8);
  // The game drops to its low setting by itself when frames are slow. Hold the setting under test.
  const hold=()=>{if(renderer.shadowMap.enabled===low)view.quality(low)};
  hold();
  if(run)new Function('d',run)(d);
  const draw=view.draw,render=renderer.render.bind(renderer);
  let frames=0,drawTime=0,renderTime=0,calls=0,triangles=0,passes=0,inRender=0;
  const own=[];
  renderer.render=(scene,camera)=>{const t=performance.now();render(scene,camera);inRender+=performance.now()-t;renderTime+=performance.now()-t;calls+=renderer.info.render.calls;triangles+=renderer.info.render.triangles;passes++};
  view.draw=(...args)=>{if(!run)hold();const t=performance.now();inRender=0;draw(...args);const all=performance.now()-t;drawTime+=all;own.push(all-inRender);frames++};
  const started=performance.now();
  await new Promise(done=>setTimeout(done,time));
  const seconds=(performance.now()-started)/1000;
  view.draw=draw;renderer.render=render;
  const round=(v,n=2)=>Math.round(v*10**n)/10**n;
  return {fps:round(frames/seconds),frames,threeMs:round(renderTime/frames),gameMs:round((drawTime-renderTime)/frames),gameWorstMs:round(Math.max(...own)),gameSlowFrames:own.filter(v=>v>8).length,calls:Math.round(calls/frames),triangles:Math.round(triangles/frames),
   passes:round(passes/frames,1),geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,pixels:renderer.domElement.width+'x'+renderer.domElement.height,speed:round(d.p.speed*3.6,0)};
 },{time:num('time',12000),low:!!num('perf',0),at:opt.at?opt.at.split(',').map(Number):null,run:opt.run||''});
 // Check the rendering backend outside the timed section. Software and
 // hardware runs have very different bottlenecks and can't be compared.
 const backend=await page.evaluate(()=>{
   const gl=window.arcticDebug.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
   return gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
 });
 console.log(JSON.stringify({ready,...result,backend,errors:errors.length}));
}finally{await browser.close()}
