// Exercise both the new study and a previous floating-ball layout. Disposable contexts.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const url='https://nononsensephilly.com/staff/venue/?study=overhead'
const html=fs.readFileSync('staff/venue/index.html'),live=process.argv.includes('live')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const width of [1440,375]){
  const p=await browser.newPage({viewport:{width,height:900},hasTouch:width<500,isMobile:width<500})
  const errors=[]
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  p.setDefaultTimeout(20000)
  await p.route('**/*',r=>{
   if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'})
   if(r.request().url()!==url||r.request().method()!=='GET'){errors.push('unexpected request');return r.abort()}
   return live?r.continue():r.fulfill({body:html,contentType:'text/html'})
  })
  async function open(){
   assert((await (await p.goto(url)).body()).equals(html))
   await p.frameLocator('iframe').locator('#fold-laser').waitFor()
   return p.frames()[1]
  }
  let f=await open()
  const shot=async tag=>{
   if(process.env.RIG_SHOTS)await p.screenshot({path:process.env.RIG_SHOTS+width+tag+'.png'})
  }
  const linked=()=>f.evaluate(()=>{
   const t=items.find(t=>t.id==='mbt-disco'),rail=trussUnder(t)
   return !!rail&&Math.abs(rail.y-t.y-t.h-.2032)<1e-5&&cluster(items.indexOf(t)).size===8&&
    t.obj.getObjectByName('Ball hanger').visible&&$('fxReadout').textContent.match(/Ball hit/g)?.length===2
  })
  const read=()=>f.evaluate(()=>JSON.stringify([data(),storedNames]))
  const before=await read()
  assert(await linked())
  await shot('ball')
  await f.click('#fxPlay')
  for(const id of ['seeRoom','seeBath']){
   await f.click('#'+id)
   assert(await f.evaluate(()=>!walls.getObjectByName('FieldPartition').visible&&!walls.getObjectByName('Partition1').visible&&
    s.getObjectByName('Field boundary and pass-through').visible&&!!s.getObjectByName('Pass-through sill · estimate')&&
    !!s.getObjectByName('Field net · off limits')&&!!s.getObjectByName('WOMEN')&&!!s.getObjectByName('MEN')))
   await shot(id)
  }
  await f.click('#surveyReturn')
  await f.evaluate(()=>audienceView.returnTo({lights:true,x:11,z:-9,yaw:-1.53,pitch:0}))
  await shot('sill')
  await f.click('#deskPlan')
  assert(await f.evaluate(()=>walls.getObjectByName('FieldPartition').visible&&!s.getObjectByName('Field boundary and pass-through').visible))
  assert.equal(await read(),before)
  await f.click('[data-section=rig]')
  await f.click('#standSlot button[aria-label^=Lower]')
  assert(await linked())
  assert(await f.evaluate(()=>Math.abs(items.find(t=>t.id==='mbt-disco').y-2.8956)<.0001))
  await f.click('#undoBtn')
  assert.equal(await read(),before)
  await f.evaluate(()=>{applyLayout(storedNames[0][1]);record()})
  await f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
  const old=await read()
  assert(!await linked())
  f=await open()
  assert.equal(await read(),old)
  await f.click('[data-section=rig]')
  await f.click('#rigHang')
  assert(await linked())
  const result=await read(),[layout,names]=JSON.parse(result)
  assert.deepEqual(names.slice(0,2),JSON.parse(old)[1])
  assert.deepEqual(JSON.parse(names[2][1]),JSON.parse(old)[0])
  assert.deepEqual(JSON.parse(names[3][1]),layout)
  await f.click('#undoBtn')
  assert(!await linked())
  await f.click('#redoBtn')
  assert(await linked())
  await f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
  f=await open()
  assert.equal(await read(),result)
  assert(await linked())
  await f.click('#deskPlan')
  assert(await f.evaluate(()=>{
   const b=items.find(t=>t.id==='ladder'),t=unit('mbt-disco'),rect=m.getBoundingClientRect()
   const [x,z]=project(b.x,b.y,b.z)
   snapRig(t,-1,{clientX:x+rect.left,clientY:z+rect.top})
   return trussUnder(t)===b
  }))
  assert.deepEqual(errors,[])
  console.log(width,'linked, two hits, side rooms, snap, upgrade, snapshots, undo, reload OK',live?'live':'candidate')
  await p.close()
 }
}finally{await browser.close()}
