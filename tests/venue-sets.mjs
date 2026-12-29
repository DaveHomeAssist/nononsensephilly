// node tests/venue-sets.mjs [live]. Disposable profiles only. Never use staff storage.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const url='https://nononsensephilly.com/staff/venue/?study=overhead'
const html=fs.readFileSync('staff/venue/index.html'),live=process.argv.includes('live')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const width of [1440,375]){
  const phone=width<500,output=process.env.SET_SHOTS
  const p=await browser.newPage({viewport:{width,height:900},hasTouch:phone,isMobile:phone})
  const errors=[]
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  p.setDefaultTimeout(30000)
  await p.route('**/*',r=>{
   if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'})
   if(r.request().url()!==url||r.request().method()!=='GET'){errors.push('unexpected request');return r.abort()}
   return live?r.continue():r.fulfill({body:html,contentType:'text/html'})
  })
  async function open(){
   assert((await (await p.goto(url)).body()).equals(html))
   await p.frameLocator('iframe').locator('[data-section=sets]').waitFor()
   return p.frames()[1]
  }
  let f=await open()
  const saved=()=>f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
  const read=()=>f.evaluate(()=>JSON.stringify([data(),storedNames]))
  const camera=()=>f.evaluate(()=>JSON.stringify([audienceView.remember(),a,e,z,focus.toArray(),selected,undoStack.length,redoStack.length]))
  async function download(id,size){
   const pending=p.waitForEvent('download')
   await f.click('#'+id)
   const file=await pending,buf=fs.readFileSync(await file.path())
   assert.equal(buf.subarray(1,4).toString(),'PNG')
   assert.equal(buf.readUInt32BE(16),size);assert.equal(buf.readUInt32BE(20),size*9/16)
   assert(buf.length>20000)
   if(output)await file.saveAs(output+width+'-'+id+'.png')
  }
  const tab=()=>f.click('[data-section=sets]')
  const original=await read(),[base,names]=JSON.parse(original)
  await tab()
  assert(await f.evaluate(()=>$('deskScroll').scrollWidth<=$('deskScroll').clientWidth+1&&$('studioNav').scrollWidth<=$('studioNav').clientWidth+1))
  assert.match(await f.innerText('#setInfo'),/1 × ZLX-15BT/)
  const cam=await camera()
  const preview=()=>f.evaluate(()=>$('setArt').toDataURL().length)
  const initial=await preview()
  await f.click('#viewB')
  assert.notEqual(await preview(),initial)
  assert.match(await f.innerText('#setInfo'),/2 × ZLX-15BT/)
  const size=phone?1280:1920
  await f.selectOption('#setSize',String(size))
  assert.doesNotMatch(await f.innerText('#setsPane'),/estimate|≈/i)
  await f.click('#showPair')
  assert.equal(await f.locator('#compareSets canvas:visible').count(),2)
  assert(await f.evaluate(()=>{const d=$('compareSets');return d.open&&d.scrollWidth<=d.clientWidth+1}))
  await download('pairDownload',size)
  await f.click('#pairClose')
  await download('setPair',size)
  assert.equal(await read(),original);assert.equal(await camera(),cam)
  await f.click('#useSet')
  await saved()
  const next=await read(),[plan,copies]=JSON.parse(next)
  assert.deepEqual(copies.slice(0,names.length),names)
  assert.deepEqual(JSON.parse(copies.at(-2)[1]),base)
  assert.deepEqual(plan.items.slice(0,base.items.length),base.items)
  assert.equal(plan.items.length,base.items.length+18)
  assert(await f.evaluate(()=>{
   const additions=items.filter(t=>t.roomSet),table=items.findIndex(t=>t.id==='table'&&t.roomSet)
   return additions.length===18&&additions.every(t=>!conflict(t,items.indexOf(t)))&&
    additions.filter(t=>t.id==='security').length===2&&additions.filter(t=>t.id==='barcrew').length===2&&
    additions.filter(t=>t.id==='zlx-15bt').every(t=>cluster(items.indexOf(t)).size===2)&&
    table>=0&&additions.filter(t=>t.y===items[table].h&&categoryOf(t.id)==='DJ').length===3&&JSON.stringify(decode(exportLayout()).items)===JSON.stringify(decode(data()).items)
  }))
  await f.click('#barView')
  assert(await f.evaluate(()=>audienceView.remember().x>6&&gearLayer.visible&&!audienceView.tour))
  const bar=await camera()
  await download('setFrame',size)
  await download('setSheet',size)
  assert.equal(await camera(),bar);assert.equal(await read(),next)
  await f.click('#doorView')
  assert(await f.evaluate(()=>audienceView.remember().x<4&&gearLayer.visible))
  await f.click('#eyeOut')
  await f.evaluate(()=>historyStep(-1))
  assert.deepEqual(JSON.parse(await read())[0],base)
  await f.evaluate(()=>historyStep(1))
  await saved();assert.equal(await read(),next)
  f=await open();assert.equal(await read(),next)
  await tab()
  await f.click('#viewA')
  await f.click('#useSet')
  await saved()
  const [fill,newNames]=JSON.parse(await read())
  assert.deepEqual(newNames.slice(0,copies.length),copies)
  assert.equal(fill.items.length,base.items.length+12)
  assert.equal(fill.items.filter(t=>t.id==='zlx-15bt').length,3)
  await f.selectOption('#setB','saved:'+String(copies.length-1))
  assert.match(await f.innerText('#setInfo'),/2 × ZLX-15BT/)
  await f.click('#useSet')
  await saved()
  assert.deepEqual(JSON.parse(await read())[0],plan)
  assert(await f.evaluate(()=>{
   const idx=items.findIndex(t=>t.id==='table'&&t.roomSet)
   selectItem(idx)
   return $('tableActions').textContent.startsWith('3 attached')
  }))
  await f.selectOption('#setA','bar')
  assert.doesNotMatch(await f.innerText('#setInfo'),/ZLX-15BT/)
  const namesBefore=JSON.parse(await read())[1]
  await f.evaluate(()=>{
   const now=data();now.items.push({...unit('generic'),x:9.21,z:-7.25});applyLayout(now);record()
  })
  assert(await f.isDisabled('#useSet'))
  assert.match(await f.innerText('#setInfo'),/Overlap/)
  assert.deepEqual(JSON.parse(await read())[1],namesBefore)
  assert.deepEqual(errors,[])
  console.log(width,'A/B, presets, linked gear, PNGs, camera, conflict, undo and reload OK',live?'live':'candidate')
  await p.close()
 }
}finally{await browser.close()}
