import {limits,codeFile,excluded,allowed} from './file-policy.mjs';
export {limits,codeFile} from './file-policy.mjs';
import { inflateRawSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
function check(value, message) { if (!value) throw Error(message); }
function clean(name) {
  const path = name.normalize('NFC');
  check(path.length <= 512 && !/[\\:\x00-\x1f]/.test(path), 'Invalid archive path');
  const parts = path.replace(/\/$/, '').split('/');
  check(parts.length <= 32 && parts.every(p => p && p !== '.' && p !== '..' && !/[. ]$/.test(p)), 'Invalid archive path');
  return parts.join('/');
}
function extras(data) {
  for (let i = 0; i < data.length;) {
    check(i + 4 <= data.length, 'Invalid ZIP metadata');
    const tag = data.readUInt16LE(i), size = data.readUInt16LE(i + 2);
    // Accept only timestamps, UID/GID and Windows time metadata. Link extensions and ZIP64 are unsupported.
    check([0x5455, 0x7875, 0x000a].includes(tag), 'Unsupported ZIP extension');
    i += 4 + size;
    check(i <= data.length, 'Invalid ZIP extension');
  }
}
export function importZip(input, quota = limits, progress = () => {}) {
  const buf = Buffer.from(input);
  check(buf.length >= 22 && buf.length <= quota.compressed, 'ZIP byte quota or invalid archive');
  let end = buf.length - 22;
  while (end >= Math.max(0, buf.length - 65557) && !(buf.readUInt32LE(end) === 0x06054b50 && end + 22 + buf.readUInt16LE(end + 20) === buf.length)) end--;
  check(end >= 0 && buf.readUInt32LE(end) === 0x06054b50, 'Missing ZIP directory');
  const count = buf.readUInt16LE(end + 10), base = buf.readUInt32LE(end + 16);
  check(!buf.readUInt32LE(end + 4) && count === buf.readUInt16LE(end + 8) && count <= quota.entries && base + buf.readUInt32LE(end + 12) === end, 'Unsupported ZIP directory or entry quota');
  const casing = new Map();
  const seen = new Map(), paths = new Set(), directories = new Set(), entries = [], warnings = [], ranges = [];
  let pos = base, expanded = 0, sourceCount = 0;
  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && buf.readUInt32LE(pos) === 0x02014b50, 'Invalid ZIP entry');
    const flags = buf.readUInt16LE(pos+8), method = buf.readUInt16LE(pos+10), size = buf.readUInt32LE(pos+20);
    const length = buf.readUInt16LE(pos+28), extra = buf.readUInt16LE(pos+30), comment = buf.readUInt16LE(pos+32);
    const attr = buf.readUInt32LE(pos+38), mode = (attr >>> 16) & 0xf000, local = buf.readUInt32LE(pos+42);
    const raw = buf.subarray(pos+46, pos+46+length), name = utf8.decode(raw), path = clean(name), folded = path.toLowerCase();
    check(!seen.has(folded), 'Duplicate or colliding archive path');
    seen.set(folded, name);
    const dir = name.endsWith('/');
    check(!mode || mode === (dir ? 0x4000 : 0x8000), 'Link or special ZIP entry');
    check(!(attr & 0x400) && !(flags & ~0x080e) && [0,8].includes(method), 'Unsupported ZIP encoding');
    const parts = path.split('/');
    for(let k=1;k<=parts.length;k++){
      const spelling=parts.slice(0,k).join('/'), key=spelling.toLowerCase();
      check(!casing.has(key)||casing.get(key)===spelling,'Case collision in archive paths');casing.set(key,spelling);
    }
    for (let k = 1; k < parts.length; k++) {
      const prefix = parts.slice(0,k).join('/').toLowerCase();
      check(!paths.has(prefix), 'File/directory collision');
      directories.add(prefix);
    }
    check(dir || !directories.has(folded), 'File/directory collision');
    (dir ? directories : paths).add(folded);
    check(local + 30 <= base && buf.readUInt32LE(local) === 0x04034b50 && buf.readUInt16LE(local+6) === flags && buf.readUInt16LE(local+8) === method, 'Invalid local ZIP entry');
    const localN = buf.readUInt16LE(local+26), localE = buf.readUInt16LE(local+28);
    check(buf.subarray(local+30,local+30+localN).equals(raw), 'ZIP filenames disagree');
    const start = local+30+localN+localE;
    check(start+size <= base && pos+46+length+extra+comment <= end, 'Invalid ZIP member bounds');
    extras(buf.subarray(local+30+localN,start)); extras(buf.subarray(pos+46+length,pos+46+length+extra));
    ranges.push([local,start+size]);
    const remaining = quota.expanded - expanded;
    const take = !dir && !excluded.test(path) && allowed(path);
    const cap = take ? Math.min(quota.file,remaining) : remaining;
    const bytes = buf.subarray(start,start+size);
    let plain;
    try { plain = method === 8 ? inflateRawSync(bytes,{maxOutputLength:Math.max(1,cap)}) : bytes; }
    catch { throw Error('Invalid compressed entry or expanded byte quota'); }
    check(plain.length <= cap, 'Expanded or per-file byte quota');
    check(plain.length === buf.readUInt32LE(pos+24) && crc32(plain) === buf.readUInt32LE(pos+16), 'Invalid member size or checksum');
    expanded += plain.length;
    if (take) {
      if (codeFile(path)) check(++sourceCount <= quota.sources, 'Source file quota');
      try {
        const text = utf8.decode(plain);
        if (text.includes('\0')) throw Error();
        entries.push({path,text,hash:hash(plain),bytes:plain.length});
      } catch { warnings.push({path,message:'Non UTF-8 or binary content omitted'}); }
    } else if (!dir) warnings.push({path,message:'Excluded by file policy'});
    pos += 46+length+extra+comment;
    if (i % 25 === 0 || i+1 === count) progress('enumerating',i+1,count);
  }
  check(pos === end, 'Invalid directory length');
  ranges.sort((a,b)=>a[0]-b[0]);
  check(ranges.every(([a],i)=>!i || a >= ranges[i-1][1]),'Overlapping ZIP members');
  const names = [...seen.values()].filter(s=>!s.endsWith('/'));
  const first = names[0]?.split('/')[0];
  const wrapper = first && names.every(n=>n.startsWith(first+'/')) && !/^(src|client|server|app|lib|packages|shared)$/i.test(first) ? first+'/' : '';
  for (const row of [...entries,...warnings]) row.path = row.path.slice(wrapper.length);
  entries.sort((a,b)=>a.path < b.path ? -1 : 1);
  return {entries,warnings,wrapper,expanded};
}
