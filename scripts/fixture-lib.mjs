import fs from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
export const root=path.resolve(import.meta.dirname,'..');
export function directory(dir,prefix=''){
  const map=new Map();
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    const key=prefix+item.name,p=path.join(dir,item.name);
    if(item.isDirectory()) for(const [k,v] of directory(p,key+'/')) map.set(k,v);
    else map.set(key,fs.readFileSync(p));
  }
  return map;
}
export function fixture(name) {
  const base=name.startsWith('temperature')?'temperature':name;
  const entries=directory(path.join(root,'fixtures',base));
  if(name!==base) for(const [k,v] of directory(path.join(root,'fixtures',name))) entries.set(k,v);
  return zip([...entries].map(([k,v])=>[base+'/'+k,v]));
}
export function zip(entries){
  const parts=[],central=[];let offset=0;
  for(const [name,data,mode=0x81a4] of entries) {
    const n=Buffer.from(name),raw=Buffer.from(data),packed=deflateRawSync(raw),crc=crc32(raw);
    const lh=Buffer.alloc(30);lh.writeUInt32LE(0x04034b50);lh.writeUInt16LE(20,4);lh.writeUInt16LE(0x800,6);lh.writeUInt16LE(8,8);
    lh.writeUInt32LE(crc,14);lh.writeUInt32LE(packed.length,18);lh.writeUInt32LE(raw.length,22);lh.writeUInt16LE(n.length,26);
    const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(0x314,4);lh.copy(c,6,4,28);c.writeUInt32LE((mode<<16)>>>0,38);c.writeUInt32LE(offset,42);
    parts.push(lh,n,packed);central.push(c,n);offset+=lh.length+n.length+packed.length;
  }
  const c=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(entries.length,8);e.writeUInt16LE(entries.length,10);e.writeUInt32LE(c.length,12);e.writeUInt32LE(offset,16);
  return Buffer.concat([...parts,c,e]);
}
