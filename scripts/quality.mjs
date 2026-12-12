import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import {root,directory} from './fixture-lib.mjs';
const entries=['core','server','scripts','web','tests'].flatMap(folder=>[...directory(path.join(root,folder)).keys()].filter(k=>/\.(?:mjs|ts)$/.test(k)).map(k=>path.join(root,folder,k)));
const mode=process.argv[2],issues=[];
if(mode==='lint'){
  for(const file of entries){
    const text=fs.readFileSync(file,'utf8'),sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
    for(const d of sf.parseDiagnostics)issues.push(file+': '+ts.flattenDiagnosticMessageText(d.messageText,' '));
    function visit(n){
      if(ts.isDebuggerStatement(n))issues.push(file+': debugger');
      if(ts.isCallExpression(n) && ts.isIdentifier(n.expression)&&n.expression.text==='eval')issues.push(file+': dynamic evaluation');
      if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left)&&['innerHTML','outerHTML'].includes(n.left.name.text))issues.push(file+': raw HTML assignment');
      ts.forEachChild(n,visit);
    }visit(sf);
  }
}else{
  const checked=entries.filter(p=>/core[\\/](model\.ts|portable\.mjs|compare\.mjs)$/.test(p));
  const program=ts.createProgram(checked,{allowJs:true,checkJs:true,noImplicitAny:false,noEmit:true,skipLibCheck:true,module:ts.ModuleKind.NodeNext,target:ts.ScriptTarget.ES2022,types:[],lib:['lib.es2022.d.ts','lib.dom.d.ts']});
  for(const d of ts.getPreEmitDiagnostics(program)){
    const pos=d.file&&typeof d.start==='number'?d.file.getLineAndCharacterOfPosition(d.start):null;
    issues.push((d.file?path.relative(root,d.file.fileName)+':'+(pos.line+1)+': ':'')+ts.flattenDiagnosticMessageText(d.messageText,' '));
  }
}
if(issues.length){console.error(issues.join('\n'));process.exitCode=1;}
else console.log(mode==='lint'?entries.length+' modules checked for syntax and project lint rules.':'TypeScript '+ts.version+' · model, report codec and semantic comparison passed.');
