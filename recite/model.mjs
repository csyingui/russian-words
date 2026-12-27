import * as ort from "./ort.mjs";
import {ALPHABET,features,normalised,prepare} from "./signal.mjs";
const channels=ALPHABET.length+4;
const makeTensor=(arr,shape,type="float32")=>new ort.Tensor(type,arr,shape);

export async function openModel({info,files}){
  ort.env.wasm.numThreads=1;
  ort.env.wasm.proxy=false;
  ort.env.wasm.wasmBinary=new Uint8Array(files.runtime);
  ort.env.logLevel="error";
  const opt={executionProviders:["wasm"],graphOptimizationLevel:"all",enableCpuMemArena:true,executionMode:"sequential"};
  async function session(name){
    const net=await ort.InferenceSession.create(new Uint8Array(files[name]),opt);
    delete files[name];
    return net;
  }
  const enc=await session("encoder");
  delete files.runtime;
  const dec=await session("decoder"),joint=await session("joiner"),phonetic=await session("acoustic");
  async function decode(prev,last){
    return (await dec.run({y:makeTensor(new BigInt64Array([BigInt(prev),BigInt(last)]),[1,2],"int64")})).decoder_out;
  }
  return async function run(pcm,progress=()=>{}){
    if(!prepare(pcm))return null;
    const data=new Float32Array(pcm.length+17600);
    data.set(pcm);
    const feat=features(data),length=Math.round(pcm.length/160),nf=feat.length/80;
    progress(.04);
    const state={};
    for(const [name,shape,dtype]of info.input){
      const size=shape.reduce((x,y)=>x*y,1);
      state[name]=makeTensor(dtype==="int64"?new BigInt64Array(size):new Float32Array(size),shape,dtype);
    }
    let last=0,d=await decode(-1,0);
    const tokens=[];
    for(let i=0;i+77<=nf;i+=64){
      const x=makeTensor(feat.subarray(i*80,(i+77)*80),[1,77,80]);
      const out=await enc.run({x,...state});
      for(let j=0;j<info.input.length;j++) state[info.input[j][0]]=out[enc.outputNames[j+1]];
      const coded=out.encoder_out.data;
      for(let j=0;j<coded.length;j+=512){
        const sig=makeTensor(coded.subarray(j,j+512),[1,512]);
        const scores=(await joint.run({encoder_out:sig,decoder_out:d})).logit.data;
        let id=0;
        for(let k=1;k<scores.length;k++)if(scores[k]>scores[id])id=k;
        if(id<3)continue;
        let denom=0;
        for(let k=0;k<scores.length;k++)denom+=Math.exp(scores[k]-scores[id]);
        tokens.push({s:info.tokens[id],t:i+(j/512)*4,p:1/denom});
        d=await decode(last,id);last=id;
      }
      if(i%192===0)progress(.04+.73*i/nf);
    }
    const phonemes=new Float32Array(length*channels);
    for(let i=0;i<length;i+=900){
      const start=Math.max(0,i-60),end=Math.min(i+960,length),n=end-start;
      const mel=makeTensor(normalised(feat,start,end),[1,80,n]);
      const v=(await phonetic.run({mel})).frame.data;
      for(let t=i;t<Math.min(length,i+900);t++){
        const off=t*channels;
        for(let k=0;k<channels;k++)phonemes[off+k]=v[k*n+t-start];
      }
      progress(.77+.21*Math.min(i+900,length)/length);
    }
    return {tokens,phonemes,length};
  };
}
