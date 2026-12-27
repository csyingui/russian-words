import { openModel } from "./model.mjs";
import { judge } from "./align.mjs";
let run;
self.onmessage=async({data})=>{
  try{
    if(data.type==="init"){
      run=await openModel(data.engine);
      self.postMessage({type:"ready"});
      return;
    }
    const evidence=await run(new Float32Array(data.pcm),ratio=>self.postMessage({type:"progress",ratio}));
    const result=judge(data.items,evidence,data.whole);
    self.postMessage({type:"result",result});
  }catch(err){
    self.postMessage({type:"failed",reason:String(err?.name||"Error")});
  }
};
