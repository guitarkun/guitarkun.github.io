'use strict';
const ToneRig=(()=>{
  const $=id=>document.getElementById(id);
  const panel=$('tone-panel'),brand=$('brand'),close=$('tone-close');
  const check=$('nam-on'),message=$('nam-status'),copy=$('tone-copy'),text=$('tone-text');
  const english=document.documentElement.lang==='en';
  const labels={input:'Input',output:'Output',low:'Bass',mid:'Mid',high:'Treble'};
  const key='guitarkun.az-cleanod.v1';
  const initial={input:-7.5,output:11,low:-5,mid:.5,high:12};
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  let on=saved.on!==false,loaded=false,loading=null,connected=false;
  let values=GuitarAmp.normalize({...initial,...saved.values});
  const sliders=[];
  const report=value=>{message.textContent=value};
  function store(){
    try{localStorage.setItem(key,JSON.stringify({on,values}))}
    catch{report(english?'Could not save settings in this browser.':'ブラウザに設定を保存できませんでした。')}
  }
  function db(n){return (n>0?'+':'')+n+' dB'}
  function render(){
    check.checked=on;
    for(const {key,input,out} of sliders){
      const n=values[key],label=db(n);
      input.value=n;out.value=label;input.setAttribute('aria-valuetext',label);
      input.disabled=!on;
      input.style.setProperty('--pct',100*(n-input.min)/(input.max-input.min)+'%');
    }
    text.hidden=true;
    copy.textContent=english?'Copy settings':'設定をコピー';
  }
  for(const {key,label:originalLabel,min,max} of GuitarAmp.controls){
    if(key==='blend')continue;
    const label=english?labels[key]:originalLabel;
    const row=document.createElement('label'),caption=document.createElement('span');
    const input=document.createElement('input'),out=document.createElement('output');
    row.className='fader';caption.textContent=label;input.type='range';
    input.min=min;input.max=max;input.step=.5;input.id='tone-'+key;
    input.setAttribute('aria-label',label);out.setAttribute('for',input.id);
    row.append(caption,input,out);$('tone-faders').append(row);
    sliders.push({key,label,input,out});
    input.oninput=()=>{
      values[key]=input.valueAsNumber;
      GuitarAmp.setValue(key,values[key]);render();store();
    };
  }
  GuitarAmp.configure(values);render();
  function attach(context,source,destination){
    GuitarAmp.attach(context,source,destination);
    connected=true;
  }
  let runtime,model;
  function loadModel(priority='high'){
    return model??=fetch('az-cleanod.json',{priority}).then(r=>{
      if(!r.ok)throw Error('AZ_CleanOD を読み込めませんでした。');
      return r.blob();
    }).catch(err=>{model=null;throw err});
  }
  function loadRuntime(){
    if(!runtime)runtime=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.fetchPriority='high';
      script.src='nam-runtime.js';
      script.onload=resolve;
      script.onerror=()=>{runtime=null;reject(Error('NAM runtime unavailable'))};
      document.head.append(script);
    });
    return runtime;
  }
  function preload(){
    return on?[loadRuntime(),loadModel()]:[];
  }
  async function start(){
    report(english?'Loading AZ_CleanOD…':'AZ_CleanOD を読み込み中…');
    try{
      const [file]=await Promise.all([loadModel(),loadRuntime()]);
      const node=await GuitarAmp.prepare('nam',file);
      GuitarAmp.install('nam',node,on);loaded=true;
      node.onprocessorerror=()=>{
        loaded=false;on=false;GuitarAmp.install('nam',null,false);render();
        report(english?'NAM stopped. Turn it on to reload.':'NAMを停止しました。オンにすると読み直します。');
      };
      report('');
    }catch(err){
      on=false;render();
      report(english?'Could not start NAM. Using the clean guitar sound.':(err.message||'NAMを起動できませんでした。')+' クリーン音で再生します。');
    }finally{loading=null}
  }
  async function ready(){
    if(!on||!connected||loaded)return;
    if(!loading)loading=start();
    await loading;
  }
  check.onchange=()=>{
    on=check.checked;report('');render();store();
    if(loaded)GuitarAmp.switchOn('nam',on);
    else if(connected&&on)ready();
  };
  $('tone-reset').onclick=()=>{
    values=GuitarAmp.normalize(initial);GuitarAmp.configure(values);
    check.checked=true;check.onchange();
  };
  copy.onclick=async()=>{
    const lines=['AZ_CleanOD  '+(on?'ON':'OFF'),...sliders.map(s=>s.label+' '+db(values[s.key]))];
    text.value=lines.join('\n');
    try{
      await navigator.clipboard.writeText(text.value);copy.textContent=english?'Copied':'コピー済み';
    }catch{text.hidden=false;text.focus();text.select()}
  };
  $('nam-test').onclick=async()=>{
    try{await pluck.preview()}catch{report(english?'Could not play the preview. Please try again.':'試聴できませんでした。もう一度お試しください。')}
  };
  let taps=0;
  function open(visible){
    taps=0;panel.hidden=!visible;
    brand.setAttribute('aria-expanded',String(visible));
    if(visible){close.focus({preventScroll:true})}
    else{$('credits').open=false;text.hidden=true;brand.focus({preventScroll:true})}
  }
  brand.addEventListener('click',()=>{if(panel.hidden&&++taps===10)open(true)});
  close.onclick=()=>open(false);
  document.addEventListener('keydown',e=>{if(!panel.hidden&&e.key==='Escape')open(false)});
  // The instant takes were printed with exactly this setting.
  const preset=()=>on&&Object.keys(initial).every(k=>values[k]===initial[k]);
  return {attach,ready,preload,preset};
})();
