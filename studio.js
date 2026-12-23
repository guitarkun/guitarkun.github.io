'use strict';
(()=>{
 const get=s=>document.querySelector(s);
 const en=document.documentElement.lang==='en';
 const canvas=get('#viewer'),link=get('#download'),hint=get('.hint span');
 const reset=get('.reset');
 const samples=[...document.querySelectorAll('input[name=color]')];
 const woodButtons=[...document.querySelectorAll('input[name=wood]')];
 const white='#f8fafd',originalWood='maple',originalFile='Guitarkun_v02.glb';
 let color=white,wood=originalWood,finish,source,draw,blobURL;
 let pose=spinPose.face();
 const label=get('#download-label'),original=get('#original'),defaultLabel=label.textContent;
 const notice=get('.hint');
 let facing=0;
 function front(){
   spin.stop();cancelAnimationFrame(facing);
   const initial=pose,goal=spinPose.face(),start=performance.now();
   function go(now){
     const t=reduced.matches?1:Math.max(0,Math.min(1,(now-start)/390));
     pose=spinPose.settle(initial,goal,1-(1-t)**3);render();
     if(t<1&&pose!==goal)facing=requestAnimationFrame(go);
   }
   go(start);
 }
 canvas.addEventListener('pointerdown',()=>cancelAnimationFrame(facing));
 function render(){if(draw)draw(pose)}
 function rotate(dx,dy){
   if(paintFrame){stopEffect();finish.apply(color,wood)}
   cancelAnimationFrame(facing);pose=spinPose.turn(pose,dx,dy);
   render();
 }
 const spin=attachSpin(canvas,()=>canvas.clientWidth,rotate);
 canvas.addEventListener('dblclick',front);
 canvas.addEventListener('keydown',e=>{
   const arrows={ArrowLeft:[-.18,0],ArrowRight:[.18,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
   if(e.key==='Home')front();
   else if(arrows[e.key]){spin.stop();rotate(...arrows[e.key])}
   else return;
   e.preventDefault();
 });
 const panel=get('.panel'),undo=get('#undo'),colorName=get('#color-name');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 // Fetch only in the studio. Unlock audio on a real change and schedule on
 // the audio clock, without waiting for a frame to cross the impact time.
 const cues=(()=>{
   const Context=window.AudioContext||window.webkitAudioContext;
   let context,output,voice,serial=0;
   function clip(url,attack,multiplier){
     const bytes=Context&&fetch(url,{priority:'low'}).then(r=>{
       if(!r.ok)throw Error(url);
       return r.arrayBuffer();
     }).catch(()=>null);
     let decoded;
     return {attack,multiplier,buffer(){
       return decoded??=bytes.then(data=>data&&context.decodeAudioData(data));
     }};
   }
   const splat=clip('paint-splat.mp3',.010,2),pop=clip('transform-pop.mp3',.030,1);
   function stop(){
     serial++;
     if(!voice)return;
     const {source,gain}=voice;
     voice=null;
     const now=context.currentTime;
     gain.gain.setTargetAtTime(0,now,.003);
     source.stop(now+.014);
   }
   async function play(special,due){
     stop();
     if(muted||!Context||document.hidden)return;
     const token=serial,clip=special?pop:splat;
     try{
       if(!context){
         context=new Context({latencyHint:'interactive'});
         output=soundOutput.guard(context,matchMedia('(pointer: coarse)').matches);
         const master=context.createGain();
         master.gain.value=soundOutput.master;
         output.connect(master).connect(context.destination);
       }
       const [buffer]=await Promise.all([clip.buffer(),context.resume()]);
       if(!buffer||token!==serial||muted||document.hidden)return;
       const now=performance.now();
       if(now>due+100)return; // Don't replay a stale cue after slow loading.
       const clock=context.currentTime,stamp=context.getOutputTimestamp?.();
       const measured=stamp?.performanceTime?stamp.performanceTime+1000*(clock-stamp.contextTime)-now:0;
       const latency=measured>0&&measured<250?measured/1000:(context.baseLatency||0)+(context.outputLatency||0);
       const lead=(due-now)/1000-Math.max(0,latency-.008)-clip.attack;
       const source=context.createBufferSource(),gain=context.createGain();
       source.buffer=buffer;
       gain.gain.value=soundOutput.impact*clip.multiplier;
       source.connect(gain).connect(output);
       source.onended=()=>{
         if(voice?.source===source)voice=null;
         source.disconnect();gain.disconnect();
       };
       source.start(clock+Math.max(0,lead),Math.min(Math.max(0,-lead),clip.attack*.75));
       voice={source,gain};
     }catch(err){console.warn('Outfit sound unavailable',err)}
   }
   return {play,stop};
 })();
 let muted=false;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cues.stop()});
 const historyStack=[];
 let feedback,paintFrame=0;
 function clearURL(){
   if(blobURL){URL.revokeObjectURL(blobURL);blobURL=null}
 }
 function downloadState(state,text){
   clearTimeout(feedback);
   link.dataset.state=state;
   label.textContent=text;
 }
 function normalLabel(){
   downloadState('ready',original.hidden?defaultLabel:(en?'Download this 3D model':'この姿の3Dモデルをダウンロード'));
 }
 function refreshDownload(){
   try{
     const standard=color===white&&wood===originalWood;
     original.hidden=standard;
     if(standard){
       link.href=originalFile;link.download=originalFile;
       clearURL();
     }else{
       const next=URL.createObjectURL(finish.exportGLB(color,wood));
       link.href=next;link.download='Guitarkun_v02_'+(color.startsWith('#')?color.slice(1).toUpperCase():color)+'_'+wood+'.glb';
       clearURL();blobURL=next;
     }
     link.removeAttribute('aria-disabled');
     link.removeAttribute('role');link.removeAttribute('tabindex');
     normalLabel();
   }catch{
     original.hidden=false;
     link.removeAttribute('href');link.setAttribute('role','button');link.tabIndex=0;
     link.removeAttribute('aria-disabled');
     link.removeAttribute('role');link.removeAttribute('tabindex');
     downloadState('error',en?'Export failed · Retry':'作成できませんでした。再試行');
   }
 }
 link.addEventListener('click',e=>{
   if(link.dataset.state==='error'){
     e.preventDefault();
     refreshDownload();
     if(link.href)link.click()
     return;
   }
   if(!link.href||link.dataset.state==='sent'){e.preventDefault();return}
   // A browser download can be canceled later. Confirm only the handoff.
   downloadState('sent',en?'Download started':'ダウンロードを開始しました');
   feedback=setTimeout(normalLabel,1600);
 });
 link.addEventListener('keydown',e=>{
   if(link.dataset.state==='error'&&['Enter',' '].includes(e.key)){e.preventDefault();link.click()}
 });
 function syncInputs(){
   const tone={glass:'#b7e6f5',metal:'#aab5ca',hologram:'#c3acff'}[color];
   panel.style.setProperty('--choice',tone||color);
   panel.style.setProperty('--badge',tone?'url(#'+color+')':color);
   panel.style.setProperty('--on-paint',color==='#343746'?'white':'var(--ink)');
   const i=samples.findIndex(el=>el.value===color);
   panel.style.setProperty('--focus',(13+74*(i%5)/4)+'%');
   colorName.textContent=tone?'':samples[i]?.getAttribute('aria-label')||'';
   for(const radio of samples)radio.checked=radio.value===color;
   for(const radio of woodButtons)radio.checked=radio.value===wood;
   undo.disabled=!historyStack.length;
 }
 // Draw in preview coordinates, with extra room for falling paint and smoke.
 const fx=get('#effects');
 const pen=fx?.getContext?.('2d');
 const unit=x=>Math.max(0,Math.min(1,x));
 const ease=x=>1-(1-unit(x))**3;
 const smooth=x=>unit(x)**2*(3-2*unit(x));
 const tau=Math.PI*2;
 function stopEffect(){
   cues.stop();
   cancelAnimationFrame(paintFrame);paintFrame=0;
   if(source?.coating)source.coating.wash=null;
   canvas.style.opacity='';canvas.style.transform='';
   if(fx)fx.hidden=true;
 }
 function oval(x,y,w,h,angle,fill){
   pen.beginPath();pen.ellipse(x,y,w,h,angle,0,tau);
   pen.fillStyle=fill;pen.fill();
 }
 function bead(x,y,r,stretch,angle,ink){
   pen.save();pen.translate(x,y);pen.rotate(angle);
   pen.scale(1,stretch);
   oval(0,0,r,r,0,ink);
   if(r>5){
     pen.beginPath();pen.arc(0,0,r*.82,.05,2.6);
     pen.strokeStyle='#22064132';pen.lineWidth=r*.21;pen.stroke();
     oval(-.27*r,-.49*r,.34*r,.15*r,-.55,'#ffffffbb');
   }
   pen.restore();
 }
 // A connected splash crown breaks into separate ballistic drops.
 function paintBurst(t,points,ink,rand){
   const [x,y]=points.hit;
   if(t<0){
     const q=unit(-t/.145);
     for(let j=5;j>=0;j--){
       const v=q+.048*j;
       bead(x+470*v,y-325*v+62*v*v,40/(1+j*.55),1.8,1.04,ink);
     }
     return;
   }
   const open=ease(t/.168),close=smooth((t-.093)/.23);
   if(close<1){
     pen.save();pen.translate(x,y+370*t*t);pen.scale(1,.79);
     pen.globalAlpha=1-close;
     const r=(47+98*open)*(1-close*.32);
     const fill=pen.createLinearGradient(0,-r,0,r);
     fill.addColorStop(0,'#ffffffae');fill.addColorStop(.35,ink);fill.addColorStop(1,ink);
     pen.fillStyle=ink;pen.beginPath();
     for(let i=0;i<14;i++){
       const a=tau*i/14,b=a+.21,c=tau*(i+1)/14;
       const l=r*(1.24+rand()*.93);
       const px=Math.cos(b)*l,py=Math.sin(b)*l;
       if(!i)pen.moveTo(r,0);
       pen.bezierCurveTo(r*Math.cos(a)-21*Math.sin(a),r*Math.sin(a)+21*Math.cos(a),
         px*.82+22*Math.sin(b),py*.82-22*Math.cos(b),px+9*Math.sin(b),py-9*Math.cos(b));
       pen.quadraticCurveTo(px*1.12,py*1.12,px-9*Math.sin(b),py+9*Math.cos(b));
       pen.bezierCurveTo(px*.79-17*Math.sin(b),py*.79+17*Math.cos(b),
         r*Math.cos(c)+21*Math.sin(c),r*Math.sin(c)-21*Math.cos(c),r*Math.cos(c),r*Math.sin(c));
     }
     pen.closePath();pen.fill();pen.fillStyle=fill;pen.fill();
     pen.strokeStyle='#ffffff70';pen.lineWidth=3;pen.stroke();
     pen.restore();
   }else for(let i=0;i<14;i++)rand();
   for(let i=0;i<61;i++){
     const a=tau*(i+rand())/61,v=490+rand()*900;
     const dx=Math.cos(a)*v,dy=Math.sin(a)*v*.78-185;
     const r=3+rand()**2*14,age=t-rand()*.069;
     const life=.38+rand()*.42;
     if(age<0||age>life)continue;
     const fly=(1-Math.exp(-age*3.7))/3.7;
     const vy=dy*Math.exp(-age*3.7)+1680*age,vx=dx*Math.exp(-age*3.7);
     const fade=1-smooth((age/life-.5)*2);
     pen.globalAlpha=fade;
     bead(x+dx*fly,y+dy*fly+840*age*age,r*(.6+.4*fade),1+Math.hypot(vx,vy)*.0011,Math.atan2(-vx,vy),ink);
   }
   pen.globalAlpha=1;
   // Each hanging drop grows a thin neck, pinches off and accelerates.
   for(const [bx,by] of points.drops){
     const age=t-.15-rand()*.22,r=5+rand()*7,delay=.14+rand()*.21;
     const reach=20+rand()*43;
     if(age<=0||age>delay+.59)continue;
     const q=unit(age/delay),dt=Math.max(0,age-delay);
     const h=reach*(.3*q+.7*q*q),radius=r*ease(q*2);
     const w=(1-smooth((q-.72)/.28))*radius;
     if(w>.01){
       pen.beginPath();pen.moveTo(bx-radius*1.7,by-5);
       pen.bezierCurveTo(bx-w,by+6,bx-w*.45,by+h*.74,bx-radius*.8,by+h);
       pen.lineTo(bx+radius*.8,by+h);
       pen.bezierCurveTo(bx+w*.45,by+h*.74,bx+w,by+6,bx+radius*1.7,by-5);
       pen.closePath();pen.fillStyle=ink;pen.fill();
     }
     pen.globalAlpha=1-smooth((dt-.23)/.35);
     bead(bx,by+h+dt*140+1450*dt*dt,radius,1+q*.32+dt,0,ink);
   }
   pen.globalAlpha=1;
 }
 // Pre-render the light and shadow on each smoke billow, then reuse the
 // sprites. The large opaque centre conceals the material change.
 const smoke=[];
 function cloud(i){
   if(smoke[i])return smoke[i];
   const puff=document.createElement('canvas'),n=144;
   puff.width=puff.height=n;
   const c=puff.getContext('2d'),frame=c.createImageData(n,n),rgba=frame.data;
   // Warp the cloud boundary at several scales. Bake lighting from the
   // density gradient once, then drift these translucent wisps apart.
   const field=new Float32Array(4096);
   let seed=833+i*551;
   for(let k=0;k<field.length;k++){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     field[k]=seed/2147483648-1;
   }
   function noise(x,y){
     const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),v=smooth(y-b);
     const j=(a&63)+64*(b&63),k=(j+64)&4095;
     return (1-v)*((1-u)*field[j]+u*field[(j+1)&4095])+v*((1-u)*field[k]+u*field[(k+1)&4095]);
   }
   const density=new Float32Array(n*n);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     const u=x/n*2-1,v=y/n*2-1;
     const a=3.4*u+.72*noise(v*2,u*2),b=3.4*v+.74*noise(u*2+8,v*2);
     const swirl=.26*noise(a,b)+.13*noise(2*a,2*b)+.07*noise(4*a,4*b)+.025*noise(8*a,8*b);
     const r=Math.sqrt(u*u+v*v);
     density[y*n+x]=(.75-r+swirl)*(1-smooth((r-.81)/.19));
   }
   for(let j=0;j<n*n;j++){
     const k=j*4,d=density[j],lit=d-(density[j-6*n-3]||0);
     const shade=unit(.47+lit*1.96+.23*d-.43*(j/(n*n)-.5));
     rgba[k]=180+86*shade;
     rgba[k+1]=179+77*shade;
     rgba[k+2]=208+42*shade;
     rgba[k+3]=249*smooth(d/.26);
   }
   c.putImageData(frame,0,0);
   return smoke[i]=puff;
 }
 function blast(t,points,rand){
   const [x,y]=points.body,[nx,ny]=points.neck;
   if(t<=0)return;
   const pop=ease(t/.17),p=unit(t/.36);
   if(p<1){
     pen.save();pen.translate(x,y);pen.rotate(-.15);
     pen.globalAlpha=1-p*p;
     for(const [size,fill] of [[1,'#ff9754'],[.81,'#ffe882'],[.59,'#fffef1']]){
       pen.beginPath();
       for(let i=0;i<36;i++){
         const a=tau*i/36,r=size*pop*(i%2?178:330+95*Math.sin(11*i));
         pen.lineTo(Math.cos(a)*r*1.2,Math.sin(a)*r);
       }
       pen.closePath();pen.fillStyle=fill;pen.fill();
     }
     pen.restore();
   }
   for(let j=0;j<34;j++){
     const a=tau*(j+rand())/34,s=320+rand()*420;
     const f=(1-Math.exp(-t*4))*s;
     const r=2+rand()*5;
     if(t>.68)continue;
     pen.globalAlpha=1-smooth((t-.19)/.49);
     oval(x+Math.cos(a)*f,y+Math.sin(a)*f*.77+315*t*t,r+33*(1-p),r,a,j%3?'#fff7c7':'#ffb957');
   }
   for(let j=0;j<35;j++){
     const u=j<17?(j%6)/6:rand()*1.5-.21;
     const a=rand()*tau,r=rand()*115+22;
     const dx=(nx-x)*u,dy=(ny-y)*u;
     const size=(j<17?169:90)+rand()*72;
     const age=t-.045-.063*Math.max(u,0)-rand()*.069;
     const lift=128+rand()*194,life=.64+rand()*.35;
     if(age<=0||age>life)continue;
     const grow=ease(age/.214),fade=smooth((age/life-.39)/.61);
     const radius=size*grow*(1+.3*age-.55*fade);
     const drift=grow+age*age*2.6;
     const px=x+dx*grow+Math.cos(a)*r*drift;
     const py=y+dy*grow+Math.sin(a)*r*drift-lift*age*age;
     pen.globalAlpha=.86*(1-fade)**1.65;
     pen.save();pen.translate(px,py);pen.rotate(j*2.4+age*(j%2?1:-1));
     pen.drawImage(cloud(j%3),-radius,-radius,radius*2,radius*2);
     pen.restore();
   }
   for(let j=0;j<15;j++){
     const u=rand()*1.4-.21,px=x+(nx-x)*u+88*(rand()-.5);
     const py=y+(ny-y)*u+(rand()-.5)*312-46*t;
     const q=unit((t-.52-rand()*.34)/.38);
     const r=(7+rand()*17)*Math.sin(q*Math.PI);
     if(q===0||q===1)continue;
     pen.save();pen.translate(px,py);pen.rotate(q*.55);
     pen.globalAlpha=Math.sin(q*Math.PI);pen.fillStyle='#fff';
     pen.beginPath();pen.moveTo(0,-r*1.38);
     for(let k=0;k<4;k++){pen.quadraticCurveTo(0,0,1.38*r,0);pen.rotate(tau/4)}
     pen.fill();pen.restore();
   }
   pen.globalAlpha=1;
 }
 function paint(from){
   if(!from){render();return}
   const special=!color.startsWith('#'),contact=special?.09:.145;
   if(!draw||!pen||!draw.splashPoints||reduced.matches){
     cues.play(special,performance.now());render();return;
   }
   spin.stop();
   const points=draw.splashPoints(pose);
   const scale=Math.min(1.5,Math.max(.5,canvas.clientWidth*(devicePixelRatio||1)/1000));
   fx.width=Math.round(1300*scale);fx.height=Math.round(1125*scale);
   fx.hidden=false;
   pen.setTransform(scale,0,0,scale,150*scale,250*scale);
   const seed=Math.floor(Math.random()*4294967296);
   let revealed=false;
   if(special){
     for(let j=0;j<3;j++)cloud(j);
     finish.apply(color,wood,from,0);render();
   }
   const start=performance.now();
   cues.play(special,start+1000*contact);
   function frame(now){
     const age=Math.max(0,(now-start)/1000);
     if(age>=1.48||reduced.matches||!draw){
       stopEffect();finish.apply(color,wood);render();return;
     }
     let state=seed;
     const rand=()=>(state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
     pen.clearRect(-151,-251,1302,1127);
     if(special){
       const t=age-contact;
       blast(t,points,rand);
       if(t<.23){
         const squash=.055*smooth(age/.09);
         canvas.style.transform='scale('+(1-squash+.14*ease(t/.13))+')';
         canvas.style.opacity=String(1-smooth((t-.048)/.094));
       }else{
         if(!revealed){finish.apply(color,wood);render();revealed=true}
         canvas.style.opacity=String(smooth((t-.32)/.28));
         canvas.style.transform='scale('+(1-.13*(1-ease((t-.29)/.36))+.029*Math.sin(Math.PI*unit((t-.36)/.42)))+')';
       }
     }else{
       const t=age-contact;
       paintBurst(t,points,color,rand);
       if(!revealed){
         source.coating.wash=t<.51?{from,radius:.0001+.49*smooth(t/.51)}:null;
         render();revealed=t>=.51;
       }
     }
     paintFrame=requestAnimationFrame(frame);
   }
   frame(start);
 }
 // Use the mesh at contact rather than the rectangular preview. A drag,
 // cancelled touch, scroll or tap on any control cannot close the studio.
 const background=get('main');
 let outside=null;
 background.addEventListener('pointerdown',e=>{
   outside=null;
   if(!e.isPrimary||e.button!==0||e.target.closest('.panel,a,button,input'))return;
   if(e.target===canvas){
     const guitar=!draw?.hit||draw.hit(e.clientX,e.clientY);
     if(paintFrame&&guitar){
       stopEffect();finish.apply(color,wood);render();
       return;
     }
     if(guitar)return;
   }
   outside={id:e.pointerId,x:e.clientX,y:e.clientY};
 },true);
 background.addEventListener('pointermove',e=>{
   if(outside&&Math.hypot(e.clientX-outside.x,e.clientY-outside.y)>7)outside=null;
 },true);
 background.addEventListener('pointercancel',()=>{outside=null},true);
 background.addEventListener('click',e=>{
   const tap=outside;outside=null;
   if(!tap||!e.detail||e.defaultPrevented||e.target.closest('.panel,a,button,input'))return;
   if(Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>7)return;
   if(e.target===canvas&&draw?.hit?.(e.clientX,e.clientY))return;
   get('.back').click();
 });
 window.addEventListener('pagehide',()=>{stopEffect();outside=null});
 function pulse(el,keyframes,duration){
   if(reduced.matches||!el.animate)return;
   el.getAnimations().filter(a=>a.id==='response').forEach(a=>a.cancel());
   el.animate(keyframes,{id:'response',duration,easing:'ease-out'});
 }
 function update(value,nextWood=wood,mode='select'){
   const next=value.toLowerCase(),changed=next!==color||wood!==nextWood;
   if(changed&&mode!=='restore'&&mode!=='undo'){
     historyStack.push({color,wood});
     if(historyStack.length>60)historyStack.shift();
   }
   if(paintFrame){
     stopEffect();finish.apply(color,wood);
   }
   const from=changed&&color!==next&&mode!=='restore'?finish?.snapshot():null;
   color=next;wood=nextWood;
   syncInputs();
   if(!finish)return;
   saveFinish();
   finish.apply(color,wood);
   refreshDownload();
   paint(from);
   if(changed&&draw&&mode!=='restore'){
     pulse(get('.badge'),[{transform:'skewX(7deg)'},{transform:'skewX(7deg) rotate(-13deg) scale(1.1)'},{transform:'skewX(7deg)'}],310);
     if(!from)pulse(canvas,[{transform:'none'},{transform:'translateY(-1.4%) rotate(-.55deg)'},{transform:'none'}],300);
   }
 }
 for(const radio of samples)radio.onchange=()=>update(radio.value);
 for(const radio of woodButtons)radio.onchange=()=>update(color,radio.value);
 undo.onclick=()=>{
   const last=historyStack.pop();
   if(last)update(last.color,last.wood,'undo');
 };
 window.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!undo.disabled){
     e.preventDefault();undo.click();
   }
 });
 reset.onclick=()=>{
   update(white,originalWood);front();
   pulse(get('.reset svg'),[{transform:'rotate(-270deg)'},{transform:'none'}],430);
 };
 async function preview(){
   try{
     draw=await openModel(canvas,source);
     render();get('#fallback').hidden=true;
     notice.hidden=true;
   }catch{
     draw=null;get('#fallback').hidden=false;
     notice.hidden=false;hint.textContent=en?'3D unavailable · original shown':'3D表示に非対応のため通常版を表示中';
   }
 }
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();stopEffect();draw=null;get('#fallback').hidden=false;
   notice.hidden=false;hint.textContent=en?'Restoring preview…':'プレビューを復元中…';
 });
 canvas.addEventListener('webglcontextrestored',preview);
 new ResizeObserver(()=>requestAnimationFrame(render)).observe(canvas);
 async function start(){
   try{
     source=await readGuitarkun();
     finish=makeFinish(source);
     // Reuse v02's own wood grain rather than fetching another texture.
     const view=source.asset.bufferViews[source.asset.images[0].bufferView];
     const bytes=new Uint8Array(source.binary,28+source.jsonLength+(view.byteOffset||0),view.byteLength);
     const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
     panel.style.setProperty('--grain','url("'+url+'")');
     update(color,wood,'restore');
     get('#colors').disabled=get('#woods').disabled=reset.disabled=false;
     await preview();
   }catch{
     notice.hidden=false;hint.textContent=en?'Preview unavailable':'プレビューを読み込めません';
     original.hidden=true;normalLabel();
     link.href=originalFile;link.download=originalFile;link.removeAttribute('aria-disabled');
   }
 }
 const saveFinish=connectFinish('studio',()=>({color,wood,muted}),(nextColor,nextWood,silent)=>{
   muted=silent;
   cues.stop();
   historyStack.length=0;
   update(nextColor,nextWood,'restore');
 });
 // History can restore native form fields after pageshow. The same state
 // that produced the preview and GLB must also drive all the controls.
 function resync(){
   requestAnimationFrame(syncInputs);
   setTimeout(syncInputs,0);
 }
 window.addEventListener('pageshow',resync);
 window.addEventListener('popstate',resync);
 downloadState('pending',en?'Preparing model…':'モデルを準備中…');
 start();
})();
