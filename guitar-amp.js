const GuitarAmp = (() => {
  const slots = ['nam', 'ir'];
  const nodes = {nam: null, ir: null}, enabled = {nam: false, ir: false};
  const controls = [
    {key:'input', label:'入力', min:-24, max:24}, {key:'output', label:'出力', min:-24, max:24},
    {key:'low', label:'低域', min:-12, max:12}, {key:'mid', label:'中域', min:-12, max:12},
    {key:'high', label:'高域', min:-12, max:12}, {key:'blend', label:'ブレンド', min:0, max:100}
  ];
  function normalize(values) {
    return Object.fromEntries(controls.map(({key,min,max}) => {
      const n=values?.[key], fallback=key==='blend'?100:0;
      return [key, Number.isFinite(n) ? Math.min(max,Math.max(min,n)) : fallback];
    }));
  }
  let values=normalize(), filters, dry, wet, drive, trim;
  let context, input, output, cutRoute, registered;

  function setValue(key, value, immediate=false) {
    values[key]=value;
    if (!drive) return;
    function apply(param, target) {
      if (immediate) param.value=target;
      else param.setTargetAtTime(target,context.currentTime,.008);
    }
    if (key==='blend') {
      apply(dry.gain,1-value/100);apply(wet.gain,value/100);
    } else if (key==='input' || key==='output') {
      apply((key==='input'?drive:trim).gain,10**(value/20));
    } else apply(filters[key].gain,value);
  }
  function configure(settings) {
    for (const [key,value] of Object.entries(normalize(settings))) setValue(key,value);
  }
  function route() {
    if (!input) return;
    if (cutRoute) {
      cutRoute.input.disconnect();
      cutRoute.input.connect(enabled.nam || enabled.ir ? input : cutRoute.dry);
    }
    input.disconnect();
    for (const node of [drive,trim,dry,wet,...Object.values(nodes)]) node?.disconnect();
    let tail = input;
    if (enabled.nam) {
      tail.connect(drive).connect(nodes.nam).connect(filters.low);
      tail=trim;
    }
    if (enabled.ir) {
      tail.connect(dry).connect(output);
      tail.connect(nodes.ir).connect(wet).connect(output);
    } else {
      tail.connect(output);
    }
  }
  function attach(ctx, source, destination, cuts) {
    context = ctx;
    input = source;
    output = destination;
    cutRoute = cuts;
    drive=ctx.createGain();trim=ctx.createGain();dry=ctx.createGain();wet=ctx.createGain();
    filters={};
    for (const [key,type,hz] of [['low','lowshelf',180],['mid','peaking',800],['high','highshelf',3200]]) {
      const filter=ctx.createBiquadFilter();
      filter.type=type;filter.frequency.value=hz;filter.Q.value=.8;filters[key]=filter;
    }
    filters.low.connect(filters.mid).connect(filters.high).connect(trim);
    for (const [key,value] of Object.entries(values)) setValue(key,value,true);
    route();
  }
  function bytes(base64) {
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(base64);
    const data=atob(base64),out=new Uint8Array(data.length);
    for(let i=0;i<data.length;i++)out[i]=data.charCodeAt(i);
    return out;
  }
  async function register() {
    if (!context.audioWorklet) throw Error('NAMの再生に対応したブラウザで開いてください。');
    const localFile = location.protocol === 'file:';
    const url = localFile ? 'data:text/javascript;base64,' + NamRuntime.worklet
      : URL.createObjectURL(new Blob([bytes(NamRuntime.worklet)], {type: 'text/javascript'}));
    try { await context.audioWorklet.addModule(url); }
    catch { throw Error('NAMの再生エンジンを起動できませんでした。'); }
    finally { if (!localFile) URL.revokeObjectURL(url); }
  }
  function release(node) {
    if (!node) return;
    node.disconnect();
    if (node.port) {
      node.port.postMessage({type: 'dispose'});
      node.port.close();
    }
  }
  async function prepare(slot, file) {
    const ctx = context, data = await file.arrayBuffer();
    if (slot === 'ir') {
      const tag = new Uint8Array(data, 0, Math.min(12, data.byteLength));
      if (String.fromCharCode(...tag.slice(8,12)) !== 'WAVE') throw Error('キャビネットIRはWAVファイルを選んでください。');
      const buffer = await ctx.decodeAudioData(data);
      if (![1, 2, 4].includes(buffer.numberOfChannels)) throw Error('IRはモノ、ステレオ、または4チャンネルに対応しています。');
      const ir = ctx.createConvolver();
      ir.normalize = false;
      ir.buffer = buffer;
      return ir;
    }
    let model;
    try { model = JSON.parse(new TextDecoder().decode(data)); } catch {}
    if (typeof model?.architecture !== 'string') throw Error('有効な .nam モデルを選んでください。');
    registered ??= register().catch(e => { registered = null; throw e; });
    await registered;
    const node = new AudioWorkletNode(ctx, 'nam-processor', {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: 1, channelCountMode: 'explicit',
      processorOptions: {wasmBinary: bytes(NamRuntime.wasm).buffer, initialModel: data}
    });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => finish(Error('NAMの読み込みがタイムアウトしました。')), 20000);
        function finish(error) {
          clearTimeout(timer);
          node.onprocessorerror = node.port.onmessage = null;
          if (error) reject(error); else resolve();
        }
        node.onprocessorerror = () => finish(Error('NAMの処理を開始できませんでした。'));
        node.port.onmessage = ({data: event}) => {
          if (event.type === 'loaded') finish();
          if (event.type === 'error') finish(Error('NAMを読み込めません。' + event.message));
        };
      });
      return node;
    } catch (e) { release(node); throw e; }
  }
  function switchOn(slot, on) {
    enabled[slot] = Boolean(nodes[slot] && on);
    if (slot === 'nam') nodes.nam?.port.postMessage({type: 'setBypass', on: !enabled.nam});
    route();
  }
  function install(slot, node, on) {
    const old = nodes[slot];
    nodes[slot] = node;
    release(old);
    switchOn(slot, on);
  }
  return {bytes, slots, controls, normalize, configure, setValue, attach, prepare, release, switchOn, install, restoring: null};
})();
