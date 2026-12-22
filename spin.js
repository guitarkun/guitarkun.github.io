'use strict';
// Pointer travel maps to angles, so the same flick feels alike on a phone and a monitor.
function attachSpin(target, width, turn) {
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
    held={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,vx:0,vy:0,unit:Math.PI/Math.max(1,width())};
  });
  function move(e){
    if(!held||e.pointerId!==held.id)return;
    const dx=e.clientX-held.x,dy=e.clientY-held.y;
    if((!dx&&!dy)||(!moved&&Math.hypot(dx,dy)<5))return;
    const ax=dx*2*held.unit,ay=dy*held.unit;
    const dt=Math.max(.004,(e.timeStamp-held.t)/1000);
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
  return {stop,get dragging(){return !!held&&moved},get moving(){return !!frame}};
}
