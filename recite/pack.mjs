import {PACKS} from "./trusted.mjs";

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
export async function readSelectedPack(file){
  const bytes=await selectedBytes(file);
  return {bytes,pack:await openPack(bytes)};
}
export async function openPack(bytes) {
  const expected=PACKS.get(bytes.byteLength);
  if (!expected || new TextDecoder().decode(bytes.slice(0,8))!=="RUORAL1\n")
    throw Error("请选择配套的课文包，文件需完整保存到本机。");
  if(!globalThis.crypto?.subtle)throw Error("请用 Safari 或 Chrome 打开安全网址，再导入文件。");
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const hash=Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("");
  if(hash!==expected)throw Error("课文包不完整或版本不匹配，请重新选择原文件。");
  const offset=12+new DataView(bytes).getUint32(8,true);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,12,offset-12)));
  const part=key=>{
    const [start,len]=meta.blobs[key];
    return new Uint8Array(bytes,offset+start,len);
  };
  return {
    lessons:meta.lessons,
    audio:n=>new Blob([part("audio"+n)],{type:"audio/mpeg"}),
    engine:()=>({
      info:meta.engine,
      files:Object.fromEntries(["runtime","encoder","decoder","joiner","acoustic"].map(k=>[k,part(k).slice().buffer]))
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
