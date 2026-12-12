import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { storage } from './storage.mjs';
import { limits } from '../core/archive.mjs';

const root=path.resolve(import.meta.dirname,'..'),port=Number(process.env.PORT||4317);
const dir=path.resolve(process.env.REPOSTORY_DATA||path.join(root,'.repostory'));
const timeoutMs=Number(process.env.REPOSTORY_TIMEOUT_MS||60000);
if(!Number.isInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw Error('REPOSTORY_TIMEOUT_MS must be 1–60000');
const db=storage(dir), token=randomBytes(32).toString('hex'),jobs=new Map();
let active=null,receiving=false;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.zip':'application/zip','.svg':'image/svg+xml','.png':'image/png'};
const cleanTitle=t=>{if(typeof t!=='string'||!t.trim()||t.length>160)throw Error('Project name must be 1–160 characters');return t.trim();};
async function body(req,max){
  let n=0;const chunks=[];
  for await(const chunk of req){n+=chunk.length;if(n>max)throw Error('Request byte quota');chunks.push(chunk);}
  return Buffer.concat(chunks);
}
function run(id,bytes,title,retryOf) {
  const job={id:randomUUID(),project:id,retryOf,stage:'validating',done:0,total:1};jobs.set(job.id,job);
  if(jobs.size>80) jobs.delete(jobs.keys().next().value);
  const worker=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:{bytes,title},resourceLimits:{maxOldGenerationSizeMb:800,stackSizeMb:6}});
  const control={job,worker,stop(stage,message){
    if(active!==control||['ready','partial','failed','cancelled'].includes(job.stage))return;
    job.stage=stage;job.message=message;clearTimeout(timer);
    worker.terminate().finally(()=>{if(active===control)active=null;});
  }};
  active=control;
  const timer=setTimeout(()=>control.stop('failed','Analysis timed out after '+timeoutMs+' ms'),timeoutMs);
  worker.on('message',m=>{
    if(active!==control||['cancelled','failed','ready','partial'].includes(job.stage))return;
    if(m.type==='progress')Object.assign(job,{stage:m.stage,done:m.done,total:m.total});
    else if(m.type==='ready'){
      try {db.add(id,m.result);job.analysisId=m.result.report.analysisId;control.stop(m.result.report.coverage.errors?'partial':'ready','');}
      catch{control.stop('failed','Could not save snapshot');}
    } else control.stop('failed',m.message);
  });
  worker.on('error',()=>control.stop('failed','Analyzer worker stopped'));
  worker.on('exit',()=>{if(active===control && !['ready','partial','failed','cancelled'].includes(job.stage))control.stop('failed','Analyzer exited unexpectedly');});
  return job;
}
const server=http.createServer(async(req,res)=>{
  const json=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; connect-src 'self'");
  try {
    const host=req.headers.host;
    if(!['127.0.0.1:'+port,'localhost:'+port].includes(host) || req.headers.origin && req.headers.origin!=='http://'+host) return json(403,{error:'Local origin required'});
    const u=new URL(req.url,'http://'+host),p=u.pathname,method=req.method;
    if(p==='/api/session'&&method==='GET' && req.headers['x-repostory-client']==='workspace') return json(200,{token});
    if(p.startsWith('/api/')){
      if(req.headers['x-repostory-token']!==token)return json(403,{error:'Session required'});
      const [, ,category,id,action,aid,sub]=p.split('/');
      if(category==='jobs'&&jobs.has(id)){
        const job=jobs.get(id);
        if(method==='DELETE' && active?.job===job) active.stop('cancelled','Cancelled by user');
        if(method==='GET'||method==='DELETE')return json(200,job);
      }
      if(category==='projects'){
        if(!id && method==='GET')return json(200,db.list());
        const data=async()=>JSON.parse((await body(req,2<<20)).toString('utf8'));
        if(!id && method==='POST')return json(201,db.create(cleanTitle((await data()).title)));
        const project=db.get(id);
        if(!action && method==='DELETE'){
          if(active?.job.project===id||receiving)return json(409,{error:'Wait for the import to finish or cancel it'});
          db.remove(id);for(const [key,j] of jobs)if(j.project===id)jobs.delete(key);return json(200,{deleted:true});
        }
        if(!action && method==='PATCH'){
          const d=await data(),latest=db.get(id);
          if(d.expectedRevision!==latest.revision)return json(409,{error:'Revision conflict'});
          if(d.title!==undefined)latest.title=cleanTitle(d.title);
          if(d.active!==undefined){if(!latest.snapshots.some(s=>s.analysisId===d.active))throw Error('Unknown snapshot');latest.active=d.active;}
          latest.revision++;db.save(latest);return json(200,latest);
        }
        if(action==='imports'&&method==='POST'){
          if(active||receiving)return json(409,{error:'An import is in progress'});
          receiving=true;
          try{
            const retryOf=u.searchParams.get('retryOf');
            if(retryOf && jobs.get(retryOf)?.project!==id)throw Error('Unknown previous import');
            return json(202,run(id,await body(req,limits.compressed),project.title,retryOf));
          }finally{receiving=false;}
        }
        if(action==='snapshots' && aid){
          if(!sub&&method==='GET')return json(200,{report:db.getReport(id,aid),revision:db.revision(id,aid)});
          if(sub==='sources'&&method==='GET')return json(200,db.sources(id,aid));
          if(sub==='authored'&&method==='PUT')return json(200,{revision:db.authors(id,aid,await data())});
        }
      }
      return json(404,{error:'Unknown API resource'});
    }
    if(method!=='GET'&&method!=='HEAD')return json(405,{error:'Read-only asset'});
    let file;
    if(/^\/shared\/(portable|compare|file-policy)\.mjs$/.test(p)) file=path.join(root,'core',path.basename(p));
    else {
      const web=path.join(root,'web'),rel=decodeURIComponent(p==='/'?'index.html':p.slice(1));
      file=path.resolve(web,rel);
      if(!file.startsWith(web+path.sep))return json(404,{error:'Unknown asset'});
    }
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())return json(404,{error:'Unknown asset'});
    res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-cache');
    if(path.basename(file)==='index.html')res.end(fs.readFileSync(file,'utf8').replace('data-mode="sample"','data-mode="local"'));
    else fs.createReadStream(file).pipe(res);
  } catch(err){const msg=err.code?'Resource unavailable':err.message.slice(0,250);json(msg.includes('conflict')?409:400,{error:msg});}
});
server.listen(port,'127.0.0.1',()=>console.log('RepoStory · http://127.0.0.1:'+port));
