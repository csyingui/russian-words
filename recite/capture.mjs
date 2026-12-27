import {SR} from "./signal.mjs";

export const maxSeconds=300;
export const minute=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
const Context=window.AudioContext||window.webkitAudioContext;
const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
function stopTracks(stream){stream?.getTracks().forEach(track=>track.stop())}
export function micMessage(err){
  const name=err?.name||"";
  if(/NotAllowed|Permission|Security/i.test(name))return "没有麦克风权限。请允许这个网站使用麦克风，或直接选择本机录音。";
  if(/NotFound|NotReadable|Abort/i.test(name))return "麦克风不可用。请关闭正在通话或录音的应用，再试一次。";
  return "这个浏览器无法直接录音。请用 Safari 或 Chrome 打开，或选择本机录音。";
}

export class Recorder {
  constructor(){
    this.closed=false;this.frames=0;this.pieces=[];this.chunks=[];
    this.level=0;this.stopPromise=Promise.resolve();
  }
  async start(onInterruption){
    if(!navigator.mediaDevices?.getUserMedia||!Context)throw Error("unsupported");
    const ac=new Context();
    this.context=ac;
    ac.resume().catch(()=>{});
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:{ideal:1},echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(this.closed){stopTracks(stream);return false}
    this.stream=stream;
    const track=stream.getAudioTracks()[0];
    if(!track)throw new DOMException("No input","NotFoundError");
    track.onended=()=>{if(!this.closed)onInterruption()};
    // Keep a short-lived encoded copy in memory if the browser suspends live PCM capture.
    if(window.MediaRecorder){
      try{
        const r=new MediaRecorder(stream);
        this.encoder=r;
        this.stopPromise=new Promise(resolve=>{
          r.ondataavailable=e=>{if(e.data?.size)this.chunks.push(e.data)};
          r.onstop=r.onerror=resolve;
        });
        r.start();
      }catch{this.encoder=null;this.stopPromise=Promise.resolve()}
    }
    try{
      this.source=ac.createMediaStreamSource(stream);
      this.input=ac.createScriptProcessor(4096,1,1);
      this.mute=ac.createGain();this.mute.gain.value=0;
      this.input.onaudioprocess=e=>{
        if(this.closed||this.frames>ac.sampleRate*(maxSeconds+1))return;
        const part=e.inputBuffer.getChannelData(0).slice();
        this.frames+=part.length;
        let energy=0;
        for(let i=0;i<part.length;i+=4)energy+=part[i]*part[i];
        this.level=Math.min(1,12*Math.sqrt(4*energy/part.length));
        this.pieces.push(part);
      };
      this.source.connect(this.input);
      this.input.connect(this.mute);
      this.mute.connect(ac.destination);
      if(ac.state!=="running")ac.resume().catch(()=>{});
    }catch(err){if(!this.encoder)throw err}
    this.started=performance.now();
    return true;
  }
  close(){
    if(this.closed)return;
    this.closed=true;
    if(this.input)this.input.onaudioprocess=null;
    try{if(this.encoder?.state==="recording")this.encoder.stop()}catch{}
    stopTracks(this.stream);
    for(const n of [this.source,this.input,this.mute])try{n?.disconnect()}catch{}
    this.context?.close().catch(()=>{});
  }
  async finish(){
    const elapsed=(performance.now()-this.started)/1000;
    this.close();
    const rate=this.context.sampleRate;
    if(this.encoder){
      await Promise.race([this.stopPromise,new Promise(resolve=>setTimeout(resolve,1800))]);
      if(this.chunks.length){
        try{
          const data=await decodeFile(new Blob(this.chunks,{type:this.encoder.mimeType}));
          if(data.length/SR>elapsed*.84&&audible(data)){
            this.chunks=[];this.pieces=[];
            return data;
          }
        }catch{}
      }
    }
    this.chunks=[];
    if(!this.frames)return new Float32Array(0);
    const ctx=new Offline(1,Math.ceil(this.frames*SR/rate),SR);
    const b=ctx.createBuffer(1,this.frames,rate);
    let offset=0;
    for(const chunk of this.pieces){b.copyToChannel(chunk,0,offset);offset+=chunk.length}
    this.pieces=[];
    const source=ctx.createBufferSource();source.buffer=b;source.connect(ctx.destination);source.start();
    const result=await ctx.startRendering();
    return result.getChannelData(0).slice();
  }
}

export function audible(pcm){
  if(!pcm||pcm.length<SR*.24)return false;
  let count=0;
  for(let i=0;i<pcm.length;i+=5)if(Math.abs(pcm[i])>.002&&++count>45)return true;
  return false;
}
export async function decodeFile(file){
  if(!file.size||file.size>64*1024*1024)throw Error("请选择 5 分钟内、64 MB 以内的录音。");
  const context=new Offline(1,SR,SR);
  let buffer;
  try{buffer=await context.decodeAudioData(await file.arrayBuffer())}
  catch{throw Error("读不出这段录音，请选择 M4A、MP3 或 WAV 文件。")}
  if(buffer.duration>maxSeconds+3)throw Error("录音超过 5 分钟，请分段练习。");
  const samples=new Float32Array(buffer.length);
  for(let i=0;i<buffer.numberOfChannels;i++){
    const channel=buffer.getChannelData(i);
    for(let k=0;k<samples.length;k++)samples[k]+=channel[k]/buffer.numberOfChannels;
  }
  return samples;
}
export function wavBlob(pcm){
  const bytes=new ArrayBuffer(44+pcm.length*2);
  const view=new DataView(bytes);
  const label=(start,value)=>{for(let i=0;i<value.length;i++)view.setUint8(start+i,value.charCodeAt(i))};
  label(0,"RIFF");view.setUint32(4,bytes.byteLength-8,true);label(8,"WAVEfmt ");
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,SR,true);view.setUint32(28,SR*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  label(36,"data");view.setUint32(40,pcm.length*2,true);
  let peak=.12;
  for(const n of pcm)peak=Math.max(peak,Math.abs(n));
  for(let i=0;i<pcm.length;i++)view.setInt16(44+i*2,Math.round(pcm[i]/peak*28700),true);
  return new Blob([bytes],{type:"audio/wav"});
}
