import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
export function launchBrowser(){
  const windows=process.platform==='win32'?[path.join(process.env.ProgramFiles||'C:/Program Files','Google/Chrome/Application/chrome.exe'),path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Microsoft/Edge/Application/msedge.exe')]:[];
  const exe=process.env.REPOSTORY_BROWSER||windows.find(p=>fs.existsSync(p));
  return chromium.launch({headless:true,...(exe?{executablePath:exe}:{})});
}
