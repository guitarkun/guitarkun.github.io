'use strict';
// Pointer travel maps to angles, so the same flick feels alike on a phone and a monitor.
function attachSpin(target, width, turn, onFlick) {
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let held=null, moved=false, frame=0;
  const stop=()=>{
    if(frame)cancelAnimationFrame(frame);
    frame=0;
  };
  function glide(vx,vy) {
    if(reducedMotion.matches)return;
    // Radians per second. Integrate exponential drag over elapsed time,
    // including the fractional frame at release, independently of refresh rate.
    const speed=Math.hypot(vx,vy);
    if(speed<.65)return;
    const factor=Math.min(1,22/speed)*(1-.65/speed);
    vx*=factor;vy*=factor;
    let last=performance.now();
    function run(now){
      const dt=Math.max(0,(now-last)/1000);
      last=Math.max(last,now);
      const decay=Math.exp(-3.5*dt),distance=(1-decay)/3.5;
      turn(vx*distance,vy*distance);
      vx*=decay;vy*=decay;
      frame=Math.hypot(vx,vy)>.045?requestAnimationFrame(run):0;
    }
    frame=requestAnimationFrame(run);
  }
  target.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||held)return;
    stop();moved=false;
    target.setPointerCapture(e.pointerId);
    held={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,
      t:e.timeStamp,vx:0,vy:0,unit:Math.PI/Math.max(1,width())};
  });
  function move(e){
    if(!held||e.pointerId!==held.id)return;
    const dx=e.clientX-held.x,dy=e.clientY-held.y;
    if((!dx&&!dy)||(!moved&&Math.hypot(dx,dy)<5))return;
    const ax=dx*2*held.unit,ay=dy*2*held.unit;
    // On a re-throw the time spent holding still is not travel time.
    // Only bound the first motion sample, never the pause at release.
    const elapsed=Math.max(.004,(e.timeStamp-held.t)/1000);
    const dt=onFlick&&!moved?Math.min(.08,elapsed):elapsed;
    const weight=moved?1-Math.exp(-dt/.032):1;
    held.vx+=(ax/dt-held.vx)*weight;
    held.vy+=(ay/dt-held.vy)*weight;
    moved=true;
    held.x=e.clientX;held.y=e.clientY;held.t=e.timeStamp;
    turn(ax,ay);
  }
  target.addEventListener('pointermove',move);
  target.addEventListener('pointerup',e=>{
    if(!held||held.id!==e.pointerId)return;
    move(e);
    const release=held;
    held=null;
    if(!moved)return;
    // Holding still before letting go brakes the guitar.
    const pause=Math.max(0,e.timeStamp-release.t-20);
    const scale=Math.max(0,1-pause/90);
    glide(release.vx*scale,release.vy*scale);
    if(onFlick&&!reducedMotion.matches){
      const pixels=scale/(2*release.unit);
      const distance=Math.hypot(release.x-release.startX,release.y-release.startY);
      onFlick(release.vx*pixels,release.vy*pixels,distance);
    }
  });
  function cancel(e){
    if(held&&held.id===e.pointerId)held=null;
  }
  target.addEventListener('pointercancel',cancel);
  target.addEventListener('lostpointercapture',cancel);
  target.addEventListener('click',e=>{
    if(moved&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  function abort(){held=null;stop()}
  window.addEventListener('blur',abort);
  document.addEventListener('visibilitychange',abort);
  reducedMotion.addEventListener?.('change',stop);
  return {stop,glide,get held(){return !!held},get dragging(){return !!held&&moved},get moving(){return !!frame}};
}

// Compose unit quaternions about screen axes. Even after flipping the guitar
// over, dragging toward the right still turns its near side to the right.
const spinPose=(()=>{
  const normalize=q=>{const length=Math.hypot(...q);return q.map(v=>v/length)};
  function compose([a,b,c,d],[x,y,z,w]){
    return normalize([d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z]);
  }
  function face(yaw=.13,pitch=-.11,roll=Math.PI/18){
    const axis=(i,angle)=>{
      const q=[0,0,0,Math.cos(angle/2)];
      q[i]=Math.sin(angle/2);
      return q;
    };
    return compose(axis(0,-pitch),compose(axis(1,yaw),axis(2,roll)));
  }
  function turn(q,dx,dy){
    const angle=Math.hypot(dx,dy);
    if(!angle)return q;
    const k=Math.sin(angle/2)/angle;
    return compose([dy*k,dx*k,0,Math.cos(angle/2)],q);
  }
  function settle(q,goal,amount){
    const dot=q.reduce((v,x,i)=>v+x*goal[i],0);
    if(Math.abs(dot)>.999999||amount>=1)return goal;
    const sign=dot<0?-1:1;
    return normalize(q.map((v,i)=>v+(goal[i]*sign-v)*amount));
  }
  return {face,turn,settle};
})();
