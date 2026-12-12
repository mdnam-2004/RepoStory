import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchBrowser} from './browser.mjs';
import {root,fixture} from '../scripts/fixture-lib.mjs';
import {startServer} from './harness.mjs';

const srv=await startServer();

let browser;
try{
  browser=await launchBrowser();
  const page=await browser.newPage({viewport:{width:1500,height:940},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const errors=[],outside=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith(srv.origin)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))outside.push(r.url());});
  const btn=(name,base=page)=>base.getByRole('button',{name,exact:true});
  await page.goto(srv.origin);
  await page.getByRole('heading',{name:'Theo dõi nhiệt độ',exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'vi');
  await btn('Hướng dẫn từng bước',page.locator('#nav')).click();
  await page.locator('.step-band').getByText('Đọc số đo nhiệt độ mới nhất').waitFor();
  await btn('Bước tiếp').click();
  await page.locator('.step-band').getByText(/Tìm yêu cầu HTTP/).waitFor();
  const code=await page.locator('#inspector .code').innerText();
  await page.locator('#language').selectOption('en');
  await page.locator('.step-band').getByText('Read the latest temperatures').waitFor();
  assert.equal(await page.locator('#inspector .code').innerText(),code);
  await page.reload();
  await page.getByRole('heading',{name:'Temperature monitor',exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.locator('.map-node').first().waitFor();
  await fs.mkdir(path.join(root,'test-results'),{recursive:true});
  await page.screenshot({path:path.join(root,'test-results/workspace.png')});
  await page.locator('.map-edge.inferred text').first().click();await page.locator('#inspector .chip.inferred').waitFor();
  assert.match(await page.locator('#inspector').innerText(),/Service origin/);
  await btn('Walkthroughs',page.locator('#nav')).click();await btn('Next').click();
  assert.match(await page.locator('.step-band').innerText(),/loadReadings/);assert.match(await page.locator('.inspect-name').innerText(),/loadReadings/);
  await btn('Play').click();await btn('Pause').click();await btn('Back').click();assert.match(await page.locator('.playbar').innerText(),/1 \/ 5/);
  await btn('Changes',page.locator('#nav')).click();await page.getByText('needs_review',{exact:true}).first().waitFor();
  assert.ok(await page.locator('.diff table').count());await page.screenshot({path:path.join(root,'test-results/changes.png')});
  async function upload(name,bytes){
    await btn('Open project').click();await page.getByLabel('Source ZIP').setInputFiles({name,mimeType:'application/zip',buffer:bytes});
    await btn('Analyze ZIP').click();await page.locator('#origin').getByText('Local analysis',{exact:true}).waitFor();
    await page.getByText(/Snapshot ready ·/).waitFor();
  }
  await upload('Independent Todo.zip',fixture('todo'));
  await page.getByRole('searchbox').fill('createTask');await btn('ƒcreateTask',page.locator('.tree')).or(page.locator('.tree button').filter({hasText:'createTask'})).first().click();
  assert.match(await page.locator('#inspector .srcpath').first().innerText(),/index.js/);
  await btn('Create walkthrough',page.locator('#inspector')).click();
  await page.getByLabel('Walkthrough title').fill('Review task creation');await btn('+ Add step').click();await btn('Save walkthrough').click();
  await page.locator('.step-band').getByText('Review task creation').waitFor();
  await btn('Next').click();assert.match(await page.locator('.playbar').innerText(),/2 \/ 2/);
  await btn('Annotate').click();await page.getByLabel('Display label').fill('Create task handler');await btn('Save annotation').click();
  await btn('↓ Export').click();
  const download=page.waitForEvent('download');await btn('Download report').click();const exported=await fs.readFile(await(await download).path(),'utf8');
  const bundle=JSON.parse(exported);assert.equal(bundle.sourceExcerpts.length,0);assert.equal(bundle.stories.length,1);assert.equal(bundle.overlays.length,1);
  // Add a real second snapshot to the selected local project.
  await upload('Revised Todo.zip',fixture('temperature-after'));
  await page.waitForFunction(()=>document.querySelector('#snapshot')?.options.length===2);
  await btn('Changes',page.locator('#nav')).click();await page.getByText('missing_reference',{exact:true}).waitFor();
  const hostile=structuredClone(bundle);hostile.title='<b>literal markup</b>';hostile.description='![external image](https://example.invalid/image.png) <img src=x>';
  await btn('Open project').click();await page.getByLabel('Open JSON report').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(hostile))});
  await page.getByText('Imported report — not re-analyzed',{exact:true}).waitFor();
  assert.equal(await page.locator('h1').innerText(),hostile.title);await page.getByText('Source not included in this report.').waitFor();
  await btn('Overview',page.locator('#nav')).click();assert.ok((await page.locator('#canvas').innerText()).includes('<img src=x>'));assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  await page.setViewportSize({width:390,height:844});await btn('Code map',page.locator('#nav')).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  console.log('Browser acceptance passed: sample evidence, playback, diff, two ZIP imports, authored edits, export/import, plain-text markup, mobile width.');
}finally{await browser?.close();await srv.close();}
