import os from 'node:os';
import {performance} from 'node:perf_hooks';
import {zip} from './fixture-lib.mjs';
import {importZip} from '../core/archive.mjs';
import {analyze} from '../core/analyzer.mjs';
import {parseBundle} from '../core/portable.mjs';
const runs=5;
console.log([os.type(),os.release(),os.arch(),os.cpus()[0].model,(os.totalmem()/2**30).toFixed(1)+' GiB',process.version].join(' · '));
for(const n of [30,300]){
  const rows=Array.from({length:n},(_,i)=>['bench/unit'+i+'.ts',[
    i?'import {run'+(i-1)+'} from "./unit'+(i-1)+'";':'// First unit',
    'export function run'+i+'(value: number) {',
    ...Array.from({length:96},(_,k)=>'  value += '+(k+1)+';'),
    i?'  return run'+(i-1)+'(value);':'  return value;',
    '}'
  ].join('\n')]);
  const bytes=zip(rows),times=[];
  for(let i=0;i<runs;i++){
    const start=performance.now();
    const {report}=analyze(importZip(bytes),'Benchmark');
    await parseBundle(JSON.stringify(report),'local-analysis');
    times.push(Math.round(performance.now()-start));
  }
  const sorted=[...times].sort((a,b)=>a-b);
  console.log(JSON.stringify({files:n,lines:n*100,zipBytes:bytes.length,ms:times,medianMs:sorted[2],p95NearestRankMs:sorted[4]}));
}
