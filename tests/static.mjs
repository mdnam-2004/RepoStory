import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {launchBrowser} from './browser.mjs';
import {root} from '../scripts/fixture-lib.mjs';

const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(!url.pathname.startsWith('/repostory/'))throw Error();
    const base=path.join(root,'dist'),file=path.resolve(base,url.pathname.slice(11)||'index.html');
    if(!file.startsWith(base+path.sep))throw Error();
    const content=await fs.readFile(file);const type={'.mjs':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)];
    res.writeHead(200,{'Content-Type':type||'application/octet-stream'});res.end(content);
  }catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage(),requests=[],errors=[];page.on('request',r=>requests.push(r.url()));page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/repostory/');
  await page.locator('.map-node').first().waitFor({timeout:10000});
  await page.getByRole('button',{name:'Mở dự án',exact:true}).click();
  await page.getByText('Phân tích kho mã nguồn của bạn',{exact:true}).waitFor();
  assert.equal(await page.locator('input[accept*=".zip"]').count(),0);
  await page.getByRole('button',{name:'API quản lý công việc',exact:true}).click();
  await page.locator('h1').getByText('API quản lý công việc').waitFor();
  assert.ok(!requests.some(url=>url.includes('/api/')));assert.deepEqual(errors,[]);
  console.log('Static demo passed under /repostory/: reviewed temperature and Todo bundles, no local API calls.');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
