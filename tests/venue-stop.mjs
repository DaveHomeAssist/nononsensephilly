// Run from the repository root with node tests/venue-stop.mjs
// Planned beam stop on an ordinary map: place, test a tilt, edit, undo, reload, back up. Simulation only.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const base='https://nononsensephilly.com',b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
async function open(options,query=''){
 const p=await b.newPage(options),errors=[];p.setDefaultTimeout(30000)
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==base||r.request().method()!=='GET')return r.abort()
  return r.fulfill({path:'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')})
 })
 const go=async()=>{await p.goto(base+'/staff/venue/'+query);await p.frameLocator('iframe').locator('[data-section=sets]').waitFor();return p.frames()[1]}
 return {p,errors,go,f:await go()}
}
const saved=f=>f.waitForFunction(()=>$('draftBadge').textContent==='Saved here')
const see=f=>f.evaluate(()=>({laser:data().setup.laser,problem:laserScene.problem(),report:laserScene.report(),note:$('note').textContent,
 checks:$('lzChecks').textContent,visible:s.getObjectByName('Proposed stop · visual only').visible,edit:!$('lzStopEdit').hidden,fit:$('lzFit').hidden?'':$('lzFit').textContent}))
const click=(f,id)=>f.evaluate(id=>$(id).click(),id)
const set=(f,id,v)=>f.evaluate(([id,v])=>{const e=$(id);e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))},[id,v])
try{
 for(const phone of [false,true]){
  const o=await open({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,isMobile:phone});let f=o.f
  await f.evaluate(()=>showDesk('laser'));await click(f,'lzPlace')
  let v=await see(f)
  assert(v.problem&&!v.visible&&!v.edit);assert.match(v.report,/No beam stop on this map/)
  await click(f,'lzFind');assert.match((await see(f)).note,/Place a planned beam stop first/)

  await click(f,'lzStopPlace');v=await see(f)
  assert(v.laser.stop&&v.visible&&v.edit,v.note)
  const first=v.laser.stop
  // A full-size fan cannot stay 10 ft up and under this ceiling, so a smaller size is offered, not applied.
  await click(f,'lzFind');v=await see(f)
  assert(v.fit,v.note);assert.equal(v.laser.size,1)
  await click(f,'lzFit');v=await see(f)
  assert.equal(v.problem,false,v.report);assert(v.laser.size<1&&!v.fit)
  for(const text of [v.report,v.note,v.checks])assert.match(text,/not clearance to run/)
  assert.match(v.report,/Keep real laser off/)
  await click(f,'lzFind');v=await see(f);assert.match(v.note,/Modeled tilt/);assert.equal(v.problem,false)
  const good=v.laser

  // Every beam lands on the panel, by an independent hit test.
  assert(await f.evaluate(()=>{
   const st=data().setup.laser,q=st.stop,t=items.find(t=>t.id==='lasercube-2w'),o=LaserSim.origin(t),d=LaserSim.aimer(t,st),walls=laserScene.solids()
   for(let k=0;k<24;k++)for(const p of LaserSim.frame(st.pattern,k/24))if(LaserSim.lit(p)){
    const at=LaserSim.cast(o,d(p[0],p[1]),walls).at
    if(at[1]<Math.max(3.048,q.y)-1e-6||at[1]>q.y+q.h+1e-6||Math.hypot(at[0]-q.x,at[2]-q.z)>q.w/2+.06)return false
   }
   return true
  }))

  // Off the panel fails again. Undo brings the fit back.
  await set(f,'lz-tilt',12);v=await see(f);assert(v.problem);assert.match(v.report,/miss the planned stop|Low path/)
  await f.evaluate(()=>undoBtn.click());assert.deepEqual((await see(f)).laser,good)
  // Edits stay on a wall and under the ceiling.
  await click(f,'lzStopL');assert.notDeepEqual((await see(f)).laser.stop,good.stop)
  await click(f,'lzStopR');assert.deepEqual((await see(f)).laser.stop,good.stop)
  await set(f,'lz-stopH',10);v=await see(f);assert.match(v.note,/past the ceiling/);assert.deepEqual(v.laser.stop,first)
  await set(f,'lz-stopW',20)
  for(let i=0;i<80;i++)await click(f,'lzStopL')
  v=await see(f);assert.match(v.note,/No solid wall/)
  await f.evaluate(st=>{const now=data();now.setup.laser=st;applyLayout(now);record()},good)
  assert.deepEqual((await see(f)).laser,good)
  assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight))
  if(process.env.SHOTS){
   await click(f,'lzArm');await click(f,'lzOn');await o.p.waitForTimeout(500)
   await f.evaluate(()=>$('lzStop').scrollIntoView({block:'center'}));await o.p.screenshot({path:process.env.SHOTS+'stop-'+(phone?'phone':'desk')+'.png'})
  }

  // Reload and backup keep it. Bad stops are refused. Files without one still open.
  await saved(f);f=await o.go();v=await see(f);assert.deepEqual(v.laser,good);assert.equal(v.problem,false)
  const file=await f.evaluate(()=>data())
  const load=async x=>{
   await f.evaluate(()=>{$('note').textContent=''});await f.locator('#upload').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(x))})
   await f.waitForFunction(()=>$('note').textContent);return f.evaluate(()=>$('note').textContent)
  }
  for(const bad of [{...good.stop,w:99},{...good.stop,angle:12},{...good.stop,x:null},'x'])
   assert.match(await load({...file,setup:{...file.setup,laser:{...good,stop:bad}}}),/Import rejected/)
  assert.deepEqual((await see(f)).laser,good)
  const {stop,...plain}=good
  assert.match(await load({...file,setup:{...file.setup,laser:plain}}),/Loaded/)
  v=await see(f);assert.deepEqual(v.laser,plain);assert(v.problem&&!v.visible)
  await f.evaluate(()=>undoBtn.click());assert.deepEqual((await see(f)).laser,good)
  await click(f,'lzStopOff');v=await see(f);assert(!('stop' in v.laser)&&!v.visible&&!v.edit)
  assert.deepEqual(o.errors,[]);await o.p.close();console.log(phone?'phone OK':'desktop OK')
 }
 // The study keeps its own fixed proposal and shows no stop controls.
 const o=await open({viewport:{width:1440,height:900}},'?study=overhead')
 assert(await o.f.evaluate(()=>$('lzStop').hidden&&!laserScene.problem()&&laserScene.path().low>3.048&&!data().setup.laser.stop))
 assert.deepEqual(o.errors,[]);console.log('study OK')
}finally{await b.close()}
