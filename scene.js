'use strict';
const canvas=document.querySelector('canvas'),still=document.querySelector('#still');
const stage=document.querySelector('#stage'),shade=document.querySelector('#shade');
const play=document.querySelector('#play'),sound=document.querySelector('#sound');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tall=matchMedia('(max-aspect-ratio:4/5)');
let draw=null,tx=0,ty=0,x=0,y=0,time=0,prev=0,hit=-10;
let note=0;

// Use the signed arc of the same gesture for both the 3D pose and the
// speaker, including vertical and diagonal flicks and their inertial tail.
function attachRotary(ctx,input,output){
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
        await ctx.audioWorklet.addModule('rotary.js?v=dual1');
        node=new AudioWorkletNode(ctx,'guitarkun-cabinet',{
          numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],
          channelCount:2,channelCountMode:'explicit'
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

// Adapted from Fret Atlas, Strat neck + middle. EGFxSet © 2022 Hegel Pedroza,
// Gerardo Meza and Iran R. Roman. https://doi.org/10.5281/zenodo.7044411
// CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Trimmed, level matched and tuned FLACs. Neighbouring frets are transposed at playback.
const pluck=(()=>{
  let ctx,bus,master,ready,bank,rotary,active=true,live=false,generation=0;
  const echoSeconds=.29;
  let ringingUntil=0;
  const voices=new Map(),takes=new Map();
  const load=(priority='high')=>fetch('strat.json',{priority}).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.json()});
  let raw;
  // Give the scene the first round of bandwidth. An early gesture starts
  // preparation synchronously, without waiting for the load event.
  window.addEventListener('load',()=>{
    if(active && !ready && !bank)raw=load('low').catch(()=>null);
  },{once:true});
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
  async function decodeTake(encoded,context) {
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const buffer=await context.decodeAudioData(bytes.buffer);
    return {buffer,offset:pickStart(buffer)};
  }
  async function prepare(){
    const source=(await raw)||await load();
    const all=await Promise.all(Object.entries(source).map(async ([pitch,{wire,data}])=>({
      root:Number(pitch),wire,...await decodeTake(data,ctx)
    })));
    const map=new Map();
    for(const base of all){
      const group=all.filter(p=>p.wire===base.wire&&Math.abs(p.root-base.root)<=1);
      group.sort((a,b)=>Math.abs(a.root-base.root)-Math.abs(b.root-base.root));
      map.set(base.root,group);
    }
    bank=map;raw=null;
  }
  function connect(){
    ctx=new (window.AudioContext||window.webkitAudioContext)();
    bus=ctx.createBiquadFilter();bus.type='highpass';bus.frequency.value=24;bus.Q.value=.707;
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-4;limiter.knee.value=3;limiter.ratio.value=8;
    limiter.attack.value=.003;limiter.release.value=.12;
    master=ctx.createGain();master.gain.value=0;
    const postAmp=ctx.createGain();
    ToneRig.attach(ctx,bus,postAmp);
    const mix=ctx.createGain();
    postAmp.connect(mix);
    rotary=attachRotary(ctx,mix,limiter);
    limiter.connect(master).connect(ctx.destination);
    const echo=ctx.createDelay(),send=ctx.createGain(),tone=ctx.createBiquadFilter();
    echo.delayTime.value=echoSeconds;send.gain.value=.13;tone.type='lowpass';tone.frequency.value=4200;
    postAmp.connect(send).connect(echo).connect(tone).connect(mix);
  }
  function damp(v,t){
    v.gate.gain.setValueAtTime(1,t);
    v.gate.gain.linearRampToValueAtTime(0,t+.018);
    v.source.stop(t+.019);
  }
  function play(midi,at,level){
    const group=bank.get(midi);
    if(!group)return;
    const index=takes.get(midi)||0;
    const {wire,buffer,offset,root}=group[index];
    takes.set(midi,(index+1)%group.length);
    if(voices.has(wire))damp(voices.get(wire),at);
    const source=ctx.createBufferSource(),env=ctx.createGain(),gate=ctx.createGain();
    source.buffer=buffer;
    const speed=2**((midi-root)/12);
    source.playbackRate.value=speed;
    const duration=Math.min(1.65,(buffer.duration-offset)/speed),end=at+duration;
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(level,at+.0008);
    env.gain.setValueAtTime(level,end-Math.min(.085,duration*.22));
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
    active=on;
    if(!on){live=false;ringingUntil=0;rotary?.reset()}
    sound.setAttribute('aria-pressed',String(on));
    const label=document.documentElement.lang==='en'
      ? (on?'Turn guitar sound off':'Turn guitar sound on')
      : (on?'ギターの音をオフにする':'ギターの音をオンにする');
    sound.setAttribute('aria-label',label);
    sound.querySelector('b').textContent=on?'ON':'OFF';

  }
  // Default ON is an armed state. Unlock on user input without playing
  // a startup chord or queuing hover sounds behind the autoplay policy.
  async function enable(token){
    if(!ctx)connect();
    const resumed=ctx.resume();
    if(!ready)ready=prepare().catch(err=>{ready=null;throw err});
    await Promise.all([resumed,ready,ToneRig.ready(),rotary.ready]);
    if(token!==generation||!active)return false;
    master.gain.setTargetAtTime(.84,ctx.currentTime,.005);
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
      if(!await enable(token))return;
      if(preview){
        for(const voice of voices.values())damp(voice,ctx.currentTime);
        voices.clear();
        takes.clear();
      }
      const t=ctx.currentTime+(preview?.024:.012);
      [48,55,59,64].forEach((midi,i)=>play(midi,t+i*.052,.151*3.6));
      hit=time;
    }catch(err){
      fail(token,err);
      if(preview)throw err;
    }
  }
  sound.addEventListener('click',()=>startSound(false));
  window.addEventListener('pointerup',e=>{
    if(!active||ctx||e.target?.closest?.('#sound'))return;
    const token=generation;
    enable(token).catch(err=>fail(token,err));
  },{once:true});
  const trigger=async midi=>{
    if(!active)return;
    const token=generation;
    try{
      if(!live||ctx.state!=='running'){
        if(!await enable(token))return;
      }
      play(midi,ctx.currentTime+.009,.21*3.6);
    }catch(err){fail(token,err)}
  };
  trigger.hover=midi=>{
    if(live&&ctx.state==='running')trigger(midi);
  };
  // A palm-muted rake from the existing Strat attacks. Keep it separate
  // from held notes so contact never cuts a ringing string short.
  trigger.knock=force=>{
    if(!active||!live||ctx.state!=='running')return;
    const at=ctx.currentTime+.003;
    for(const [i,midi] of [48,55,59].entries()){
      const sample=bank.get(midi)?.[0];
      if(!sample)continue;
      const {buffer,offset}=sample;
      const src=ctx.createBufferSource(),env=ctx.createGain();
      const t=at+i*.005,level=(.08+.18*force)*(1-i*.22);
      src.buffer=buffer;
      src.playbackRate.value=.8+.18*force;
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(level,t+.001);
      env.gain.exponentialRampToValueAtTime(.0001,t+.062+.028*force);
      src.connect(env).connect(bus);
      src.onended=()=>{src.disconnect();env.disconnect()};
      src.start(t,offset);src.stop(t+.095);
    }
  };
  trigger.rotate=(dx,dy)=>{
    if(live&&ctx.currentTime<ringingUntil)rotary.move(dx,dy);
  };
  trigger.update=()=>{if(live)rotary.update()};
  trigger.preview=()=>startSound(true);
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
let homeColor,homeWood,homeFinish;
connectFinish('home',()=>({color:homeColor,wood:homeWood}),(color,wood)=>{
  homeColor=color;homeWood=wood;
  homeFinish?.apply(color,wood);
});
// A brisk flick launches the home mascot. A slow drag, short turn or
// release after braking still only rotates it. All velocities are px/s.
let flight=null;
function toss(vx,vy,distance){
  const w=stage.clientWidth,speed=Math.hypot(vx,vy);
  if(!draw||!w||reduced.matches||distance<Math.max(32,Math.min(100,.1*w))||
    speed<Math.min(2100,2.2*w))return;
  const unit=Math.min(w,innerHeight*1.2);
  const gain=Math.min(1.05,3.1*unit/speed);
  flight={x:flight?.x||0,y:flight?.y||0,scale:flight?.scale||1,
    vx:vx*gain,vy:vy*gain,age:0,lastHit:-1,unit,w,h:stage.clientHeight,
    cx:stage.offsetLeft,cy:stage.offsetTop,bounds:{}};
}
function resetFlight(){flight=null}
window.addEventListener('resize',resetFlight);
window.addEventListener('blur',resetFlight);
document.addEventListener('visibilitychange',resetFlight);
play.addEventListener('pointerdown',e=>{
  if(flight&&e.isPrimary&&e.button===0){
    flight.vx=flight.vy=0;
    flight.age=1.2;
  }
});
function advanceFlight(dt,lift){
  const f=flight;
  if(!f)return;
  if(!draw||reduced.matches){resetFlight();return}
  if(!spin.held)f.age+=dt;
  const returning=f.age>=1.2;
  // Ease slightly into the distance to leave room on narrow screens.
  if(!spin.held){
    const target=returning?1:(tall.matches?.70:.83);
    f.scale+=(target-f.scale)*(1-Math.exp(-dt*(returning?6:16)));
    if(returning){
      // Critically damped spring, integrated exactly over this frame.
      const k=8,decay=Math.exp(-k*dt);
      const ax=f.vx+k*f.x,ay=f.vy+k*f.y;
      f.x=(f.x+ax*dt)*decay;f.y=(f.y+ay*dt)*decay;
      f.vx=(f.vx-k*ax*dt)*decay;f.vy=(f.vy-k*ay*dt)*decay;
      if(f.age>2.9){resetFlight();return}
    }else{
      const decay=Math.exp(-1.25*dt),step=(1-decay)/1.25;
      f.x+=f.vx*step;f.y+=f.vy*step;
      f.vx*=decay;f.vy*=decay;
    }
  }
  const b=f.bounds,hw=f.w*f.scale/2,hh=f.h*f.scale/2;
  const cy=f.cy-lift*1.6*f.h;
  const left=2-f.cx-b.left*hw,right=innerWidth-2-f.cx-b.right*hw;
  const top=2-cy-b.top*hh,bottom=innerHeight-2-cy-b.bottom*hh;
  let impact=0;
  if((f.x<left&&f.vx<0)||(f.x>right&&f.vx>0)){
    impact=Math.abs(f.vx);f.vx*=-.68;
  }
  if((f.y<top&&f.vy<0)||(f.y>bottom&&f.vy>0)){
    impact=Math.max(impact,Math.abs(f.vy));f.vy*=-.68;
  }
  f.x=Math.max(left,Math.min(right,f.x));
  f.y=Math.max(top,Math.min(bottom,f.y));
  if(!returning&&impact>.22*f.unit&&f.age-f.lastHit>.11){
    f.lastHit=f.age;
    pluck.knock(Math.min(1,impact/(2.5*f.unit)));
  }
}
let orbit=null,currentPose=spinPose.face();
const spin=attachSpin(play,()=>stage.clientWidth,(dx,dy)=>{
  if(!draw)return;
  pluck.rotate(dx,dy);
  orbit={pose:spinPose.turn(orbit?.pose||currentPose,dx,dy),until:time+1.65};
},toss);
function follow(e){
  if(spin.dragging)return;
  if(!e.isPrimary||e.target?.closest?.('#tone-panel,#brand,#sound'))return;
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
play.addEventListener('click',()=>{if(orbit)orbit.until=0;hit=time;pluck([52,59,64,66,68,71,68,64][note++%8])});
document.querySelectorAll('nav a').forEach((link,i)=>{
  link.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')pluck.hover([52,59,64,68][i])});
  link.addEventListener('focus',()=>{if(link.matches(':focus-visible')){tx=(i-1.5)*.47;ty=-.84}});
  link.addEventListener('blur',center);
});
function frame(now){
  const dt=Math.min(.06,(now-prev)*.001);prev=now;time+=dt;
  pluck.update();
  idle();
  const speed=mobile?(pointer!==null||time<holdUntil?12:tilt?7:3.15):8.4;
  const smoothing=1-Math.exp(-dt*speed);
  x+=(tx-x)*smoothing;y+=(ty-y)*smoothing;
  const calm=reduced.matches;
  const age=time-hit;
  const jump=age<.63?Math.pow(Math.sin(Math.PI*age/.63),2):0;
  const wave=calm?0:Math.sin(time*1.48);
  const yaw=.13+x*(calm?.16:.54);
  const pitch=-.11+y*(calm?.1:.38);
  // Keep the neck close to ten degrees on screen even when the perspective changes.
  const incline=10*Math.PI/180+.009*wave+.025*y+.012*x+(calm?0:(tall.matches?.04:.1)*jump);
  const roll=Math.atan((Math.tan(incline)*Math.cos(yaw)+Math.sin(yaw)*Math.sin(pitch))/Math.cos(pitch));
  const lift=calm?0:wave*.012+jump*.055;
  if(draw){
    const goal=spinPose.face(yaw,pitch,roll);
    if(orbit&&!spin.held&&!spin.moving&&(time>=orbit.until||flight?.age>=1.2)){
      orbit.pose=spinPose.settle(orbit.pose,goal,calm?1:1-Math.exp(-dt*5));
      if(orbit.pose===goal)orbit=null;
    }
    currentPose=orbit?.pose||goal;
    draw(currentPose,flight?.bounds);
    if(!still.hidden){
      still.hidden=true;
      performance.mark?.('guitarkun-first-3d-frame');
    }
  }else {
    still.hidden=false;
    still.style.transform='rotateY('+x*26+'deg) rotateX('+(-y*18)+'deg) rotate('+(.195-incline)+'rad)';
  }
  advanceFlight(dt,lift);
  const fx=flight?.x||0,fy=flight?.y||0,scale=flight?.scale||1;
  const height=flight?clamp(-fy/innerHeight):0;
  stage.style.transform='translate(-50%,'+(-50-lift*160)+'%)'+
    (flight?' translate('+fx+'px,'+fy+'px) scale('+scale+')':'');
  shade.style.transform='translate(-50%,-50%) translateX('+fx+'px) scale('+
    ((1-lift*1.62-Math.abs(x)*.08)*scale*(1-height*.62))+')';
  shade.style.opacity=String(Math.min(1,.9-lift*4-height));
  requestAnimationFrame(frame);
}
async function startModel(){
  try{
    const source=await readGuitarkun();
    homeFinish=makeFinish(source);
    homeFinish.apply(homeColor,homeWood);
    draw=await openModel(canvas,source);
  }catch(e){console.warn('静止画で表示します',e)}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();draw=null});
canvas.addEventListener('webglcontextrestored',startModel);
startModel();requestAnimationFrame(frame);
