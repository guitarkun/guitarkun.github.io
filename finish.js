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
  function isolate(mesh,expectedCount,first,end,name){
    const prim=mesh.primitives[0], acc=asset.accessors[prim.indices];
    if(mesh.primitives.length!==1 || acc.componentType!==5123 ||
       acc.count!==expectedCount || acc.type!=='SCALAR') throw Error('Unexpected v02 mesh');
    const id=duplicate(prim.material,name);
    function part(a,b,material){
      const slice={...acc,byteOffset:(acc.byteOffset||0)+a*2,count:b-a};
      const indices=asset.accessors.push(slice)-1;
      return {...prim,indices,material};
    }
    mesh.primitives=[part(first,end,id),part(end,acc.count,prim.material)];
    if(first>0)mesh.primitives.unshift(part(0,first,prim.material));
    return asset.materials[id];
  }
  // v02 contiguous components: the 188-triangle fingerboard and ten 60-triangle dots.
  const board=isolate(byName('Neck • C profile'),4932,600,1164,'Maple fingerboard');
  const dots=isolate(byName('Truss opening'),3840,240,2040,'Position markers');
  // Keep the PBR objects stable: WebGL retains their references between draws.
  const markers=dots.pbrMetallicRoughness;
  const graphite={...markers};
  const porcelain={baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.36};
  // v02 combines the bridge and both knobs in a single enamel mesh.
  // Leave the last 188 triangles (selector tip) and separate steel parts alone.
  const hardware=isolate(byName('Bridge • hardtail'),30564,0,30000,'Bridge and knobs').pbrMetallicRoughness;
  const enamel=hardware.baseColorFactor;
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
