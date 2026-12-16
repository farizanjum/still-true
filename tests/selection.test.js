const {test}=require('node:test')
const assert=require('node:assert/strict')
const {passageChoices,passagePlan,sharedReads,autoCheck}=require('../core')
const {borderline,refine}=require('../groq')
const candidate='Mars has two moons.'
const preview=text=>passagePlan(passageChoices(text)).claims
test('triage skips fragments and private details while retaining named events and verified fields',()=>{
 const prose=['So is a teammate.', 'The API keys were sitting in the frontend.', 'They were all built by AI agents.', 'Here are the six.', 'The cost is fifteen minutes.', 'The service role key was in the browser.', '1. Who is allowed to read what data']
 const facts=['Avery Flores started Northstar with Orbit in March 2025.',candidate,'The default branch of demo/tools is legacy.','Django 6.0 supports Python 3.11.']
 const text=[...Array(8).fill(prose.join('\n')),...facts].join('\n')
 assert.deepEqual(preview(text).map(i=>i.text),facts)
})
test('pre-search Groq is bounded, only sees eligible entries, and cannot provide a replacement',async()=>{
 const list=passageChoices([candidate,'Django 6.0 supports Python 3.11.','Bring 2 bags.','Contact person@example.org today.','demo/tools has 900 stars.','The API keys were in the frontend.','A UK ETA costs £16.'].join('\n'))
 const items=borderline(list)
 assert.deepEqual(items.map(i=>i.text),[candidate])
 const keep=await refine(items,'test',null,async (key,prompt,data)=>{
  assert.deepEqual(data,[{id:0,text:candidate}])
  return {skip:[0],replacement:'Do something else.'}
 })
 assert.equal(keep.size,0)
 assert.equal(items[0].text,candidate)
 assert.equal(borderline(Array(40).fill(items[0])).length,24)
 await assert.rejects(refine(list,'test',null,()=>assert.fail()))
 await assert.rejects(refine(items,'test',null,async()=>({skip:[-1]})))
 const c=new AbortController()
 await assert.rejects(refine(items,'test',c.signal,async()=>{c.abort();return {skip:[]}}))
})
test('in-flight GitHub reads share one live result only within the current check',async()=>{
 let calls=0
 const request=async()=>++calls
 const body={urls:['https://api.github.com/repos/demo/repo']}
 const send=sharedReads()(request)
 assert.deepEqual(await Promise.all([send('fetch',body),send('fetch',body)]),[1,1])
 assert.equal(await sharedReads()(request)('fetch',body),2)
})
test('unrelated incident reports cannot become a finding via a local or second model',async()=>{
 const quote='AnotherCo disclosed a data breach on Friday.'
 const doc={text:quote,url:'https://example.org/news'}
 const r={quote,url:doc.url,verdict:'changed'}
 const result=await autoCheck([doc],'BlueCo disclosed a data breach on Thursday.',async()=>({results:[doc]}),async()=>[r],()=>{},null,async()=>r)
 assert.equal(result.verdict,'unclear')
})
