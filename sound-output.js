// The studio uses the same peak protection and full-force reference as a
// wall hit at normal viewing distance, without the 3D throw's pan or room.
const soundOutput={
  master:.84,
  impact:.37*10**(6/20),
  guard(ctx,fastTouch){
    if(fastTouch&&ctx.createWaveShaper){
      // A native, memoryless soft knee avoids the compressor's look-ahead.
      // Leave ordinary peaks linear and compensate the full-scale reduction.
      const guard=ctx.createWaveShaper(),curve=new Float32Array(4097);
      const knee=10**(-4/20),span=.20;
      const bend=x=>x<=knee?x:knee+span*Math.tanh((x-knee)/span);
      const makeup=bend(1)**(-.6);
      for(let i=0;i<=2048;i++){
        const y=bend(i/2048)*makeup;
        curve[2048+i]=y;
        curve[2048-i]=-y;
      }
      guard.curve=curve;
      guard.oversample='none';
      return guard;
    }
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-4;limiter.knee.value=3;limiter.ratio.value=8;
    limiter.attack.value=.003;limiter.release.value=.12;
    return limiter;
  }
};
