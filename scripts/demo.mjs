import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {root,fixture} from './fixture-lib.mjs';
import {importZip} from '../core/archive.mjs';
import {analyze} from '../core/analyzer.mjs';
import {makeExcerpts,parseBundle} from '../core/portable.mjs';

export function attachStories(report) {
  const stories=JSON.parse(fs.readFileSync(path.join(root,'fixtures/stories.json'),'utf8'));
  report.stories=stories.map((s,i)=>({
    id:'story-'+(i+1),revision:1,analysisId:report.analysisId,title:s.title,goal:s.goal,provenance:'authored',
    steps:s.steps.map(([key,note,example=''])=>{
      const matched=report.entities.filter(e=>e.label===key||e.kind+':'+e.label===key);
      if(matched.length!==1) throw Error('Ambiguous or missing story anchor '+key);
      const e=matched[0];
      return {title:e.label,note,example,target:e.id,evidence:e.evidenceRefs[0],provenance:'authored'};
    })
  }));
}
export async function generate(){
  const out=path.join(root,'web/samples');fs.mkdirSync(out,{recursive:true});
  for(const name of ['temperature','temperature-after','temperature-comment','todo']){
    const bytes=fixture(name);fs.writeFileSync(path.join(out,name+'.zip'),bytes);
    const {report,sources}=analyze(importZip(bytes),name==='todo'?'Todo API':'Temperature monitor');
    if(name==='temperature'||name==='temperature-after') attachStories(report);
    report.sourceExcerpts=await makeExcerpts(report,sources);
    report.reportOrigin='reviewed-demo';
    await parseBundle(JSON.stringify(report),'reviewed-demo');
    fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(report));
    fs.writeFileSync(path.join(out,name+'.sources.json'),JSON.stringify(sources));
    console.log(name,report.coverage.parsed+' files',report.entities.length+' entities',report.relations.length+' relations');
  }
}
if(process.argv[1] && fileURLToPath(import.meta.url)===path.resolve(process.argv[1])) await generate();
