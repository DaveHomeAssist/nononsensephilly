// Fresh contexts only. Verify Night is a copy and undo/redo preserve the camera.
import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const url='https://nononsensephilly.com/staff/venue/',html=fs.readFileSync('staff/venue/index.html')
const live=process.argv.includes('live')
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const width of [1550,375]){
  const p=await b.newPage({viewport:{width,height:920},hasTouch:width===375,isMobile:width===375})
  p.setDefaultTimeout(30000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await p.route('**/*',r=>{
   if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'})
   if(r.request().url()!==url||r.request().method()!=='GET'){errors.push('Unexpected request');return r.abort()}
   return live?r.continue():r.fulfill({body:html,contentType:'text/html'})
  })
  async function open(){
   const response=await p.goto(url)
   assert((await response.body()).equals(html))
   await p.frameLocator('iframe').locator('[data-section=sets]').waitFor()
   return p.frames()[1]
  }
  let f=await open()
  const saved=()=>f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
  const read=()=>f.evaluate(()=>JSON.stringify([data(),storedNames]))
  const camera=()=>f.evaluate(()=>JSON.stringify([a,e,z,focus.toArray(),audienceView.remember(),c.position.toArray(),c.top,inspecting]))
  const night=()=>f.evaluate(()=>roomNight.enabled)
  const key=shortcut=>p.keyboard.press(shortcut)
  await f.click('[data-section=sets]')
  await f.click('#viewB');await f.click('#useSet');await saved()
  const [base,names]=JSON.parse(await read())
  await f.click('#nightGo');await saved()
  const before=await read(),[scene,copies]=JSON.parse(before)
  assert.deepEqual(scene.items,base.items)
  assert(scene.setup.roomNight);assert.deepEqual(copies.slice(0,names.length),names)
  assert.deepEqual(JSON.parse(copies.at(-2)[1]),base)
  assert.deepEqual(JSON.parse(copies.at(-1)[1]),scene)
  const check=()=>f.evaluate(()=>{
   const obj=name=>s.getObjectByName(name),g=obj('Room 2 guests')
   return [g.userData.roles.filter(r=>r==='In line').length,g.userData.roles.filter(r=>r==='Dancer').length,
    g.userData.roles.includes('DJ'),g.userData.roles.includes('Pickup'),g.visible,
    obj('Field uplights').visible,obj('Second DJ lighting').visible,obj('Restricted turf').material.color.getHex()!==0x579639,
    $('lzHouse').checked,$('fxPlay').getAttribute('aria-pressed'),!!audienceView.remember()?.roomParty]
  })
  assert.deepEqual(await check(),[3,6,true,true,true,true,true,true,false,'true',true])
  const pose=()=>f.evaluate(()=>Array.from(s.getObjectByName('Room 2 guests').children[0].instanceMatrix.array.slice(600,720)))
  const initial=await pose()
  await f.waitForFunction(m=>s.getObjectByName('Room 2 guests').children[0].instanceMatrix.array.subarray(600,720).some((x,i)=>x!==m[i]),initial)
  const eye=await camera()
  if(process.env.NIGHT_SHOTS){
   const dl=p.waitForEvent('download');await f.click('#setFrame')
   await (await dl).saveAs(process.env.NIGHT_SHOTS+width+'.png')
  }
  await f.click('#nightGo')
  assert.equal(await read(),before)
  await key('Meta+z');assert(!await night());assert.equal(await camera(),eye)
  await key('Meta+Shift+z');assert(await night());assert.equal(await camera(),eye)
  await f.click('#fxPlay')
  const still=await pose()
  await f.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  assert.deepEqual(await pose(),still)
  await f.click('#lzCrowd');assert(!(await check())[4]);await f.click('#lzCrowd')
  await f.click('#lzHouse');assert(!(await check())[7]);await f.click('#lzHouse')
  await f.click('#fxBlack');assert(await f.evaluate(()=>!roomNight.motion.getObjectByName('Room 2 effects').visible))
  await f.click('#fxBlack');await f.click('#eyeOut')
  for(const mode of ['plan','orbit','inspection']){
   await f.evaluate(mode=>{
    resetView(mode==='plan')
    if(mode==='inspection'){selectItem(0);locate(true)}
    else{jumpTo(9.2,-8.3,2.4);zoom(1.28)}
   },mode)
   const view=await camera()
   for(const command of ['Control+z','Control+Shift+z','Meta+z','Meta+Shift+z','undoBtn','redoBtn']){
    if(command.includes('+'))await key(command)
    else await f.evaluate(id=>$(id).click(),command)
    assert.equal(await night(),command.includes('Shift')||command==='redoBtn',command)
    assert.equal(await camera(),view,mode+' '+command)
   }
  }
  await saved()
  f=await open();assert.equal(await read(),before)
  await f.click('[data-section=sets]');await f.click('#nightGo')
  assert.deepEqual(await check(),[3,6,true,true,true,true,true,true,false,'true',true])
  assert.equal(await read(),before)
  assert.deepEqual(errors,[])
  console.log(width,'night, movement, lighting, copy, undo/redo camera and reload OK',live?'live':'candidate')
  await p.close()
 }
}finally{await b.close()}
