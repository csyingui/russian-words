import {minute} from "./capture.mjs";

const drawing={
  mic:'<rect x="8.4" y="2" width="7.2" height="12.5" rx="3.6"/><path d="M5 10.5a7 7 0 0 0 14 0M12 18v4m-3 0h6"/>',
  left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',
  more:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  play:'<path fill="currentColor" stroke="none" d="M6.5 4a1 1 0 0 1 1.5-.87l13 8.02a1 1 0 0 1 0 1.7L8 20.87A1 1 0 0 1 6.5 20Z"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 9a4.5 4.5 0 0 1 0 6m3-9a8.4 8.4 0 0 1 0 12"/>',
  ear:'<path d="M3 14v-3a9 9 0 1 1 18 0v3"/><rect x="3" y="12" width="4.8" height="8.5" rx="2"/><rect x="16.2" y="12" width="4.8" height="8.5" rx="2"/>',
  prev:'<path d="M5 5v14M19 5 8 12l11 7Z" fill="currentColor"/>',
  next:'<path d="M19 5v14M5 5l11 7-11 7Z" fill="currentColor"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  repeat:'<path d="M20 9a8.4 8.4 0 1 0 .3 5M20 4v5h-5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  lock:'<rect x="5" y="10.5" width="14" height="10.5" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  folder:'<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  text:'<path d="M3 18 9 4l6 14M5 14h8M16 9a4 4 0 0 1 5 4v5m0-5c-8-2-8 8 0 4"/>',
  stop:'<rect x="5" y="5" width="14" height="14" fill="currentColor" rx="2.5"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.2M3 12h.2M3 18h.2"/>',
  loop:'<path d="M20 10V8a2 2 0 0 0-2-2H4m4-3L4 6l4 3M4 14v2a2 2 0 0 0 2 2h14m-4-3 4 3-4 3"/>',
  pen:'<path d="m17 4 3 3L8 19l-5 1 1-5L16 3l1 1ZM14 5l4 4"/>'
};
export function icon(k,size=21){
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${drawing[k]||""}</svg>`;
}
export const el=(action,label,kind="",ic="",attr="")=>`<button type="button" class="${kind}" data-act="${action}" ${attr}>${ic?icon(ic):""}${label}</button>`;
export const glyph=(action,name,label,cls="",extra="")=>`<button type="button" class="glyph ${cls}" data-act="${action}" aria-label="${label}" title="${label}" ${extra}>${icon(name,cls.includes("big")?29:22)}</button>`;
export const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function ru(text){
  // Dot is attached to the vowel itself. The combining acute stays in the
  // text for copying, out of layout so iOS cannot allocate a separate glyph.
  return esc(text).replace(/[А-Яа-яЁё\u0301]+(?:-[А-Яа-яЁё\u0301]+)*/g,w=>`<span class="word" style="--letters:${Math.max(1,w.replace(/\u0301/g,"").length)}">${w.replace(/([АЕИОУЫЭЮЯаеиоуыэюя])\u0301/g,'<span class="hot">$1<span class="acute">\u0301</span></span>').replace(/[ёЁ]/g,'<span class="yo">$&</span>')}</span>`);
}
export function digits(item){
  const nums=item.ru.match(/[0-9]+/g);
  if(!nums)return "";
  const tokens=item.ru.match(/\d+|[А-Яа-яЁё\u0301-]+/g);
  let at=0,words=item.spoken.match(/[А-Яа-яЁё\u0301-]+/g)||[];
  const pieces=[];
  for(const k of tokens){
    if(/^\d+$/.test(k)){
      const count=+k>20?2:1;
      pieces.push(`<span>${k} <span lang="ru">${ru(words.slice(at,at+count).join(" "))}</span></span>`);
      at+=count;
    }else at++;
  }
  return `<span class="digits">${pieces.join("")}</span>`;
}
export const sentence=(item,zh)=>`<span class="russian" lang="ru">${ru(item.ru)}</span>${digits(item)}${zh?`<span class="translation">${esc(item.zh)}</span>`:""}`;
export const waveform=(cls="")=>`<div class="wave ${cls}" aria-hidden="true">${[6,12,18,10,22,35,56,25,43,64,38,22,14,29,50,78,49,30,17,29,43,63,32,22,47,29,18,33,16,8,6].map((h,i)=>`<i style="height:${h}%;--i:${i}"></i>`).join("")}</div>`;
export const privateNotice=`<div class="privacy">${icon("lock",15)}录音只在本机分析，离开练习后清除</div>`;
export function emptyLibrary(error=""){
  return `<section class="intro">
    <div class="motif" aria-hidden="true">${waveform()}<div>${icon("mic",33)}</div></div>
    <div class="kicker">期末口语 · 第 10–15 课</div>
    <h1>背课文</h1>
    <p>听俄语女声朗读，自己背一遍。<br>对照漏句和重音提示，单独练难句。</p>
    <div class="import-box">
      ${el("import","导入课文包","primary wide","folder")}
      <p>从「文件」选择个人 <strong>ZIP</strong> 课文包，无需解压。<br>导入一次，就能离线练习。</p>
      <div class="error" id="import-note" role="alert">${esc(error)}</div>
    </div>
    <div class="privacy">${icon("lock",15)}课文、女声和录音都留在本机</div>
  </section>`;
}
export function library(pack,progress,local){
  const last=pack.lessons.find(l=>l.n===progress.last);
  const top=last||pack.lessons[0];
  const num=progress.lessons[top.n]?.index||1;
  const done=pack.lessons.reduce((n,l)=>n+(progress.lessons[l.n]?.done?.length||0),0);
  const total=pack.lessons.reduce((n,l)=>n+l.items.length-1,0);
  return `<section class="library">
    <div class="section-head"><div><span class="kicker">期末口语</span><h1>背课文</h1></div>
      <span class="counter">已练 <b>${done}</b> / ${total} 句</span></div>
    ${!local?'<p class="error">未能保存课文包。你可以继续练习，下次打开需重新导入。</p>':""}
    <section class="continue">
      <div class="meta"><span>${last?"继续练习":"从这里开始"}</span>第 ${top.n} 课 · 第 ${num} 句</div>
      <h2>${esc(top.items[0].zh)}</h2>
      <div class="row">${el("read:"+top.n,last?"继续听读":"听课文","primary","play")}${el("recite:"+top.n,"整篇背诵","secondary","mic")}</div>
    </section>
    <div class="section-head"><h2>全部课文</h2>
      ${pack.narration>=2?'<span class="muted">自然女声 · 6 篇</span>':el("import","更新女声","link","folder")}
    </div>
    ${pack.narration>=2?"":'<p class="upgrade-hint">选新版连听 MP3 或完整课文包，保留当前进度。</p>'}
    <div class="lessons">${pack.lessons.map(l=>{
      const history=progress.lessons[l.n],need=history?.needs?.length||0;
      return `<button class="lesson" data-act="read:${l.n}">
        <span class="lesson-no">${l.n}</span>
        <span><span class="lesson-title">${esc(l.items[0].zh)}</span>
        <small>${l.items.length-1} 句　${minute(l.duration)}${need?`<em>${need} 句待练</em>`:history?.done?.length?`<em>练过 ${history.done.length} 句</em>`:""}</small></span>
        ${icon("right",18)}
      </button>`;
    }).join("")}</div>
    <div class="offline" id="offline-status" role="status"></div>
  </section>`;
}

export function tabs(mode){
  return `<nav class="modes" aria-label="练习方式">${["听读","逐句背","整篇背"].map((s,i)=>el("mode:"+i,s,mode===i?"selected":"","",`aria-pressed="${mode===i}"`)).join("")}</nav>`;
}
export function studyBody(lesson,index,settings){
  const {n,page,items}=lesson;
  const t=items[0];
  return `<article class="reader">
    <div class="section-head"><span class="kicker">第 ${n} 课 · 教材第 ${page} 页</span>
      ${el("zh",settings.zh?"隐藏中文":"显示中文","link","","aria-pressed="+settings.zh)}</div>
    <button class="ru-title ${index===0?"current":""}" data-act="listen:0" id="line-0" lang="ru">${ru(t.ru)}</button>
    ${settings.zh?`<p class="subtitle">${esc(t.zh)}</p>`:""}
    ${items.slice(1).map(item=>`<button class="line ${item.id===index?"current":""} ${item.p!==items[item.id-1].p?"newpara":""}" data-act="listen:${item.id}" id="line-${item.id}">
        <span class="no">${String(item.id).padStart(2,'0')}</span><span class="body-text">${sentence(item,settings.zh)}</span>
      </button>`).join("")}
    <div class="reader-end">${el("mode:2","遮住全文背一遍","secondary","mic")}</div>
  </article>`;
}
export function studyDock(index,count,settings,playing){
  return `<div class="player">
    <div class="progress-line"><span id="count">${index?`第 ${index} / ${count} 句`:"标题"}</span>
      <input type="range" id="position" min="0" max="${count}" step="1" value="${index}" aria-label="选择句子">
      ${el("mode:1","背这句","link")}</div>
    <div class="controls">
      ${el("speed",settings.speed+"×","speed","","aria-label=调整语速")}
      ${glyph("prev","prev","上一句","",index===0?"disabled":"")}
      ${glyph("play",playing?"pause":"play",playing?"暂停":"播放","big","id=play")}
      ${glyph("next","next","下一句","",index===count?"disabled":"")}
      ${el("repeat",settings.loop?"单句":"连播",settings.loop?"loop selected":"loop","loop",`aria-pressed="${settings.loop}" aria-label="切换单句循环"`)}
    </div>
  </div>`;
}
export function trial({lesson,index,mode,reveal,hint,hasReport,needs}){
  const {items}=lesson,count=items.length-1,item=items[index];
  const full=mode===2;
  if(full)return `<section class="prepare">
    <div class="cover">
      <span class="kicker">共 ${count} 句 · 示范 ${minute(lesson.duration)}</span>
      <h1 lang="ru">${ru(items[0].ru)}</h1>
      <p class="muted">${esc(items[0].zh)}</p>
      ${waveform()}
      <p>正文已隐藏，从第一句开始背。<br>标题可以不读，背完再点「结束并检查」。</p>
      ${privateNotice}
    </div>
    ${needs?.length?el("weak:"+needs[0],`上次有 ${needs.length} 句待练`,"wide weak","repeat"):""}
  </section>`;
  return `<section class="single">
    <div class="section-head"><span class="kicker">第 ${index} / ${count} 句</span>
    <span class="aux">${hasReport?el("summary","整篇结果","link"):""}${el("picker","选句","link","list")}</span></div>
    <div class="bar"><i style="width:${100*index/count}%"></i></div>
    <div class="single-content">
      ${reveal?`<div class="shown">${sentence(item,hint)}</div>`
        :hint?`<div class="hint-only">${esc(item.zh)}</div>`
        :`<div class="cover">${waveform()}<p>先背这一句<br><span class="muted">想不起来时，可以看中文提示。</span></p></div>`}
    </div>
    <div class="hint-row">${el("reveal",reveal?"遮住原文":"看原文",reveal?"selected":"","eye")}
      ${el("hint",hint?"隐藏提示":"中文提示",hint?"selected":"")}</div>
  </section>`;
}
export const chooseAudio=el("recordFile","选择本机录音","link file-link","folder");
export function trialDock(full,index,count){
  return `<div class="tools">
    ${full?"":`<div class="sentence-nav">${el("prev","上一句","link","left",index===1?"disabled":"")}${el("sample","听示范","light","sound")}${el("next","下一句","link","",""+(index===count?"disabled":""))}</div>`}
    <div class="row">${full?el("readAll","听全文","secondary","ear"):""}${el("record",full?"开始背诵":"录音背这句","primary","mic")}</div>
    ${chooseAudio}
  </div>`;
}
export function working(stage,full,item){
  const live=stage==="record",busy=stage==="analyse";
  return `<section class="live">
    <span class="kicker">${full?"整篇背诵":`第 ${item.id} 句`}</span>
    ${live?`<div class="live-orb">${icon("mic",36)}</div>
      <div class="timer" id="elapsed">0:00</div>
      <p id="record-label" role="status">正在录音</p>
      <div class="levels" aria-hidden="true">${Array.from({length:18},()=>"<i></i>").join("")}</div>
      <p class="muted">最多 5 分钟 · 请保持页面打开</p>`
      :`<div class="spin"></div><h2 role="status" id="status">${busy?"正在本机检查":"正在打开麦克风"}</h2>
      ${busy?'<div class="bar"><i id="done-bar" style="width:3%"></i></div>':""}`}
    ${privateNotice}
  </section>`;
}
export function workingDock(stage){
  return `<div class="tools">${stage==="record"?el("finish","结束并检查","primary wide","stop"):""}
    ${el("cancel",stage==="record"?"放弃这次录音":"取消","link file-link")}</div>`;
}
export function need(line){return line.kind!=="heard"||!!line.flags.length}
const pill=line=>line.kind==="missing"?"疑似漏句":line.kind==="unclear"?"没听清":line.flags.length?"重音复听":"已听到";
export function summary(result,filter){
  const count=result.lines.length,flagged=result.lines.filter(need).length;
  const practised=result.lines.filter(l=>l.practised).length;
  const misses=result.lines.filter(l=>l.kind==="missing").length;
  const uncertain=result.lines.filter(l=>l.kind==="unclear").length;
  const accents=result.lines.reduce((sum,l)=>sum+l.flags.length,0);
  const checked=result.lines.reduce((sum,l)=>sum+l.checked,0);
  return `<div class="report">
    <div class="kicker">整篇背诵记录</div>
    <h1>${flagged===0?"没有发现明显漏句":practised===flagged?"已逐句重背完毕":`${flagged-practised} 句值得再听`}</h1>
    <div class="metrics"><span><b>${count-misses-uncertain}</b>听到的句子</span><span><b>${misses}</b>疑似漏句</span><span><b>${accents}</b>重音待听</span></div>
    <p class="muted">${practised?`上次整篇中有 ${practised} 句已单独重背。`:""}${uncertain?`${uncertain} 句没听清。`:""}有 ${checked} 个多音节词可判断重音。提示仅供复听。</p>
    ${el("mineAll","回听整段录音","light","ear")}
  </div>
  <div class="section-head filter"><h2>逐句核对</h2>
    ${flagged?el("filter",filter?`全部 ${count} 句`:`只看标记 ${flagged} 句`,"link"):""}
  </div>`;
}
function reviewLine(line,item,single){
  const problems=line.flags.map(f=>`<div class="stress-note">
    <span class="stress-word" lang="ru">${ru(f.word)}</span>
    <span>应重读第 ${f.want+1} 个音节<span class="muted">，听起来像第 ${f.heard+1} 个。</span></span>
    <div class="word-audios">${el("wordRef:"+line.id+":"+f.i,"听这个词","link","sound")}${el("hearWord:"+line.id+":"+f.i,"听自己","link","ear")}</div>
  </div>`).join("");
  const info=line.practised?`整篇背诵时标为「${pill(line)}」，后来单独重背时已对上。`:line.kind==="missing"?"这句没有对上，可以单独再背一遍。":
    line.kind==="unclear"?"只对上了一部分，建议再录一次。":
    single?(line.checked?`已检查 ${line.checked} 个多音节词的重音。${line.flags.length?"仅供复听。":"其余没有把握的词不作判断。"}`:"这句对上了。重音依据不足，请对照示范复听。"):"";
  return `<article class="review ${need(line)?"focus":""}">
    <div class="section-head"><span class="muted">第 ${line.id} 句</span><span class="badge">${line.practised?"已单独重背":pill(line)}</span></div>
    <div class="feedback">${sentence(item,single)}</div>
    ${problems}${info?`<p class="muted">${info}</p>`:""}
    <div class="review-tools">
      ${el("model:"+line.id,"听示范","light","sound")}
      ${line.start!=null&&line.end>line.start?el("mine:"+line.id,"听自己","light","ear"):""}
      ${single?"":el("retry:"+line.id,"背这句","link")}
    </div>
  </article>`;
}
export function feedback({attempt,lesson,filter}){
  const {whole,result}=attempt;
  if(result.noMatch)return `<section class="nothing">
    ${waveform()}<h2>${esc(result.message||"没能对上这段课文")}</h2>
    <p class="muted">${result.failed?"录音仍在本机，可以先回听。":"请确认课次和麦克风，靠近一点再试。这次不计入练习。"}</p>
    ${attempt.pcm?el("mineAll","回听录音","light","ear"):""}
    ${el("sample","听示范","light","sound")}
    ${chooseAudio}
  </section>`;
  const lines=whole&&filter&&result.lines.some(need)?result.lines.filter(need):result.lines;
  return `<section class="summary">${whole?summary(result,filter):""}
    ${lines.map(l=>reviewLine(l,lesson.items[l.id],!whole)).join("")}
    <p class="footnote">只保留练习进度。${el("discard","清除这次录音","link")}</p>
  </section>`;
}
export function resultDock({attempt,index,lesson,hasReport}){
  const full=attempt.whole;
  return `<div class="tools"><div class="row">
    ${el("record",full?"重背整篇":"重背这句",full||attempt.result.noMatch?"primary":"secondary","mic")}
    ${full||attempt.result.noMatch?"":index<lesson.items.length-1?el("next","下一句","primary","right"):el("mode:2","背整篇","primary","right")}
    </div>${hasReport&&!full?el("summary","回到整篇结果","link file-link","list"):""}</div>`;
}
