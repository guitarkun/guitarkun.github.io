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
            // Avoid pulling the sharp crossing stripes into the distant scenery.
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

  // Source coordinates before viewport cropping. Each facade keeps its own
  // distance, including the 109 tower behind the avenue and the nearer tree.
  const wide = {
    width:1672, height:941, sigma:3.9, horizon:802, focus:886,
    planes:[
      [214,[[410,590],[492,584],[504,519],[540,514],[568,522],[560,581],[590,586],[650,666],[696,655],[701,818],[407,818]]],
      [179,[[640,806],[669,543],[692,477],[748,489],[748,548],[845,504],[873,523],[893,513],[897,423],[979,415],[990,500],[1000,508],[1020,635],[1047,635],[1043,533],[1123,525],[1145,834],[657,832]]],
      [126,[[1086,231],[1226,123],[1344,65],[1456,106],[1496,206],[1541,226],[1593,357],[1672,336],[1672,869],[1120,844]]],
      [121,[[0,63],[255,125],[331,143],[403,176],[506,261],[477,412],[430,816],[0,837]]],
      [74,[[0,506],[171,411],[273,431],[347,465],[419,576],[352,712],[225,753],[133,833],[0,833]]],
      [47,[[0,342],[39,342],[114,414],[80,452],[0,395]]]
    ]
  };
  const tall = {
    width:863, height:1823, sigma:4.15, horizon:1225, focus:1370,
    planes:[
      [212,[[211,1104],[250,1100],[257,1080],[293,1081],[290,1117],[350,1154],[363,1240],[214,1240]]],
      [173,[[329,1237],[344,1094],[355,1054],[389,1061],[388,1090],[436,1072],[460,1074],[459,1027],[504,1021],[509,1066],[522,1130],[534,1126],[533,1081],[579,1080],[584,1248]]],
      [123,[[557,920],[616,877],[688,839],[747,859],[768,905],[797,920],[825,994],[863,978],[863,1262],[576,1251]]],
      [119,[[0,830],[126,860],[198,888],[250,944],[217,1231],[0,1244]]],
      [74,[[0,1054],[90,1023],[162,1042],[213,1104],[179,1175],[91,1236],[0,1240]]],
      [47,[[0,965],[61,1024],[42,1047],[0,1013]]]
    ]
  };

  function depthMap(ctx,w,h,scene) {
    const {horizon,focus,planes}=scene;
    ctx.save();
    ctx.scale(w/scene.width,h/scene.height);
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,scene.width,scene.height);
    if ('filter' in ctx) ctx.filter=w>1000?'blur(6px)':'blur(4px)';
    for (const [distance,outline] of planes) {
      ctx.beginPath();
      for(const [x,y] of outline) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.fillStyle='rgb('+distance+',0,0)';
      ctx.fill();
    }
    if ('filter' in ctx) ctx.filter='none';
    const road=ctx.createLinearGradient(0,horizon,0,focus);
    road.addColorStop(0,'rgb(222,0,0)');
    road.addColorStop(.4,'rgb(116,0,0)');
    road.addColorStop(.76,'rgb(39,0,0)');
    road.addColorStop(1,'black');
    ctx.globalCompositeOperation='darken';
    ctx.fillStyle=road;
    ctx.fillRect(0,horizon,scene.width,scene.height-horizon);
    ctx.restore();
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
    const scene=h>w?tall:wide;
    const depth=depthMap(ctx,w,h,scene);
    const sigma=scene.sigma;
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
  function scheduleFocus(){
    requestAnimationFrame(()=>requestAnimationFrame(refresh));
  }
  img.addEventListener('load',scheduleFocus);
  if(img.complete) scheduleFocus();
})();
