/** @template T @param {T[]} before @param {T[]} after @param {keyof T} key @param {(x:T)=>string} payload */
function delta(before,after,key,payload) {
  const a=new Map(before.map(x=>[x[key],x])), b=new Map(after.map(x=>[x[key],x]));
  return [...new Set([...a.keys(),...b.keys()])].sort().flatMap(id=>{
    const left=a.get(id),right=b.get(id);
    const kind=!left?'added':!right?'removed':payload(left)!==payload(right)?'modified':null;
    return kind?[{id,kind,before:left,after:right}]:[];
  });
}
/** @param {import('./model.ts').Report} a @param {import('./model.ts').Report} b */
export function compare(a,b) {
  const files=delta(a.files,b.files,'path',x=>x.hash);
  const entities=delta(a.entities,b.entities,'id',x=>x.semantic);
  const relations=delta(a.relations,b.relations,'id',x=>[x.provenance,x.resolution,x.evidenceRefs.length].join('|'));
  const changed=new Set(entities.map(x=>x.id)), related=[], seen=new Set();
  for(const r of [...a.relations,...b.relations]) {
    if(r.typeOnly || r.provenance==='inferred' || ['declares','exports'].includes(r.kind)) continue;
    for(const [from,to] of [[r.source,r.target],[r.target,r.source]]) {
      const key=JSON.stringify([to,r.id]);
      if(changed.has(from)&&!changed.has(to)&&!seen.has(key)){seen.add(key);related.push({id:to,via:r.id,from,kind:r.kind});}
    }
  }
  const newObjects=new Set([...b.entities,...b.relations].map(x=>x.id));
  const hashes=new Map(b.files.map(f=>[f.path,f.hash])), oldRefs=new Map(a.evidence.map(v=>[v.id,v]));
  const changedTargets=new Set([...entities,...relations].map(x=>x.id));
  const stories=a.stories.map(s=>{
    const missing=s.steps.some(st=>!newObjects.has(st.target));
    const stale=s.steps.some(st=>{const v=oldRefs.get(st.evidence);return changedTargets.has(st.target)||!v||hashes.get(v.path)!==v.hash;});
    return {id:s.id,title:s.title,status:missing?'missing_reference':stale?'needs_review':'current'};
  });
  return {files,entities,relations,related,stories};
}
// Align nearby lines, limiting lookahead and memory on large source files.
/** @param {string} left @param {string} right */
export function lineDiff(left,right) {
  const a=left.split(/\r?\n/), b=right.split(/\r?\n/), rows=[];
  let i=0,j=0;
  while(i<a.length||j<b.length){
    if(i<a.length&&j<b.length&&a[i]===b[j]){rows.push([i+1,a[i++],j+1,b[j++],'same']);continue;}
    let ai=-1,bj=-1;
    for(let k=1;k<=30&&(i+k<a.length||j+k<b.length);k++){
      if(j<b.length && a[i+k]===b[j]){ai=i+k;break;}
      if(i<a.length && b[j+k]===a[i]){bj=j+k;break;}
    }
    if(ai>=0){while(i<ai)rows.push([i+1,a[i++],null,'','removed']);}
    else if(bj>=0){while(j<bj)rows.push([null,'',j+1,b[j++],'added']);}
    else {const l=i<a.length?i++:-1,r=j<b.length?j++:-1;rows.push([l<0?null:l+1,a[l]??'',r<0?null:r+1,b[r]??'','modified']);}
  }
  return rows;
}
