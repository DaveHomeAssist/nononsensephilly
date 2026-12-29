// Run from the repository root with node tests/venue-workspace.mjs
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
  const base='https://nononsensephilly.com',url=base+'/staff/venue/'
  for(const w of [1440,375,320]){
    const p=await b.newPage({viewport:{width:w,height:840}})
    p.setDefaultTimeout(15000)
    const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await p.route('**/*',r=>{
      const u=new URL(r.request().url())
      if(u.origin!==base||r.request().method()!=='GET')return r.abort()
      return r.fulfill({path:'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')})
  })
    await p.goto(url)
    await p.frameLocator('iframe').locator('#venueMap').waitFor()
    const f=p.frames()[1]
    await f.click('[data-section=lights]');await f.click('#lzPlace')
    await f.click('#laserMore summary')
    await f.selectOption('#lz-pattern','tunnel')
    await f.waitForFunction(()=>document.getElementById('draftBadge').textContent==='Saved here')
    const original=await f.evaluate(()=>current)
    await f.click('#venueRun')
    const panel=p.frameLocator('iframe[title="Show rehearsal"]')
    await panel.locator('#useMap').waitFor()
    const run=p.frames().find(f=>f.url().endsWith('/run/'))
    await run.waitForFunction(()=>window.__fohRun?.state.items.length)
    assert.equal(await run.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && __fohRun.state.plan),true)
    assert.deepEqual(await run.evaluate(()=>__fohRun.state.items.map(t=>t.id)),['tripod','lasercube-2w'])
    if (w <= 540) {
      assert.ok(await run.evaluate(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect()
        return rect('#selName').bottom <= rect('#rotItemL').top && rect('#goBtn').right <= innerWidth
      }), 'Selection and rotate controls must have separate rows')
    }
    await run.click('[data-tab=files]');await run.locator('#layoutName').fill('Rehearsal only')
    await run.click('#returnLaser')
    await f.locator('#laserMore[open] #lz-pattern').waitFor()
    assert.equal(await f.evaluate(()=>current),original)
    await f.click('#venueMap');await f.click('#venueRun')
    await run.click('#returnMap')
    assert.equal(await f.evaluate(()=>current),original)
    await p.reload()
    await p.frameLocator('iframe[title="3D venue map"]').locator('#venueRun').click()
    await panel.locator('#useMap').waitFor()
    assert.equal(await panel.locator('#layoutName').inputValue(),'Rehearsal only')
    p.once('dialog',d=>d.accept())
    await panel.locator('#useMap').click()
    assert.equal(await panel.locator('#layoutName').inputValue(),'Map rehearsal')
    await panel.locator('#returnMap').click()
    assert.equal(await p.frames()[1].evaluate(()=>current),original)
    assert.deepEqual(errors,[]);await p.close()
  }
} finally { await b.close() }
