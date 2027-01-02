import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
const root = process.cwd();
const server = createServer(async (req, res) => {
  try {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/$/, '/index.html'));
    if (!path.startsWith(root + '/')) { res.writeHead(403).end(); return; }
    const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
    res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ headless: true });
try {
 for (const [width,height] of [[375,812],[844,390],[1440,900]]) {
  const page=await browser.newPage({viewport:{width,height}});let posts=0;
  await page.route('**/api/confirm-signup',async route=>{posts++;await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,confirmed:true})});});
  await page.goto(`${origin}/scores-api/confirm.html#${'a'.repeat(64)}`);
  assert.equal(posts,0);assert.equal(new URL(page.url()).hash,'');
  assert.equal(await page.locator('#confirm').isEnabled(),true);
  await page.evaluate(await readFile('node_modules/axe-core/axe.min.js','utf8'));
  for (const theme of ['light','dark']) {
    if(theme==='dark')await page.locator('#theme').click();
    const report=await page.evaluate(()=>axe.run());
    assert.deepEqual(report.violations.map(v=>({id:v.id,impact:v.impact})),[]);
    const bounds=await page.evaluate(()=>({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth}));
    assert.ok(bounds.h<=height && bounds.w<=width);
  }
  await page.locator('#confirm').click();
  await page.waitForFunction(()=>document.getElementById('confirm').textContent==='Signup confirmed');
  assert.equal(posts,1);assert.equal(await page.locator('#confirm').isDisabled(),true);
  await page.reload();assert.equal(await page.locator('#confirm').isDisabled(),true);assert.equal(posts,1);
  await page.close();console.log(`PASS confirmation ${width}x${height}: explicit click, token privacy, themes, axe and bounds`);
 }
 const signupPage=await browser.newPage();
 let signupBody=null;
 await signupPage.route('**/api/signup', route=>{signupBody=route.request().postDataJSON();return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,pending:true})});});
 /* The event pages' mailing list button links to /#drop; no mailing list button is on Events when the only upcoming show is on sale. */
 await signupPage.goto(origin + '/#drop');
 await signupPage.locator('#n-email').waitFor({state:'visible'});
 await signupPage.locator('#n-email').fill('modal-test@example.test');
 await signupPage.locator('#news-form button[type=submit]').click();
 assert.equal(await signupPage.locator('#n-topic-error').textContent(),'Pick at least one topic.');assert.equal(signupBody,null);
 await signupPage.locator('#news-form input[value=shows]').check();await signupPage.locator('#news-form input[value=locations]').check();
 await signupPage.locator('#news-form button[type=submit]').click();
 await signupPage.waitForFunction(()=>document.getElementById('news-success-title').textContent==='Check your inbox.');
 const signupState=await signupPage.evaluate(()=>JSON.parse(localStorage.getItem('nn-drop-toast')));
 assert.ok(signupState.pending);assert.equal(signupState.joined,undefined);
 assert.deepEqual(signupBody.topics,['shows','locations']);assert.equal(signupBody.consentVersion,'ml-2027-01-01');assert.equal(signupBody.formId,'news-form');assert.equal(signupBody.page,'/');
 await signupPage.evaluate(()=>localStorage.setItem('nn-drop-toast',JSON.stringify({pending:Date.now()-25*3600000})));
 await signupPage.reload();assert.equal(await signupPage.evaluate(()=>typeof window.nnDropPending),'function');
 await signupPage.evaluate(()=>localStorage.setItem('nn-drop-toast',JSON.stringify({joined:Date.now()-15*86400000})));
 await signupPage.reload();assert.equal(await signupPage.evaluate(()=>typeof window.nnDropPending),'function');
 await signupPage.close();console.log('PASS pending signup is not joined; expired pending and legacy hints allow recovery');
 for (const [width,height] of [[375,812],[1440,900]]) {
  const up=await browser.newPage({viewport:{width,height}});const seen=[];let topics=['shows','onsale'];
  await up.route('**/api/unsubscribe',async route=>{const b=route.request().postDataJSON();seen.push(b.action+':'+(b.topic||''));
    if(b.action==='unsubscribe'){topics=b.topic==='all'?[]:topics.filter(x=>x!==b.topic);}
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,status:topics.length?'confirmed':'unsubscribed',email:'u•••@example.test',topics,labels:{shows:'Show announcements',onsale:'On-sale alerts',locations:'Venue and location updates'}})});});
  await up.goto(`${origin}/scores-api/unsubscribe.html#${'e'.repeat(64)}`);
  await up.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Still on'));
  assert.deepEqual(seen,['status:']);assert.equal(new URL(up.url()).hash,'');
  await up.evaluate(await readFile('node_modules/axe-core/axe.min.js','utf8'));
  const report=await up.evaluate(()=>axe.run());assert.deepEqual(report.violations.map(v=>v.id),[]);
  const b=await up.evaluate(()=>({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth}));assert.ok(b.h<=height&&b.w<=width);
  await up.getByRole('button',{name:'Stop On-sale alerts'}).click();
  await up.waitForFunction(()=>document.getElementById('status').textContent==='Still on: Show announcements.');
  await up.locator('#all').click();
  await up.waitForFunction(()=>document.getElementById('all').textContent==='Unsubscribed');
  assert.deepEqual(seen,['status:','unsubscribe:onsale','unsubscribe:all']);
  await up.close();console.log(`PASS unsubscribe page ${width}x${height}: no change on open, per topic, all, axe and bounds`);
 }
 const page=await browser.newPage();let attempt=0;
 await page.route('**/api/confirm-signup',async route=>{attempt++;await route.fulfill({status:attempt===1?503:200,contentType:'application/json',body:JSON.stringify(attempt===1?{error:'Please retry'}:{ok:true,confirmed:true})});});
 await page.goto(`${origin}/scores-api/confirm.html#${'b'.repeat(64)}`);
 await page.locator('#confirm').click();await page.waitForFunction(()=>document.getElementById('status').textContent==='Please retry');
 assert.equal(await page.locator('#confirm').isEnabled(),true);await page.locator('#confirm').click();await page.waitForFunction(()=>document.getElementById('confirm').textContent==='Signup confirmed');assert.equal(attempt,2);
 console.log('PASS confirmation failure remains retryable');
} finally {await browser.close();await new Promise(r=>server.close(r));}
