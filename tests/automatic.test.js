const {test}=require('node:test')
const assert=require('node:assert/strict')
const {ranked,autoCheck,correction,proposal,replacement}=require('../core')
const {comparePages}=require('../local')
const urls=['https://docs.example.org/rules','https://www.gov.uk/eta','https://example.org/fees','https://example.org/other']
const items=urls.map(url=>({url}))
const claim='A UK ETA costs £16.',quote='An ETA costs £20.'
const fee={url:urls[1],verdict:'changed',quote}
const date='2026-12-16'
test('rank uses docs, current government pages and claim terms',()=>{
 const options=ranked([{url:'https://www.reddit.com/fees'},{url:'https://www.gov.uk/government/news/old'},...items],claim)
 assert.equal(options[0].url,urls[1])
})
test('one fetch with at most three ranked URLs; response order is irrelevant',async()=>{
 let calls=0
 const out=await autoCheck(items,claim,async(u,b)=>{
  calls++;assert.equal(b.ttl,0);assert.deepEqual(b.urls,urls.slice(0,3))
  return {results:[{url:urls[2],text:quote},{url:urls[1],text:quote},{url:urls[0],text:quote,final_url:urls[3]}]}
 },async(c,texts)=>texts.map(()=>fee),()=>{})
 assert.equal(out.read,2);assert.equal(out.url,urls[1]);assert.equal(calls,1)
})
test('contradictory sources withhold the correction',async()=>{
 const out=await autoCheck(items,claim,async()=>({results:[{url:urls[0],text:claim},{url:urls[1],text:quote}]}),async()=>[{quote:claim,verdict:'supported'},fee],()=>{})
 assert.equal(out.conflict,true);assert.equal(out.verdict,'unclear');assert.equal(proposal(claim,out),null)
})
test('a snippet alone or a clipped quote cannot trigger a correction',async()=>{
 const out=await autoCheck(items,claim,async()=>({results:[{url:urls[1],text:'The old article said: '+quote}]}),async()=>[fee],()=>{})
 assert.equal(out.verdict,'unclear');assert.equal(proposal(claim,out),null)
})
test('same passage on two pages uses one model call and one classification',async()=>{
 let calls=0
 const out=await comparePages(claim,[quote,quote],async(c,rows)=>{calls++;assert.deepEqual(rows,[quote]);return [[.98,.01,.01]]})
 assert.equal(calls,1);assert.deepEqual(out.map(a=>a.verdict),['changed','changed'])
})
test('only the selected occurrence changes, prices keep the original wording',()=>{
 const line=claim+' '+claim,n=claim.length+1
 const edit=correction([line,'','Next'],0,{start:n,end:line.length},claim,claim,fee,date)
 assert.equal(edit.proposed,'A UK ETA costs £20.')
 assert.equal(edit.text.split('\n')[0],claim+' A UK ETA costs £20.')
 const lines=edit.text.split('\n')
 assert.equal(replacement(lines,0,'new evidence').end,0)
})
test('change only the version and skip qualified prices',()=>{
 const s='Django 6.0 supports Python 3.12, 3.13, and 3.14.'
 assert.equal(proposal('Django 6.0 supports Python 3.11.',{...fee,quote:s}),'Django 6.0 supports Python 3.12.')
 const q='The fee is £20 per application.'
 assert.equal(proposal(claim,{...fee,quote:q}),null)
})
test('no replacement for a stale range, supported claim, unsafe Markdown or multi-line selection',()=>{
 assert.equal(correction(['Changed'],0,{start:0,end:claim.length},claim,claim,fee,date),null)
 assert.equal(correction([claim],0,null,claim,claim,fee,date),null)
 assert.equal(proposal(claim,{...fee,quote:'![[injected]]'}),null)
 assert.equal(proposal(claim,{...fee,verdict:'supported'}),null)
})
test('stopping during fetch avoids comparison',async()=>{
 const controller=new AbortController()
 await assert.rejects(autoCheck(items,claim,async()=>{controller.abort();return {}},()=>assert.fail(),()=>{},controller.signal),/stopped/)
})
