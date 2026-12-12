export const bundleLimit = 10 * 1024 * 1024;
const sha = /^[0-9a-f]{64}$/;
const safePath = s => typeof s==='string' && s.length<=512 && !s.split('/').some(x=>!x||x==='.'||x==='..') && !/[\\:\x00-\x1f]/.test(s);
const kinds = ['file','function','component','class','type','variable','http_request','http_endpoint','external_dependency'];
const links = ['declares','exports','imports','reexports','renders_jsx','binds_event','mounts_router','requests_literal','calls_static','registers_handler','may_target_endpoint'];
const requireValue = (v,msg) => {if (!v) throw Error('Invalid report: '+msg);};
const str = s => typeof s==='string';
const num = n => Number.isSafeInteger(n) && n>=0;
const nat = n => num(n)&&n>0;
function fields(item,keys) {
  requireValue(item && typeof item==='object' && !Array.isArray(item),'record');
  requireValue(Object.keys(item).every(k=>keys.includes(k)), 'unexpected field');
}
function table(list,key,limit) {
  requireValue(Array.isArray(list) && list.length<=limit,'table quota');
  const m=new Map();
  for(const row of list) {
    const id=row?.[key];
    requireValue(str(id)&&id.length>0&&id.length<=2048&&!m.has(id),'duplicate or invalid identifier');
    m.set(id,row);
  }
  return m;
}
export async function digest(text) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
/** @param {import('./model.ts').Report['sourceRevision']} [sourceRevision] */
export function validateAuthored(b,stories,overlays,sourceRevision=null) {
  if(sourceRevision!==null){fields(sourceRevision,['commitSha','provenance']);requireValue(typeof sourceRevision.commitSha==='string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(sourceRevision.commitSha) && sourceRevision.provenance==='authored','authored commit reference');}
  const objects=new Map([...b.entities,...b.relations].map(e=>[e.id,e]));
  function checkTarget(step) {
    const obj=objects.get(step.target);
    requireValue(obj && obj.evidenceRefs.includes(step.evidence),'step target/evidence');
  }
  table(stories,'id',2000);table(overlays,'target',10000);
  for(const s of stories) {
    fields(s,['id','revision','title','goal','steps','analysisId','provenance']);
    requireValue(nat(s.revision)&&str(s.title)&&s.title.trim()&&str(s.goal)&&s.provenance==='authored'&&s.analysisId===b.analysisId&&Array.isArray(s.steps)&&s.steps.length>0&&s.steps.length<=1000,'story');
    for(const st of s.steps) {
      fields(st,['title','note','target','evidence','example','provenance']);
      requireValue(str(st.title)&&str(st.note)&&str(st.example)&&st.provenance==='authored','story step');checkTarget(st);
    }
  }
  for(const o of overlays) {
    fields(o,['target','revision','label','note','group','provenance']);
    requireValue(objects.has(o.target)&&nat(o.revision)&&str(o.label)&&str(o.note)&&str(o.group)&&o.provenance==='authored','overlay');
  }
}
export async function parseBundle(input,origin='imported-unverified') {
  const bytes=typeof input==='string'?new TextEncoder().encode(input):new Uint8Array(input);
  requireValue(bytes.byteLength<=bundleLimit,'byte quota');
  const b=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  let count=0;
  function bound(v,depth) {
    requireValue(++count<=250000 && depth<=40,'structure quota');
    if(str(v)) requireValue(v.length<=100000,'string quota');
    if(v && typeof v==='object') for(const [k,x] of Object.entries(v)){
      requireValue(k.length<=2048 && !['__proto__','prototype','constructor'].includes(k),'object key');bound(x,depth+1);
    }
  }
  bound(b,0);
  fields(b,['format','schemaVersion','title','snapshotId','analysisId','version','files','entities','relations','evidence','unresolvedReferences','diagnostics','coverage','scopes','description','stories','overlays','sourceExcerpts','reportOrigin','sourceRevision']);
  requireValue(b.format==='repostory' && b.schemaVersion==='1.0' && str(b.title)&&str(b.version)&&str(b.description)&&sha.test(b.snapshotId)&&sha.test(b.analysisId),'schema or identity');
  requireValue(Array.isArray(b.scopes)&&b.scopes.every(x=>x==='.'||safePath(x)),'scopes');
  const fs=table(b.files,'path',5000), es=table(b.entities,'id',10000), rs=table(b.relations,'id',30000), vs=table(b.evidence,'id',50000);
  for(const f of fs.values()){fields(f,['path','hash','bytes']);requireValue(safePath(f.path)&&sha.test(f.hash)&&num(f.bytes)&&f.bytes<=1048576,'manifest');}
  for(const e of vs.values()) {
    fields(e,['id','path','hash','snapshotId','start','end','line','column','endLine','rule']);
    const f=fs.get(e.path);
    requireValue(f && e.hash===f.hash && e.snapshotId===b.snapshotId && num(e.start)&&num(e.end)&&e.start<=e.end&&e.end<=f.bytes && nat(e.line)&&nat(e.column)&&nat(e.endLine)&&e.endLine>=e.line&&str(e.rule),'evidence location');
  }
  const validRefs=refs=>Array.isArray(refs)&&refs.length>0&&refs.every(id=>vs.has(id));
  for(const e of es.values()) {
    fields(e,['id','kind','label','path','semantic','provenance','evidenceRefs']);
    requireValue(kinds.includes(e.kind)&&str(e.label)&&str(e.semantic)&&fs.has(e.path)&&e.provenance==='static'&&validRefs(e.evidenceRefs)&&vs.get(e.evidenceRefs[0]).path===e.path,'entity');
  }
  for(const r of rs.values()) {
    fields(r,['id','source','target','kind','typeOnly','provenance','reason','limitations','resolution','evidenceRefs']);
    requireValue(!es.has(r.id)&&es.has(r.source)&&es.has(r.target)&&links.includes(r.kind)&&validRefs(r.evidenceRefs)&&typeof r.typeOnly==='boolean'&&str(r.reason)&&str(r.limitations),'relation');
    requireValue(r.kind==='may_target_endpoint'?r.provenance==='inferred'&&r.reason&&r.limitations&&['partial','ambiguous'].includes(r.resolution):r.provenance==='static'&&r.resolution==='resolved','relation provenance');
  }
  table(b.unresolvedReferences,'id',50000);
  for(const u of b.unresolvedReferences) {
    fields(u,['id','source','evidence','kind','spec','reason']);
    requireValue(es.has(u.source)&&vs.has(u.evidence)&&[u.kind,u.spec,u.reason].every(str),'unknown reference');
  }
  requireValue(Array.isArray(b.diagnostics)&&b.diagnostics.every(d=>{fields(d,['path','code','message','severity']);return safePath(d.path)&&str(d.code)&&str(d.message)&&['error','warning','info'].includes(d.severity)}),'diagnostic');
  fields(b.coverage,['selected','parsed','errors','skipped']);
  requireValue(['selected','parsed','errors','skipped'].every(k=>num(b.coverage[k]))&&b.coverage.parsed+b.coverage.errors===b.coverage.selected,'coverage');
  validateAuthored(b,b.stories,b.overlays,b.sourceRevision);
  let excerptBytes=0;
  table(b.sourceExcerpts,'evidence',2000);
  for(const x of b.sourceExcerpts) {
    fields(x,['evidence','path','fileHash','snapshotId','start','end','line','text','excerptHash']);
    const v=vs.get(x.evidence);
    requireValue(v&&x.path===v.path&&x.fileHash===v.hash&&x.snapshotId===b.snapshotId&&str(x.text)&&num(x.start)&&num(x.end)&&nat(x.line)&&x.line<=v.line&&x.start<=v.start&&x.end>=v.start&&x.end<=fs.get(x.path).bytes&&x.end-x.start===x.text.length,'excerpt reference');
    excerptBytes+=new TextEncoder().encode(x.text).length;
    requireValue(excerptBytes<=5*1024*1024 && await digest(x.text)===x.excerptHash,'excerpt quota or digest');
  }
  b.reportOrigin=origin;
  return b;
}
/** @param {import('./model.ts').Report} b @param {Record<string,string>} sources */
export async function makeExcerpts(b,sources) {
  const result=[], cache=new Map();let bytes=0;
  for(const v of b.evidence) {
    const src=sources[v.path];
    if(typeof src!=='string') continue;
    const lineStart=src.lastIndexOf('\n',Math.max(-1,v.start-1))+1;
    const start=Math.max(lineStart,v.start-120), end=Math.min(src.length,Math.max(v.start+100,Math.min(v.end+120,v.start+1400)));
    const text=src.slice(start,end);
    bytes+=new TextEncoder().encode(text).length;
    if(result.length===2000 || bytes>5*1024*1024) break;
    if(!cache.has(text)) cache.set(text,await digest(text));
    result.push({evidence:v.id,path:v.path,fileHash:v.hash,snapshotId:b.snapshotId,start,end,line:v.line,text,excerptHash:cache.get(text)});
  }
  return result;
}
/** @param {import('./model.ts').Report} b @param {boolean} include */
export function exportReport(b,include=false) {
  return {...b,reportOrigin:'imported-unverified',sourceExcerpts:include?b.sourceExcerpts:[]};
}
function literal(s){return String(s).replace(/[\\`*_{}\[\]()<>#!|~&]/g,c=>'&#'+c.charCodeAt(0)+';').replace(/\r?\n/g,' ');}
/** @param {import('./model.ts').Report} b @param {boolean} include */
export function markdown(b,include=false,tr=(text)=>text) {
  const vs=new Map(b.evidence.map(x=>[x.id,x])), xs=new Map(b.sourceExcerpts.map(x=>[x.evidence,x]));
  const lines=['# '+literal(b.title),'',tr('Snapshot')+' `'+ b.snapshotId+'`','',b.coverage.parsed +tr(' files parsed · ')+ b.entities.length+tr(' entities · ')+b.relations.length+tr(' relations · ')+b.unresolvedReferences.length+tr(' unresolved references.'),''];
  if(b.sourceRevision)lines.push(tr('Author-supplied Git commit ')+ literal(b.sourceRevision.commitSha),'');
  const labels=new Map(b.entities.map(e=>[e.id,e.label]));
  lines.push(tr('## Source relationships'),'');
  for(const r of b.relations){
    const v=vs.get(r.evidenceRefs[0]);
    if(!v)throw Error('Missing relation evidence');
    const origin=r.provenance==='static'?'From source':'Inferred';
    lines.push('- '+tr(origin)+' · '+literal(labels.get(r.source))+' → '+literal(labels.get(r.target))+' · '+literal(tr(r.kind.replaceAll('_',' ')))+(r.typeOnly?tr(' (type only)'):'')+' · '+literal(v.path)+' L'+v.line);
    if(r.limitations)lines.push('  '+literal(tr(r.limitations)));
  }
  if(b.overlays.length){
    lines.push('',tr('## Author annotations'),'');
    for(const o of b.overlays)lines.push('- '+literal(o.label||labels.get(o.target)||o.target)+' · '+literal(o.note)+(o.group?' · '+literal(o.group):''));
  }
  lines.push('',tr('## Walkthroughs'),'');
  if(!b.stories.length)lines.push(tr('No walkthroughs saved for this snapshot.'),'');
  for(const s of b.stories) {
    lines.push('### '+literal(s.title),'',literal(s.goal)+tr(' (Author supplied)'),'');
    for(const [i,step] of s.steps.entries()){
      const v=vs.get(step.evidence);
      if(!v)throw Error('Missing step evidence');
      lines.push((i+1)+'. '+literal(step.title)+' — '+literal(step.note)+' ('+literal(v.path)+', L'+v.line+', '+literal(v.rule)+')');
      if(step.example) lines.push(tr('   Illustrative data — ')+ literal(step.example));
      const excerpt=xs.get(v.id);
      if(include&&excerpt) lines.push('',...excerpt.text.split('\n').map(l=>'        '+l),'');
    }
    lines.push('');
  }
  lines.push(tr('## Static analysis limits'),'',tr('Inferred HTTP matches require service review. Walkthrough order is author supplied. External reports have not been re-analyzed.'));
  return lines.join('\n')+'\n';
}
