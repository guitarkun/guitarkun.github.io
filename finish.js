'use strict';
// Keep the v02 vertices, animation hierarchy and texture bytes. Only the
// material assignments and ranges into the existing index arrays change.
const availableFinishes=['#f8fafd','#fba5ba','#ffd065','#85dfc2','#83bff7','#b39bea','#343746','glass','metal','hologram'];
function makeFinish(source) {
  const {binary,jsonLength,asset}=source;
  const byName=name=>asset.meshes.find(mesh=>mesh.name===name);
  const shell=byName('Body • double cutaway').primitives[0];
  function duplicate(id,name){
    const copy=JSON.parse(JSON.stringify(asset.materials[id]));
    copy.name=name;
    return asset.materials.push(copy)-1;
  }
  // Paint the pickup cover with the shell, keeping the eyes and nut untouched.
  const original=asset.materials[shell.material].pbrMetallicRoughness.baseColorFactor;
  shell.material=duplicate(shell.material,'Body paint');
  const body=asset.materials[shell.material];
  byName('Pickup • low profile').primitives[0].material=shell.material;
  function isolate(mesh,expectedCount,ranges,name){
    const prim=mesh.primitives[0], acc=asset.accessors[prim.indices];
    if(mesh.primitives.length!==1 || acc.componentType!==5123 ||
       acc.count!==expectedCount || acc.type!=='SCALAR') throw Error('Unexpected v02 mesh');
    const id=duplicate(prim.material,name);
    function part(a,b,material){
      const slice={...acc,byteOffset:(acc.byteOffset||0)+a*2,count:b-a};
      const indices=asset.accessors.push(slice)-1;
      return {...prim,indices,material};
    }
    const parts=[];
    let cursor=0;
    for(const [first,end] of ranges){
      if(first>cursor)parts.push(part(cursor,first,prim.material));
      parts.push(part(first,end,id));
      cursor=end;
    }
    if(cursor<acc.count)parts.push(part(cursor,acc.count,prim.material));
    mesh.primitives=parts;
    return asset.materials[id];
  }
  // v02 contiguous components: the 188-triangle fingerboard and ten 60-triangle dots.
  const board=isolate(byName('Neck • C profile'),4932,[[600,1164]],'Maple fingerboard');
  const dots=isolate(byName('Truss opening'),3840,[[240,2040]],'Position markers');
  // Keep the PBR objects stable: WebGL retains their references between draws.
  const markers=dots.pbrMetallicRoughness;
  const graphite={...markers};
  const porcelain={baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.36};
  // The enamel mesh includes the bridge, both knobs and the selector cap.
  const bridge=byName('Bridge • hardtail').primitives[0];
  bridge.material=duplicate(bridge.material,'Bridge, knobs and switch tip');
  const hardware=asset.materials[bridge.material].pbrMetallicRoughness;

  // The six tuners and selector base share a mesh with frets and screws.
  const fittings=isolate(byName('Fret 01'),45792,[[2376,25128],[43632,44664]],'Tuners and switch').pbrMetallicRoughness;
  const surfaces=[body.pbrMetallicRoughness,hardware,fittings];
  const defaults=surfaces.map(m=>({...m}));
  const coating=source.coating={surfaces,weights:[0,0,0]};
  const finishes={
    glass:{rgb:[.49,.87,1],metal:0,rough:.08,weights:[1,0,0]},
    metal:{rgb:[.86,.89,.95],metal:1,rough:.105,weights:[0,1,0]},
    hologram:{rgb:[1,1,1],metal:.52,rough:.2,weights:[0,0,1]}
  };
  function snapshot(){
    return {weights:coating.weights,colors:surfaces.map(m=>m.baseColorFactor)};
  }
  function linear(c){
    const v=c/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  }
  function apply(color,wood,from,t=1){
    const fx=Object.hasOwn(finishes,color)?finishes[color]:null;
    if((!fx&&!/^#[0-9a-f]{6}$/i.test(color))||!['maple','rosewood'].includes(wood))throw Error('Invalid finish');
    const white=color.toLowerCase()==='#f8fafd',rose=wood==='rosewood';
    body.name=white?'Polar white body':'Body '+color;
    const base=fx?[...fx.rgb,1]:white?original:[...color.slice(1).match(/../g).map(n=>linear(parseInt(n,16))),1];
    const blend=(a,b)=>b.map((v,i)=>a[i]+(v-a[i])*t);
    const weights=fx?fx.weights:[0,0,0];
    coating.weights=from&&t<1?blend(from.weights,weights):weights;
    surfaces.forEach((m,i)=>{
      Object.assign(m,defaults[i]);
      if(!white)m.baseColorFactor=base;
      if(fx){
        m.metallicFactor=fx.metal;
        m.roughnessFactor=fx.rough;
        if(color==='glass')m.baseColorFactor=[...fx.rgb,i===0?.42:.76];
      }else if(!white&&m===fittings){
        m.metallicFactor=.12;m.roughnessFactor=.29;
      }
      if(from&&t<1)m.baseColorFactor=blend(from.colors[i],m.baseColorFactor);
    });
    board.name=rose?'Rosewood fingerboard':'Maple fingerboard';
    board.pbrMetallicRoughness.baseColorFactor=rose?[.155,.073,.071,1]:[1,1,1,1];
    Object.assign(markers,rose?porcelain:graphite);
  }
  // Give viewers without iridescence support a static spectrum. Only add
  // vertex colors to the export, never to the reusable live geometry.
  function foil(out,ids){
    const appended=[],cache=new Map();
    for(const mesh of out.meshes)for(const prim of mesh.primitives){
      if(!ids.includes(prim.material))continue;
      const id=prim.attributes.POSITION;
      if(!cache.has(id)){
        const a=asset.accessors[id],view=asset.bufferViews[a.bufferView];
        const pos=new Float32Array(binary,28+jsonLength+(view.byteOffset||0)+(a.byteOffset||0),a.count*3);
        const bytes=new Uint8Array(a.count*4);
        for(let i=0;i<a.count;i++){
          const phase=16*pos[i*3]-10*pos[i*3+2]+4.3;
          for(let k=0;k<3;k++)bytes[i*4+k]=Math.round(161+90*Math.cos(phase-k*2.0943951));
          bytes[i*4+3]=255;
        }
        const bufferView=out.bufferViews.push({buffer:0,byteOffset:out.buffers[0].byteLength,byteLength:bytes.length,target:34962})-1;
        out.buffers[0].byteLength+=bytes.length;
        cache.set(id,out.accessors.push({bufferView,componentType:5121,count:a.count,type:'VEC4',normalized:true})-1);
        appended.push(bytes);
      }
      prim.attributes.COLOR_0=cache.get(id);
    }
    return appended;
  }
  function exportGLB(color,wood){
    apply(color,wood);
    if(color.toLowerCase()==='#f8fafd'&&wood==='maple')
      return new Blob([binary],{type:'model/gltf-binary'});
    let out=asset,extra=[];
    if(color==='glass'||color==='hologram'){
      const ids=surfaces.map(m=>asset.materials.findIndex(mat=>mat.pbrMetallicRoughness===m));
      out=JSON.parse(JSON.stringify(asset));
      if(color==='glass'){
        for(const id of ids)out.materials[id].alphaMode='BLEND';
      }else{
        out.extensionsUsed=[...(out.extensionsUsed||[]),'KHR_materials_iridescence'];
        for(const id of ids)out.materials[id].extensions={KHR_materials_iridescence:{
          iridescenceFactor:1,iridescenceIor:1.5,iridescenceThicknessMaximum:470
        }};
        extra=foil(out,ids);
      }
    }
    const data=new TextEncoder().encode(JSON.stringify(out));
    const padded=Math.ceil(data.length/4)*4;
    const head=new Uint8Array(20+padded);
    const tail=new Uint8Array(binary,20+jsonLength);
    head.set(new Uint8Array(binary,0,20));
    const view=new DataView(head.buffer);
    if(extra.length){
      const bin=new Uint8Array(8);
      bin.set(tail.subarray(0,8));
      new DataView(bin.buffer).setUint32(0,out.buffers[0].byteLength,true);
      extra.unshift(bin,tail.subarray(8));
    }else extra.push(tail);
    view.setUint32(8,head.byteLength+8+out.buffers[0].byteLength,true);
    view.setUint32(12,padded,true);
    head.fill(32,20);
    head.set(data,20);
    return new Blob([head,...extra],{type:'model/gltf-binary'});
  }
  return {apply,exportGLB,snapshot};
}

// One current finish for this tab. History traversal can restore either a
// cached document or a fresh one, and the browser may restore inputs later.
function connectFinish(page,read,restore){
  const key='guitarkun-look-v2';
  const nav=performance.getEntriesByType('navigation')[0]?.type;
  const fromSite=document.referrer && new URL(document.referrer).origin===location.origin;
  const guitar=document.querySelector('#stage, .preview');
  const logo=document.querySelector('h1 #brand, header .logo');
  const studio=page==='studio';
  const home={color:'#f8fafd',wood:'maple'};
  function save(){
    try{ sessionStorage.setItem(key,JSON.stringify({page,wear:relic.save(),...read()})) }catch{}
  }
  function receive(resume){
    let look=home;
    try{
      const returning=resume || nav==='back_forward' ||
        (nav!=='reload' && (fromSite || history.state?.guitarkun));
      const last=returning && JSON.parse(sessionStorage.getItem(key));
      if(last && availableFinishes.includes(last.color) && ['maple','rosewood'].includes(last.wood)){
        look=last;
      }
    }catch{}
    relic.restore(look.wear,look.color);
    restore(look.color,look.wood,look.muted===true);
    save();
    if(look.page && look.page!==page) enter(look);
  }
  function bounds(el){
    const r=el.getBoundingClientRect();
    return [r.left+r.width/2,r.top+r.height/2,r.width];
  }
  // Use the previous screen positions on both routes without requiring
  // the browser to capture a cross-document snapshot of the WebGL surface.
  function enter(last){
    if(!guitar.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    function move(el,from){
      if(!Array.isArray(from)||!from.every(Number.isFinite)||!from[2])return;
      const [x,y,w]=bounds(el);
      if(!w || from[1]<0 || from[1]>innerHeight)return;
      el.animate([
        {translate:(from[0]-x)+'px '+(from[1]-y)+'px',scale:String(from[2]/w)},
        {translate:'0px 0px',scale:'1'}
      ],{duration:760,easing:'cubic-bezier(.3,0,.15,1)'});
    }
    move(guitar,last.guitar);
    move(logo,last.logo);
    if(studio){
      document.body.classList.add('entering');
      setTimeout(()=>document.body.classList.remove('entering'),760);
    }
  }
  receive(false);
  try{history.replaceState({...history.state,guitarkun:true},'')}catch{}
  window.addEventListener('pagehide',()=>{
    try{
      sessionStorage.setItem(key,JSON.stringify({page,wear:relic.save(),...read(),guitar:bounds(guitar),logo:bounds(logo)}));
    }catch{}
  });
  window.addEventListener('pageshow',event=>{if(event.persisted)receive(true)});
  return save;
}
