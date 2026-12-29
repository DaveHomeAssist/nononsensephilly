// Run from the repository root with node tests/venue-backup.mjs
// Backup carries named snapshots, older files still open, item tags stay hidden after a resize,
// and gear cards stay readable on touch screens. Disposable profiles only.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const base='https://nononsensephilly.com',url=base+'/staff/venue/'
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[]
async function open(options={},query=''){
 const p=await b.newPage({viewport:{width:1440,height:900},...options})
 p.setDefaultTimeout(30000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==base||r.request().method()!=='GET')return r.abort()
  return r.fulfill({path:'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')})
 })
 await p.goto(url+query)
 await p.frameLocator('iframe').locator('[data-section=sets]').waitFor()
 return [p,p.frames()[1]]
}
const saved=f=>f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
const read=f=>f.evaluate(()=>({plan:data(),names:storedNames,undo:undoStack.length}))
const note=f=>f.evaluate(()=>$('note').textContent)
async function add(f,x,name){
 await f.evaluate(([x,name])=>{
  const now=data();now.items.push({...unit('table'),x,z:0});applyLayout(now);record()
  if(name){titleBox.value=name;snapshot()}
 },[x,name])
}
async function backup(p,f,selector='#quickBackup'){
 const [file]=await Promise.all([p.waitForEvent('download'),f.evaluate(s=>document.querySelector(s).click(),selector)])
 return fs.readFileSync(await file.path(),'utf8')
}
async function load(f,text){
 await f.evaluate(()=>{$('note').textContent=''})
 await f.locator('#upload').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from(text)})
 await f.waitForFunction(()=>$('note').textContent)
 return note(f)
}
try{
 // Backup, then restore into a clean profile.
 const [p,f]=await open()
 await add(f,-3,'One');await add(f,1,'Two <b>');await add(f,4)
 await saved(f)
 const source=await read(f),text=await backup(p,f),file=JSON.parse(text)
 assert.match(await note(f),/2 snapshots/)
 assert.equal(file.version,2)
 assert.deepEqual(file.items,source.plan.items)
 assert.deepEqual(file.snapshots.map(s=>[s.name,s.layout]),source.names)
 // The JSON button in Files writes the same file.
 assert.equal(await backup(p,f,'[onclick="downloadJSON()"]'),text)

 const [q,g]=await open()
 assert.match(await load(g,text),/2 snapshots restored/)
 await saved(g)
 let now=await read(g)
 assert.deepEqual(now.plan,source.plan);assert.deepEqual(now.names,source.names)
 await q.reload();await q.frameLocator('iframe').locator('[data-section=sets]').waitFor()
 const h=q.frames()[1];now=await read(h)
 assert.deepEqual(now.plan,source.plan);assert.deepEqual(now.names,source.names)
 await h.evaluate(()=>{saved.selectedIndex=0;restoreNamed()})
 assert.deepEqual((await read(h)).plan,JSON.parse(source.names[0][1]))

 // The same backup again adds nothing. A different layout under a used name is kept beside it.
 await load(h,text);assert.deepEqual((await read(h)).names,source.names)
 const clash=structuredClone(file);clash.snapshots=[{name:'One',layout:source.names[1][1]}]
 for(let i=0;i<2;i++)await load(h,JSON.stringify(clash))
 now=await read(h)
 assert.deepEqual(now.names,[...source.names,['One (2)',source.names[1][1]]])

 // Files saved before snapshots were included load as before and leave snapshots alone.
 const old=structuredClone(file);delete old.snapshots
 assert.equal(await load(h,JSON.stringify(old)),'Loaded · check flagged positions')
 assert.deepEqual((await read(h)).names,now.names)

 // Damaged files change nothing.
 const before=await read(h)
 for(const bad of [text.slice(0,500),'null','[]',...[{},[1],[{name:'x'}],[{name:'',layout:'{}'}],[{name:'x',layout:{}}]].map(snapshots=>JSON.stringify({...file,items:[],snapshots})),JSON.stringify({...clash,version:9,snapshots:[{name:'New',layout:source.names[0][1]}]})]){
  assert.match(await load(h,bad),/Import rejected/,bad.slice(0,60))
  assert.deepEqual(await read(h),before)
 }
 // A snapshot that cannot open is reported, and the rest is restored.
 const partial={...file,snapshots:[{name:'Good',layout:source.names[0][1]},{name:'Broken',layout:'{"version":2}'}]}
 assert.match(await load(h,JSON.stringify(partial)),/1 snapshot restored · 1 unreadable/)
 assert.equal((await read(h)).names.at(-1)[0],'Good')

 // An unreadable snapshot list is never presented as a full backup.
 await h.evaluate(()=>{titleBox.disabled=true})
 assert.equal('snapshots' in JSON.parse(await backup(q,h)),false)
 assert.match(await note(h),/Snapshots unavailable/i)
 const keep=(await read(h)).names
 assert.match(await load(h,JSON.stringify({...file,snapshots:[{name:'Later',layout:source.names[0][1]}]})),/not restored/)
 assert.deepEqual((await read(h)).names,keep)
 await p.close();await q.close()
 console.log('backup, restore, older files, damaged files OK')

 // Item and room tags stay out of a walk view through window resizes.
 const [w,k]=await open({},'?study=overhead')
 await k.click('[data-section=sets]');await k.click('#nightGo');await saved(k)
 const tagCount=()=>k.evaluate(()=>tags.filter(([e])=>!e.hidden&&getComputedStyle(e).display!=='none').length)
 assert.equal(await tagCount(),0)
 for(const width of [1300,1100,1042,1040,1000,1040,1042,1100,1300,1440]){
  await w.setViewportSize({width,height:900});await w.waitForTimeout(300)
  assert.equal(await tagCount(),0,'tags after resize to '+width)
 }
 await w.close();console.log('resize OK')

 // Gear cards on touch screens.
 for(const [width,height] of [[320,840],[375,812],[390,844],[768,1024]]){
  const [t,n]=await open({viewport:{width,height},hasTouch:true,isMobile:true})
  await n.locator('button:text-is("Equipment")').tap()
  await n.locator('[data-model]').first().waitFor()
  const cards=await n.evaluate(()=>[...document.querySelectorAll('#cards button')].map(c=>({cut:c.scrollHeight-c.clientHeight,h:c.offsetHeight})))
  assert(cards.length>30)
  assert.deepEqual(cards.filter(c=>c.cut>1||c.h<44),[],width+' px')
  if(process.env.SHOTS)await t.screenshot({path:process.env.SHOTS+'gear-'+width+'.png'})
  await t.close()
 }
 console.log('touch gear cards OK')
 assert.deepEqual(errors,[])
}finally{await b.close()}
