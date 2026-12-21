'use strict';
(() => {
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

  function surface(w,h) {
    const el = document.createElement('canvas');
    el.width=w; el.height=h;
    return el.getContext('2d');
  }

  function fill(ctx,points,paint) {
    ctx.fillStyle=paint;
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fill();
  }

  function ramp(ctx,x0,y0,x1,y1) {
    const g=ctx.createLinearGradient(x0,y0,x1,y1);
    g.addColorStop(0,'rgba(255,255,255,0)');
    g.addColorStop(1,'white');
    return g;
  }

  function render(img,out) {
    const w=img.naturalWidth, h=img.naturalHeight;
    const {horizon,focus,center,skyline,post}=h>w?tall:wide;
    const layer=surface(w,h);
    const levels=[img];
    // Downsample in small steps to average adjacent pixels, including on mobile.
    for (let i=1;i<=4;i++) {
      const s=surface(Math.ceil(w/2**i),Math.ceil(h/2**i));
      s.drawImage(levels[i-1],0,0,s.canvas.width,s.canvas.height);
      levels.push(s.canvas);
    }
    // Reconstruct the reduced layers in steps to soften the sampling grid.
    // This also works on mobile browsers without CanvasRenderingContext2D.filter.
    const full=surface(w,h);
    function smooth(level) {
      if (!level) return img;
      let src=levels[level];
      for(let n=level-1;n>=0;n--){
        const dest=n?surface(levels[n].width,levels[n].height):full;
        dest.drawImage(src,0,0,dest.canvas.width,dest.canvas.height);
        src=dest.canvas;
      }
      return src;
    }
    out.drawImage(smooth(4),0,0);
    const street=[...skyline,[w,h],[0,h]];
    for (let i=3;i>=0;i--) {
      layer.clearRect(0,0,w,h);
      const t=(3-i)/4;
      if(i===3) {
        // Keep the billowing clouds softer than the closest rooflines.
        layer.fillStyle=ramp(layer,0,horizon,0,horizon-.18*w);
        layer.fillRect(0,0,w,horizon);
      }
      if(i>0) {
        // Houses recede horizontally toward the vanishing point. Each facade
        // stays at the same distance from its fence to its roof.
        if ('filter' in layer) layer.filter='blur('+Math.max(2,w*.003)+'px)';
        for(const edge of [0,w]) {
          const dx=edge-center;
          fill(layer,street,ramp(layer,center+dx*(t+.05),0,center+dx*(t+.35),0));
        }
      }
      if ('filter' in layer) layer.filter='none';
      // The road recedes vertically. Everything from the subject forward is sharp.
      const dy=focus-horizon;
      layer.fillStyle=ramp(layer,0,horizon+dy*t,0,horizon+dy*(t+.25));
      layer.fillRect(0,horizon,w,h-horizon);
      fill(layer,post,'white');
      layer.globalCompositeOperation='source-in';
      layer.drawImage(smooth(i),0,0,w,h);
      layer.globalCompositeOperation='source-over';
      out.drawImage(layer.canvas,0,0);
    }
  }

  const img=document.querySelector('img.sky');
  const backdrop=document.createElement('canvas');
  backdrop.className='sky';
  backdrop.setAttribute('aria-hidden','true');
  let current;
  function refresh() {
    if(!img.naturalWidth || current===img.currentSrc) return;
    backdrop.width=img.naturalWidth;
    backdrop.height=img.naturalHeight;
    render(img,backdrop.getContext('2d'));
    current=img.currentSrc;
    img.parentElement.after(backdrop);
  }
  img.addEventListener('load',refresh);
  if(img.complete) refresh();
})();
