'use strict';
// Keep the v02 vertices, animation hierarchy and texture bytes. Only the
// material assignments and ranges into the existing index arrays change.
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
  const enamel=hardware.baseColorFactor;
  // The six tuners and selector base share a mesh with frets and screws.
  const fittings=isolate(byName('Fret 01'),45792,[[2376,25128],[43632,44664]],'Tuners and switch').pbrMetallicRoughness;
  const nickel={...fittings};
  function linear(c){
    const v=c/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  }
  function apply(color,wood){
    if(!/^#[0-9a-f]{6}$/i.test(color)||!['maple','rosewood'].includes(wood))throw Error('Invalid finish');
    const white=color.toLowerCase()==='#f8fafd',rose=wood==='rosewood';
    body.name=white?'Polar white body':'Body '+color;
    body.pbrMetallicRoughness.baseColorFactor=white?original:[
      ...color.slice(1).match(/../g).map(n=>linear(parseInt(n,16))),1];
    board.name=rose?'Rosewood fingerboard':'Maple fingerboard';
    board.pbrMetallicRoughness.baseColorFactor=rose?[.155,.073,.071,1]:[1,1,1,1];
    hardware.baseColorFactor=white?enamel:body.pbrMetallicRoughness.baseColorFactor;
    Object.assign(fittings,white?nickel:{baseColorFactor:hardware.baseColorFactor,metallicFactor:.12,roughnessFactor:.29});
    Object.assign(markers,rose?porcelain:graphite);
  }
  function exportGLB(color,wood){
    apply(color,wood);
    if(color.toLowerCase()==='#f8fafd'&&wood==='maple')
      return new Blob([binary],{type:'model/gltf-binary'});
    const data=new TextEncoder().encode(JSON.stringify(asset));
    const padded=Math.ceil(data.length/4)*4;
    const head=new Uint8Array(20+padded);
    const tail=new Uint8Array(binary,20+jsonLength);
    head.set(new Uint8Array(binary,0,20));
    const view=new DataView(head.buffer);
    view.setUint32(8,head.byteLength+tail.byteLength,true);
    view.setUint32(12,padded,true);
    head.fill(32,20);
    head.set(data,20);
    return new Blob([head,tail],{type:'model/gltf-binary'});
  }
  return {apply,exportGLB};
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
    try{ sessionStorage.setItem(key,JSON.stringify({page,...read()})) }catch{}
  }
  function receive(resume){
    let look=home;
    try{
      const returning=resume || nav==='back_forward' ||
        (nav!=='reload' && (fromSite || history.state?.guitarkun));
      const last=returning && JSON.parse(sessionStorage.getItem(key));
      if(last && /^#[0-9a-f]{6}$/i.test(last.color) && ['maple','rosewood'].includes(last.wood)){
        look=last;
      }
    }catch{}
    restore(look.color,look.wood);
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
      sessionStorage.setItem(key,JSON.stringify({page,...read(),guitar:bounds(guitar),logo:bounds(logo)}));
    }catch{}
  });
  window.addEventListener('pageshow',event=>{if(event.persisted)receive(true)});
  return save;
}
