'use strict';
// The v02 model is authored in the XY front plane after its root rotation.
// Apply that fixed rotation and the camera-facing motion together in the vertex shader.
const vertexSource = `
precision highp float;
attribute vec3 pos, normal;
attribute vec2 uv;
uniform vec3 angles, offset;
varying vec3 N, P;
varying vec2 tex;
vec2 turn(vec2 v,float r){
  float c=cos(r),s=sin(r);
  return vec2(c*v.x-s*v.y,s*v.x+c*v.y);
}
vec3 pose(vec3 v){
  v=vec3(v.x,-v.z,v.y);
  v.xy=turn(v.xy,angles.z);
  v.xz=turn(v.xz,-angles.x);
  v.yz=turn(v.yz,-angles.y);
  return v;
}
void main(){
  tex=uv;
  N=pose(normal);
  P=pose(pos+offset);
  float lens=1.0-.43*P.z;
  gl_Position=vec4(P.x*1.76,(P.y+0.052)*2.816,-P.z,lens);
}`;
const fragmentSource = `
precision highp float;
varying vec3 N,P;
varying vec2 tex;
uniform sampler2D wood;
uniform int kind;
uniform vec3 paint;
void main(){
  vec3 n=normalize(N);
  vec3 view=normalize(vec3(0.,0.,2.32)-P);
  vec3 L=normalize(vec3(-.56,.78,.9));
  vec3 halfV=normalize(view+L);
  float key=max(dot(n,L),0.);
  float gloss=max(dot(n,halfV),0.);
  vec3 alb=paint;
  if(kind==4) alb*=pow(texture2D(wood,tex).rgb,vec3(2.2));
  vec3 sky=vec3(.455,.501,.651)+.14*n.y;
  vec3 pink=vec3(1.,.61,.64)*max(-n.y,0.)*.25;
  vec3 col=alb*(sky+pink+vec3(.71,.61,.49)*key);
  vec3 r=reflect(-view,n);
  float fres=pow(1.-clamp(dot(n,view),0.,1.),3.);
  if(kind==5 || kind==6 || kind==3) {
    float line=smoothstep(.15,.33,r.y)+.7*smoothstep(.65,.87,-r.x);
    col=alb*(vec3(.24,.28,.42)+line*vec3(1.18,1.13,1.1)+.31*key)+.4*pow(gloss,34.);
  } else if(kind==1){
    col=alb*(.62+key)+.009*pow(gloss,20.);
  } else {
    col+=.17*fres+.21*pow(gloss,68.)+.03*pow(gloss,12.);
  }
  col=min(col,vec3(.88))+.12*(1.-exp(-max(vec3(0.),col-.88)*8.33));
  gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(.4545)),1.);
}`;
async function readGuitarkun() {
  const response=await fetch('Guitarkun_v02.glb');
  if(!response.ok)throw Error('Missing model');
  const binary=await response.arrayBuffer(),dv=new DataView(binary);
  const jsonLength=dv.getUint32(12,true);
  const asset=JSON.parse(new TextDecoder().decode(new Uint8Array(binary,20,jsonLength)));
  return {binary,jsonLength,asset};
}
async function openModel(canvas,source) {
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true});
  if(!gl) throw Error('WebGL unavailable');
  const {binary,jsonLength,asset}=source||await readGuitarkun();
  function bytes(i){
    const view=asset.bufferViews[i];
    return new Uint8Array(binary,28+jsonLength+(view.byteOffset||0),view.byteLength);
  }
  const maple=new Image();
  const path=URL.createObjectURL(new Blob([bytes(asset.images[0].bufferView)],{type:'image/png'}));
  maple.src=path;
  try{await maple.decode()}finally{URL.revokeObjectURL(path)}
  const program=gl.createProgram();
  for(const [stage,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(stage);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms={};
  for(const name of ['angles','offset','paint','kind','wood']) uniforms[name]=gl.getUniformLocation(program,name);
  const slots=['pos','normal','uv'].map(name=>gl.getAttribLocation(program,name));
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,maple);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(uniforms.wood,0);
  const buffers=new Map();
  function buffer(id,element=false){
    const acc=asset.accessors[id];
    if(!buffers.has(id)){
      const target=element?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
      const handle=gl.createBuffer();
      gl.bindBuffer(target,handle);
      gl.bufferData(target,bytes(acc.bufferView),gl.STATIC_DRAW);
      buffers.set(id,{handle,count:acc.count,type:acc.componentType,start:acc.byteOffset||0});
    }
    return buffers.get(id);
  }
  const list=[];
  function load(index,origin){
    const node=asset.nodes[index];
    const translation=origin.map((v,i)=>v+(node.translation?.[i]||0));
    if(node.mesh!==undefined)for(const prim of asset.meshes[node.mesh].primitives){
      const attrs=prim.attributes;
      const fields=[attrs.POSITION,attrs.NORMAL,attrs.TEXCOORD_0].map(id=>id===undefined?null:buffer(id));
      const material=asset.materials[prim.material].pbrMetallicRoughness;
      list.push({translation,fields,indices:buffer(prim.indices,true),kind:material.baseColorTexture?4:prim.material,material});
    }
    for(const child of node.children||[])load(child,translation);
  }
  load(asset.scenes[0].nodes[0],[0,0,0]);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  function resize(){
    const width=Math.round(Math.min(2400,canvas.clientWidth*Math.min(devicePixelRatio||1,2.5)));
    if(canvas.width!==width){canvas.width=width;canvas.height=Math.round(width/1.6)}
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  return (yaw,pitch,roll)=>{
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(uniforms.angles,yaw,pitch,roll);
    for(const item of list){
      gl.uniform3fv(uniforms.offset,item.translation);
      const paint=item.material.baseColorFactor;
      if(paint) gl.uniform3f(uniforms.paint,paint[0],paint[1],paint[2]);
      else gl.uniform3f(uniforms.paint,1,1,1);
      gl.uniform1i(uniforms.kind,item.kind);
      item.fields.forEach((field,i)=>{
        const slot=slots[i];
        if(!field){gl.disableVertexAttribArray(slot);gl.vertexAttrib2f(slot,0,0);return}
        gl.bindBuffer(gl.ARRAY_BUFFER,field.handle);
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot,i===2?2:3,field.type,false,0,field.start);
      });
      const idx=item.indices;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx.handle);
      gl.drawElements(gl.TRIANGLES,idx.count,idx.type,idx.start);
    }
  };
}
