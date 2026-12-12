import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {validateAuthored} from '../core/portable.mjs';
export function storage(dir) {
  fs.mkdirSync(dir,{recursive:true});
  const uuid=/^[a-f0-9-]{36}$/, sha=/^[0-9a-f]{64}$/;
  function projectPath(id){if(!uuid.test(id))throw Error('Invalid project');return path.join(dir,id);}
  const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  function write(file,val){
    const tmp=file+'.'+randomUUID()+'.tmp';
    try {fs.writeFileSync(tmp,JSON.stringify(val),{mode:0o600});fs.renameSync(tmp,file);}
    finally {fs.rmSync(tmp,{force:true});}
  }
  const get=id=>read(path.join(projectPath(id),'project.json'));
  const save=p=>write(path.join(projectPath(p.id),'project.json'),p);
  function create(title) {
    const id=randomUUID(),p={id,title,snapshots:[],active:'',revision:1};
    fs.mkdirSync(projectPath(id));save(p);return p;
  }
  function loc(id,aid){
    const p=get(id);
    if(!sha.test(aid)||!p.snapshots.some(x=>x.analysisId===aid))throw Error('Unknown snapshot');
    return path.join(projectPath(id),aid);
  }
  function getReport(id,aid){
    const base=loc(id,aid);
    return {...read(path.join(base,'report.json')),...read(path.join(base,'authored.json')).data};
  }
  return {get,create,save,getReport,
    list:()=>fs.readdirSync(dir).filter(x=>uuid.test(x)&&fs.existsSync(path.join(dir,x,'project.json'))).map(get),
    add(id,{report,sources}){
      const p=get(id),base=path.join(projectPath(id),report.analysisId);
      if(!p.snapshots.some(x=>x.analysisId===report.analysisId)){
        fs.mkdirSync(base,{recursive:true});
        write(path.join(base,'report.json'),report);write(path.join(base,'sources.json'),sources);
        write(path.join(base,'authored.json'),{revision:0,data:{stories:[],overlays:[]}});
        p.snapshots.push({analysisId:report.analysisId,snapshotId:report.snapshotId,at:new Date().toISOString()});
      }
      p.active=report.analysisId;p.revision++;save(p);
    },
    sources:(id,aid)=>read(path.join(loc(id,aid),'sources.json')),
    authors(id,aid,edit){
      const base=loc(id,aid),file=path.join(base,'authored.json'),old=read(file);
      if(edit.expectedRevision!==old.revision)throw Error('Revision conflict. Reopen the snapshot before saving.');
      validateAuthored(read(path.join(base,'report.json')),edit.stories,edit.overlays,edit.sourceRevision);
      const val={revision:old.revision+1,data:{stories:edit.stories,overlays:edit.overlays,sourceRevision:edit.sourceRevision??null}};write(file,val);return val.revision;
    },
    revision:(id,aid)=>read(path.join(loc(id,aid),'authored.json')).revision,
    remove(id){get(id);fs.rmSync(projectPath(id),{recursive:true});}
  };
}
