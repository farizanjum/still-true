const {test}=require('node:test')
const assert=require('node:assert/strict')
const {passagePlan,passageChoices,scanClaims,autoCheck,proposal,batchEdits,searchQuery,editorSelection}=require('../core')
const role='Robin Smith is the CEO of Atlas Labs.'
const career="She's been in AI commerce since 2019"
const event='In January 2029, she launched Northstar, which she called "the open forum."'
const note=role+' '+career+' '+event+' Before launch she posted:\n\n> "Do not edit this quote."'
const team={url:'https://atlaslabs.com/team',text:'# Atlas Labs\n\n### Maya Taylor\n\nCEO/Co-Founder'}
const launch={url:'https://example.org/northstar',text:'**Northstar** is a forum, launched on January 28, 2026, by Julia Baker.\n\nNorthstar was created by Atlas Labs CEO Julia Baker, who wrote the first version.'}
const founding={url:'https://example.com/company',text:'Atlas Labs was founded in 2016 by Julia Baker and Lee Chen.'}
const run=(claim,docs,context)=>autoCheck(docs,claim,async()=>({results:docs}),async()=>[],()=>{},null,null,context)
const choose=text=>passagePlan(passageChoices(text)).claims
test('a biography with missing punctuation keeps three claims and the exact note offsets',()=>{
 const items=choose(note)
 assert.deepEqual(items.map(x=>x.text),[role,career,event])
 for(const x of items)assert.equal(note.slice(x.start,x.end),x.text)
 assert.doesNotMatch(searchQuery(role),/Robin/)
 assert.doesNotMatch(searchQuery(event),/2029|January|she /)
})
test('a closing quote or fence does not lock earlier prose, but partial protected lines stay protected',()=>{
 for(const end of ['> Quote','~~~\nexample','~~~\nexample\n~~~']){
  const raw=role+'\n'+end
  assert.equal(editorSelection(raw.split('\n'),{line:0,ch:0},raw.split('\n').length-1,raw).line!==null,true)
 }
 assert.equal(editorSelection(['> '+role],{line:0,ch:2},0,role).line,null)
 assert.equal(editorSelection(['~~~',role],{line:1,ch:0},1,role).line,null)
})
test('a first-party team card supports a name change, not a different title or spoofed team page',async()=>{
 const r=await run(role,[team])
 assert.equal(proposal(role,r),role.replace('Robin Smith','Maya Taylor'))
 for(const page of [{...team,url:'https://atlaslabs.ex.org/team'},{...team,text:team.text.replace('CEO','CTO')},{...team,text:team.text+'\n\n### Lisa Green\n\nCEO'}])
  assert.equal(proposal(role,await run(role,[page])),null)
})
test('a historical launch, current leadership and a company founding are different facts',async()=>{
 const rows=await scanClaims(choose(note),input=>run(input.claim,[team,launch,founding],input.context),new AbortController().signal)
 assert.equal(rows.length,3)
 assert.match(rows[1].result.answer,/2016/)
 assert.equal(rows[1].result.verdict,'unclear')
 assert.equal(batchEdits(note,[rows[0],rows[2]]),note.replace('Robin Smith is','Julia Baker was').replace('2029','2026'))
 assert.equal(batchEdits(note,[rows[2]]),note.replace('2029','2026'))
})
test('do not search with unchecked context or substitute a current executive into an unrelated biography',async()=>{
 const selected=choose(note)
 const alone=await scanClaims(selected.slice(1),input=>{assert.ok(!input.context);return run(input.claim,[launch])},new AbortController().signal)
 assert.equal(alone.length,2)
 const rows=await scanClaims(selected,input=>run(input.claim,[team, {...launch,text:launch.text.split('\n')[0]}],input.context),new AbortController().signal)
 assert.equal(proposal(role,rows[0].result),null)
})
test('match launch dates at the precision written and reject ambiguous, qualified and conflicting dates',async()=>{
 const text='On February 9, 2025, entrepreneur Julia Baker launched Northstar.'
 assert.equal(proposal(event,await run(event,[{...launch,text}])),event.replace('January 2029','February 2025'))
 for(const bad of ['Northstar Pro launched in April 2024.','Northstar was not launched in April 2024.','Northstar launched in April 2024 in Canada.','Northstar may have launched in April 2024.','Northstar launched in April 2024 and relaunched in 2025.']){
  assert.equal(proposal(event,await run(event,[{...launch,text:bad}])),null,bad)
 }
 assert.equal(proposal(event,await run(event,[launch,{url:team.url,text}])),null)
 const simple='Northstar launched in January 2029.'
 assert.equal(proposal(simple,await run(simple,[launch])),simple.replace('2029','2026'))
})
test('a dated career claim requires evidence of that exact career, not company age',async()=>{
 const claim='Julia Baker has worked in AI commerce since 2019.'
 assert.equal(proposal(claim,await run(claim,[founding])),null)
 assert.equal(proposal(claim,await run(claim,[{...founding,text:claim.replace('2019','2016')}])),claim.replace('2019','2016'))
})
