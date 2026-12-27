import { ALPHABET } from './signal.mjs';
const C=ALPHABET.length,H=C+4;
const vowels="аеёиоуыэюя", isV=c=>vowels.includes(c);
export const clean=s=>s.toLowerCase().replace(/[^а-яё]/g,"").replace(/ё/g,"е");
const limit=(x,l,h)=>Math.max(l,Math.min(x,h));
const sum=(a,fn)=>a.reduce((s,v)=>s+fn(v),0);

export function wordsOf(item){
  let offset=0;
  return (item.spoken.match(/[А-Яа-яЁё\u0301]+(?:-[А-Яа-яЁё\u0301]+)*/g)||[]).map((raw,i)=>{
    const letters=raw.toLowerCase().replace(/[\u0301-]/g,"");
    const lengths=item.lengths.slice(offset,offset+letters.length);
    offset+=letters.length;
    const syllables=[];
    let accent=-1;
    for(let k=0;k<raw.length;k++){
      if(isV(raw[k].toLowerCase())){
        if(raw[k+1]==="\u0301"||raw[k].toLowerCase()==="ё")accent=syllables.length;
        syllables.push(raw[k].toLowerCase());
      }
    }
    return {raw,letters,lengths,key:clean(raw),syllables,accent,i,line:item.id};
  });
}

export function recognised(tokens,frames){
  const words=[];
  let current=null;
  for(const token of tokens){
    if(token.t>frames+10)continue;
    if(token.s.startsWith(" ")||!current){
      current={key:"",first:token.t,last:token.t,n:0,p:0};
      words.push(current);
    }
    const raw=clean(token.s);
    current.key+=raw;
    current.last=token.t;
    current.suffix=raw.length;
    current.p+=token.p;
    current.n++;
  }
  const out=words.filter(w=>w.key);
  for(let i=0;i<out.length;i++){
    const w=out[i],next=out[i+1];
    w.p/=w.n;
    w.end=Math.min(frames,next?.first??frames,w.last+Math.max(15,12*w.suffix+6));
    w.first=Math.max(w.first,w.end-20*w.key.length-15);
  }
  return out;
}

function likeness(x,y){
  if(x===y)return 1;
  const m=x.length,n=y.length;
  if(!m||!n||Math.min(m,n)*2<Math.max(m,n))return 0;
  let prev=new Uint8Array(n+1),tmp=new Uint8Array(n+1);
  for(let j=0;j<=n;j++)prev[j]=j;
  for(let i=1;i<=m;i++){
    tmp[0]=i;
    for(let j=1;j<=n;j++)tmp[j]=Math.min(tmp[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]===y[j-1]?0:1));
    [tmp,prev]=[prev,tmp];
  }
  return 1-prev[n]/Math.max(m,n);
}
const matchReward=(q,size)=>q<.5?-1000:(1.58*q-.65)*size+.15;

// A transition spanning a complete line is deliberately cheaper than a series
// of deleted words. Repeated fragments can be ignored without shifting later lines.
export function sequence(items,heard){
  const originals=items.map(item=>({item,words:wordsOf(item)}));
  const flat=[],starts=new Map();
  for(const {item,words} of originals){
    const begin=flat.length;
    flat.push(...words);
    starts.set(flat.length,{begin,fee:item.id?Math.min(1.3,.36+.035*sum(words,w=>w.key.length)):0});
  }
  const m=flat.length,n=heard.length,cols=n+1;
  const dp=new Float32Array((m+1)*cols),trace=new Uint8Array(dp.length);
  for(let j=1;j<=n;j++){dp[j]=dp[j-1]-.19*heard[j-1].key.length-.16;trace[j]=1}
  for(let i=1;i<=m;i++){
    const w=flat[i-1],x=w.key,r=i*cols,jump=starts.get(i);
    const both=i>1&&flat[i-2].line===w.line?flat[i-2].key+x:"";
    for(let j=0;j<=n;j++){
      const z=r+j;
      let score=dp[z-cols]-.20*x.length-.24,how=2;
      if(jump){
        const alt=dp[jump.begin*cols+j]-jump.fee;
        if(alt>=score){score=alt;how=3}
      }
      if(j){
        const y=heard[j-1].key;
        const skip=dp[z-1]-.19*y.length-.16;
        if(skip>score){score=skip;how=1}
        const match=dp[z-cols-1]+matchReward(likeness(x,y),x.length);
        if(match>score){score=match;how=4}
        if(j>=2 && x.length>=3 && heard[j-1].first-heard[j-2].end<35){
          const pair=heard[j-2].key+y;
          if(Math.abs(x.length-pair.length)<=3){
            const q=likeness(x,pair);
            const alt=dp[z-cols-2]+matchReward(q,x.length)-.63;
            if(q>=.64&&alt>score){score=alt;how=5}
          }
        }
        if(both && y.length>=3 && Math.abs(y.length-both.length)<=3){
          const q=likeness(both,y);
          const alt=dp[z-cols*2-1]+matchReward(q,both.length)-.63;
          if(q>=.7&&alt>score){score=alt;how=6}
        }
      }
      dp[z]=score;trace[z]=how;
    }
  }
  let i=m,j=n;
  while(i>0){
    const code=trace[i*cols+j],w=flat[i-1];
    if(code===1){j--;continue}
    if(code===2){i--;continue}
    if(code===3){i=starts.get(i).begin;continue}
    const h=heard[j-1],a=code===5?heard[j-2]:h;
    if(code===6){
      const u=flat[i-2],q=likeness(u.key+w.key,h.key);
      const split=h.first+(h.end-h.first)*u.key.length/(u.key.length+w.key.length);
      u.link={start:h.first,end:Math.round(split),q,p:h.p,heard:h.key};
      w.link={start:Math.round(split),end:h.end,q,p:h.p,heard:h.key};
      i-=2;j--;continue;
    }
    const key=code===5?a.key+h.key:h.key;
    w.link={start:a.first,end:h.end,q:likeness(w.key,key),p:(a.p+h.p)/2,heard:key};
    i--;j-=code===5?2:1;
  }
  for(const line of originals){
    const words=line.words,found=words.filter(w=>w.link);
    line.coverage=sum(found,w=>w.key.length*w.link.q)/Math.max(1,sum(words,w=>w.key.length));
    line.start=found.at(0)?.link.start;line.end=found.at(-1)?.link.end;
    line.confidence=found.length?sum(found,w=>w.link.p)/found.length:0;
  }
  return originals;
}

export function posteriors(raw){
  const prob=new Float32Array(raw.length);
  for(let pos=0;pos<raw.length;pos+=H){
    for(const [a,b]of [[pos,pos+C],[pos+C,pos+H]]){
      let peak=-Infinity,total=0;
      for(let j=a;j<b;j++)peak=Math.max(peak,raw[j]);
      for(let j=a;j<b;j++){prob[j]=Math.exp(raw[j]-peak);total+=prob[j]}
      for(let j=a;j<b;j++)prob[j]/=total;
    }
  }
  return prob;
}

// Estimate phone boundaries without using the expected stressed position as
// evidence. Each label has a broad duration prior, with free edges around the
// ASR anchor so an early or late subword prediction can slide into place.
const neighbours=["оа","яе","еи","ёе","юу","яа","ио","уы","ий","бп","вф","гк","жш","зс","дт","тц","тч","сц","щш"];
const aliases=Array.from(ALPHABET,c=>neighbours.filter(p=>p.includes(c)).map(p=>ALPHABET.indexOf(p.replace(c,""))));
export function fitWord(w,P,frames){
  const {start,end}=w.link;
  const letters=Array.from(w.letters);
  const m=letters.length;
  const total=limit(end-start,4*m,14*m), mu=total/m;
  const left=Math.max(0,Math.floor(start-27)),right=Math.min(frames,Math.ceil(end+24)),n=right-left;
  if(n<m || n>480)return null;
  const shape=(m+1)*(n+1),trace=new Int16Array(shape);
  const cols=n+1,auc=new Float64Array(cols);
  let prev=new Float64Array(cols),next=new Float64Array(cols);
  for(let t=0;t<=n;t++)prev[t]=-.011*Math.pow(t+left-start-1,2);
  for(let k=0;k<m;k++){
    const a=letters[k],vowel=isV(a),weak="ьъ".includes(a);
    const id=ALPHABET.indexOf(a);
    const near=aliases[id]||[];
    const center=limit(mu*(vowel?1.18:weak?.48:.94),1,14);
    const maxDur=weak?7:Math.ceil(Math.min(34,6+2.3*center));
    for(let t=0;t<n;t++){
      const idx=(left+t)*H;
      let phone=P[idx+id];
      for(const alt of near)phone+=.28*P[idx+alt];
      const family=vowel?1-P[idx+C]:P[idx+C];
      auc[t+1]=auc[t]+Math.log(.016+.91*phone+.085*family)+1.52-.95*P[idx];
    }
    next.fill(-1e10);
    for(let t=0;t<=n;t++){
      const low=Math.max(t-maxDur,0),high=t-(weak?0:1);
      let best=-1e10,from=0;
      for(let j=low;j<=high;j++){
        const dt=t-j-center,penalty=(1.15*dt*dt)/(9+center*center);
        const score=prev[j]+auc[t]-auc[j]-penalty;
        if(score>best){best=score;from=j}
      }
      next[t]=best;trace[k*cols+t]=from;
    }
    [prev,next]=[next,prev];
  }
  let t=n,best=-1e10;
  for(let j=1;j<=n;j++){
    const score=prev[j]-.011*(j+left-end+2)**2;
    if(score>best){best=score;t=j}
  }
  const spans=[];
  for(let k=m-1;k>=0;k--){
    const a=letters[k],j=trace[k*cols+t];
    spans.unshift({a,from:j+left,to:t+left});
    t=j;
  }
  const vs=[];
  for(const {a,from,to} of spans)if(isV(a)){
    let v=0,hot=0,cold=0,same=0;
    for(let t=from;t<to;t++){
      const idx=t*H;
      const vProb=1-P[idx+C];
      const focus=(.3+.7*Math.sin(Math.PI*(t-from+.5)/(to-from)))*vProb;
      hot+=focus*P[idx+C+2]; cold+=focus*P[idx+C+1];
      v+=focus;
      same+=P[idx+ALPHABET.indexOf(a)];
    }
    const duration=to-from;
    const strength=Math.log((hot+.075)/(cold+.075));
    vs.push({a,from,to,duration,hot:hot/(v+.002),cold:cold/(v+.002),reliable:(hot+cold)/duration,phone:same/duration,strength});
  }
  if(vs.length!==w.syllables.length)return null;
  const dur=sum(vs,v=>v.duration)/vs.length;
  const fit=best/(spans[m-1].to-spans[0].from||1);
  for(const v of vs)v.score=v.strength+1.65*Math.log((v.duration+2)/(dur+2));
  const chosen=vs.reduce((i,v,j)=>v.score>vs[i].score?j:i,0);
  return {vs,fit,chosen,from:spans[0].from,to:spans.at(-1).to};
}

function scoreAccents(lines,P,length){
  const words=lines.flatMap(l=>l.words);
  const fits=words.map(w=>w.link&&w.link.q>=.6&&w.syllables.length?fitWord(w,P,length):null);
  const marks=new Map();
  for(let i=0;i<words.length;i++){
    const w=words[i],model=fits[i];
    if(!model||model.fit<-.30)continue;
    const mark=accentCheck(w,model);
    if(!mark?.clear)continue;
    // Adjacent words can share a vowel at the boundary. Never attribute
    // stress to one word if the same frames also support its neighbour.
    const candidate=model.vs[model.chosen];
    const overlaps=other=>{
      const shared=Math.min(candidate.to,other.to)-Math.max(candidate.from,other.from);
      return shared>=3&&shared>=.45*Math.min(candidate.duration,other.duration);
    };
    const uncertain=[fits[i-1],fits[i+1]].some(adj=>adj&&adj.fit>-.10&&adj.vs.some(overlaps));
    if(!uncertain)marks.set(w,mark);
  }
  return marks;
}

function accentCheck(w,result){
  if(!w.link||w.accent<0||w.syllables.length<2||w.link.q<.64||w.link.p<.22)return null;
  const {vs,chosen,fit,from,to}=result;
  const actual=vs[chosen],wanted=vs[w.accent];
  const enough=actual.reliable>.18&&actual.duration>=4&&wanted.reliable>.13&&wanted.duration>=2;
  const gap=actual.score-wanted.score;
  const margin=actual.score-Math.max(...vs.filter((v,i)=>i!==chosen).map(v=>v.score));
  const ambiguous=margin<.46;
  // Require evidence from each vowel and a clear lead over every alternative.
  // Duration is already included in score. Discount part of it: lengthening
  // a final vowel, on its own, is not a reliable sign of misplaced stress.
  const ratio=(actual.duration+2)/(wanted.duration+2);
  const confidence=.8*margin+.4*(actual.strength-wanted.strength)+
    1.5*actual.phone+.5*Math.min(actual.phone,wanted.phone)-.4*Math.log(ratio);
  const flag=chosen!==w.accent&&enough&&fit>.22&&w.link.p>.32&&
    actual.reliable>.26&&wanted.reliable>.22&&ratio>.72&&
    actual.strength>0&&wanted.strength<0&&gap>2.5&&margin>1.25&&confidence>5.7;
  const clear=enough&&fit>-.1&&(flag||chosen===w.accent&&!ambiguous&&actual.strength>.2);
  return {clear,flag,word:w.raw,want:w.accent,heard:chosen,from:from/100,to:to/100,i:w.i};
}

export function judge(items,run,whole){
  if(!run||!run.tokens.length)return {noMatch:true};
  const {tokens,phonemes,length}=run;
  const heard=recognised(tokens,length);
  if(!heard.length)return {noMatch:true};
  const aligned=sequence(items,heard);
  const lines=aligned.filter(line=>line.item.id>0);
  const support=line=>line.coverage>=.58&&line.confidence>.28;
  const matched=lines.filter(support);
  const evidence=sum(matched,l=>sum(l.words,w=>w.link?w.key.length*w.link.q:0));
  // Shared phrases alone are insufficient to accept a different lesson.
  // Scale by the speech actually heard so short takes and restarts still work.
  const heardSize=sum(heard,h=>h.key.length);
  const minimum=whole?Math.max(.24*heardSize,Math.min(25,sum(lines,l=>l.words.length)*.4)):Math.max(3,.20*heardSize);
  if(!matched.length||evidence<minimum)return {noMatch:true};
  const P=posteriors(phonemes);
  const scored=scoreAccents(lines,P,length);
  const output=lines.map((line,i)=>{
    const {words,coverage,start,end,item}=line;
    const close=support(line);
    const before=lines.slice(0,i).reverse().find(support),after=lines.slice(i+1).find(support);
    const neighbours=before||after;
    let missed=false;
    if(whole&&coverage<.22&&neighbours){
      const left=before?.end??aligned.find(l=>!l.item.id)?.end??0;
      const right=after?.start??length;
      let speech=0;
      for(let k=Math.max(0,left+3);k<Math.min(length,right-3);k++)speech+=1-P[k*H];
      const expected=Math.max(22,sum(words,w=>sum(w.lengths,n=>n)));
      const aroundGap=lines.filter(l=>l.item.id>(before?.item.id||0)&&l.item.id<(after?.item.id||Infinity)).length;
      const limited=speech<.46*expected+7;
      missed=limited&&aroundGap<Math.ceil(lines.length*.65);
    }
    const kind=missed?"missing":close&&coverage>=.70?"heard":"unclear";
    const marks=close?words.map(w=>scored.get(w)).filter(Boolean):[];
    const cutStart=Number.isFinite(start)&&!missed?Math.max(0,(start-18)/100):null;
    const cutEnd=Number.isFinite(end)&&!missed?Math.min(length/100,(end+14)/100):null;
    return {id:item.id,kind,start:cutStart,end:cutEnd,
      checked:marks.filter(a=>a.clear).length,
      targets:words.filter(w=>w.accent>=0&&w.syllables.length>=2).length,
      flags:marks.filter(a=>a.flag),uncertain:close?words.filter(w=>!w.link||w.link.q<.62).map(w=>w.i):[]};
  });
  return {lines:output};
}
