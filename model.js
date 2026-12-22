'use strict';
// The v02 model is authored in the XY front plane after its root rotation.
// Apply that fixed rotation and the camera-facing motion together in the vertex shader.
const vertexSource = `
precision highp float;
attribute vec3 pos, normal;
attribute vec2 uv;
uniform vec3 offset;
uniform mat3 rotation;
uniform float framing;
varying vec3 N, P;
varying vec2 tex;
vec3 pose(vec3 v){
  return rotation*vec3(v.x,-v.z,v.y);
}
void main(){
  tex=uv;
  N=pose(normal);
  P=pose(pos+offset);
  float lens=1.0-.43*P.z;
  gl_Position=vec4(framing*vec2(P.x*1.76,(P.y+0.052)*2.816),-P.z,lens);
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
// Undo _tools/pack.cjs in place. Each accessor occupies its own view in v02.
function restoreGLB(buffer){
  const header=new DataView(buffer);
  if(header.getUint32(0,true)!==0x31444b47 || header.getUint32(8,true)!==buffer.byteLength)
    throw Error('Unexpected preview format');
  const size=header.getUint32(12,true);
  const asset=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)));
  const scratch=new Uint8Array(Math.max(...asset.bufferViews.map(view=>view.byteLength)));
  for(const acc of asset.accessors){
    const view=asset.bufferViews[acc.bufferView];
    const offset=28+size+view.byteOffset;
    const n=acc.count,bytes=acc.componentType===5123?2:4;
    const stride=view.byteLength/n;
    scratch.set(new Uint8Array(buffer,offset,view.byteLength));
    for(let j=0;j<stride;j+=bytes){
      let value=0;
      for(let i=0,p=offset+j;i<n;i++,p+=stride){
        let delta=0;
        for(let k=0;k<bytes;k++)delta|=scratch[(j+k)*n+i]<<(8*k);
        value=(value+delta)|0;
        if(bytes===2)header.setUint16(p,value,true);
        else header.setUint32(p,value,true);
      }
    }
  }
  header.setUint32(0,0x46546c67,true);
  return {binary:buffer,jsonLength:size,asset};
}
async function readGuitarkun() {
  async function bytes(url){
    const response=await fetch(url,{priority:'high'});
    if(!response.ok)throw Error('Missing model');
    return response.arrayBuffer();
  }
  // Start inflating while the rest of the model is still in flight.
  if(typeof DecompressionStream==='function'){
    try{
      const response=await fetch('v02-delta.bin',{priority:'high'});
      if(!response.ok)throw Error('Missing preview');
      const inflated=response.body.pipeThrough(new DecompressionStream('gzip'));
      return restoreGLB(await new Response(inflated).arrayBuffer());
    }catch{ /* Use the canonical download if streaming or unpacking fails. */ }
  }
  const binary=await bytes('Guitarkun_v02.glb');
  const dv=new DataView(binary);
  const jsonLength=dv.getUint32(12,true);
  const asset=JSON.parse(new TextDecoder().decode(new Uint8Array(binary,20,jsonLength)));
  return {binary,jsonLength,asset};
}
// Column-major rotation with the same handedness as the original scene.
function poseMatrix([x,y,z,w]){
  return new Float32Array([
    1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y),
    2*(x*y-w*z), 1-2*(x*x+z*z), 2*(y*z+w*x),
    2*(x*z+w*y), 2*(y*z-w*x), 1-2*(x*x+y*y)
  ]);
}
// Fit the projected instrument using thin bounding boxes along the neck.
// This keeps the normal front view at full size while allowing end-over-end turns.
function framingFor(m,corners,bounds){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let i=0;i<corners.length;i+=3){
    const x=corners[i],y=corners[i+1],z=corners[i+2];
    const depth=1-.43*(m[2]*x+m[5]*y+m[8]*z);
    const u=1.76*(m[0]*x+m[3]*y+m[6]*z);
    const v=2.816*(m[1]*x+m[4]*y+m[7]*z+.052);
    const px=u/depth,py=-v/depth;
    left=Math.min(left,px);right=Math.max(right,px);
    top=Math.min(top,py);bottom=Math.max(bottom,py);
  }
  // Ease into the fit instead of abruptly changing zoom at the viewport edge.
  const excess=Math.max(0,-left,right,-top,bottom)-.935;
  const framing=excess>0?.95/(.95+excess*excess/(excess+.015)):1;
  // Project the same neck and body slices as the shader, in canvas half-units.
  if(bounds){
    bounds.left=left*framing;bounds.right=right*framing;
    bounds.top=top*framing;bounds.bottom=bottom*framing;
  }
  return framing;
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
  const decoded=maple.decode().finally(()=>URL.revokeObjectURL(path));
  const program=gl.createProgram();
  for(const [stage,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(stage);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    // Check link status once, after the texture decode, to avoid GPU stalls.
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  await decoded;
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms={};
  for(const name of ['rotation','framing','offset','paint','kind','wood']) uniforms[name]=gl.getUniformLocation(program,name);
  const slots=['pos','normal','uv'].map(name=>gl.getAttribLocation(program,name));
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,maple);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(uniforms.wood,0);
  const buffers=new Map(),uploaded=new Map();
  function buffer(id,element=false){
    const acc=asset.accessors[id];
    if(!buffers.has(id)){
      const target=element?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
      let handle=uploaded.get(acc.bufferView);
      if(!handle){
        handle=gl.createBuffer();
        gl.bindBuffer(target,handle);
        gl.bufferData(target,bytes(acc.bufferView),gl.STATIC_DRAW);
        uploaded.set(acc.bufferView,handle);
      }
      buffers.set(id,{handle,count:acc.count,type:acc.componentType,start:acc.byteOffset||0});
    }
    return buffers.get(id);
  }
  const list=[],slices=new Map();
  function bound(id,translation){
    const acc=asset.accessors[id],view=bytes(acc.bufferView);
    const xyz=new Float32Array(binary,view.byteOffset+(acc.byteOffset||0),acc.count*3);
    for(let i=0;i<xyz.length;i+=3){
      const x=xyz[i]+translation[0],y=-xyz[i+2]-translation[2],z=xyz[i+1]+translation[1];
      const bin=Math.floor(x*40);
      let b=slices.get(bin);
      if(!b){b=[x,x,y,y,z,z];slices.set(bin,b)}
      b[0]=Math.min(b[0],x);b[1]=Math.max(b[1],x);
      b[2]=Math.min(b[2],y);b[3]=Math.max(b[3],y);
      b[4]=Math.min(b[4],z);b[5]=Math.max(b[5],z);
    }
  }
  function load(index,origin){
    const node=asset.nodes[index];
    const translation=origin.map((v,i)=>v+(node.translation?.[i]||0));
    if(node.mesh!==undefined)for(const prim of asset.meshes[node.mesh].primitives){
      const attrs=prim.attributes;
      if(!buffers.has(attrs.POSITION))bound(attrs.POSITION,translation);
      const fields=[attrs.POSITION,attrs.NORMAL,attrs.TEXCOORD_0].map(id=>id===undefined?null:buffer(id));
      const mat=asset.materials[prim.material],material=mat.pbrMetallicRoughness;
      list.push({translation,fields,indices:buffer(prim.indices,true),kind:material.baseColorTexture?4:prim.material,material,fitting:mat.name==='Tuners and switch'});
    }
    for(const child of node.children||[])load(child,translation);
  }
  load(asset.scenes[0].nodes[0],[0,0,0]);
  const corners=[];
  for(const b of slices.values()){
    for(let i=0;i<8;i++)corners.push(b[i&1],b[2+((i>>1)&1)],b[4+(i>>2)]);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  function resize(){
    const width=Math.round(Math.min(2400,canvas.clientWidth*Math.min(devicePixelRatio||1,2.5)));
    if(canvas.width!==width){canvas.width=width;canvas.height=Math.round(width/1.6)}
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  const render=(pose,bounds)=>{
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const matrix=poseMatrix(pose);
    gl.uniformMatrix3fv(uniforms.rotation,false,matrix);
    gl.uniform1f(uniforms.framing,framingFor(matrix,corners,bounds));
    for(const item of list){
      gl.uniform3fv(uniforms.offset,item.translation);
      const paint=item.material.baseColorFactor;
      if(paint) gl.uniform3f(uniforms.paint,paint[0],paint[1],paint[2]);
      else gl.uniform3f(uniforms.paint,1,1,1);
      gl.uniform1i(uniforms.kind,item.fitting&&item.material.metallicFactor>.5?5:item.kind);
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
  render.project=(pose,bounds)=>framingFor(poseMatrix(pose),corners,bounds);
  return render;
}
