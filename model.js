'use strict';
// The v02 model is authored in the XY front plane after its root rotation.
// Apply that fixed rotation and the camera-facing motion together in the vertex shader.
// Independent 512px masks for the front and back of the v02 body.
// The outline is only used to find the inward direction of a grazing scrape.
const relic=(()=>{
  const rim=[[-496,38],[-488,95],[-468,137],[-435,162],[-386,166],[-337,155],[-296,140],[-250,122],[-204,121],[-162,133],[-120,146],[-78,149],[-42,137],[-27,117],[-69,98],[-103,64],[-166,-40],[-168,-75],[-118,-95],[-88,-112],[-106,-137],[-156,-139],[-200,-125],[-235,-119],[-276,-130],[-321,-150],[-365,-164],[-410,-166],[-455,-151],[-482,-114],[-494,-70],[-498,-14]];

  let glass=false,protectedFinish=false;
  const marks=[];
  let pixels=null,version=0;
  function nearest(x,y){
    let d=Infinity,edge;
    for(let i=0;i<rim.length;i++){
      const [a,b]=rim[i],[u,v]=rim[(i+1)%rim.length],dx=u-a,dy=v-b;
      const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
      const X=a+t*dx,Y=b+t*dy,r=Math.hypot(x-X,y-Y);
      if(r<d){d=r;edge={X,Y,dir:Math.atan2(dy,dx)}}
    }
    return edge;
  }
  // Each patch stores its own seed. Replaying a saved look must not reroll it.
  function chip([x,y,back,dir,seed],stage){
    if(!pixels)pixels=new Uint8Array(512*1024);
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const c=Math.cos(dir),s=Math.sin(dir);
    const size=Math.sqrt(stage/100);
    const bout=x< -300&&y>62;
    const zone=(bout ? 1.55 : x> -163 ? .7 : 1)*(.68+.58*random());
    const w=3+(23+random()*20)*size*Math.sqrt(zone);
    const h=2+(10+random()*13)*size*zone;
    const cx=494+.92*x,cy=256+.92*y;
    // A torn paint edge, primer, small satellite chips and fine drag marks.
    function dab(u,v,a,b,angle,power){
      const X=cx+.92*(c*u+s*v),Y=cy+.92*(s*u-c*v),R=Math.ceil(Math.max(a,b)*1.38);
      const ca=Math.cos(angle),sa=Math.sin(angle),phase=random()*6.28;
      const soft=Math.min(1,b*.26);
      for(let j=Math.max(0,Math.floor(Y-R));j<=Math.min(511,Y+R);j++){
        for(let k=Math.max(0,Math.floor(X-R));k<=Math.min(511,X+R);k++){
          const dx=(k-X)/.92,dy=(j-Y)/.92,m=(dx*ca+dy*sa)/a,n=(dy*ca-dx*sa)/b;
          const d=m*m+n*n;
          if(d>1.84)continue;
          let hash=Math.imul(j*512+k,0x45d9f3b);
          hash=Math.imul(hash^(hash>>>16),0x45d9f3b);
          const breakup=soft*(.24*Math.sin(k*.4+j*.19+phase)+.20*Math.sin(k*.24-j*.64)+.23*Math.sin(m*6+n*4+phase)+.76*hash/4294967296);
          const ink=Math.min(1,Math.max(0,(1-d+breakup)*2.8));
          const at=back*262144+j*512+k;
          pixels[at]=Math.max(pixels[at],Math.round(ink*power));
        }
      }
    }
    dab(0,0,w*.89,h*.72,dir,255);
    if(zone>1 && stage>=31){
      dab(-.22*w,.62*h,w*.52,h*.53,dir-.22,248);
      dab(.27*w,.51*h,w*.43,h*.48,dir+.18,240);
    }
    for(let j=0;j<(zone<.45?4:10);j++){
      const a=random()*6.28,r=.48+random()*.78;
      dab(Math.cos(a)*w*r,Math.sin(a)*h*r,w*(.028+random()*.16),h*(.044+random()*.164),dir+random()-.5,230);
    }
    // A few shallow slips taper off further onto the lacquer.
    if(x< -218 && stage>=14 && random()<.58){
      const along=(random()-.5)*w,across=h*(1+random())+4;
      const tilt=dir+.45+random()*.91;
      dab(along,across,w*.42,1+random()*1.6,tilt,216);
      dab(along+3,across+2,w*.28,.82,tilt-.08,169);
    }
    const rake=dir+(random()-.5)*.76;
    for(let j=0;j<(stage>30 && zone>.44?2:0);j++)dab((random()-.5)*w,h*(.57+random()*.62),w*(.32+random()*.5),.35+random()*.68,rake+random()*.15,132+random()*68);
  }
  // Identical chips after history navigation, even on a cold document.
  function grow(i,from,to){
    for(const n of [1,14,31,54,77,100])if(from<n&&n<=to)chip(i,n);
  }

  // A fracture is a stable network. Extend its existing branches on later hits.
  // The two halves of the atlas still refer to separate physical surfaces.
  function fracture([x,y,back,dir,seed,level]){
    if(!pixels)pixels=new Uint8Array(512*1024);
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const base=back*262144;
    function line(a,b,width){
      const dx=b[0]-a[0],dy=b[1]-a[1],steps=Math.ceil(Math.hypot(dx,dy)*1.4)||1;
      for(let i=0;i<=steps;i++){
        const X=a[0]+dx*i/steps,Y=a[1]+dy*i/steps;
        for(let v=Math.max(0,Math.floor(Y)-1);v<=Math.min(511,Y+2);v++)
          for(let u=Math.max(0,Math.floor(X)-1);u<=Math.min(511,X+2);u++){
            const d=(u-X)**2+(v-Y)**2,at=base+512*v+u;
            const ink=Math.round(255*Math.min(1,width+.46-d));
            if(ink>pixels[at])pixels[at]=ink;
          }
      }
    }
    const center=[494+.92*x,256+.92*y];
    const step=(p,t,r)=>[p[0]+r*Math.cos(t),p[1]+r*Math.sin(t)];
    const rays=6+Math.floor(rand()*4),phase=dir+rand()*1.4;
    const limit=22+1.62*level;
    const rings=[[],[],[]];
    for(let i=0;i<rays;i++){
      let angle=phase+(i+rand()*.58)*Math.PI*2/rays,p=center,d=0;
      const strength=.52+rand()*.78;
      for(let j=0;j<16;j++){
        angle+=(rand()-.5)*.55;
        const span=(j<3?3+j*3:10+rand()*12)*(.68+rand()*.65);
        const q=step(p,angle,span);
        if(j<3)rings[j].push(q);
        // Generate the entire path from the seed, drawing only the exposed part.
        const visible=d<limit*strength;
        if(visible)line(p,q,j<2 ? 1.18 : j<5 ? .78 : .46);
        if(j>1&&rand()<.28){
          const t=angle+(rand()<.5?-1:1)*(.35+rand()*.72);
          const fork=step(p,t,5+rand()*12);
          const tip=step(fork,t+.5*rand()-.25,5+rand()*10);
          if(visible){line(p,fork,.44);line(fork,tip,.26)}
        }
        d+=span;p=q;
      }
    }
    rings.forEach((ring,j)=>ring.forEach((a,i)=>{
      if(rand()<.7-.18*j)line(a,ring[(i+1)%rays],.52);
    }));
  }
  function breakGlass(x,y,back,dir,f){
    let near=null,distance=Infinity,count=0;
    for(const m of marks){
      if(m[2]!==back)continue;
      count++;
      const d=Math.hypot(m[0]-x,m[1]-y);
      if(d<distance){distance=d;near=m}
    }
    if(distance>49&&count<11){
      near=[Math.round(x),Math.round(y),back,dir,Math.floor(Math.random()*4294967296),0];
      marks.push(near);
    }
    if(!near||near[5]>=100)return;
    near[5]=Math.min(100,near[5]+Math.round(6+24*f));
    fracture(near);version++;
  }
  function strike(hit){
    if(protectedFinish)return;
    const f=Math.min(1,Math.max(.1,hit.force));
    const [x,y,z]=hit.local?hit.local.map(v=>v*1000):[-395,118,0];
    // A tuner or neck hit should not leave a mark on a random body edge.
    if(x> -18 || (x> -143&&Math.abs(y)<55))return;
    const back=(z<0 || (z===0&&Math.random()<.5))?1:0;
    const {X,Y,dir}=nearest(x,y),c=Math.cos(dir),s=Math.sin(dir);
    const inset=(x-X)*s-(y-Y)*c;
    if(glass){
      const pad=Math.max(0,7-inset);
      breakGlass(x+pad*s,y-pad*c,back,dir,f);
      return;
    }
    // The collision proxy is rounded. Keep planar contacts inside the face.
    // Glancing blows scrape in from the contact, with some small rim nicks.
    const flat=inset>24;
    const along=(Math.random()-.5)*(flat?12:35);
    const depth=flat?inset:Math.max(inset,Math.random()<(Math.abs(z)<7 ? .58 : .18)?1:11+Math.random()*(x< -285?38:16));
    const px=Math.round((flat?x:X+s*depth)+c*along);
    const py=Math.round((flat?y:Y-c*depth)+s*along);
    const angle=flat?(Math.random()-.5)*1.5:dir+(Math.random()-.5)*1.4;
    let best=Infinity,mark;
    for(const a of marks){
      if(a[2]!==back||a[5]===100)continue;
      const d=Math.hypot(a[0]-px,a[1]-py);
      if(d<best){best=d;mark=a}
    }
    if(best>19&&marks.length<144){
      mark=[px,py,back,angle,Math.floor(Math.random()*4294967296),0];
      marks.push(mark);
    }else if(!mark||best>60)return;
    const before=mark[5];
    mark[5]=Math.min(100,before+Math.round(3+f*22));
    grow(mark,before,mark[5]);version++;
  }
  function restore(saved,color){
    glass=color==='glass';
    protectedFinish=color==='metal'||color==='hologram';
    pixels=null;marks.length=0;version++;
    if(protectedFinish||!Array.isArray(saved))return;
    for(const a of saved.slice(0,144)){
      if(!Array.isArray(a)||a.length!==6||!a.every(Number.isFinite))continue;
      const [x,y,b,dir,seed,n]=a;
      if(x< -540||x>0||Math.abs(y)>220||(b!==0&&b!==1)||n<1||n>100)continue;
      marks.push(a.slice());
      if(glass)fracture(a);
      else grow(a,0,n);
    }
  }
  return {strike,restore,save:()=>marks.length?marks.map(a=>a.slice()):undefined,
          get pixels(){return pixels},get version(){return version}};
})();

const vertexSource = `
precision highp float;
attribute vec3 pos, normal;
attribute vec2 uv;
uniform vec3 offset;
uniform mat3 rotation;
uniform float framing;
varying vec3 N, P;
varying vec2 tex, localPos;
vec3 pose(vec3 v){
  return rotation*vec3(v.x,-v.z,v.y);
}
void main(){
  tex=uv;
  localPos=vec2(pos.x,-pos.z);
  N=pose(normal);
  P=pose(pos+offset);
  float lens=1.0-.43*P.z;
  gl_Position=vec4(framing*vec2(P.x*1.76,(P.y+0.052)*2.816),-P.z,lens);
}`;
const fragmentSource = `
precision highp float;
varying vec3 N,P;
varying vec2 tex, localPos;
uniform sampler2D wood,scars;
uniform float worn;
uniform int kind;
uniform vec3 paint;
uniform vec3 offset, priorPaint, priorCoat;
uniform float spread;
uniform sampler2D city;
uniform vec3 coat;
uniform float shell;
uniform mat3 rotation;
// Warp the reflected view over a gently crowned top. Mirror the city
// at the panorama seam, and retain the clouds even at steep angles.
vec3 chrome(vec3 n,vec3 v,vec2 p,float edge){
  vec2 bend=p*vec2(.58,.56);
  bend+=.024*sin(p.yx*4.+p*1.3);
  vec3 d=reflect(-v,normalize(n+rotation*vec3(bend*shell,0.)));
  float u=atan(d.x,abs(d.z)+.0001)*.285+.5;
  float y=d.y+.24*d.x*d.x;
  vec2 coord=vec2(1.-abs(mod(u,2.)-1.),.61-.57*y);
  vec3 env=texture2D(city,coord).rgb;
  float luma=dot(env,vec3(.27,.63,.1));
  float horizon=smoothstep(-.22,-.10,y);
  float silver=clamp((luma-.5)*1.52+.45,.08,.96);
  silver=mix(.16+.56*abs(y),silver,horizon);
  vec3 metal=vec3(silver)*vec3(.93,.976,1.)+(env-luma)*.19;
  float band=abs(y-.28+.18*d.x);
  metal+=.76*(1.-smoothstep(.025,.15,band));
  metal+=.57*(1.-smoothstep(.012,.048,abs(y+.42+.21*d.x)));
  metal+=.86*pow(max(0.,dot(d,normalize(vec3(-.6,.25,.78)))),40.);
  metal+=.27*edge+.22*(1.-smoothstep(.012,.13,abs(y+.86-.12*d.x)));
  return metal*metal+vec3(.024,.027,.033);
}
void main(){
  vec3 n=normalize(N);
  vec3 view=normalize(vec3(0.,0.,2.32)-P);
  vec3 L=normalize(vec3(-.56,.78,.9));
  vec3 halfV=normalize(view+L);
  float key=max(dot(n,L),0.);
  float gloss=max(dot(n,halfV),0.);
  vec3 alb=paint;
  vec3 layer=coat;
  float bead=0.;
  if(spread>0.){
    // Follow the actual shell and matched hardware in guitar space.
    vec2 d=localPos+vec2(offset.x,-offset.z)-vec2(-.302,.075);
    float r=length(d);
    float phase=atan(d.y,d.x+.00001);
    float edge=min(r,.34+.09*r)+min(r,.16)*(.12*sin(phase*7.+r*19.)+.07*sin(phase*13.-r*31.));
    edge-=smoothstep(.02,.2,-d.y)*(.052+.047*sin(103.*d.x+sin(54.*d.x)*2.));
    float wet=smoothstep(-.004,.004,spread-edge);
    layer=mix(priorCoat,coat,wet);
    alb=mix(priorPaint,paint,wet);
    bead=wet*(1.-smoothstep(.0,.011,spread-edge));
  }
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
  float alpha=1.;
  if(dot(layer,vec3(1.))>0.){
    vec2 p=(localPos+vec2(.264,0.))*vec2(4.2,6.);
    float edge=1.-abs(dot(n,view));
    vec3 finish=vec3(0.);
    if(layer.x>0.){
      float streak=1.-smoothstep(.05,.34,abs(p.x+.52*p.y+1.25*r.x+.6*r.y+.46));
      float rim=smoothstep(.05,.55,edge);
      vec3 glass=mix(vec3(.49,.91,1.),vec3(.06,.56,.86),rim);
      glass+=vec3(.67,.76,.85)*(streak+smoothstep(.38,.95,edge));
      glass+=.68*pow(gloss,26.);
      finish+=layer.x*glass;
      alpha=mix(1.,clamp(.78-.35*shell+rim*.54+streak*.32,.35,1.),layer.x);
    }
    if(layer.y>0.)finish+=layer.y*chrome(n,view,p,edge);
    if(layer.z>0.){
      float phase=16.*localPos.x+10.*localPos.y+4.3+4.4*r.x-3.8*r.y+5.*edge;
      vec3 spectrum=.5+.5*cos(vec3(phase)-vec3(0.,2.094395,4.18879));
      float sheen=pow(.5+.5*cos(phase*2.+p.y*2.1),10.);
      vec3 foil=.13+.83*spectrum*spectrum+.13*spectrum;
      finish+=layer.z*(foil*(.64+.54*key)+.55*sheen+.28*edge+.45*pow(gloss,22.));
    }
    col=col*(1.-dot(layer,vec3(1.)))+finish;
  }
  if(shell>.5 && worn>.5 && layer.y+layer.z<.01){
    // Undo the pose before measuring depth. The v02 faces are at +/-23.118 mm.
    // Unroll the fillet past the silhouette instead of extruding each chip
    // through the side. Keep the grain and the fracture pattern in model space.
    vec2 mm=localPos*1000.;
    float z=(dot(P,rotation[2])-offset.y)*1000.;
    float depth=max(0.,23.118-abs(z));
    vec2 edgeNormal=vec2(dot(n,rotation[0]),dot(n,rotation[1]));
    float shoulder=smoothstep(.12,6.8,depth);
    vec2 sampleMM=mm;
    if(depth>.12){
      vec2 tangent=vec2(-edgeNormal.y,edgeNormal.x);
      float fracture=sin(dot(mm,vec2(.19,.13))+.32*z)
                   +.64*sin(dot(mm,vec2(.62,-.51))-.69*z)
                   +.32*sin(dot(mm,vec2(1.09,1.41))+1.61*z);
      float reach=depth*(.82+.19*sin(mm.x*.062+mm.y*.07+z*.046));
      sampleMM+=edgeNormal*max(0.,reach+shoulder*2.45*fracture)
               +tangent*shoulder*(z*.17+1.35*fracture);
    }
    vec2 uvWear=(sampleMM*.92+vec2(494.,256.))/512.;
    // Equal derivatives on both sides keep mip levels stable at the midline.
    uvWear.y*=.5;
    float front=texture2D(scars,uvWear).r;
    float back=texture2D(scars,uvWear+vec2(0.,.5)).r;
    float chip=mix(back,front,smoothstep(-4.,4.,z));
    if(layer.x>.5){
      // A glint and its refracted dark edge. The far face shows through faintly.
      vec2 side=vec2(.00195,.00068);
      float inner=mix(front,back,smoothstep(-4.,4.,z));
      float shadow=mix(texture2D(scars,uvWear+vec2(0.,.5)+side).r,
                       texture2D(scars,uvWear+side).r,smoothstep(-4.,4.,z));
      float crack=smoothstep(.03,.71,max(chip,inner*.32));
      float bevel=smoothstep(.04,.73,shadow);
      col=mix(col,vec3(.023,.11,.21),bevel*.88);
      col=mix(col,vec3(.91,.986,1.15)+.4*fres,crack);
      alpha=mix(alpha,.98,max(bevel*.86,crack));
    }else if(chip>.01){
      float cut=mm.y+.041*mm.x+.53*z+1.5*sin(.026*mm.x+.06*mm.y+.037*z);
      float vein=sin(.55*cut+1.5*sin(.14*cut)+.018*mm.x);
      float grain=.82+.06*vein+.048*sin(cut*2.27+.75*vein)+.065*sin(.12*cut+.046*mm.x);
      float bare=smoothstep(.44,.81,chip);
      float lip=smoothstep(.06,.29,chip)*(1.-bare);
      vec3 maple=mix(vec3(.149,.052,.017),vec3(.68,.345,.153),grain*grain);
      vec3 substrate=maple*(sky+pink+.73*key)+.028*pow(gloss,7.);
      vec3 primer=vec3(.24,.15,.083)*(.68+.45*key);
      col=mix(mix(col,primer,lip*.87),substrate,bare);
      alpha=mix(alpha,1.,bare*.8);
    }
  }
  col+=vec3(.35,.38,.4)*bead;
  col=min(col,vec3(.88))+.12*(1.-exp(-max(vec3(0.),col-.88)*8.33));
  gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(.4545))*alpha,alpha);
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
// Match the projected triangles, including the cutaways and edge-on poses.
// Only run at contact. The shader's perspective divisor is positive throughout
// this model, so scaling each vector by its own depth preserves edge signs.
function hitSurface(meshes,m,zoom,u,v,clip){
  const ax=zoom*1.76,ay=zoom*2.816;
  for(const mesh of meshes){
    const {xyz,idx,translation:[ox,oy,oz]}=mesh;
    const xy=mesh.xy??=new Float32Array(xyz.length/3*2);
    for(let i=0,j=0;i<xyz.length;i+=3){
      const x=xyz[i]+ox,y=-xyz[i+2]-oz,z=xyz[i+1]+oy;
      if(clip){
        const w=clip[3]*x+clip[7]*y+clip[11]*z+clip[15];
        xy[j++]=clip[0]*x+clip[4]*y+clip[8]*z+clip[12]-u*w;
        xy[j++]=clip[1]*x+clip[5]*y+clip[9]*z+clip[13]-v*w;
        continue
      }
      const w=1-.43*(m[2]*x+m[5]*y+m[8]*z);
      xy[j++]=ax*(m[0]*x+m[3]*y+m[6]*z)-u*w;
      xy[j++]=ay*(m[1]*x+m[4]*y+m[7]*z+.052)-v*w;
    }
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*2,b=idx[i+1]*2,c=idx[i+2]*2;
      const ab=xy[a]*xy[b+1]-xy[b]*xy[a+1];
      const bc=xy[b]*xy[c+1]-xy[c]*xy[b+1];
      const ca=xy[c]*xy[a+1]-xy[a]*xy[c+1];
      if((ab>=0&&bc>=0&&ca>=0||ab<=0&&bc<=0&&ca<=0)&&ab+bc+ca!==0)return true;
    }
  }
  return false;
}
async function openModel(canvas,source,street=null) {
  const gl=street||canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true});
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
  const vao=street?gl.createVertexArray():null;
  function shaderText(src){
    if(!street)return src;
    if(src===vertexSource){
      return '#version 300 es\n'+src.replaceAll('attribute ','in ').replaceAll('varying ','out ')
       .replace('uniform float framing;', 'uniform mat4 worldClip;')
       .replace(/  float lens=[^}]+/, '  vec3 local=pos+offset; gl_Position=worldClip*vec4(local.x,-local.z,local.y,1.);');
    }
    return '#version 300 es\nout highp vec4 fragColor;\n'+src.replaceAll('varying ','in ').replaceAll('texture2D(','texture(')
      .replace('gl_FragColor','fragColor').replace('*alpha,alpha);','*alpha,alpha<1.?alpha:0.);');
  }
  const program=gl.createProgram();
  for(const [stage,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(stage);
    gl.shaderSource(shader,shaderText(src));
    gl.compileShader(shader);
    // Check link status once, after the texture decode, to avoid GPU stalls.
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  await decoded;
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  if(street){gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE4)}
  const uniforms={};
  for(const name of ['rotation','framing','worldClip','offset','paint','kind','wood','scars','worn','coat','shell','city','spread','priorPaint','priorCoat']) uniforms[name]=gl.getUniformLocation(program,name);
  const slots=['pos','normal','uv'].map(name=>gl.getAttribLocation(program,name));
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,maple);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(uniforms.wood,street?4:0);
  // Upload the existing Shibuya photo only when the mirror finish is used.
  // The neutral pixel covers the rare case where the photo is still loading.
  gl.activeTexture(street?gl.TEXTURE5:gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([148,156,178,255]));
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.uniform1i(uniforms.city,street?5:1);
  // Units 0/1 are wood and reflections. In the street pass those are 4/5.
  const damageMap=gl.createTexture(),unit=street?6:2;
  const format=street?gl.RED:gl.LUMINANCE;
  let revision=-1;
  gl.uniform1i(uniforms.scars,unit);
  function syncWear(){
    if(revision===relic.version)return;
    const pixels=relic.pixels,n=pixels?512:1;
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,damageMap);
    gl.texImage2D(gl.TEXTURE_2D,0,street?gl.R8:format,n,pixels?1024:1,0,format,gl.UNSIGNED_BYTE,pixels||new Uint8Array(1));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,pixels?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    if(pixels)gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1f(uniforms.worn,pixels?1:0);
    gl.activeTexture(street?gl.TEXTURE5:gl.TEXTURE1);
    revision=relic.version;
  }
  const sky=document.querySelector('img.sky');
  let reflected='',lastPose;
  function reflectSky(){
    if(!sky?.naturalWidth||reflected===sky.currentSrc)return;
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);
    reflected=sky.currentSrc;
  }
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
  const list=[],slices=new Map(),surfaces=[];
  function array(id,Type){
    const acc=asset.accessors[id];
    return new Type(binary,bytes(acc.bufferView).byteOffset+(acc.byteOffset||0),acc.count*(acc.type==='VEC3'?3:1));
  }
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
      const indexType=asset.accessors[prim.indices].componentType===5125?Uint32Array:Uint16Array;
      surfaces.push({shell:asset.meshes[node.mesh].name==='Body • double cutaway',xyz:array(attrs.POSITION,Float32Array),idx:array(prim.indices,indexType),translation});
      if(!buffers.has(attrs.POSITION))bound(attrs.POSITION,translation);
      const fields=[attrs.POSITION,attrs.NORMAL,attrs.TEXCOORD_0].map(id=>id===undefined?null:buffer(id));
      const mat=asset.materials[prim.material],material=mat.pbrMetallicRoughness;
      list.push({shell:asset.meshes[node.mesh].name==='Body • double cutaway',translation,fields,indices:buffer(prim.indices,true),kind:material.baseColorTexture?4:prim.material,material,fitting:mat.name==='Tuners and switch'});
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
  if(street)gl.bindVertexArray(null);
  else{resize();new ResizeObserver(resize).observe(canvas)}
  for(const item of list){
    item.slot=source?.coating?.surfaces.indexOf(item.material)??-1;
    item.coated=item.slot>=0;
  }
  const coated=list.filter(item=>item.coated),opaque=list.filter(item=>!item.coated);
  const plain=[0,0,0];
  const render=(pose,bounds,clip)=>{
    if(street){
      gl.useProgram(program);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE5);
      gl.uniformMatrix4fv(uniforms.worldClip,false,clip)
    }
    syncWear();
    lastPose=pose;
    const weights=source?.coating?.weights||plain;
    const wash=source?.coating?.wash;
    if(weights[1]||wash?.from.weights[1])reflectSky();
    if(!street)gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const matrix=poseMatrix(pose);
    gl.uniformMatrix3fv(uniforms.rotation,false,matrix);
    if(!street)gl.uniform1f(uniforms.framing,framingFor(matrix,corners,bounds));
    function drawItem(item){
      gl.uniform3fv(uniforms.coat,item.coated?weights:plain);
      gl.uniform1f(uniforms.spread,item.coated&&wash?wash.radius:0);
      if(item.coated&&wash){
        gl.uniform3fv(uniforms.priorCoat,wash.from.weights);
        const rgb=wash.from.colors[item.slot]||[1,1,1];
        gl.uniform3f(uniforms.priorPaint,rgb[0],rgb[1],rgb[2]);
      }
      gl.uniform1f(uniforms.shell,item.shell?1:0);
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
    if(weights[0]||wash?.from.weights[0]){
      // Resolve only the nearest glass surface. This avoids accumulating
      // opacity over double-sided, overlapping triangles as the body turns.
      opaque.forEach(drawItem);
      gl.colorMask(false,false,false,false);
      coated.forEach(drawItem);
      gl.colorMask(true,true,true,true);
      gl.depthFunc(gl.EQUAL);
      gl.enable(gl.BLEND);
      if(street)gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ZERO);else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      coated.forEach(drawItem);
      gl.disable(gl.BLEND);
      gl.depthFunc(gl.LESS);
    }else list.forEach(drawItem);
  };
  if(street)return render;
  const onSky=()=>{if(lastPose&&source?.coating?.weights[1])render(lastPose)};
  sky?.addEventListener('load',onSky);
  canvas.addEventListener('webglcontextlost',()=>sky?.removeEventListener('load',onSky),{once:true});
  render.hitWorld=(clip,x,y)=>hitSurface(surfaces,null,1,2*x-1,1-2*y,clip);
  render.hit=(x,y)=>{
    if(!lastPose)return false;
    const rect=canvas.getBoundingClientRect(),matrix=poseMatrix(lastPose);
    return hitSurface(surfaces,matrix,framingFor(matrix,corners),
      2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
  };
  render.project=(pose,bounds)=>framingFor(poseMatrix(pose),corners,bounds);
  // Project the impact and the lower silhouette once per gesture. Coordinates
  // are relative to a 1000 x 625 preview, independent of pixel density.
  render.splashPoints=pose=>{
    const m=poseMatrix(pose),scale=880*framingFor(m,corners);
    function project(x,y,z){
      const k=scale/(1-.43*(m[2]*x+m[5]*y+m[8]*z));
      return [500+k*(m[0]*x+m[3]*y+m[6]*z),312.5-k*(m[1]*x+m[4]*y+m[7]*z+.052)];
    }
    const mesh=surfaces.find(s=>s.shell),pts=[];
    let lo=1000,hi=0;
    const a=mesh.xyz;
    for(let i=0;i<a.length;i+=3){
      const p=project(a[i],-a[i+2],a[i+1]);
      lo=Math.min(lo,p[0]);hi=Math.max(hi,p[0]);pts.push(p);
    }
    const drops=[.09,.18,.25,.39,.48,.63,.78,.9].map(u=>{
      const x=lo+u*(hi-lo);
      let y=-Infinity;
      for(const p of pts)y=Math.max(y,p[1]-1.8*Math.abs(p[0]-x));
      return [x,y-4];
    });
    return {hit:project(-.302,.075,.023),drops,body:project(-.268,0,0),neck:project(.31,0,0)};
  };
  return render;
}
