const {test}=require('node:test')
const assert=require('node:assert/strict')
const {parse,verify,block,replacement,check}=require('../core')
const url='https://obsidian.md/license'
const claim='Teams need a paid license.'
const original=claim+' [Source]('+url+')'
const quote='Obsidian is free for commercial use.'
const result={quote,verdict:'changed'}
const agent={result,status:'COMPLETED',run_id:'example'}
const page={results:[{url,text:'Policy\n\n'+quote}]}
test('one cited claim with a label or a raw link',()=>{
 for(const line of [original,'- '+claim+' '+url,claim+' <'+url+'>']) assert.deepEqual(parse(line),{claim,url})
 assert.equal(parse('[Teams](https://example.org/wiki/Test_(group)) need a license.').claim,claim.replace('paid ',''))
})
test('reject ambiguous, private, malformed and embedded credentials',()=>{
 for(const line of ['',original+' '+url, ' '+url, '> '+original,...['http://a.org','https://localhost','https://a.internal','https://10.0.0.2','https://[::1]','https://user:pw@site.org','file:///tmp/1'].map(u=>claim+' '+u)])assert.throws(()=>parse(line))
})
test('do not send signed URLs or credentials in links to retrieval services',()=>{
 for(const field of ['access_token','apiKey','X-Amz-Signature','sig','code','sessionId','%74oken','client_secret']){
  assert.throws(()=>parse(claim+' https://example.org/post?lang=en&'+field+'=placeholder'),/signed link/)
 }
 assert.equal(parse(claim+' https://example.org/post?lang=en#access_token=placeholder').url,'https://example.org/post?lang=en')
})
test('a live page is required before the agent is called',async()=>{
 let calls=0
 await assert.rejects(check(parse(original),async()=>{calls++;return {errors:[{}]}}))
 assert.equal(calls,1)
})
test('request goes only to TinyFish, with no note context',async()=>{
 let calls=[]
 let r=await check(parse(original),async(u,b)=>{calls.push([u,b]);return calls.length===1?page:agent},undefined,undefined,async()=>{})
 assert.equal(calls[0][0],'https://api.fetch.tinyfish.ai')
 assert.equal(calls[0][1].ttl,0)
 assert.equal(calls[1][0],'https://agent.tinyfish.ai/v1/automation/run-async')
 assert.deepEqual(calls[1][1].output_schema.properties.verdict.enum,['supported','changed','unclear'])
 assert.equal(calls[2][0],'https://agent.tinyfish.ai/v1/runs/example?screenshots=none&html=none')
 assert.equal(calls[1][1].url,url)
 assert(calls[1][1].goal.includes(claim))
 assert.equal(r.verdict,'changed')
 assert.equal(r.quote,quote)
})
test('match whitespace, retain punctuation, require case',()=>{
 assert.equal(verify(agent,{results:[{url,text:quote.replace(' ','\n  ')}]},url).verdict,'changed')
 for(const q of [quote.toLowerCase(),quote.slice(0,5),'Teams need a paid license.',quote+'!','',null])
 assert.equal(verify({...agent,result:{quote:q,verdict:'supported'}},page,url).verdict,'unclear')
})
test('handles positive, ambiguous and malformed verdicts',()=>{
 for(const verdict of ['supported','unclear','invalid'])assert.equal(verify({...agent,result:{quote,verdict}},page,url).verdict,verdict==='supported'?verdict:'unclear')
 assert.equal(verify({...agent,result:'not json'},page,url).quote,'')
 assert.throws(()=>verify({...agent,status:'FAILED'},page,url))
 assert.throws(()=>verify(agent,{results:[{url,text:quote,final_url:'https://example.org'}]},url))
})
test('recheck replaces one adjacent callout without touching surrounding lines',()=>{
 let lines=['# Renewal','',original,'','Keep this.']
 function apply(verdict){
  const edit=replacement(lines,2,block({quote,verdict},url,'2026-12-16'))
  lines.splice(2,edit.end-1,...edit.text.split('\n'))
 }
 apply('changed');apply('supported')
 assert.equal(lines.length,9);assert.equal(lines[2],original)
 assert.equal(lines.at(-1),'Keep this.');assert.equal(lines[4],'> [!success] Still True? · Still supported')
 assert.equal(lines[6],'> [Open source](<'+url+'>) · TinyFish · 2026-12-16')
})
test('a user callout is preserved and page embeds are inert',()=>{
 const old=['note','','> [!note] Keep','> body']
 const edit=replacement(old,0,block({verdict:'changed',quote:'![[private]]\n<script>'},url,'2026-12-16'))
 assert.equal(edit.end,0);assert(!edit.text.includes('![['));assert(!edit.text.includes('<script>'))
})


test('preserve arithmetic, identifiers and approximate amounts',()=>{
 for(const text of ['The sync API allows 5*10 calls.','Release 2_5 is valid.','Budget is ~50 dollars.'])assert.equal(parse(text+' '+url).claim,text)
})
test('never turn a partial quote into a positive or negative finding',()=>{
 const text='The app is no longer free for commercial use.'
 for(const quote of ['free for commercial use.','The app is no longer'])
  assert.equal(verify({...agent,result:{verdict:'supported',quote}},{results:[{url,text}]},url).verdict,'unclear')
 const valid='This is a complete sentence.'
 assert.equal(verify({...agent,result:{verdict:'supported',quote:valid}},{results:[{url,text:text+' '+valid+' Next sentence.'}]},url).verdict,'supported')
})
test('transient reads retry the same run without starting another',async()=>{
 const ids=[],list=[null,'PENDING','RUNNING','COMPLETED']
 const r=await require('../core').waitForRun('run_11',async u=>{
  ids.push(u);const status=list.shift()
  if(!status)throw Error('offline')
  return {status,run_id:'run_11'}
 },undefined,async()=>{})
 assert.equal(r.status,'COMPLETED');assert.equal(ids.length,4);assert.equal(new Set(ids).size,1)
})
test('closing a check requests cancellation once',async()=>{
 const c=new AbortController(),calls=[]
 await assert.rejects(require('../core').waitForRun('run_12',async u=>calls.push(u),c.signal,async()=>c.abort()))
 assert.deepEqual(calls,['https://agent.tinyfish.ai/v1/runs/run_12/cancel'])
})
test('invalid run IDs cannot influence destinations',async()=>{
 let n=0
 await assert.rejects(require('../core').waitForRun('../x',async()=>{n++}))
 assert.equal(n,0)
})
