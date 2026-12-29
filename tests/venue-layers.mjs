// node tests/venue-layers.mjs [live] in a fresh, disposable Chromium context.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
const live=process.argv.includes('live'), local=process.env.STANDALONE
const base='https://nononsensephilly.com/staff/venue/'
const url=local?pathToFileURL(local).href:base+'?study=overhead'
const html=fs.readFileSync(local||'staff/venue/index.html')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const width of [1440,375]){
  const p=await browser.newPage({viewport:{width,height:880},hasTouch:width<500,isMobile:width<500})
  p.setDefaultTimeout(18000)
  const errors=[]
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await p.route('**/*',r=>{
   if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'})
   if(r.request().method()!=='GET'||![url,base].includes(r.request().url())){
    errors.push('Unexpected request');return r.abort()
   }
   return live||local?r.continue():r.fulfill({body:html,contentType:'text/html'})
  })
  const open=async target=>{
   const res=await p.goto(target)
   if(!local)assert.ok((await res.body()).equals(html))
   await p.frameLocator('iframe').locator('#fold-laser').waitFor({state:'attached'})
   return p.frames()[1]
  }
  let f=await open(url)
  const click=s=>f.click(s)
  const tab=name=>click('[data-section='+name+']')
  const snapshot=()=>f.evaluate(()=>JSON.stringify([data(),current,storedNames]))
  const unchanged=await snapshot()
  if(local)assert.equal(await f.evaluate(()=>storedNames.length),8)
  const num=await f.evaluate(()=>items.length)
  const seen=()=>f.evaluate(()=>items.filter(t=>t.obj.visible).length)
  assert(num>0)
  const capture=async tag=>{
   if(process.env.PANEL_SHOTS)await p.screenshot({path:process.env.PANEL_SHOTS+width+tag+'.png',timeout:25000})
  }
  await click('#fold-laser')
  assert.equal(await f.isVisible('#laserQuick'),false)
  assert(await f.isVisible('#fxBlack'))
  await click('#fold-movers')
  assert.equal(await f.isVisible('#moverSlot'),false)
  await capture('lights')
  await tab('layers')
  assert.equal(await f.locator('.gearRow').count(),num)
  assert(await f.evaluate(()=>[...document.querySelectorAll('.gearRow')].every(el=>{
   const i=Number(el.dataset.index)
   return el.closest('[data-dept]').dataset.dept===categoryOf(items[i].id)&&el.firstChild.textContent==='#'+(i+1)
  })))
  const lighting='[data-dept=Lighting]',rig='[data-dept=Rigging]'
  await click('#foldLists')
  assert.equal(await f.locator('.gearRow:visible').count(),0)
  assert.equal(await seen(),num)
  await capture('folded')
  await click('#foldLists')
  assert.equal(await f.locator('.gearRow:visible').count(),num)
  await f.press(lighting+' input','Space')
  assert(await f.evaluate(()=>!toggles.Lighting.checked&&!laserScene.beam.visible&&
   !s.getObjectByName('Proposed stop · visual only').visible&&items.every(t=>t.obj.visible===(categoryOf(t.id)!=='Lighting'))))
  await click('#fold-dept-lighting')
  assert.equal(await f.isVisible(lighting+' .gearRow'),false)
  await f.evaluate(()=>$('deskScroll').scrollTop=0)
  await capture('layers')
  await click(rig+' .only')
  assert(await f.evaluate(()=>items.some(t=>t.obj.visible)&&items.every(t=>t.obj.visible===(categoryOf(t.id)==='Rigging'))))
  await click('#hideGear')
  assert.equal(await seen(),0)
  await click('#showGear')
  assert.equal(await seen(),num)
  await f.evaluate(()=>toggles.Audio.click())
  assert.equal(await f.isChecked('[data-dept=Audio] input'),false)
  await click('[data-dept=Audio] .gearRow')
  assert(await f.evaluate(()=>selected>=0&&categoryOf(items[selected].id)==='Audio'&&items[selected].obj.visible))
  await click('[data-dept=Audio] input')
  assert.equal(await f.evaluate(()=>selected),-1)
  await click('#showGear')
  await tab('rig')
  await click('#fold-truss')
  assert.equal(await f.isVisible('#railList'),false)
  await click('#fold-bass')
  assert.equal(await f.isVisible('#bassStudy'),false)
  await tab('layout')
  const power=await f.evaluate(()=>laserScene.state())
  await f.press('#fold-floor','Space')
  assert.equal(await f.evaluate(()=>laserScene.state()),power)
  assert.equal(await f.isVisible('#snap'),false)
  await f.press('#fold-floor','Enter')
  assert(await f.isVisible('#snap'))
  await capture('layout')
  if(width>500){
   await click('#fold-catalog')
   assert.equal(await f.isVisible('#cards'),false)
   await click('#fold-catalog')
   await click('#panelToggle')
   await click('#fold-inspector')
   assert.equal(await f.isVisible('#placed'),false)
   await click('#panelToggle')
  }
  await tab('layers')
  await click('#hideGear')
  assert.equal(await snapshot(),unchanged)
  assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&$('deskScroll').scrollWidth<=$('deskScroll').clientWidth+1))
  f=await open(url)
  assert.equal(await f.getAttribute('#fold-laser','aria-expanded'),'false')
  assert.equal(await f.getAttribute('#fold-dept-lighting','aria-expanded'),'false')
  assert.equal(await seen(),num)
  assert.equal(await snapshot(),unchanged)
  await click('#fold-laser')
  await click('#fold-movers')
  assert(await f.isVisible('#moverSlot'))
  if(!local){
   f=await open(base)
   assert.equal(await f.getAttribute('#fold-dept-lighting','aria-expanded'),'true')
   await tab('layers')
   assert.equal(await f.locator('.gearRow').count(),0)
   await tab('lights')
   await click('#lzPlace')
   await f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
   await tab('layers')
   assert.equal(await f.locator('.gearRow').count(),2)
   await click('#hideGear')
   assert.equal(await seen(),0)
   f=await open(base)
   assert.equal(await seen(),2)
  }
  assert.deepEqual(errors,[])
  console.log(width,num,'items, desktop/phone folds, layers, selection and storage OK',local?'local':live?'live':'candidate')
  await p.close()
 }
}finally{await browser.close()}
