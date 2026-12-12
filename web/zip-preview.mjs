import {allowed,excluded,codeFile,limits} from './shared/file-policy.mjs';

// Read only the directory for a pre-import estimate. The local worker verifies every member.
self.onmessage=async({data:file})=>{
  try{
    if(file.size>limits.compressed || file.size<22)throw Error('Invalid ZIP size or 25 MiB limit exceeded');
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
    let end=bytes.length-22;
    const first=Math.max(0,bytes.length-65557);
    while(end>=first && (view.getUint32(end,true)!==0x06054b50||end+22+view.getUint16(end+20,true)!==bytes.length))end--;
    if(end<first)throw Error('ZIP directory is missing');
    const count=view.getUint16(end+10,true);let p=view.getUint32(end+16,true);
    if(count>limits.entries || p+view.getUint32(end+12,true)!==end)throw Error('Unsupported ZIP directory');
    const decoder=new TextDecoder('utf-8',{fatal:true}), result={code:0,metadata:0,skipped:0,examples:[]};
    for(let i=0;i<count;i++){
      if(p+46>end||view.getUint32(p,true)!==0x02014b50)throw Error('Invalid ZIP directory');
      const n=view.getUint16(p+28,true),next=p+46+n+view.getUint16(p+30,true)+view.getUint16(p+32,true);
      if(next>end||n>2048)throw Error('Invalid ZIP directory member');
      const path=decoder.decode(bytes.subarray(p+46,p+46+n));p=next;
      if(path.endsWith('/'))continue;
      if(excluded.test(path)||!allowed(path)){result.skipped++;if(result.examples.length<5)result.examples.push(path);}
      else if(codeFile(path))result.code++;else result.metadata++;
    }
    if(p!==end)throw Error('Invalid directory size');
    self.postMessage(result);
  }catch(e){self.postMessage({error:e.message});}
};
