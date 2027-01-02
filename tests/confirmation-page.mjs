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
 await signupPage.route('**/api/signup', route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,pending:true})}));
 /* The event pages' mailing list button links to /#drop; no mailing list button is on Events when the only upcoming show is on sale. */
 await signupPage.goto(origin + '/#drop');
 await signupPage.locator('#n-email').waitFor({state:'visible'});
 await signupPage.locator('#n-email').fill('test@example.com');
 await signupPage.locator('#news-form button[type=submit]').click();
 await signupPage.waitForFunction(()=>document.getElementById('news-success-title').textContent==='Check your inbox.');
 const signupState=await signupPage.evaluate(()=>JSON.parse(localStorage.getItem('nn-drop-toast')));
 assert.ok(signupState.pending);assert.equal(signupState.joined,undefined);
 await signupPage.evaluate(()=>localStorage.setItem('nn-drop-toast',JSON.stringify({pending:Date.now()-25*3600000})));
 await signupPage.reload();assert.equal(await signupPage.evaluate(()=>typeof window.nnDropPending),'function');
 await signupPage.evaluate(()=>localStorage.setItem('nn-drop-toast',JSON.stringify({joined:Date.now()-15*86400000})));
 await signupPage.reload();assert.equal(await signupPage.evaluate(()=>typeof window.nnDropPending),'function');
 await signupPage.close();console.log('PASS pending signup is not joined; expired pending and legacy hints allow recovery');

 // Saved signup (no confirmation email): short confirmation, no mailto fallback.
 {
  const saved=await browser.newPage(); const mail=[]; saved.on('request',q=>{ if(q.url().startsWith('mailto:')) mail.push(q.url()); });
  let posted=null;
  await saved.route('**/api/signup', route=>{ posted=route.request().postDataJSON(); return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,subscribed:true})}); });
  await saved.goto(origin + '/#drop');
  await saved.locator('#n-email').waitFor({state:'visible'});
  assert.equal((await saved.locator('#news-success').innerHTML()).includes('mailto:'), false, 'success panel has no mailto link');
  await saved.locator('#n-email').fill('qa+saved@example.test');
  await saved.locator('#news-form button[type=submit]').click();
  await saved.waitForFunction(()=>document.getElementById('news-success-title').textContent==="You're on the list.");
  assert.equal(posted.email,'qa+saved@example.test');
  const shown=await saved.locator('#news-success').innerText();
  assert.equal(shown.includes('!'), false); assert.equal(/the drop/i.test(shown), false); assert.equal(/email app/i.test(shown), false);
  assert.equal(mail.length, 0);
  await saved.close(); console.log('PASS saved signup shows "You\'re on the list." with no mailto fallback');
 }
 // Failed signup: the form stays open with an error, and no email app opens.
 {
  const failed=await browser.newPage(); const mail=[]; failed.on('request',q=>{ if(q.url().startsWith('mailto:')) mail.push(q.url()); });
  await failed.route('**/api/signup', route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'signups not configured'})}));
  await failed.goto(origin + '/#drop');
  await failed.locator('#n-email').waitFor({state:'visible'});
  await failed.locator('#n-email').fill('qa+fail@example.test');
  await failed.locator('#news-form button[type=submit]').click();
  await failed.waitForFunction(()=>document.getElementById('n-error').textContent.length>0);
  assert.equal(await failed.locator('#news-form').isVisible(), true);
  assert.equal(await failed.locator('#news-success').isVisible(), false);
  assert.match(await failed.locator('#n-error').innerText(), /did not save/);
  await failed.waitForTimeout(300);
  assert.equal(mail.length, 0);
  await failed.close(); console.log('PASS failed signup shows an error and does not open the email app');
 }
 const page=await browser.newPage();let attempt=0;
 await page.route('**/api/confirm-signup',async route=>{attempt++;await route.fulfill({status:attempt===1?503:200,contentType:'application/json',body:JSON.stringify(attempt===1?{error:'Please retry'}:{ok:true,confirmed:true})});});
 await page.goto(`${origin}/scores-api/confirm.html#${'b'.repeat(64)}`);
 await page.locator('#confirm').click();await page.waitForFunction(()=>document.getElementById('status').textContent==='Please retry');
 assert.equal(await page.locator('#confirm').isEnabled(),true);await page.locator('#confirm').click();await page.waitForFunction(()=>document.getElementById('confirm').textContent==='Signup confirmed');assert.equal(attempt,2);
 console.log('PASS confirmation failure remains retryable');
} finally {await browser.close();await new Promise(r=>server.close(r));}
