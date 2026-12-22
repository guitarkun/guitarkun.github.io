// Run from the site root with Node.js, sharp and gzip. The GLB and PNG
// remain the canonical assets for downloads and metadata.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const sharp=require('sharp');
const glb=fs.readFileSync('Guitarkun_v02.glb');
const base=28+glb.readUInt32LE(12);
const asset=JSON.parse(glb.subarray(20,base-8));
const packed=Buffer.from(glb);
packed.write('GKD1');
const used=new Set();
for(const acc of asset.accessors){
  const view=asset.bufferViews[acc.bufferView];
  const bytes={5123:2,5126:4}[acc.componentType];
  const stride=bytes*{SCALAR:1,VEC2:2,VEC3:3}[acc.type];
  assert(!used.has(acc.bufferView) && !acc.byteOffset && !view.byteStride);
  used.add(acc.bufferView);
  assert.equal(view.byteLength,acc.count*stride);
  const start=base+view.byteOffset;
  // Group each byte plane of the integer deltas. Treat float bits as
  // unsigned words so this transforms even the low bits reversibly.
  for(let j=0;j<stride;j+=bytes){
    let previous=0;
    for(let i=0;i<acc.count;i++){
      const word=glb.readUIntLE(start+i*stride+j,bytes);
      const delta=word-previous;
      for(let k=0;k<bytes;k++)packed[start+(j+k)*acc.count+i]=delta>>>(8*k);
      previous=word;
    }
  }
}
const gzip=execFileSync('gzip',['-9nc'],{input:packed,maxBuffer:4000000});
fs.writeFileSync('v02-delta.bin',gzip);
async function poster(){
  const file=await sharp('still.png').webp({lossless:true,exact:true,effort:6}).toBuffer();
  const raw=im=>sharp(im).raw().toBuffer();
  assert((await raw(file)).equals(await raw('still.png')));
  fs.writeFileSync('still-v02.webp',file);
}
poster().catch(error=>{console.error(error);process.exitCode=1});
