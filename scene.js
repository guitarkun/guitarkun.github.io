'use strict';
const canvas=document.querySelector('canvas'),still=document.querySelector('#still');
const stage=document.querySelector('#stage'),shade=document.querySelector('#shade');
const play=document.querySelector('#play'),sound=document.querySelector('#sound');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tall=matchMedia('(max-aspect-ratio:4/5)');
let draw=null,tx=0,ty=0,x=0,y=0,time=0,prev=0,hit=-10;
let note=0;
// Adapted from Fret Atlas, Strat neck + middle. EGFxSet © 2022 Hegel Pedroza,
// Gerardo Meza and Iran R. Roman. https://doi.org/10.5281/zenodo.7044411
// CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
// Trimmed, level matched and tuned FLACs. Neighbouring frets are transposed at playback.
const pluck=(()=>{
  let ctx,bus,master,ready,bank,active=false,generation=0;
  const voices=new Map(),takes=new Map();
  const load=()=>fetch('strat.json').then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.json()});
  let raw=load().catch(()=>null);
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
    postAmp.connect(limiter).connect(master).connect(ctx.destination);
    const echo=ctx.createDelay(),send=ctx.createGain(),tone=ctx.createBiquadFilter();
    echo.delayTime.value=.29;send.gain.value=.13;tone.type='lowpass';tone.frequency.value=4200;
    postAmp.connect(send).connect(echo).connect(tone).connect(limiter);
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
  }
  function status(on){
    active=on;
    sound.setAttribute('aria-pressed',String(on));
    const label=document.documentElement.lang==='en'
      ? (on?'Turn guitar sound off':'Turn guitar sound on')
      : (on?'ギターの音をオフにする':'ギターの音をオンにする');
    sound.setAttribute('aria-label',label);
    sound.querySelector('b').textContent=on?'ON':'OFF';

  }
  async function startSound(preview=false){
    const token=++generation;
    if(active&&!preview){
      status(false);master.gain.setTargetAtTime(0,ctx.currentTime,.006);
      for(const v of voices.values())damp(v,ctx.currentTime);
      voices.clear();
      return;
    }
    try{
      if(!ctx)connect();
      status(true);
      const resumed=ctx.resume();
      if(!ready)ready=prepare().catch(err=>{ready=null;throw err});
      await Promise.all([resumed,ready,ToneRig.ready()]);
      if(token!==generation)return;
      master.gain.setTargetAtTime(.84,ctx.currentTime,.005);
      if(preview){
        for(const voice of voices.values())damp(voice,ctx.currentTime);
        voices.clear();
        takes.clear();
      }
      const t=ctx.currentTime+(preview?.024:.012);
      [48,55,59,64].forEach((midi,i)=>play(midi,t+i*.052,.151*3.6));
      hit=time;
    }catch(err){
      if(token===generation)status(false);
      if(preview)throw err;
      console.warn('ストラト音源を再生できませんでした',err);
    }
  }
  sound.addEventListener('click',()=>startSound(false));
  const trigger=midi=>{
    if(!active||!bank)return;
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    play(midi,ctx.currentTime+.009,.21*3.6);
  };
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
let orbit=null;
const spin=attachSpin(play,()=>stage.clientWidth,(dx,dy)=>{
  if(!draw)return;
  if(!orbit)orbit={yaw:currentYaw,pitch:currentPitch,roll:currentRoll};
  orbit.yaw=(orbit.yaw+dx)%(Math.PI*2);
  orbit.pitch=Math.max(-.23,Math.min(.23,orbit.pitch+dy));
  orbit.roll=Math.PI/18+(orbit.roll-Math.PI/18)*Math.exp(-Math.hypot(dx,dy)*4);
  orbit.until=time+1.65;
});
let currentYaw=.13,currentPitch=-.11,currentRoll=Math.PI/18;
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
  link.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')pluck([52,59,64,68][i])});
  link.addEventListener('focus',()=>{if(link.matches(':focus-visible')){tx=(i-1.5)*.47;ty=-.84}});
  link.addEventListener('blur',center);
});
function frame(now){
  const dt=Math.min(.06,(now-prev)*.001);prev=now;time+=dt;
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
  stage.style.transform='translate(-50%,'+(-50-lift*160)+'%)';
  shade.style.transform='translate(-50%,-50%) scale('+(1-lift*1.62-Math.abs(x)*.08)+')';
  shade.style.opacity=String(.9-lift*4);
  if(draw){
    if(orbit&&!spin.dragging&&!spin.moving&&time>=orbit.until){
      const delta=Math.atan2(Math.sin(yaw-orbit.yaw),Math.cos(yaw-orbit.yaw));
      const ease=calm?1:1-Math.exp(-dt*5);
      orbit.yaw+=delta*ease;
      orbit.pitch+=(pitch-orbit.pitch)*ease;
      orbit.roll+=(roll-orbit.roll)*ease;
      if(Math.abs(delta)<.003&&Math.abs(orbit.pitch-pitch)<.003&&Math.abs(orbit.roll-roll)<.003)orbit=null;
    }
    currentYaw=orbit?.yaw??yaw;
    currentPitch=orbit?.pitch??pitch;
    currentRoll=orbit?.roll??roll;
    draw(currentYaw,currentPitch,currentRoll);
    still.hidden=true;
  }else {
    still.hidden=false;
    still.style.transform='rotateY('+x*26+'deg) rotateX('+(-y*18)+'deg) rotate('+(.195-incline)+'rad)';
  }
  requestAnimationFrame(frame);
}
function startModel(){
  openModel(canvas).then(fn=>{draw=fn}).catch(e=>console.warn('静止画で表示します',e));
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();draw=null});
canvas.addEventListener('webglcontextrestored',startModel);
startModel();requestAnimationFrame(frame);
