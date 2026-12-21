'use strict';
(() => {
  // A source pixel's distance controls the width of its own kernel, not the
  // resolution of the picture. Run just once when the responsive source changes.
  function defocus(image, depth, farSigma) {
    const {width:w,height:h,data}=image;
    const temp=new Uint8ClampedArray(data.length);
    const kernels=Array.from({length:256},(_,d)=>{
      const sigma=farSigma*d/255;
      const weights=[1];
      for(let k=1;k<=sigma*3;k++) weights.push(Math.exp(-.5*k*k/(sigma*sigma)));
      return weights;
    });
    function pass(src,dst,vertical) {
      const step=vertical?w:1;
      for(let y=0,p=0;y<h;y++) {
        for(let x=0;x<w;x++,p+=4) {
          const d=depth[p], weights=kernels[d];
          let r=src[p],g=src[p+1],b=src[p+2],sum=1;
          const bound=vertical?y:x, max=(vertical?h:w)-1-bound;
          for(let k=1;k<weights.length;k++) {
            const a=p-4*step*(bound<k?bound:k), z=p+4*step*(max<k?max:k);
            // Avoid pulling the sharp mailbox into the distant scenery.
            const u=depth[a]===0 && d>48 ? 0 : weights[k];
            const v=depth[z]===0 && d>48 ? 0 : weights[k];
            r+=u*src[a]+v*src[z];
            g+=u*src[a+1]+v*src[z+1];
            b+=u*src[a+2]+v*src[z+2];
            sum+=u+v;
          }
          dst[p]=r/sum; dst[p+1]=g/sum; dst[p+2]=b/sum;
        }
      }
    }
    pass(data,temp,false);
    pass(temp,data,true);
    return image;
  }

  if (typeof document==='undefined') {
    self.onmessage=({data:{image,depth,sigma}})=>{
      self.postMessage(defocus(image,depth,sigma),[image.data.buffer]);
    };
    return;
  }

  // The coordinates belong to each photograph, before object-fit or screen cropping.
  const wide = {
    horizon: 683, focus: 752, center: 844,
    skyline: [[0,372],[125,369],[197,493],[177,496],[177,547],[262,511],
      [344,538],[444,538],[465,580],[545,580],[570,638],[666,628],[788,665],
      [844,682],[998,644],[1064,640],[1168,607],[1182,580],[1250,581],
      [1320,562],[1362,588],[1414,564],[1494,575],[1494,516],[1472,515],
      [1524,413],[1672,415]],
    post: [[1411,714],[1411,672],[1419,662],[1419,654],[1430,654],
      [1433,662],[1504,662],[1515,670],[1516,714],[1499,714],[1477,740],
      [1477,839],[1456,839],[1456,740],[1434,714]]
  };
  const tall = {
    horizon: 1250, focus: 1330, center: 428,
    skyline: [[0,1061],[70,1059],[110,1136],[98,1137],[98,1173],[150,1150],
      [175,1164],[238,1164],[250,1189],[292,1189],[308,1224],[351,1218],
      [428,1250],[520,1218],[574,1206],[580,1189],[615,1189],[651,1179],
      [688,1193],[705,1181],[753,1186],[753,1148],[742,1148],[770,1083],[862,1084]],
    post: [[713,1270],[713,1241],[717,1237],[717,1231],[724,1231],
      [725,1237],[774,1237],[780,1242],[781,1270],[770,1270],[756,1287],
      [756,1350],[742,1350],[742,1287],[728,1270]]
  };

  function depthMap(ctx,w,h,scene) {
    const {horizon,center,focus,skyline,post}=scene;
    function polygon(points,color) {
      ctx.beginPath();
      for (const [x,y] of points) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.fillStyle=color;
      ctx.fill();
    }
    // The projected spacing of the houses shrinks with distance. Keep the
    // depth of the nearest porch, its roof and the fence behind the post close.
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,w,h);
    const facades=ctx.createLinearGradient(0,0,w,0);
    const stops=[[0,236],[.11,220],[.3,189],[.5,147],[.71,115],[.83,89],[1,83]];
    for (const [offset,value] of stops) {
      const color='rgb('+value+',0,0)';
      facades.addColorStop((center-center*offset)/w,color);
      facades.addColorStop((center+(w-center)*offset)/w,color);
    }
    // Feather the depth boundary above the roofs, never the photograph itself.
    if ('filter' in ctx) ctx.filter='blur(5px)';
    polygon([[-24,skyline[0][1]],...skyline,[w+24,skyline[skyline.length-1][1]],[w+24,h],[-24,h]],facades);
    if ('filter' in ctx) ctx.filter='none';

    // The road and sidewalks share a ground plane. At and in front of the
    // focal distance the kernel is exactly one pixel (the original sample).
    const road=ctx.createLinearGradient(0,horizon,0,focus);
    road.addColorStop(0,'rgb(236,0,0)');
    road.addColorStop(.35,'rgb(139,0,0)');
    road.addColorStop(.75,'rgb(50,0,0)');
    road.addColorStop(1,'black');
    ctx.globalCompositeOperation='darken';
    ctx.fillStyle=road;
    ctx.fillRect(0,horizon,w,h-horizon);
    ctx.globalCompositeOperation='source-over';
    polygon(post,'black');
    return ctx.getImageData(0,0,w,h).data;
  }

  const script=document.currentScript.src;
  const img=document.querySelector('img.sky');
  const backdrop=document.createElement('canvas');
  backdrop.className='sky';
  backdrop.setAttribute('aria-hidden','true');
  let current,worker;
  function refresh() {
    const {naturalWidth:w,naturalHeight:h,currentSrc:src}=img;
    if(!w || src===current) return;
    current=src;
    if(worker) {worker.terminate();worker=null;}
    backdrop.remove();
    const source=document.createElement('canvas');
    source.width=w; source.height=h;
    const ctx=source.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0);
    const image=ctx.getImageData(0,0,w,h);
    const depth=depthMap(ctx,w,h,h>w?tall:wide);
    const sigma=h>w?2.65:3.35;
    function show(result) {
      if(current!==src || img.currentSrc!==src) return;
      backdrop.width=w; backdrop.height=h;
      backdrop.getContext('2d').putImageData(result,0,0);
      img.parentElement.after(backdrop);
    }
    try {
      const job=worker=new Worker(script);
      job.onmessage=e=>{job.terminate();worker=null;show(e.data)};
      job.onerror=()=>{
        job.terminate();worker=null;
        if(current!==src || img.currentSrc!==src) return;
        const mask=ctx.getImageData(0,0,w,h).data;
        ctx.drawImage(img,0,0);
        show(defocus(ctx.getImageData(0,0,w,h),mask,sigma));
      };
      job.postMessage({image,depth,sigma},[image.data.buffer,depth.buffer]);
    } catch {
      if(worker) {worker.terminate();worker=null;}
      show(defocus(image,depth,sigma));
    }
  }
  img.addEventListener('load',refresh);
  if(img.complete) refresh();
})();
