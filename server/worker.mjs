import {parentPort,workerData} from 'node:worker_threads';
import {importZip} from '../core/archive.mjs';
import {analyze} from '../core/analyzer.mjs';
import {parseBundle} from '../core/portable.mjs';
function progress(stage,done,total){parentPort.postMessage({type:'progress',stage,done,total});}
try {
  progress('validating',0,1);
  const archive=importZip(workerData.bytes,undefined,progress);
  const result=analyze(archive,workerData.title,progress);
  await parseBundle(JSON.stringify(result.report),'local-analysis');
  parentPort.postMessage({type:'ready',result});
} catch(err){parentPort.postMessage({type:'failed',message:err.message.slice(0,250)});}
