'use strict';
(()=>{
 const get=s=>document.querySelector(s);
 const en=document.documentElement.lang==='en';
 const canvas=get('#viewer'),link=get('#download'),note=get('#note'),hint=get('.hint span');
 const picker=get('#paint'),hex=get('#hex'),reset=get('.reset');
 const samples=[...document.querySelectorAll('input[name=color]')];
 const woodButtons=[...document.querySelectorAll('input[name=wood]')];
 const white='#f8fafd',originalWood='maple',originalFile='Guitarkun_v02.glb';
 let color=white,wood=originalWood,finish,source,draw,blobURL,pending;
 let yaw=.13,pitch=-.11,pointer=null;
 const normalNote=note.textContent;
 const label=get('#download-label'),original=get('#original'),defaultLabel=label.textContent;
 const dragText=en?'Drag to rotate':'ドラッグで回転';
 function front(){yaw=.13;pitch=-.11;render()}
 function render(){if(draw)draw(yaw,pitch,Math.PI/18)}
 function rotate(dx,dy){
   yaw=(yaw+dx)%(2*Math.PI);
   pitch=Math.max(-.23,Math.min(.23,pitch+dy));
   render();
 }
 canvas.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   pointer=e;canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove',e=>{
   if(!pointer||e.pointerId!==pointer.pointerId)return;
   const unit=Math.PI/canvas.clientWidth;
   rotate((e.clientX-pointer.clientX)*unit*2,(e.clientY-pointer.clientY)*unit);
   pointer=e;
 });
 canvas.addEventListener('lostpointercapture',()=>{pointer=null});
 canvas.addEventListener('dblclick',front);
 canvas.addEventListener('keydown',e=>{
   const arrows={ArrowLeft:[-.18,0],ArrowRight:[.18,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
   if(e.key==='Home')front();
   else if(arrows[e.key])rotate(...arrows[e.key]);
   else return;
   e.preventDefault();
 });
 function clearURL(){
   if(blobURL){URL.revokeObjectURL(blobURL);blobURL=null}
 }
 function refreshDownload(){
   clearTimeout(pending);
   try{
     const standard=color===white&&wood===originalWood;
     label.textContent=standard?defaultLabel:(en?'Download this look':'この姿でダウンロード');
     original.hidden=standard;
     if(standard){
       link.href=originalFile;link.download=originalFile;
       clearURL();
     }else{
       const next=URL.createObjectURL(finish.exportGLB(color,wood));
       link.href=next;link.download='Guitarkun_v02_'+color.slice(1).toUpperCase()+'_'+wood+'.glb';
       clearURL();blobURL=next;
     }
     link.removeAttribute('aria-disabled');note.textContent=standard?normalNote:(en?'Custom 3D model (GLB)':'着せ替えた3Dモデル（GLB）');
    }catch{
     original.hidden=false;
     link.removeAttribute('href');link.setAttribute('aria-disabled','true');
     note.textContent=en?'Could not prepare the file. Reset and try again.':'ファイルを作成できませんでした。リセットをお試しください。';
   }
 }
 function update(value,defer=false){
   color=value.toLowerCase();picker.value=color;
   hex.value=color.toUpperCase();get('.wheel').style.setProperty('--choice',color);
   for(const radio of samples)radio.checked=radio.value===color;
   for(const radio of woodButtons)radio.checked=radio.value===wood;
   finish.apply(color,wood);render();
   if(!defer&&draw&&canvas.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     canvas.animate([{transform:'translateY(0)'},{transform:'translateY(-3%) rotate(-1deg)'},{transform:'translateY(0)'}],{duration:320,easing:'ease-out'});
   }
   clearTimeout(pending);
   if(defer){
     link.removeAttribute('href');link.setAttribute('aria-disabled','true');
     pending=setTimeout(refreshDownload,75);
   }else refreshDownload();
 }
 for(const radio of samples)radio.onchange=()=>update(radio.value);
 for(const radio of woodButtons)radio.onchange=()=>{wood=radio.value;update(color)};
 picker.oninput=()=>update(picker.value,true);
 picker.onchange=()=>update(picker.value);
 function commitCode(){
   let code=hex.value.trim().replace(/^#/,'');
   if(/^[0-9a-f]{3}$/i.test(code))code=code.replace(/./g,'$&$&');
   if(/^[0-9a-f]{6}$/i.test(code))update('#'+code);
   else hex.value=color.toUpperCase();
 }
 hex.onfocus=()=>hex.select();
 hex.onchange=commitCode;
 hex.onkeydown=e=>{if(e.key==='Enter'){commitCode();hex.blur()}else if(e.key==='Escape'){hex.value=color.toUpperCase();hex.blur()}};
 reset.onclick=()=>{wood=originalWood;update(white);front()};
 async function preview(){
   try{
     draw=await openModel(canvas,source);
     render();get('#fallback').hidden=true;
     hint.textContent=dragText;
   }catch{
     draw=null;get('#fallback').hidden=false;
     hint.textContent=en?'3D unavailable · original shown':'3D表示に非対応のため通常版を表示中';
   }
 }
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();draw=null;get('#fallback').hidden=false;
   hint.textContent=en?'Restoring preview…':'プレビューを復元中…';
 });
 canvas.addEventListener('webglcontextrestored',preview);
 new ResizeObserver(()=>requestAnimationFrame(render)).observe(canvas);
 async function start(){
   try{
     source=await readGuitarkun();
     finish=makeFinish(source);
     update(color);
     get('#colors').disabled=get('#woods').disabled=reset.disabled=false;
     await preview();
   }catch{
     hint.textContent=en?'Preview unavailable':'プレビューを読み込めません';
     note.textContent=en?'Reload the page to customize. You can still download the original.':'着せ替えには再読み込みが必要です。通常版をダウンロードできます。';
     link.href=originalFile;link.download=originalFile;link.removeAttribute('aria-disabled');
   }
 }
 // Browsers without cross-document transitions still move the live preview
 // from the home position. Direct visits and reloads keep the studio layout.
 function enterStudio(){
   if(!document.referrer || !canvas.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const previous=new URL(document.referrer);
   if(previous.origin!==location.origin || !['/','/index.html','/en.html'].includes(previous.pathname))return;
   if(performance.getEntriesByType('navigation')[0]?.type!=='navigate')return;
   let native=false;
   window.addEventListener('pagereveal',e=>{native=!!e.viewTransition},{once:true});
   requestAnimationFrame(()=>{
     if(native || (CSS.supports('selector(:active-view-transition)') && document.documentElement.matches(':active-view-transition')))return;
     const frame=get('.preview'),rect=frame.getBoundingClientRect();
     const x=innerWidth/2-rect.left-rect.width/2;
     const y=innerHeight*(innerWidth/innerHeight <= .8 ? .516 : .575)-rect.top-rect.height/2;
     document.body.classList.add('entering');
     frame.animate([{translate:x+'px '+y+'px'},{translate:'0px 0px'}],
       {duration:760,easing:'cubic-bezier(.3,0,.15,1)'}).finished.then(()=>document.body.classList.remove('entering'));
   });
 }
 start();
 enterStudio();
})();
