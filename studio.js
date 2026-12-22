'use strict';
(()=>{
 const get=s=>document.querySelector(s);
 const en=document.documentElement.lang==='en';
 const canvas=get('#viewer'),link=get('#download'),hint=get('.hint span');
 const picker=get('#paint'),hex=get('#hex'),reset=get('.reset');
 const samples=[...document.querySelectorAll('input[name=color]')];
 const woodButtons=[...document.querySelectorAll('input[name=wood]')];
 const white='#f8fafd',originalWood='maple',originalFile='Guitarkun_v02.glb';
 let color=white,wood=originalWood,finish,source,draw,blobURL,pending;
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
 const panel=get('.panel'),undo=get('#undo'),error=get('#code-error'),colorName=get('#color-name');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const historyStack=[];
 let feedback,editing=false,paintFrame=0,shown=white;
 function clearURL(){
   if(blobURL){URL.revokeObjectURL(blobURL);blobURL=null}
 }
 function downloadState(state,text){
   clearTimeout(feedback);
   link.dataset.state=state;
   label.textContent=text;
 }
 function normalLabel(){
   downloadState('ready',original.hidden?defaultLabel:(en?'Download this look':'この姿でダウンロード'));
 }
 function refreshDownload(){
   clearTimeout(pending);
   try{
     const standard=color===white&&wood===originalWood;
     original.hidden=standard;
     if(standard){
       link.href=originalFile;link.download=originalFile;
       clearURL();
     }else{
       const next=URL.createObjectURL(finish.exportGLB(color,wood));
       link.href=next;link.download='Guitarkun_v02_'+color.slice(1).toUpperCase()+'_'+wood+'.glb';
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
   picker.value=color;
   hex.value=color.toUpperCase();
   hex.removeAttribute('aria-invalid');error.hidden=true;
   panel.style.setProperty('--choice',color);
   const [r,g,b]=color.slice(1).match(/../g).map(s=>parseInt(s,16));
   panel.style.setProperty('--on-paint',r*.299+g*.587+b*.114<130?'white':'var(--ink)');
   const i=samples.findIndex(el=>el.value===color);
   panel.style.setProperty('--focus',i<0?'13%':(13+74*i/(samples.length-1))+'%');
   colorName.textContent=samples[i]?.getAttribute('aria-label')||'';
   const custom=get('.picker');
   if(i<0)custom.setAttribute('aria-current','true');else custom.removeAttribute('aria-current');
   for(const radio of samples)radio.checked=radio.value===color;
   for(const radio of woodButtons)radio.checked=radio.value===wood;
   undo.disabled=!historyStack.length;
 }
 // Blend paint on the live model only. Every GLB uses the exact target
 // color, including downloads made while a transition is still playing.
 function paint(animate){
   cancelAnimationFrame(paintFrame);
   if(!animate||!draw||reduced.matches||shown===color){
     shown=color;finish.apply(color,wood);render();return;
   }
   const rgb=c=>c.slice(1).match(/../g).map(v=>parseInt(v,16));
   const start=performance.now(),a=rgb(shown),b=rgb(color);
   function step(now){
     const t=Math.min(1,Math.max(0,(now-start)/180)),p=1-(1-t)**3;
     shown=t===1?color:'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*p).toString(16).padStart(2,'0')).join('');
     finish.apply(shown,wood);render();
     if(t<1)paintFrame=requestAnimationFrame(step);
   }
   paintFrame=requestAnimationFrame(step);
 }
 function pulse(el,keyframes,duration){
   if(reduced.matches||!el.animate)return;
   el.getAnimations().filter(a=>a.id==='response').forEach(a=>a.cancel());
   el.animate(keyframes,{id:'response',duration,easing:'ease-out'});
 }
 function update(value,nextWood=wood,mode='select'){
   const next=value.toLowerCase(),changed=next!==color||wood!==nextWood;
   if(changed&&mode!=='restore'&&mode!=='undo'&&!editing){
     historyStack.push({color,wood});
     if(historyStack.length>60)historyStack.shift();
   }
   const defer=mode==='picker';
   editing=defer&&(editing||changed);
   color=next;wood=nextWood;
   syncInputs();
   if(!finish)return;
   saveFinish();
   clearTimeout(pending);
   if(defer){
     link.removeAttribute('href');link.setAttribute('aria-disabled','true');
     downloadState('pending',en?'Preparing model…':'モデルを準備中…');
     pending=setTimeout(refreshDownload,80);
   }else refreshDownload();
   paint(changed&&!defer&&mode!=='restore');
   if(changed&&!defer&&draw){
     pulse(get('.badge'),[{transform:'skewX(7deg)'},{transform:'skewX(7deg) rotate(-13deg) scale(1.1)'},{transform:'skewX(7deg)'}],310);
     pulse(canvas,[{transform:'none'},{transform:'translateY(-1.4%) rotate(-.55deg)'},{transform:'none'}],300);
   }
 }
 for(const radio of samples)radio.onchange=()=>update(radio.value);
 for(const radio of woodButtons)radio.onchange=()=>update(color,radio.value);
 picker.oninput=()=>update(picker.value,wood,'picker');
 picker.onchange=()=>update(picker.value);
 picker.onblur=()=>{if(editing)update(picker.value)};
 function commitCode(){
   let code=hex.value.trim().replace(/^#/,'');
   if(/^[0-9a-f]{3}$/i.test(code))code=code.replace(/./g,'$&$&');
   if(/^[0-9a-f]{6}$/i.test(code)){update('#'+code);return true}
   error.hidden=false;hex.setAttribute('aria-invalid','true');return false;
 }
 hex.onfocus=()=>hex.select();
 hex.oninput=()=>{error.hidden=true;hex.removeAttribute('aria-invalid')};
 hex.onchange=commitCode;
 hex.onkeydown=e=>{
   if(e.key==='Enter'){e.preventDefault();if(commitCode())hex.blur()}
   if(e.key==='Escape'){syncInputs();hex.blur()}
 };
 undo.onclick=()=>{
   const last=historyStack.pop();
   if(last)update(last.color,last.wood,'undo');
 };
 window.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&e.target!==hex&&!undo.disabled){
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
   e.preventDefault();draw=null;get('#fallback').hidden=false;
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
 const saveFinish=connectFinish('studio',()=>({color,wood}),(nextColor,nextWood)=>{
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
