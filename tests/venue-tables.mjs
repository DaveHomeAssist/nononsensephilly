// From repo root: node tests/venue-tables.mjs [live]. Isolated browser storage.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const url='https://nononsensephilly.com/staff/venue/'
const html=fs.readFileSync('staff/venue/index.html')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 for(const width of [1440,375,320]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<500})
  const errors=[]
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  page.setDefaultTimeout(6000)
  await page.route('**/*',r=>{if(r.request().url().startsWith('https://nononsensephilly.com/staff/venue/vendor/'))return process.argv.includes('live')?r.continue():r.fulfill({path:'.'+new URL(r.request().url()).pathname,contentType:'text/javascript'});return r.request().url()!==url?r.abort():process.argv[2]==='live'?r.continue():r.fulfill({body:html,contentType:'text/html'})})
  assert((await (await page.goto(url)).body()).equals(html))
  const open=async()=>{
   await page.frameLocator('iframe').locator('#legendToggle').waitFor()
   return page.frames()[1]
  }
  let f=await open()
  const data=()=>f.evaluate(()=>data().items)
  const card=async id=>{
   if(width<500)await f.getByText('Equipment',{exact:true}).click()
   await f.click('[data-model="'+id+'"]')
  }
  const pixel=async (x,y,z)=>f.evaluate(([x,y,z])=>{
   const [u,v]=project(x,y,z),rect=m.getBoundingClientRect()
   return [rect.left+u,rect.top+v]
  },[x,y,z])
  const place=async(id,x,y,z)=>{
   await card(id)
   const [u,v]=await pixel(x,y,z)
   if(width<500)await page.touchscreen.tap(u,v)
   else await page.mouse.click(u,v)
  }
  await f.getByText('Plan',{exact:true}).click()
  await place('table',-1,0,0)
  const [t]=await data()
  assert(t,'table placed')
  await place('djm-a9',t.x,t.h,t.z)
  let gear=await data()
  assert.equal(gear[1]?.y,t.h)
  await f.click('#legendToggle')
  assert.match(await f.innerText('#mapLegend'),/#2.*DJM-A9.*on #1/)
  assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await f.click('#mapLegend button:has-text("Close")')
  if(width>500){
   await place('cdj-3000',t.x+.55,t.h,t.z)
   await place('cdj-3000',t.x-.55,t.h,t.z)
   assert.equal((await data()).length,4)
   const drag=async(a,b)=>{
    await page.mouse.move(...a);await page.mouse.down()
    await page.mouse.move(...b,{steps:7});await page.mouse.up()
   }
   await drag(await pixel(t.x+.84,t.h,t.z),await pixel(0,0,1.5))
   gear=await data()
   assert(Math.abs(gear[0].z-1.5)<.12)
   assert(gear.slice(1).every(o=>o.y===t.h&&Math.abs(o.z-gear[0].z)<.08))
   await f.click('#turnRight')
   assert((await data()).every(o=>o.angle===15))
   await f.click('#undoBtn')
   assert.deepEqual(await data(),gear)
   await f.evaluate(()=>selectItem(0))
   await f.click('#deleteBtn')
   assert.equal((await data()).length,4)
   await f.evaluate(()=>selectItem(1))
   await f.click('#detachBtn')
   await page.mouse.click(...await pixel(-2,0,-4))
   assert.equal((await data())[1].y,0)
   await f.locator('#tableActions button').filter({hasText:'Place on #1'}).click()
   assert.equal((await data())[1].y,t.h)
   await f.evaluate(()=>selectItem(0))
   const deck=await f.evaluate(()=>platform(ringData()))
   await drag(await pixel(gear[0].x+.84,t.h,gear[0].z),await pixel(deck.x,deck.h,deck.z))
   gear=await data()
   assert(gear.every(o=>o.anchor)&&gear[1].y===deck.h+t.h)
  }
  await f.waitForFunction(()=>document.getElementById('draftBadge').textContent==='Saved here')
  const before=await data()
  const [dl]=await Promise.all([page.waitForEvent('download'),f.click('#quickBackup')])
  const json=JSON.parse(fs.readFileSync(await dl.path()))
  assert.deepEqual(json.items,before)
  await page.reload();f=await open()
  assert.deepEqual(await data(),before)
  await f.click('#legendToggle')
  await f.getByRole('button',{name:/^#1 .*DJ table/}).click()
  await page.keyboard.press('r')
  assert((await data()).every(o=>o.angle===15))
  assert.deepEqual(errors,[])
  console.log(width,'passed')
  await page.close()
 }
}finally{await browser.close()}
