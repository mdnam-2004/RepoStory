import {bundleLimit} from './shared/portable.mjs';
export const local=document.documentElement.dataset.mode==='local';
let token;
export async function api(path,method='GET',body) {
  if(!local)throw Error('Start the local app to analyze ZIP files.');
  if(!token){const res=await fetch('./api/session',{headers:{'x-repostory-client':'workspace'}});if(!res.ok)throw Error('Local session unavailable');token=(await res.json()).token;}
  const isZip=body instanceof Blob;
  const res=await fetch('./api/'+path,{method,headers:{'x-repostory-token':token,...(body?{'Content-Type':isZip?'application/zip':'application/json'}:{})},body:body===undefined?undefined:isZip?body:JSON.stringify(body)});
  const val=await res.json();if(!res.ok)throw Error(val.error||'Local request failed');return val;
}
export async function validated(bytes,origin){
  if(bytes.byteLength>bundleLimit)throw Error('Report exceeds 10 MiB');
  return new Promise((ok,fail)=>{
    const w=new Worker(new URL('./report-worker.mjs',import.meta.url),{type:'module'});
    const stop=setTimeout(()=>{w.terminate();fail(Error('Report validation timed out'));},30000);
    w.onmessage=({data})=>{clearTimeout(stop);w.terminate();data.error?fail(Error(data.error)):ok(data.report);};
    w.onerror=()=>{clearTimeout(stop);w.terminate();fail(Error('Report worker unavailable'));};w.postMessage({bytes,origin},[bytes]);
  });
}
export async function sample(name){
  const res=await fetch('./samples/'+name+'.json');
  if(!res.ok)throw Error('Sample missing. Run npm run demo.');
  return {report:await validated(await res.arrayBuffer(),'reviewed-demo'),sources:await (await fetch('./samples/'+name+'.sources.json')).json(),sample:name,revision:0};
}
export async function localSnapshot(p,aid){
  const base='projects/'+p.id+'/snapshots/'+aid;
  const raw=await api(base);
  return {...raw,sources:await api(base+'/sources'),project:p};
}
