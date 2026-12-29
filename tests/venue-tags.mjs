// Run from the repository root with node tests/venue-tags.mjs
// Map tags: numbers match the Legend on the flat plan, 3D stays clear, nothing overlaps or is cut off.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const base='https://nononsensephilly.com',b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const [width,height] of [[1440,900],[1040,800],[390,844],[320,840]]){
  const phone=width<500,p=await b.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone})
  p.setDefaultTimeout(30000)
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(u.origin!==base||r.request().method()!=='GET')return r.abort()
   return r.fulfill({path:'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')})
  })
  await p.goto(base+'/staff/venue/?study=overhead')
  await p.frameLocator('iframe').locator('[data-section=sets]').waitFor()
  const f=p.frames()[1]
  await f.waitForFunction(()=>window.tagBoxes)
  const look=()=>f.evaluate(()=>{
   const {rooms,numbers}=tagBoxes,all=[...rooms,...numbers],r=m.getBoundingClientRect(),n=$('mapNav').getBoundingClientRect()
   if(n.width)all.push({x:n.left+n.width/2-r.left,y:n.top+n.height/2-r.top,w:n.width,h:n.height,str:'buttons'})
   const bad=[]
   all.forEach((p,i)=>{
    if(p.str!=='buttons'&&(p.x-p.w/2<0||p.x+p.w/2>r.width+.5||p.y-p.h/2<0||p.y+p.h/2>r.height+.5))bad.push('cut off '+(p.str||i))
    all.slice(i+1).forEach((q,j)=>{if(Math.abs(p.x-q.x)<(p.w+q.w)/2&&Math.abs(p.y-q.y)<(p.h+q.h)/2)bad.push('overlap '+(p.str||i)+' / '+(q.str||i+1+j))})
   })
   return {bad,numbers:numbers.map(t=>t.str),count:items.length,shown:tags.filter(([e])=>!e.hidden).map(([e])=>e.textContent)}
  })
  const everyNumber=v=>assert.deepEqual(v.numbers.join(' ').split(' ').map(Number).sort((x,y)=>x-y),Array.from({length:v.count},(_,i)=>i+1))
  const exits=v=>{for(const name of ['FIRE EXIT','EVENT ENTRANCE'])assert(v.shown.includes(name),width+' '+name)}

  await f.evaluate(()=>resetView(true))
  let v=await look();assert.deepEqual(v.bad,[],width+' plan');everyNumber(v);exits(v)
  await f.evaluate(()=>resetView(false))
  v=await look();assert.deepEqual(v.bad,[],width+' 3D');assert.deepEqual(v.numbers,[]);exits(v)
  await f.evaluate(()=>{selectItem(5);draw()})
  v=await look();assert.deepEqual(v.bad,[]);assert.deepEqual(v.numbers,['6 · Large tripod'])
  await f.evaluate(()=>{selectItem(-1);$('itemLabels3d').click()})
  v=await look();assert.deepEqual(v.bad,[],width+' 3D numbers');everyNumber(v)
  await f.evaluate(()=>$('itemLabels3d').click())
  // Typed notes stay in both views.
  await f.evaluate(()=>{const now=data();now.items.push({...unit('note'),x:0,z:-6,text:'Keep clear'});applyLayout(now);record();resetView(false)})
  assert.deepEqual((await look()).numbers,['Keep clear'])
  await f.evaluate(()=>historyStep(-1))
  await p.setViewportSize({width:width-40,height});await p.waitForTimeout(400)
  v=await look();assert.deepEqual(v.bad,[]);assert.deepEqual(v.numbers,[])
  // The crew sheet still carries every number, even when exported from 3D.
  await f.evaluate(()=>{window.sheet=null;const old=draw;draw=()=>{old();if(e>1.56)sheet=tagBoxes.numbers.map(t=>t.str)}})
  const [file]=await Promise.all([p.waitForEvent('download'),f.evaluate(()=>printPlan())])
  assert.equal(fs.readFileSync(await file.path()).subarray(1,4).toString(),'PNG')
  if(process.env.SHOTS)await file.saveAs(process.env.SHOTS+'sheet-'+width+'.png')
  everyNumber({numbers:await f.evaluate(()=>sheet),count:v.count})
  assert.deepEqual((await look()).numbers,[])
  // Walk views carry no tags.
  await f.evaluate(()=>$('fxCrowd').click())
  v=await look();assert.deepEqual([v.shown,v.numbers],[[],[]])
  assert.deepEqual(errors,[]);console.log(width,'tags OK');await p.close()
 }
}finally{await b.close()}
