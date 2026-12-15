// A picture of the rider model in each of its poses, for visual checks. Not part of `npm test`.
//   node tests/poses.mjs [name] [view=side|front|back|top] [only=<pose,pose>] [t=<seconds>]
// Writes .check/<name>.jpg. Uses CHROME_PATH and CHROME_ARGS like tests/browser.mjs.
import {chromium} from 'playwright-core';
import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [name='poses',...rest]=process.argv.slice(2);
const opt=Object.fromEntries(rest.map(a=>[a.slice(0,a.indexOf('=')),a.slice(a.indexOf('=')+1)]));
mkdirSync('.check',{recursive:true});
const entry=`
import * as T from 'three';
import {makeRider} from './src/rider.js';
import {makeSnowmobile,makeSled} from './src/machines.js';
const opt=${JSON.stringify(opt)};
const flat={height:()=>0,xy:(x,s)=>[x,s],bearing:()=>0};
const base={x:0,s:0,y:0,yaw:0,tuck:0,air:0,lean:0,brake:0,crash:0,spring:0,speed:20,time:+opt.t||1.3,down:0};
const chair={kind:'chair',seated:true,phase:'ride',look:0},tow=kind=>({kind,seated:false,phase:'ride',look:0});
const poses={
 stand:{},tuck:{tuck:1},carveL:{lean:-.8,carve:1},carveR:{lean:.8,carve:1},plant:{lean:.3,pop:1},brake:{brake:1},
 skateA:{speed:2.6,dist:.8},skateB:{speed:2.6,dist:2.5},air:{air:.6},bigAir:{air:2.6},
 backflip:{air:2.5,pitch:2.2,pitchRate:6},frontflip:{air:2.5,pitch:-3.4,pitchRate:-6},sideflip:{air:2.5,roll:2,rollRate:6},
 tumble:{down:.6,pitch:1.2,pitchRate:5,crash:2,wreck:{time:.4}},tumble2:{down:.8,roll:1.3,rollRate:4,crash:2,wreck:{time:.75}},
 onBack:{down:1,pitch:1.57,pitchRate:0,crash:1.5,wreck:{time:2}},onFront:{down:1,pitch:-1.57,pitchRate:0,crash:1.5,wreck:{time:2}},
 onSide:{down:1,roll:1.57,rollRate:0,crash:1.5,wreck:{time:2}},gettingUp:{down:.5,pitch:.78,pitchRate:-1,crash:.5,wreck:{time:3}},
 chair:{onLift:chair,air:3,tuck:.3},chairLook:{onLift:{...chair,look:.9},air:3,tuck:.3},tbar:{onLift:tow('tbar'),speed:2.9},platter:{onLift:tow('platter'),speed:2.9},
 board:{gear:'board',stance:0,edge:0},boardToe:{gear:'board',stance:0,lean:.8,edge:1},boardHeel:{gear:'board',stance:0,lean:-.8,edge:-1},
 boardSwitch:{gear:'board',stance:Math.PI,switch:true},boardGrab:{gear:'board',stance:0,air:2},boardFlip:{gear:'board',stance:0,air:2.5,pitch:2.4,pitchRate:6},
 boardDown:{gear:'board',stance:0,down:1,pitch:1.57,pitchRate:0,crash:1.5,wreck:{time:2}},boardChair:{gear:'board',stance:0,onLift:chair,air:3},
 safety:{air:2,grab:1,grabKind:{name:'Safety grab',hand:1,edge:1}},mute:{air:2,grab:1,grabKind:{name:'Mute grab',hand:1,edge:-1}},
 japan:{air:2,grab:1,grabKind:{name:'Japan grab',hand:-1,edge:-1}},noGrab:{air:2,grab:0},
 indy:{gear:'board',stance:0,air:2,grab:1,grabKind:{name:'Indy grab',hand:-1,edge:1}},boardMute:{gear:'board',stance:0,air:2,grab:1,grabKind:{name:'Mute grab',hand:1,edge:1}},
 melon:{gear:'board',stance:0,air:2,grab:1,grabKind:{name:'Melon grab',hand:1,edge:-1}},boardNoGrab:{gear:'board',stance:0,air:2,grab:0},
 rocket:{rocket:{burn:1,fuel:.5},tuck:.6},rocketIdle:{rocket:{burn:0,fuel:1}},ghost:{ghost:true,lean:.5},
 snowmobile:{vehicle:{kind:'snowmobile',steer:0,throttle:.5,brake:0,pitch:0,bank:0,travel:1,v:10}},
 snowmobileTurn:{lean:.6,vehicle:{kind:'snowmobile',steer:.8,throttle:1,brake:0,pitch:.1,bank:.1,travel:1.07,v:14}},
 sled:{vehicle:{kind:'sled',steer:0,throttle:0,brake:0,pitch:0,bank:0,travel:1,v:10}},
 sledTurn:{lean:.7,vehicle:{kind:'sled',steer:-.8,throttle:0,brake:1,pitch:-.1,bank:0,travel:1,v:10}},
 sledWalk:{vehicle:{kind:'sled',steer:0,throttle:0,brake:0,pitch:0,bank:0,travel:1.2,v:1,walking:true}},
 sledRocket:{rocket:{burn:1,fuel:.5},vehicle:{kind:'sled',steer:0,throttle:0,brake:0,pitch:0,bank:0,travel:1,v:20}},
 thrown:{down:.7,pitch:1,pitchRate:4,crash:2,wreck:{time:.5},vehicle:{kind:'snowmobile',steer:0,throttle:0,brake:0,pitch:0,bank:0,travel:1,v:0}}
};
const names=(opt.only?opt.only.split(','):Object.keys(poses));
const cols=Math.min(names.length,+opt.cols||8),rows=Math.ceil(names.length/cols),cell=2.6;
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
const W=+opt.w||1760,H=Math.round(W*rows/cols*(+opt.aspect||1.05));
renderer.setSize(W,H);document.body.style.margin=0;document.body.append(renderer.domElement);
renderer.setClearColor(0xb8d4ea);
const scene=new T.Scene();
scene.add(new T.HemisphereLight(0xbddaff,0x8097cb,1.9));
const sun=new T.DirectionalLight(0xffefd2,2.5);sun.position.set(-4,8,6);scene.add(sun);
const label=document.createElement('div');label.style.cssText='position:absolute;left:0;top:0;font:13px sans-serif;color:#123';document.body.append(label);
const view=opt.view||'side';
const camera=new T.OrthographicCamera(-cols*cell/2,cols*cell/2,rows*cell*1.05/2,-rows*cell*1.05/2,.1,200);
names.forEach((n,i)=>{
 const col=i%cols,row=Math.floor(i/cols),g=new T.Group();
 // Each rider stands in a cell of its own, turned so the camera sees the chosen side.
 g.position.set((col-(cols-1)/2)*cell,((rows-1)/2-row)*cell*1.05-.9,0);
 g.rotation.y={side:-Math.PI/2,front:Math.PI,back:0,top:0,quarter:-2.2}[view]??+view;
 if(view==='top')g.rotation.x=Math.PI/2;
 scene.add(g);
 const snow=new T.Mesh(new T.BoxGeometry(2.3,.02,2.3),new T.MeshLambertMaterial({color:0xf4f8ff}));snow.position.y=-.01;g.add(snow);
 const state={...base,...poses[n]},model=makeRider(g,!!state.ghost);
 if(state.vehicle){
  const machine=state.vehicle.kind==='sled'?makeSled():makeSnowmobile();
  g.add(machine.group);machine.set(state.vehicle,state.time,state.vehicle.kind==='sled'?state.lean||0:0);
  machine.group.rotation.set(state.vehicle.pitch,-state.yaw,-state.vehicle.bank-(state.lean||0)*.3,'YXZ');
 }
 if(state.onLift)state.y=.2;
 // The eased lift poses settle over a few frames.
 for(let k=0;k<60;k++)model.update(state,flat);
 const tag=document.createElement('div');tag.textContent=n;
 tag.style.cssText='position:absolute;left:'+(col*W/cols+6)+'px;top:'+(row*H/rows+4)+'px';label.append(tag);
});
camera.position.set(0,0,50);camera.lookAt(0,0,0);
renderer.render(scene,camera);
window.done=true;
`;
writeFileSync('.check/poses-entry.mjs',entry);
await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'js'},bundle:true,format:'iife',outfile:'.check/poses.js',logLevel:'error',
 loader:{'.bin':'binary','.png':'dataurl','.jpg':'dataurl','.json':'json'}});
writeFileSync('.check/poses.html','<!doctype html><meta charset=utf-8><body><script src="poses.js"></script>');
const chrome=process.env.CHROME_PATH,extra=(process.env.CHROME_ARGS||'').split(' ').filter(Boolean);
const browser=await chromium.launch({...(chrome?{executablePath:chrome}:{channel:'chrome'}),headless:true,args:['--enable-unsafe-swiftshader',...extra]});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:+opt.w||1760,height:900}});
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-600))});
 await page.goto(pathToFileURL(resolve('.check/poses.html')).href);
 await page.waitForFunction(()=>window.done,null,{timeout:30000}).catch(()=>{});
 await page.screenshot({path:'.check/'+name+'.jpg',quality:92,fullPage:true});
}finally{
 console.log('Browser errors:',errors.length,errors.slice(0,3));await browser.close();
}
