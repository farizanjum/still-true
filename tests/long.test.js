const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {correction,passageChoices,searchQuery,batchEdits,autoCheck,scanClaims,proposal,fullPassage}=require('../core')
const groq=require('../groq')
const note=fs.readFileSync(path.join(__dirname,'../examples/Friday demo night.md'),'utf8').trim().replace(/\r/g,'')
const sentence=note.split('\n')[2]
const movie='In India, Avengers: Doomsday will witness a theatrical release on December 17, 2026 - a day ahead of its world premiere.'
const game='***Cyberpunk 2077*** is a 2020 action role-playing game developed by CD Projekt Red and published by CD Projekt.'
const year=new Date().getFullYear()
const fixture=async (claim,...texts)=>{
  const results=texts.map((text,i)=>({text,url:'https://example.org/page'+i}))
  return autoCheck(results,claim,async()=>({results}),()=>assert.fail('unexpected model call'),()=>{})
}
test('500 words scanned locally, with claims at the beginning, middle and end',()=>{
  assert.equal(note.split(/\s+/).length,500)
  const selected=passageChoices(note).filter(i=>i.likely)
  assert.equal(selected.length,5)
  for(const i of selected)assert.equal(note.split('\n')[i.line].slice(i.start,i.end),i.text)
  for(const term of ['doomsday','cyberpunk','Django','UK ETA','skydive'])assert(selected.some(i=>i.text.includes(term)))
})
test('lowercase independent claims use two neutral searches and preserve their offsets',async()=>{
  const items=passageChoices(sentence)
  assert.equal(items.length,2)
  const [a,b]=items
  assert(!/20th|rockstar|cyberpunk/i.test(searchQuery(a.input.claim)))
  assert.equal(searchQuery(b.input.claim),'cyberpunk 2077 game developer')
  const first=await fixture(a.input.claim,movie.replace('2026',String(year)))
  const second=await fixture(b.input.claim,game)
  assert.match(first.answer,/Avengers: Doomsday.*India.*December 17/)
  assert.equal(second.answer,'Cyberpunk 2077 was developed by CD Projekt Red.')
  const rows=[{item:a,result:first},{item:b,result:second}]
  const edited=batchEdits(sentence,rows,'2026-12-16')
  assert.equal(edited,sentence.replace('20th','17th').replace('rockstar','cd projekt red'))
  assert(!edited.includes('rockstar'))
  assert(batchEdits(sentence,rows.slice(0,1),'2026-12-16').endsWith(b.text))
})
test('release date keeps geography, rejects speculation and conflicts, and supports day-first format',async()=>{
  const claim='Nova is releasing on 20th of Dec 2026 in Finland.'
  for(const text of ['Nova releases in Canada on December 19, 2026.','Nova was originally released in Finland on December 12, 2026.','Nova might release in Finland on December 19, 2026.','Nova releases in Finland on December 19, 2025.']){
    assert.equal((await fixture(claim,text)).verdict,'unclear',text)
  }
  const supported='Nova releases in Finland on 20 December 2026.'
  assert.equal((await fixture(claim,supported)).verdict,'supported')
  const conflict=await fixture(claim,'Nova releases in Finland on 17 December 2026.','Nova releases in Finland on 18 December 2026.')
  assert.equal(conflict.conflict,true)
  assert.equal(proposal(claim,conflict),null)
})
test('developer differs from publisher and questions do not rewrite the note',async()=>{
  const question='Who developed Cyberpunk 2077?'
  const answer=await fixture(question,game)
  assert.equal(answer.verdict,'answered')
  assert.equal(proposal(question,answer),null)
  const unrelated=await fixture(question,'Cyberpunk 2077 was published by CD Projekt.')
  assert.equal(unrelated.verdict,'unclear')
  const film=await fixture('Nova was directed by Alex King.','Nova was directed by Julia Smith.')
  assert.equal(film.answer,'Nova was directed by Julia Smith.')
})
test('front matter, code, existing citations, private data and tasks are not preselected',()=>{
  const sample='---\nOwner is private.\n---\n~~~js\nThis is code.\n~~~\n- [ ] AI costs money.\n> Jane is a writer.\nMy password is private.\nEmail me@example.org today.\nThe price is £16.'
  const choices=passageChoices(sample)
  assert.deepEqual(choices.filter(i=>i.likely).map(i=>i.text),['The price is £16.'])
  assert.equal(choices.filter(i=>i.sensitive).length,2)
})
test('two concurrent jobs at most, deduplication, partial failure and cancellation',async()=>{
  const items=passageChoices('Alpha is an app.\nBeta is an app.\nAlpha is an app.\nGamma is an app.\nDelta is an app.')
  let count=0,active=0,max=0
  const rows=await scanClaims(items,async({claim})=>{
    count++;active++;max=Math.max(max,active)
    await new Promise(r=>setImmediate(r));active--
    if(claim.startsWith('Beta'))throw Error('unavailable')
    return {verdict:'supported'}
  },new AbortController().signal)
  assert.equal(count,4);assert.equal(max,2);assert.equal(rows.length,5)
  assert.equal(rows[1].error,'unavailable');assert.equal(rows[4].result.verdict,'supported')
  const stop=new AbortController()
  const partial=await scanClaims(items,async()=>({verdict:'supported'}),stop.signal,()=>stop.abort())
  assert(partial.length>0&&partial.length<items.length)
})
test('Groq suggestions cannot supply an unverified quote, link or replacement',async()=>{
  const claim='Northport is the capital of Cloudland.'
  const docs=[{text:'Southport is the capital of Cloudland.',url:'https://example.org/'}]
  const fake=async()=>({verdict:'changed',id:0,answer:'Fabricated correction.'})
  const r=await groq.review(claim,docs,'fixture',null,fullPassage,fake)
  assert.equal(proposal(claim,r),docs[0].text)
  assert.equal(r.url,docs[0].url)
  assert.equal(await groq.review(claim,docs,'fixture',null,fullPassage,async()=>({verdict:'changed',id:9})),null)
  const bad=await autoCheck(docs,claim,async()=>({results:docs}),async()=>[{}],()=>{},null,async()=>({url:docs[0].url,quote:'Invented evidence.',verdict:'changed'}))
  assert.equal(bad.verdict,'unclear')
})

test('preserve ordinals, year, case, month format, missing punctuation and informal connectors',async()=>{
  for(const [before,after] of [['20th of dec','21st of jan'],['Dec 20th, 2026','Jan 21st, 2026'],['DECEMBER 20','JANUARY 21']]){
    const text='also nova releases on '+before+' in india'
    const r=await fixture(text,'Nova releases in India on January 21, '+(before.includes('2026')?2026:year)+'.')
    assert.equal(proposal(text,r),text.replace(before,after))
  }
})
test('no inserted punctuation, links, backslashes or source prose in single and batch edits',()=>{
  const claim='the price is $ 12!',text='hey —  '+claim+'   ok?'
  const r={verdict:'changed',quote:'The price is $13.',url:'https://example.org/'}
  const item={line:0,start:7,end:7+claim.length,text:claim,input:{claim}}
  assert.equal(correction([text],0,item,claim,claim,r,'today').text,text.replace('12','13'))
  assert.equal(batchEdits(text,[{item,result:r}]),text.replace('12','13'))
  assert.throws(()=>batchEdits(text,[{item,result:r},{item,result:r}]))
  assert.equal(proposal('this library is super fast',{...r,quote:'Use another library — it is faster.'}),null)
  assert.equal(proposal('there are 3 planets here',{...r,quote:'There are 8 planets here.'}),'there are 8 planets here')
  assert.equal(proposal('there are 3 planets here',{...r,quote:'There are -8 planets here.'}),null)
})

test('37 local candidates produce exactly 5 outbound claims. Unticked rows stay local',async()=>{
  const {passagePlan}=require('../core')
  const choices=passageChoices(note)
  const {claims,skipped}=passagePlan(choices)
  assert.equal(claims.length,5)
  assert.equal(skipped.length,32)
  const checked=claims.filter(c=>!c.text.includes('Django'))
  const sent=[]
  await scanClaims(checked,async i=>sent.push(i.claim),new AbortController().signal)
  assert.deepEqual(sent.sort(),checked.map(i=>i.input.claim).sort())
})
test('skip plans, reminders, opinions and bare numbers even for short selections',()=>{
  const {checkable}=require('../core')
  for(const text of ['My flight is at 8pm.','Meet at 10.','Give me 5 minutes.','Remember to buy 6 tickets.','The goal is a quiet trip.','Python is the best.','The event was amazing.','Who should we invite?','I think Django is great.','Bring 2 cables.','2027.','Our booking costs $50.','Send the code to Sam.','Lunch is at 2.','Try Python 3.12.'])
    assert.equal(checkable(text),false,text)
  for(const text of ['Who developed Cyberpunk 2077?','What is the capital of Japan?','Python was created by Guido van Rossum.','The capital of France is Lyon.','Mars has two moons.','jupiter is a planet.','A UK ETA costs £16.','Django 6.0 supports Python 3.11.'])
    assert.equal(checkable(text),true,text)
})
test('zero-claim and overflow handling. High-scoring tasks cannot bury a fact',()=>{
  const {passagePlan}=require('../core')
  const reminders=Array.from({length:71},(_,i)=>'Bring '+i+' snacks for $25.').join('\n')
  assert.equal(passagePlan(passageChoices(reminders)).claims.length,0)
  const {claims,overflow}=passagePlan(passageChoices(reminders+'\nParis is the capital of Spain.'))
  assert.equal(overflow,12)
  assert.deepEqual(claims.map(c=>c.text),['Paris is the capital of Spain.'])
})

test('examples keep research claims and filter local logistics',()=>{
  const {passagePlan}=require('../core')
  for(const [name,count] of [['London in spring',1],['Project setup',1],['London workshop',2]]){
    const md=fs.readFileSync(path.join(__dirname,'../examples',name+'.md'),'utf8')
    const {claims}=passagePlan(passageChoices(md))
    assert.equal(claims.length,count,name)
    for(const item of claims)assert.match(item.input.claim,/^(A UK ETA costs|Django 6.0 supports)/)
  }
})

test('automatic mode only sends unresolved claims with matching TinyFish excerpts',async()=>{
  const text='Northport is the capital of Cloudland.'
  const quote='Southport is the capital of Cloudland.'
  const docs=[{text:quote,url:'https://example.org/'}]
  const order=[]
  const check=async (prediction,review=true)=>autoCheck(docs,text,async()=>{
    order.push('TinyFish')
    return {results:docs}
  },async()=>{order.push('local');return [prediction]},()=>{},null,
    review?((c,d,s,verify)=>groq.review(c,d,'fixture',s,verify,async(k,p,data)=>{
      order.push('Groq')
      assert.deepEqual(data.passages,[{id:0,domain:'example.org',text:quote}])
      return {id:0,verdict:'changed'}
    })):undefined)
  const hybrid=await check({})
  assert.equal(hybrid.groq,true)
  assert.deepEqual(order.splice(0),['TinyFish','local','Groq'])
  assert.equal((await check({},false)).verdict,'unclear')
  assert.deepEqual(order.splice(0),['TinyFish','local'])
  const local=await check({verdict:'changed',quote})
  assert.equal(local.verdict,'changed')
  assert.deepEqual(order,['TinyFish','local'])
})
test('no Groq calls on missing, sensitive or conflicting evidence or cancellation',async()=>{
  const never=async()=>assert.fail('unexpected cloud request')
  const url='https://example.org/'
  const claim='Northport is the capital of Cloudland.'
  const docs=[{url,text:claim}]
  for(const [input,docsHere,signal] of [[claim,[],null],['My password is private.',docs,null],[claim,docs,{aborted:true}],[claim,[{url,text:'No relevant information available.'}],null]]){
    assert.equal(await groq.review(input,docsHere,'fixture',signal,fullPassage,never),null)
  }
  const conflicting=[{url,text:'Nova was directed by Julia Smith.'},{url:url+'2',text:'Nova was directed by John King.'}]
  const r=await autoCheck(conflicting,'Nova was directed by Alex Brown.',async()=>({results:conflicting}),never,()=>{},null,never)
  assert.equal(r.conflict,true)
  assert.equal(r.verdict,'unclear')
})
test('unavailable Groq leaves inconclusive evidence uneditable',async()=>{
  const docs=[{url:'https://example.org/',text:'A page with some incomplete information.'}]
  const r=await autoCheck(docs,'Who created Nova?',async()=>({results:docs}),async()=>[{}],()=>{},null,async()=>{throw Error('Groq unavailable')})
  assert.equal(r.verdict,'unclear')
  assert.equal(r.warning,'Groq unavailable')
  assert.equal(proposal('Who created Nova?',r),null)
})
