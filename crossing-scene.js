/*
3D背景は国土交通省「Project PLATEAU 渋谷区（2025年度）」と東京都「区部点群データ」を加工。配置の照合にPASCO CORPORATIONの渋谷駅周辺3Dデータ（CC BY 4.0）を使用。
Shibuya 3D scene adapted from Project PLATEAU (Shibuya 2025, MLIT), Tokyo Metropolitan Government point cloud data, and PASCO CORPORATION (CC BY 4.0).
© OpenStreetMap contributors • 地理院タイル（全国最新写真）を参照
https://www.geospatial.jp/ckan/dataset/plateau-13113-shibuya-ku-2025
https://www.mlit.go.jp/plateau/site-policy/
https://www.geospatial.jp/ckan/dataset/tokyopc-23ku-2024
https://3dcel.com/opendata/
https://creativecommons.org/licenses/by/4.0/
https://maps.gsi.go.jp/
https://www.openstreetmap.org/copyright
*/
(async()=>{
"use strict";
// Local coordinates in metres, forward axis towards the shopping streets.
function crossing(terrain,buildings){
 const mesh=[],pi=Math.PI;
 let seed=1967;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const linen=[1,.955,.905],glaze=[.57,.78,.87],pink=[1,.63,.69],sea=[.42,.82,.81],chrome=[.48,.52,.62],rose=[.96,.52,.54],cream=[1,.84,.63],navy=[.21,.26,.38],rail=[.65,.67,.75];
 function quad(a,b,c,d,id,col=linen,l=0,r=1,t=0,u=1){
  for(let i of [0,1,2,0,2,3])mesh.push(...[a,b,c,d][i],i===0||i===3?l:r,i<2?u:t,id,...col)
 }
 for(let j=0;j<terrain.length;j+=4)mesh.push(terrain[j]/100,terrain[j+1]/100,terrain[j+2]/100,0,0,terrain[j+3],1,1,1);
 quad([-210,-30,-.52],[210,-30,-.52],[210,240,-.52],[-210,240,-.52],1);
 function wall(a,b,z,h,mat,color,l,r){
  quad([...a,z],[...b,z],[...b,h],[...a,h],mat,color,l,r);
 }
 function ring(x,y,w,d,rot,rad,n=7){
  let pts=[],C=Math.cos(rot),S=Math.sin(rot);
  for(let i=0;i<4;i++){
   let a=(i===0||i===3?-1:1)*(w*.5-rad),b=(i<2?-1:1)*(d*.5-rad);
   for(let j=0;j<=(rad>0?n:0);j++){
    let th=pi*(1+(i+j/n)*.5),X=a+rad*Math.cos(th),Y=b+rad*Math.sin(th);
    pts.push([x+C*X-S*Y,y+S*X+C*Y]);
   }
  }
  return pts
 }
 function slab(x,y,z,w,d,h,mat,col,rot=0,rad=0,repeat=1,n=7){
  const pts=ring(x,y,w,d,rot,rad,n);
  let len=0;
  for(let i=0;i<pts.length;i++){
   let a=pts[i],b=pts[(i+1)%pts.length],m=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(m<.0001)continue;
   let u=len*repeat/w;len+=m;
   wall(a,b,z,z+h,mat,col,rad?u:0,rad?len*repeat/w:Math.max(1,Math.round(m*repeat/w)));
   if(!rad)continue;
   quad([x,y,z+h],[...a,z+h],[...b,z+h],[x,y,z+h],2,col);
   quad([x,y,z],[...b,z],[...a,z],[x,y,z],2,navy);
  }
  if(!rad){
   quad(...pts.map(p=>[...p,z+h]),2,col);
   quad(...pts.map(p=>[...p,z]),2,navy)
  }
 }
 function pole(x,y,z,h,w,col){slab(x,y,z,w,w,h,2,col,0,w*.49,1,2)}
 // Each building has an integer metre origin and indexed centimetre offsets.
 // Positions, including setbacks and roof shapes, share the road's local frame.
 const signed=new Int16Array(buildings.buffer,buildings.byteOffset,buildings.length);
 let total=0;
 for(let p=0;p<buildings.length;){
  total+=buildings[p+2];p+=6+3*buildings[p+1]+buildings[p+2]
 }
 const city=new Float32Array(total*9);
 for(let p=0,o=0;p<buildings.length;){
  const key=buildings[p++],nv=buildings[p++],ni=buildings[p++];
  const x=signed[p++],y=signed[p++],z=signed[p++],start=p;
  let min=65535,max=0,sx=0,sy=0;
  for(let i=0;i<nv;i++){
   sx+=buildings[p++];sy+=buildings[p++];
   min=Math.min(min,buildings[p]);max=Math.max(max,buildings[p++])
  }
  const cx=x+sx/nv*.01,cy=y+sy/nv*.01,theta=Math.atan2(cx,cy),cs=Math.cos(theta),sn=Math.sin(theta);
  for(let i=0;i<ni;i++){
   const k=start+3*buildings[p++],X=x+buildings[k]*.01,Y=y+buildings[k+1]*.01;
   city[o++]=X;city[o++]=Y;city[o++]=z+buildings[k+2]*.01;
   city[o++]=(X-cx)*cs-(Y-cy)*sn;city[o++]=(buildings[k+2]-min)*.01;
   city[o++]=20+key;
   city[o++]=(max-min)*.01;city[o++]=cs;city[o++]=sn;
  }
 }
 const lights=[[-34.1, -3.45, 7.7, [-33.64, 0.27, 6.07, 1, -0.13], [-31.95, -3.81, -28, 14], 0.34], [-32.25, 15.34, 5.35, null, [-28.99, 14.78, -31, -4], 0.25], [-26.59, -6.64, 5.55, null, null, 0.35], [-24.03, -15.39, 6.03, [-20.27, -16.22, 6.03, 0.29, 0.96], [-23.83, -12.78, 6, -18], 0.25], [-14.03, 14.23, 5.51, null, [-13.52, 13.75, 10, -11], 0.33], [-5.86, 21.78, 7.76, [-3.61, 20.79, 6.22, 0.52, -0.86], [-6.18, 19.43, 9, -11], 0.32], [16.94, 25.08, 7.21, [13.88, 25.62, 6.21, -0.24, -1], [16.53, 22.38, 0, 21], 0.37], [15.57, 13.1, 5.3, null, [15.13, 13.36, 0, 21], 0.26], [21.14, 9.12, 7.35, [21.46, 5.84, 6.05, -1, 0.13], [20.64, 8.13, 18, -10], 0.15], [14.25, -10.26, 7.88, [14.45, -6.41, 6.03, -1, 0.15], [11.99, -10.97, -9, 15], 0.0], [6.42, -15.51, 6.12, [2.78, -14.58, 6.01, 0.22, 0.98], [5.83, -17.72, -23, -13], 0.01]];
 const grove=[[-31.5, -15.61, 12.8, 4.27, 0.3], [-37.1, -30.07, 12.5, 3.75, 0.48], [-64.1, 0.0, 12.27, 6.1, 0.43], [-54.5, -7.96, 8.1, 2.55, 0.31], [-38.5, 43.16, 6.62, 1.24, 0.45], [-50.1, 47.3, 6.75, 1.29, 0.61], [5.2, 44.25, 7.94, 1.48, 0.62], [17.6, 28.72, 9.2, 1.24, 0.42], [19.3, 35.26, 8.48, 1.35, 0.53], [20.77, 43.27, 6.62, 1.16, 0.67], [26.3, 6.16, 10, 4.68, 0.08], [25.58, -14.33, 10.3, 5.1, -0.12], [1.85, -41.67, 13.5, 6.1, 0.38], [12.5, -40.3, 9.2, 4.5, 0.28]];
 // Survey grid to camera frame. Keep the same origin as the building and road meshes.
 function xy(e,n){e-=12;n+=12;return [.615661475*e+.788010754*n,-.788010754*e+.615661475*n]}
 function span(a,b,h,w,t,mat=chrome){
  const dx=b[0]-a[0],dy=b[1]-a[1];
  slab((a[0]+b[0])/2,(a[1]+b[1])/2,h-w/2,Math.hypot(dx,dy),t,w,2,mat,Math.atan2(dy,dx))
 }
 const steel=[.34,.345,.405],dark=[.16,.16,.22],red=[1,.21,.18],green=[.15,.95,.79],off=[.12,.18,.22];
 function fixture(p,u,z,ax,ay,walk){
  const R=Math.atan2(ay,ax)-52*pi/180+pi/2,C=Math.cos(R),S=Math.sin(R);
  const at=(a,b)=>[u[0]+a*C+b*S,u[1]+a*S-b*C];
  span(p,u,z+.12,.106,.13,steel);
  if(!walk)span(p,u,z-.12,.062,.09,steel);
  slab(...u,z-(walk?.47:.24),walk?.38:1.39,.265,walk?.94:.48,2,dark,R,walk?.035:.069,1,3);
  for(let j=0;j<(walk?2:3);j++){
   const a=walk?0:(j-1)*.451,h=z+(walk?(j-.5)*.445:0),s=walk?.137:.159;
   const color=walk?(j?off:green):(j==2?red:off);
   slab(...at(a,.219),h+s,s*2.25,.185,.036,2,steel,R);
   wall(at(a-s,.144),at(a+s,.144),h-s,h+s,walk?13:10,color)
  }
  if(!walk){
   slab(...at(0,0),z+.242,1.24,.24,.021,2,chrome,R);
   for(const dx of [-.45,0,.45])slab(...at(dx,.151),z+.17,.343,.17,.021,2,chrome,R);

   slab(...at(0,-.179),z-.118,.35,.11,.24,2,chrome,R)
   for(let a of [-.41,.41])slab(...at(a,-.144),z-.19,.046,.061,.38,2,rail,R)
  }
 }
 for(const [e,n,top,head,walk,ground] of lights){
  const a=xy(e,n);
  pole(...a,ground-.04,top-ground+.04,.182,steel);
  pole(...a,ground,1.44,.232,steel);
  pole(...a,top-.08,.09,.222,rail);
  slab(a[0],a[1]-.103,ground+1.28,.286,.183,.49,2,chrome,.02,.024,1,2);
  if(head)fixture(a,xy(head[0],head[1]),head[2],head[3],head[4],false);
  if(walk)fixture(a,xy(walk[0],walk[1]),ground+3.39,walk[2]-walk[0],walk[3]-walk[1],true);
 }
 function tree(e,n,h,r,ground){
  const [x,y]=xy(e,n);
  const tilt=Math.atan2(-x,y),cs=Math.cos(tilt),sn=Math.sin(tilt);
  const crown=Math.min(h*.365,Math.max(r,.31*h)),cy=h-crown;
  pole(x,y,ground-.1,cy-ground+.21,.135+r*.055,[.334,.259,.307]);
  for(let j=0;j<74;j++){
   let a=rnd()*2*pi,b=2*rnd()-1,dist=Math.sqrt(1-b*b)*Math.sqrt(rnd())*.855;
   let p=x+r*dist*Math.cos(a),q=y+r*dist*Math.sin(a),z=cy+crown*b*.844;
   let w=r*(.175+rnd()*.183),v=crown*(.18+rnd()*.166),l=.76+.19*rnd()+.164*b-.12*dist*Math.cos(a);
   let roll=(j%3===0?.99:0.05)+rnd()*.45;
   const c=Math.cos(roll),s=Math.sin(roll),off=tilt+(rnd()-.5)*1.3;
   function corner(i,k){
    const a=Math.cos(off),b=Math.sin(off);
    return [p+i*w*a-k*v*s*b,q+i*w*b+k*v*s*a,z+k*v*c]
   }
   quad(corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1),11,[1.11*l,.746*l,.845*l])
  }
 }
 for(let g of grove)tree(...g);
 // Stair canopies, dimensions estimated from the same laser survey.
 function canopy(e,n,w,d,angle,z){
  let [x,y]=xy(e,n),R=(angle-52)*pi/180,C=Math.cos(R),S=Math.sin(R);
  const q=(a,b)=>[x+a*C-b*S,y+a*S+b*C];
  for(let j of [-1,1]){
   slab(...q(0,j*d*.47),z,w,.16,.79,2,rail,R)
   for(let i=-2;i<=2;i++)pole(...q(i*w*.22,j*d*.47),z,2.63,.106,chrome)
  }
  slab(x,y,z+2.61,w,d,.14,2,chrome,R);
  slab(x,y,z+2.76,w-.08,d-.08,.15,2,glaze,R)
  for(let i=-3;i<=3;i++)slab(...q(i*w*.151,0),z+2.76,.08,d,.19,2,linen,R)
 }
 canopy(-33.2,19.74,9.1,4.25,8,.29);
 canopy(-8.34,23.79,9.1,4.05,9,.34);
 canopy(19.9,12.47,7.88,3.31,-44,.18);
 const out=new Float32Array(mesh.length+city.length);out.set(mesh);out.set(city,mesh.length);return out
}

// Lightweight background pass. Geometry is generated once, independently of the avatar.
async function shibuya(canvas,files){
 const g=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'low-power'});
 if(!g)throw Error('WebGL 2');
 const program=(vs,fs)=>{
  const prog=g.createProgram();
  for(const [type,source] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
   const sh=g.createShader(type);g.shaderSource(sh,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);
   g.compileShader(sh);g.attachShader(prog,sh);g.deleteShader(sh);
  }
  g.linkProgram(prog);return prog;
 };
 const scene=program(files.vert,files.frag),sky=program(files.quad,files.sky),post=program(files.quad,files.post);
 const geom=crossing(new Int16Array(files.roads),new Uint16Array(files.buildings));
 const vao=g.createVertexArray();g.bindVertexArray(vao);
 g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,geom,g.STATIC_DRAW);
 const vertexCount=geom.length/9;
 const images=await Promise.all([files.cloud,files.front,files.cast].map(async url=>{
  const i=new Image();i.src=url;await i.decode();return i
 }));
 for(const prog of [scene,sky,post])if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog));
 for(const [n,size,off] of [['xyz',3,0],['uv',2,12],['material',1,20],['tint',3,24]]){
  const a=g.getAttribLocation(scene,n);g.enableVertexAttribArray(a);g.vertexAttribPointer(a,size,g.FLOAT,false,36,off);
 }
 g.bindVertexArray(null);
 let target;
 for(let i=0;i<4;i++){
  const texture=g.createTexture();g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,texture);
  for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);
  if(i<3){
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,images[i]);g.generateMipmap(g.TEXTURE_2D);
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  }else{
   target=texture;g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
  }
 }
 const fb=g.createFramebuffer(),depth=g.createRenderbuffer();
 const u=(p,k)=>g.getUniformLocation(p,k);
 const vp=u(scene,'vp'),eye=u(scene,'eye'),pan=u(sky,'pan'),aspect=u(sky,'aspect'),screen=u(post,'screen');
 g.useProgram(scene);g.uniform1i(u(scene,'tiles'),1);g.uniform1i(u(scene,'shadows'),2);g.useProgram(post);g.uniform1i(u(post,'beauty'),3);
 let width=0,height=0;
 const mix=(a,b,r)=>a+(b-a)*r,clamp=t=>Math.min(1,Math.max(0,t));
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(devicePixelRatio||1,Math.sqrt((matchMedia('(pointer:coarse)').matches?1000000:1800000)/(w*h)),2);
  width=canvas.width=Math.max(1,Math.round(w*scale));height=canvas.height=Math.max(1,Math.round(h*scale));
  g.viewport(0,0,width,height);
  g.activeTexture(g.TEXTURE3);g.bindTexture(g.TEXTURE_2D,target);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,width,height,0,g.RGBA,g.UNSIGNED_BYTE,null);
  g.bindRenderbuffer(g.RENDERBUFFER,depth);g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,width,height);
  g.bindFramebuffer(g.FRAMEBUFFER,fb);g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,depth);
  g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,target,0);
  if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer');
 }
 function draw(x,y){
  if(!width||!height)return;
  const ar=width/height,factor=clamp((ar-.54)/1.08);
  const yaw=-5+x*7.5,tilt=mix(24,17,factor)+y*6;
  const a=yaw*Math.PI/180,b=tilt*Math.PI/180,s=Math.sin(a),c=Math.cos(a),v=Math.cos(b),h=Math.sin(b);
  const t=1/Math.tan(Math.min(116,mix(50,109,factor)+Math.max(0,ar-1.84)*14)*Math.PI/360);
  const px=x*2.15,py=y*1.15,pz=1.13+y*.18;
  const row=(a,b,c,q=0)=>[a,b,c,q-a*px-b*py-c*pz];
  const m=[row(c*t,-s*t,0),row(-h*s*t*ar,-h*c*t*ar,v*t*ar),row(s*v*1.0001,c*v*1.0001,h*1.0001,-.14),row(s*v,c*v,h)];
  g.bindFramebuffer(g.FRAMEBUFFER,fb);g.clear(g.DEPTH_BUFFER_BIT);g.disable(g.DEPTH_TEST);
  g.useProgram(sky);g.uniform2f(pan,yaw/160,-(tilt-14)/95);g.uniform2f(aspect,factor,1);
  g.drawArrays(g.TRIANGLES,0,3);
  g.useProgram(scene);g.bindVertexArray(vao);g.enable(g.DEPTH_TEST);
  g.uniformMatrix4fv(vp,false,Float32Array.from({length:16},(_,i)=>m[i%4][i>>2]));g.uniform3f(eye,px,py,pz);
  g.drawArrays(g.TRIANGLES,0,vertexCount);
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);g.bindFramebuffer(g.FRAMEBUFFER,null);
  g.useProgram(post);g.uniform2f(screen,width,height);g.drawArrays(g.TRIANGLES,0,3);
 }
 return {resize,draw}
}

const files={"vert":"in vec3 xyz;\nin vec2 uv;\nin float material;\nin vec3 tint;\nuniform mat4 vp;\nout vec3 pos;\nout vec2 tex;\nout vec3 base;\nflat out int id;\nvoid main(){\n pos=xyz;tex=uv;base=tint;id=int(material+.5);\n gl_Position=vp*vec4(pos,1.);\n}\n","frag":"in vec3 pos;\nin vec2 tex;\nin vec3 base;\nflat in int id;\nuniform vec3 eye;\nuniform vec2 screen;\nuniform vec2 look;\nuniform sampler2D clouds,tiles,shadows;\nout vec4 f;\n// Location and paint pitch fitted to the Tokyo aerial laser intensity, in metres.\n// The stripe normal differs from the crossing axis. Keep the two independent.\nfloat zebra(vec2 p,vec2 a,vec2 b,float width,vec2 freq,float phase,float first,float last,float splay){\n vec2 d=normalize(b-a);\n vec2 st=vec2(dot(p-a,d),dot(p-a,vec2(-d.y,d.x)));\n float stripe=dot(st,freq)-phase;\n float aa=clamp(.54*fwidth(stripe),.004,.53);\n float side=abs(st.y-splay*st.x)-width*.5;\n float end=max(first-.25-stripe,stripe-last-.25);\n float gate=1.-smoothstep(-aa,aa,max(side,end));\n float ink=1.-smoothstep(.245-aa,.245+aa,abs(fract(stripe+.5)-.5));\n return gate*mix(ink,.49,smoothstep(.15,.51,aa));\n}\nfloat noise(vec2 p){\n vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));\n a+=dot(a,a.yzx+33.33);\n return fract((a.x+a.y)*a.z);\n}\nfloat fb(vec2 p){\n vec2 i=floor(p),a=fract(p);\n a=a*a*(3.-2.*a);\n return mix(mix(noise(i),noise(i+vec2(1,0)),a.x),mix(noise(i+vec2(0,1)),noise(i+1.),a.x),a.y);\n}\nfloat grit(vec2 p){return fb(p)*.44+fb(p*2.1)*.28+fb(p*4.2)*.18+fb(p*8.4)*.1;}\nvoid main(){\n vec3 c;\n vec3 v=pos-eye;\n float dist=length(v);\n vec3 n=normalize(cross(dFdx(v),dFdy(v)));\n vec2 coord=gl_FragCoord.xy/screen;\n float sun=clamp(dot(n,normalize(vec3(-.72,-.47,.72))),0.,1.);\n vec3 light=mix(vec3(.75,.78,.93),vec3(1.21,1.08,.99),sun);\n if(id==1){\n  vec2 p=mat2(.615661,.788011,-.788011,.615661)*pos.xy+vec2(12.,-12.);\n  float line=zebra(p,vec2(-8.5,14.72),vec2(9.6,-11.58),9.55,vec2(1.1134,-.0808),.053,0.,34.,0.);\n  line=max(line,zebra(p,vec2(-22.4,-12.8),vec2(5.2,-18.7),6.25,vec2(1.108,-.0897),.376,0.,30.,0.));\n  line=max(line,zebra(p,vec2(-28.2,13.8),vec2(-31.2,-3.8),6.1,vec2(1.1114,-.0293),-.402,0.,19.,0.));\n  line=max(line,zebra(p,vec2(19.65,7.94),vec2(17.15,-9.86),8.15,vec2(1.1101,.0287),-.16,1.,19.,.046));\n  line=max(line,zebra(p,vec2(.3,21.6),vec2(14.5,18.4),8.8,vec2(1.1127,-.0098),.276,0.,15.,.019));\n  float rough=grit(p*1.4);\n  float lit=smoothstep(-.55,.55,pos.y-.36*pos.x-6.1+.9*(rough-.5));\n  float leaf=grit(p*.59);\n  lit=max(lit,smoothstep(.45,.68,leaf));\n  float grit1=noise(floor(p*245.))-.5;\n  vec3 asphalt=mix(vec3(.215,.22,.305),vec3(.49,.425,.465),lit)+.11*(rough-.5);\n  vec3 paint=mix(vec3(.65,.675,.81),vec3(1.,.92,.87),lit);\n  c=mix(asphalt,paint,line*(.97-.17*smoothstep(.64,.91,rough+grit1*.38)))+grit1*.113;\n  c+=.09*vec3(1.,.71,.66)*smoothstep(3.,20.,pos.y);\n }else if(id==12){\n  vec2 tile=vec2(pos.x+pos.y,pos.x-pos.y)*2.1;\n  vec2 seams=abs(fract(tile)-.5);\n  float joint=1.-smoothstep(.01,.047,min(seams.x,seams.y));\n  c=vec3(.76,.685,.715)*(.92+.12*noise(floor(tile))-.065*joint);\n }else if(id>=20){\n  int key=id-20;\n  float z=tex.y,top=base.x,u=tex.x;\n  vec3 milk=light*vec3(.99,.955,.922), mint=light*vec3(.42,.84,.86), blush=light*vec3(1.,.696,.735);\n  vec3 trim=key%3==0?blush:key%3==1?mint:milk;\n  bool right=key==1, left=key==3, plaza=key==6;\n  bool glass=right||(left&&z>31.)||(!plaza&&!left&&key%4==1);\n  bool shop=z<6.1;\n  vec2 cell=shop?vec2(11.,6.1):glass?vec2(17.,22.):vec2(15.2,18.9);\n  vec2 q=vec2(u,shop?6.1-z:8.-z)/cell;\n  vec2 idx=shop?vec2(.5,.5):glass?vec2(0.,.5):(key%3==0?vec2(.5,0.):vec2(0.));\n  vec3 wallColor=textureGrad(tiles,idx+.5*clamp(fract(q),.007,.993),dFdx(q)*.5,dFdy(q)*.5).rgb;\n  c=wallColor*mix(light,vec3(1.),.52);\n  vec3 refl=reflect(normalize(v),n);\n  vec3 skyColor=textureLod(clouds,vec2(.51+.48*refl.x,.74-.69*refl.z),1.).rgb;\n  if(!shop){\n   if(glass)c=mix(c,skyColor*vec3(.84,.89,.99),.46);\n   else c*=mix(vec3(1.),trim,.22);\n   if(z<7.7)c=trim;\n   if(abs(z-7.7)<.15||abs(z-6.3)<.22)c=milk;\n   if(z>top-1.6)c=trim;\n   if(right){\n    if(z>39.6)c=mix(c,milk,.37);\n    if(abs(z-39.6)<.78||abs(z-34.8)<.27||abs(z-11.8)<.28)c=milk;\n   }\n   if(left){\n    if(z>27.&&z<31.8)c=mix(mint,c,.56);\n    if(abs(z-27.)<.53||abs(z-31.6)<.3)c=milk;\n   }\n   if(plaza){\n    if(z>27.)c=mix(c,mint,.45);\n    if(z>31.)c=mix(mint,skyColor,.13+.37*smoothstep(34.,40.,z));\n    if(z>30.8&&z<31.4)c=milk;\n    if(u<-2.3&&u>-4.3&&z<26.)c=mix(milk,blush,.78);\n    if(u<-6.&&u>-12.&&z>10.&&z<24.)c=mix(c,milk,.42);\n   }\n   if(left&&z>11.8&&z<26.7){\n    if(u>7.&&u<10.)c=mix(blush,milk,.37);\n    if(u<-8.&&u>-12.){\n     float frame=1.-smoothstep(1.69,1.92,abs(u+10.));\n     c=mix(milk,mix(skyColor,mint,.31),frame);\n    }\n    if(abs(z-20.)<.62)c=mix(blush,milk,.28);\n    if(abs(z-20.65)<.09||abs(z-19.34)<.09)c=milk;\n   }\n   if(key==49){\n    c=mix(milk,skyColor,.38)*(.86+.14*sun)+.032*sin(z*5.);\n    if(z>40.)c=mix(c,blush,.75);\n    if(z>8.&&z<28.)c=mix(c,skyColor,.7)*vec3(.72,.78,.92);\n    if(z>42.&&z<48.)c=mix(blush,skyColor,.34);\n    if(abs(z-41.)<.3||abs(z-49.)<.3)c=milk;\n   }\n   vec4 box=vec4(0.);\n   if(right)box=vec4(0.,23.1,32.,19.8);\n   if(left)box=vec4(.8,39.8,35.,15.9);\n   if(plaza)box=z<17.8?vec4(4.,13.,11.,8.4):vec4(4.,23.,11.,9.1);\n   if(key==17)box=vec4(-2.,21.,11.,16.);\n   if(key==5)box=vec4(1.,20.,12.,22.);\n   if(key>17&&key%5==1&&top>17.)box=vec4(0.,top*.57,6.,top*.45);\n   vec2 screenUV=(vec2(u,z)-box.xy)/max(vec2(1.),box.zw)+.5;\n   if(box.z>0.){\n    vec2 edge=abs(vec2(u,z)-box.xy)-.5*box.zw;\n    float d=max(edge.x,edge.y);\n    if(d<.33)c=milk*.83;\n    if(d<0.){\n     vec2 s=vec2(screenUV.x,1.-screenUV.y);\n     vec2 st=(left||key==17||(plaza&&z<17.8))?vec2(.015,.095)+s*vec2(.4,.81):vec2(.54,.12)+s*vec2(.44,.78);\n     c=textureLod(clouds,st,1.6).rgb*vec3(.94,.924,1.)+.03;\n     if(left)c=mix(c,blush,.16);\n     if(right)c=mix(c,vec3(.22,.45,.72),.17);\n    }\n   }\n   if(glass&&(!left||z>47.85)){\n    vec2 grid=vec2(u/(right?1.17:2.45),z/3.65);\n    vec2 f1=abs(fract(grid)-.5);\n    float fin=1.-smoothstep(.027,.086,f1.x);\n    float ledge=1.-smoothstep(.012,.043,f1.y);\n    c=mix(c,milk,max(.83*fin,.38*ledge));\n    c+=vec3(1.,.84,.79)*pow(max(0.,dot(refl,normalize(vec3(-.60,-.61,.515)))),65.);\n   }\n   if(z>top-.32||abs(n.z)>.66)c=milk*.88;\n  }\n }else if(id==11){\n  vec2 p=tex*2.-1.;\n  float r=length(p);float l=grit(tex*11.);\n  if(r>.63+.5*l)discard;\n  c=base*(1.22-.37*r+.52*(l-.5)-.27*p.y-.12*p.x);\n }else if(id==13){\n  vec2 p=tex*2.-1.; float body=length(p*vec2(1.,.72));\n  c=base*(1.22-.5*body);\n \n }else if(id==10){\n  float rim=length(tex-.5);if(rim>.48)discard;\n  c=base*(1.38-.45*rim)+.13*pow(max(0.,1.-length(tex-vec2(.4,.3))),7.);\n  c=mix(c,vec3(.17,.18,.24),smoothstep(.41,.48,rim));\n }else if(id==2){\n  c=light*base;\n }else c=base*light;\n if(id==1||id==12){\n  vec2 w=mat2(.615661,.788011,-.788011,.615661)*pos.xy+vec2(20.,-15.);\n  float shade=texture(shadows,.5+w/144.).r;\n  c*=mix(vec3(1.),vec3(.615,.65,.79),shade);\n }\n if(id!=1&&id!=12)c*=.8+.2*smoothstep(.55,5.,pos.z);\n float haze=.088*smoothstep(4.,39.,dist)+.39*smoothstep(35.,145.,dist);\n c=mix(c,vec3(.914,.801,.9),haze*(id==69?.58:1.));\n f=vec4(c,clamp(dist/125.,0.,1.));\n}\n","sky":"in vec2 point;\nuniform sampler2D clouds;\nuniform vec2 pan;\nuniform vec2 aspect;\nout vec4 f;\nvoid main(){\n vec2 p=vec2(mix(.302,.5,aspect.x),mix(.645,.7,aspect.x))+(point-.5)*vec2(mix(.39,.96,aspect.x),mix(-1.24,-.98,aspect.x))+vec2(pan.x,pan.y*.19);p.x=1.-abs(1.-abs(p.x));\n vec3 c=texture(clouds,clamp(p,.002,.998)).rgb;\n f=vec4(c,1.);\n}\n","quad":"out vec2 point;\nvoid main(){\n point=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);\n gl_Position=vec4(point*2.-1.,0.,1.);\n}\n","post":"in vec2 point;\nuniform sampler2D beauty;\nuniform vec2 screen;\nout vec4 f;\nvoid main(){\n vec2 p=point-.5;\n float edge=dot(p,p);\n vec2 u=point+p*(edge-.17)*.024;\n vec4 t=texture(beauty,u);\n float unit=min(screen.x,screen.y)/825.;\n vec2 pix=unit/screen;\n float blur=smoothstep(.055,.73,t.a)*3.1+.34+edge*.78;\n vec3 c=t.rgb;\n vec3 bloom=vec3(0);\n vec2 d=vec2(.94,.34);\n for(int i=0;i<12;i++){\n  float a=(float(i)+.5)/12.;\n  d=mat2(-.737,.676,-.676,-.737)*d;\n  c+=texture(beauty,u+pix*d*sqrt(a)*blur).rgb;\n  bloom+=max(texture(beauty,u+pix*d*(5.+27.*a)).rgb-.67,vec3(0));\n }\n c/=13.;\n vec2 shift=p*pix*edge*5.;\n c.r=mix(c.r,texture(beauty,u+shift).r,.23);\n c.b=mix(c.b,texture(beauty,u-shift).b,.23);\n c+=bloom*.026;\n c=c*vec3(.996,.976,.987)+vec3(.029,.021,.046);\n c*=1.02-.29*edge;\n c+=.018*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);\n f=vec4(c,1.);\n}\n"};
files.cloud="crossing-sky.webp";files.front="crossing-front.webp";files.cast="crossing-cast.webp";
[files.buildings,files.roads]=await Promise.all(["crossing-buildings.bin","crossing-streets.bin"].map(async path=>{const r=await fetch(path,{priority:"low"});if(!r.ok)throw Error(path);return r.arrayBuffer()}));
// Keep the photo poster for first paint, reflective finishes and WebGL fallback.
const poster=document.querySelector('img.sky');
const host=poster.parentElement.parentElement;
const studio=host.classList.contains('exposure');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const coarse=matchMedia('(pointer:coarse)');
const canvas=document.createElement('canvas');
canvas.id='shibuya-3d';
canvas.setAttribute('aria-hidden','true');
host.append(canvas);
let scene=null,token=0,dirty=true,raf=0,last=0,x=0,y=0,tx=0,ty=0;
let grab=null,locked=false,previousTap=-1000;
const clamp=v=>Math.min(1,Math.max(-1,v));
function schedule(){
 if(scene&&!document.hidden&&!raf)raf=requestAnimationFrame(draw);
}
function frameTarget(a,b){
 tx=reduced.matches?0:clamp(a);
 ty=reduced.matches?0:clamp(b);
 if(Math.abs(tx-x)+Math.abs(ty-y)>.001)schedule()
}
function fallback(){
 scene=null;
 canvas.classList.remove('ready');
 cancelAnimationFrame(raf);raf=0;
}
function draw(now){
 raf=0;
 if(!scene||document.hidden)return;
 const dt=now-last;
 if(!dirty && dt<(coarse.matches?31:16)){schedule();return}
 const k=1-Math.exp(-Math.min(Math.max(dt,1),64)*(grab?0.012:0.005));
 x+=(tx-x)*k;y+=(ty-y)*k;
 const moving=Math.abs(x-tx)+Math.abs(y-ty)>.002;
 if(!moving){x=tx;y=ty}
 last=now;
 try{
  if(dirty){scene.resize();dirty=false}
  scene.draw(x,y);
  canvas.classList.add('ready');
 }catch(e){fallback();return}
 if(moving)schedule()
}
function resize(){dirty=true;schedule()}
function reset(){locked=false;grab=null;frameTarget(0,0)}
// Never intercept the character, instruments, wardrobe, links or audio controls.
const outside=e=>!e.target.closest('a,button,input,textarea,select,nav,header,.panel,#stage,.display,#picks,#tone-panel,#audio-load');
window.addEventListener('pointerdown',e=>{
 if(studio||!e.isPrimary||e.button!==0||!outside(e))return;
 grab={id:e.pointerId,u:e.clientX,v:e.clientY,x:tx,y:ty,at:e.timeStamp,moved:false};
},{passive:true});
window.addEventListener('pointermove',e=>{
 if(!e.isPrimary)return;
 if(grab&&grab.id===e.pointerId){
  const dx=e.clientX-grab.u,dy=e.clientY-grab.v;
  if(Math.hypot(dx,dy)>4)grab.moved=locked=true;
  if(grab.moved)frameTarget(grab.x-2.6*dx/innerWidth,grab.y+2.6*dy/innerHeight);
 }else if(!e.buttons&&e.pointerType==='mouse'&&!locked&&outside(e)){
  const scale=studio?.21:.48;
  frameTarget(scale*(2*e.clientX/innerWidth-1),scale*(1-2*e.clientY/innerHeight))
 }
},{passive:true});
window.addEventListener('pointerup',e=>{
 if(!grab||e.pointerId!==grab.id)return;
 const tap=!grab.moved&&e.timeStamp-grab.at<400;
 grab=null;
 if(tap){
  if(e.timeStamp-previousTap<350)reset();
  else if(!locked)frameTarget(.48*(2*e.clientX/innerWidth-1),.48*(1-2*e.clientY/innerHeight));
  previousTap=e.timeStamp
 }
},{passive:true});
window.addEventListener('pointercancel',()=>{grab=null},{passive:true});
window.addEventListener('blur',()=>{grab=null});
window.addEventListener('resize',resize,{passive:true});
window.addEventListener('pageshow',resize);
document.addEventListener('visibilitychange',resize);
reduced.addEventListener?.('change',reset);
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(host);
async function start(){
 const version=++token;
 try{
  const result=await shibuya(canvas,files);
  if(version!==token)return;
  scene=result;resize();
 }catch(e){if(version===token)fallback()}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();token++;fallback()});
canvas.addEventListener('webglcontextrestored',start);
if('requestIdleCallback' in window)window.requestIdleCallback(start,{timeout:1200});
else requestAnimationFrame(start);

})().catch(()=>{/* Retain the server-rendered fallback. */});
