import {spawn} from 'node:child_process';
import {once} from 'node:events';
import net from 'node:net';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {root} from '../scripts/fixture-lib.mjs';
export async function startServer(env={}){
  const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(ok=>socket.close(ok));
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'repostory-test-')),origin='http://127.0.0.1:'+port;
  const proc=spawn(process.execPath,['server/main.mjs'],{cwd:root,env:{...process.env,...env,PORT:String(port),REPOSTORY_DATA:dir},windowsHide:true,stdio:['ignore','pipe','pipe']});
  let stderr='';proc.stderr.on('data',c=>stderr+=c);
  await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Server exited '+stderr);})]);
  const token=(await(await fetch(origin+'/api/session',{headers:{'x-repostory-client':'workspace'}})).json()).token;
  async function request(url,method='GET',data,other={}) {
    const r=await fetch(origin+'/api/'+url,{method,headers:{'x-repostory-token':token,...other},body:data===undefined?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});
    return {status:r.status,data:await r.json()};
  }
  return {origin,request,dir,async close(){const exited=once(proc,'exit');proc.kill();await exited;await fs.rm(dir,{recursive:true,force:true,maxRetries:5});}};
}
export async function finish(request,id) {
  for(let i=0;i<300;i++){
    const {data}=await request('jobs/'+id);
    if(['cancelled','ready','partial','failed'].includes(data.stage))return data;
    await new Promise(ok=>setTimeout(ok,50));
  }throw Error('Job did not finish');
}
