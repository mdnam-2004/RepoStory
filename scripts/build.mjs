import fs from 'node:fs';
import path from 'node:path';
import {root} from './fixture-lib.mjs';
import {generate} from './demo.mjs';
await generate();const dest=path.join(root,'dist');
fs.mkdirSync(dest,{recursive:true});fs.cpSync(path.join(root,'web'),dest,{recursive:true});
fs.mkdirSync(path.join(dest,'shared'),{recursive:true});
for(const name of ['portable','compare','file-policy'])fs.copyFileSync(path.join(root,'core',name+'.mjs'),path.join(dest,'shared',name+'.mjs'));
console.log('Built static workspace in dist/ (sample mode).');
