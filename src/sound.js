// Local, synthesised audio. Terrain, edging and speed drive two filtered noise bands.
export function audioEngine(settings){
 let ctx,out,wind,edge,windFilter,edgeFilter,lastBeat=-1;
 function layer(buffer,kind,q){
  const n=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  filter.type=kind;filter.Q.value=q;
  n.buffer=buffer;n.loop=true;n.connect(filter).connect(gain).connect(out);
  gain.gain.value=0;n.start(0,Math.random());return [gain.gain,filter.frequency];
 }
 function open(){
   if(!window.AudioContext)return;
   if(ctx){if(ctx.state==='suspended')ctx.resume();return}
   ctx=new AudioContext();out=ctx.createGain();out.gain.value=settings.sound?.52:0;out.connect(ctx.destination);
   const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),arr=noise.getChannelData(0);
   for(let i=0;i<arr.length;i++)arr[i]=Math.random()*2-1;
   [wind,windFilter]=layer(noise,'lowpass',1.8);
   [edge,edgeFilter]=layer(noise,'bandpass',1.05);
 }
 function tone(freq,duration,volume=.1,delay=0,end=freq,type='sine'){
   if(!ctx||!settings.sound)return;
   const o=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+delay;
   o.type=type;o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(end,t+duration);
   v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(volume,t+.012);
   v.gain.exponentialRampToValueAtTime(.0001,t+duration);
   o.connect(v).connect(out);o.start(t);o.stop(t+duration+.01);
 }
 function play(event,streak=0){
  if(!ctx)return;
  switch(event){
    case 'menu':tone(650,.12,.08,0,490);break;
    case 'start':tone(440,.36);tone(659,.36,.1,.11);break;
    case 'count':tone(554,.18,.18);break;
    case 'go':tone(1108,.65,.16);break;
    case 'gate':{
      const f=[659,740,831,987,1108][Math.min(4,Math.max(0,streak-1))];
      tone(f,.42,.12);tone(f*1.5,.4,.06,.065);break;
    }
    case 'miss':tone(246,.36,.15,0,123,'triangle');tone(160,.35,.08,.08,80);break;
    case 'land':tone(98,.25,.19,0,36);break;
    case 'jump':tone(197,.24,.046,0,462);break;
    case 'hit':tone(104,.48,.22,0,28,'triangle');break;
    case 'finish':[330,494,660,831,988,1320].forEach((f,i)=>tone(f,1.35,.116,i*.096));break;
  }
 }
 function update(p){
   if(!ctx)return;
   const now=ctx.currentTime;
   const s=p?p.speed/30:0;
   wind.setTargetAtTime(s*.4,now,.095);
   windFilter.setTargetAtTime(190+s*540+Math.sin(now*1.7)*31,now,.12);
   const amount=p&&!p.air?s*(.061+.14*Math.abs(p.lean)+.21*p.brake+.18*p.spring):0;
   edge.setTargetAtTime(amount,now,.055);edgeFilter.setTargetAtTime(1350+s*1650,now,.11);
   if(!settings.music||!p)return;
   const beat=Math.floor(p.time*2.8);
   if(lastBeat===beat)return;
   lastBeat=beat;
   const key=[220,165,196,146.83][Math.floor(beat/16)%4];
   if(beat%4===0)tone(key*.5,1.5,.083,0,key*.5,'triangle');
   let f=key*[1,1.5,2,3,2,1.5,2,2.25][beat%8];
   tone(f,1.15,.036);tone(f*2,.64,.016,.06);
 }
 return {open,play,update,mute(){if(ctx)out.gain.setTargetAtTime(settings.sound?.52:0,ctx.currentTime,.025)}};
}
