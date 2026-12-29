// node tests/venue-lighting.mjs [live] · Isolated browser, no real output.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const base='https://nononsensephilly.com/staff/venue/', study=base+'?study=overhead'
const html=fs.readFileSync('staff/venue/index.html')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
 for (const w of [1440,375]) {
  const page=await browser.newPage({viewport:{width:w,height:880},hasTouch:w<500})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
   if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'})
   if(![base,study].includes(r.request().url())||r.request().method()!=='GET'){
    errors.push('Unexpected network request')
    return r.abort()
   }
   return process.argv.includes('live')?r.continue():r.fulfill({body:html,contentType:'text/html'})
  })
  const open=async url=>{
   assert.ok((await (await page.goto(url)).body()).equals(html))
   await page.frameLocator('iframe').locator('#overhead').waitFor()
   return page.frames()[1]
  }
  let f=await open(base)
  await f.click('[data-section=lights]')
  await f.click('#lzPlace')
  const saved=()=>f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
  await saved()
  const snapshot=()=>f.evaluate(()=>[current,JSON.stringify(storedNames)])
  const before=await snapshot()
  f=await open(study)
  await f.waitForFunction(()=>laserScene.state()==='on')
  const result=await f.evaluate(()=>{
   const ball=items.find(t=>t.id==='mbt-disco')
   const movers=items.filter(t=>t.id==='minibeam-600')
   const cube=items.find(t=>t.id==='lasercube-2w')
   const v=laserScene.path()
   return {onDeck:movers.filter(t=>t.anchor&&t.y>.9).length,tracks:movers.every(t=>t.light.mode==='Ball'),
    onRail:items.filter(t=>trussUnder(t)).map(t=>t.id),ball:ball.z,linked:cluster(items.indexOf(ball)).size,below:trussUnder(ball)?.y>ball.y+ball.h,wide:cube.x>0,
    count:storedNames.length,low:v.low,gap:v.gap,edge:v.stopMargin,
    fits:document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight}
  })
  assert(result.wide&&result.tracks&&result.fits&&result.onDeck===2&&result.ball===5.16&&result.linked===8&&result.below&&result.count===2)
  assert.deepEqual(result.onRail.sort(),['mbt-disco','tl60','vertigo-tri-led','vertigo-tri-led'])
  assert(result.low>3.048&&result.gap>2.8&&result.edge>.25)
  assert.equal((await f.innerText('#fxReadout')).match(/Ball hit/g)?.length,2)
  const outfits=()=>f.evaluate(()=>{
   const group=s.getObjectByName('AfterJinx crowd')
   const colors=new Set()
   for(const batch of group.children){
    if(batch.count>batch.instanceMatrix.count)throw Error('Crowd batch overflow')
    for(let n=0;n<batch.count;n++){const c=new T.Color();batch.getColorAt(n,c);colors.add(c.getHex())}
   }
   return [group.visible,colors.size]
  })
  const initial=await outfits()
  assert(initial[0]&&initial[1]>20)
  await f.click('#lzCrowd')
  assert.equal((await outfits())[0],false)
  await f.click('#lzCrowd')
  await f.click('#fxDJ')
  assert.deepEqual(await outfits(),initial)
  await f.click('#beamView')
  await f.click('#fxBlack')
  assert.equal(await f.evaluate(()=>laserScene.beam.visible),false)
  await f.click('#fxBlack')
  assert.equal(await f.evaluate(()=>laserScene.beam.visible),true)
  await f.click('#laserMore summary')
  await f.selectOption('#lz-pattern','tunnel')
  assert.equal(await f.evaluate(()=>laserScene.path()),null)
  await saved()
  const [dl]=await Promise.all([page.waitForEvent('download'),f.click('#quickBackup')])
  const json=JSON.parse(fs.readFileSync(await dl.path()))
  assert.equal(json.setup.laser.pattern,'tunnel')
  assert.equal(json.items.filter(t=>t.id==='minibeam-600').length,2)
  const changed=await snapshot()
  f=await open(base)
  assert.deepEqual(await snapshot(),before)
  f=await open(study)
  assert.deepEqual(await snapshot(),changed)
  assert.equal(await f.evaluate(()=>laserScene.state()),'off')
  assert.deepEqual(errors,[])
  console.log(w,'passed')
  await page.close()
 }
} finally {await browser.close()}
