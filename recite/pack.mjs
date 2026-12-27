import * as release from "./trusted.mjs";
const {PACKS,VOICE_UPDATE}=release;
const modelFiles=["runtime","encoder","decoder","joiner","acoustic"];

async function selectedBytes(file){
  if(PACKS.has(file.size))return file.arrayBuffer();
  if(file.size>=32&&file.size<Math.max(...PACKS.keys())+1800000){
    // The first entry in the distributed ZIP is a plain, uncompressed data file.
    // Read only that bounded slice. Never open bundled files or execute ZIP content.
    const header=new DataView(await file.slice(0,30).arrayBuffer());
    const n=header.getUint32(18,true),start=30+header.getUint16(26,true)+header.getUint16(28,true);
    if(header.getUint32(0,true)===0x04034b50&&header.getUint16(8,true)===0&&
      !(header.getUint16(6,true)&9)&&header.getUint32(22,true)===n&&PACKS.has(n)&&start+n<=file.size)
      return file.slice(start,start+n).arrayBuffer();
  }
  throw Error("请选择配套的 ZIP 课文包。若已解压，请选里面的 .ruoral 文件。");
}
async function digest(bytes){
  if(!globalThis.crypto?.subtle)throw Error("请用 Safari 或 Chrome 打开安全网址，再导入文件。");
  const sha=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return Array.from(sha,x=>x.toString(16).padStart(2,"0")).join("");
}

// The chaptered MP3 also carries the new reading times and six original MPEG
// seek headers. Reuse only the already verified local text and offline models.
// Validate the album before reading its tag, and the complete result before saving.
async function upgrade(file,meta,part){
  const album=await file.arrayBuffer();
  const {digest:expected,offset,size,packed}=VOICE_UPDATE;
  if(await digest(album)!==expected)throw Error("朗读文件不完整或已被修改，请选择原版连听 MP3。");
  const edit=JSON.parse(new TextDecoder().decode(new Uint8Array(album,offset,size)));
  const lessons=meta.lessons.map((l,i)=>{
    const {duration,items}=edit.lessons[i];
    return {...l,duration,items:l.items.map((item,j)=>({...item,...items[j]}))};
  });
  const updated={...meta,lessons,blobs:edit.blobs,credits:{...meta.credits,voice:edit.voice},narration:edit.version};
  const header=new TextEncoder().encode(JSON.stringify(updated));
  const dest=new Uint8Array(packed),pool=12+header.length;
  dest.set(new TextEncoder().encode("RUORAL1\n"));
  new DataView(dest.buffer).setUint32(8,header.length,true);
  dest.set(header,12);
  for(const [i,l] of lessons.entries()){
    const {at,prefix}=edit.lessons[i],top=Uint8Array.from(atob(prefix),ch=>ch.charCodeAt(0));
    const [start,length]=edit.blobs["audio"+l.n];
    dest.set(top,pool+start);
    dest.set(new Uint8Array(album,offset+size+at,length-top.length),pool+start+top.length);
  }
  for(const key of modelFiles)dest.set(part(key),pool+edit.blobs[key][0]);
  return dest.buffer;
}
export async function readSelectedPack(file,installed){
  const audioUpdate=file.size===VOICE_UPDATE?.bytes;
  if(audioUpdate&&!installed)throw Error("首次练习请先导入完整 ZIP 课文包。只想听课文，可以直接播放 MP3。");
  const bytes=audioUpdate?await installed.upgrade(file):await selectedBytes(file);
  return {bytes,pack:await openPack(bytes)};
}
export async function openPack(bytes) {
  const expected=PACKS.get(bytes.byteLength);
  if (!expected || new TextDecoder().decode(bytes.slice(0,8))!=="RUORAL1\n")
    throw Error("请选择配套的课文包，文件需完整保存到本机。");
  if(await digest(bytes)!==expected)throw Error("课文包不完整或版本不匹配，请重新选择原文件。");
  const offset=12+new DataView(bytes).getUint32(8,true);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,12,offset-12)));
  const part=key=>{
    const [start,len]=meta.blobs[key];
    return new Uint8Array(bytes,offset+start,len);
  };
  return {
    lessons:meta.lessons,
    narration:meta.narration||1,
    upgrade:file=>upgrade(file,meta,part),
    audio:n=>new Blob([part("audio"+n)],{type:"audio/mpeg"}),
    engine:()=>({
      info:meta.engine,
      files:Object.fromEntries(modelFiles.map(k=>[k,part(k).slice().buffer]))
    }),
    voice:meta.credits.voice.split(" · ").slice(0,2).join(" · ")
  };
}

const dbName="ru-oral-private-v1";
function transaction(mode,operation){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(dbName,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("packs");
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error("存储正忙，请关闭其他背诵页面后重试。"));
    req.onsuccess=()=>{
      const db=req.result;
      try{
        const tx=db.transaction("packs",mode);
        const job=operation(tx.objectStore("packs"));
        tx.oncomplete=()=>{db.close();resolve(job.result)};
        tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error("未能保存到本机"))};
      }catch(e){db.close();reject(e)}
    };
  });
}
export const readPack=()=>transaction("readonly",s=>s.get("book"));
export const savePack=bytes=>transaction("readwrite",s=>s.put(bytes,"book"));
export const forgetPack=()=>transaction("readwrite",s=>s.delete("book"));
