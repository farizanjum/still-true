const test=require('node:test')
const assert=require('node:assert/strict')
const {candidates,localDecision}=require('../local')
const {check,block,replacement}=require('../core')
const url='https://example.org/fees'
const claim='A studio membership costs money.'
const quote='Studio membership costs money after the trial.'
test('skips unrelated sentences, repeats, links and fragments',()=>{
  const text=[quote,quote,'An unrelated sentence.','Studio membership costs','[Studio membership costs](https://example.org).'].join('\n')
  assert.deepEqual(candidates(claim,text).map(r=>r.text),[quote])
})
test('abstains on weak scores, no evidence or opposite decisions', async()=>{
  const unsure={verdict:'unclear',quote:''}
  assert.deepEqual(await localDecision(claim,quote,async()=>[[.04,.89,.07]]),unsure)
  assert.deepEqual(await localDecision(claim,'No matching sentence.',()=>assert.fail()),unsure)
  assert.deepEqual(await localDecision(claim,quote+' Studio membership never costs money.',async()=>[[0,.99,.01],[.97,.01,.02]]),{...unsure,conflict:true})
})
test('local check sends only a fresh URL request and validates the resulting quote',async()=>{
  let calls=0
  const result=await check({url,claim},async(endpoint,body)=>{
    calls++
    assert.equal(endpoint,'https://api.fetch.tinyfish.ai')
    assert.equal(body.ttl,0)
    assert.deepEqual(body.urls,[url])
    assert.ok(!JSON.stringify(body).includes(claim))
    return {results:[{url,text:quote}]}
  },undefined,undefined,undefined,(c,text)=>localDecision(c,text,async()=>[[.01,.98,.01]]))
  assert.equal(calls,1)
  assert.equal(result.local,true)
  assert.equal(result.verdict,'supported')
  assert.equal(result.quote,quote)
})
test('switching between local and cloud replaces the prior result',()=>{
  for(const local of [true,false]){
    const make=mode=>block({local:mode,quote,verdict:'supported'},url,'2026-12-16')
    const lines=[claim,'',...make(local).split('\n'),'','Next section']
    const next=replacement(lines,0,make(!local))
    assert.equal(next.end,4)
    assert.equal(next.text,claim+'\n\n'+make(!local))
    assert.equal(lines[next.end+2],'Next section')
  }
})
