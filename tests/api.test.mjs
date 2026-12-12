import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {startServer,finish} from './harness.mjs';
import {fixture,zip} from '../scripts/fixture-lib.mjs';
test('local session, import, cancellation, partial recovery, revisions, deduplication and delete',async()=>{
  const srv=await startServer(),{request,origin}=srv;
  try{
    assert.equal((await fetch(origin+'/api/projects')).status,403);
    assert.equal((await request('projects','GET',undefined,{Origin:'http://example.invalid'})).status,403);
    const {data:p}=await request('projects','POST',{title:'Local fixture'});
    const url='projects/'+p.id+'/imports',bytes=fixture('todo');
    const first=(await request(url,'POST',bytes)).data;
    assert.equal((await request(url,'POST',bytes)).status,409);
    assert.equal((await request('jobs/'+first.id,'DELETE')).data.stage,'cancelled');
    async function submit(bytes){let r;for(let i=0;i<50;i++){r=await request(url,'POST',bytes);if(r.status!==409)break;await new Promise(ok=>setTimeout(ok,15));}assert.equal(r.status,202);return finish(request,r.data.id);}
    const ok=await submit(bytes);assert.equal(ok.stage,'ready');
    const same=await submit(bytes);assert.equal(ok.analysisId,same.analysisId);
    const project=(await request('projects')).data[0];assert.equal(project.snapshots.length,1);
    const loc='projects/'+p.id+'/snapshots/'+ok.analysisId, r=(await request(loc)).data;
    assert.ok(r.report.entities.some(e=>e.label==='listTasks'));
    const edit={expectedRevision:0,stories:[],overlays:[{target:r.report.entities[0].id,label:'Edited',group:'test',note:'Note',revision:1,provenance:'authored'}]};
    assert.equal((await request(loc+'/authored','PUT',edit)).status,200);
    assert.equal((await request(loc+'/authored','PUT',edit)).status,409);
    assert.equal((await request(loc)).data.report.overlays[0].label,'Edited');
    const bad=await submit(Buffer.from('invalid'));assert.equal(bad.stage,'failed');
    const partial=await submit(zip([['a.ts','function f(){}'],['bad.ts','const =']]));assert.equal(partial.stage,'partial');
    assert.equal((await request('projects/'+p.id,'DELETE')).status,200);
    assert.equal((await request('projects')).data.length,0);assert.deepEqual(await fs.readdir(srv.dir),[]);
  }finally{await srv.close();}
});

test('timeout releases the worker and leaves no partial snapshot on disk',async()=>{
  const srv=await startServer({REPOSTORY_TIMEOUT_MS:'1'});
  try{
    const {data:p}=await srv.request('projects','POST',{title:'Timeout check'}),url='projects/'+p.id+'/imports';
    const {data:job}=await srv.request(url,'POST',fixture('todo'));
    const result=await finish(srv.request,job.id);assert.equal(result.stage,'failed');assert.match(result.message,/timed out/);
    let next;for(let i=0;i<50;i++){next=await srv.request(url+'?retryOf='+job.id,'POST',fixture('todo'));if(next.status!==409)break;await new Promise(ok=>setTimeout(ok,20));}
    assert.equal(next.status,202);assert.equal(next.data.retryOf,job.id);await finish(srv.request,next.data.id);
    assert.deepEqual((await srv.request('projects')).data[0].snapshots,[]);assert.deepEqual(await fs.readdir(path.join(srv.dir,p.id)),['project.json']);
  }finally{await srv.close();}
});
