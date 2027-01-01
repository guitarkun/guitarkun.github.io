'use strict';
const canvas=document.querySelector('canvas'),still=document.querySelector('#still');
const stage=document.querySelector('#stage'),shade=document.querySelector('#shade');
const play=document.querySelector('#play'),sound=document.querySelector('#sound');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tall=matchMedia('(max-aspect-ratio:4/5)');
let draw=null,tx=0,ty=0,x=0,y=0,time=0,prev=0,hit=-10;
const pick=document.querySelector('#pick'),cut=document.querySelector('#cut'),single=document.querySelector('#single');
const instruments=new Map([[cut,'cut'],[pick,'strum'],[single,'single']]);

// Use the signed arc of the same gesture for both the 3D pose and the
// speaker, including vertical and diagonal flicks and their inertial tail.
function attachRotary(ctx,input,output,direct){
  let axisX=0,axisY=0,angle=0,engine;
  input.channelCount=2;
  input.channelCountMode='explicit';
  function move(dx,dy){
    const arc=Math.hypot(dx,dy);
    if(!arc)return;
    const along=axisX*dx+axisY*dy;
    const basis=Math.abs(along)>.3*arc?along:(Math.abs(dx)>=Math.abs(dy)?dx:dy);
    const signed=basis<0?-arc:arc;
    axisX=dx/signed;axisY=dy/signed;
    angle+=signed;
  }
  function update(){
    if(!angle||!engine)return;
    engine.turn(angle);
    angle=0;
  }
  function reset(){
    axisX=axisY=angle=0;
    engine?.reset();
  }
  async function install(){
    if(ctx.audioWorklet&&typeof AudioWorkletNode==='function'){
      let node;
      try{
        // The home bundle carries this small processor so the first gesture
        // does not wait on a new network request.
        const fallback='rotary.js?v=motion1';
        const url=typeof rotaryModule==='string'?URL.createObjectURL(new Blob([rotaryModule],{type:'text/javascript'})):null;
        try{await ctx.audioWorklet.addModule(url||fallback)}
        catch(err){if(!url)throw err;await ctx.audioWorklet.addModule(fallback)}
        finally{if(url)URL.revokeObjectURL(url)}
        node=new AudioWorkletNode(ctx,'guitarkun-cabinet',{
          numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],
          channelCount:2,channelCountMode:'explicit',processorOptions:{direct}
        });
        node.onprocessorerror=()=>{
          node.onprocessorerror=null;
          input.disconnect(node);node.disconnect();
          engine=basicRotary(ctx,input,output);
        };
        input.connect(node).connect(output);
        engine={turn:delta=>node.port.postMessage(delta),reset:()=>node.port.postMessage('reset')};
        return;
      }catch(err){
        if(node){input.disconnect();node.disconnect()}
        console.warn('Using the basic rotary effect',err);
      }
    }
    engine=basicRotary(ctx,input,output);
  }
  return {move,update,reset,ready:install()};
}

// Preserve sound and motion on browsers without AudioWorklet support.
function basicRotary(ctx,input,output){
  const path=ctx.createDelay(.01),tone=ctx.createBiquadFilter();
  const level=ctx.createGain(),position=ctx.createStereoPanner();
  const center=Math.round(ctx.sampleRate*.0012)/ctx.sampleRate;
  path.delayTime.value=center;
  tone.type='highshelf';
  tone.frequency.value=1450;
  tone.gain.value=0;
  input.connect(path).connect(tone).connect(level).connect(position).connect(output);

  let phase=0,last=-Infinity,travel=0,rate=0;
  function turn(delta){
    phase=(phase+delta)%(Math.PI*2);
    travel+=Math.abs(delta);
    const now=ctx.currentTime;
    if(now===last)return;
    const elapsed=now-last;
    const dt=elapsed>.15?1/60:Math.max(1/240,elapsed);
    const speed=Math.min(25,travel/dt);
    rate=elapsed>.15?speed:rate+(speed-rate)*(1-Math.exp(-dt/.038));
    const depth=Math.min(1,Math.sqrt(rate/7));
    last=now;travel=0;
    const side=depth*Math.sin(phase),front=depth*Math.cos(phase);
    function steer(param,target,rest){
      param.cancelScheduledValues(now);
      param.setTargetAtTime(target,now,.018);
      // Schedule the return on the audio clock, even if rendering is paused.
      param.setTargetAtTime(rest,now+.055,.065);
    }
    steer(position.pan,.77*side,0);
    steer(path.delayTime,center-.00085*front,center);
    steer(tone.gain,3.6*front,0);
    steer(level.gain,1-.14*(depth-front),1);
  }
  function reset(){
    travel=phase=rate=0;last=-Infinity;
    for(const [param,value] of [[position.pan,0],[path.delayTime,center],[tone.gain,0],[level.gain,1]]){
      param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(value,ctx.currentTime,.012);
    }
  }
  return {turn,reset};
}

// A short stereo street response. Stagger the first reflections from either
// side of the crossing, then build a diffuse tail with a softer top end.
function streetResponse(ctx){
  const sr=ctx.sampleRate,ir=ctx.createBuffer(2,Math.ceil(sr*1.12),sr);
  let seed=52;
  const decay=Math.exp(-6.9/sr),damping=1-Math.exp(-2*Math.PI*2600/sr);
  for(let ch=0;ch<2;ch++){
    const data=ir.getChannelData(ch);
    let env=1,noise=0,energy=0;
    for(let i=Math.round(.038*sr);i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      noise+=damping*(seed/2147483648-1-noise);
      data[i]=noise*env*Math.min(1,(i/sr-.038)/.035);
      energy+=env*env/3;
      env*=decay;
    }
    const gain=.96/Math.sqrt(energy);
    for(let i=0;i<data.length;i++)data[i]*=gain;
    const arrivals=ch?[.024,.031,.047,.068]:[.019,.036,.052,.061];
    arrivals.forEach((t,i)=>data[Math.round(t*sr)]+=[.34,-.23,.2,.14][i]);
  }
  return ir;
}

// Direct sound and reflections share the same depth for notes and knocks.
// Keep the return outside the moving gain so the tail fades in place.
function attachStreet(ctx,input,output){
  const air=ctx.createBiquadFilter(),direct=ctx.createGain(),send=ctx.createGain();
  air.type='highshelf';air.frequency.value=1800;air.gain.value=0;
  direct.gain.value=1;send.gain.value=0;
  const sourcePan=ctx.createStereoPanner(),roomPan=ctx.createStereoPanner();
  input.connect(air).connect(direct).connect(sourcePan).connect(output);
  let room;
  function openRoom(){
    if(room||!ctx.createConvolver)return;
    const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter();
    low.type='lowpass';low.frequency.value=4600;low.Q.value=-3;
    high.type='highpass';high.frequency.value=115;high.Q.value=-3;
    room=ctx.createConvolver();
    room.normalize=false;
    room.buffer=streetResponse(ctx);
    input.connect(send).connect(roomPan).connect(high).connect(low).connect(room).connect(output);
  }
  function position(scale,side,t){
    const far=1-scale;
    // Lift distant sounds equally on both paths to preserve the room balance.
    const lift=1+1.5*far*far;
    direct.gain.setTargetAtTime(lift*scale**.85,t,.018);
    air.gain.setTargetAtTime(-13*far,t,.018);
    send.gain.setTargetAtTime(lift*.485*far**1.3*scale**.20,t,.018);
    // The direct sound follows the projected image. Aim the reverb input
    // more gently, leaving reflections already in flight where they started.
    const pan=.8*Math.max(-1,Math.min(1,side));
    sourcePan.pan.setTargetAtTime(pan,t,.012);
    roomPan.pan.setTargetAtTime(pan*.35,t,.012);
  }
  // Follow the throw on the audio clock even when the screen skips frames.
  return (f,advance=0)=>{
    if(f)openRoom();
    const now=ctx.currentTime;
    for(const p of [direct.gain,air.gain,send.gain,sourcePan.pan,roomPan.pan])p.cancelScheduledValues(now);
    if(!f)return position(1,0,now);
    // Use the same projection as the renderer. A centered vertical throw
    // stays centered, including the small portrait framing offset.
    const side=s=>s.pan??s.x*s.scale/f.vanX;
    if(f.phase==='held')return position(f.scale,side(f),now);
    const start=now+(f.started-performance.now()-advance)*.001;
    const endpoint=f.fragile&&f.hits[0];
    const path=endpoint?f.path.slice(0,Math.max(1,Math.round(endpoint.age*ticks))):f.path,last=path[path.length-1];
    const back=start+path.length/ticks+restTime;
    const index=Math.max(0,Math.round((now-start)*ticks)-1);
    const first=path[index]||f;
    position(first.scale,side(first),now);
    for(let i=index+2;i<path.length;i+=2)position(path[i].scale,side(path[i]),start+path[i].age);
    if(index<path.length)position(last.scale,side(last),start+path.length/ticks);
    if(endpoint||(f.world&&!f.world.done))return;
    const steps=Math.ceil(riseTime*ticks/3);
    for(let i=1;i<=steps;i++){
      const t=back+riseTime*i/steps;
      const p=smooth(i/steps);
      if(t>now)position(last.scale+(1-last.scale)*p,side(last)*(1-p),t);
    }
  };
}

// A playing buffer never has to be restarted to follow the model. In the
// resting state the dry path remains BufferSource -> Gain -> destination.
const echoSeconds=.290;
function motionRouter(ctx,street){
  const echoSend=ctx.createGain();
  echoSend.gain.value=.13;
  let echoReturn;
  const direct=ctx.destination, moving=new Set();
  let away=false,spinning=false,spinUntil=0,rotor,input,rotorOutput,rotorOut,installed=false;
  let cleanup;
  const cross=.012;
  function link(source,dest,level=1,tap=null){
    const gains=new Map();
    let current=dest;
    function send(target,value){
      const gate=ctx.createGain();
      gate.gain.value=value;
      source.connect(gate).connect(target);
      if(tap)gate.connect(tap);
      gains.set(target,gate);
      return gate;
    }
    send(dest,level);
    function release(target,gate){
      if(gains.get(target)!==gate)return;
      source.disconnect(gate);gate.disconnect();gains.delete(target);
    }
    function change(target,now){
      if(current===target)return;
      const old=current,prev=gains.get(old);
      const next=gains.get(target)||send(target,0);
      ramp(prev.gain,0,now,cross);
      ramp(next.gain,level,now,cross);
      current=target;
      // A turn can reverse or a second throw can start inside a fade.
      clearTimeout(prev.cleanup);
      clearTimeout(next.cleanup);
      prev.cleanup=setTimeout(()=>{
        if(current!==old)release(old,prev);
      },60);
    }
    function stop(t,fade){
      for(const gate of gains.values())ramp(gate.gain,0,t,fade);
    }
    function dispose(){
      for(const [target,gate] of gains){
        clearTimeout(gate.cleanup);release(target,gate);
      }
    }
    return {change,stop,dispose};
  }
  function ramp(param,value,t,fade){
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);
    else{
      const from=param.value;
      param.cancelScheduledValues(t);param.setValueAtTime(from,t);
    }
    param.linearRampToValueAtTime(value,t+fade);
  }
  const output=()=>away?street:direct;
  const path=()=>spinning?input:output();
  function refresh(){
    const now=ctx.currentTime;
    rotorOut?.change(output(),now);
    for(const wire of moving)wire.change(path(),now);
  }
  // One shared parallel repeat. Only the guitar gates feed it. The return
  // follows the current pose without feeding back or delaying the dry signal.
  function enableEcho(){
    if(echoReturn)return;
    const delay=ctx.createDelay(),tone=ctx.createBiquadFilter();
    delay.delayTime.value=echoSeconds;
    tone.type='lowpass';tone.frequency.value=4200;
    echoSend.connect(delay).connect(tone);
    echoReturn=link(tone,path());
    moving.add(echoReturn);
  }
  function plug(source,level){
    if(spinning&&ctx.currentTime>=spinUntil)update();
    const wire=link(source,path(),level,echoSend);
    moving.add(wire);
    return {
      stop(t,fade){moving.delete(wire);wire.stop(t,fade)},
      dispose(){moving.delete(wire);wire.dispose()}
    };
  }
  function distance(value){
    if(away===value)return;
    away=value;refresh();
  }
  function turn(dx,dy){
    if(!dx&&!dy)return;
    spinUntil=ctx.currentTime+.080;
    if(!rotor){
      // No worklet registration or initialisation on a normal strum.
      input=ctx.createGain();
      rotorOutput=ctx.createGain();
      rotor=attachRotary(ctx,input,rotorOutput,true);
      rotor.ready.then(()=>{
        installed=true;
        if(ctx.currentTime<spinUntil)update();
        else rotor.reset();
      });
    }
    rotor.move(dx,dy);
  }
  function update(){
    if(!installed)return;
    const turning=ctx.currentTime<spinUntil;
    if(turning!==spinning){
      clearTimeout(cleanup);
      if(turning)rotorOut??=link(rotorOutput,output());
      spinning=turning;refresh();
      if(!turning)cleanup=setTimeout(disengage,32);
    }
    if(turning)rotor.update();
  }
  function disengage(){
    rotorOut?.dispose();rotorOut=null;
    rotor?.reset();
  }
  function reset(){
    // Drop buffered repeats on mute or page hide, including quick re-enables.
    if(echoReturn){
      const tail=echoReturn;
      echoSend.disconnect();
      moving.delete(tail);
      tail.stop(ctx.currentTime,.005);
      setTimeout(tail.dispose,30);
      echoReturn=null;
    }
    clearTimeout(cleanup);
    spinUntil=0;disengage();
    if(spinning||away){spinning=away=false;refresh()}
  }
  return {plug,distance,turn,update,reset,enableEcho};
}

// Adapted from Fret Atlas, Strat neck + middle. EGFxSet © 2022 Hegel Pedroza,
// Gerardo Meza and Iran R. Roman. https://doi.org/10.5281/zenodo.7044411
// CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Trimmed, level matched and tuned FLACs. Neighbouring frets are transposed at playback.
const pluck=(()=>{
  let ctx,bus,master,ready,bank,motion,active=true,live=false,generation=0;
  let fastTouch=false;
  let clips,clipTask,packTask,failedPack=false;
  let ringingUntil=0;
  const voices=new Map(),takes=new Map();
  const load=(priority='high')=>fetch('strat.json',{priority}).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.json()});
  let raw,postAmp,primedAt,pendingTap,guitarLevel;
  // Packed FLACs keep the same PCM and remove the base64 conversion.
  async function liveTakes(){
    const response=await fetch('strat-live.bin',{priority:'high'});
    if(!response.ok)throw Error('Live samples unavailable');
    const data=await response.arrayBuffer(),view=new DataView(data),takes=[];
    for(let p=0;p<data.byteLength;){
      const root=view.getUint8(p),wire=view.getUint8(p+1),size=view.getUint32(p+2);
      p+=6;
      if(!size||p+size>data.byteLength)throw Error('Incomplete take');
      takes.push({root,wire,bytes:data.slice(p,p+size)});
      p+=size;
    }
    if(takes.length!==11)throw Error('Incomplete bank');
    return takes;
  }
  // Show actual completed jobs, not an animation timed to a guessed load speed.
  const indicator=document.querySelector('#audio-load'),meter=indicator.querySelector('progress');
  const work=new Set();
  let jobs=0;
  function progress(){
    indicator.hidden=!active||work.size===0;
    meter.max=jobs+1;
    meter.value=jobs+1-work.size;
  }
  function track(task){
    if(work.has(task))return task;
    if(!work.size)jobs=0;
    jobs++;work.add(task);progress();
    const done=()=>{work.delete(task);progress()};
    task.then(done,done);
    return task;
  }
  function preloadAudio(){
    // Decode PCM off the live output graph where supported. Leave the actual
    // playback context and silent amp warm-up for the first user gesture.
    let offline;
    try{if(window.OfflineAudioContext)offline=new window.OfflineAudioContext(2,1,48000)}catch{}
    if(ToneRig.preset()){
      track(offline?prepareClips(offline):pack());
      track(offline?prepareBand(offline):preloadBand());
      return;
    }
    raw=track(liveTakes()).catch(()=>null);
    track(preloadBand());
    for(const task of ToneRig.preload?.()||[])track(task);
    if(offline){
      warmScrapes(offline);
      track(prepareBank(offline));
      track(prepareBand(offline));
    }
  }
  window.addEventListener('load',()=>{if(active)preloadImpact()},{once:true});
  // 8 bars at 120 BPM (16 s), with the backbeat on 2 and 4. Chords advance even through rests.
  // Four sounding strings per voicing, ordered from low to high.
  // x8688x, 6x654x, 3x333x, x3232x, x6878x, x7868x
  const fm9=[53,56,63,67],abBb=[46,56,60,63],gm7=[43,53,58,62];
  const c7b9=[48,52,58,61],ebMaj7=[51,58,62,67],eDim7=[52,58,61,67];
  const bars=[fm9,abBb,gm7,c7b9,fm9,abBb,ebMaj7,eDim7];
  const beat=60/120,bar=4*beat,period=bar*bars.length;
  const variants=[...new Set(bars)];
  const useClips=()=>!failedPack&&ToneRig.preset();
  function pack(){
    return packTask??=fetch('ab-hits.bin?v=1',{priority:'high'}).then(res=>{
      if(!res.ok)throw Error('Guitar pack unavailable');
      return res.arrayBuffer();
    }).catch(err=>{packTask=null;throw err});
  }
  async function decodeClips(context){
    const bytes=await pack(),v=new DataView(bytes),queue=[],next=new Map();
    for(let p=0;p<bytes.byteLength;){
      const len=v.getUint8(p++);
      const key=new TextDecoder().decode(new Uint8Array(bytes,p,len));p+=len;
      const gain=v.getFloat32(p,true),size=v.getUint32(p+4,true);p+=8;
      if(!size||!Number.isFinite(gain)||p+size>bytes.byteLength)throw Error('Invalid sample');
      queue.push({key,gain,data:bytes.slice(p,p+size)});p+=size;
    }
    async function decode(){
      while(queue.length){
        const clip=queue.shift();
        const buffer=await context.decodeAudioData(clip.data);
        if(!buffer.length)throw Error('Empty sample');
        // Preserve the +5 dB cut and its release without another audio node.
        if(/:(cut|back)$/.test(clip.key)){
          const boost=10**(5/20)-1;
          for(let c=0;c<buffer.numberOfChannels;c++){
            const data=buffer.getChannelData(c);
            for(let j=0;j<data.length;j++)
              data[j]*=1+boost*Math.exp(-Math.max(0,j/buffer.sampleRate-.085)/.005);
          }
        }
        next.set(clip.key,{buffer,gain:clip.gain});
      }
    }
    await Promise.all([decode(),decode(),decode()]);
    variants.forEach((chord,n)=>{
      for(const k of ['up','down','fast','cut','back'])if(!next.has(n+':'+k))throw Error('No strum');
      chord.forEach((pitch,i)=>{if(!next.has('p'+pitch+':'+(3-i)))throw Error('No note')});
    });
    clips=next;
  }
  function prepareClips(context=ctx){
    return clipTask??=decodeClips(context).catch(err=>{
      failedPack=true;
      console.warn('Falling back to live guitar',err);
    }).finally(()=>{packTask=null});
  }
  function strikeClip(key){
    const {buffer,gain}=clips.get(key);
    const source=ctx.createBufferSource();
    source.buffer=buffer;
    const wire=motion.plug(source,gain*.63*soundOutput.master);
    source.start();
    const now=ctx.currentTime;
    for(const v of voices.values())damp(v,now,.005);
    voices.clear();
    const voice={source,wire};
    voices.set('clip',voice);
    source.onended=()=>{
      if(voices.get('clip')===voice)voices.delete('clip');
      wire.dispose();
    };
    ringingUntil=now+buffer.duration+echoSeconds;
    hit=time;
  }
  let bandData,decodedBand,bandBus,session,lastStroke=-Infinity,up=false;
  function preloadBand(){
    return bandData??=fetch('city-8.mp3?v=chop1',{priority:'auto'}).then(r=>{
      if(!r.ok)throw Error('Backing unavailable');
      return r.arrayBuffer();
    }).catch(()=>{bandData=null;return null});
  }
  function prepareBand(context=ctx){
    return decodedBand??=preloadBand().then(bytes=>{
      if(!bytes)throw Error('Backing unavailable');
      return context.decodeAudioData(bytes);
    }).catch(err=>{
      bandData=decodedBand=null;
      console.warn('伴奏を読み込めませんでした',err);
      return null;
    });
  }
  function groove(at){
    const take=session??={start:at};
    if(!take.loading&&!take.source){
      take.loading=true;
      prepareBand().then(buffer=>{
        take.loading=false;
        if(session!==take||!buffer)return;
        const track=ctx.createBufferSource(),level=ctx.createGain();
        // Some MP3 decoders retain encoder delay and the trailing frame.
        const pad=buffer.duration>period+.02?1105/48000:0;
        const length=Math.min(period,buffer.duration-pad);
        const when=Math.max(take.start,ctx.currentTime);
        track.buffer=buffer;track.loop=true;
        track.loopStart=pad;track.loopEnd=pad+length;
        track.playbackRate.value=length/period;
        track.connect(level).connect(bandBus);
        level.gain.setValueAtTime(0,when);
        level.gain.linearRampToValueAtTime(1,when+.006);
        track.onended=()=>{track.disconnect();level.disconnect()};
        // Loading the backing never blocks a strum. Join at the correct beat.
        track.start(when,pad+((when-take.start)%period)*length/period);
        take.source=track;take.level=level;
      });
    }
    return take.start;
  }
  function stopBand(){
    if(session?.source){
      session.level.gain.setTargetAtTime(0,ctx.currentTime,.006);
      session.source.stop(ctx.currentTime+.034);
    }
    session=null;lastStroke=-Infinity;
  }
  // A brief, damped pick scrape through the same amp as the strings.
  // Cache a few variations at the device sample rate for repeated sixteenths.
  const scrapes=[];
  let scrapeIndex=0;
  function scrapeBuffer(context,index){
    const sr=context.sampleRate;
    if(scrapes[index]?.rate===sr)return scrapes[index].buffer;
    let seed=493+index*173;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648-1);
    const b=context.createBuffer(1,Math.ceil(sr*.078),sr),pcm=b.getChannelData(0);
    const alpha=1-Math.exp(-2*Math.PI*4950/sr),beta=1-Math.exp(-2*Math.PI*720/sr);
    for(let i=0;i<5;i++){
      const onset=Math.round((i*.0055+.0007*rand()+.0008)*sr);
      const freq=560+i*183+rand()*70;
      let lo=0,hi=0;
      for(let k=onset;k<pcm.length;k++){
        const t=(k-onset)/sr;
        hi+=alpha*(rand()-hi);lo+=beta*(hi-lo);
        const attack=Math.min(1,t*3500);
        pcm[k]+=attack*((hi-lo)*Math.exp(-t*128)+.21*Math.sin(2*Math.PI*freq*t)*Math.exp(-t*177));
      }
    }
    scrapes[index]={buffer:b,rate:sr};
    return b;
  }
  // Prepare the pick transients one at a time outside input handlers.
  // The normal on-demand path still works without idle callbacks.
  function warmScrapes(context,index=0){
    if(index>=4||!window.requestIdleCallback)return;
    window.requestIdleCallback(()=>{
      if(ctx&&context!==ctx)return;
      scrapeBuffer(context,index);
      warmScrapes(context,index+1);
    });
  }
  function rake(at,reverse){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=scrapeBuffer(ctx,scrapeIndex);
    scrapeIndex=(scrapeIndex+1)%4;
    gain.gain.value=reverse?.081:.095;
    source.playbackRate.value=reverse?1.13:1;
    source.connect(gain).connect(bus);
    source.onended=()=>{source.disconnect();gain.disconnect()};
    source.start(at);
  }
  // Walk the actual voicing from the middle strings up and back down.
  const pickingOrder=[1,2,3,2,1,0];
  // Custom settings: change the level after the amp. This includes
  // both muted strings and pick noise without driving the amp harder.
  function cutLevel(at,cut){
    const gain=guitarLevel.gain;
    const change=Math.max(ctx.currentTime,at-.003);
    gain.cancelScheduledValues(change);
    gain.setTargetAtTime(cut?.63*10**(5/20):.63,change,.00042);
    if(cut)gain.setTargetAtTime(.63,at+.085,.005);
  }
  function perform(at,action,instant){
    const start=groove(at);
    const dt=at-lastStroke;
    lastStroke=at;
    // Use the same 100 ms anticipation for all three articulations.
    const lead=.100;
    const measure=Math.max(0,Math.floor((at-start+lead)/bar+1e-7));
    const chord=bars[measure%bars.length];
    const muted=action==='cut';
    if(!instant){
      const releaseAt=Math.max(ctx.currentTime,at-.004);
      for(const v of voices.values())damp(v,releaseAt,muted?.004:.018);
      cutLevel(at,muted);
      voices.clear();
    }
    if(action==='single'){
      if(session.noteBar!==measure){
        session.noteBar=measure;
        session.noteIndex=0;
      }
      const i=pickingOrder[session.noteIndex++%pickingOrder.length];
      if(instant)strikeClip('p'+chord[i]+':'+(3-i));
      else playNote(chord[i],at,.51,3-i,beat);
      up=false;
      session.lastSingle=true;
      hit=time;
      return;
    }
    up=!session.lastSingle&&dt<.34&&!up;
    session.lastSingle=false;
    if(instant){
      const kind=muted?(up?'back':'cut'):up?'up':dt<.18?'fast':'down';
      strikeClip(variants.indexOf(chord)+':'+kind);
      return;
    }
    const count=up?3:4;
    const spacing=muted?(up?.006:.007):up?.007:dt<.18?.007:.010;
    if(muted)rake(at,up);
    for(let i=0;i<count;i++){
      const wire=up?i:3-i;
      const accent=up?[.86,1,.88][i]:[.82,1,.96,.87][i];
      const pitch=chord[3-wire];
      // A left-hand mute lets the pick pass each string, then chokes its pitch.
      const length=muted?(up?.035:.043):2*beat-spacing*i;
      const level=muted?(up?.235:.28):up?.29:.35;
      playNote(pitch,at+spacing*i,level*accent,wire,length,muted);
    }
    hit=time;
  }
  function pickStart(buffer) {
    const pcm=buffer.getChannelData(0),rate=buffer.sampleRate;
    const window=Math.max(1,Math.round(rate*.002));
    const limit=Math.min(pcm.length,Math.ceil(rate*.1));
    // These recordings are level-matched. Find the pick after the quiet handling noise.
    for(let i=0;i+window<=limit;i+=window){
      let energy=0;
      for(let j=i;j<i+window;j++)energy+=pcm[j]*pcm[j];
      if(energy>window*.035**2)return Math.max(0,i/rate-.003);
    }
    return 0;
  }
  function decodeTakes(takes,context){
    return Promise.all(takes.map(async ({root,wire,bytes})=>{
      const buffer=await context.decodeAudioData(bytes);
      return {root,wire,buffer,offset:pickStart(buffer)};
    }));
  }
  async function prepare(context){
    const packed=await raw;
    let all;
    if(packed){
      try{all=await decodeTakes(packed,context)}catch{}
    }
    // A stale cache or a failed decode can still use the original recordings.
    if(!all){
      const source=await load();
      all=await decodeTakes(Object.entries(source).map(([pitch,{wire,data}])=>({
        root:Number(pitch),wire,bytes:GuitarAmp.bytes(data).buffer
      })),context);
    }
    const map=new Map();
    for(const base of all){
      const group=all.filter(p=>p.wire===base.wire&&Math.abs(p.root-base.root)<=1);
      group.sort((a,b)=>Math.abs(a.root-base.root)-Math.abs(b.root-base.root));
      map.set(base.root,group);
    }
    for(const chord of new Set(bars)){
      chord.forEach((pitch,i)=>{
        const wire=3-i;
        const near=all.slice().sort((a,b)=>Math.abs(a.root-pitch)-Math.abs(b.root-pitch));
        if(!near.length)throw Error('Missing guitar samples');
        map.set(wire+':'+pitch,near.filter(t=>Math.abs(t.root-pitch)<=Math.max(1,Math.abs(near[0].root-pitch))));
      });
    }
    bank=map;raw=null;
  }
  function connect(){
    fastTouch=touchScreen.matches;
    ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
    const limiter=soundOutput.guard(ctx,fastTouch);
    master=ctx.createGain();master.gain.value=0;
    streetBus=ctx.createGain();
    const thrown=ctx.createGain();thrown.gain.value=1/soundOutput.master;
    thrown.connect(streetBus);
    motion=motionRouter(ctx,thrown);
    const position=attachStreet(ctx,streetBus,limiter);
    followDepth=(f,advance)=>{
      motion.distance(!!f);
      position(f,advance);
    };
    bandBus=ctx.createGain();bandBus.gain.value=.98;bandBus.connect(limiter);
    limiter.connect(master).connect(ctx.destination);
  }
  // Only the hidden tone editor, custom settings or pack failure need NAM.
  async function prepareLive(){
    if(!bus){
      warmScrapes(ctx);
      bus=ctx.createBiquadFilter();bus.type='highpass';bus.frequency.value=24;bus.Q.value=.707;
      postAmp=ctx.createGain();postAmp.gain.value=0;
      ToneRig.attach(ctx,bus,postAmp);
      guitarLevel=ctx.createGain();guitarLevel.gain.value=.63;
      const guard=soundOutput.guard(ctx,fastTouch);
      postAmp.connect(guitarLevel).connect(guard);
      motion.plug(guard,soundOutput.master);
      if(!ready&&!raw)raw=liveTakes().catch(()=>null);
    }
    await Promise.all([ToneRig.ready(),prepareBank()]);
    primeAmp();
  }
  async function prepareGuitar(preview=false){
    if(!preview&&useClips()){
      await prepareClips();
      if(useClips())return;
    }
    await prepareLive();
  }
  function prepareBank(context=ctx){
    return ready??=prepare(context).catch(err=>{ready=null;raw=null;throw err});
  }
  function primeAmp(){
    if(primedAt!==undefined)return;
    // Run the actual graph once with zero-valued PCM. Gate the amp return
    // separately so a throw never waits for a guitar note or loses a hit.
    const silent=ctx.createBufferSource();
    silent.buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.048),ctx.sampleRate);
    silent.connect(bus);
    silent.onended=()=>silent.disconnect();
    const start=ctx.currentTime;
    silent.start(start);
    postAmp.gain.setValueAtTime(0,start+.048);
    postAmp.gain.linearRampToValueAtTime(1,start+.056);
    primedAt=start+.056;
  }
  function damp(v,t,fade=.018){
    if(v.wire){
      v.wire.stop(t,fade);
      v.source.stop(t+fade+.001);
      return;
    }
    v.gate.gain.setValueAtTime(1,t);
    v.gate.gain.linearRampToValueAtTime(0,t+fade);
    v.source.stop(t+fade+.001);
  }
  function playNote(midi,at,level,string,durationLimit=1.65,muted=false){
    const key=string===undefined?midi:string+':'+midi;
    const group=bank.get(key);
    if(!group)return;
    const index=takes.get(key)||0;
    const {wire:recorded,buffer,offset,root}=group[index];
    const wire=string??recorded;
    takes.set(key,(index+1)%group.length);
    if(voices.has(wire))damp(voices.get(wire),at);
    const source=ctx.createBufferSource(),env=ctx.createGain(),gate=ctx.createGain();
    source.buffer=buffer;
    const speed=2**((midi-root)/12);
    source.playbackRate.value=speed;
    const duration=Math.min(durationLimit,(buffer.duration-offset)/speed),end=at+duration;
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+.0008);
    if(muted){
      env.gain.linearRampToValueAtTime(level*.38,at+duration*.4);
      env.gain.linearRampToValueAtTime(level*.09,at+duration*.72);
    }else{
      // Only fade the very end to prevent clicks. Keep the tone preview's longer release.
      const release=string===undefined ? .085 : .012;
      env.gain.setValueAtTime(level,end-Math.min(release,duration*.22));
    }
    env.gain.linearRampToValueAtTime(0,end);
    const pan=ctx.createStereoPanner();pan.pan.value=.11-wire*.037;
    source.connect(env).connect(pan).connect(gate).connect(bus);
    const voice={source,gate};voices.set(wire,voice);
    source.onended=()=>{
      if(voices.get(wire)===voice)voices.delete(wire);
      for(const n of [source,env,pan,gate])n.disconnect();
    };
    source.start(at,offset);source.stop(end+.002);
    ringingUntil=Math.max(ringingUntil,end+echoSeconds);
  }
  function status(on){
    active=on;progress();
    if(!on){
      stopBand();live=false;ringingUntil=0;motion?.reset();
      for(const src of impacts)src.stop();
      impacts.clear();
    }
    sound.setAttribute('aria-pressed',String(on));
    const label=document.documentElement.lang==='en'
      ? (on?'Turn sound off':'Turn sound on')
      : (on?'サウンドをオフにする':'サウンドをオンにする');
    sound.setAttribute('aria-label',label);

  }
  // Default ON is an armed state. Unlock on user input without playing
  // a startup chord or queuing hover sounds behind the autoplay policy.
  async function enable(token,preview=false){
    if(!ctx)connect();
    const resumed=ctx.resume();
    track(prepareBand());
    prepareImpact();
    if(active)master.gain.setTargetAtTime(soundOutput.master,ctx.currentTime,.005);
    await Promise.all([resumed,track(prepareGuitar(preview))]);
    if(token!==generation||!active)return false;
    motion.enableEcho();
    if(flight?.path?.length)followDepth(flight);
    live=true;
    return true;
  }
  function fail(token,err){
    if(token!==generation)return;
    status(false);
    console.warn('ストラト音源を再生できませんでした',err);
  }
  async function startSound(preview=false){
    const token=++generation;
    if(active&&!preview){
      status(false);
      if(master)master.gain.setTargetAtTime(0,ctx.currentTime,.006);
      for(const v of voices.values())damp(v,ctx.currentTime);
      voices.clear();
      return;
    }
    try{
      status(true);
      if(!await enable(token,preview))return;
      if(!preview){groove(ctx.currentTime);return}
      for(const voice of voices.values())damp(voice,ctx.currentTime);
      voices.clear();
      takes.clear();
      const t=Math.max(primedAt,ctx.currentTime+.024);
      cutLevel(t,false);
      [48,55,59,64].forEach((midi,i)=>playNote(midi,t+i*.052,.151*3.6));
      hit=time;
    }catch(err){
      fail(token,err);
      if(preview)throw err;
    }
  }
  sound.addEventListener('click',()=>startSound(false));
  // Start decoding on contact. Touch browsers can still require the
  // release/click event for resume(), so don't wait on a pointerdown unlock.
  play.addEventListener('pointerdown',e=>{
    if(!active||!e.isPrimary||e.button!==0||live)return;
    try{
      if(!ctx)connect();
      prepareImpact();
      track(prepareBand());
      track(prepareGuitar()); // enable() retries on release
    }catch(err){fail(generation,err)}
  });
  window.addEventListener('pointerup',e=>{
    if(!active||(live&&ctx.state==='running')||e.target?.closest?.('#sound'))return;
    const token=generation;
    enable(token).catch(err=>fail(token,err));
  });
  function leave(){
    generation++;
    stopBand();
    if(ctx){
      master.gain.setTargetAtTime(0,ctx.currentTime,.006);
      for(const v of voices.values())damp(v,ctx.currentTime);
      voices.clear();live=false;ringingUntil=0;motion.reset();
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
  window.addEventListener('pagehide',leave);
  const trigger=async(action)=>{
    if(!active||document.hidden||pendingTap===generation)return;
    const token=generation;
    pendingTap=token;
    try{
      if(!live||ctx.state!=='running'){
        if(!await enable(token))return;
      }
      // Keep the hot path synchronous, including after a spin or throw.
      if((useClips()&&!clips)||(!useClips()&&(!bank||primedAt===undefined))){
        await track(prepareGuitar());
      }
      if(token!==generation||!active)return;
      if(useClips()&&clips){perform(ctx.currentTime,action,true);return}
      if(!bank)return;
      if(ctx.currentTime<primedAt&&lastStroke>=primedAt)return;
      perform(Math.max(primedAt,ctx.currentTime),action,false);
    }catch(err){fail(token,err)}
    finally{if(pendingTap===token)pendingTap=undefined}
  };
  // Impacts share the throw trajectory, never the rotating speaker.
  let streetBus,followDepth;
  const knock={url:'impact.mp3'},shatter={url:'glass-break.mp3'};
  const impacts=new Set();
  function preloadImpact(sound=homeColor==='glass'?shatter:knock){
    return sound.data??=fetch(sound.url,{priority:'low'}).then(response=>{
      if(!response.ok)throw Error('Impact unavailable');
      return response.arrayBuffer();
    }).catch(()=>{sound.data=null;return null});
  }
  function prepareImpact(sound=homeColor==='glass'?shatter:knock){
    if(sound.buffer)return;
    return sound.decoding??=preloadImpact(sound).then(data=>data&&ctx.decodeAudioData(data.slice(0)))
      .then(buffer=>{sound.buffer=buffer})
      .catch(()=>{sound.data=null})
      .finally(()=>{sound.decoding=null});
  }
  trigger.prepareGlass=()=>{
    if(active){if(ctx)prepareImpact(shatter);else preloadImpact(shatter)}
  };
  trigger.arm=()=>{
    if(active&&(!live||ctx.state!=='running')){
      const token=generation;
      enable(token).catch(err=>fail(token,err));
    }
  };
  let batch=0;
  trigger.position=f=>followDepth?.(f);
  trigger.cancelHits=()=>{
    batch++;
    for(const src of impacts)src.stop();
    impacts.clear();
  };
  trigger.scheduleHits=async (f,from=0)=>{
    if(!active)return;
    const id=batch,token=generation,queued=f.hits.slice(from,f.fragile?1:undefined);
    const fx=f.fragile?shatter:knock;
    try{
      if(!ctx)connect();
      const decoded=prepareImpact(fx);
      await ctx.resume();
      if(id!==batch||token!==generation||!active)return;
      const initial=ctx.currentTime,now=performance.now();
      const stamp=ctx.getOutputTimestamp?.();
      const measured=stamp?.performanceTime?stamp.performanceTime+1000*(initial-stamp.contextTime)-now:0;
      const latency=measured>0&&measured<250?measured:1000*((ctx.outputLatency||0)+(ctx.baseLatency||0));
      // Offset output buffering while leaving one display refresh for paint.
      const advance=Math.max(0,latency-8);
      followDepth(f,advance);
      await decoded;
      if(id!==batch||token!==generation||!active||!fx.buffer)return;
      for(const {force,age} of queued){
        const due=f.started+age*1000;
        if(due<performance.now()-(f.fragile?125:35))continue;
        const src=ctx.createBufferSource(),volume=ctx.createGain();
        src.buffer=fx.buffer;
        volume.gain.value=soundOutput.impact*(f.fragile?1.4:force);
        src.connect(volume).connect(streetBus);
        impacts.add(src);
        src.onended=()=>{impacts.delete(src);src.disconnect();volume.disconnect()};
        const when=initial+Math.max(0,due-now-advance)*.001;
        src.start(when,f.fragile?0:.004);
        const panel=document.querySelector('#impact-check');
        if(panel?.tagName){
          const log=[age*1000,now-f.started+1000*(when-initial),latency,now+1000*(when-initial)+latency-due].map(Math.round);
          panel.textContent=(panel.textContent+' '+log.join('/')+' ms\n').split('\n').slice(-8).join('\n');
        }
      }
    }catch(err){console.warn('Impact playback unavailable',err)}
  };
  trigger.rotate=(dx,dy)=>{
    if(live&&ctx.currentTime<ringingUntil)motion.turn(dx,dy);
  };
  trigger.update=()=>{if(live)motion.update()};
  trigger.isMuted=()=>!active;
  trigger.restoreMute=muted=>{if(muted===active)status(!muted)};
  trigger.preview=()=>startSound(true);
  preloadAudio();
  return trigger;
})();

const touchScreen=matchMedia('(pointer: coarse)');
let mobile=touchScreen.matches;
let pointer=null,holdUntil=0,nextLook=.9,lookX=0,lookY=0;
let reference=null,tilt=null,screenAngle=null;
const clamp=v=>Math.max(-1,Math.min(1,v));
function recenter(){
  reference=tilt=null;
  pointer=null;holdUntil=0;
  nextLook=time+.9;lookX=lookY=tx=ty=0;
}
function orientation(event){
  if(document.hidden||!Number.isFinite(event.beta)||!Number.isFinite(event.gamma))return;
  const angle=window.screen?.orientation?.angle??window.orientation??0;
  if(angle!==screenAngle){reference=null;screenAngle=angle}
  const rad=Math.PI/180;
  const b=event.beta*rad,g=event.gamma*rad;
  const a=Number.isFinite(event.alpha)?event.alpha*rad:0;
  // Compare the current screen normal to the phone's axes at rest.
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
  const normal=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg];
  if(!reference)reference={
    right:[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],
    up:[-sa*cb,ca*cb,sb]
  };
  const project=v=>v[0]*normal[0]+v[1]*normal[1]+v[2]*normal[2];
  const dx=project(reference.right),dy=project(reference.up);
  const c=Math.cos(angle*rad),s=Math.sin(angle*rad);
  const axis=v=>Math.sign(v)*Math.min(1,Math.max(0,Math.abs(v)-.016)/.36);
  tilt=[axis(c*dx-s*dy),axis(s*dx+c*dy)];
}
async function watchTilt(){
  if(!mobile||!window.isSecureContext||!window.DeviceOrientationEvent||!navigator.permissions?.query)return;
  try{
    // Only read the current settings. Never request access or show permission UI.
    const states=await Promise.all(['accelerometer','gyroscope'].map(name=>navigator.permissions.query({name})));
    function update(){
      window.removeEventListener('deviceorientation',orientation);
      reference=tilt=null;
      if(states.every(p=>p.state==='granted'))window.addEventListener('deviceorientation',orientation,{passive:true});
    }
    states.forEach(p=>p.addEventListener('change',update));
    update();
  }catch{ /* No reliable permission status. Stay in touch and idle mode. */ }
}
// Keep the existing gaze and bob underneath the manual rotation. Once a flick
// settles, the home mascot can face visitors again, even if it stopped backwards.
let homeColor,homeWood,homeFinish,streetSource;
let paintedPose=null,paintedWidth=0;
connectFinish('home',()=>({color:homeColor,wood:homeWood,muted:pluck.isMuted()}),(color,wood,muted)=>{
  pluck.restoreMute(muted);
  homeColor=color;homeWood=wood;
  if(color==='glass')pluck.prepareGlass();
  homeFinish?.apply(color,wood);
  paintedPose=null;
});
// A brisk flick launches the home mascot. A slow drag, short turn or
// release after braking still only rotates it. All velocities are px/s.
// Motion is integrated on the near plane with depth in camera-distance
// units. Project both the model and its contact shadow toward the crossing.
const gravity=9.80665,restTime=1.6,riseTime=3;
const glassSpawnTime=1.30;
let arrival=null;
// Keep the fitted neck as one rigid part. As the lower end lands, the
// other end tips down under gravity. All coordinates are in model space.
function fallingNeck(t,up,floor){
  const [x,y,z]=up,r=Math.hypot(y,z);
  const half=.333,pivot=[.166,0,.021];
  const height=floor+pivot[0]*x+pivot[2]*z;
  const clearance=.034+.013*Math.abs(y);
  const room=Math.max(0,height-clearance);
  const fall=.5*gravity*t*t-.32*t;
  const end=Math.asin(Math.max(-1,Math.min(1,x)));
  const limit=Math.asin(Math.min(1,Math.max(0,room-fall)/half));
  // Blend in the floor constraint over the first frames so even a
  // tip-first impact starts exactly at the attached pose.
  const angle=(Math.max(-limit,Math.min(limit,end+.65*t))-end)*smooth(t/.075);
  const h=-Math.sin(angle*.5);
  const turn=poseMatrix([0,r>1e-6?h*z/r:h,r>1e-6?-h*y/r:0,Math.cos(angle*.5)]);
  const land=(.32+Math.sqrt(.32*.32+2*gravity*room))/gravity;
  const after=Math.max(0,t-land);
  const bounce=Math.max(0,after*(.15*(gravity*land-.32)-.5*gravity*after));
  const drop=Math.min(room,fall)-bounce;
  const shift=pivot.map((v,i)=>v-turn[i]*pivot[0]-turn[6+i]*pivot[2]-up[i]*drop);
  return {turn,shift,drop,alpha:1-smooth((t-.80)/.30)};
}
// Only the glass body produces shards.
// Positions are metres. World gravity is resolved along the local up vector.
function glassBurst(hit){
  const pieces=[],rand=Math.random,contact=hit.local||[-.315,0,.02];
  const hull=relic.outline;
  function inside(x,y){
    let yes=false;
    for(let i=0,j=hull.length-1;i<hull.length;j=i++){
      const [a,b]=hull[j],[c,d]=hull[i];
      if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))yes=!yes;
    }
    return yes;
  }
  function piece(x,y,z,r){
    const angle=rand()*6.283,spin=(rand()-.5)*36;
    const dx=x-contact[0],dy=y-contact[1],len=Math.hypot(dx,dy)||1;
    const v=.7+.35*hit.force+rand()*.55;
    const speed=[v*(.62*dx/len+(rand()-.5)*2.3),v*(.62*dy/len+(rand()-.5)*2.4),v*(rand()-.5)*2.6];
    const a=r*(.68+.7*rand()),b=r*(.28+.6*rand());
    const vertices=[[a,0,0],[-a*.72,b,0],[-a*.43,-b*.81,0],[-a*.2,0,r*.6]];
    pieces.push({p:[x,y,z],speed,angle,spin,vertices,glow:rand(),delay:rand()*.13});
  }
  for(let i=0;i<290;i++){
    let x,y;
    do{x=-497+rand()*472;y=-165+rand()*330}while(!inside(x,y));
    piece(x*.001,y*.001,(rand()-.5)*.039,.008+.042*rand()**1.6);
  }
  const data=new Float32Array(pieces.length*4*3*7);
  function mesh(t,up,floor){
    let k=0;
    for(const {p,speed,angle,spin,vertices,glow,delay} of pieces){
      const dot=v=>up[0]*v[0]+up[1]*v[1]+up[2]*v[2];
      const h=Math.max(0,dot(p)+floor-.017);
      const u=dot(speed),v=Math.max(.38,u+1.3);
      const land=(v+Math.sqrt(v*v+2*gravity*h))/gravity;
      const air=Math.min(land,t),after=t-air;
      const kick=(gravity*land-v)*.31;
      const bounce=Math.max(0,after*(kick-.5*gravity*after));
      const dz=air*(v-.5*gravity*air)+bounce;
      const travel=air+.083*(1-Math.exp(-after*8));
      const pos=p.map((x,i)=>x+(speed[i]-u*up[i])*travel+up[i]*dz);
      const rot=spin*travel,co=Math.cos(rot),si=Math.sin(rot);
      const a=angle+.7*rot,c=Math.cos(a),s=Math.sin(a);
      const verts=vertices.map(([x,y,z])=>{
        const b=y*co-z*si;
        return [pos[0]+x*c-b*s,pos[1]+x*s+b*c,pos[2]+y*si+z*co]
      });
      // Facets alternate between transmitted sky and a sharp specular flash.
      const opacity=1-smooth((t-.59-delay)/.39);
      for(let face=0;face<4;face++){
        const light=.5+.5*Math.cos(2*a+rot*.48+face*2.31);
        const flash=light**6;
        const r=.25+.44*light+.5*flash+.17*glow;
        const g=.56+.34*light+.26*flash;
        const b=.83+.17*light;
        const alpha=(.37+.39*glow+.23*flash)*opacity;
        for(let j=0;j<3;j++){
          const V=verts[(face+j)%4];
          data[k++]=V[0];data[k++]=V[1];data[k++]=V[2];
          data[k++]=r;data[k++]=g;data[k++]=b;data[k++]=alpha;
        }
      }
    }
    return data;
  }
  return {mesh,neck:fallingNeck,t:0};
}
// The close-up lens throw and the poster fallback have no street depth buffer.
// Project the same spinning facets with the overlay camera.
function lensBurst(f,pose){
  const burst=f.burst,t=burst.t;
  if(!burst.sheet){
    const sheet=burst.sheet=document.createElement('canvas');
    sheet.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
    const ratio=Math.min(devicePixelRatio||1,1.6,Math.sqrt(2000000/(innerWidth*innerHeight)));
    sheet.width=Math.ceil(innerWidth*ratio);sheet.height=Math.ceil(innerHeight*ratio);
    stage.parentNode.insertBefore(sheet,stage);
    burst.pen=sheet.getContext('2d');
    burst.pen?.scale(ratio,ratio);
  }
  const pen=burst.pen;
  // Keep the impact projection fixed. Only gravity moves the remaining pieces.
  const m=poseMatrix(pose),glass=f.glass;
  const scale=.88*f.w*draw.project(pose)*(glass?.sx??f.scale);
  const x=f.cx+f.x*f.scale+(f.vanX-f.cx)*(1-f.scale)+(glass?.dx||0);
  const y=f.cy+f.y*f.scale+(f.vanY-f.cy)*(1-f.scale)+(glass?.dy||0);
  const up=[m[1],m[4],m[7]],floor=Math.max(.12,(f.floor-y)/scale);
  const neck=burst.neck(t,up,glass?3:floor);
  // Move the overlay itself down so gravity cannot clip the neck at the
  // small model canvas boundary. Keep rotation about its own centre.
  neck.shift=neck.shift.map((v,i)=>v+up[i]*neck.drop);
  const slide=glass ? .55*t*scale : 0;
  burst.overlay={x:x-f.cx-slide,y:y-f.cy+neck.drop*scale,zoom:glass?.sx??f.scale,neck};
  if(!pen)return;
  pen.clearRect(0,0,innerWidth,innerHeight);
  const data=burst.mesh(t,up,floor);
  for(let i=0;i<data.length;i+=21){
    pen.beginPath();
    for(let j=i;j<i+21;j+=7){
      const a=data[j],b=data[j+1],c=data[j+2];
      const k=scale/Math.max(.51,1-.43*(m[2]*a+m[5]*b+m[8]*c));
      const X=x+k*(m[0]*a+m[3]*b+m[6]*c),Y=y-k*(m[1]*a+m[4]*b+m[7]*c+.052);
      if(j===i)pen.moveTo(X,Y);else pen.lineTo(X,Y);
    }
    pen.fillStyle='rgba('+Math.round(data[i+3]*255)+','+Math.round(data[i+4]*255)+','+Math.round(data[i+5]*255)+','+data[i+6].toFixed(2)+')';
    pen.fill();
  }
}

let flight=null;
function toss(vx,vy,distance){
  const w=stage.clientWidth,speed=Math.hypot(vx,vy);
  if(flight?.burst||!draw||!w||reduced.matches||distance<Math.max(32,Math.min(100,.1*w))||
    speed<Math.min(2100,2.2*w))return;
  arrival?.cancel();arrival=null;
  const unit=Math.min(w,innerHeight*1.2),h=stage.clientHeight;
  const floor=shade.offsetTop,cy=stage.offsetTop;
  const ppm=Math.max(.09*h,floor-cy-.27*h)/.90;
  const power=Math.min(1,speed/(3.8*unit));
  const up=Math.max(0,-vy/speed);
  const gain=Math.min(1.05,3.1*unit/speed);
  const prior=flight?.world?.last?.camera;
  const z=flight?.z||0;
  if(flight?.world)leaveStreet();
  flight={x:flight?.x||0,y:flight?.y||0,z,scale:1/(1+z),
    vx:vx*gain,vy:vy<0?-up*(4.7+power*3.6)*ppm:Math.min(6*ppm,vy*gain),
    vz:(.28+power*.83+up*(.62+power*.89))*Math.max(0,1-z/5),
    age:0,lastHit:-1,unit,w,h,cx:stage.offsetLeft,cy,floor,ppm,
    vanX:innerWidth*.5,vanY:floor-innerHeight*(tall.matches?.115:.087),
    bounds:{},phase:'air',landed:0};
  plan(flight,orbit?.pose||currentPose,vx,vy,prior);
}
function leaveStreet(){
  window.guitarStreet?.end();
  stage.style.opacity='';shade.style.visibility='';
  paintedPose=null;
}
function resetFlight(keepTail=false){
  arrival?.cancel();arrival=null;
  window.guitarStreet?.overlay?.(false);
  if(flight?.world)leaveStreet();
  if(flight){if(keepTail!==true)pluck.cancelHits();pluck.position(null)}
  if(flight?.burst){
    flight.burst.sheet?.remove();
    stage.style.opacity='';shade.style.visibility='';
    paintedPose=null;
  }
  if(flight?.screen||flight?.burst)play.style.pointerEvents='';
  flight=null;
}
window.addEventListener('pagehide',resetFlight);
window.addEventListener('resize',resetFlight);
window.addEventListener('blur',resetFlight);
document.addEventListener('visibilitychange',resetFlight);
play.addEventListener('pointerdown',e=>{
  if(flight&&!flight.burst&&e.isPrimary&&e.button===0){
    if(flight.screen){
      if(flight.phase!=='recover'||flight.fade<.86)return;
      flight.screen=false;
      delete flight.fade;
    }
    pluck.cancelHits();
    flight.vx=flight.vy=flight.vz=0;
    orbit={pose:currentPose,until:time+1.65};
    flight.phase='held';
    pluck.position(flight);
    flight.landed=0;
  }
});
function smooth(t){
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}
// Express the contact pose in the local road frame. Project onto the
// nearer of the two flat faces without imposing a new compass heading.
function landingMotion(s,q,angularSpeed){
  const incline=.105+.19*s.scale;
  const carry=.085*angularSpeed;
  const coast=spinPose.turn(q,s.ax*carry,s.ay*carry);
  const [x,y,z,w]=spinPose.turn(coast,0,-incline);
  const face=y*z-x*w>=0?1:-1;
  const heading=2*Math.atan2(y+face*z,w-face*x);
  // Tangential motion at the body-heavy end turns the neck as it slides.
  const slip=clamp(s.vx/s.unit)*.26+Math.cos(heading)*s.vz*.14;
  const duration=.27+.14*Math.abs(y*z-x*w)*2+.055*Math.abs(slip);
  return t=>{
    const travel=carry*(1-Math.exp(-t/.085));
    const moving=spinPose.turn(q,s.ax*travel,s.ay*travel);
    const yaw=heading+slip*(1-(1-Math.min(1,t/.74))**3);
    const flat=spinPose.face(0,face*Math.PI/2-incline,face*yaw);
    const tip=smooth(t/duration);
    const rock=.095*face*tip*Math.sin(21*t)*Math.exp(-4.6*t)*(1-smooth(t/.85));
    return spinPose.turn(spinPose.settle(moving,flat,tip),0,rock);
  };
}
// Sample a single short trajectory for both animation and audio. The
// Web Audio clock can then play a hit even if Chrome skips a paint.
const ticks=120;
// A fast downward flick brings the face up to the glass. Keep the lens
// magnification separate from the street bus's 0..1 distance scale.
function planScreen(f,pose,power){
  const impact=Math.round(ticks*(.34-.115*power+.045*f.z));
  const width=innerWidth,height=innerHeight;
  const roll=-.055+.08*f.ax,close=spinPose.face(0,0,roll);
  const zoom=Math.min(3.55,width*2.95/f.w,height*2.42/f.w);
  const startScale=f.scale,side=f.ax*.12*width;
  const arc=2*Math.acos(Math.min(1,Math.abs(pose.reduce((n,v,i)=>n+v*close[i],0))));
  f.screen=true;
  play.style.pointerEvents='none';
  f.hits.push({age:impact/ticks,force:1});
  for(let i=1;i<=impact+Math.ceil(1.25*ticks);i++){
    const t=Math.min(1,i/impact),after=Math.max(0,(i-impact)/ticks);
    const turn=smooth(t),press=Math.exp(-after*19)*Math.sin(after*51);
    const slip=Math.max(0,(after-.36)/.89),fall=slip**3;
    const tilt=.052*smooth(slip*3)+.19*fall;
    const q=after?spinPose.face(0,0,roll-tilt):spinPose.settle(pose,close,turn);
    // Constant incoming depth velocity, then a short elastic compression.
    const size=1/((1-t)/startScale+t/zoom);
    const sx=size*(1+.105*press),sy=size*(1-.135*press);
    const scale=Math.min(1,size);
    const x=(f.x*startScale*(1-turn)+side*turn)/scale;
    const y=(f.y*startScale*(1-turn)+(height*.46-f.cy)*turn+
      height*(.039*smooth(slip*3)+.014*smooth((slip-.36)*9)+fall*(.62+.32*zoom*f.w/height)))/scale;
    // Project the midpoint of the v02 eyes, not the center of the long neck.
    const m=poseMatrix(q),k=.88*f.w*draw.project(q)/(1-.43*(-.315*m[2]-.007*m[5]+.027*m[8]));
    const px=k*(-.315*m[0]-.007*m[3]+.027*m[6]);
    const py=-k*(-.315*m[1]-.007*m[4]+.027*m[7]+.052);
    const glass={sx,sy,dx:turn*(width/2-f.cx-px*sx),dy:-turn*py*sy,fade:1-turn};
    f.path.push({age:i/ticks,phase:'screen',pose:q,angle:arc*turn+tilt,
      x,y,z:1/scale-1,scale,glass});
  }
}
function plan(f,pose,dx,dy,prior=null){
  spin.stop();
  window.guitarStreet?.overlay?.(false);
  pluck.cancelHits();
  f.fragile=homeColor==='glass';
  f.started=performance.now();
  f.path=[];f.hits=[];f.arc=0;f.rise=0;f.nextChip=0;
  const speed=Math.hypot(dx,dy)||1;
  f.ax=dx/speed;f.ay=dy/speed;
  if(dy>0&&Math.abs(dx)<dy*.5){
    window.guitarStreet?.overlay?.(true);
    planScreen(f,pose,Math.min(1,speed/(3.8*f.unit)));
    pluck.scheduleHits(f);
    return;
  }
  if(window.guitarStreet?.begin(f,pose,dx,dy,prior)){
    f.started=performance.now();
    extendFlight(f);
    return;
  }
  window.guitarStreet?.overlay?.(true);
  // Retain the poster-mode throw if WebGL2 or street data is unavailable.
  f.world=null;
  const rate=Math.min(22,2*Math.PI*speed/f.w);
  const s={...f,bounds:{},age:0,phase:'air',lastHit:-1,landed:0};
  let angle=0,q=pose;
  for(let i=1;i<=ticks*5;i++){
    s.age=i/ticks;
    if(!s.landed){
      angle=rate*(1-Math.exp(-3.5*s.age))/3.5;
      q=spinPose.turn(pose,f.ax*angle,f.ay*angle);
    }else{
      q=s.landing(s.age-s.landed);
    }
    draw.project(q,s.bounds);
    physics(s,1/ticks);
    if(s.landed&&!s.landing)s.landing=landingMotion(s,q,rate*Math.exp(-3.5*s.age));
    const {x,y,z,vx,vy,vz,scale,landed,age,phase,lastHit}=s;
    f.path.push({x,y,z,vx,vy,vz,scale,landed,age,phase,lastHit,angle,pose:q});
    if(s.phase==='rest')break;
  }
  pluck.scheduleHits(f);
}
// Produce upcoming contact times in small batches instead of blocking input.
function extendFlight(f){
  const s=f.world;
  let sent=0,followAt=0;
  function pump(){
    if(f!==flight||f.world!==s||f.burst||f.phase==='held')return;
    const start=performance.now();
    let more=true;
    do{more=!s.motion.next().done}while(more&&performance.now()-start<4);
    if(!more||f.fragile&&f.hits.length){
      s.done=true;more=false;
    }
    if(f.path.length>=followAt||!more||f.hits.length>sent){
      pluck.scheduleHits(f,sent);
      sent=f.hits.length;followAt=f.path.length+24;
    }
    if(more)requestAnimationFrame(pump);

  }
  requestAnimationFrame(pump)
}
function animateThrow(now,goal){
  const f=flight;
  if(f.phase==='held'){
    if(spin.held)return orbit?.pose||currentPose;
    plan(f,orbit?.pose||currentPose,0,0,f.world?.last?.camera);
    f.phase='air';
  }
  const age=Math.max(0,(now-f.started)*.001);
  // Only the first actual contact breaks the glass, even on a skipped frame.
  const contact=f.fragile&&f.hits[0];
  const since=contact?age-contact.age:-1;
  if(contact&&since>=0){
    if(!f.burst){
      const at=Math.max(0,Math.min(f.path.length-1,Math.round(contact.age*ticks)-1));
      const impact=f.path[at];
      Object.assign(f,impact);f.sample=impact;
      f.burst=glassBurst(contact);
      play.style.pointerEvents='none';
      spin.stop();orbit=null;
    }
    f.burst.t=since;
    if(since<glassSpawnTime){
      f.phase='shatter';
      if(!f.world)lensBurst(f,f.sample.pose);
      return f.sample.pose||goal;
    }
    // Discard the broken flight completely. Show an intact glass guitar at
    // the normal hover position with no inherited motion, scale or rotation.
    orbit=null;resetFlight(true);
    if(!reduced.matches&&stage.animate){
      arrival=stage.animate([{opacity:0},{opacity:1}],{duration:220,easing:'ease-out'});
    }
    return goal;
  }
  const i=Math.max(0,Math.min(f.path.length-1,Math.round(age*ticks)-1));
  const sample=f.path[i];
  // Contacts are predicted ahead of playback. Commit only those reached
  // on the visible timeline, independent of sound, even on a skipped frame.
  while(f.nextChip<f.hits.length && f.hits[f.nextChip].age<=sample.age+1e-7){
    if(f.fragile)break;
    relic.strike(f.hits[f.nextChip++]);
  }
  Object.assign(f,sample);
  if(f.world)f.sample=sample;
  const arc=f.angle-f.arc;
  if(arc)pluck.rotate(arc*f.ax,arc*f.ay);
  f.arc=f.angle;
  if(f.world){
    const rise=age-f.path.length/ticks-restTime;
    if(f.world.done&&rise>0){
      if(rise>=riseTime){orbit=null;resetFlight();return goal}
      f.phase='return';f.rise=rise;
    }
    return goal;
  }
  if(f.screen){
    const back=age-f.path.length/ticks-.25;
    if(back<=0)return sample.pose;
    if(back>=1.1){orbit=null;resetFlight();return goal}
    // The whole model is below the viewport when the lens pulls back.
    const p=smooth(back/1.1);
    f.glass=null;f.x=0;f.y=(innerHeight-f.cy+.32*f.w)*(1-p);
    f.phase='recover';f.fade=p;
    if(p>=.86)play.style.pointerEvents='';
    return spinPose.settle(sample.pose,goal,p);
  }
  const rise=age-f.path.length/ticks-restTime;
  if(rise<=0)return sample.pose;
  if(rise>=riseTime){orbit=null;resetFlight();return goal}
  f.phase='return';f.rise=rise;
  const p=smooth(rise/riseTime);
  f.scale=sample.scale+(1-sample.scale)*p;
  f.z=1/f.scale-1;
  f.x=sample.x*(1-p)*sample.scale/f.scale;
  f.y=sample.y*(1-p);
  return spinPose.settle(sample.pose,goal,p);
}
function physics(f,dt){
  const b=f.bounds,hw=f.w/2,hh=f.h/2;
  const bottom=f.floor-f.cy-b.bottom*hh;

  let impact=0;
  const n=Math.ceil(dt*180)||1,step=dt/n,g=gravity*f.ppm;
  for(let i=0;i<n;i++){
    f.x+=f.vx*step;f.z+=f.vz*step;f.scale=1/(1+f.z);
    // The sides of the viewing frustum diverge with distance.
    const left=2-f.cx-b.left*hw+(2-f.vanX)*f.z;
    const right=innerWidth-2-f.cx-b.right*hw+(innerWidth-2-f.vanX)*f.z;
    const top=2-f.cy-b.top*hh+(2-f.vanY)*f.z;
    if(((f.x<left&&f.vx<0)||(f.x>right&&f.vx>0))){
      impact=Math.max(impact,Math.abs(f.vx)/(2.7*f.unit));
      f.vx*=-.53;
    }
    f.x=Math.max(left,Math.min(right,f.x));
    if(f.phase==='roll'){
      f.y=bottom;
      f.vx=Math.sign(f.vx)*Math.max(0,Math.abs(f.vx)-step*1.75*f.unit);
      f.vz=Math.max(0,f.vz-step*3.2);
      continue;
    }
    f.y+=f.vy*step+.5*g*step*step;
    f.vy+=g*step;
    if(f.y<top){
      f.y=top;
      if(f.vy<0){
        impact=Math.max(impact,-f.vy/(5*f.ppm));
        f.vy*=-.46;
      }
    }
    if(f.y>=bottom){
      f.y=bottom;
      if(f.vy<0)continue;
      if(!f.landed){
        f.landed=f.age;
      }
      impact=Math.max(impact,f.vy/(5*f.ppm));
      f.vx*=.63;
      f.vz*=.51;
      f.vy*=-.29;
      if(-f.vy<.47*f.ppm){
        f.phase='roll';f.vy=0;
      }
    }
  }
  if(impact>.13&&f.age-f.lastHit>.09){
    f.lastHit=f.age;
    // Distance is applied once, by the same acoustic path as the guitar.
    const strength=Math.min(1,impact);
    f.hits.push({force:strength,age:f.age});
  }
  if(f.phase==='roll'&&!f.vx&&!f.vz&&f.age-f.landed>=.94){
    f.phase='rest';f.wait=0;
  }
}
let orbit=null,currentPose=spinPose.face();
const spin=attachSpin(play,()=>stage.clientWidth,(dx,dy)=>{
  if(!draw)return;
  pluck.rotate(dx,dy);
  orbit={pose:spinPose.turn(orbit?.pose||currentPose,dx,dy),until:time+1.65};
},toss);
// The same throw is available from the focused play button without a drag.
play.addEventListener('keydown',e=>{
  if(flight?.burst||flight?.screen||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||spin.held||reduced.matches||!draw)return;
  const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  if(!dir)return;
  e.preventDefault();
  pluck.arm();
  const [u,v]=dir,w=stage.clientWidth;
  spin.stop();
  orbit={pose:currentPose,until:time+1.65};
  toss(u*4*w,v*4*w,w);
});
function follow(e){
  if(spin.dragging)return;
  if(!e.isPrimary||e.target?.closest?.('#tone-panel,#brand,#sound,#picks'))return;
  // Turn toward the front as the pointer approaches the dressing room.
  if(e.target?.closest?.('.model-link')){center();if(orbit){spin.stop();orbit.until=0}return}
  if(e.pointerType==='mouse'){
    mobile=false;pointer=null;
  }else{
    if(e.type==='pointerdown'){pointer=e.pointerId;mobile=true}
    if(pointer!==e.pointerId)return;
  }
  tx=clamp(2*e.clientX/innerWidth-1);
  ty=clamp(1-2*e.clientY/innerHeight);
}
function release(e){
  if(e.pointerId!==pointer)return;
  pointer=null;
  holdUntil=time+1.5;
  nextLook=holdUntil;
}
function idle(){
  if(!mobile||pointer!==null||time<holdUntil)return;
  if(tilt){[tx,ty]=tilt;return}
  if(reduced.matches){tx=ty=0;return}
  if(time>=nextLook){
    let a=Math.random()*2*Math.PI;
    let dx=.76*Math.cos(a),dy=.64*Math.sin(a);
    if(Math.hypot(dx-tx,dy-ty)<.48){dx=-dx;dy=-dy}
    lookX=dx;lookY=dy;
    nextLook=time+2.35+Math.random()*2.25;
  }
  tx=lookX;ty=lookY;
}
function center(){tx=ty=0}
window.addEventListener('pointermove',follow,{passive:true});
window.addEventListener('pointerdown',follow,{passive:true});
window.addEventListener('pointerup',release);
window.addEventListener('pointercancel',recenter);
document.documentElement.addEventListener('pointerleave',()=>{if(!mobile)center()});
window.addEventListener('blur',recenter);
document.addEventListener('visibilitychange',recenter);
window.screen?.orientation?.addEventListener?.('change',recenter);
watchTilt();
function stroke(button=pick){if(orbit)orbit.until=0;hit=time;pluck(instruments.get(button))}
// A press on the model may turn into a drag, so only confirm that one on click.
// Use the pose at contact, before the guitar has turned toward the pointer.
let struck=false;
play.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  if(flight?.world?.last){
    const packet=flight.world.last;
    struck=draw.hitWorld(packet.clip,e.clientX/innerWidth,e.clientY/innerHeight);
  }else if(draw?.hit){
    struck=draw.hit(e.clientX,e.clientY);
  }else if(!still.hidden&&still.naturalWidth){
    const box=still.getBoundingClientRect();
    const px=(e.clientX-box.left)*still.naturalWidth/box.width;
    const py=(e.clientY-box.top)*still.naturalHeight/box.height;
    const mask=document.createElement('canvas');
    mask.width=mask.height=1;
    const pen=mask.getContext('2d');
    pen.drawImage(still,px,py,1,1,0,0,1,1);
    struck=pen.getImageData(0,0,1,1).data[3]>12;
  }else struck=!!draw;
});
play.addEventListener('click',e=>{if(!e.detail||struck)stroke();struck=false});
// A short touch can begin and end between two frames. Show its down state
// for at least one paint, without delaying the sound or the next strike.
for(const button of instruments.keys()){
  const fingers=new Set();
  let flash=0;
  function lift(e){
    if(fingers.delete(e.pointerId)&&!fingers.size&&!flash)button.classList.remove('contact');
  }
  function clear(){
    fingers.clear();
    cancelAnimationFrame(flash);flash=0;
    button.classList.remove('contact');
  }
  button.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    stroke(button);
    fingers.add(e.pointerId);
    button.classList.add('contact');
    if(!flash)flash=requestAnimationFrame(()=>{
      flash=requestAnimationFrame(()=>{
        flash=0;
        if(!fingers.size)button.classList.remove('contact');
      });
    });
  },{passive:true});
  // Track release even when the finger slides beyond the round hit area.
  window.addEventListener('pointerup',lift,{passive:true});
  window.addEventListener('pointercancel',lift,{passive:true});
  button.addEventListener('lostpointercapture',lift);
  window.addEventListener('blur',clear);
  document.addEventListener('visibilitychange',clear);
  // Enter/Space and assistive clicks have no preceding pointer strike.
  button.addEventListener('click',e=>{if(e.detail===0)stroke(button)});
}
function strokeKey(e){
  if(e.code==='KeyC')return cut;
  if(e.code==='KeyV')return pick;
  if(e.code==='KeyF')return single;
  if(e.key==='c'||e.key==='C')return cut;
  if(e.key==='v'||e.key==='V')return pick;
  if(e.key==='f'||e.key==='F')return single;
}
window.addEventListener('keyup',e=>strokeKey(e)?.classList?.remove('pressed'));
window.addEventListener('blur',()=>{
  for(const button of instruments.keys())button.classList?.remove('pressed');
});
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  const button=strokeKey(e);
  if(!button||e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[role="textbox"]'))return;
  e.preventDefault();
  button.classList?.add('pressed');
  stroke(button);
});
document.querySelectorAll('nav a').forEach((link,i)=>{
  link.addEventListener('focus',()=>{if(link.matches(':focus-visible')){tx=(i-1.5)*.47;ty=-.84}});
  link.addEventListener('blur',center);
});
function frame(now){
  const elapsed=Math.max(0,(now-prev)*.001);
  if(flight&&(!draw||reduced.matches))resetFlight();
  const dt=Math.min(.06,elapsed);prev=now;time+=dt;
  pluck.update();
  idle();
  const speed=mobile?(pointer!==null||time<holdUntil?12:tilt?7:3.15):8.4;
  const smoothing=1-Math.exp(-dt*speed);
  x+=(tx-x)*smoothing;y+=(ty-y)*smoothing;
  const calm=reduced.matches;
  const age=time-hit;
  const jump=age<.26?Math.sin(Math.PI*age/.26)*Math.exp(-age*5):0;
  const wave=calm?0:Math.sin(time*1.48);
  const yaw=.13+x*(calm?.16:.54);
  const pitch=-.11+y*(calm?.1:.38);
  // Keep the neck close to ten degrees on screen even when the perspective changes.
  const incline=10*Math.PI/180+.009*wave+.025*y+.012*x+(calm?0:(tall.matches?.04:.1)*jump);
  const roll=Math.atan((Math.tan(incline)*Math.cos(yaw)+Math.sin(yaw)*Math.sin(pitch))/Math.cos(pitch));
  const hover=!flight?1:flight.phase==='return'?smooth(flight.rise/riseTime):(flight.fade||0);
  const lift=calm?0:hover*(wave*.012+jump*.055);
  if(draw){
    const goal=spinPose.face(yaw,pitch,roll);
    if(!flight&&orbit&&!spin.held&&!spin.moving&&time>=orbit.until){
      orbit.pose=spinPose.settle(orbit.pose,goal,calm?1:1-Math.exp(-dt*5));
      if(orbit.pose===goal)orbit=null;
    }
    currentPose=flight?animateThrow(now,goal):(orbit?.pose||goal);
    if(flight?.world){
      const f=flight,held=f.phase==='held';
      const packet=window.guitarStreet.update(f,held?currentPose:goal,held,draw.project);
      if(packet){
        const [sx,sy,scale]=packet.rect;
        currentPose=packet.camera.pose;
        stage.style.opacity='0';
        shade.style.visibility='hidden';
        stage.style.transform='translate(-50%,-50%) translate('+(sx-f.cx)+'px,'+(sy-f.cy)+'px) scale('+scale+')';
        requestAnimationFrame(frame);return
      }
      resetFlight();currentPose=goal;
    }
    if(flight?.burst){
      const a=flight.burst.overlay;
      if(a?.neck.alpha>.001){
        draw(currentPose,null,null,a.neck);
        stage.style.transform='translate(-50%,-50%) translate('+a.x+'px,'+a.y+'px) scale('+a.zoom+')';
        stage.style.opacity='1';
      }else stage.style.opacity='0';
      shade.style.visibility='hidden';
      requestAnimationFrame(frame);return;
    }
    // Keep the last WebGL frame during subpixel idle motion. The CSS
    // float and shadow still advance on every frame. Compare against the
    // last drawn pose so small movements accumulate rather than disappear.
    const width=canvas.width;
    const reuse=mobile&&paintedPose&&width===paintedWidth&&!flight&&!orbit&&
      !spin.held&&currentPose.every((v,i)=>Math.abs(v-paintedPose[i])*width<.25);
    if(!reuse){
      draw(currentPose,flight?.bounds);
      paintedPose=currentPose;paintedWidth=width;
    }
    if(!still.hidden){
      still.hidden=true;
      performance.mark?.('guitarkun-first-3d-frame');
    }
  }else {
    still.hidden=false;
    still.style.transform='rotateY('+x*26+'deg) rotateX('+(-y*18)+'deg) rotate('+(.195-incline)+'rad)';
  }
  if(flight&&(flight.phase==='held'||flight.phase==='return')){
    const f=flight,b=f.bounds,hw=f.w/2,hh=f.h/2;
    f.x=Math.max(2-f.cx-b.left*hw+(2-f.vanX)*f.z,Math.min(innerWidth-2-f.cx-b.right*hw+(innerWidth-2-f.vanX)*f.z,f.x));
    f.y=Math.max(2-f.cy-b.top*hh+(2-f.vanY)*f.z,Math.min(f.floor-f.cy-b.bottom*hh,f.y));
  }
  const f=flight,scale=f?.scale??1,far=1-scale;
  const fx=f?f.x*scale+(f.vanX-f.cx)*far:0;
  const fy=f?f.y*scale+(f.vanY-f.cy)*far:0;
  const groundY=f?(f.vanY-f.floor)*far:0;
  let shadowX=fx+innerWidth*.05*far,shadowY=groundY;
  let footprint='';
  if(f?.landed&&f.rise<.38){
    // Match the contact shadow to the projected neck and body, including
    // foreshortening when the headstock points into the crossing.
    const blend=smooth((f.age-f.landed-.14)/.32)*(1-smooth(f.rise/.38));
    const [a,b,c,d]=f.path[f.path.length-1].pose;
    const ux=1-2*(b*b+c*c),uy=2*(a*b+d*c),uz=2*(a*c-d*b);
    const slope=-(uy+.052*.43*uz);
    const tilt=Math.atan(slope/(ux||1e-8))*blend;
    const length=Math.hypot(ux,slope);
    const offset=f.w*scale*(.25*(f.bounds.left+f.bounds.right)-.085*ux);
    shadowX+=blend*(offset+.05*innerWidth*scale);
    shadowY-=blend*f.h*scale*.16*(f.bounds.bottom-f.bounds.top);
    footprint=' rotate('+tilt+'rad) scale('+(1+blend*(1.23*length-.93))+','+(1-.24*blend)+')';
  }
  const height=f?clamp((groundY-fy)/innerHeight):0;
  const grounded=f?.phase==='rest'||f?.phase==='roll';
  const glass=f?.glass;
  stage.style.transform='translate(-50%,'+(-50-lift*160)+'%)'+
    (glass?' translate('+(fx+glass.dx)+'px,'+(fy+glass.dy)+'px) scale('+glass.sx+','+glass.sy+')':
     f?' translate('+fx+'px,'+fy+'px) scale('+scale+')':'');
  canvas.style.filter=far>.08?'blur('+(1.6*far**2/scale).toFixed(2)+'px) saturate('+(1-.14*far)+')':'';
  shade.style.transform='translate(-50%,-50%) translate('+shadowX+'px,'+shadowY+'px) scale('+
    ((1-lift*1.62-Math.abs(x)*.08*hover)*scale*(1-height*.62))+')'+footprint;
  const streetShadow=!f && window.guitarStreet?.hasFloor;
  shade.style.opacity=streetShadow?'0':String((glass?.fade??f?.fade??1)*(grounded?1:Math.min(1,.9-lift*4-height)));
  requestAnimationFrame(frame);
}
async function startModel(){
  try{
    const source=await readGuitarkun();
    homeFinish=makeFinish(source);
    homeFinish.apply(homeColor,homeWood);
    draw=await openModel(canvas,source);
    streetSource=source;
    window.guitarStreet?.bind(source);
    paintedPose=null;
  }catch(e){console.warn('静止画で表示します',e)}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();draw=null});
canvas.addEventListener('webglcontextrestored',startModel);
startModel();requestAnimationFrame(frame);
