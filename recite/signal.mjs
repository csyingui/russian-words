// 16 kHz mono, 25 ms windows, 10 ms steps. All buffers are local to the practice session.
export const SR = 16000;
export const ALPHABET = " абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
const N=512, win=400, bins=80, hop=160;
const povey=new Float32Array(win), reversal=new Int32Array(N), cos=new Float64Array(256), sin=cos.slice();
for(let i=0;i<win;i++) povey[i]=Math.pow(.5-.5*Math.cos(2*Math.PI*i/(win-1)),.85);
for(let i=0;i<N;i++){
  let r=0;
  for(let n=i,j=0;j<9;j++,n>>=1) r=(r<<1)|(n&1);
  reversal[i]=r;
}
for(let i=0;i<256;i++){cos[i]=Math.cos(-2*Math.PI*i/N);sin[i]=Math.sin(-2*Math.PI*i/N)}
const mel=hz=>1127*Math.log1p(hz/700);
const lo=mel(20), delta=(mel(SR/2)-lo)/(bins+1);
const weights=Array.from({length:bins},(_,i)=>{
  const w=[];
  for(let j=0;j<256;j++){
    const value=1-Math.abs((mel(j*SR/N)-lo)/delta-i-1);
    if(value>0) w.push(j,value);
  }
  return w;
});
function powerSpectrum(re,im,pwr){
  for(let size=2;size<=N;size*=2){
    const half=size/2, step=N/size;
    for(let k=0;k<N;k+=size) for(let a=k,f=0;a<k+half;a++,f+=step){
      const b=a+half,r=re[b]*cos[f]-im[b]*sin[f],q=im[b]*cos[f]+re[b]*sin[f];
      re[b]=re[a]-r;im[b]=im[a]-q;
      re[a]+=r;im[a]+=q;
    }
  }
  for(let j=0;j<256;j++) pwr[j]=re[j]*re[j]+im[j]*im[j];
}
export function features(pcm){
  const frames=Math.floor((pcm.length+hop/2)/hop), out=new Float32Array(frames*bins);
  const re=new Float64Array(N), im=new Float64Array(N), pwr=new Float64Array(256);
  const segment=new Float32Array(win);
  for(let t=0;t<frames;t++){
    let avg=0;
    const off=t*hop-120;
    for(let j=0;j<win;j++){
      let k=off+j;
      if(k<0)k=-k-1;
      if(k>=pcm.length)k=pcm.length*2-1-k;
      const v=pcm[k]||0;
      avg+=v;segment[j]=v;
    }
    avg/=win;
    re.fill(0);im.fill(0);
    let last=segment[0]-avg;
    for(let j=0;j<win;j++){
      const v=segment[j]-avg;
      re[reversal[j]]=(v-.97*last)*povey[j];last=v;
    }
    powerSpectrum(re,im,pwr);
    for(let j=0;j<bins;j++){
      let sum=0;
      const w=weights[j];
      for(let i=0;i<w.length;i+=2) sum+=pwr[w[i]]*w[i+1];
      out[t*bins+j]=Math.log(Math.max(sum,1.1920928955078125e-7));
    }
  }
  return out;
}
export function normalised(fb,start,end){
  const n=end-start, peaks=new Float32Array(n);
  for(let i=0;i<n;i++){
    const idx=(start+i)*bins;
    let high=-20;
    for(let k=0;k<bins;k++)high=Math.max(high,fb[idx+k]);
    peaks[i]=high;
  }
  const threshold=peaks.slice().sort()[Math.floor((n-1)*.93)]-7;
  const mean=new Float32Array(bins);
  let count=0;
  for(let t=0;t<n;t++) if(peaks[t]>threshold){
    count++;
    for(let k=0;k<bins;k++)mean[k]+=fb[(t+start)*bins+k];
  }
  const result=new Float32Array(n*bins);
  for(let k=0;k<bins;k++){
    const mu=mean[k]/Math.max(1,count);
    for(let t=0;t<n;t++)result[k*n+t]=Math.max(-4,Math.min(4,(fb[(start+t)*bins+k]-mu)*.27));
  }
  return result;
}
export function prepare(pcm){
  let peak=0,active=0;
  for(let i=0;i<pcm.length;i+=320){
    let sum=0;
    for(let j=i;j<i+320&&j<pcm.length;j++)sum+=pcm[j]*pcm[j];
    const rms=Math.sqrt(sum/320);
    if(!Number.isFinite(rms))return false;
    peak=Math.max(peak,rms);if(rms>.00065)active++;
  }
  if(peak<.001||active<6||pcm.length<SR*.24)return false;
  const scale=Math.min(32,.15/peak);
  for(let i=0;i<pcm.length;i++)pcm[i]=Math.max(-1,Math.min(1,pcm[i]*scale));
  return true;
}
