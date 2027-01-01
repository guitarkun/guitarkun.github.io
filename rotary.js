'use strict';
// All time constants are in seconds. Signed angle increments come from the
// same drag and inertia callbacks that rotate the model. No free-running LFO.
const BLOCK=16;
const dt=BLOCK/sampleRate;
const tau=2*Math.PI;
const speedOfSound=343;
const padding=Math.ceil(.0009*sampleRate);
const mask=(1<<Math.ceil(Math.log2(.015*sampleRate)))-1;

// Symmetric FIR crossover. Subtract the low band from its time-aligned
// input so the two bands sum back to the original signal at rest.
function crossover(radius){
  const taps=new Float64Array(radius+1);
  const k=tau*800/sampleRate;
  let sum=0;
  for(let i=0;i<=radius;i++){
    const w=Math.PI*i/radius;
    const window=.42+.5*Math.cos(w)+.08*Math.cos(2*w);
    taps[i]=window*(i?Math.sin(k*i)/(Math.PI*i):k/Math.PI);
    sum+=taps[i]*(i?2:1);
  }
  for(let i=0;i<=radius;i++)taps[i]/=sum;
  return taps;
}

class Microphone {
  constructor(angle,reflection){
    this.angle=angle;
    this.echo=Math.round(sampleRate*reflection);
    this.delay=padding;
    this.gain=1;
    this.shade=0;
    this.filtered=0;
    this.dd=this.dg=this.ds=0;
  }
  aim(rotor){
    const facing=Math.cos(rotor.phase-this.angle);
    // Distance from a moving source to a fixed microphone. The derivative
    // of the fractional delay supplies the Doppler shift independently per ear.
    const r=rotor.radius,d=rotor.distance;
    const path=Math.sqrt(d*d+r*r-2*d*r*facing);
    const delay=padding+(path-d)*sampleRate/speedOfSound;
    const directivity=rotor.horn?
      .55+.68*((1+facing)*.5)**2 : .93+.20*facing;
    const gain=directivity*Math.sqrt(d/path);
    const shade=(1-facing)*(rotor.horn ? .35:.13);
    this.dd=(delay-this.delay)/BLOCK;
    this.dg=(gain-this.gain)/BLOCK;
    this.ds=(shade-this.shade)/BLOCK;
  }
  read(rotor,head){
    this.delay+=this.dd;
    this.gain+=this.dg;
    this.shade+=this.ds;
    const samples=rotor.ring;
    const n=Math.floor(this.delay),f=this.delay-n,i=head-n;
    // Cubic interpolation preserves the pick attack through changing delays.
    const a=samples[(i+1)&mask],b=samples[i&mask],c=samples[(i-1)&mask],d=samples[(i-2)&mask];
    const direct=b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    this.filtered+=rotor.air*(direct-this.filtered);
    const beam=direct+this.shade*(this.filtered-direct);
    const room=.14*samples[(head-padding-this.echo)&mask]-.07*samples[(head-padding-this.echo*2)&mask];
    return this.gain*beam+room;
  }
}

class Rotor {
  constructor(horn){
    this.horn=horn;
    this.radius=horn ? .19:.225;
    this.distance=horn ? .63:.82;
    this.air=1-Math.exp(-tau*(horn?2050:460)/sampleRate);
    this.ring=new Float32Array(mask+1);
    const angle=horn ? .94:.46;
    this.left=new Microphone(-angle,horn ? .0031:.0046);
    this.right=new Microphone(angle,horn ? .0042:.0052);
    this.phase=this.lag=this.mix=this.dm=0;
    this.response=1-Math.exp(-dt/(horn ? .012:.18));
  }
  step(angle){
    // A heavy, counter-rotating drum trails the fast horn on starts,
    // reversals and stops. One complete visual turn drives one horn turn.
    this.lag+=angle*(this.horn?1:-.82);
    const step=Math.max(-36*dt,Math.min(36*dt,this.lag*this.response));
    this.lag-=step;
    this.phase=(this.phase+step)%tau;
    const speed=Math.abs(step)/dt;
    const depth=Math.min(1,Math.sqrt(speed/5));
    const chase=depth>this.mix ? .016:(this.horn ? .068:.115);
    this.dm=(depth-this.mix)*(1-Math.exp(-dt/chase))/BLOCK;
    this.left.aim(this);
    this.right.aim(this);
  }
}

class GuitarCabinet extends AudioWorkletProcessor {
  constructor(options){
    super();
    this.direct=!!options?.processorOptions?.direct;
    this.radius=Math.round(sampleRate*.0016);
    this.taps=crossover(this.radius);
    this.mid=new Float32Array(mask+1);
    this.side=new Float32Array(mask+1);
    this.horn=new Rotor(true);
    this.drum=new Rotor(false);
    this.smooth=1-Math.exp(-dt/.012);
    this.head=this.pending=this.running=0;
    this.port.onmessage=({data})=>{
      if(data==='reset'){
        this.running=this.pending=this.horn.lag=this.drum.lag=0;
        this.mid.fill(0);this.side.fill(0);
        for(const rotor of [this.horn,this.drum]){
          rotor.ring.fill(0);
          rotor.left.filtered=rotor.right.filtered=0;
        }
        this.horn.mix=this.drum.mix=this.horn.dm=this.drum.dm=0;
      }else if(Number.isFinite(data)){
        this.pending+=data;
        this.running=3*sampleRate;
      }
    };
  }
  process(inputs,outputs){
    const input=inputs[0],left=input[0],right=input[1]||left;
    const out=outputs[0],l=out[0],r=out[1];
    const {mid,side,radius,taps,horn,drum}=this;
    let i=this.head;
    // Keep history warm even when touch playback reads the current sample.
    // This lets a subsequent spin act on an already ringing note.
    if(!this.running){
      for(let j=0;j<l.length;j++){
        const x=left?left[j]:0,y=right?right[j]:0;
        mid[i]=.5*(x+y);
        side[i]=.5*(x-y);
        const p=this.direct?i:(i-radius-padding)&mask;
        l[j]=mid[p]+side[p];
        r[j]=mid[p]-side[p];
        i=(i+1)&mask;
      }
      this.head=i;
      return true;
    }
    for(let j=0;j<l.length;j++){
      if((i&(BLOCK-1))===0){
        const step=this.pending*this.smooth;
        this.pending-=step;
        horn.step(step);
        drum.step(step);
      }
      const x=left?left[j]:0,y=right?right[j]:0;
      mid[i]=.5*(x+y);
      side[i]=.5*(x-y);
      const center=i-radius;
      let low=taps[0]*mid[center&mask];
      for(let t=1;t<=radius;t++)low+=taps[t]*(mid[(center-t)&mask]+mid[(center+t)&mask]);
      drum.ring[i]=low;
      horn.ring[i]=mid[center&mask]-low;
      const dry=(i-padding)&mask;
      horn.mix+=horn.dm;
      drum.mix+=drum.dm;
      const bass=drum.ring[dry],treble=horn.ring[dry];
      // Crossfade to the phase-aligned dry path as the rotors engage.
      const p=(center-padding)&mask;
      const direct=this.direct?1-Math.max(horn.mix,drum.mix):0;
      const base=mid[p]+direct*(mid[i]-mid[p]);
      const width=(side[p]+direct*(side[i]-side[p]))*(1-.35*(horn.mix+drum.mix));
      l[j]=base+width+drum.mix*(drum.left.read(drum,i)-bass)+horn.mix*(horn.left.read(horn,i)-treble);
      r[j]=base-width+drum.mix*(drum.right.read(drum,i)-bass)+horn.mix*(horn.right.read(horn,i)-treble);
      i=(i+1)&mask;
    }
    this.head=i;
    this.running=Math.max(0,this.running-l.length);
    if(!this.running){
      horn.ring.fill(0);drum.ring.fill(0);
      horn.left.filtered=horn.right.filtered=drum.left.filtered=drum.right.filtered=0;
      horn.mix=drum.mix=horn.dm=drum.dm=0;
    }
    return true;
  }
}
registerProcessor('guitarkun-cabinet',GuitarCabinet);
