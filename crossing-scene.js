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
// Local coordinates in metres, forward axis towards the shopping streets.
function crossing(terrain,buildings,crowns,trunks){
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
   // Short curved sun visors with open lower rims on the vehicle lights.
   if(walk){
    slab(...at(a,.214),h+s,s*2.25,.177,.026,2,steel,R);
    for(const side of [-1,1])slab(...at(a+side*s*1.08,.196),h-s,.016,.127,2*s,2,steel,R)
   }else{
    const rim=(t,depth)=>[...at(a+s*1.06*Math.cos(t),.138+depth*(.085+.132*Math.sin(t))),h+s*1.06*Math.sin(t)];
    for(let i=0;i<8;i++){
     const x=pi*i/8,y=pi*(i+1)/8;
     quad(rim(x,0),rim(y,0),rim(y,1),rim(x,1),2,steel);
    }
   }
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
  slab(...a,ground-.08,.372,.372,.17,2,steel);
  for(let h of [.14,1.44,top-ground-.48])slab(...a,ground+h,.267,.267,.044,2,chrome);
  slab(a[0],a[1]-.103,ground+1.28,.286,.183,.49,2,chrome,.02,.024,1,2);
  if(head)fixture(a,xy(head[0],head[1]),head[2],head[3],head[4],false);
  if(walk)fixture(a,xy(walk[0],walk[1]),ground+3.39,walk[2]-walk[0],walk[3]-walk[1],true);
 }
 function tree(e,n,h,r,ground){
  const [x,y]=xy(e,n);
  const tilt=Math.atan2(-x,y),cs=Math.cos(tilt),sn=Math.sin(tilt);
  const crown=Math.min(h*.365,Math.max(r,.31*h)),cy=h-crown;
  const start=mesh.length;crowns.push([x,y,cy,r,crown,ground-.1,(.135+r*.055)*.5]);
  pole(x,y,ground-.1,cy-ground+.21,.135+r*.055,[.334,.259,.307]);
  trunks.push([start,mesh.length]);
  // Tapered forks stay inside each tree's existing crown envelope.
  const bark=[.365,.277,.309];
  function limb(a,b,w,t){
   const d=norm(sum(b,a,-1)),i=norm(cross(d,[1,0,0])),k=cross(i,d);
   const point=(p,r,j)=>sum(sum(p,i,r*Math.cos(j)),k,r*Math.sin(j));
   const step=2*pi/5;
   for(let j=0;j<5;j++){
    let s=j*step;
    quad(point(a,w,s),point(a,w,s+step),point(b,t,s+step),point(b,t,s),15,bark)
   }
  }
  for(let j=0;j<6;j++){
   const a=j*2.39996+x,L=r*(.43+.12*Math.cos(j*4));
   const node=[x+L*.4*Math.cos(a),y+L*.4*Math.sin(a),cy-crown*(.77-.07*(j%3))];
   const root=[x,y,cy-crown*(1.28-.075*(j%4))];
   const w=.041+r*.016;
   limb(root,node,w,w*.71);
   for(let dir of [-1,1]){
    const t=a+dir*.49;
    limb(node,[x+L*Math.cos(t),y+L*Math.sin(t),cy-crown*(.26+.18*dir)],w*.68,.014);
   }
  }
  // Cast tree surround with a ribbed iron top.
  if(y> -1){
   const w=Math.min(1.33,.74+.13*r);
   slab(x,y,ground-.12,w,w,.17,2,chrome,tilt);
   quad(...ring(x,y,w-.09,w-.09,tilt,0).map(p=>[...p,ground+.055]),16,dark)
  }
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
   slab(...q(0,j*d*.47),z,w,.16,.79,17,rail,R);
   slab(...q(0,j*d*.47),z+.79,w+.036,.224,.064,2,linen,R);
   slab(...q(0,j*d*.47),z+.068,w+.018,.195,.123,2,steel,R);
   slab(...q(0,j*d*.47),z+1.015,w,.068,.057,2,chrome,R);
   slab(...q(0,j*d*.47),z+2.42,w,.138,.16,2,steel,R);
   slab(...q(0,j*d*.47),z+2.586,w,.13,.02,14,cream,R);
   for(let i=-2;i<=2;i++)pole(...q(i*w*.22,j*d*.47),z,2.63,.106,chrome)
  }
  slab(x,y,z+2.61,w,d,.14,2,chrome,R);
  slab(x,y,z+2.76,w-.08,d-.08,.15,2,glaze,R)
  for(let i=-3;i<=3;i++)slab(...q(i*w*.151,0),z+2.76,.08,d,.19,2,linen,R)
 }
 canopy(-33.2,19.74,9.1,4.25,8,.29);
 canopy(-8.34,23.79,9.1,4.05,9,.34);
 canopy(19.9,12.47,7.88,3.31,-44,.18);
 // Front edges in the same local survey grid as the building shells.
 // A bay uses along-wall metres, outward offset and height above the plinth.
 function frontage(x,y,X,Y,z,u,U,kind,top){
  const len=Math.hypot(X-x,Y-y),angle=Math.atan2(Y-y,X-x);
  const C=(X-x)/len,S=(Y-y)/len;
  const at=(s,d)=>[x+C*s+S*d,y+S*s-C*d];
  const bar=(s,d,h,w,t,b,col,id=2)=>slab(...at(s,d),z+h,w,t,b,id,col,angle);
  const band=(h,d,b,col,id=2)=>bar(len*.5,d*.45,h,len+.04,d*1.1,b,col,id);
  const aluminium=[.81,.815,.86],bronze=[.56,.401,.435],ivory=[.98,.915,.851];
  const accent=kind===1?[.54,.8,.84]:[1.,.675,.685];
  // Recessed mezzanine transom, windbreak piers, projecting shop canopy.
  const bays=Math.round(len/3.55),pitch=len/bays;
  band(3.18,1.04,.18,aluminium);
  band(3.36,1.08,.085,ivory);
  bar(len/2,1.016,3.11,len,.058,.075,[1,.83,.60],14);
  band(5.98,.42,.22,aluminium);
  band(6.19,.56,.12,ivory);
  band(7.69,.49,.18,ivory);
  for(let j=0;j<bays;j++){
   const s=(j+.5)*pitch;
   bar(s,.12,-.15,.235,.34,3.33,kind===1?aluminium:bronze);
   bar(s,.145,-.14,.31,.39,.53,steel);
   bar(s,.098,3.45,.153,.23,2.53,ivory);
   bar(s,.57,3.445,.081,.93,.09,rail);
  }
  if(kind===1){
   // Mullions follow the phase of the glass grid around the corner.
   for(let j=Math.ceil(u/1.17-.5);(j+.5)*1.17<U;j++){
    const s=((j+.5)*1.17-u)*len/(U-u);
    bar(s,.117,7.87,.122,.292,top-7.87,aluminium);
   }
   for(let h of [11.82,34.8,39.58,top-.22]){
    band(h-.18,.28,.15,chrome);band(h-.03,.38,.2,ivory);
   }
   bar(.08,.06,7.87,.26,.29,top-7.87,ivory);
  }else{
   const stop=kind===3?27:top-1;
   for(let i=0;9.1+i*4.725<stop;i++){
    let h=9.1+i*4.725;
    const width=kind===6?len-1.4:len;
    bar(width/2,.20,h-.13,width,.46,.124,bronze);
    bar(width/2,.24,h,width,.55,.23,accent);
    bar(width/2,.276,h+.239,width,.583,.085,ivory);
   }
   band(top-.55,.56,.31,aluminium);
   band(top-.23,.64,.21,ivory);
  }
 }
 frontage(15.81,71.36,13.71,51.49,.21,-16.79,-10.04,1,52.13);
 frontage(13.71,51.49,25.73,39.41,.21,-10.04,6.04,1,52.13);
 frontage(25.73,39.41,42.95,47.86,.21,6.04,17.87,1,39.79);
 frontage(-69.57,23.79,-38.85,39.30,.35,-27.25,4.53,3,31.36);
 frontage(-38.85,39.30,-36.22,52.11,.35,4.53,15.96,3,31.36);
 frontage(-19.83,84.14,-1.59,65.52,.44,-18.65,-.67,6,20.87);
 // Crown railing and short maintenance posts on the upper billboard.
 function parapet(x,y,X,Y,z){
  const d=Math.hypot(X-x,Y-y),n=Math.ceil(d/2.7),r=Math.atan2(Y-y,X-x);
  for(let j=0;j<=n;j++)slab(x+(X-x)*j/n,y+(Y-y)*j/n,z-.12,.095,.095,1.13,2,rail,r);
  for(const h of [.48,.99])span([x,y],[X,Y],z+h,.072,.086,linen);
 }
 parapet(13.71,51.49,25.73,39.41,52.34);
 parapet(25.73,39.41,37.59,45.23,52.34);
 parapet(-69.67,23.92,-48.27,34.72,50.65);
 const out=new Float32Array(mesh.length+city.length);out.set(mesh);out.set(city,mesh.length);return out
}

// World axes: X across the crossing, Y into the street, Z up. Units are metres.
const sum=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.sqrt(dot(a,a));
const norm=a=>mul(a,1/(len(a)||1));
const mix3=(a,b,t)=>sum(mul(a,1-t),b,t);
const rot=(q,p)=>sum(p,cross(q,sum(cross(q,p),p,q[3])),2);
function compose(a,b){
 const xyz=sum(sum(cross(a,b),b,a[3]),a,b[3]);
 const w=a[3]*b[3]-dot(a,b),l=Math.sqrt(dot(xyz,xyz)+w*w)||1;
 return [xyz[0]/l,xyz[1]/l,xyz[2]/l,w/l];
}
const inv=q=>[-q[0],-q[1],-q[2],q[3]];
const turn=(axis,r)=>[...mul(axis,Math.sin(r*.5)),Math.cos(r*.5)];
const I=[1,0,0],J=[0,1,0],K=[0,0,1];
const basis=(a,b)=>compose(turn(K,-a),turn(I,Math.PI/2+b));
const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
const origin=[.184,0,-.007]; // v02 origin relative to body-weighted centre of mass
const shape=[];
function bead(x,y,z,r){shape.push([...sum(origin,[x,y,z]),r])}
// Multiple contact points along the rim, both horns, fretboard and tuners.
for(const [x,lower,upper] of [[-.466,-.073,.099],[-.419,-.122,.127],[-.35,-.136,.121],[-.28,-.11,.094],[-.21,-.086,.081],[-.148,-.082,.093],[-.092,-.095,.122]]){
 for(let i=0;i<5;i++)bead(x,lower+(upper-lower)*i/4,0,.030);
}
bead(-.054,.142,0,.024);bead(-.35,-.09,.025,.017);
for(let i=0;i<16;i++)bead(-.127+i*.04,0,.02,i>=12?.027:.022);
bead(.477,-.011,.017,.023);bead(.39,.041,.018,.018);
function relative(q){
 const a=rot(q,I),b=rot(q,J),c=rot(q,K);
 return shape.map(([x,y,z,r])=>[a[0]*x+b[0]*y+c[0]*z,a[1]*x+b[1]*y+c[1]*z,a[2]*x+b[2]*y+c[2]*z,r])
}
function surface(a,b,c,id){
 const u=sum(b,a,-1),v=sum(c,a,-1),n=norm(cross(u,v));
 if(dot(n,n)<.5)return null;
 const tri={p:[a,b,c],n,id,edges:[]};
 for(let i=0;i<3;i++){
  const e=sum(tri.p[(i+1)%3],tri.p[i],-1);
  tri.edges.push({e,side:cross(n,e),len2:dot(e,e)});
 }
 return tri
}
function closest(t,p){
 let ds=Infinity,best;
 for(let i=0;i<3;i++){
  const a=t.p[i],{e,side,len2}=t.edges[i],ap=sum(p,a,-1);
  if(dot(side,ap)>=0)continue;
  const d=sum(ap,e,-Math.max(0,Math.min(1,dot(ap,e)/len2))),r2=dot(d,d);
  if(r2<ds){ds=r2;best=d}
 }
 if(best)return best;
 return mul(t.n,dot(t.n,sum(p,t.p[0],-1)))
}
function* buildIndex(mesh,crowns,trunks){
 const cells=new Map(),cell=3;
 const key=(i,j)=>i*1024+j;
 function add(o,x,y,X,Y,lo,hi){
  Object.assign(o,{x,y,X,Y,lo,hi});
  for(let i=Math.floor(x/cell);i<=Math.floor(X/cell);i++)for(let j=Math.floor(y/cell);j<=Math.floor(Y/cell);j++){
   const k=key(i,j);
   if(!cells.has(k))cells.set(k,[]);
   cells.get(k).push(o)
  }
 }
 for(let i=0;i<mesh.length;i+=27){
  if(i&&i%(27*320)===0)yield;
  const id=mesh[i+5];
  if(id===11||id===2&&trunks.some(([a,b])=>i>=a&&i<b))continue;
  const x=Math.min(mesh[i],mesh[i+9],mesh[i+18]),X=Math.max(mesh[i],mesh[i+9],mesh[i+18]);
  const y=Math.min(mesh[i+1],mesh[i+10],mesh[i+19]),Y=Math.max(mesh[i+1],mesh[i+10],mesh[i+19]);
  const z=Math.min(mesh[i+2],mesh[i+11],mesh[i+20]),Z=Math.max(mesh[i+2],mesh[i+11],mesh[i+20]);
  if(z>17||Z<-.75||x>105||X< -105||Y< -10||y>115)continue;
  const point=j=>[mesh[j],mesh[j+1],mesh[j+2]];
  const t=surface(point(i),point(i+9),point(i+18),id);
  if(t)add(t,x,y,X,Y,z,Z)
 }
 // Replace transparent leaf sprites with a soft envelope, never solid billboards.
 for(const [x,y,z,r,h,base,w] of crowns){
  add({id:'leaves',center:[x,y,z],r,h},x-r,y-r,x+r,y+r,z-h,z+h);
  add({id:'trunk',center:[x,y,z],r:w},x-w,y-w,x+w,y+w,base,z+.11)
 }
 let stamp=0;
 function near(p,r,vertical=r){
  const [x,y,z]=p,a=[];
  stamp++;
  for(let i=Math.floor((x-r)/cell);i<=Math.floor((x+r)/cell);i++)for(let j=Math.floor((y-r)/cell);j<=Math.floor((y+r)/cell);j++){
   const group=cells.get(key(i,j));if(!group)continue;
   for(const t of group){
    if(t.stamp===stamp||x<t.x-r||x>t.X+r||y<t.y-r||y>t.Y+r||z<t.lo-vertical||z>t.hi+vertical)continue;
    t.stamp=stamp;a.push(t);
   }
  }
  return a;
 }
 function ground(x,y,below=4,local=null){
  let z=-.52,n=K;
  for(const t of local||near([x,y,0],.01,18)){
   if(x<t.x||x>t.X||y<t.y||y>t.Y)continue;
   if(!t.n||Math.abs(t.n[2])<.72)continue;
   const d=dot(t.n,sum(t.p[0],[x,y,0],-1))/t.n[2];
   if(d<=z||d>below)continue;
   if(t.edges.every(({side},i)=>dot(side,sum([x,y,d],t.p[i],-1))>=-1e-6)){
    z=d;n=t.n[2]<0?mul(t.n,-1):t.n
   }
  }
  return {z,n}
 }
 return {near,ground}
}
async function prepareIndex(mesh,crowns,trunks,g){
 const iterator=buildIndex(mesh,crowns,trunks);
 for(;;){
  const at=performance.now();
  do{
   const step=iterator.next();
   if(step.done)return step.value;
  }while(performance.now()-at<4);
  await new Promise(r=>requestAnimationFrame(r));
  if(g.isContextLost())return null;
 }
}
function collision(list,p,points,v){
 let best=null,deep=0;
 for(const t of list){
  if(t.n&&Math.abs(dot(t.n,sum(p,t.p[0],-1)))>.735)continue;
  for(const r of points){
   const x=p[0]+r[0],y=p[1]+r[1],z=p[2]+r[2],radius=r[3];
   if(x<t.x-radius||x>t.X+radius||y<t.y-radius||y>t.Y+radius||z<t.lo-radius||z>t.hi+radius)continue;
   let delta,normal;
   if(t.center){
    const u=x-t.center[0],w=y-t.center[1],h=t.h?z-t.center[2]:0;
    const m=t.h?t.r/t.h:1;
    delta=t.r+radius-Math.sqrt(u*u+w*w+h*h*m*m);
    if(delta<=deep)continue;
    normal=norm([u,w,h*m*m]);
   }else{
    const diff=closest(t,[x,y,z]),d2=dot(diff,diff);
    if(d2>=radius*radius)continue;
    const d=Math.sqrt(d2);delta=radius-d;
    if(delta<=deep)continue;
    normal=d>1e-7?mul(diff,1/d):mul(t.n,dot(v,t.n)>0?-1:1);
   }
   deep=delta;best={delta,normal,r:sum(r,normal,-radius),id:t.id}
  }
 }
 return best
}
// Integrate at 120 Hz with smaller steps for fast tips. The same samples
// feed Web Audio, so a dropped render frame cannot postpone a collision.
function* trajectory(env,p,q,v,w,right=I){
 const start=p;
 const path=[],hits=[],events=[];
 let travel=0,landed=0,rest=0,settle=null,pts=relative(q),last=-1;
 const touching=(p,pts)=>collision(env.near(p,.74),p,pts,v);
 const band=id=>id==='leaves'||id==='trunk'?id:id>=20?'building':id===1||id===12?'street':'fixture';
 for(let tick=1;tick<=720;tick++){
  const age=tick/120;
  if(settle){
   const f=smooth01((tick-settle.at)/46);
   q=spinPose.settle(settle.from,settle.to,f);
   pts=relative(q);
   // Constrain the lowest part against the road directly below each sample.
   p=[p[0],p[1],Math.max(...pts.map(r=>env.ground(p[0]+r[0],p[1]+r[1],p[2]+.26,settle.local).z-r[2]+r[3]))];
   for(let k=0;k<4;k++){
    const hit=touching(p,pts);if(!hit)break;
    p=sum(p,hit.normal,hit.delta+.0002)
   }
   if(f===1)rest=age;
  }else{
   const steps=Math.max(1,Math.ceil((len(v)+.72*len(w))/(120*.014)));
   const dt=1/(120*steps);
   const free=!env.near(p,.74+len(v)/120+.001).length;
   if(free){
    p=sum(p,v,1/120);p[2]-=4.903325/14400;v[2]-=9.80665/120;
    const omega=len(w);
    if(omega){q=compose(turn(mul(w,1/omega),omega/120),q);travel+=omega/120}
    w=mul(w,Math.exp(-.58/120));
   }
   for(let j=0;!free&&j<steps;j++){
    p=sum(p,v,dt);p[2]-=4.903325*dt*dt;v[2]-=9.80665*dt;
    const omega=len(w),a=omega*dt;
    if(a>0){q=compose(turn(mul(w,1/omega),a),q);travel+=a}
    w=mul(w,Math.exp(-.58*dt));
    const list=env.near(p,.74);
    if(!list.length)continue;
    pts=relative(q);
    for(let loop=0;loop<4;loop++){
     const hit=collision(list,p,pts,v);
     if(!hit)break;
     const {normal:n,r,delta,id}=hit,kind=band(id);
     p=sum(p,n,delta+.00015);
     const vel=sum(v,cross(w,r)),speed=-dot(vel,n);
     if(speed<=0)continue;
     const ground=n[2]>.68&&kind!=='leaves'&&kind!=='trunk';
     const leaf=kind==='leaves',bounce=leaf?.13:ground?.23:.46;
     // Contact impulse about the mass centre, with a dissipative tangential impulse.
     const arm=cross(r,n),ii=15;
     const impulse=(1+(speed>.8?bounce:0))*speed/(1+ii*dot(arm,arm));
     const tangent=sum(vel,n,speed),friction=Math.min(impulse*(ground?.68:.38),len(tangent)/(1+ii*dot(r,r)));
     const kick=sum(mul(n,impulse),norm(tangent),-friction);
     v=sum(v,kick);w=sum(w,cross(r,kick),ii);
     if(speed>1.1&&age-last>.055){
      const force=Math.min(1,speed/5)*(leaf?.42:1);
      const local=sum(rot(inv(q),r),origin,-1);
      hits.push({age,force,local});events.push({age,kind,p:[...p],normal:n,contact:sum(p,r)});
      last=age
     }
     // Dissipate the high-frequency flex of the neck after a rim hit.
     if(speed>1.1){
      const vn=dot(v,n);
      v=sum(mul(v,leaf?.4:ground?.64:.69),n,Math.max(vn*.48,speed*bounce*.54)-vn*(leaf?.4:ground?.64:.69));
      w=mul(w,Math.min(.68,20/(len(w)||1)));
     }
     if(!ground)continue;
     if(!landed)landed=age;
     const lateral=[v[0],v[1],0];
     v=sum(v,norm(lateral),-Math.min(len(lateral),6*dt));
     w=mul(w,Math.exp(-5*dt));
     if((len(v)<.62&&len(w)<4.2&&age-landed>.15)||age>5.25){
      const N=env.ground(p[0],p[1],p[2]+.24).n;
      const front=rot(q,K),target=dot(front,N)<0?mul(N,-1):N;
      const axis=cross(front,target),angle=Math.atan2(len(axis),dot(front,target));
      settle={at:tick,local:env.near(p,1.2,2),from:q,to:compose(turn(norm(axis),angle),q)};
      break
     }
    }
    if(settle)break;
   }
  }
  const d=len(sum(p,start,-1)),scale=.205+.795/(1+.22*d);
  const pan=Math.min(1,Math.max(-1,dot(sum(p,start,-1),right)/(3+.77*d)));
  path.push({age,p,q,scale,pan,x:0,y:0,z:1/scale-1,angle:travel,landed,phase:rest?'rest':settle?'roll':'air'});
  if(tick%6===0||rest&&tick<6)yield {path,hits,events};
  if(rest)break;
 }
 return {path,hits,events}
}

// One projection for the depth buffer, street, guitar, shadow and touch proxy.
function view(x,y,ar){
 const f=Math.min(1,Math.max(0,(ar-.54)/1.08));
 return {eye:[x*2.15,y*1.15,1.13+y*.18],a:(-5+x*7.5)*Math.PI/180,
  b:(24-7*f+y*6)*Math.PI/180,t:1/Math.tan(Math.min(116,50+59*f+Math.max(0,ar-1.84)*14)*Math.PI/360),ar}
}
function launch(env,cam,f,pose,dx,dy,prior){
 const {eye,a,b,t,ar}=cam,forward=[Math.sin(a),Math.cos(a),0];
 const distance=Math.max(.83,t*innerWidth/(1.76*f.w));
 const q=prior?.q||compose(basis(a,b),pose);
 let p=prior?.p||sum(sum(eye,forward,distance),rot(q,origin),-1);
 if(!prior)p[2]=env.ground(p[0],p[1]).z+.90;
 else p=[...p];
 const speed=Math.hypot(dx,dy),power=Math.min(1,Math.max(0,(speed/f.unit-1.8)/3.2));
 const up=Math.max(0,-dy/(speed||1)),side=dx/(speed||1);
 const direction=a+side*1.13;
 const range=speed?6+power*31:0;
 const lift=speed?1.7+power*4.5+up*(2+power*2):0;
 const v=[Math.sin(direction)*range,Math.cos(direction)*range,lift];
 const omega=rot(basis(a,b),mul([dy/(speed||1),side,.05*side],Math.min(22,2*Math.PI*speed/f.w)));
 const motion=trajectory(env,p,q,v,omega,[Math.cos(a),-Math.sin(a),0]);
 const first=motion.next().value;
 const {path,hits}=first;
 // A rethrow has its own launch position but keeps the first hover point.
 const session={home:prior?.home||p.slice(),rethrow:!!prior,path,hits,motion};
 return session;
}
function tracking(env,s,sample,x,y,returning,goal){
 const base=view(x,y,innerWidth/innerHeight);
 const t=returning;
 const entering=s.rethrow?1:smooth01(sample.age/.30);
 const exit=1-smooth01((t-.61)/.39);
 const blend=entering*exit;
 // A single eased segment, independent of bounces, holds and previous throws.
 const p=t>0?mix3(sample.p,s.home,t):sample.p;
 const q=t>0?spinPose.settle(sample.q,compose(basis(base.a,base.b),goal),t):sample.q;
 const O=sum(p,rot(q,origin));
 // Track the centre of mass more closely so the neck does not steer the camera.
 const pivot=mix3(p,O,.23),delta=sum(pivot,base.eye,-1);
 const reach=Math.hypot(delta[0],delta[1]),d=Math.max(.001,reach);
 const alpha=Math.atan2(delta[0],delta[1]);
 const bearing=base.a+Math.atan2(Math.sin(alpha-base.a),Math.cos(alpha-base.a));
 // Scale all three camera translations together. Meter zoom from the
 // original distance so the extra separation cannot cause more zoom.
 const follow=.5,run=Math.max(0,reach-5)*blend;
 const travel=run*.55, lift=Math.min(5.1,(reach-travel)*.26)*blend;
 const pull=travel*follow;
 const eye=sum(base.eye,[delta[0]/d,delta[1]/d,0],pull);
 eye[2]+=lift*follow;
 const refDistance=Math.hypot(reach-travel,delta[2]-lift);
 const target=Math.max(base.t,(refDistance-.12*run)*(base.ar<1?.53:.34));
 const focal=base.t+(target-base.t)*blend*follow;
 // Only pan beyond half strength if the subject approaches a frame edge.
 const aim=(s.rethrow?1:smooth01(sample.age/.235))*exit*(2-exit);
 const pitch=Math.atan2(pivot[2]-eye[2],reach-pull);
 function track(angle,mag){
  const room=Math.atan(.55/mag);
  return aim*(angle-room*Math.tanh((1-follow)*angle/room))
 }
 const a=base.a+track(bearing-base.a,focal);
 const b=base.b+track(pitch-base.b,focal*base.ar);
 const orientation=basis(a,b);
 const pose=compose(inv(orientation),q);
 return {a,b,eye,t:focal,home:s.home,p,q,O,pose,blend,ar:base.ar,
  tail:sum(O,rot(q,[-.29,0,0])),head:sum(O,rot(q,[.46,0,0]))};
}
function prepareProjection(packet,m,width,height){
 const {f,camera:c}=packet;
 const {O,q,pose}=c;
 const blend=c.blend*c.blend;
 const r=poseMatrix(pose),zoom=packet.zoom;
 const mv=new Float32Array(16);
 const axes=[rot(q,I),rot(q,J),rot(q,K),O];
 const originDepth=Math.max(.18,dot(m[3],O)+m[3][3]);
 for(let i=0;i<4;i++){
  const p=axes[i],last=i===3?1:0;
  const lens=last?1:-.43*r[i*3+2];
  const home=[(2*f.cx/width-1)*lens+(last?0:r[i*3])*1.76*zoom*f.w/width,
   (1-2*f.cy/height)*lens+(last?.052:r[i*3+1])*1.76*zoom*f.w/height,
   last?.78:-.53*r[i*3+2],lens];
  for(let j=0;j<4;j++){
   const raw=dot(m[j],p)+last*m[j][3];
   mv[i*4+j]=raw*blend+home[j]*originDepth*(1-blend)
  }
 }
 packet.clip=mv;
 const u=mv[12]/mv[15],v=mv[13]/mv[15];
 const display=Math.min(1,Math.max(116/f.w,(1-blend)+blend*width*c.t/(1.76*f.w*originDepth)));
 packet.rect=[(u+1)*width/2,(1-v)*height/2,display];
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
 const crowns=[],trunks=[];
 const geom=crossing(new Int16Array(files.roads),new Uint16Array(files.buildings),crowns,trunks);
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
 const body=u(scene,'body'),head=u(scene,'head'),hover=u(scene,'hover'),viewport=u(scene,'screen');
 let player=null,ready=false;
 async function bind(source){
  if(studio||ready)return;
  ready=true;
  try{
   const model=await openModel(canvas,source,g);
   if(g.isContextLost())return;
   const env=await prepareIndex(geom,crowns,trunks,g);
   if(!env)return;
   player={model,env}
  }catch(e){console.warn('Street model fallback',e)}
 }
 // The glass fragments share the street's depth buffer, lens pass and clipping.
 let shards;
 function drawFragments(packet,burst){
  if(!shards){
   const fx=program(
    'layout(location=0) in vec3 pos;layout(location=1) in vec4 tint;uniform mat4 clip;out vec4 color;void main(){color=tint;gl_Position=clip*vec4(pos,1.);}',
    'in vec4 color;out vec4 frag;void main(){frag=color;}');
   if(!g.getProgramParameter(fx,g.LINK_STATUS))throw Error(g.getProgramInfoLog(fx));
   const va=g.createVertexArray(),buf=g.createBuffer();
   g.bindVertexArray(va);g.bindBuffer(g.ARRAY_BUFFER,buf);
   g.enableVertexAttribArray(0);g.enableVertexAttribArray(1);
   g.vertexAttribPointer(0,3,g.FLOAT,false,28,0);
   g.vertexAttribPointer(1,4,g.FLOAT,false,28,12);
   shards={fx,va,buf,clip:u(fx,'clip')};
  }
  const {O,q}=packet.camera;
  const ground=player.env.ground(O[0],O[1],O[2]+.3).z;
  const up=rot(inv(q),K),floor=O[2]-ground;
  const neck=burst.neck(burst.t,up,floor);
  if(neck.alpha>.001)player.model(packet.camera.pose,null,packet.clip,neck);
  const data=burst.mesh(burst.t,up,floor);
  g.useProgram(shards.fx);g.uniformMatrix4fv(shards.clip,false,packet.clip);
  g.bindVertexArray(shards.va);g.bindBuffer(g.ARRAY_BUFFER,shards.buf);
  g.bufferData(g.ARRAY_BUFFER,data,g.STREAM_DRAW);
  g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ZERO,g.ZERO);
  g.drawArrays(g.TRIANGLES,0,data.length/7);g.disable(g.BLEND);
 }
 function draw(x,y,packet){
  if(!width||!height)return;
  const ar=width/height,factor=clamp((ar-.54)/1.08);
  const burst=packet?.f.phase==='shatter'?packet.f.burst:null;
  const camera=packet?.camera||view(x,y,ar);
  const {a,b,t,eye:[px,py,pz]}=camera;
  const yaw=a*180/Math.PI,tilt=b*180/Math.PI;
  const s=Math.sin(a),c=Math.cos(a),v=Math.cos(b),h=Math.sin(b);
  const row=(a,b,c,q=0)=>[a,b,c,q-a*px-b*py-c*pz];
  const m=[row(c*t,-s*t,0),row(-h*s*t*ar,-h*c*t*ar,v*t*ar),row(s*v*1.0001,c*v*1.0001,h*1.0001,-.14),row(s*v,c*v,h)];
  g.bindFramebuffer(g.FRAMEBUFFER,fb);g.clear(g.DEPTH_BUFFER_BIT);g.disable(g.DEPTH_TEST);
  g.useProgram(sky);g.uniform2f(pan,yaw/160,-(tilt-14)/95);g.uniform2f(aspect,factor,1);
  g.drawArrays(g.TRIANGLES,0,3);
  g.useProgram(scene);g.bindVertexArray(vao);g.enable(g.DEPTH_TEST);
  g.uniformMatrix4fv(vp,false,Float32Array.from({length:16},(_,i)=>m[i%4][i>>2]));g.uniform3f(eye,px,py,pz);
  // Constrain the hover shadow to the street below the current horizon.
  const floor=Math.max(ar<1.1?.823:.854,.5+.5*t*ar*h/v+.078);
  const size=ar<=.8?.93:ar<=1.2?.86:Math.min(.70,1.09/ar);
  g.uniform2f(viewport,width,height);
  g.uniform4f(hover,ar<=.8?.41:.425,1-floor,size,studio||overlay||burst?0:1-(packet?.camera.blend||0));
  if(packet&&!burst){
   const {tail,head:tip,blend}=camera;
   g.uniform4f(body,...tail,blend);
   g.uniform3f(head,...tip);
  }else{
   g.uniform4f(body,0,0,0,0);
  }
  g.drawArrays(g.TRIANGLES,0,vertexCount);
  if(packet){
   prepareProjection(packet,m,canvas.clientWidth,canvas.clientHeight);
   if(burst)drawFragments(packet,burst);
   else player.model(camera.pose,null,packet.clip);
  }
  g.bindVertexArray(null);g.disable(g.DEPTH_TEST);g.bindFramebuffer(g.FRAMEBUFFER,null);
  g.useProgram(post);g.uniform2f(screen,width,height);g.drawArrays(g.TRIANGLES,0,3);
 }
 return {resize,draw,bind,get env(){return player?.env}}
}

const files={"vert":"in vec3 xyz;\nin vec2 uv;\nin float material;\nin vec3 tint;\nuniform mat4 vp;\nout vec3 pos;\nout vec2 tex;\nout vec3 base;\nflat out int id;\nvoid main(){\n pos=xyz;tex=uv;base=tint;id=int(material+.5);\n gl_Position=vp*vec4(pos,1.);\n}\n","frag":"in vec3 pos;\nin vec2 tex;\nin vec3 base;\nflat in int id;\nuniform vec3 eye,head;\nuniform vec4 body;\nuniform vec2 screen;\nuniform vec4 hover;\nuniform sampler2D clouds,tiles,shadows;\nout vec4 f;\n// Location and paint pitch fitted to the Tokyo aerial laser intensity, in metres.\n// The stripe normal differs from the crossing axis. Keep the two independent.\nfloat zebra(vec2 p,vec2 a,vec2 b,float width,vec2 freq,float phase,float first,float last,float splay){\n vec2 d=normalize(b-a);\n vec2 st=vec2(dot(p-a,d),dot(p-a,vec2(-d.y,d.x)));\n float stripe=dot(st,freq)-phase;\n float aa=clamp(.54*fwidth(stripe),.004,.53);\n float side=abs(st.y-splay*st.x)-width*.5;\n float end=max(first-.25-stripe,stripe-last-.25);\n float gate=1.-smoothstep(-aa,aa,max(side,end));\n float ink=1.-smoothstep(.245-aa,.245+aa,abs(fract(stripe+.5)-.5));\n return gate*mix(ink,.49,smoothstep(.15,.51,aa));\n}\nfloat noise(vec2 p){\n vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));\n a+=dot(a,a.yzx+33.33);\n return fract((a.x+a.y)*a.z);\n}\nfloat fb(vec2 p){\n vec2 i=floor(p),a=fract(p);\n a=a*a*(3.-2.*a);\n return mix(mix(noise(i),noise(i+vec2(1,0)),a.x),mix(noise(i+vec2(0,1)),noise(i+1.),a.x),a.y);\n}\nfloat grit(vec2 p){return fb(p)*.44+fb(p*2.1)*.28+fb(p*4.2)*.18+fb(p*8.4)*.1;}\nfloat stroke(vec2 p,vec2 a,vec2 b){\n vec2 d=b-a;\n return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));\n}\nvoid main(){\n vec3 c;\n vec3 v=pos-eye;\n float dist=length(v);\n vec3 n=normalize(cross(dFdx(v),dFdy(v)));\n vec2 coord=gl_FragCoord.xy/screen;\n float sun=clamp(dot(n,normalize(vec3(-.72,-.47,.72))),0.,1.);\n vec3 light=mix(vec3(.75,.78,.93),vec3(1.21,1.08,.99),sun);\n if(id==1){\n  vec2 p=mat2(.615661,.788011,-.788011,.615661)*pos.xy+vec2(12.,-12.);\n  float line=zebra(p,vec2(-8.5,14.72),vec2(9.6,-11.58),9.55,vec2(1.1134,-.0808),.053,0.,34.,0.);\n  line=max(line,zebra(p,vec2(-22.4,-12.8),vec2(5.2,-18.7),6.25,vec2(1.108,-.0897),.376,0.,30.,0.));\n  line=max(line,zebra(p,vec2(-28.2,13.8),vec2(-31.2,-3.8),6.1,vec2(1.1114,-.0293),-.402,0.,19.,0.));\n  line=max(line,zebra(p,vec2(19.65,7.94),vec2(17.15,-9.86),8.15,vec2(1.1101,.0287),-.16,1.,19.,.046));\n  line=max(line,zebra(p,vec2(.3,21.6),vec2(14.5,18.4),8.8,vec2(1.1127,-.0098),.276,0.,15.,.019));\n  float rough=grit(p*1.4);\n  float lit=smoothstep(-.55,.55,pos.y-.36*pos.x-6.1+.9*(rough-.5));\n  float leaf=grit(p*.59);\n  lit=max(lit,smoothstep(.45,.68,leaf));\n  // Filter the aggregate at grazing angles to keep the street stable in motion.\n  float footprint=max(length(dFdx(p)),length(dFdy(p)));\n  float grit1=(noise(floor(p*197.))-.5)*(1.-smoothstep(.004,.025,footprint));\n  float aggregate=(fb(p*28.)-.5)*(1.-smoothstep(.024,.12,footprint));\n  vec3 asphalt=mix(vec3(.215,.22,.305),vec3(.49,.425,.465),lit)+.11*(rough-.5);\n  vec3 paint=mix(vec3(.65,.675,.81),vec3(1.,.92,.87),lit);\n  c=mix(asphalt,paint,line*(.97-.17*smoothstep(.64,.91,rough+grit1*.38)))+grit1*.12+aggregate*.106;\n  c-=vec3(.05,.041,.04)*smoothstep(.62,.88,rough+.23*aggregate)*line;\n  c+=.09*vec3(1.,.71,.66)*smoothstep(3.,20.,pos.y);\n }else if(id==12){\n  vec2 tile=mat2(.615661,.788011,-.788011,.615661)*pos.xy*vec2(1.9,3.8);\n  vec2 aa=clamp(fwidth(tile)*.5,.004,.49);\n  tile.x+=.5*mod(floor(tile.y),2.);\n  vec2 seams=.5-abs(fract(tile)-.5);\n  vec2 edge=1.-smoothstep(vec2(.01,.02)-aa,vec2(.01,.02)+aa,seams);\n  float fade=1.-smoothstep(.15,.49,max(aa.x,aa.y));\n  float stone=noise(floor(tile))-.5;\n  c=vec3(.756,.682,.71)*(.97+fade*(.13*stone-.18*max(edge.x,edge.y))+.08*(fb(pos.xy*5.)-.5));\n }else if(id>=20){\n  int key=id-20;\n  float z=tex.y,top=base.x,u=tex.x;\n  vec3 milk=light*vec3(.99,.955,.922), mint=light*vec3(.42,.84,.86), blush=light*vec3(1.,.696,.735);\n  vec3 trim=key%3==0?blush:key%3==1?mint:milk;\n  bool right=key==1, left=key==3, plaza=key==6;\n  bool glass=right||(left&&z>31.)||(!plaza&&!left&&key%4==1);\n  bool shop=z<6.1;\n  vec2 cell=shop?vec2(11.,6.1):glass?vec2(17.,22.):vec2(15.2,18.9);\n  vec2 q=vec2(u,shop?6.1-z:8.-z)/cell;\n  vec2 idx=shop?vec2(.5,.5):glass?vec2(0.,.5):(key%3==0?vec2(.5,0.):vec2(0.));\n  vec3 wallColor=textureGrad(tiles,idx+.5*clamp(fract(q),.007,.993),dFdx(q)*.5,dFdy(q)*.5).rgb;\n  c=wallColor*mix(light,vec3(1.),.52);\n  vec3 refl=reflect(normalize(v),n);\n  vec3 skyColor=textureLod(clouds,vec2(.51+.48*refl.x,.74-.69*refl.z),1.).rgb;\n  if(shop){\n   // Skylight over warm interiors, shaded beneath the projecting canopies.\n   float grazing=pow(1.-abs(dot(normalize(v),n)),3.);\n   float reflection=.09+.23*grazing;\n   c=mix(c,skyColor*vec3(.79,.85,1.),reflection);\n   c*=.86+.17*smoothstep(.05,1.,z);\n   if(key==1||key==3||key==6){\n    float shade=(1.-smoothstep(0.,1.17,3.21-z))*step(z,3.21);\n    c*=1.-.39*shade-.21*smoothstep(5.36,6.08,z);\n   }\n  }\n  if(!shop){\n   if(glass)c=mix(c,skyColor*vec3(.84,.89,.99),.46);\n   else c*=mix(vec3(1.),trim,.22);\n   if(z<7.7)c=trim;\n   if(abs(z-7.7)<.15||abs(z-6.3)<.22)c=milk;\n   if(z>top-1.6)c=trim;\n   if(right){\n    if(z>39.6)c=mix(c,milk,.37);\n    if(abs(z-39.6)<.78||abs(z-34.8)<.27||abs(z-11.8)<.28)c=milk;\n   }\n   if(left){\n    if(z>27.&&z<31.8)c=mix(mint,c,.56);\n    if(abs(z-27.)<.53||abs(z-31.6)<.3)c=milk;\n   }\n   if(plaza){\n    if(z>27.)c=mix(c,mint,.45);\n    if(z>31.)c=mix(mint,skyColor,.13+.37*smoothstep(34.,40.,z));\n    if(z>30.8&&z<31.4)c=milk;\n    if(u<-2.3&&u>-4.3&&z<26.)c=mix(milk,blush,.78);\n    if(u<-6.&&u>-12.&&z>10.&&z<24.)c=mix(c,milk,.42);\n   }\n   if(left&&z>11.8&&z<26.7){\n    if(u>7.&&u<10.)c=mix(blush,milk,.37);\n    if(u<-8.&&u>-12.){\n     float frame=1.-smoothstep(1.69,1.92,abs(u+10.));\n     c=mix(milk,mix(skyColor,mint,.31),frame);\n    }\n    if(abs(z-20.)<.62)c=mix(blush,milk,.28);\n    if(abs(z-20.65)<.09||abs(z-19.34)<.09)c=milk;\n   }\n   if(key==49){\n    c=mix(milk,skyColor,.38)*(.86+.14*sun)+.032*sin(z*5.);\n    if(z>40.)c=mix(c,blush,.75);\n    if(z>8.&&z<28.)c=mix(c,skyColor,.7)*vec3(.72,.78,.92);\n    if(z>42.&&z<48.)c=mix(blush,skyColor,.34);\n    if(abs(z-41.)<.3||abs(z-49.)<.3)c=milk;\n   }\n   vec4 box=vec4(0.);\n   if(right)box=vec4(0.,23.1,32.,19.8);\n   if(left)box=vec4(.8,39.8,35.,15.9);\n   if(plaza)box=z<17.8?vec4(4.,13.,11.,8.4):vec4(4.,23.,11.,9.1);\n   if(key==17)box=vec4(-2.,21.,11.,16.);\n   if(key==5)box=vec4(1.,20.,12.,22.);\n   if(key>17&&key%5==1&&top>17.)box=vec4(0.,top*.57,6.,top*.45);\n   vec2 screenUV=(vec2(u,z)-box.xy)/max(vec2(1.),box.zw)+.5;\n   if(box.z>0.){\n    vec2 edge=abs(vec2(u,z)-box.xy)-.5*box.zw;\n    float d=max(edge.x,edge.y);\n    if(d<.33)c=milk*.83;\n    if(d<0.){\n     vec2 s=vec2(screenUV.x,1.-screenUV.y);\n     vec2 st=(left||key==17||(plaza&&z<17.8))?vec2(.015,.095)+s*vec2(.4,.81):vec2(.54,.12)+s*vec2(.44,.78);\n     c=textureLod(clouds,st,1.6).rgb*vec3(.94,.924,1.)+.03;\n     if(left)c=mix(c,blush,.16);\n     if(right)c=mix(c,vec3(.22,.45,.72),.17);\n    }\n   }\n   if(glass&&(!left||z>47.85)){\n    vec2 grid=vec2(u/(right?1.17:2.45),z/3.65);\n    vec2 f1=abs(fract(grid)-.5);\n    vec2 aa=clamp(fwidth(grid)*.58,.009,.44);\n    vec2 mullion=1.-smoothstep(vec2(.053,.03)-aa,vec2(.053,.03)+aa,f1);\n    float pane=noise(floor(grid+.5))-.5;\n    float strength=1.-smoothstep(.12,.4,aa.x);\n    c*=1.+strength*(.092*pane-.115*exp(-15.*f1.y));\n    c=mix(c,milk,max((right?.46:.82)*mullion.x,.51*mullion.y));\n    c+=vec3(1.,.84,.79)*pow(max(0.,dot(refl,normalize(vec3(-.60,-.61,.515)))),65.);\n   }\n   if(z>top-.32||abs(n.z)>.66)c=milk*.88;\n  }\n }else if(id==11){\n  vec2 p=tex*2.-1.;\n  float r=length(p);float l=grit(tex*11.);\n  float petal=fb(tex*44.)-.5;\n  if(r>.63+.5*l+.18*petal)discard;\n  c=base*(1.22-.37*r+.52*(l-.5)-.27*p.y-.12*p.x+.28*petal);\n  c+=vec3(.125,.102,.073)*smoothstep(.65,.97,r-.32*p.y+.22*petal);\n }else if(id==13){\n  vec2 p=tex*2.-1.;\n  float a=clamp(fwidth(p.y),.027,.32);\n  float icon=min(length(p-vec2(-.11,-.61))-.139,stroke(p,vec2(-.06,-.32),vec2(.04,.14))-.137);\n  icon=min(icon,min(stroke(p,vec2(-.08,-.27),vec2(-.42,.06)),stroke(p,vec2(-.03,-.24),vec2(.42,-.02)))-.075);\n  icon=min(icon,min(stroke(p,vec2(.06,.11),vec2(-.34,.69)),stroke(p,vec2(.06,.11),vec2(.41,.68)))-.098);\n  float on=step(.65,base.g);\n  vec3 lens=mix(vec3(.094,.131,.174),base,.16*on);\n  c=mix(lens,base*1.53,on*(1.-smoothstep(-a,a,icon)));\n  c+=on*base*.31*smoothstep(.2,.84,a+dist*.017);\n }else if(id==10){\n  float rim=length(tex-.5);if(rim>.48)discard;\n  vec2 grid=tex*19.;\n  float led=(1.-smoothstep(.24,.51,length(fract(grid)-.5)))*(1.-smoothstep(.2,1.,fwidth(grid.x)));\n  c=base*(1.3-.52*rim+.22*led)+.19*pow(max(0.,1.-length(tex-vec2(.38,.29))),7.);\n  c=mix(c,vec3(.17,.18,.24),smoothstep(.41,.48,rim));\n }else if(id==14){\n  c=base*1.24;\n }else if(id==16){\n  vec2 q=tex-.5;\n  float r=length(q);\n  float aa=fwidth(r)*18.;\n  float rings=smoothstep(.23,.32,abs(fract(r*18.)-.5));\n  c=base*(1.2+.6*rings*(1.-smoothstep(.15,.68,aa)));\n  if(max(abs(q.x),abs(q.y))>.458||abs(q.x)<.009||abs(q.y)<.009)c=vec3(.38,.38,.44);\n }else if(id==17){\n  float panel=abs(fract(tex.x*9.)-.5);\n  float rib=1.-smoothstep(.477,.499,panel);\n  c=light*mix(vec3(.29,.32,.41),base,rib)*(.76+.24*tex.y);\n  c+=.05*vec3(.97,.88,.79)*step(.81,tex.y);\n }else if(id==15){\n  c=base*light;\n }else if(id==2){\n  c=light*base;\n  c+=.18*pow(max(0.,dot(reflect(normalize(v),n),normalize(vec3(-.48,-.51,.72)))),18.);\n }else c=base*light;\n if(id==1||id==12){\n  vec2 w=mat2(.615661,.788011,-.788011,.615661)*pos.xy+vec2(20.,-15.);\n  float shade=texture(shadows,.5+w/144.).r;\n  c*=mix(vec3(1.),vec3(.615,.65,.79),shade);\n  if(hover.w>0.){\n   vec2 p=(coord-hover.xy)/vec2(hover.z,min(.03,.046*hover.z*screen.x/screen.y));\n   float bodyShade=exp(-dot(p*vec2(6.4,1.28),p*vec2(6.4,1.28)));\n   vec2 neck=(p-vec2(.175,.07))*vec2(5.5,2.35);\n   float neckShade=exp(-dot(neck,neck));\n   c*=1.-vec3(.47,.45,.35)*hover.w*(bodyShade+.32*neckShade);\n  }\n }\n if(id!=1&&id!=12)c*=.8+.2*smoothstep(.55,5.,pos.z);\n if(body.w>0. && (id==1||id==12||id==2)){\n  vec3 axis=head-body.xyz;\n  float k=clamp(dot(pos.xy-body.xy,axis.xy)/max(.0001,dot(axis.xy,axis.xy)),0.,1.);\n  vec3 d=body.xyz+axis*k-pos;\n  float lift=max(0.,d.z);\n  float penumbra=.028+.12*lift;\n  float width=mix(.175,.032,smoothstep(.03,.36,k));\n  float ink=1.-smoothstep(width*.34,width+penumbra,length(d.xy+vec2(.13,.08)*lift));\n  float core=1.-smoothstep(.025,.225+penumbra,length(pos.xy-body.xy));\n  c*=1.-vec3(.66,.64,.52)*max(ink,core)*body.w*exp(-1.4*lift)*smoothstep(-.17,0.,d.z);\n }\n float haze=.088*smoothstep(4.,39.,dist)+.39*smoothstep(35.,145.,dist);\n c=mix(c,vec3(.914,.801,.9),haze*(id==69?.58:1.));\n f=vec4(c,1.);\n}\n","sky":"in vec2 point;\nuniform sampler2D clouds;\nuniform vec2 pan;\nuniform vec2 aspect;\nout vec4 f;\nvoid main(){\n vec2 p=vec2(mix(.302,.5,aspect.x),mix(.645,.7,aspect.x))+(point-.5)*vec2(mix(.39,.96,aspect.x),mix(-1.24,-.98,aspect.x))+vec2(pan.x,pan.y*.19);p.x=1.-abs(1.-abs(p.x));\n vec3 c=texture(clouds,clamp(p,.002,.998)).rgb;\n f=vec4(c,1.);\n}\n","quad":"out vec2 point;\nvoid main(){\n point=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);\n gl_Position=vec4(point*2.-1.,0.,1.);\n}\n","post":"in vec2 point;\nuniform sampler2D beauty;\nuniform vec2 screen;\nout vec4 f;\nvoid main(){\n vec2 p=point-.5;\n float edge=dot(p,p);\n vec2 u=point+p*(edge-.17)*.024;\n float unit=min(screen.x,screen.y)/825.;\n vec2 pix=unit/screen;\n vec3 c=texture(beauty,u).rgb;\n vec3 bloom=vec3(0);\n vec2 d=vec2(.94,.34);\n for(int i=0;i<12;i++){\n  float a=(float(i)+.5)/12.;\n  d=mat2(-.737,.676,-.676,-.737)*d;\n  bloom+=max(texture(beauty,u+pix*d*(5.+27.*a)).rgb-.67,vec3(0));\n }\n vec2 shift=p*pix*edge*5.;\n c.r=mix(c.r,texture(beauty,u+shift).r,.23);\n c.b=mix(c.b,texture(beauty,u-shift).b,.23);\n c+=bloom*.026;\n c=c*vec3(.996,.976,.987)+vec3(.029,.021,.046);\n c*=1.02-.29*edge;\n c+=.018*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5);\n f=vec4(c,1.);\n}\n"};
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
let active=null,source=null,overlay=false;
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
 active=null;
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
  if(!active)scene.draw(x,y);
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
  scene=result;resize();if(source)scene.bind(source);
 }catch(e){if(version===token)fallback()}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();token++;fallback()});
canvas.addEventListener('webglcontextrestored',start);
// The city owns the GL context, depth attachment and spatial index. Keep
// the original overlay only for the idle close-up and the screen gag.
if(!studio){
 window.guitarStreet={
  overlay(on){
   if(overlay===on)return;
   overlay=on;
   schedule()
  },
  get hasFloor(){return !!scene&&canvas.classList.contains('ready')},
  bind(model){source=model;scene?.bind(model)},
  begin(f,pose,dx,dy,prior){
   if(!scene?.env||!canvas.classList.contains('ready'))return false;
   const s=launch(scene.env,view(x,y,innerWidth/innerHeight),f,pose,dx,dy,prior);
   active=s;
   f.world=s;f.path=s.path;f.hits=s.hits;
   f.sample=s.path[0];
   return true
  },
  update(f,goal,held,zoom){
   const s=f.world;
   if(!scene?.env||active!==s)return null;
   const sample=held&&s.last?s.last.sample:f.sample;
   const t=f.phase==='return'?smooth01(f.rise/riseTime):0;
   const c=tracking(scene.env,s,sample,x,y,t,goal);
   if(f.phase==='shatter'){
    // Release only the camera. The contact point stays fixed in the street.
    const base=view(x,y,c.ar),release=smooth01((f.burst.t-.30)/.98);
    c.eye=mix3(c.eye,base.eye,release);
    c.a+=(base.a-c.a)*release;
    c.b+=(base.b-c.b)*release;
    c.t+=(base.t-c.t)*release;
   }
   if(held){
    if(s.last)Object.assign(c,s.last.camera);
    c.pose=goal;
    c.q=compose(basis(c.a,c.b),goal);
    c.O=sum(c.p,rot(c.q,origin));
    c.tail=sum(c.O,rot(c.q,[-.29,0,0]));c.head=sum(c.O,rot(c.q,[.46,0,0]))
   }
   if(!held&&!f.burst&&s.last?.sample===sample&&s.last.x===x&&s.last.y===y&&s.last.t===t&&!s.held)return s.last;
   const packet={f,camera:c,zoom:zoom(c.pose),sample,x,y,t};
   s.held=held;
   try{scene.draw(x,y,packet)}catch(e){console.warn('Street pass unavailable',e);fallback();return null}
   return s.last=packet
  },
  end(){
   if(!active)return;
   active=null;
   if(scene)try{scene.draw(x,y)}catch{fallback()}
  }
 };
 if(typeof streetSource!=='undefined'&&streetSource)window.guitarStreet.bind(streetSource)
}

if('requestIdleCallback' in window)window.requestIdleCallback(start,{timeout:1200});
else requestAnimationFrame(start);

})().catch(()=>{/* Retain the server-rendered fallback. */});
