import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fixture,zip,root} from '../scripts/fixture-lib.mjs';
import {importZip,limits,hash} from '../core/archive.mjs';
import {analyze} from '../core/analyzer.mjs';
import {compare,lineDiff} from '../core/compare.mjs';
import {parseBundle,makeExcerpts,exportReport,markdown,bundleLimit} from '../core/portable.mjs';
import {attachStories} from '../scripts/demo.mjs';
const custom=rows=>analyze(importZip(zip(rows)));
const named=name=>analyze(importZip(fixture(name)),name);
const expected=JSON.parse(fs.readFileSync(path.join(root,'fixtures/expected.json'),'utf8'));
function edges(b,kind){const names=new Map(b.entities.map(e=>[e.id,e.label]));return b.relations.filter(r=>r.kind===kind).map(r=>[names.get(r.source),names.get(r.target)]);}
for(const key of ['temperature','todo'])test(key+' has independently specified route and symbol targets',()=>{
  const {report:b,sources}=named(key);
  for(const pair of expected[key].calls)assert.ok(edges(b,'calls_static').some(p=>p.join('|')===pair.join('|')),pair.join(' → '));
  assert.deepEqual(b.entities.filter(e=>e.kind==='http_endpoint').map(e=>e.label).sort(),expected[key].routes);
  const byId=new Map(b.evidence.map(x=>[x.id,x]));
  for(const item of [...b.entities,...b.relations])for(const ref of item.evidenceRefs){
    const v=byId.get(ref),src=sources[v.path];assert.equal(v.snapshotId,b.snapshotId);assert.equal(hash(src),v.hash);
    assert.ok(v.start>=0&&v.end<=src.length&&v.start<=v.end);assert.equal(src.slice(0,v.start).split('\n').length,v.line);
  }
  if(key==='temperature'){
    assert.deepEqual(edges(b,'renders_jsx'),[expected[key].jsx]);assert.deepEqual(edges(b,'binds_event').map(p=>p[1]).sort(),expected[key].bindings);
    const matches=b.relations.filter(r=>r.kind==='may_target_endpoint');assert.equal(matches.length,2);assert.ok(matches.every(r=>r.provenance==='inferred'&&r.limitations));
  }
});
test('deterministic content and analysis identity',()=>assert.deepEqual(named('todo'),named('todo')));
test('lexical binding, duplicate callsites and isolated aliases',()=>{
  const rows=[];
  for(const layer of ['client','server'])rows.push([layer+'/tsconfig.json','{"compilerOptions":{"baseUrl":".","paths":{"@/*":["src/*"]}}}'],[layer+'/src/util.ts','export function read() { return 1; }'],[layer+'/entry.ts',"import {read} from '@/util'; export function use() {read();read();}"]);
  rows.push(['client/local.ts','export function outer(){ function read(){return 2;} return read();}']);
  const {report:b}=custom(rows),items=new Map(b.entities.map(e=>[e.id,e]));
  const calls=b.relations.filter(r=>r.kind==='calls_static');
  assert.equal(calls.length,3);
  for(const c of calls){
    const a=items.get(c.source),z=items.get(c.target);assert.equal(a.path.split('/')[0],z.path.split('/')[0]);assert.equal(c.evidenceRefs.length,a.label==='use'?2:1);
    if(a.label==='outer')assert.equal(z.path,'client/local.ts');
  }
});
test('type-only, cycle and re-export remain distinct',()=>{
  const {report:b}=custom([['a.ts',"import type {T} from './b'; export function a(x:T){return x;}"],['b.ts',"import {a} from './a'; export interface T {x:number}; export {a};"],['index.ts',"export {a} from './b';"]]);
  assert.ok(b.relations.some(r=>r.kind==='imports'&&r.source==='file:a.ts'&&r.target==='file:b.ts'&&r.typeOnly));
  assert.ok(b.relations.some(r=>r.kind==='imports'&&r.source==='file:b.ts'&&!r.typeOnly));assert.equal(edges(b,'reexports').length,1);
});
test('dynamic URLs, shadowed fetch and fake router do not become framework facts',()=>{
  const {report:b}=custom([['a.ts',"import express from 'express'; const app=express(); const url='/tasks'; app.get(url,fn); fetch(url); fetch('https://example.org/tasks'); app.get('/tasks',fn); function fn(){}; function run(fetch){fetch('/shadow');} const fake={get(){}}; fake.get('/oops',fn);"]]);
  assert.equal(b.entities.filter(e=>e.kind==='http_endpoint').length,1);assert.deepEqual(b.entities.filter(e=>e.kind==='http_request').map(e=>e.label),['GET https://example.org/tasks']);
  assert.equal(edges(b,'may_target_endpoint').length,0);assert.ok(b.unresolvedReferences.some(u=>u.kind==='route'));assert.ok(b.unresolvedReferences.some(u=>u.kind==='request'));
});
test('unsupported parse isolates the file and keeps useful facts',()=>{
  const {report:b}=custom([['ok.ts','export function fine(){return 1}'],['bad.ts','export function (']]);
  assert.equal(b.coverage.errors,1);assert.equal(b.coverage.parsed,1);assert.equal(b.diagnostics[0].code,'PARSE_ERROR');assert.ok(b.entities.some(e=>e.label==='fine'));
});
test('source is data, config paths cannot read from host',()=>{
  assert.equal(globalThis.__repoStoryFixtureExecuted,undefined);
  const {report:b}=custom([['package.json',JSON.stringify({scripts:{install:'exit 1'}})],['vite.config.ts',"globalThis.__repoStoryFixtureExecuted=true; throw Error('untrusted module');"],['tsconfig.json','{"extends":"../../config","compilerOptions":{"baseUrl":"../../outside"}}'],['a.ts',"import x from '../../outside'; x();"],['.env','SECRET=x']]);
  assert.equal(globalThis.__repoStoryFixtureExecuted,undefined);assert.ok(b.diagnostics.some(d=>d.code==='CONFIG_SUBSET'));assert.ok(b.unresolvedReferences.some(u=>u.kind==='module'));assert.ok(!b.files.some(f=>f.path==='.env'));
});
test('comment and line-ending edits change bytes without logical graph churn',()=>{
  const a=named('temperature').report,b=named('temperature-comment').report;attachStories(a);
  const c=compare(a,b);assert.equal(c.files.length,1);assert.deepEqual(c.entities,[]);assert.deepEqual(c.relations,[]);
  const v=b.evidence.find(e=>e.rule==='function'&&e.path.endsWith('evaluateAlert.ts'));assert.equal(v.line,2);
  const q='// Tiếng Việt 🌡\nexport function f(){return 4;}\n';
  const lf=custom([['code.ts',q]]),crlf=custom([['code.ts',q.replaceAll('\n','\r\n')]]);
  const ev=crlf.report.evidence.find(e=>e.rule==='named-declaration');assert.equal(crlf.sources['code.ts'].slice(ev.start,ev.end),'f');assert.deepEqual(compare(lf.report,crlf.report).entities,[]);
});
test('threshold and validation modify two symbols and flag old stories',()=>{
  const a=named('temperature').report,b=named('temperature-after').report;attachStories(a);const d=compare(a,b);
  assert.deepEqual(d.entities.map(x=>x.after.label).sort(),['evaluateAlert','validateReading']);assert.equal(d.files.length,2);assert.equal(d.relations.length,0);
  assert.ok(d.related.some(x=>x.id.endsWith('postReading')));assert.ok(d.stories.some(x=>x.status==='needs_review'));assert.equal(d.stories[0].status,'current');
  assert.ok(lineDiff('a\nb','a\nx\nb').some(x=>x[4]==='added'));
});
test('added, removed and changed relation multiplicity',()=>{
  const a=custom([['a.ts','function f(){} function g(){f();} function z(){}']]).report;
  const b=custom([['a.ts','function f(){} function g(){f();f();} function n(){g();}']]).report;
  const d=compare(a,b);assert.ok(d.relations.some(x=>x.kind==='modified'&&x.after.kind==='calls_static'));assert.ok(d.entities.some(x=>x.kind==='added'));assert.ok(d.entities.some(x=>x.kind==='removed'));
});
test('archive rejects path, links, collision, nested file/directory and quota violations',()=>{
  for(const rows of [[['../sample.ts','x']],[['C:/sample.ts','x']],[['/outside','x']],[['x.ts','',0xa1ff]],[['a.ts',''],['A.ts','']],[['p',''],['p/x.ts','']]])assert.throws(()=>importZip(zip(rows)));
  const z=zip([['a.ts','x'.repeat(1200)]]);assert.throws(()=>importZip(z,{...limits,expanded:100}));assert.throws(()=>importZip(z,{...limits,file:90}));
  assert.throws(()=>importZip(z,{...limits,entries:0}));assert.throws(()=>importZip(z,{...limits,sources:0}));assert.throws(()=>importZip(z,{...limits,compressed:10}));
  const archive=importZip(zip([['binary.ts',Buffer.from([0xff])],['deps.zip','stub']]));assert.equal(archive.entries.length,0);assert.equal(archive.warnings.length,2);
});
test('report round-trip preserves authored and static references; excerpts opt in',async()=>{
  const {report:b,sources}=named('temperature');attachStories(b);
  b.sourceRevision={commitSha:'a'.repeat(40),provenance:'authored'};
  b.sourceExcerpts=await makeExcerpts(b,sources);b.overlays=[{target:b.entities[0].id,label:'My label',group:'Notes',note:'Hand written',revision:1,provenance:'authored'}];
  const portable=await parseBundle(JSON.stringify(exportReport(b,true)));assert.deepEqual(portable.sourceRevision,b.sourceRevision);assert.deepEqual(portable.stories,b.stories);assert.deepEqual(portable.relations,b.relations);assert.equal(portable.reportOrigin,'imported-unverified');
  assert.deepEqual(exportReport(b).sourceExcerpts,[]);assert.ok(markdown(b,true).includes('Illustrative data'));assert.ok(!markdown(b).includes("return celsius > 70;"));
});
test('external reports reject unknown IDs, observed claims, bad hashes, quota, depth and extra fields',async()=>{
  const {report:b,sources}=named('todo');b.sourceExcerpts=await makeExcerpts(b,sources);
  for(const edit of [x=>x.relations[0].target='missing',x=>x.entities[0].provenance='observed',x=>x.sourceExcerpts[0].text+='x',x=>x.sourceExcerpts[0].excerptHash='0'.repeat(64),x=>x.evidence[0].snapshotId='wrong',x=>x.entities.push(x.entities[0]),x=>x.schemaVersion='2.0',x=>x.title='x'.repeat(100001),x=>x.trace={run:true},x=>x.sourceRevision={commitSha:'invalid',provenance:'static'},x=>{let t=x;for(let i=0;i<42;i++)t=t.child={};}]){const d=structuredClone(b);edit(d);await assert.rejects(parseBundle(JSON.stringify(d)));}
  await assert.rejects(parseBundle(new Uint8Array(bundleLimit+1)));b.reportOrigin='verified';assert.equal((await parseBundle(JSON.stringify(b))).reportOrigin,'imported-unverified');
});

test('only module-level exported declarations produce export edges',()=>{
  const {report:b}=custom([['demo.ts','export function outer(){ function inner(){return 1;} return inner(); }']]);
  assert.deepEqual(edges(b,'exports'),[['demo.ts','outer']]);
});
test('JSONC paths inherit within the archive; outside alias remains unresolved',()=>{
  const {report:b}=custom([['tsconfig.base.json','{/* scoped base */"compilerOptions":{"baseUrl":".","paths":{"@m/*":["lib/*"],"@out/*":["../../outside/*"]}}}'],['client/tsconfig.json','{"extends":"../tsconfig.base.json"}'],['lib/math.ts','export function sum(){return 2;}'],['client/index.ts',"import {sum} from '@m/math'; import nope from '@out/ghost'; export function result(){return sum();}"]]);
  assert.deepEqual(edges(b,'calls_static'),[['result','sum']]);assert.ok(b.unresolvedReferences.some(x=>x.spec==='@out/ghost'&&x.kind==='module'));assert.ok(!b.entities.some(x=>x.label==='@out/ghost'));
});
test('multiple services matching one request remain ambiguous candidates',()=>{
  const {report:b}=custom([['a.ts',"import express from 'express'; const a=express();const b=express();function run(){} a.get('/x',run);b.get('/x',run);fetch('/x');"]]);
  const matches=b.relations.filter(r=>r.kind==='may_target_endpoint');assert.equal(matches.length,2);assert.ok(matches.every(r=>r.provenance==='inferred'&&r.resolution==='ambiguous'));
});
test('folder spelling, source count and per-table limits',async()=>{
  assert.throws(()=>importZip(zip([['Src/a.ts',''],['src/b.ts','']])));
  const {report:b}=named('todo');
  for(const [key,n] of [['entities',10001],['relations',30001],['evidence',50001],['sourceExcerpts',2001]]){
    const copy={...b,[key]:Array(n).fill(null)};await assert.rejects(parseBundle(JSON.stringify(copy)));
  }
});
