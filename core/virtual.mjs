import ts from 'typescript';
import { posix } from 'node:path';
import { codeFile } from './archive.mjs';

const prefix = '/repo/';
const rootPath = path => posix.dirname(path) === '.' ? '' : posix.dirname(path);
function inside(path) { return path === '/repo' || path.startsWith(prefix); }
export function compilerScopes(entries, diagnostic) {
  const files = new Map(entries.map(f=>[prefix+f.path,f.text]));
  const configs = new Map([['',{}]]);
  const resolvedConfigs = new Map();
  function readConfig(filename, trail=[]) {
    if(resolvedConfigs.has(filename)) return resolvedConfigs.get(filename);
    const relative=filename.slice(prefix.length), dir=posix.dirname(filename);
    if(trail.includes(filename) || trail.length>=8) {
      diagnostic(relative,'CONFIG_SUBSET','Configuration inheritance cycle or depth limit.');return {};
    }
    const parsed=ts.parseConfigFileTextToJson(relative,files.get(filename));
    if(parsed.error || !parsed.config || typeof parsed.config!=='object'){
      diagnostic(relative,'CONFIG_SUBSET','Invalid configuration. Relative imports remain available.');return {};
    }
    const raw=parsed.config, opt=raw.compilerOptions||{};let parent={};
    if(raw.extends){
      const resolved=typeof raw.extends==='string' && raw.extends.startsWith('.') ? posix.resolve(dir,raw.extends) : '';
      const basefile=[resolved,resolved+'.json'].find(p=>inside(p)&&files.has(p)&&p.endsWith('.json'));
      if(basefile)parent=readConfig(basefile,[...trail,filename]);
      else diagnostic(relative,'CONFIG_SUBSET','Inherited configuration unavailable inside the accepted manifest.');
    }
    if(raw.references || opt.plugins || raw.files || raw.include || raw.exclude) diagnostic(relative,'CONFIG_SUBSET','Scope uses nearest tsconfig. Project references, plugins and project file lists require review.');
    const base=typeof opt.baseUrl==='string'?posix.resolve(dir,opt.baseUrl):parent.base;
    if(base && !inside(base))diagnostic(relative,'CONFIG_SUBSET','baseUrl points outside the snapshot.');
    const options={base,paths:opt.paths??parent.paths??{},pathBase:opt.paths?base||dir:parent.pathBase||base||dir};
    resolvedConfigs.set(filename,options);return options;
  }
  for(const f of entries.filter(f=>/(^|\/)tsconfig\.json$/.test(f.path))) configs.set(rootPath(f.path),readConfig(prefix+f.path));
  const owner = path => [...configs.keys()].filter(p=>!p || path.startsWith(p+'/')).sort((a,b)=>b.length-a.length)[0];
  const groups = new Map();
  for (const f of entries.filter(f=>codeFile(f.path))) {
    const scope = owner(f.path);
    if (!groups.has(scope)) groups.set(scope,[]);
    groups.get(scope).push(f.path);
  }
  return [...groups].map(([scope,owned])=>{
    function resolve(spec,from) {
      const scopePath = owner(from.slice(prefix.length)), config = configs.get(scopePath);
      const base = config.base || posix.resolve('/repo',scopePath);
      const tries = [];
      if (spec.startsWith('.')) tries.push(posix.resolve(posix.dirname(from),spec));
      else if (inside(base) && !spec.includes(':') && !spec.startsWith('/')) {
        for (const [pattern, replacements] of Object.entries(config.paths || {})) {
          const [a,b=''] = pattern.split('*');
          const match = pattern.includes('*') ? spec.startsWith(a) && spec.endsWith(b) : spec===a;
          if (match && Array.isArray(replacements)) for (const target of replacements) if (typeof target==='string') tries.push(posix.resolve(config.pathBase||base,target.replace('*',spec.slice(a.length,b ? -b.length : undefined))));
        }
        if (typeof config.base==='string') tries.push(posix.resolve(base,spec));
      }
      for (const stem of tries.filter(inside)) {
        for (const p of [stem,...['.ts','.tsx','.js','.jsx'].flatMap(ext=>[stem+ext,stem+'/index'+ext]),...(/\.jsx?$/.test(stem)?[stem.replace(/\.jsx?$/,'.ts'),stem.replace(/\.jsx?$/,'.tsx')]:[])]) {
          if (files.has(p) && codeFile(p)) return p;
        }
      }
    }
    const options={allowJs:true,checkJs:false,jsx:ts.JsxEmit.Preserve,noLib:true,noEmit:true,types:[],target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext};
    const host = {
      fileExists:p=>files.has(p), readFile:p=>files.get(p),
      getSourceFile:(p,lang)=>files.has(p)?ts.createSourceFile(p,files.get(p),lang,true):undefined,
      resolveModuleNames:(names,from)=>names.map(name=>{
        const p=resolve(name,from);
        return p?{resolvedFileName:p,extension:ts.extensionFromPath(p),isExternalLibraryImport:false}:undefined;
      }),
      getDefaultLibFileName:()=>'/__no_lib__.d.ts',writeFile:()=>{},getCurrentDirectory:()=>'/repo',
      getDirectories:()=>[],getCanonicalFileName:p=>p,useCaseSensitiveFileNames:()=>true,getNewLine:()=>'\n'
    };
    const program=ts.createProgram(owned.map(p=>prefix+p),options,host);
    function alias(spec,from){
      const config=configs.get(owner(from.slice(prefix.length)));
      return Object.keys(config.paths||{}).some(key=>{const [a,b='']=key.split('*');return key.includes('*')?spec.startsWith(a)&&spec.endsWith(b):spec===key;});
    }
    return {scope,owned,program,checker:program.getTypeChecker(),resolve,alias};
  });
}
