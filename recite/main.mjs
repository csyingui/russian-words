import {readSelectedPack,openPack,readPack,savePack,forgetPack} from "./pack.mjs";
import {Recorder,minute,decodeFile,maxSeconds,audible,wavBlob,micMessage} from "./capture.mjs";
import * as ui from "./ui.mjs";
const {icon,el,glyph,esc,need}=ui;
const $=s=>document.querySelector(s);
const content=$("#content"),top=$("#top"),dock=$("#dock"),sheet=$("#sheet"),audio=$("#sound");
const bookInput=$("#book"),fileInput=$("#recordFile");
const key="ru:recite:1";
const fresh=()=>({last:null,lessons:{},settings:{zh:false,size:21,dots:true,loop:false,speed:1}});
let progress=fresh();
try{
  const old=JSON.parse(localStorage.getItem(key));
  if(old?.lessons&&old?.settings)progress={...progress,...old,settings:{...progress.settings,...old.settings}};
}catch{}
const s={pack:null,local:false,lesson:null,index:0,mode:0,stage:"ready",reveal:false,hint:false,attempt:null,report:null,hasReport:false,filter:true};
let registration="pending",token=0,clip=null,playID=0,raf,playUrl="",lessonUrl="",mic,timer,openTimer,silenceSince=0;
let worker,ready,workReject,pending,engineTimer;
let toastTimer,route=false,returnIndex=0,importing=false;
const settings=()=>progress.settings;
function toast(text){
  const el=$("#toast");el.textContent=text;el.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4300);
}
function persist(){try{localStorage.setItem(key,JSON.stringify(progress))}catch{toast("浏览器未能保存本机练习进度。")}}
function log(){
  return progress.lessons[s.lesson.n]??={done:[],needs:[],index:1};
}
function remember(){
  if(!s.lesson)return;
  progress.last=s.lesson.n;
  if(s.index)log().index=s.index;
  persist();
}
function item(){return s.lesson.items[s.index]}
function sampleCount(){return s.lesson.items.length-1}
function busy(){return ["opening","record","analyse"].includes(s.stage)}
function applySettings(){
  document.documentElement.style.setProperty("--ru-size",settings().size+"px");
  document.body.classList.toggle("plain",!settings().dots);
}
function syncOffline(){
  const node=$("#offline-status");
  if(!node)return;
  if(!s.local)node.textContent="课文包仅在本次打开时可用";
  else if(registration==="ready")node.innerHTML=icon("check",14)+"已保存到本机 · 可离线练习";
  else node.textContent=registration==="pending"?"正在准备离线练习…":"课文已保存 · 离线页面未准备好";
}
async function install(){
  if(!("serviceWorker" in navigator)){registration="unavailable";syncOffline();return}
  try{
    const reg=await navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"});
    const check=()=>{
      const sw=reg.installing||reg.waiting||reg.active;
      if(reg.active?.state==="activated"){registration="ready";syncOffline();return}
      if(!sw||sw.state==="redundant"){registration="unavailable";syncOffline();return}
      sw.addEventListener("statechange",check,{once:true});
    };
    check();
  }catch{registration="unavailable";syncOffline()}
}
function render(scroll=false){
  applySettings();
  const l=s.lesson;
  s.hasReport=!!s.report;
  const inactive=busy();
  const back=l?el("library","目录","back","left"):
    `<a href="../#view=home" class="back">${icon("left")}词典</a>`;
  top.innerHTML=`<div class="nav">${inactive?'<span></span>':back}
    <strong>${l?`第 ${l.n} 课`:s.pack?"口语练习":"背课文"}</strong>
    ${inactive?"<span></span>":glyph("settings",l?"text":"more",l?"阅读设置":"本机设置")}</div>${l&&!inactive?ui.tabs(s.mode):""}`;
  dock.innerHTML="";
  if(!l){
    content.innerHTML=s.pack?ui.library(s.pack,progress,s.local):ui.emptyLibrary();
    syncOffline();
  }else if(inactive){
    content.innerHTML=ui.working(s.stage,s.mode===2,item());
    dock.innerHTML=ui.workingDock(s.stage);
  }else if(s.stage==="result"){
    content.innerHTML=ui.feedback(s);dock.innerHTML=ui.resultDock(s);
  }else if(s.mode===0){
    content.innerHTML=ui.studyBody(l,s.index,settings());
    dock.innerHTML=ui.studyDock(s.index,sampleCount(),settings(),playing());
    highlight(false);
  }else{
    s.needs=log().needs;
    content.innerHTML=ui.trial(s);
    dock.innerHTML=ui.trialDock(s.mode===2,s.index,sampleCount());
  }
  dock.hidden=!dock.firstElementChild;
  resize();
  if(scroll)window.scrollTo(0,0);
}
function resize(){
  const root=document.documentElement.style;
  root.setProperty("--bottom",dock.hidden?"0px":dock.offsetHeight+"px");
  root.setProperty("--top",top.offsetHeight+"px");
}
if(window.ResizeObserver){
  const watcher=new ResizeObserver(resize);watcher.observe(top);watcher.observe(dock);
}
window.addEventListener("resize",resize);

function releaseURL(url){if(url)URL.revokeObjectURL(url)}
function clearAttempt(a){if(a){releaseURL(a.url);a.pcm=null}}
function discard(all=true){
  if(s.attempt&&s.attempt!==s.report)clearAttempt(s.attempt);
  if(all){clearAttempt(s.report);s.report=null}
  s.attempt=null;
}
function releaseEngine(){
  clearTimeout(engineTimer);
  if(pending){pending.reject(Error("cancelled"));pending=null}
  if(workReject)workReject(Error("cancelled"));
  if(worker)worker.terminate();
  worker=null;ready=null;workReject=null;
}
function dispose(){
  token++;stopAudio();stopCapture();discard();releaseEngine();
  audio.removeAttribute("src");audio.load();playUrl="";
  releaseURL(lessonUrl);lessonUrl="";s.stage="ready";setSession("auto");
}
function library(){
  dispose();s.lesson=null;s.index=0;s.mode=0;
  sheet.close();render(true);
}
function openLesson(n,mode=0,where){
  if(!s.pack)return;
  dispose();$("#toast").hidden=true;
  s.lesson=s.pack.lessons.find(l=>l.n===n);
  if(!s.lesson)return library();
  s.mode=mode;s.reveal=false;s.hint=false;s.filter=true;
  s.index=Math.max(mode===0?0:1,Math.min(sampleCount(),where??progress.lessons[n]?.index??(mode===0?0:1)));
  lessonUrl=URL.createObjectURL(s.pack.audio(n));
  source(lessonUrl);
  remember();render(true);
  if(s.index>1&&mode===0)highlight(true,true);
  if(!history.state?.reciting)history.pushState({reciting:true},"",location.href);
  route=true;
}
function mode(n){
  if(!s.lesson||busy())return;
  stopAudio();
  if(n===s.mode&&s.stage==="result")return;
  if(s.attempt!==s.report)clearAttempt(s.attempt);
  s.attempt=null;
  s.mode=n;s.stage="ready";s.reveal=false;s.hint=false;
  if(n)s.index=Math.max(1,s.index);
  if(n===2&&s.report){s.attempt=s.report;s.stage="result"}
  remember();render(true);
  if(!n&&s.index>1)highlight(true,true);
}
function navigate(i,play=false){
  stopAudio();s.index=Math.max(s.mode===0?0:1,Math.min(sampleCount(),i));
  if(s.mode===0){remember();highlight(true);if(play)startReading();return}
  if(s.attempt!==s.report)clearAttempt(s.attempt);
  s.attempt=null;s.stage="ready";s.reveal=false;s.hint=false;
  remember();render(true);
}
function focusLine(i){
  if(s.mode===2&&s.stage==="result"&&!s.attempt.result.noMatch){
    s.report=s.attempt;returnIndex=window.scrollY;
  }
  s.mode=1;navigate(i);
}
function backReport(){
  if(!s.report)return;
  mode(2);requestAnimationFrame(()=>window.scrollTo(0,returnIndex));
}
function markProgress(attempt){
  const rows=attempt.result.lines;
  if(!rows)return;
  const p=log(),done=new Set(p.done),needs=new Set(p.needs);
  for(const line of rows){
    if(line.kind==="heard")done.add(line.id);
    if(need(line))needs.add(line.id);else needs.delete(line.id);
    if(!attempt.whole&&s.report){
      const prior=s.report.result.lines?.find(q=>q.id===line.id);
      if(prior&&need(prior))prior.practised=!need(line);
    }
  }
  const byIndex=(a,b)=>a-b;
  p.done=[...done].sort(byIndex);p.needs=[...needs].sort(byIndex);
  if(attempt.whole)p.attempts=(p.attempts||0)+1;
  remember();
}
window.addEventListener("popstate",()=>{if(s.lesson)library();route=false});
function showList(){
  if(route&&history.state?.reciting){history.back();return}
  library();
}
function present(html){
  sheet.innerHTML=html;
  if(!sheet.open)sheet.showModal();
}
sheet.addEventListener("click",e=>{if(e.target===sheet)sheet.close()});
const sheetTitle=name=>`<div class="section-head"><h2>${name}</h2>${glyph("close","close","关闭")}</div>`;
function settingsSheet(){
  const a=settings();
  present(`<div class="sheet-area">${sheetTitle(s.lesson?"阅读设置":"本机设置")}
  <div class="control"><span>俄文字号</span><div>${el("size:-1","A−","light","","aria-label=减小字号")} ${a.size} ${el("size:1","A＋","light","","aria-label=增大字号")}</div></div>
  <div class="control"><span>标出重音</span>${el("dots",a.dots?"已开启":"已关闭",a.dots?"light selected":"light","",`aria-pressed="${a.dots}"`)}</div>
  <div class="control"><span>播放速度</span>${el("speed",a.speed+"×","light")}</div>
  <p class="muted">粉点标在重读元音上。ё 本身带两点，只用颜色标出。数字下方有俄语读法。</p>
  <p class="muted">漏句按俄语识别结果和句序判断。重音提示来自录音中的元音，口音、停顿和环境噪声都会影响结果。没有提示不代表全部正确。</p>
  ${!s.lesson?`<div class="control">${el("import",s.pack?"重新导入课文包":"导入课文包","link","folder")}${s.pack?el("forget","移出本机","link"):""}</div>
  <p class="muted">课文包和练习进度只保存在当前浏览器。请保留原文件，清除网站数据或换浏览器后可能要重新导入。</p>`:""}
  <small>${s.pack?esc(s.pack.voice)+" · ":""}<a href="./NOTICES.txt">开源说明</a></small>
  </div>`);
}
function picker(){
  present(`<div class="sheet-area">${sheetTitle("选择句子")}${s.lesson.items.slice(1).map(x=>el("goto:"+x.id,`<span>${x.id}</span><span>${esc(x.zh)}</span>`,"pick "+(s.index===x.id?"selected":""))).join("")}</div>`);
  sheet.querySelector(".pick.selected")?.scrollIntoView({block:"nearest"});
}
function chooseSpeed(){
  present(`<div class="sheet-area">${sheetTitle("播放速度")}${[.65,.8,.9,1,1.1,1.25].map(n=>el("rate:"+n,n===1?"1×　原速":n+"×","pick "+(settings().speed===n?"selected":""),settings().speed===n?"check":"")).join("")}</div>`);
}
function chooseBook(){
  if(importing)return;
  sheet.close();bookInput.value="";bookInput.click();
}
bookInput.onchange=async()=>{
  const file=bookInput.files?.[0];if(!file||importing)return;
  importing=true;
  content.innerHTML='<section class="live"><div class="spin"></div><h2 role="status">正在本机核对课文包</h2></section>';
  try{
    const previous=s.pack;
    const {bytes,pack}=await readSelectedPack(file,previous);
    try{await savePack(bytes);s.local=true}catch{s.local=false}
    s.pack=pack;render(true);
    if(previous&&pack.narration>previous.narration&&s.local)toast("已换成自然女声，练习进度已保留");
    else if(s.local)toast("已导入 6 篇课文和女声朗读");
  }catch(e){
    if(s.pack){render(true);toast(e.message||"导入失败，原课文仍可使用。")}
    else content.innerHTML=ui.emptyLibrary(e.message||"未能打开文件。");
  }finally{bookInput.value="";importing=false}
};
async function forget(){
  sheet.close();
  try{await forgetPack();s.pack=null;s.local=false;render(true);toast("已移出课文包，保留了本机练习进度。")}
  catch{toast("移出失败，请关闭其他背诵页面后重试。")}
}

function source(url){
  if(playUrl===url)return;
  audio.pause();playUrl=url;audio.src=url;audio.load();
}
function playing(){return !!clip&&!audio.paused}
function playLabel(){
  const main=$("#play");
  if(main){
    const active=!!clip&&clip.reading;
    main.innerHTML=icon(active?"pause":"play",29);
    main.setAttribute("aria-label",active?"暂停":"播放");
    main.title=active?"暂停":"播放";
  }
  document.querySelectorAll("[data-audio]").forEach(n=>{
    if(n.dataset.audio===clip?.action)return;
    n.innerHTML=n.dataset.old;delete n.dataset.audio;delete n.dataset.old;
    n.classList.remove("listening");
  });
  if(clip?.action&&!clip.reading){
    const n=document.querySelector('[data-act="'+clip.action+'"]');
    if(n&&!n.dataset.audio){
      n.dataset.old=n.innerHTML;n.dataset.audio=clip.action;
      n.innerHTML=icon("pause",17)+"暂停";n.classList.add("listening");
    }
  }
}
let resumeAt=null,scrollHold=0;
function stopAudio(keep=false){
  resumeAt=keep&&clip?.reading&&Number.isFinite(audio.currentTime)?audio.currentTime:null;
  playID++;clip=null;cancelAnimationFrame(raf);
  audio.pause();playLabel();
}
function highlight(scroll,instant=false){
  if(!s.lesson||s.mode!==0)return;
  const current=$("#line-"+s.index);
  if(!current)return;
  content.querySelectorAll(".current").forEach(b=>b.classList.remove("current"));
  current.classList.add("current");
  const count=$("#count");
  if(count)count.textContent=s.index?`第 ${s.index} / ${sampleCount()} 句`:"标题";
  const slider=$("#position");
  if(slider){slider.value=s.index;slider.style.setProperty("--pct",s.index/sampleCount()*100+"%")}
  const prev=$('[data-act="prev"]'),next=$('[data-act="next"]');
  if(prev)prev.disabled=s.index===0;
  if(next)next.disabled=s.index===sampleCount();
  if(scroll&&(instant||Date.now()>scrollHold)){
    const rect=current.getBoundingClientRect();
    const edge=top.getBoundingClientRect().bottom;
    const limit=window.innerHeight-dock.offsetHeight;
    if(instant||rect.top<edge||rect.bottom>limit-8){
      const margin=Math.min(82,Math.max(5,(limit-edge-rect.height)*.35));
      const y=s.index===0?0:window.scrollY+rect.top-edge-margin;
      window.scrollTo({top:Math.max(y,0),behavior:instant||matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    }
  }
}
function audioStep(){
  if(!clip)return;
  const t=audio.currentTime;
  if(clip.reading&&!clip.loop){
    const list=s.lesson.items;
    let idx=s.index;
    while(idx<sampleCount()&&t>=list[idx+1].t0)idx++;
    if(idx!==s.index){s.index=idx;remember();highlight(true)}
  }
  if(t>=clip.to-.025||audio.ended){
    if(clip.loop){
      audio.currentTime=clip.from;
      if(audio.paused)audio.play().catch(()=>stopAudio());
    }else{stopAudio();return}
  }
  cancelAnimationFrame(raf);raf=requestAnimationFrame(audioStep);
}
function setSession(type){try{if(navigator.audioSession)navigator.audioSession.type=type}catch{}}
function playPart(url,from,to,action,reading=false,loop=false,at=from){
  if(clip&&clip.action===action){stopAudio(reading);return}
  stopAudio();
  if(!url||busy())return;
  setSession("playback");
  source(url);
  const id=++playID;
  clip={url,from,to,action,reading,loop};
  const seek=()=>{
    if(playID!==id)return;
    audio.currentTime=at;
    audio.playbackRate=reading||url===lessonUrl?settings().speed:1;
  };
  if(audio.readyState>=1)seek();
  else{
    audio.addEventListener("loadedmetadata",seek,{once:true});
    try{audio.currentTime=at}catch{}
  }
  playLabel();
  audio.play().then(()=>{
    if(playID!==id)return;
    if(at>0&&audio.currentTime<at-.08)seek();
    audio.playbackRate=url===lessonUrl?settings().speed:1;
    audioStep();
  }).catch(()=>{
    if(playID!==id)return;
    stopAudio();
    toast("播放没有启动，请检查手机音量，再点一次播放。");
  });
}
audio.addEventListener("ended",()=>{if(clip)audioStep()});
audio.addEventListener("timeupdate",()=>{if(clip&&!audio.paused)audioStep()});
audio.addEventListener("pause",()=>{if(clip&&audio.paused&&!audio.ended)stopAudio(clip.reading)});
audio.addEventListener("error",()=>{if(clip&&audio.error){stopAudio();toast("无法播放这段声音，请重新打开本课。")}});
function startReading(){
  const line=item();
  playPart(lessonUrl,line.t0,settings().loop?line.t1:s.lesson.duration,"play",true,settings().loop,resumeAt??line.t0);
  highlight(true);
}
function demo(i,action){
  const line=s.lesson.items[i];
  playPart(lessonUrl,line.t0,line.t1,action);
}
function referenceWord(action,index,pos){
  const line=s.lesson.items[index];
  const groups=line.spoken.match(/[А-Яа-яЁё́]+(?:-[А-Яа-яЁё́]+)*/g)||[];
  if(!groups[pos]||!Number.isFinite(line.starts?.[pos]))return demo(index,action);
  const len=w=>w.replace(/[^А-Яа-яЁё]/g,"").length;
  const first=groups.slice(0,pos).reduce((n,w)=>n+len(w),0);
  const dur=line.lengths.slice(first,first+len(groups[pos])).reduce((n,v)=>n+v,0)/100;
  const start=line.t0+.072+line.starts[pos];
  playPart(lessonUrl,Math.max(line.t0,start-.055),Math.min(line.t1,start+dur+.095),action);
}
function playMine(action,index,pos){
  const a=s.attempt;
  if(!a?.pcm)return;
  const line=a.result.lines?.find(x=>x.id===index),flag=line?.flags.find(f=>f.i===pos);
  if(!a.url)a.url=URL.createObjectURL(wavBlob(a.pcm));
  playPart(a.url,flag?Math.max(0,flag.from-.12):(line?.start??0),
      flag?Math.min(flag.to+.1,a.pcm.length/16000):(line?.end??a.pcm.length/16000),action);
}
function acquire(){
  if(ready)return ready;
  ready=new Promise((resolve,reject)=>{
    workReject=reject;
    const w=worker=new Worker("./judge.mjs",{type:"module"});
    function fail(){
      if(worker!==w)return;
      reject(Error("recognizer"));releaseEngine();
    }
    w.onerror=fail;
    w.onmessage=({data})=>{
      if(w!==worker)return;
      if(data.type==="ready"){workReject=null;clearTimeout(engineTimer);resolve(w);return}
      if(data.type==="failed"){fail();return}
      if(data.type==="progress"){
        const percent=Math.min(99,Math.round(data.ratio*100));
        const bar=$("#done-bar");
        if(bar)bar.style.width=percent+"%";
        const label=$("#status");
        if(label)label.textContent="正在本机检查 "+percent+"%";
      }
      if(data.type==="result"&&pending){clearTimeout(engineTimer);pending.resolve(data.result);pending=null}
    };
    engineTimer=setTimeout(fail,45000);
    const engine=s.pack.engine();
    w.postMessage({type:"init",engine},Object.values(engine.files));
  });
  return ready;
}
async function analyse(pcm,id){
  if(id!==token)return;
  const whole=s.mode===2;
  s.stage="analyse";render(true);
  const attempt={pcm,whole,result:null,url:""};
  if(!audible(pcm)){
    attempt.result={noMatch:true,message:"没听到清晰的声音"};
    attempt.pcm=null;
  }else{
    try{
      const w=await acquire();
      if(id!==token)return;
      attempt.result=await new Promise((resolve,reject)=>{
        pending={resolve,reject};
        const buf=pcm.slice().buffer;
        const items=whole?s.lesson.items:[item()];
        engineTimer=setTimeout(()=>releaseEngine(),Math.max(60000,pcm.length/16000*1400));
        w.postMessage({type:"check",pcm:buf,items,whole},[buf]);
      });
    }catch{
      if(id!==token)return;
      releaseEngine();
      attempt.result={noMatch:true,failed:true,message:"这个浏览器暂时无法检查，请用新版 Safari 或 Chrome 重试"};
    }
  }
  if(id!==token)return;
  s.attempt=attempt;s.stage="result";s.filter=true;
  if(whole&&!attempt.result.noMatch)s.report=attempt;
  markProgress(attempt);render(true);
}
function prepareTry(){
  $("#toast").hidden=true;
  stopAudio();stopCapture();
  const id=++token;
  if(s.mode===2)discard();else discard(false);
  return id;
}
function stopCapture(){
  clearInterval(timer);clearTimeout(openTimer);
  const old=mic;mic=null;
  if(old){old.close();setSession("auto")}
}
function tick(){
  if(!mic||s.stage!=="record")return;
  const t=(performance.now()-mic.started)/1000;
  if(t>=maxSeconds){finish();return}
  $("#elapsed").textContent=minute(t);
  const amp=mic.level;
  if(amp>.027)silenceSince=t;
  const label=t-silenceSince>4?"声音很轻，请检查麦克风":"正在录音";
  if($("#record-label").textContent!==label)$("#record-label").textContent=label;
  const meter=document.querySelectorAll(".levels i");
  meter.forEach((node,i)=>node.classList.toggle("on",i<amp*meter.length));
}
async function record(){
  if(busy()||!s.lesson||!s.mode)return;
  const id=prepareTry();
  s.stage="opening";render(true);
  setSession("auto");
  const r=mic=new Recorder();
  // A pending browser permission request may never settle. Release the
  // capture session and also stop tracks granted after it has timed out.
  openTimer=setTimeout(()=>{
    if(id!==token||mic!==r||s.stage!=="opening")return;
    cancel();toast("麦克风没有启动，请重试，或点「选择本机录音」。");
  },20000);
  try{
    const ok=await r.start(()=>{if(mic===r){cancel();toast("录音中断，请重新背诵。")}});
    if(!ok||id!==token){r.close();return}
    clearTimeout(openTimer);
    s.stage="record";silenceSince=0;render(true);
    timer=setInterval(tick,100);tick();
    acquire().catch(()=>{});
  }catch(err){
    if(id!==token)return;
    stopCapture();s.stage="ready";render(true);toast(micMessage(err));
  }
}
async function finish(){
  const r=mic,id=token;
  if(!r||s.stage!=="record")return;
  clearInterval(timer);mic=null;s.stage="analyse";render(true);
  try{
    const pcm=await r.finish();setSession("auto");
    await analyse(pcm,id);
  }catch{
    if(id===token){cancel();toast("没有拿到完整录音，请再背一次，或选择本机录音。")}
  }finally{r.close()}
}
function cancel(){
  token++;stopCapture();stopAudio();releaseEngine();s.stage="ready";render(true);
}
fileInput.onchange=async()=>{
  const file=fileInput.files?.[0];
  if(!file||!s.lesson||busy())return;
  const id=prepareTry();
  s.stage="analyse";render(true);
  try{const pcm=await decodeFile(file);await analyse(pcm,id)}
  catch(e){if(id===token){cancel();toast(e.message||"录音无法读取，请重试。")}}
  finally{fileInput.value=""}
};
function updateSettings(k,v){
  settings()[k]=v;persist();applySettings();
  if(k==="speed"&&clip?.url===lessonUrl)audio.playbackRate=v;
  if(k==="loop"&&clip?.reading){
    clip.loop=v;clip.from=item().t0;
    clip.to=v?item().t1:s.lesson.duration;
  }
  if(k==="dots"||k==="size"){settingsSheet();return}
  if(s.lesson&&s.stage==="ready"){
    const before=$("#line-"+s.index)?.getBoundingClientRect().top;
    render();
    if(k==="zh"&&before!==undefined)window.scrollBy(0,$("#line-"+s.index).getBoundingClientRect().top-before);
  }
  playLabel();
}

document.addEventListener("click",event=>{
  const b=event.target.closest("[data-act]");
  if(!b||b.disabled||importing)return;
  const action=b.dataset.act;
  const [cmd,arg,id]=action.split(":"),i=Number(arg);
  if(busy()&&!["cancel","finish"].includes(cmd))return;
  switch(cmd){
    case "close":sheet.close();break;
    case "settings":settingsSheet();break;
    case "size":updateSettings("size",Math.max(17,Math.min(29,settings().size+i*2)));break;
    case "dots":updateSettings("dots",!settings().dots);break;
    case "speed":chooseSpeed();break;
    case "rate":sheet.close();updateSettings("speed",i);break;
    case "zh":updateSettings("zh",!settings().zh);break;
    case "repeat":updateSettings("loop",!settings().loop);break;
    case "import":chooseBook();break;
    case "forget":present(`<div class="sheet-area">${sheetTitle("移出课文包？")}<p>将从这个浏览器移除课文、示范和检查工具，保留练习进度。再次使用需要重新导入原文件。</p><div class="row">${el("close","保留","primary")}${el("confirm","移出","secondary")}</div></div>`);break;
    case "confirm":forget();break;
    case "library":showList();break;
    case "read":openLesson(i);break;
    case "recite":openLesson(i,2);break;
    case "mode":if(i!==s.mode)mode(i);else if(i===2&&s.report&&s.stage!=="result")backReport();break;
    case "listen":
      if(clip?.reading&&s.index===i)stopAudio(true);
      else{scrollHold=0;navigate(i,true)}
      break;
    case "prev":case "next":scrollHold=0;navigate(s.index+(cmd==="prev"?-1:1),s.mode===0);break;
    case "play":scrollHold=0;startReading();break;
    case "picker":picker();break;
    case "goto":sheet.close();navigate(i);break;
    case "readAll":
      // Full playback must also leave single-sentence repeat mode.
      settings().loop=false;s.index=0;scrollHold=0;mode(0);startReading();break;
    case "hint":s.hint=!s.hint;render();playLabel();break;
    case "reveal":s.reveal=!s.reveal;render();playLabel();break;
    case "sample":if(s.mode===2)playPart(lessonUrl,0,s.lesson.duration,action);else demo(s.index,action);break;
    case "model":demo(i,action);break;
    case "wordRef":referenceWord(action,i,Number(id));break;
    case "mine":case "mineAll":case "hearWord":playMine(action,i,Number(id));break;
    case "record":record();break;
    case "recordFile":stopAudio();fileInput.value="";fileInput.click();break;
    case "cancel":cancel();break;
    case "finish":finish();break;
    case "filter":stopAudio();s.filter=!s.filter;render();break;
    case "retry":case "weak":focusLine(i);break;
    case "summary":backReport();break;
    case "discard":
      stopAudio();discard(s.mode===2);s.stage="ready";s.reveal=false;s.hint=false;
      source(lessonUrl);render(true);toast("本次录音已清除。");break;
  }
});
document.addEventListener("input",e=>{
  if(e.target.id!=="position")return;
  const was=!!clip;
  stopAudio();
  e.target.dataset.resume=was||e.target.dataset.resume==="1"?"1":"0";
  s.index=Number(e.target.value);scrollHold=0;
  highlight(true,true);remember();
});
document.addEventListener("change",e=>{
  if(e.target.id!=="position")return;
  if(e.target.dataset.resume==="1")startReading();
  delete e.target.dataset.resume;
});
document.addEventListener("touchmove",()=>{scrollHold=Date.now()+3600},{passive:true});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden&&(s.stage==="record"||s.stage==="opening")){
    cancel();toast("切到后台时已停止录音，请重新开始。");
  }
});
window.addEventListener("pagehide",()=>{dispose();s.lesson=null;route=false});
window.addEventListener("pageshow",e=>{if(e.persisted)library()});
async function boot(){
  if(history.state?.reciting)history.replaceState(null,"",location.href);
  install();
  try{
    const stored=await readPack();
    if(stored){s.pack=await openPack(stored);s.local=true}
  }catch(err){
    if(err?.message?.includes("课文包"))toast(err.message);
  }
  render(true);
}
boot();
