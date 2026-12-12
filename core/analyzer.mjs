import ts from 'typescript';
import { hash, codeFile } from './archive.mjs';
import { compilerScopes } from './virtual.mjs';

const version = 'ts6-adapter.1';
const walk = (n,fn) => { fn(n); ts.forEachChild(n, child => { walk(child,fn); }); };
const pathOf = n => n.getSourceFile().fileName.slice(6);
const siteKey = n => pathOf(n)+'@'+n.getStart();
const textLiteral = n => n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null;
const methods = new Set(['get','post','put','patch','delete']);
function declaration(n) {
  if (!n.name || !ts.isIdentifier(n.name)) return;
  if (ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) return 'function';
  if (ts.isVariableDeclaration(n)) return n.initializer && (ts.isArrowFunction(n.initializer)||ts.isFunctionExpression(n.initializer)) ? 'function' : 'variable';
  if (ts.isClassDeclaration(n)) return 'class';
  if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) return 'type';
}
function isComponent(n) {
  let jsx = false;
  function scan(v) {
    if (v!==n && (ts.isFunctionDeclaration(v) || ts.isClassDeclaration(v))) return;
    if (ts.isJsxElement(v)||ts.isJsxSelfClosingElement(v)||ts.isJsxFragment(v)) jsx=true;
    else ts.forEachChild(v,scan);
  }
  scan(n); return jsx;
}
function syntaxDigest(n) {
  const tokens=[];
  function visit(v) {
    const kids=v.getChildren();
    if (!kids.length) { if (!ts.isJSDoc(v) && v.kind!==ts.SyntaxKind.EndOfFileToken) tokens.push([v.kind,v.getText()]); }
    else if (!ts.isJSDoc(v)) kids.forEach(visit);
  }
  visit(n); return hash(JSON.stringify(tokens));
}
function importOrigin(checker,n) {
  if (!n) return;
  const decl=checker.getSymbolAtLocation(n)?.declarations?.[0];
  if (!decl) return;
  let imp=decl;
  while (imp && !ts.isImportDeclaration(imp)) imp=imp.parent;
  if (imp && ts.isStringLiteral(imp.moduleSpecifier) && !imp.importClause?.isTypeOnly && !decl.isTypeOnly)
    return [imp.moduleSpecifier.text,ts.isImportSpecifier(decl)?(decl.propertyName||decl.name).text:ts.isNamespaceImport(decl)?'namespace':'default'];
}
export function analyze(archive,title='Untitled project',progress=()=>{}) {
  const {entries,warnings}=archive, manifest=entries.map(({path,hash,bytes})=>({path,hash,bytes}));
  const snapshotId=hash(JSON.stringify(manifest)), analysisId=hash(snapshotId+version+ts.version+'1.0');
  const files=new Map(entries.map(f=>[f.path,f])), entities=new Map(), relations=new Map(), evidence=new Map();
  const unresolvedReferences=[], diagnostics=[], nodeIds=new Map(), instances=new Map(), mounts=new Map(), routes=[], requests=[];
  const counters=new Map(), valid=[];
  const diagnostic=(path,code,message,severity='warning')=>diagnostics.push({path,code,message,severity});
  warnings.forEach(w=>diagnostic(w.path,'SKIPPED',w.message,'info'));
  function ev(n,rule) {
    const sf=n.getSourceFile(), path=pathOf(n), start=n.getStart(sf), end=n.end;
    const p=sf.getLineAndCharacterOfPosition(start), last=sf.getLineAndCharacterOfPosition(Math.max(start,end-1));
    const id='v'+hash(JSON.stringify([path,start,end,rule])).slice(0,22);
    if (!evidence.has(id)) evidence.set(id,{id,snapshotId,path,hash:files.get(path).hash,start,end,line:p.line+1,column:p.character+1,endLine:last.line+1,rule});
    return id;
  }
  function entity(id,kind,label,n,semantic=label) {
    if(!entities.has(id)) entities.set(id,{id,kind,label,path:pathOf(n),semantic,provenance:'static',evidenceRefs:[ev(n,kind)]});
    return id;
  }
  function edge(source,target,kind,refs,typeOnly=false,reason='',limitations='') {
    if (!entities.has(source)||!entities.has(target)) return;
    const id='r'+hash(JSON.stringify([source,target,kind,typeOnly])).slice(0,24);
    if(!relations.has(id)) relations.set(id,{id,source,target,kind,typeOnly,provenance:reason?'inferred':'static',reason,limitations,resolution:reason?'partial':'resolved',evidenceRefs:[]});
    const arr=relations.get(id).evidenceRefs;
    for(const ref of refs) if(!arr.includes(ref)) arr.push(ref);
    return id;
  }
  function unknown(owner,n,kind,spec,why) {
    const ref=ev(n,kind);
    unresolvedReferences.push({id:'u'+ref.slice(1),source:owner,evidence:ref,kind,spec:String(spec).slice(0,180),reason:why});
  }
  function nearest(n) {
    for(let v=n;v && !ts.isSourceFile(v);v=v.parent) if(declaration(v) && nodeIds.has(siteKey(v))) return nodeIds.get(siteKey(v));
    return 'file:'+pathOf(n);
  }
  function callOwner(n) {
    for(let v=n.parent;v && !ts.isSourceFile(v);v=v.parent) if(declaration(v)==='function' && nodeIds.has(siteKey(v))) return nodeIds.get(siteKey(v));
    return nearest(n);
  }
  function target(checker,n) {
    if(!n) return;
    let sym=checker.getSymbolAtLocation(n);
    if(sym && sym.flags & ts.SymbolFlags.Alias) sym=checker.getAliasedSymbol(sym);
    const ids=new Set(sym?.declarations?.map(d=>nodeIds.get(siteKey(d))).filter(Boolean));
    return ids.size===1?[...ids][0]:undefined;
  }
  function distinct(base) {
    const k=(counters.get(base)||0)+1; counters.set(base,k);
    return k===1?base:base+'#'+k;
  }
  const groups=compilerScopes(entries,diagnostic), total=entries.filter(f=>codeFile(f.path)).length;
  let parsed=0, errors=0;
  for(const g of groups) for(const path of g.owned) {
    const sf=g.program.getSourceFile('/repo/'+path), issues=g.program.getSyntacticDiagnostics(sf);
    progress('parsing',++parsed,total);
    if(issues.length) {errors++;diagnostic(path,'PARSE_ERROR',ts.flattenDiagnosticMessageText(issues[0].messageText,' '),'error');continue;}
    valid.push({g,sf});
    const file=entity('file:'+path,'file',path.split('/').at(-1),sf.statements[0]||sf);
    walk(sf,n=>{
      let kind=declaration(n);
      if(!kind) return;
      if(kind==='function' && /^[A-Z]/.test(n.name.text) && isComponent(n)) kind='component';
      const parent=nearest(n.parent);
      const id=distinct(parent+'/'+kind+':'+n.name.text);
      nodeIds.set(siteKey(n),entity(id,kind,n.name.text,n,syntaxDigest(n)));
      edge(parent,id,'declares',[ev(n.name,'named-declaration')]);
      const statement=ts.isVariableDeclaration(n) && ts.isVariableDeclarationList(n.parent)?n.parent.parent:n;
      if(statement.parent===sf && statement.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword))
        edge(file,id,'exports',[ev(n.name,'export-declaration')],kind==='type');
    });
  }
  for(const {g,sf} of valid) walk(sf,n=>{
    if(!ts.isVariableDeclaration(n)||!(n.parent.flags & ts.NodeFlags.Const)||!n.initializer||!ts.isCallExpression(n.initializer)) return;
    const expr=n.initializer.expression;
    const origin=importOrigin(g.checker,ts.isPropertyAccessExpression(expr)?expr.expression:expr);
    if(origin?.[0]!=='express') return;
    const factory=ts.isPropertyAccessExpression(expr)?(['default','namespace'].includes(origin[1])?expr.name.text:''):origin[1];
    if(['default','Router'].includes(factory)) instances.set(nodeIds.get(siteKey(n)),factory);
  });
  let done=0;
  for(const {g,sf} of valid) {
    const {checker}=g;
    walk(sf,n=>{
      if(ts.isImportDeclaration(n) || (ts.isExportDeclaration(n)&&n.moduleSpecifier)) {
        const src='file:'+pathOf(n), spec=textLiteral(n.moduleSpecifier);
        if(spec===null) return;
        const p=g.resolve(spec,sf.fileName);
        let dst=p?'file:'+p.slice(6):undefined;
        if(!p && !g.alias(spec,sf.fileName) && !spec.startsWith('.') && /^(?:@[\w.-]+\/)?[\w-]+(?:[./-][\w.-]+)*$/.test(spec)) {
          dst=entity('dep:'+spec,'external_dependency',spec,n.moduleSpecifier);
          unknown(src,n.moduleSpecifier,'external_module',spec,'Package import is present. Its implementation is unavailable.');
        }
        if(!dst || !entities.has(dst)) return unknown(src,n,'module',spec,'Module unavailable in the imported snapshot.');
        const exp=ts.isExportDeclaration(n), clause=exp?n:n.importClause;
        const bindings=exp?n.exportClause:clause?.namedBindings;
        const items=bindings?.elements;
        const flags=new Set(items?.length ? items.map(x=>!!(clause.isTypeOnly || x.isTypeOnly)):[!!clause?.isTypeOnly]);
        if(!exp && clause?.name) flags.add(!!clause.isTypeOnly);
        for(const flag of flags) edge(src,dst,exp?'reexports':'imports',[ev(n,exp?'esm-reexport':'esm-import')],flag);
        return;
      }
      if(ts.isExportDeclaration(n) && n.exportClause && ts.isNamedExports(n.exportClause)) {
        for(const item of n.exportClause.elements) {
          const dst=target(checker,item.propertyName||item.name);
          if(dst) edge('file:'+pathOf(n),dst,'exports',[ev(item,'named-export')],!!(n.isTypeOnly||item.isTypeOnly));
        }
      }
      if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)) {
        const tag=n.tagName;
        if(ts.isIdentifier(tag) && /^[A-Z]/.test(tag.text)) {
          const dst=target(checker,tag);
          if(dst) edge(nearest(n),dst,'renders_jsx',[ev(tag,'jsx-reference')]);
          else unknown(nearest(n),tag,'jsx',tag.text,'Component binding unavailable.');
        }
        if(!ts.isIdentifier(tag)) unknown(nearest(n),tag,'jsx','component expression','Qualified or computed JSX expression requires review.');
        for(const a of n.attributes.properties) if(ts.isJsxAttribute(a) && /^on[A-Z]/.test(a.name.getText()) && a.initializer && ts.isJsxExpression(a.initializer)) {
          const dst=target(checker,a.initializer.expression);
          if(dst) edge(nearest(n),dst,'binds_event',[ev(a,'jsx-event-binding')]);
          else unknown(nearest(n),a,'event',a.name.getText(),'Event expression requires review.');
        }
      }
      if(!ts.isCallExpression(n)) return;
      const expr=n.expression, owner=callOwner(n), args=n.arguments;
      const field=ts.isPropertyAccessExpression(expr)?expr.name.text:null;
      const receiver=field?target(checker,expr.expression):undefined;
      if(receiver && instances.has(receiver) && (methods.has(field)||field==='use')) {
        const path=textLiteral(args[0]);
        if(path===null || !path.startsWith('/')) return unknown(owner,n,'route',field,'Dynamic path or middleware registration.');
        if(field==='use') {
          const router=target(checker,args[1]);
          if(instances.get(receiver)==='default' && instances.get(router)==='Router') {
            if(!mounts.has(router)) mounts.set(router,[]);
            mounts.get(router).push({path,ref:ev(n,'literal-router-mount')});
            edge(receiver,router,'mounts_router',[ev(n,'literal-router-mount')]);
          } else unknown(owner,n,'mount',path,'Only direct application to router mounts are supported.');
        } else routes.push({n,owner:receiver,method:field.toUpperCase(),path,handlers:[...args].slice(1).map(a=>[target(checker,a),a])});
        return;
      }
      if(ts.isIdentifier(expr)&&expr.text==='fetch'&&!checker.getSymbolAtLocation(expr)) {
        const url=textLiteral(args[0]); let method='GET', certain=true;
        if(args[1]) {
          if(!ts.isObjectLiteralExpression(args[1])) certain=false;
          else for(const prop of args[1].properties) {
            if(!ts.isPropertyAssignment(prop)||ts.isComputedPropertyName(prop.name)) {certain=false;continue;}
            if((prop.name.text??'')==='method') method=textLiteral(prop.initializer)?.toUpperCase();
          }
        }
        if(!url || !method || !certain) return unknown(owner,n,'request','fetch','Dynamic URL, method or options.');
        const id=entity(distinct(owner+'/request:'+method+' '+url),'http_request',method+' '+url,n,method+' '+url);
        requests.push({id,method,url,n});edge(owner,id,'requests_literal',[ev(n,'native-fetch-literal')]);return;
      }
      if(ts.isIdentifier(expr)&&expr.text==='require'&&!checker.getSymbolAtLocation(expr)) return unknown(owner,n,'require',textLiteral(args[0])||'dynamic require','CommonJS module resolution is outside the ESM adapter.');
      const dst=ts.isIdentifier(expr)?target(checker,expr):undefined;
      if(dst && ['function','component'].includes(entities.get(dst)?.kind)) edge(owner,dst,'calls_static',[ev(expr,'bound-direct-call')]);
      else unknown(owner,expr,'call',field|| (ts.isIdentifier(expr)?expr.text:'expression'),'External, indirect or unsupported call target.');
    });
    progress('resolving',++done,valid.length);
  }
  progress('building graph',0,routes.length);
  for(const r of routes) {
    const prefixes=instances.get(r.owner)==='default'?[{path:'',ref:null}]:(mounts.get(r.owner)||[{path:'',ref:null}]);
    for(const prefix of prefixes) {
      const path=(prefix.path.replace(/\/$/,'')+r.path).replace(/\/$/,'')||'/';
      const label=r.method+' '+path;
      const id=entity(distinct(r.owner+'/route:'+label),'http_endpoint',label,r.n);
      const refs=[ev(r.n,'express-literal-route'),...(prefix.ref?[prefix.ref]:[])];
      entities.get(id).evidenceRefs=refs;
      edge(r.owner,id,'declares',refs);
      for(const [h,arg] of r.handlers) {
        if(h && ['function','component'].includes(entities.get(h)?.kind)) edge(id,h,'registers_handler',[ev(arg,'express-handler'),...refs]);
        else unknown(id,arg,'handler','callback','Handler binding unavailable.');
      }
      if(instances.get(r.owner)==='Router' && !prefix.ref) {
        unknown(id,r.n,'mount',path,'Router prefix unknown. Path is router-local.');continue;
      }
      for(const req of requests) if(req.method===r.method && req.url.split(/[?#]/)[0]===path)
        edge(req.id,id,'may_target_endpoint',[ev(req.n,'request-candidate'),...refs],false,'HTTP method and relative path match.','Service origin and delivery are unconfirmed.');
    }
  }
  const matches=new Map();
  for(const r of relations.values())if(r.kind==='may_target_endpoint'){if(!matches.has(r.source))matches.set(r.source,[]);matches.get(r.source).push(r);}
  for(const list of matches.values())if(list.length>1)for(const r of list){r.resolution='ambiguous';r.limitations='Multiple candidate endpoints. Service origin and delivery are unconfirmed.';}
  const sort=m=>[...m.values()].sort((a,b)=>a.id<b.id?-1:1);
  const report={format:'repostory',schemaVersion:'1.0',title:title.slice(0,160),snapshotId,analysisId,version,
    files:manifest,entities:sort(entities),relations:sort(relations),evidence:sort(evidence),unresolvedReferences,diagnostics,
    coverage:{selected:total,parsed:valid.length,errors,skipped:warnings.length},scopes:groups.map(g=>g.scope||'.'),
    description:entries.find(f=>/^readme(?:\.md)?$/i.test(f.path))?.text.slice(0,500)||'',
    stories:[],overlays:[],sourceExcerpts:[],reportOrigin:'local-analysis'};
  return {report,sources:Object.fromEntries(entries.map(f=>[f.path,f.text]))};
}
