import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../address-request.js', import.meta.url), 'utf8');
for (const scenario of ['invalid','success','not-notified','network-error']) {
  let handle, payload, calls=0, reset=false;
  const button={disabled:false}, status={textContent:''};
  const form={elements:{email:{value:'test@example.invalid'},website:{value:''}},reportValidity:()=>scenario!=='invalid',reset(){reset=true},addEventListener(type, fn){assert.equal(type,'submit');handle=fn},querySelector:s=>s==='button[type=submit]'?button:status};
  const context={document:{querySelectorAll:()=>[form]}, AbortSignal, fetch:async (url, options)=>{
    calls++; assert.equal(url,'https://nononsense-scores.vercel.app/api/request');
    payload=JSON.parse(options.body); assert.equal(payload.email,'test@example.invalid');
    assert.equal(payload.source,'afterjinx-address'); assert.match(payload.message,/venue address/);
    if(scenario==='network-error') throw new Error('offline');
    return {ok:true,json:async()=>({ok:true,notified:scenario==='success'})};
  }};
  vm.runInNewContext(source,context);
  await handle({preventDefault(){}});
  assert.equal(button.disabled,false);
  assert.equal(calls,scenario==='invalid'?0:1);
  assert.equal(reset,scenario==='success');
  if(scenario==='success') assert.match(status.textContent,/Request received/);
  if(scenario==='network-error'||scenario==='not-notified') assert.match(status.textContent,/could not be confirmed/);
}
console.log('Address request: validation, transactional request, confirmation and fallback passed (no real emails).');
